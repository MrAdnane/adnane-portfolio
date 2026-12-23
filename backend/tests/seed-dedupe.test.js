// Regression tests for the 2026-12-22 production duplication bug:
// concurrent serverless cold starts both seeded Education/Languages.
// Init must clean exact duplicates and run under an advisory lock.
import { describe, it, expect } from 'vitest';
import { newDb } from 'pg-mem';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { initDatabase, content } = require('../src/seed.js');

function freshDb() {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pool = new Pool();
  return {
    pool,
    db: {
      query: (t, p) => pool.query(t, p),
      connect: () => pool.connect(),
    },
  };
}

async function counts(pool) {
  const out = {};
  for (const t of [
    'projects',
    'skills',
    'experience',
    'education',
    'languages',
    'certifications',
  ]) {
    const { rows } = await pool.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
    out[t] = rows[0].n;
  }
  return out;
}

const SEEDED = {
  projects: content.projects.length,
  skills: content.skills.length,
  experience: content.experience.length,
  education: content.education.length,
  languages: content.languages.length,
  certifications: content.certifications.length,
};

describe('seed duplication fix', () => {
  it('seed fallback content itself has no duplicates', () => {
    expect(content.education).toHaveLength(3);
    expect(content.languages).toHaveLength(5);
    for (const rows of [
      content.education,
      content.languages,
      content.skills,
      content.experience,
      content.certifications,
    ]) {
      const keys = rows.map((r) => JSON.stringify(r));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it('removes exact duplicates from a raced database, keeping edits', async () => {
    const { pool, db } = freshDb();
    await initDatabase(db, {});
    expect(await counts(pool)).toEqual(SEEDED);

    // Simulate the raced double-seed: every non-unique table doubled.
    for (const t of ['skills', 'experience', 'education', 'languages']) {
      const { rows } = await pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_name = '${t}' AND column_name <> 'id' ORDER BY ordinal_position`
      );
      const cols = rows.map((r) => r.column_name).join(', ');
      await pool.query(`INSERT INTO ${t} (${cols}) SELECT ${cols} FROM ${t}`);
    }
    await pool.query(
      `INSERT INTO certifications (title, issuer, issued, image_url, image_data, sort)
       SELECT title, issuer, issued, image_url, image_data, sort FROM certifications`
    );
    // An admin-edited variant must survive: same language, new level.
    await pool.query(
      `INSERT INTO languages (name, level, sort)
       SELECT name, '{"en":"C1","fr":"C1","de":"C1"}'::jsonb, 99
       FROM languages WHERE sort = 5 LIMIT 1`
    );
    const doubled = await counts(pool);
    expect(doubled.education).toBe(SEEDED.education * 2);
    expect(doubled.languages).toBe(SEEDED.languages * 2 + 1);

    await initDatabase(db, {});
    expect(await counts(pool)).toEqual({ ...SEEDED, languages: SEEDED.languages + 1 });
    const { rows } = await pool.query(
      "SELECT level->>'en' AS level FROM languages WHERE sort = 99"
    );
    expect(rows).toEqual([{ level: 'C1' }]);

    // Idempotent: a third init changes nothing.
    await initDatabase(db, {});
    expect(await counts(pool)).toEqual({ ...SEEDED, languages: SEEDED.languages + 1 });
  });

  it('runs init inside a transaction holding the advisory lock', async () => {
    const { pool } = freshDb();
    const statements = [];
    const db = {
      query: (t, p) => pool.query(t, p),
      connect: async () => {
        const client = await pool.connect();
        return {
          query: async (t, p) => {
            statements.push(t);
            // pg-mem has no advisory locks; stand in for real Postgres.
            if (t.includes('pg_advisory_xact_lock')) return { rows: [{}] };
            return client.query(t, p);
          },
          release: () => client.release(),
        };
      },
    };
    await initDatabase(db, {});
    expect(statements[0]).toBe('BEGIN');
    expect(statements[1]).toContain('pg_advisory_xact_lock');
    expect(statements[statements.length - 1]).toBe('COMMIT');
    expect(await counts(pool)).toEqual(SEEDED);
  });
});

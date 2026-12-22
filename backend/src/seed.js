// Schema + seed. Everything here is idempotent: running it twice
// changes nothing the second time, and it never overwrites content
// edited in the admin dashboard (seed rows are only inserted when
// their table is still empty).

const bcrypt = require('bcryptjs');
const content = require('../../shared/content.json');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admin_users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  headline JSONB NOT NULL,
  tagline JSONB NOT NULL,
  about JSONB NOT NULL,
  availability JSONB NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT true,
  location JSONB NOT NULL,
  github TEXT NOT NULL DEFAULT '',
  linkedin TEXT NOT NULL DEFAULT '',
  photo_data TEXT,
  accent TEXT NOT NULL DEFAULT 'navy-amber',
  cv_en_data TEXT,
  cv_fr_data TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  image_data TEXT,
  image_alt JSONB NOT NULL,
  title JSONB NOT NULL,
  problem JSONB NOT NULL,
  features JSONB NOT NULL,
  challenge JSONB NOT NULL,
  limits JSONB NOT NULL,
  stack JSONB NOT NULL,
  live_url TEXT NOT NULL DEFAULT '',
  code_url TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS skills (
  id SERIAL PRIMARY KEY,
  title JSONB NOT NULL,
  items JSONB NOT NULL,
  proof JSONB NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS experience (
  id SERIAL PRIMARY KEY,
  period JSONB NOT NULL,
  title JSONB NOT NULL,
  place TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'training',
  detail JSONB NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS education (
  id SERIAL PRIMARY KEY,
  period JSONB NOT NULL,
  title JSONB NOT NULL,
  place JSONB NOT NULL,
  detail JSONB NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS languages (
  id SERIAL PRIMARY KEY,
  name JSONB NOT NULL,
  level JSONB NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS certifications (
  id SERIAL PRIMARY KEY,
  title JSONB NOT NULL,
  issuer TEXT NOT NULL,
  issued JSONB NOT NULL DEFAULT '{}'::jsonb,
  image_url TEXT NOT NULL DEFAULT '',
  image_data TEXT,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

async function ensureSchema(db) {
  // If certifications already exists (v5 database), skip its CREATE so
  // the migration below can add the new columns to the existing table.
  const { rows: certTable } = await db.query(
    `SELECT table_name FROM information_schema.tables
     WHERE table_name = 'certifications'`);
  const schema = certTable.length > 0
    ? SCHEMA.replace(/CREATE TABLE IF NOT EXISTS certifications \([\s\S]*?\);\n/, '')
    : SCHEMA;
  await db.query(schema);
  // v13 migration: accent preset on profile, uploaded images on
  // projects/certifications (data URIs, like the profile photo).
  await db.query(`ALTER TABLE profile
    ADD COLUMN IF NOT EXISTS accent TEXT NOT NULL DEFAULT 'navy-amber'`);
  await db.query(`ALTER TABLE projects ADD COLUMN IF NOT EXISTS image_data TEXT`);
  await db.query(`ALTER TABLE certifications ADD COLUMN IF NOT EXISTS image_data TEXT`);
  // v6 migration for databases seeded by v5 or earlier, where
  // certifications had a plain-text name and no date/image columns.
  await db.query(`ALTER TABLE certifications
    ADD COLUMN IF NOT EXISTS title JSONB,
    ADD COLUMN IF NOT EXISTS issued JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS image_url TEXT NOT NULL DEFAULT ''`);
  const { rows } = await db.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_name = 'certifications' AND column_name = 'name'`);
  if (rows.length > 0) {
    const { rows: untitled } = await db.query(
      'SELECT id, name FROM certifications WHERE title IS NULL');
    for (const r of untitled) {
      await db.query('UPDATE certifications SET title = $1 WHERE id = $2',
        [JSON.stringify({ en: r.name, fr: r.name, de: r.name }), r.id]);
    }
    await db.query('ALTER TABLE certifications ALTER COLUMN name DROP NOT NULL');
  }
}

async function tableIsEmpty(db, table) {
  const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM ${table}`);
  return rows[0].n === 0;
}

const j = (v) => JSON.stringify(v);

async function seedContent(db) {
  if (await tableIsEmpty(db, 'profile')) {
    const p = content.profile;
    await db.query(
      `INSERT INTO profile (id, name, headline, tagline, about, availability,
         email, phone, whatsapp_enabled, location, github, linkedin, accent)
       VALUES (1,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT (id) DO NOTHING`,
      [p.name, j(p.headline), j(p.tagline), j(p.about), j(p.availability),
       p.email, p.phone, p.whatsappEnabled, j(p.location), p.github, p.linkedin,
       p.accent || 'navy-amber']
    );
  }
  if (await tableIsEmpty(db, 'projects')) {
    for (const p of content.projects) {
      await db.query(
        `INSERT INTO projects (slug, name, image, image_alt, title, problem,
           features, challenge, limits, stack, live_url, code_url, sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (slug) DO NOTHING`,
        [p.slug, p.name, p.image, j(p.imageAlt), j(p.title), j(p.problem),
         j(p.features), j(p.challenge), j(p.limits), j(p.stack),
         p.liveUrl, p.codeUrl, p.sort]
      );
    }
  }
  if (await tableIsEmpty(db, 'skills')) {
    for (const s of content.skills) {
      await db.query(
        'INSERT INTO skills (title, items, proof, sort) VALUES ($1,$2,$3,$4)',
        [j(s.title), j(s.items), j(s.proof), s.sort]
      );
    }
  }
  if (await tableIsEmpty(db, 'experience')) {
    for (const e of content.experience) {
      await db.query(
        `INSERT INTO experience (period, title, place, kind, detail, sort)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [j(e.period), j(e.title), e.place, e.kind, j(e.detail), e.sort]
      );
    }
  }
  if (await tableIsEmpty(db, 'education')) {
    for (const e of content.education) {
      // place is plain text for two rows and translated for one;
      // normalize to a translated object so the API shape is stable.
      const place = typeof e.place === 'string'
        ? { en: e.place, fr: e.place, de: e.place }
        : e.place;
      await db.query(
        `INSERT INTO education (period, title, place, detail, sort)
         VALUES ($1,$2,$3,$4,$5)`,
        [j(e.period), j(e.title), j(place), j(e.detail), e.sort]
      );
    }
  }
  // v12: the baccalaureate school name replaces the old generic
  // "Morocco" place on databases seeded before v12. Only the exact
  // old seed values are touched; admin edits are never overwritten.
  await db.query(
    `UPDATE education SET place = $1
     WHERE place->>'en' IN ('Morocco', 'Maroc', 'Marokko')
       AND (title->>'en' LIKE '%Baccalaureate%'
         OR title->>'fr' LIKE '%Baccalauréat%')`,
    [j({
      en: 'Lycée Moulay Abdallah Ben Hssain, Tinghir',
      fr: 'Lycée Moulay Abdallah Ben Hssain, Tinghir',
      de: 'Lycée Moulay Abdallah Ben Hssain, Tinghir',
    })]
  );
  if (await tableIsEmpty(db, 'languages')) {
    for (const l of content.languages) {
      await db.query(
        'INSERT INTO languages (name, level, sort) VALUES ($1,$2,$3)',
        [j(l.name), j(l.level), l.sort]
      );
    }
  }
  // Certifications: seed when empty. Also replace the old v5 text-only
  // seed (7 entries, no images) with the evidence-backed v6 gallery,
  // but never touch rows the admin has edited or added.
  const OLD_CERT_SEED = [
    'Back End Development and APIs', 'Front End Development Libraries',
    'Responsive Web Design', 'Introduction to Software Engineering',
    'Introduction to Fullstack Development',
    'Developing Front-End Apps with React', 'Git and GitHub Essentials',
  ];
  const { rows: existingCerts } = await db.query(
    'SELECT title, image_url FROM certifications');
  const isOldSeed = existingCerts.length > 0 && existingCerts.every((r) =>
    !r.image_url && r.title && OLD_CERT_SEED.includes(r.title.en));
  if (existingCerts.length === 0 || isOldSeed) {
    if (isOldSeed) await db.query('DELETE FROM certifications');
    for (const c of content.certifications) {
      await db.query(
        `INSERT INTO certifications (title, issuer, issued, image_url, sort)
         VALUES ($1,$2,$3,$4,$5)`,
        [j(c.name), c.issuer, j(c.date), c.imageUrl || '', c.sort]
      );
    }
  }
}

// Create the admin account from environment variables, once.
// Changing ADMIN_PASSWORD later does not reset the password —
// use "Change password" in the dashboard instead.
async function seedAdmin(db, email, password) {
  if (!email || !password) return { created: false, reason: 'no env credentials' };
  const { rows } = await db.query('SELECT id FROM admin_users WHERE email = $1', [email.toLowerCase()]);
  if (rows.length > 0) return { created: false, reason: 'already exists' };
  const hash = await bcrypt.hash(password, 12);
  await db.query(
    'INSERT INTO admin_users (email, password_hash) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING',
    [email.toLowerCase(), hash]
  );
  return { created: true };
}

async function initDatabase(db, { adminEmail, adminPassword } = {}) {
  await ensureSchema(db);
  await seedContent(db);
  return seedAdmin(db, adminEmail, adminPassword);
}

module.exports = { ensureSchema, seedContent, seedAdmin, initDatabase, content };

// Manual seed: npm --prefix backend run seed
// Creates tables, inserts the correct content when tables are empty,
// and creates the admin account from ADMIN_EMAIL / ADMIN_PASSWORD.
// Safe to run again: it never overwrites dashboard edits.
const { createDb } = require('./db');
const { initDatabase } = require('./seed');

(async () => {
  const db = createDb();
  if (!db) {
    console.error(
      'Set DATABASE_URL first (see .env.example), or USE_INMEMORY_DB=1 for a throwaway test.'
    );
    process.exit(1);
  }
  const admin = await initDatabase(db, {
    adminEmail: process.env.ADMIN_EMAIL,
    adminPassword: process.env.ADMIN_PASSWORD,
  });
  const counts = {};
  for (const t of ['projects', 'experience', 'skills', 'certifications', 'messages']) {
    const { rows } = await db.query(`SELECT COUNT(*)::int AS n FROM ${t}`);
    counts[t] = rows[0].n;
  }
  console.log('Seed done. Counts:', counts);
  console.log('Admin account:', admin.created ? 'created' : `not created (${admin.reason})`);
  process.exit(0);
})().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});

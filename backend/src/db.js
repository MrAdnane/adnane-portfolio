// Database connection.
//
// Production: DATABASE_URL points to Neon PostgreSQL (pooled string).
// Local quick test: USE_INMEMORY_DB=1 runs an in-memory PostgreSQL
// (pg-mem) so the whole app works with zero setup. Data is lost when
// the server stops — that mode is for trying the app, never for real use.
// Tests inject their own in-memory database into createApp().

function createDb() {
  if (process.env.USE_INMEMORY_DB === '1') {
    // pg-mem is a devDependency; only loaded in this explicit mode.
    let newDb;
    try {
      ({ newDb } = require('pg-mem'));
    } catch (err) {
      if (err && err.code === 'MODULE_NOT_FOUND') {
        throw new Error(
          'Local test database package (pg-mem) is not installed. ' +
            'Run this once from the main portfolio folder, then start again: ' +
            'npm --prefix backend install --include=dev'
        );
      }
      throw err;
    }
    const mem = newDb();
    const { Pool } = mem.adapters.createPg();
    const pool = new Pool();
    return {
      query: (text, params) => pool.query(text, params),
      connect: () => pool.connect(),
      inMemory: true,
    };
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  // A copied .env.example still holds placeholder values. Treat them as
  // "not set" instead of trying to connect to a host that does not exist.
  if (/host-pooler\.region|user:password@|example\.com/.test(connectionString)) {
    console.warn(
      'DATABASE_URL still contains the example placeholder from .env.example, ' +
        'so it is being ignored. Put a real Neon connection string in backend/.env, ' +
        'or use USE_INMEMORY_DB=1 for a local test.'
    );
    return null;
  }

  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString,
    // Neon requires SSL; local Postgres usually does not.
    ssl: /neon\.tech|sslmode=require/.test(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    max: 5,
  });
  pool.on('error', (err) => console.error('Database pool error:', err.message));
  return {
    query: (text, params) => pool.query(text, params),
    // Dedicated client for the transactional init lock in seed.js.
    connect: () => pool.connect(),
    inMemory: false,
  };
}

module.exports = { createDb };

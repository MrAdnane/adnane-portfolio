// Local development server. On Vercel, api/index.js uses the same app
// as a serverless function instead — this file is never used there.
const { createApp } = require('./app');
const { createDb } = require('./db');

const port = Number(process.env.PORT || 4000);
const db = createDb();
if (!db) {
  console.warn('DATABASE_URL is not set: API will answer 503.');
  console.warn(
    'Quick local test without a database: USE_INMEMORY_DB=1 npm --prefix backend run dev'
  );
}
if (!process.env.JWT_SECRET) {
  console.warn('JWT_SECRET is not set: admin sign-in will answer 503.');
}
const app = createApp({ db });
app.listen(port, () => console.log(`Portfolio API listening on http://localhost:${port}`));

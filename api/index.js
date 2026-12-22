// Vercel serverless entry point: every /api/* request lands here and
// is handled by the same Express app used locally.
const { createApp } = require('../backend/src/app');
const { createDb } = require('../backend/src/db');

const app = createApp({ db: createDb() });
module.exports = app;

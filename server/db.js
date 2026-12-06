// Connection to PostgreSQL (Neon online, or a local database for testing).
require('dotenv').config({ quiet: true });
const { Pool, types } = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' text and NUMERIC as numbers.
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. Put it in server/.env or in the Render environment.');
  process.exit(1);
}

const isLocal = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
});

pool.on('error', (err) => console.error('Database pool error:', err.message));

// Today's date in Pakistan as 'YYYY-MM-DD'
function today() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
}

module.exports = { pool, query: (text, params) => pool.query(text, params), today };

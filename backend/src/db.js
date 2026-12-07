// Connection to the database tier. Settings come from environment variables set in docker-compose.yml.
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'database',
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER || 'liontech',
  password: process.env.DB_PASSWORD || 'liontech',
  database: process.env.DB_NAME || 'liontech_finance',
  max: 10,
});

// Run several queries as one all-or-nothing database transaction.
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// Wait for PostgreSQL to accept connections (useful even with a healthcheck).
async function waitForDatabase(attempts = 30, delayMs = 2000) {
  for (let i = 1; i <= attempts; i += 1) {
    try {
      await pool.query('SELECT 1');
      console.log(`Connected to the database at ${pool.options.host}:${pool.options.port}`);
      return;
    } catch (error) {
      console.log(`Database not ready (attempt ${i}/${attempts}): ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Could not connect to the database');
}

module.exports = { pool, withTransaction, waitForDatabase };

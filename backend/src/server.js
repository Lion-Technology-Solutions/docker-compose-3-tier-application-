// LionTech Finance Corp: backend (application) tier.
// The frontend's Nginx forwards every /api/* request here.
const express = require('express');
const os = require('os');
const { pool, waitForDatabase } = require('./db');
const { router } = require('./routes');

const app = express();
const PORT = Number(process.env.PORT || 5000);

app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`));
  next();
});

// Health check used by Docker Compose and by the status bar in the web app.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', api: 'up', database: 'up', container: os.hostname(), time: new Date().toISOString() });
  } catch (error) {
    res.status(503).json({ status: 'error', api: 'up', database: 'down', container: os.hostname(), error: error.message });
  }
});

app.use('/api', router);

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.use((error, req, res, next) => { // eslint-disable-line no-unused-vars
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server.' : error.message });
});

async function start() {
  await waitForDatabase();
  const server = app.listen(PORT, () => console.log(`LionTech Finance API listening on port ${PORT}`));
  const stop = () => {
    console.log('Shutting down...');
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});

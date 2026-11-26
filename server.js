// server.js
// ----------------------------------------------------
// This is the "front door" of the whole backend. It starts
// an Express server, turns on a few safety nets, and tells
// Express which file handles which group of URLs.
// ----------------------------------------------------

require('dotenv').config(); // loads your .env file into process.env

const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db');

const authRoutes = require('./routes/auth');
const organizationRoutes = require('./routes/organizations');
const energySourceRoutes = require('./routes/energySources');
const meterRoutes = require('./routes/meters');
const readingRoutes = require('./routes/readings');
const emissionFactorRoutes = require('./routes/emissionFactors');
const auditRoutes = require('./routes/audit');
const profileRoutes = require('./routes/profile');

const app = express();

// Let the frontend talk to this server (safe here since we also serve
// the frontend itself from this same server — see express.static below)
app.use(cors());

// Automatically turn incoming JSON bodies into req.body objects.
// Raised limit because profile pictures are sent as base64 data-URLs.
app.use(express.json({ limit: '8mb' }));

// Serve the actual app (public/index.html, the old esg_enhanced.html)
// so visiting http://localhost:4000 in Chrome opens the whole thing —
// same origin as the API, so there's nothing else to configure.
app.use(express.static(path.join(__dirname, 'public')));

// A simple "is the server even alive?" check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Plug in each group of routes under its own URL prefix
app.use('/api/auth', authRoutes);
app.use('/api/organizations', organizationRoutes);
app.use('/api/energy-sources', energySourceRoutes);
app.use('/api/meters', meterRoutes);
app.use('/api/readings', readingRoutes);
app.use('/api/emission-factors', emissionFactorRoutes);
app.use('/api/audit-log', auditRoutes);
app.use('/api/profile', profileRoutes);

// Catch-all for API URLs that don't match a route above
app.use('/api', (req, res) => {
  res.status(404).json({ error: `No route found for ${req.method} ${req.originalUrl}` });
});

// Anything else (e.g. refreshing the page) falls back to the app itself
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Catch-all for any unexpected crash inside a route, so the
// server sends back a clean error instead of just dying
app.use((err, req, res, next) => {
  console.error('Unexpected server error:', err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

const PORT = process.env.PORT || 4000;

// Set up the database tables/starter data FIRST, then start
// accepting requests — this avoids a request arriving before
// the tables exist.
db.initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`✅ Optimum ESG backend is running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('❌ Could not connect to the MySQL database. The server did not start.');
    console.error('   Common causes: MySQL isn\'t running, or the DB_* values in your .env file are wrong.');
    console.error('   Underlying error:', err.message);
    process.exit(1);
  });

// routes/audit.js
// ----------------------------------------------------
// Lets an admin look back through the "security camera
// footage" (the audit_log table) to see who did what.
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// GET /api/audit-log?limit=100
router.get('/', requireAuth, requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const rows = await db.all('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?', [limit]);
    res.json({ logs: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading the audit log.' });
  }
});

module.exports = router;

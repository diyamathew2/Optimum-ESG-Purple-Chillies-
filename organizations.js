// routes/organizations.js
// ----------------------------------------------------
// Organisations are the companies using this platform
// (e.g. "GreenCorp Ltd"). Anyone logged in can see the
// list and register a new one — that's what makes a new
// organisation show up as a real, permanent option
// everywhere in the app (registration, meters, reports...).
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { logAction } = require('../utils/audit');

const router = express.Router();

// GET /api/organizations -> list all of them
// (Public — no login required — because the sign-up screen needs to
// show this list to someone who isn't logged in yet.)
router.get('/', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM organizations ORDER BY name ASC');
    res.json({ organizations: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading organisations.' });
  }
});

// Everything below this line requires being logged in
router.use(requireAuth);

// POST /api/organizations -> register a new one
router.post('/', async (req, res) => {
  try {
    const { name, code, industry, plan, country, email } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Organisation name is required.' });
    }

    const existing = await db.get('SELECT id FROM organizations WHERE name = ?', [name]);
    if (existing) {
      return res.status(409).json({ error: 'An organisation with that name already exists.' });
    }

    const result = await db.run(
      `INSERT INTO organizations (name, code, industry, plan, country, email, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 'Active', ?)`,
      [name, code || null, industry || null, plan || 'Basic', country || null, email || null, req.user.id]
    );

    const created = await db.get('SELECT * FROM organizations WHERE id = ?', [result.lastInsertRowid]);
    await logAction({ user: req.user, action: 'create', entity: 'organization', entityId: created.id, details: { name: created.name } });

    res.status(201).json({ organization: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong registering that organisation.' });
  }
});

// DELETE /api/organizations/:id
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM organizations WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Organisation not found.' });

    await db.run('DELETE FROM organizations WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'delete', entity: 'organization', entityId: Number(req.params.id) });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong deleting that organisation.' });
  }
});

module.exports = router;

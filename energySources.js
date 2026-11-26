// routes/energySources.js
// ----------------------------------------------------
// Energy sources = the master list of "types of energy"
// (grid electricity, solar, diesel, etc). The 13 built-in
// ones can't be deleted, but any user can add their own
// custom ones, and edit/delete the ones THEY added.
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { logAction } = require('../utils/audit');

const router = express.Router();

// Everything here requires you to be logged in first
router.use(requireAuth);

// GET /api/energy-sources  -> list all of them (built-in + everyone's custom ones)
router.get('/', async (req, res) => {
  try {
    const rows = await db.all('SELECT * FROM energy_sources ORDER BY is_custom ASC, name ASC');
    res.json({ sources: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading energy sources.' });
  }
});

// POST /api/energy-sources -> add a new custom one
router.post('/', async (req, res) => {
  try {
    const { code, name, category, type, renewable, ef, description, country } = req.body;

    if (!code || !name) {
      return res.status(400).json({ error: 'Code and name are required.' });
    }

    const result = await db.run(
      `INSERT INTO energy_sources (code, name, category, type, renewable, ef, description, country, is_custom, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [
        code.toUpperCase(),
        name,
        category || 'Mixed',
        type || 'Electricity',
        renewable ? 1 : 0,
        Number(ef) || 0,
        description || '',
        country || 'Global',
        req.user.id,
      ]
    );

    const created = await db.get('SELECT * FROM energy_sources WHERE id = ?', [result.lastInsertRowid]);
    await logAction({ user: req.user, action: 'create', entity: 'energy_source', entityId: created.id, details: { code: created.code } });

    res.status(201).json({ source: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong creating that energy source.' });
  }
});

// PUT /api/energy-sources/:id -> edit one (only built-in admins, or the user who created it)
router.put('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM energy_sources WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Energy source not found.' });

    const canEdit = req.user.role === 'admin' || existing.created_by === req.user.id;
    if (!canEdit) return res.status(403).json({ error: 'You can only edit energy sources you created.' });

    const { name, category, type, renewable, ef, description, country } = req.body;

    await db.run(
      `UPDATE energy_sources
       SET name = ?, category = ?, type = ?, renewable = ?, ef = ?, description = ?, country = ?
       WHERE id = ?`,
      [
        name ?? existing.name,
        category ?? existing.category,
        type ?? existing.type,
        renewable !== undefined ? (renewable ? 1 : 0) : existing.renewable,
        ef !== undefined ? Number(ef) : existing.ef,
        description ?? existing.description,
        country ?? existing.country,
        req.params.id,
      ]
    );

    const updated = await db.get('SELECT * FROM energy_sources WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'update', entity: 'energy_source', entityId: updated.id });

    res.json({ source: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong updating that energy source.' });
  }
});

// DELETE /api/energy-sources/:id -> only custom ones can be deleted, and only by their owner/admin
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM energy_sources WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Energy source not found.' });

    if (!existing.is_custom) {
      return res.status(400).json({ error: 'Built-in energy sources cannot be deleted.' });
    }

    const canDelete = req.user.role === 'admin' || existing.created_by === req.user.id;
    if (!canDelete) return res.status(403).json({ error: 'You can only delete energy sources you created.' });

    await db.run('DELETE FROM energy_sources WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'delete', entity: 'energy_source', entityId: Number(req.params.id) });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong deleting that energy source.' });
  }
});

module.exports = router;

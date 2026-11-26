// routes/meters.js
// ----------------------------------------------------
// A "meter" is a real-world thing that measures energy
// use at a specific building/site, like an electricity
// meter on a factory wall. Each meter is hooked up to
// ONE energy source (e.g. "Grid Electricity").
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { logAction } = require('../utils/audit');

const router = express.Router();
router.use(requireAuth);

// GET /api/meters -> only show the logged-in user's own meters
// (admins can see everyone's by adding ?all=true)
router.get('/', async (req, res) => {
  try {
    let rows;
    if (req.user.role === 'admin' && req.query.all === 'true') {
      rows = await db.all(`
        SELECT meters.*, energy_sources.name AS source_name, energy_sources.ef AS source_ef
        FROM meters
        LEFT JOIN energy_sources ON energy_sources.id = meters.source_id
        ORDER BY meters.created_at DESC
      `);
    } else {
      rows = await db.all(`
        SELECT meters.*, energy_sources.name AS source_name, energy_sources.ef AS source_ef
        FROM meters
        LEFT JOIN energy_sources ON energy_sources.id = meters.source_id
        WHERE meters.user_id = ?
        ORDER BY meters.created_at DESC
      `, [req.user.id]);
    }
    res.json({ meters: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading meters.' });
  }
});

// POST /api/meters -> create a new meter
router.post('/', async (req, res) => {
  try {
    const { name, org, site, building, source_id, unit } = req.body;

    if (!name) return res.status(400).json({ error: 'Meter name is required.' });

    const result = await db.run(
      `INSERT INTO meters (user_id, name, org, site, building, source_id, unit) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, name, org || null, site || null, building || null, source_id || null, unit || 'kWh']
    );

    const created = await db.get('SELECT * FROM meters WHERE id = ?', [result.lastInsertRowid]);
    await logAction({ user: req.user, action: 'create', entity: 'meter', entityId: created.id, details: { name: created.name } });

    res.status(201).json({ meter: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong creating that meter.' });
  }
});

// PUT /api/meters/:id -> edit a meter (only your own, unless you're an admin)
router.put('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM meters WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Meter not found.' });
    if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only edit your own meters.' });
    }

    const { name, org, site, building, source_id, unit } = req.body;
    await db.run(
      `UPDATE meters SET name = ?, org = ?, site = ?, building = ?, source_id = ?, unit = ? WHERE id = ?`,
      [
        name ?? existing.name,
        org ?? existing.org,
        site ?? existing.site,
        building ?? existing.building,
        source_id ?? existing.source_id,
        unit ?? existing.unit,
        req.params.id,
      ]
    );

    const updated = await db.get('SELECT * FROM meters WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'update', entity: 'meter', entityId: updated.id });

    res.json({ meter: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong updating that meter.' });
  }
});

// DELETE /api/meters/:id
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM meters WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Meter not found.' });
    if (existing.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own meters.' });
    }

    // Delete this meter's readings first, then the meter itself
    await db.run('DELETE FROM readings WHERE meter_id = ?', [req.params.id]);
    await db.run('DELETE FROM meters WHERE id = ?', [req.params.id]);

    await logAction({ user: req.user, action: 'delete', entity: 'meter', entityId: Number(req.params.id) });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong deleting that meter.' });
  }
});

module.exports = router;

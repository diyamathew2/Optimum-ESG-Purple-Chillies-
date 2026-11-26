// routes/readings.js
// ----------------------------------------------------
// A "reading" is one entry like: "On June 1st, this meter
// used 450 kWh." Every time one is added, the server looks
// up that meter's energy source's emission factor and does
// the math automatically, so the frontend never has to.
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { logAction } = require('../utils/audit');
const { calculateCO2e } = require('../utils/co2e');

const router = express.Router();
router.use(requireAuth);

// GET /api/readings?meter_id=5 -> all readings for one meter
router.get('/', async (req, res) => {
  try {
    const { meter_id } = req.query;

    if (!meter_id) {
      return res.status(400).json({ error: 'A meter_id query parameter is required.' });
    }

    // Make sure this meter belongs to the person asking (unless they're an admin)
    const meter = await db.get('SELECT * FROM meters WHERE id = ?', [meter_id]);
    if (!meter) return res.status(404).json({ error: 'Meter not found.' });
    if (meter.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only view readings for your own meters.' });
    }

    const rows = await db.all('SELECT * FROM readings WHERE meter_id = ? ORDER BY reading_date DESC', [meter_id]);
    res.json({ readings: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading readings.' });
  }
});

// POST /api/readings -> add a new reading (auto-calculates co2e)
router.post('/', async (req, res) => {
  try {
    const { meter_id, value, reading_date } = req.body;

    if (!meter_id || value === undefined || !reading_date) {
      return res.status(400).json({ error: 'meter_id, value, and reading_date are all required.' });
    }

    const meter = await db.get('SELECT * FROM meters WHERE id = ?', [meter_id]);
    if (!meter) return res.status(404).json({ error: 'Meter not found.' });
    if (meter.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only add readings to your own meters.' });
    }

    // Look up the emission factor for this meter's energy source
    const source = meter.source_id ? await db.get('SELECT * FROM energy_sources WHERE id = ?', [meter.source_id]) : null;
    const emissionFactor = source ? source.ef : 0;
    const co2e = calculateCO2e(value, emissionFactor);

    const result = await db.run(
      `INSERT INTO readings (meter_id, value, reading_date, co2e) VALUES (?, ?, ?, ?)`,
      [meter_id, Number(value), reading_date, co2e]
    );

    const created = await db.get('SELECT * FROM readings WHERE id = ?', [result.lastInsertRowid]);
    await logAction({ user: req.user, action: 'create', entity: 'reading', entityId: created.id, details: { meter_id, co2e } });

    res.status(201).json({ reading: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong saving that reading.' });
  }
});

// DELETE /api/readings/:id
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM readings WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Reading not found.' });

    const meter = await db.get('SELECT * FROM meters WHERE id = ?', [existing.meter_id]);
    if (meter.user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete readings on your own meters.' });
    }

    await db.run('DELETE FROM readings WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'delete', entity: 'reading', entityId: Number(req.params.id) });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong deleting that reading.' });
  }
});

// GET /api/readings/summary -> total CO2e for the logged-in user, grouped by scope
// (handy for powering the dashboard rings/cards)
router.get('/summary/totals', async (req, res) => {
  try {
    const rows = await db.all(`
      SELECT energy_sources.category, SUM(readings.co2e) AS total_co2e
      FROM readings
      JOIN meters ON meters.id = readings.meter_id
      LEFT JOIN energy_sources ON energy_sources.id = meters.source_id
      WHERE meters.user_id = ?
      GROUP BY energy_sources.category
    `, [req.user.id]);

    res.json({ totals: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading the summary.' });
  }
});

module.exports = router;

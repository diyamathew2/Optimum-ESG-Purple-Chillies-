// routes/emissionFactors.js
// ----------------------------------------------------
// Emission factors are the "conversion rates" - e.g.
// "1 kWh of India grid electricity, under the GHG Protocol
// standard, in 2025, equals 0.83 kg of CO2e". Different
// countries and standards have different numbers for the
// same energy source, so we keep many rows per source.
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { logAction } = require('../utils/audit');

const router = express.Router();
router.use(requireAuth);

// GET /api/emission-factors?country=IN&standard=GHG Protocol&search=grid
router.get('/', async (req, res) => {
  try {
    const { country, standard, search } = req.query;

    let sql = 'SELECT * FROM emission_factors WHERE 1=1';
    const params = [];

    if (country) {
      sql += ' AND country = ?';
      params.push(country);
    }
    if (standard) {
      sql += ' AND standard = ?';
      params.push(standard);
    }
    if (search) {
      sql += ' AND (source_code LIKE ? OR source_name LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    sql += ' ORDER BY source_code ASC, year DESC';

    const rows = await db.all(sql, params);
    res.json({ factors: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading emission factors.' });
  }
});

// POST /api/emission-factors -> add a new one
router.post('/', async (req, res) => {
  try {
    const { source_code, source_name, country, standard, factor, year, scope } = req.body;

    if (!source_code || !country || !standard || factor === undefined || !year || !scope) {
      return res.status(400).json({ error: 'source_code, country, standard, factor, year, and scope are all required.' });
    }

    const result = await db.run(
      `INSERT INTO emission_factors (source_code, source_name, country, standard, factor, year, scope) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [source_code.toUpperCase(), source_name || source_code, country, standard, Number(factor), Number(year), scope]
    );

    const created = await db.get('SELECT * FROM emission_factors WHERE id = ?', [result.lastInsertRowid]);
    await logAction({ user: req.user, action: 'create', entity: 'emission_factor', entityId: created.id });

    res.status(201).json({ factor: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong creating that emission factor.' });
  }
});

// PUT /api/emission-factors/:id
router.put('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM emission_factors WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Emission factor not found.' });

    const { source_name, country, standard, factor, year, scope } = req.body;

    await db.run(
      `UPDATE emission_factors SET source_name = ?, country = ?, standard = ?, factor = ?, year = ?, scope = ? WHERE id = ?`,
      [
        source_name ?? existing.source_name,
        country ?? existing.country,
        standard ?? existing.standard,
        factor !== undefined ? Number(factor) : existing.factor,
        year !== undefined ? Number(year) : existing.year,
        scope ?? existing.scope,
        req.params.id,
      ]
    );

    const updated = await db.get('SELECT * FROM emission_factors WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'update', entity: 'emission_factor', entityId: updated.id });

    res.json({ factor: updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong updating that emission factor.' });
  }
});

// DELETE /api/emission-factors/:id
router.delete('/:id', async (req, res) => {
  try {
    const existing = await db.get('SELECT * FROM emission_factors WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Emission factor not found.' });

    await db.run('DELETE FROM emission_factors WHERE id = ?', [req.params.id]);
    await logAction({ user: req.user, action: 'delete', entity: 'emission_factor', entityId: Number(req.params.id) });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong deleting that emission factor.' });
  }
});

module.exports = router;

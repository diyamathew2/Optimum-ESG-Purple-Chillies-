// routes/profile.js
// ----------------------------------------------------
// Stores the small "extra" profile fields (phone, dob,
// website, profile picture) that used to live only in
// localStorage under a key like "profile_<email>".
// ----------------------------------------------------

const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/profile — "give me my saved profile fields"
router.get('/', requireAuth, async (req, res) => {
  try {
    const row = await db.get(
      'SELECT phone, dob, website, pic_src AS picSrc FROM profiles WHERE user_id = ?',
      [req.user.id]
    );
    res.json({ profile: row || { phone: null, dob: null, website: null, picSrc: null } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading your profile.' });
  }
});

// PUT /api/profile — "save/update these fields" (partial updates are fine)
router.put('/', requireAuth, async (req, res) => {
  try {
    const { phone, dob, website, picSrc } = req.body;

    const existing = await db.get('SELECT user_id FROM profiles WHERE user_id = ?', [req.user.id]);

    if (existing) {
      // Only overwrite fields that were actually sent, so a picture-only
      // update doesn't blank out the phone number, etc.
      const current = await db.get(
        'SELECT phone, dob, website, pic_src FROM profiles WHERE user_id = ?',
        [req.user.id]
      );
      await db.run(
        `UPDATE profiles SET phone = ?, dob = ?, website = ?, pic_src = ?, updated_at = NOW() WHERE user_id = ?`,
        [
          phone !== undefined ? phone : current.phone,
          dob !== undefined ? dob : current.dob,
          website !== undefined ? website : current.website,
          picSrc !== undefined ? picSrc : current.pic_src,
          req.user.id,
        ]
      );
    } else {
      await db.run(
        `INSERT INTO profiles (user_id, phone, dob, website, pic_src) VALUES (?, ?, ?, ?, ?)`,
        [req.user.id, phone || null, dob || null, website || null, picSrc || null]
      );
    }

    const row = await db.get(
      'SELECT phone, dob, website, pic_src AS picSrc FROM profiles WHERE user_id = ?',
      [req.user.id]
    );
    res.json({ profile: row });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong saving your profile.' });
  }
});

module.exports = router;

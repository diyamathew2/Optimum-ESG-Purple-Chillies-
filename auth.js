// routes/auth.js
// ----------------------------------------------------
// Handles the front door of the app: signing up,
// logging in, and "who am I right now?"
// ----------------------------------------------------

const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { sendNotification } = require('../utils/email');
const { logAction } = require('../utils/audit');

const router = express.Router();

// Helper: turn a user row from the DB into a token (the "wristband")
function makeToken(user) {
  return jwt.sign(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// ----------------------------
// POST /api/auth/register
// ----------------------------
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, company, adminCode } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are all required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    // Hash the password - this scrambles it so even if someone steals
    // the database, they can't read anyone's real password.
    const passwordHash = await bcrypt.hash(password, 10);

    // If the person typed the secret admin code, make them an admin.
    const role = adminCode && adminCode === process.env.ADMIN_SIGNUP_CODE ? 'admin' : 'user';

    const result = await db.run(
      `INSERT INTO users (name, email, password_hash, company, role) VALUES (?, ?, ?, ?, ?)`,
      [name, email.toLowerCase(), passwordHash, company || null, role]
    );

    const newUser = await db.get(
      'SELECT id, name, email, company, role, created_at FROM users WHERE id = ?',
      [result.lastInsertRowid]
    );

    await logAction({ user: newUser, action: 'register', entity: 'user', entityId: newUser.id });

    // Fire off an email to the admin inbox - but don't let a failed
    // email crash the signup. We just log the error and move on.
    sendNotification({
      subject: 'New Optimum ESG signup',
      text: `${name} (${email}) just created an account${company ? ` for ${company}` : ''}.`,
    }).catch((err) => console.error('Email notification failed:', err.message));

    const token = makeToken(newUser);
    res.status(201).json({ token, user: newUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong while creating your account.' });
  }
});

// ----------------------------
// POST /api/auth/login
// ----------------------------
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await db.get('SELECT * FROM users WHERE email = ?', [email.toLowerCase()]);
    if (!user) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    await logAction({ user, action: 'login', entity: 'user', entityId: user.id });

    const token = makeToken(user);
    const safeUser = { id: user.id, name: user.name, email: user.email, company: user.company, role: user.role, created_at: user.created_at };
    res.json({ token, user: safeUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong while logging in.' });
  }
});

// ----------------------------
// GET /api/auth/me
// (needs a valid token - lets the frontend check "am I still logged in?")
// ----------------------------
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await db.get(
      'SELECT id, name, email, company, role, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong.' });
  }
});

module.exports = router;

// ----------------------------
// GET /api/auth/users
// (Admin panel's "User Management" table — real accounts only)
// ----------------------------
router.get('/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const users = await db.all(
      'SELECT id, name, email, company, role, created_at FROM users ORDER BY created_at DESC'
    );
    res.json({ users });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong loading users.' });
  }
});

// ----------------------------
// POST /api/auth/admin-create-user
// (Lets a logged-in admin create a real account for someone else,
// straight from the User Management panel — unlike self-registration,
// this doesn't need the secret admin code to grant the "admin" role,
// because the person doing it is already a verified admin.)
// ----------------------------
router.post('/admin-create-user', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { name, email, password, company, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are all required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = await db.get('SELECT id FROM users WHERE email = ?', [email.toLowerCase()]);
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const dbRole = role === 'Admin' ? 'admin' : 'user';

    const result = await db.run(
      `INSERT INTO users (name, email, password_hash, company, role) VALUES (?, ?, ?, ?, ?)`,
      [name, email.toLowerCase(), passwordHash, company || null, dbRole]
    );

    const newUser = await db.get(
      'SELECT id, name, email, company, role, created_at FROM users WHERE id = ?',
      [result.lastInsertRowid]
    );

    await logAction({ user: req.user, action: 'create', entity: 'user', entityId: newUser.id, details: { createdEmail: newUser.email } });

    res.status(201).json({ user: newUser });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong creating that user.' });
  }
});

// middleware/auth.js
// ----------------------------------------------------
// This is like a bouncer standing at the door of a club.
// Every time a request tries to reach a protected route,
// the bouncer checks: "Do you have a wristband (token)?
// Is it a REAL wristband, not a fake one?"
// If yes -> let them in, and tell everyone downstream who
// this person is (req.user).
// If no -> kick them out with a 401 error.
// ----------------------------------------------------

const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization; // looks like: "Bearer abc123..."

  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'You must be logged in to do that.' });
  }

  const token = header.slice('Bearer '.length);

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    // Stick the user info onto the request so every route
    // after this one can just read req.user
    req.user = payload; // { id, name, email, role }
    next(); // let the request continue on its way
  } catch (err) {
    return res.status(401).json({ error: 'Your session is invalid or has expired. Please log in again.' });
  }
}

// A stricter bouncer - only lets admins through.
// Use this AFTER requireAuth on routes only admins should touch.
function requireAdmin(req, res, next) {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'Admins only.' });
}

module.exports = { requireAuth, requireAdmin };

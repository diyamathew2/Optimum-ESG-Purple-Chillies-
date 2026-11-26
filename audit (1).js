// utils/audit.js
// ----------------------------------------------------
// This is the app's "security camera footage". Every time
// someone creates, edits, or deletes something important,
// we write one line into the audit_log table so an admin
// can later answer: "who did this, and when?"
// ----------------------------------------------------

const db = require('../db');

async function logAction({ user, action, entity, entityId, details }) {
  try {
    await db.run(
      `INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, details)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        user ? user.id : null,
        user ? user.name : 'system',
        action,
        entity,
        entityId || null,
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch (err) {
    // A failed audit-log write should never break the actual request.
    console.error('Audit log write failed:', err.message);
  }
}

module.exports = { logAction };

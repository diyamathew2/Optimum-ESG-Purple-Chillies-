// utils/email.js
// ----------------------------------------------------
// This replaces EmailJS. Before, the BROWSER sent emails,
// which meant your email password-ish keys were sitting in
// public JavaScript for anyone to see. Now the SERVER sends
// the email instead, using secret settings from your .env
// file that the browser never sees.
// ----------------------------------------------------

const nodemailer = require('nodemailer');

// Build the "mail truck" once, using your .env settings.
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 465),
  secure: process.env.SMTP_SECURE === 'true', // true for port 465, false for 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Sends a notification email. If email isn't configured yet
 * (no SMTP_USER set), it just logs to the console instead of
 * crashing the app - handy while you're still setting things up.
 */
async function sendNotification({ subject, text, html }) {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.log('--- EMAIL NOT SENT (no SMTP credentials in .env) ---');
    console.log('Subject:', subject);
    console.log('Body:', text);
    console.log('-----------------------------------------------------');
    return { skipped: true };
  }

  return transporter.sendMail({
    from: `"Optimum ESG" <${process.env.SMTP_USER}>`,
    to: process.env.NOTIFY_EMAIL,
    subject,
    text,
    html,
  });
}

module.exports = { sendNotification };

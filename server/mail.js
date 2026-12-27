const nodemailer = require('nodemailer');

function smtpReady() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

function publicAppUrl() {
  return String(process.env.APP_PUBLIC_URL || 'http://localhost:5174').replace(/\/$/, '');
}

async function sendMail({ to, subject, text }) {
  if (!smtpReady() || !to) return false;
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
      : undefined,
  });
  await transporter.sendMail({
    from: process.env.SMTP_FROM,
    to,
    subject,
    text,
  });
  return true;
}

module.exports = { sendMail, smtpReady, publicAppUrl };

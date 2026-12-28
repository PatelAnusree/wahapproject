/**
 * Sends sign-up codes. Two ways, tried in this order:
 *   1. BREVO_API_KEY: Brevo's web API over HTTPS. Works on hosts that block email ports, such as Render's free plan.
 *   2. SMTP_HOST, SMTP_USER, SMTP_PASS: any email provider.
 * With neither, the code is printed in the terminal, but only on your own computer.
 */
const nodemailer = require("nodemailer");

const TIMEOUT = 10000; // a blocked port should fail quickly, not hang the sign-up form

/** The email could not be sent. `message` is for the server's log and never holds the code or a key. */
class EmailError extends Error {}

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** "WAHAP <hello@site.com>" or "hello@site.com" as { name, email }. */
const parseSender = (from) => {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(from);
  return match ? { name: match[1].trim() || "WAHAP", email: match[2].trim() } : { name: "WAHAP", email: from.trim() };
};

const viaBrevo = async (env, { to, subject, html }) => {
  if (!env.SMTP_FROM) throw new EmailError("SMTP_FROM is not set. Use the sender address verified in Brevo.");
  let response;
  try {
    response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { accept: "application/json", "api-key": env.BREVO_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ sender: parseSender(env.SMTP_FROM), to: [{ email: to }], subject, htmlContent: html }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (error) {
    throw new EmailError(`Brevo could not be reached (${error.name}).`);
  }
  if (!response.ok) {
    const { code = "", message = "" } = await response.json().catch(() => ({}));
    throw new EmailError(`Brevo refused the email: ${response.status} ${code} ${message}`.trim());
  }
};

const viaSmtp = async (env, { to, subject, html, text }) => {
  const port = Number(env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: TIMEOUT,
    greetingTimeout: TIMEOUT,
  });
  try {
    await transporter.sendMail({ from: env.SMTP_FROM || env.SMTP_USER, to, subject, html, text });
  } catch (error) {
    throw new EmailError(`SMTP on port ${port} failed: ${error.code || error.name} ${error.responseCode || ""}`.trim());
  }
};

const isHosted = (env) => Boolean(env.RENDER) || env.NODE_ENV === "production";

/** Returns { delivery: "email" | "console" }, or throws EmailError. */
const sendSignupCode = async ({ to, name, code, minutes }, env = process.env) => {
  const email = {
    to,
    subject: "Verify your WAHAP account",
    text: `Hi ${name},\n\nYour WAHAP verification code is ${code}. It expires in ${minutes} minutes.\n\nIf you did not request this, you can ignore this email.`,
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1f2937;">
        <h2 style="margin:0 0 12px;">Verify your WAHAP account</h2>
        <p>Hi ${escapeHtml(name)},</p>
        <p>Your verification code is:</p>
        <div style="display:inline-block;padding:14px 20px;border-radius:10px;background:#111827;color:#fff;font-size:22px;letter-spacing:4px;font-weight:700;">${code}</div>
        <p style="margin:16px 0 0;">This code expires in ${minutes} minutes. If you did not request it, you can ignore this email.</p>
      </div>
    `,
  };
  if (env.BREVO_API_KEY) await viaBrevo(env, email);
  else if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) await viaSmtp(env, email);
  else {
    // Codes must not end up in a public server's logs.
    if (isHosted(env)) throw new EmailError("Email is not configured. Set BREVO_API_KEY and SMTP_FROM.");
    console.log(`[DEV] OTP for ${to}: ${code}`);
    return { delivery: "console" };
  }
  return { delivery: "email" };
};

module.exports = { sendSignupCode, EmailError };

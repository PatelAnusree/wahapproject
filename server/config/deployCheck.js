/** Problems that would only show up after deploying. Logged at startup on Render; never prints values. */
const BLOCKED_SMTP_PORTS = ["25", "465", "587"];

const deploymentWarnings = (env) => {
  const warnings = [];
  const frontend = env.FRONTEND_URL || "";
  if (!frontend || /localhost|127\.0\.0\.1/.test(frontend)) {
    warnings.push("FRONTEND_URL is not the public site address, so browsers will block every request from the site.");
  }
  if (!env.CLOUDINARY_URL && !(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)) {
    warnings.push("Cloudinary is not configured. Uploaded images are on temporary disk and will be lost on restart.");
  }
  if (env.BREVO_API_KEY) {
    if (!env.SMTP_FROM) warnings.push("SMTP_FROM is not set. Brevo needs a verified sender address, so sign-up codes cannot be sent.");
  } else if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    warnings.push("Email is not configured, so new people cannot receive a sign-up code. Set BREVO_API_KEY and SMTP_FROM.");
  } else if (BLOCKED_SMTP_PORTS.includes(String(env.SMTP_PORT || 587))) {
    warnings.push("Render's free plan blocks SMTP ports 25, 465 and 587. Set BREVO_API_KEY instead, use a provider that offers port 2525, or a paid plan.");
  }
  return warnings;
};

module.exports = { deploymentWarnings };

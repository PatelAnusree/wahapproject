/**
 * The only place that reads JWT_SECRET. All tokens are signed and verified here,
 * so both sides always use the same secret and algorithm.
 */
const jwt = require("jsonwebtoken");

const MIN_SECRET_LENGTH = 32;
const ALGORITHM = "HS256";
// Matches example values, including the default that setup.js used to write.
const PLACEHOLDER = /change[-_ ]?(me|in[-_ ]?production)|jwt[-_ ]?secret|your[-_ ]?secret/i;

const HOW_TO_FIX =
  "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\" " +
  "and set it as JWT_SECRET in the root .env file (or your host's environment settings).";

const getJwtSecret = () => {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (!secret) throw new Error(`JWT_SECRET is not set. ${HOW_TO_FIX}`);
  if (PLACEHOLDER.test(secret)) throw new Error(`JWT_SECRET is a publicly known placeholder. ${HOW_TO_FIX}`);
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET is too short (minimum ${MIN_SECRET_LENGTH} characters). ${HOW_TO_FIX}`);
  }
  return secret;
};

const signJwt = (payload, options) => jwt.sign(payload, getJwtSecret(), { ...options, algorithm: ALGORITHM });

const verifyJwt = (token) => jwt.verify(token, getJwtSecret(), { algorithms: [ALGORITHM] });

module.exports = { getJwtSecret, signJwt, verifyJwt };

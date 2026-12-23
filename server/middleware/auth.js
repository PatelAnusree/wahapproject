const User = require("../models/user");
const { verifyJwt, getJwtSecret } = require("../services/jwt");

const authError = (message) => Object.assign(new Error(message), { isAuthError: true });

/**
 * Resolve a JWT to its user document (minus password).
 * Throws an error with isAuthError when the token is not acceptable.
 */
const resolveUserFromToken = async (token) => {
  getJwtSecret(); // A server misconfiguration must not look like a bad token.

  let decoded;
  try {
    decoded = verifyJwt(token);
  } catch (err) {
    throw authError(
      err.name === "TokenExpiredError"
        ? "Session expired. Please sign in again."
        : "Invalid token. Please sign in again."
    );
  }

  const user = await User.findById(decoded.userId).select("-password");
  if (!user) throw authError("User no longer exists.");

  // Token times are whole seconds, so compare in seconds.
  if (user.passwordChangedAt && decoded.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
    throw authError("Password was changed. Please sign in again.");
  }
  return user;
};

const readBearerToken = (req) => {
  const header = req.headers.authorization;
  return header && header.startsWith("Bearer ") ? header.split(" ")[1] : null;
};

/**
 * authenticateUser
 * Verifies the JWT from the Authorization header.
 * Attaches the full user document (minus password) to req.user.
 */
const authenticateUser = async (req, res, next) => {
  const token = readBearerToken(req);
  if (!token) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }

  try {
    req.user = await resolveUserFromToken(token);
  } catch (error) {
    if (error.isAuthError) {
      return res.status(401).json({ success: false, message: error.message });
    }
    console.error("Auth middleware error:", error);
    return res.status(500).json({ success: false, message: "Server error during authentication." });
  }
  return next();
};

/**
 * optionalAuth
 * For public routes that show more to some users. A missing or bad token means "anonymous".
 */
const optionalAuth = async (req, _res, next) => {
  const token = readBearerToken(req);
  if (token) {
    try {
      req.user = await resolveUserFromToken(token);
    } catch (error) {
      if (!error.isAuthError) return next(error);
    }
  }
  return next();
};

/**
 * authorizeRoles(...roles)
 * Must be called after authenticateUser.
 * Usage: authorizeRoles("admin") or authorizeRoles("admin", "organizer")
 */
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Requires role: ${roles.join(" or ")}.`,
      });
    }
    next();
  };
};

module.exports = { authenticateUser, optionalAuth, authorizeRoles, resolveUserFromToken };

const multer = require("multer");

// Express recognises error handlers by their four arguments.
// eslint-disable-next-line no-unused-vars
module.exports = (err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      code: err.code,
      message: tooLarge ? "Image is too large. The limit is 10 MB." : "Invalid upload.",
    });
  }

  const status = err.status || err.statusCode || (err.message === "Not allowed by CORS" ? 403 : 500);
  if (status >= 500) console.error("UNHANDLED ERROR:", err);

  return res.status(status).json({
    success: false,
    code: err.code || (status >= 500 ? "SERVER_ERROR" : "BAD_REQUEST"),
    message: status >= 500 ? "Server error." : err.message,
  });
};

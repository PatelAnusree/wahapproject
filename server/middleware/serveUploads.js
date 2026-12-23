const fs = require("fs");
const path = require("path");
const express = require("express");
const { uploadDir } = require("../services/storage/local");
const { detectMime } = require("../services/imageFile");

const HEADER_BYTES = 4096;

const readHead = (filePath) => {
  const fd = fs.openSync(filePath, "r");
  try {
    const buffer = Buffer.alloc(HEADER_BYTES);
    return buffer.subarray(0, fs.readSync(fd, buffer, 0, HEADER_BYTES, 0));
  } finally {
    fs.closeSync(fd);
  }
};

/**
 * Serves uploaded images. The sandbox policy stops any HTML or SVG uploaded
 * before content checks existed from running script when opened directly.
 */
const setHeaders = (res, filePath) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:");

  // Some early uploads were saved without a file extension.
  if (!path.extname(filePath)) {
    res.setHeader("Content-Type", detectMime(readHead(filePath)) || "application/octet-stream");
  }
};

let handler;
const serveUploads = (req, res, next) => {
  handler = handler || express.static(uploadDir(), { setHeaders, index: false });
  return handler(req, res, next);
};

module.exports = { serveUploads };

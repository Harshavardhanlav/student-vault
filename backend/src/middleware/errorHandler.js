export function notFound(req, res) {
  res.status(404).json({ message: "Route not found" });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  const status =
    err.status ||
    (err.name === "CastError"
      ? 400
      : err.name === "MulterError"
        ? err.code === "LIMIT_FILE_SIZE"
          ? 413
          : 400
        : 500);
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  const message =
    status >= 500
      ? "Internal server error"
      : err.name === "CastError"
        ? "Invalid identifier"
        : err.message;
  res.status(status).json({ message });
}

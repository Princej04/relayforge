function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Prisma: the record to update does not exist
  const status = err.code === 'P2025' ? 404 : err.statusCode || 500;
  let message = err.message;
  if (err.code === 'P2025') message = 'Resource not found';
  if (status >= 500) {
    console.error(err);
    message = 'Internal server error';
  }

  res.status(status).json({ success: false, error: { message, details: err.details } });
}

module.exports = errorHandler;
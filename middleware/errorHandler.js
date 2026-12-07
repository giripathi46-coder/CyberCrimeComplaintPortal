const multer = require('multer');
const { cleanupUploadedFiles } = require('./upload');

class AppError extends Error {
  constructor(message, statusCode = 500, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
}

function errorHandler(err, req, res, next) {
  if (req.files) {
    cleanupUploadedFiles(req.files);
  } else if (req.file) {
    cleanupUploadedFiles([req.file]);
  }

  if (err instanceof multer.MulterError) {
    let message = err.customMessage || 'File upload error.';
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `Uploaded file exceeds the maximum allowed size of ${process.env.MAX_FILE_SIZE_MB || 5} MB.`;
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = `Too many files uploaded. Maximum allowed is ${process.env.MAX_FILES_PER_UPLOAD || 5} files per upload.`;
    }
    return res.status(400).json({
      success: false,
      message,
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON request payload.',
    });
  }

  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      success: false,
      message: 'A record with this unique value already exists.',
    });
  }

  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({
      success: false,
      message: 'Referenced record does not exist.',
    });
  }

  const statusCode = err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    message: err.isOperational || !isProd ? err.message : 'An unexpected internal server error occurred.',
    ...(err.details ? { errors: err.details } : {}),
  });
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler,
};

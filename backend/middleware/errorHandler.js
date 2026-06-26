const logger = require('../config/logger');

// 自定义错误类
class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// 错误处理中间件
const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // 记录错误日志
  logger.error(`${err.name}: ${err.message}`, {
    stack: err.stack,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    userId: req.user?.id
  });

  // SQLite错误处理
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    const message = '数据已存在，请勿重复创建';
    error = new AppError(message, 400, 'DUPLICATE_ENTRY');
  }

  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
    const message = '关联数据不存在';
    error = new AppError(message, 400, 'FOREIGN_KEY_ERROR');
  }

  // JWT错误处理
  if (err.name === 'JsonWebTokenError') {
    const message = '无效的认证令牌';
    error = new AppError(message, 401, 'INVALID_TOKEN');
  }

  if (err.name === 'TokenExpiredError') {
    const message = '认证令牌已过期';
    error = new AppError(message, 401, 'TOKEN_EXPIRED');
  }

  // 验证错误处理
  if (err.isJoi) {
    const message = err.details.map(detail => detail.message).join(', ');
    error = new AppError(message, 400, 'VALIDATION_ERROR');
  }

  // 文件上传错误处理
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = '文件大小超过限制';
    error = new AppError(message, 400, 'FILE_TOO_LARGE');
  }

  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    const message = '不支持的文件字段';
    error = new AppError(message, 400, 'UNEXPECTED_FILE');
  }

  // 网络错误处理
  if (err.code === 'ECONNREFUSED') {
    const message = '外部服务连接失败';
    error = new AppError(message, 503, 'SERVICE_UNAVAILABLE');
  }

  if (err.code === 'ETIMEDOUT') {
    const message = '请求超时';
    error = new AppError(message, 504, 'REQUEST_TIMEOUT');
  }

  // 默认错误
  const statusCode = error.statusCode || 500;
  const message = error.message || '服务器内部错误';
  const code = error.code || 'INTERNAL_ERROR';

  // 开发环境返回详细错误信息
  const response = {
    success: false,
    message,
    code,
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
      details: error
    })
  };

  res.status(statusCode).json(response);
};

// 404错误处理
const notFound = (req, res, next) => {
  const error = new AppError(`请求的资源不存在: ${req.originalUrl}`, 404, 'NOT_FOUND');
  next(error);
};

// 异步错误包装器
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = errorHandler;
module.exports.AppError = AppError;
module.exports.notFound = notFound;
module.exports.asyncHandler = asyncHandler;
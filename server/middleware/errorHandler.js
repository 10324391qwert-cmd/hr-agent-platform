/**
 * 统一错误处理中间件
 */
const { logger } = require('../utils/logger');

/**
 * 业务错误类 — 携带 HTTP 状态码
 * 用法：throw new BusinessError('用户名已存在', 409)
 */
class BusinessError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'BusinessError';
    this.status = status;
  }
}

function errorHandler(err, req, res, _next) {
  // 记录详细错误信息到日志
  logger.error(
    `${req.method} ${req.path} 失败`,
    'errorHandler',
    {
      message: err.message,
      stack: err.stack,
      user: req.user?.id,
      body: req.body,
      query: req.query,
    }
  );

  const status = err.status || 500;
  const message = err.message || String(err);

  // 响应体不暴露堆栈信息（即使非生产环境也只返回错误消息）
  res.status(status).json({
    success: false,
    error: message,
  });
}

/**
 * 异步路由包装器 — 自动捕获 async 错误
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { errorHandler, asyncHandler, BusinessError };

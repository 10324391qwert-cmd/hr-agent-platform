/**
 * 统一日志工具
 * 支持日志级别、格式化输出、文件记录（可选）
 */

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const currentLevel = process.env.LOG_LEVEL || 'info';
const shouldLog = (level) => LOG_LEVELS[level] <= LOG_LEVELS[currentLevel];

const formatMessage = (level, module, message, data) => {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level.toUpperCase()}]`;
  const moduleInfo = module ? `[${module}]` : '';
  const dataStr = data ? ` ${JSON.stringify(data)}` : '';
  return `${prefix} ${moduleInfo} ${message}${dataStr}`;
};

const logger = {
  error: (message, module, data) => {
    if (shouldLog('error')) {
      console.error(formatMessage('error', module, message, data));
    }
  },
  
  warn: (message, module, data) => {
    if (shouldLog('warn')) {
      console.warn(formatMessage('warn', module, message, data));
    }
  },
  
  info: (message, module, data) => {
    if (shouldLog('info')) {
      console.log(formatMessage('info', module, message, data));
    }
  },
  
  debug: (message, module, data) => {
    if (shouldLog('debug')) {
      console.log(formatMessage('debug', module, message, data));
    }
  },
};

module.exports = { logger };

/**
 * 工具函数
 */

function safeJSON(str, fallback) {
  try { return JSON.parse(str || '[]'); } catch { return fallback; }
}

module.exports = { safeJSON };

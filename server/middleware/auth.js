/**
 * JWT 鉴权中间件
 * 用法：
 *   const { verifyToken, requireRole } = require('./middleware/auth');
 *   router.use(verifyToken);                          // 全局鉴权
 *   router.use(requireRole('admin', 'hr_manager'));  // 按角色鉴权
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { queryOne, queryRows } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '8h';

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.warn('⚠️  警告：生产环境未设置 JWT_SECRET，已使用随机值（重启后会失效）');
  console.warn('   请设置环境变量 JWT_SECRET，至少 32 位随机字符串');
  console.warn('   生成方法：node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
}

/**
 * 生成 JWT token
 */
function generateToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * 验证 JWT token 中间件
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: '未提供认证令牌，请先登录' });
  }
  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // 从 DB 加载最新用户信息
    const rows = queryRows('SELECT id, username, name, role_id, status FROM users WHERE id = ?', [decoded.sub]);
    if (!rows.length) {
      return res.status(401).json({ success: false, error: '用户不存在或已被删除' });
    }
    const u = rows[0];
    if (u.status !== 'active') {
      return res.status(403).json({ success: false, error: '账号已被禁用' });
    }
    // 获取角色信息
    const roleRows = queryRows('SELECT name, permissions FROM roles WHERE id = ?', [u.role_id]);
    req.user = {
      id: u.id,
      username: u.username,
      name: u.name,
      roleId: u.role_id,
      role: roleRows.length ? roleRows[0].name : '',
      permissions: roleRows.length ? JSON.parse(roleRows[0].permissions || '[]') : [],
    };
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: '令牌已过期，请重新登录', code: 'TOKEN_EXPIRED' });
    }
    return res.status(401).json({ success: false, error: '令牌无效', code: 'TOKEN_INVALID' });
  }
}

/**
 * 角色鉴权中间件（可组合）
 * 用法：requireRole('admin', 'hr_manager')
 *      requireRole()  — 任意已登录用户
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: '未认证' });
    }
    // admin 拥有所有权限
    if (req.user.role === 'admin') return next();
    if (allowedRoles.length === 0) return next();
    if (allowedRoles.includes(req.user.role)) return next();
    return res.status(403).json({ success: false, error: '权限不足' });
  };
}

module.exports = { generateToken, verifyToken, requireRole, JWT_SECRET, JWT_EXPIRES_IN };

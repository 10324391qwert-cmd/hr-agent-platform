/**
 * 认证路由 — 登录、获取当前用户、修改密码
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { queryRows, queryOne, runWrite } = require('../db');
const { generateToken, verifyToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * POST /api/auth/login
 * Body: { username, password }
 */
router.post('/login', asyncHandler((req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ success: false, error: '请输入用户名和密码' });
  }

  const rows = queryRows('SELECT id, username, name, role_id, password_hash, status FROM users WHERE username = ?', [username]);
  if (!rows.length) {
    return res.status(401).json({ success: false, error: '用户名或密码错误' });
  }

  const user = rows[0];

  if (!user.password_hash) {
    return res.status(401).json({ success: false, error: '用户名或密码错误' });
  }

  if (!bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ success: false, error: '用户名或密码错误' });
  }

  // 检查状态
  if (user.status !== 'active') {
    return res.status(403).json({ success: false, error: '账号已被禁用，请联系管理员' });
  }

  // 获取角色
  const roleRows = queryRows('SELECT name, label, permissions FROM roles WHERE id = ?', [user.role_id]);
  const role = roleRows.length ? roleRows[0] : { name: '', label: '', permissions: '[]' };

  // 更新 last_login
  runWrite('UPDATE users SET last_login = ? WHERE id = ?', [new Date().toISOString(), user.id]);

  // 生成 token
  const token = generateToken({
    sub: user.id,
    username: user.username,
    role: role.name,
  });

  res.json({
    success: true,
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        roleId: user.role_id,
        roleName: role.label,
        role: role.name,
        permissions: JSON.parse(role.permissions || '[]'),
      },
    },
  });
}));

/**
 * GET /api/auth/me
 * 返回当前用户信息（需鉴权）
 */
router.get('/me', verifyToken, asyncHandler((req, res) => {
  const rows = queryRows('SELECT id, username, name, email, phone, role_id, department, status, avatar, last_login FROM users WHERE id = ?', [req.user.id]);
  if (!rows.length) return res.status(404).json({ success: false, error: '用户不存在' });

  const u = rows[0];
  const roleRows = queryRows('SELECT name, label, permissions FROM roles WHERE id = ?', [u.role_id]);
  const role = roleRows.length ? roleRows[0] : { name: '', label: '', permissions: '[]' };

  res.json({
    success: true,
    data: {
      id: u.id,
      username: u.username,
      name: u.name,
      email: u.email,
      phone: u.phone,
      roleId: u.role_id,
      roleName: role.label,
      role: role.name,
      permissions: JSON.parse(role.permissions || '[]'),
      department: u.department,
      status: u.status,
      avatar: u.avatar,
      lastLogin: u.last_login,
    },
  });
}));

/**
 * PUT /api/auth/password
 * 修改自己的密码（需鉴权）
 * Body: { oldPassword, newPassword }
 */
router.put('/password', verifyToken, asyncHandler((req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ success: false, error: '请输入旧密码和新密码' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, error: '新密码至少 6 位' });
  }

  const rows = queryRows('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows.length) return res.status(404).json({ success: false, error: '用户不存在' });

  const user = rows[0];
  if (user.password_hash && !bcrypt.compareSync(oldPassword, user.password_hash)) {
    return res.status(401).json({ success: false, error: '旧密码错误' });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  runWrite('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [hash, new Date().toISOString(), req.user.id]);
  res.json({ success: true, message: '密码修改成功' });
}));

/**
 * POST /api/auth/reset-password  (管理员专用)
 * 重置其他用户密码
 * Body: { userId, newPassword }
 */
router.post('/reset-password', verifyToken, asyncHandler((req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ success: false, error: '仅管理员可重置密码' });
  }
  const { userId, newPassword } = req.body;
  if (!userId || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, error: '请指定用户和新密码（至少6位）' });
  }
  const hash = bcrypt.hashSync(newPassword, 10);
  runWrite('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [hash, new Date().toISOString(), userId]);
  res.json({ success: true, message: '密码已重置' });
}));

module.exports = router;

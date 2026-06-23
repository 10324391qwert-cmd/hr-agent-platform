/**
 * 用户路由
 * 密码字段：createUser / updateUser 时自动哈希
 */

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { getAllUsers, getUserById, createUser, updateUser, deleteUser } = require('../services/userService');
const { asyncHandler } = require('../middleware/errorHandler');

router.get('/', asyncHandler((req, res) => {
  res.json({ success: true, data: getAllUsers() });
}));

router.get('/:id', asyncHandler((req, res) => {
  const user = getUserById(req.params.id);
  if (!user) return res.status(404).json({ success: false, error: '用户不存在' });
  res.json({ success: true, data: user });
}));

router.post('/', asyncHandler((req, res) => {
  // 支持传入 password，自动哈希存储
  const { password, ...rest } = req.body;
  const result = createUser({
    ...rest,
    password_hash: password ? bcrypt.hashSync(password, 10) : null,
  });
  res.status(201).json({ success: true, data: result });
}));

router.put('/:id', asyncHandler((req, res) => {
  const { password, ...rest } = req.body;
  const data = { ...rest };
  if (password) {
    data.password_hash = bcrypt.hashSync(password, 10);
  }
  updateUser(req.params.id, data);
  res.json({ success: true, data: {} });
}));

router.delete('/:id', asyncHandler((req, res) => {
  deleteUser(req.params.id);
  res.json({ success: true, data: {} });
}));

module.exports = router;

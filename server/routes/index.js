/**
 * 路由汇总挂载
 * 
 * 鉴权策略：
 *   - 公开路由：/api/auth/login（登录）、/api/health（健康检查）
 *   - 受保护路由：其余所有 /api/* 路由均需 JWT token
 *   - 管理员路由：/api/users、/api/roles 需 admin 角色
 */

const express = require('express');
const resumes = require('./resumes');
const jds = require('./jds');
const users = require('./users');
const roles = require('./roles');
const ai = require('./ai');
const auth = require('./auth');
const stats = require('./stats');
const { queryRows } = require('../db');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken, requireRole } = require('../middleware/auth');

module.exports = function mountRoutes(app) {
  // ===== 公开路由（无需鉴权）=====

  // 登录
  app.use('/api/auth', auth);

  // ===== 受保护路由（需 JWT 鉴权）=====

  // 简历 CRUD — 所有登录用户可访问
  app.use('/api/resumes', verifyToken, resumes);
  // /api/tags — 独立端点（与简历关联）
  app.get('/api/tags', verifyToken, asyncHandler((req, res) => {
    const rows = queryRows('SELECT tags FROM resumes WHERE tags IS NOT NULL AND tags != \'[]\'');
    const tagSet = new Set();
    rows.forEach(row => {
      try {
        const tags = JSON.parse(row.tags || '[]');
        tags.forEach(t => t && tagSet.add(t));
      } catch {}
    });
    res.json({ success: true, data: Array.from(tagSet).sort() });
  }));

  // JD — 所有登录用户可读，hr_manager+ 可写
  app.use('/api/jds', verifyToken, jds);

  // 用户管理 — 仅 admin + hr_manager
  app.use('/api/users', verifyToken, requireRole('admin', 'hr_manager'), users);

  // 角色管理 — 仅 admin
  app.use('/api/roles', verifyToken, requireRole('admin'), roles);

  // AI + Settings — 所有登录用户可访问（AI 解析/评分），设置需 admin
  app.use('/api', verifyToken, ai);

  // 统计 — 所有登录用户可访问
  app.use('/api', verifyToken, stats);
};

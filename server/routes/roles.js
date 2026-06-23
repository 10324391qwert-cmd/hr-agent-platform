/**
 * 角色路由
 */

const express = require('express');
const router = express.Router();
const { getAllRoles, createRole, updateRole, deleteRole } = require('../services/roleService');
const { asyncHandler } = require('../middleware/errorHandler');

router.get('/', asyncHandler((req, res) => {
  res.json({ success: true, data: getAllRoles() });
}));

router.post('/', asyncHandler((req, res) => {
  const result = createRole(req.body);
  res.status(201).json({ success: true, data: result });
}));

router.put('/:id', asyncHandler((req, res) => {
  updateRole(req.params.id, req.body);
  res.json({ success: true });
}));

router.delete('/:id', asyncHandler((req, res) => {
  deleteRole(req.params.id);
  res.json({ success: true });
}));

module.exports = router;

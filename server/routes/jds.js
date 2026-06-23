/**
 * JD 路由
 */

const express = require('express');
const router = express.Router();
const { getAllJds, getJdById, upsertJd, updateJd, deleteJd, batchDeleteJds } = require('../services/jdService');
const { asyncHandler } = require('../middleware/errorHandler');

router.get('/', asyncHandler((req, res) => {
  res.json({ success: true, data: getAllJds() });
}));

router.get('/:id', asyncHandler((req, res) => {
  const jd = getJdById(req.params.id);
  if (!jd) return res.status(404).json({ success: false, error: 'JD 不存在' });
  res.json({ success: true, data: jd });
}));

router.post('/', asyncHandler((req, res) => {
  const result = upsertJd(req.body);
  res.status(201).json({ success: true, data: result });
}));

router.put('/:id', asyncHandler((req, res) => {
  updateJd(req.params.id, req.body);
  res.json({ success: true, data: {} });
}));

router.delete('/:id', asyncHandler((req, res) => {
  deleteJd(req.params.id);
  res.json({ success: true, data: {} });
}));

router.post('/batch-delete', asyncHandler((req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ success: false, error: '请提供要删除的 ID 列表' });
  const deletedCount = batchDeleteJds(ids);
  res.json({ success: true, data: { deletedCount } });
}));

module.exports = router;

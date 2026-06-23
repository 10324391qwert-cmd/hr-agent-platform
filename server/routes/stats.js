/**
 * 统计路由
 */

const express = require('express');
const router = express.Router();
const { getStats, getDashboard, getBatches } = require('../services/statsService');
const { asyncHandler } = require('../middleware/errorHandler');

router.get('/stats', asyncHandler((req, res) => {
  res.json({ success: true, data: getStats() });
}));

router.get('/dashboard', asyncHandler((req, res) => {
  res.json({ success: true, data: getDashboard() });
}));

router.get('/batches', asyncHandler((req, res) => {
  res.json({ success: true, data: getBatches() });
}));

module.exports = router;

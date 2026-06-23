/**
 * 统计业务逻辑层
 */

const { queryRows, queryOne } = require('../db');

function getStats() {
  const total = queryOne('SELECT COUNT(*) as c FROM resumes').c;
  const today = new Date().toISOString().split('T')[0];
  const newToday = queryOne(`SELECT COUNT(*) as c FROM resumes WHERE created_at >= ?`, [today + 'T00:00:00']).c;
  const pendingReview = queryOne(`SELECT COUNT(*) as c FROM resumes WHERE status = 'new'`).c;
  const bySource = queryRows('SELECT original_source as source, COUNT(*) as count FROM resumes GROUP BY original_source');
  const byStatus = queryRows('SELECT status, COUNT(*) as count FROM resumes GROUP BY status');

  return { total, newToday, pendingReview, bySource, byStatus };
}

function getDashboard() {
  const total = queryOne('SELECT COUNT(*) as c FROM resumes').c;
  const today = new Date().toISOString().split('T')[0];
  const newToday = queryOne(`SELECT COUNT(*) as c FROM resumes WHERE created_at >= ?`, [today + 'T00:00:00']).c;
  const pendingReview = queryOne(`SELECT COUNT(*) as c FROM resumes WHERE status IN ('new', 'parsed')`).c;

  const sourceDistribution = queryRows(
    'SELECT original_source as source, COUNT(*) as count FROM resumes WHERE original_source IS NOT NULL GROUP BY original_source ORDER BY count DESC'
  );

  let topSkills = [];
  try {
    topSkills = queryRows(
      'SELECT name, COUNT(*) as count FROM resume_skills WHERE name IS NOT NULL AND name != "" GROUP BY name ORDER BY count DESC LIMIT 5'
    );
  } catch { topSkills = []; }

  const byStatus = queryRows('SELECT status, COUNT(*) as count FROM resumes GROUP BY status');

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const recentTrend = queryRows(
    `SELECT DATE(created_at) as date, COUNT(*) as count FROM resumes WHERE created_at >= ? GROUP BY DATE(created_at) ORDER BY date ASC`,
    [sevenDaysAgo]
  );

  return { total, newToday, pendingReview, sourceDistribution, topSkills, byStatus, recentTrend };
}

function getBatches() {
  return queryRows('SELECT * FROM import_batches ORDER BY started_at DESC');
}

module.exports = { getStats, getDashboard, getBatches };

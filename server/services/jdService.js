/**
 * JD 业务逻辑层
 */

const { queryRows, runWrite, persistDB, getDb } = require('../db');
const { safeJSON } = require('../utils/helpers');
const { BusinessError } = require('../middleware/errorHandler');

function rowToJd(obj) {
  for (const key of ['responsibilities', 'requirements', 'skills', 'benefits']) {
    try { obj[key] = JSON.parse(obj[key] || '[]'); } catch { obj[key] = []; }
  }
  return {
    id: obj.id,
    title: obj.title,
    department: obj.department || '',
    level: obj.level || '',
    location: obj.location || '',
    salaryMin: obj.salary_min,
    salaryMax: obj.salary_max,
    description: obj.description || '',
    responsibilities: obj.responsibilities,
    requirements: obj.requirements,
    skills: obj.skills,
    benefits: obj.benefits,
    source: obj.source || 'rule',
    createdAt: obj.created_at,
    updatedAt: obj.updated_at,
  };
}

function getAllJds() {
  const rows = getDb().exec('SELECT * FROM job_descriptions ORDER BY created_at DESC');
  if (!rows[0]) return [];
  const cols = rows[0].columns;
  return rows[0].values.map(row => {
    const obj = {};
    cols.forEach((c, i) => obj[c] = row[i]);
    return rowToJd(obj);
  });
}

function getJdById(id) {
  const rows = getDb().exec('SELECT * FROM job_descriptions WHERE id = ?', [id]);
  if (!rows[0] || rows[0].values.length === 0) return null;
  const cols = rows[0].columns;
  const row = rows[0].values[0];
  const obj = {};
  cols.forEach((c, i) => obj[c] = row[i]);
  return rowToJd(obj);
}

function upsertJd(data) {
  const db = getDb();
  const { id, title, department, level, location, salaryMin, salaryMax, description, responsibilities, requirements, skills, benefits, source } = data;
  if (!title || !title.trim()) throw new BusinessError('岗位名称不能为空', 400);

  const jdId = id || `jd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();

  const existing = db.exec('SELECT 1 FROM job_descriptions WHERE id = ?', [jdId]);
  if (existing[0] && existing[0].values.length > 0) {
    runWrite(
      `UPDATE job_descriptions SET title=?, department=?, level=?, location=?, salary_min=?, salary_max=?, description=?, responsibilities=?, requirements=?, skills=?, benefits=?, source=?, updated_at=? WHERE id=?`,
      [title, department || '', level || '', location || '', salaryMin || null, salaryMax || null, description || '',
        JSON.stringify(responsibilities || []), JSON.stringify(requirements || []), JSON.stringify(skills || []),
        JSON.stringify(benefits || []), source || 'rule', now, jdId]
    );
  } else {
    runWrite(
      `INSERT INTO job_descriptions (id, title, department, level, location, salary_min, salary_max, description, responsibilities, requirements, skills, benefits, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [jdId, title, department || '', level || '', location || '', salaryMin || null, salaryMax || null, description || '',
        JSON.stringify(responsibilities || []), JSON.stringify(requirements || []), JSON.stringify(skills || []),
        JSON.stringify(benefits || []), source || 'rule', now, now]
    );
  }
  return { id: jdId };
}

function updateJd(id, data) {
  const { title, department, level, location, salaryMin, salaryMax, description, responsibilities, requirements, skills, benefits } = data;
  const now = new Date().toISOString();
  runWrite(
    `UPDATE job_descriptions SET title=?, department=?, level=?, location=?, salary_min=?, salary_max=?, description=?, responsibilities=?, requirements=?, skills=?, benefits=?, updated_at=? WHERE id=?`,
    [title, department || '', level || '', location || '', salaryMin || null, salaryMax || null, description || '',
      JSON.stringify(responsibilities || []), JSON.stringify(requirements || []), JSON.stringify(skills || []),
      JSON.stringify(benefits || []), now, id]
  );
}

function deleteJd(id) {
  runWrite('DELETE FROM job_descriptions WHERE id = ?', [id]);
}

function batchDeleteJds(ids) {
  const db = getDb();
  const placeholders = ids.map(() => '?').join(',');
  db.exec(`DELETE FROM job_descriptions WHERE id IN (${placeholders})`, ids);
  persistDB();
  return ids.length;
}

module.exports = { getAllJds, getJdById, upsertJd, updateJd, deleteJd, batchDeleteJds };

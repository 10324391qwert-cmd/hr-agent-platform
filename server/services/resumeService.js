/**
 * 简历业务逻辑层
 */

const { queryRows, queryOne, runWrite, persistDB, getDb } = require('../db');
const { safeJSON } = require('../utils/helpers');

function rowToResume(row) {
  if (!row) return null;
  const db = getDb();
  const libraryId = row.library_id;

  const educationRows = db.exec('SELECT * FROM resume_education WHERE resume_id = ?', [libraryId]);
  const workRows = db.exec('SELECT * FROM resume_work_experience WHERE resume_id = ?', [libraryId]);
  const skillRows = db.exec('SELECT * FROM resume_skills WHERE resume_id = ?', [libraryId]);
  const projectRows = db.exec('SELECT * FROM resume_projects WHERE resume_id = ?', [libraryId]);

  const mapRows = (result) => {
    if (!result.length) return [];
    const cols = result[0].columns;
    return result[0].values.map(vals => {
      const obj = {};
      cols.forEach((c, i) => { obj[c] = vals[i]; });
      return obj;
    });
  };

  return {
    libraryId: row.library_id,
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    gender: row.gender,
    age: row.age,
    location: row.location,
    source: row.source,
    sourceId: row.source_id,
    status: row.status,
    importMethod: row.import_method,
    importBatchId: row.import_batch_id,
    originalSource: row.original_source,
    dataQuality: row.data_quality,
    isDuplicate: !!row.is_duplicate,
    duplicateOf: row.duplicate_of,
    tags: safeJSON(row.tags, []),
    notes: row.notes,
    archivedAt: row.archived_at,
    archivedBy: row.archived_by,
    selfEvaluation: row.self_evaluation,
    rawContent: row.raw_content,
    expectedLocation: row.expected_location,
    expectedSalary: row.expected_salary_min != null
      ? { min: row.expected_salary_min, max: row.expected_salary_max }
      : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    education: mapRows(educationRows).map(e => ({
      id: e.id, school: e.school, major: e.major, degree: e.degree,
      startDate: e.start_date, endDate: e.end_date, isFullTime: !!e.is_full_time,
    })),
    workExperience: mapRows(workRows).map(w => ({
      id: w.id, company: w.company, position: w.position, department: w.department,
      startDate: w.start_date, endDate: w.end_date, isCurrent: !!w.is_current,
      description: w.description, achievements: safeJSON(w.achievements, []),
    })),
    skills: mapRows(skillRows).map(s => ({ name: s.name, level: s.level, years: s.years })),
    projects: mapRows(projectRows).map(p => ({
      id: p.id, name: p.name, role: p.role,
      startDate: p.start_date, endDate: p.end_date,
      description: p.description, technologies: safeJSON(p.technologies, []), url: p.url,
    })),
  };
}

function findDuplicate(name, phone, email, sourceId) {
  if (sourceId) {
    const r = queryOne('SELECT * FROM resumes WHERE source_id = ?', [sourceId]);
    if (r) return r;
  }
  if (name && phone) {
    const r = queryOne('SELECT * FROM resumes WHERE name = ? AND phone = ?', [name, phone]);
    if (r) return r;
  }
  if (name && email) {
    const r = queryOne('SELECT * FROM resumes WHERE name = ? AND email = ?', [name, email]);
    if (r) return r;
  }
  return null;
}

function insertResume(record, options = {}) {
  const db = getDb();
  const {
    libraryId, id, name, email, phone, gender, age, location,
    source, sourceId, status, importMethod, importBatchId, originalSource,
    dataQuality, isDuplicate, duplicateOf, tags, notes,
    archivedAt, archivedBy, selfEvaluation, rawContent,
    expectedLocation, expectedSalary, createdAt, updatedAt,
    education = [], workExperience = [], skills = [], projects = []
  } = record;

  const persist = options.skipPersist ? () => {} : persistDB;

  // sql.js 不接受 undefined，统一转为 null；NOT NULL 字段用默认值
  const Null = v => (v === undefined ? null : v);
  const safeId = Null(id) || `resume-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
  const safeLibId = Null(libraryId) || `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;

  db.run(`
    INSERT OR REPLACE INTO resumes (
      library_id, id, name, email, phone, gender, age, location,
      source, source_id, status, import_method, import_batch_id, original_source,
      data_quality, is_duplicate, duplicate_of, tags, notes,
      archived_at, archived_by, self_evaluation, raw_content,
      expected_location, expected_salary_min, expected_salary_max,
      created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `, [
    safeLibId, safeId, Null(name), Null(email), Null(phone), Null(gender),
    Null(age), Null(location), Null(source), Null(sourceId),
    Null(status) || 'new', Null(importMethod), Null(importBatchId), Null(originalSource),
    Null(dataQuality) || 0, isDuplicate ? 1 : 0, Null(duplicateOf),
    JSON.stringify(tags || []), Null(notes),
    Null(archivedAt), Null(archivedBy),
    Null(selfEvaluation), Null(rawContent),
    Null(expectedLocation),
    Null(expectedSalary?.min), Null(expectedSalary?.max),
    Null(createdAt) || new Date().toISOString(), Null(updatedAt) || new Date().toISOString()
  ]);

  db.run('DELETE FROM resume_education WHERE resume_id = ?', [libraryId]);
  db.run('DELETE FROM resume_work_experience WHERE resume_id = ?', [libraryId]);
  db.run('DELETE FROM resume_skills WHERE resume_id = ?', [libraryId]);
  db.run('DELETE FROM resume_projects WHERE resume_id = ?', [libraryId]);

  education.forEach((e, i) => {
    db.run(`INSERT INTO resume_education VALUES (?,?,?,?,?,?,?,?)`, [
      Null(e.id) || `${libraryId}_edu_${i}`, libraryId, Null(e.school) || '', Null(e.major) || '', Null(e.degree) || '',
      Null(e.startDate) || '', Null(e.endDate) || '', e.isFullTime ? 1 : 0
    ]);
  });

  workExperience.forEach((w, i) => {
    db.run(`INSERT INTO resume_work_experience VALUES (?,?,?,?,?,?,?,?,?,?)`, [
      Null(w.id) || `${libraryId}_work_${i}`, libraryId, Null(w.company) || '', Null(w.position) || '', Null(w.department),
      Null(w.startDate) || '', Null(w.endDate) || '', w.isCurrent ? 1 : 0,
      Null(w.description) || '', JSON.stringify(w.achievements || [])
    ]);
  });

  skills.forEach((s, i) => {
    // s 可能是字符串（如 "JavaScript"）或对象（如 {name: "JavaScript", level: "advanced"}）
    const skillObj = typeof s === 'string' ? { name: s } : s;
    db.run(`INSERT INTO resume_skills VALUES (?,?,?,?,?)`, [
      Null(skillObj.id) || `${libraryId}_skill_${i}`, libraryId, Null(skillObj.name) || '', Null(skillObj.level) || '', Null(skillObj.years)
    ]);
  });

  (projects || []).forEach((p, i) => {
    db.run(`INSERT INTO resume_projects VALUES (?,?,?,?,?,?,?,?,?)`, [
      Null(p.id) || `${libraryId}_proj_${i}`, libraryId, Null(p.name) || '', Null(p.role) || '',
      Null(p.startDate) || '', Null(p.endDate) || '', Null(p.description) || '',
      JSON.stringify(p.technologies || []), Null(p.url)
    ]);
  });

  persist();
}

module.exports = { rowToResume, findDuplicate, insertResume };

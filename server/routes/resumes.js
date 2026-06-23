/**
 * 简历路由
 */

const express = require('express');
const multer = require('multer');
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const { queryRows, queryOne, runWrite, persistDB, getDb } = require('../db');
const { rowToResume, findDuplicate, insertResume } = require('../services/resumeService');
const { parseResumeFromText, parsePDF, parseDOCX, parseExcel, chunkExcel, chunkText } = require('../parser');
const { asyncHandler, BusinessError } = require('../middleware/errorHandler');
const {
  runSync, importDownloadedResumes, getBossJobs, getSyncStats, getSyncState,
} = require('../services/bossSyncService');

// ---- BOSS 直聘同步 API ----

// GET /api/resumes/sync-boss/status
router.get('/sync-boss/status', asyncHandler((req, res) => {
  const state = getSyncState();
  const stats = getSyncStats();
  const jobs = getBossJobs();
  res.json({ success: true, data: { ...state, stats, jobs } });
}));

// GET /api/resumes/sync-boss/jobs
router.get('/sync-boss/jobs', asyncHandler((req, res) => {
  const result = getBossJobs();
  res.json({ success: true, data: result });
}));

// POST /api/resumes/sync-boss/refresh
router.post('/sync-boss/refresh', asyncHandler(async (req, res) => {
  const result = await runSync('refresh-jobs', { verbose: true });
  res.json({ success: true, data: result });
}));

// POST /api/resumes/sync-boss/sync-all
router.post('/sync-boss/sync-all', asyncHandler(async (req, res) => {
  const { dryRun, force, max } = req.body;
  const result = await runSync('sync-all', { dryRun, force, max, verbose: true });
  res.json({ success: true, data: result });
}));

// POST /api/resumes/sync-boss/sync-job
router.post('/sync-boss/sync-job', asyncHandler(async (req, res) => {
  const { jobId, dryRun, force, max } = req.body;
  if (!jobId) return res.status(400).json({ success: false, error: '请提供 jobId' });
  const result = await runSync('sync-job', { jobId, dryRun, force, max, verbose: true });
  res.json({ success: true, data: result });
}));

// POST /api/resumes/sync-boss/import
router.post('/sync-boss/import', asyncHandler((req, res) => {
  const result = importDownloadedResumes(req.body);
  if (result.success) {
    res.json({ success: true, data: result.data });
  } else {
    res.status(400).json({ success: false, error: result.error });
  }
}));

// ---- 原有简历 API ----

// GET /api/resumes
router.get('/', asyncHandler((req, res) => {
  let sql = 'SELECT * FROM resumes WHERE 1=1';
  const params = [];
  const { status, source, startDate, endDate, q, tag } = req.query;
  if (status) { sql += ' AND status = ?'; params.push(status); }
  if (source) { sql += ' AND original_source = ?'; params.push(source); }
  if (startDate) { sql += ' AND created_at >= ?'; params.push(startDate); }
  if (endDate)   { sql += ' AND created_at <= ?'; params.push(endDate); }
  if (q) {
    sql += ' AND (name LIKE ? OR email LIKE ? OR phone LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (tag) { sql += ' AND tags LIKE ?'; params.push(`%"${tag}"%`); }
  sql += ' ORDER BY created_at DESC';

  const rows = queryRows(sql, params);
  const resumes = rows.map(rowToResume);
  res.json({ success: true, data: resumes, total: resumes.length });
}));

// GET /api/resumes/:id
router.get('/:id', asyncHandler((req, res) => {
  const row = queryOne('SELECT * FROM resumes WHERE library_id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ success: false, error: '简历不存在' });
  res.json({ success: true, data: rowToResume(row) });
}));

// POST /api/resumes
router.post('/', asyncHandler((req, res) => {
  const resume = req.body;
  const { name, phone, email, sourceId } = resume;
  if (!name || !name.trim()) {
    throw new BusinessError('简历姓名（name）不能为空', 400);
  }
  const dup = findDuplicate(name, phone, email, sourceId);
  if (dup) {
    const updated = { ...resume, libraryId: dup.library_id, isDuplicate: true, updatedAt: new Date().toISOString() };
    insertResume(updated);
    return res.json({ success: true, isDuplicate: true, data: { libraryId: dup.library_id, isDuplicate: true } });
  }
  const libraryId = resume.libraryId || `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
  const id = resume.id || `resume-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
  const now = new Date().toISOString();
  insertResume({ ...resume, libraryId, id, createdAt: resume.createdAt || now, updatedAt: now });
  res.status(201).json({ success: true, isDuplicate: false, data: { id, libraryId, isDuplicate: false } });
}));

// POST /api/resumes/batch
router.post('/batch', asyncHandler((req, res) => {
  const { resumes = [], importMethod, source } = req.body;
  
  // 批量操作数量限制
  const MAX_BATCH_SIZE = parseInt(process.env.MAX_BATCH_SIZE || '100');
  if (resumes.length > MAX_BATCH_SIZE) {
    return res.status(400).json({ 
      success: false, 
      error: `批量导入数量超过限制（最多${MAX_BATCH_SIZE}条）` 
    });
  }
  
  const batchId = `BATCH${Date.now()}`;
  const now = new Date().toISOString();
  // sql.js 不接受 undefined，统一替换
  const Null = v => (v === undefined ? null : v);
  runWrite(`INSERT INTO import_batches VALUES (?,?,?,?,?,?,?,?,?)`, [
    batchId, Null(importMethod), Null(source), resumes.length, 0, 0, now, null, 'running'
  ]);
  let successCount = 0, failCount = 0;
  for (const resume of resumes) {
    try {
      const dup = findDuplicate(resume.name, resume.phone, resume.email, resume.sourceId);
      const libraryId = dup
        ? dup.library_id
        : `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
      const id = resume.id || `resume-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
      insertResume({
        ...resume, id, libraryId, importMethod: importMethod || 'api', importBatchId: batchId,
        originalSource: source || resume.source, isDuplicate: !!dup,
        createdAt: resume.createdAt || now, updatedAt: now,
      });
      successCount++;
    } catch { failCount++; }
  }
  const completedAt = new Date().toISOString();
  runWrite(
    `UPDATE import_batches SET success_count=?, fail_count=?, completed_at=?, status='completed' WHERE id=?`,
    [successCount, failCount, completedAt, batchId]
  );
  res.status(201).json({ success: true, data: { batchId, successCount, failCount, total: resumes.length } });
}));

// POST /api/resumes/chunk-text
router.post('/chunk-text', asyncHandler((req, res) => {
  const { text, source } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ success: false, error: '文本内容为空' });
  const chunks = chunkText(text);
  if (chunks.length === 0) return res.json({ success: false, error: '未识别到有效简历数据' });
  res.json({ success: true, data: { totalChunks: chunks.length, chunks, fileInfo: { name: '文本输入', size: Buffer.byteLength(text, 'utf8'), ext: 'txt', mimeType: 'text/plain' } } });
}));

// POST /api/resumes/chunk-parse
router.post('/chunk-parse', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: '未上传文件' });
  const { originalname, buffer, mimetype, size } = req.file;
  const ext = (originalname || '').split('.').pop().toLowerCase();
  const allowedExts = ['pdf', 'docx', 'xls', 'xlsx', 'txt', 'md'];
  if (!allowedExts.includes(ext)) return res.status(400).json({ success: false, error: `不支持的文件格式: .${ext}` });

  let rawText = '';
  let chunks = [];

  if (ext === 'xls' || ext === 'xlsx') {
    chunks = chunkExcel(buffer);
  } else {
    switch (ext) {
      case 'pdf': rawText = await parsePDF(buffer); break;
      case 'docx': rawText = await parseDOCX(buffer); break;
      case 'txt': case 'md': rawText = buffer.toString('utf-8'); break;
    }
    if (!rawText.trim()) {
      const isPdf = ext === 'pdf';
      const errorMsg = isPdf
        ? '该PDF为扫描件/图片型，无法提取文字。请使用"AI 智能解析"按钮进行视觉解析，或将简历转为文字版PDF后重新上传'
        : '文件内容为空或无法提取文本';
      return res.json({ success: false, error: errorMsg, ext, originalname, isImagePdf: isPdf });
    }
    chunks = chunkText(rawText);
  }
  if (chunks.length === 0) return res.json({ success: false, error: '未识别到有效简历数据' });
  res.json({ success: true, data: { totalChunks: chunks.length, chunks, fileInfo: { name: originalname, size, ext, mimeType: mimetype } } });
}));

// POST /api/resumes/chunk-save
router.post('/chunk-save', asyncHandler((req, res) => {
  const { chunks = [], source = 'upload', importMethod = 'upload' } = req.body;
  if (!chunks.length) return res.status(400).json({ success: false, error: '无有效数据' });

  // 批量操作数量限制
  const MAX_BATCH_SIZE = parseInt(process.env.MAX_BATCH_SIZE || '100');
  if (chunks.length > MAX_BATCH_SIZE) {
    return res.status(400).json({ 
      success: false, 
      error: `批量导入数量超过限制（最多${MAX_BATCH_SIZE}条）` 
    });
  }

  const batchId = `BATCH${Date.now()}`;
  const now = new Date().toISOString();
  let successCount = 0, failCount = 0;
  const results = [];

  runWrite(`INSERT INTO import_batches VALUES (?,?,?,?,?,?,?,?,?)`, [
    batchId, importMethod, source, chunks.length, 0, 0, now, null, 'running'
  ]);

  for (const chunk of chunks) {
    try {
      const libraryId = `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
      const resume = {
        id: chunk.id || `RES${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
        source: chunk.source || source, name: chunk.name || '未知姓名',
        email: chunk.email, phone: chunk.phone, gender: chunk.gender, age: chunk.age, location: chunk.location,
        education: chunk.education || [], workExperience: chunk.workExperience || [],
        skills: chunk.skills || [], certifications: chunk.certifications || [],
        projects: chunk.projects || [], rawContent: chunk.rawContent || '',
        expectedSalary: chunk.expectedSalary || (chunk.expectedSalaryMin || chunk.expectedSalaryMax ? { min: chunk.expectedSalaryMin, max: chunk.expectedSalaryMax } : undefined),
        createdAt: now, updatedAt: now, status: 'parsed', libraryId, importMethod,
        importBatchId: batchId, originalSource: source, isDuplicate: false,
      };
      const dup = findDuplicate(resume.name, resume.phone, resume.email, resume.sourceId);
      if (dup) { resume.libraryId = dup.library_id; resume.isDuplicate = true; }
      insertResume(resume);
      results.push({ libraryId: resume.libraryId, name: resume.name, isDuplicate: resume.isDuplicate });
      successCount++;
    } catch (e) {
      results.push({ name: chunk.name, error: String(e) });
      failCount++;
    }
  }

  const completedAt = new Date().toISOString();
  runWrite(`UPDATE import_batches SET success_count=?, fail_count=?, completed_at=?, status='completed' WHERE id=?`,
    [successCount, failCount, completedAt, batchId]);
  res.status(201).json({ success: true, data: { batchId, successCount, failCount, total: chunks.length, results } });
}));

// POST /api/resumes/parse
router.post('/parse', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: '未上传文件' });
  const { originalname, buffer, mimetype, size } = req.file;
  const ext = (originalname || '').split('.').pop().toLowerCase();
  const allowedExts = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'md'];
  if (!allowedExts.includes(ext)) return res.status(400).json({ success: false, error: `不支持的文件格式: .${ext}` });

  let rawText = '';
  switch (ext) {
    case 'pdf': rawText = await parsePDF(buffer); break;
    case 'docx': rawText = await parseDOCX(buffer); break;
    case 'doc': return res.status(400).json({ success: false, error: '暂不支持 .doc 格式，请转换为 .docx 后上传' });
    case 'xls': case 'xlsx': rawText = parseExcel(buffer); break;
    case 'txt': case 'md': rawText = buffer.toString('utf-8'); break;
    default: return res.status(400).json({ success: false, error: `未知格式: .${ext}` });
  }

  if (!rawText.trim()) {
    const isPdf = ext === 'pdf';
    const errorMsg = isPdf
      ? '该PDF为扫描件/图片型，无法提取文字。请使用"AI 智能解析"按钮进行视觉解析，或将简历转为文字版PDF后重新上传'
      : '文件内容为空或无法提取文本';
    return res.json({ success: false, error: errorMsg, ext, originalname, isImagePdf: isPdf });
  }

  const parsed = parseResumeFromText(rawText);
  const now = new Date().toISOString();
  const resume = {
    id: `RES${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
    source: req.body.source || 'upload', name: parsed.name || originalname.replace(/\.[^/.]+$/, ''),
    email: parsed.email, phone: parsed.phone, gender: parsed.gender, age: parsed.age, location: parsed.location,
    education: parsed.education || [], workExperience: parsed.workExperience || [],
    skills: parsed.skills || [], certifications: parsed.certifications || [],
    projects: parsed.projects || [], rawContent: rawText,
    selfEvaluation: parsed.selfEvaluation || null,
    expectedSalary: parsed.expectedSalary, expectedLocation: parsed.location,
    school: parsed.school || '', major: parsed.major || '', degree: parsed.degree || '',
    createdAt: now, updatedAt: now, status: 'parsed',
  };

  const libraryId = `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
  // 去重检查：name+phone 或 name+email
  const dup = findDuplicate(resume.name, resume.phone, resume.email, resume.sourceId);
  const isDuplicate = !!dup;
  const finalLibraryId = dup ? dup.library_id : libraryId;

  insertResume({
    ...resume, libraryId: finalLibraryId, importMethod: req.body.importMethod || 'upload',
    originalSource: resume.source, isDuplicate, createdAt: now, updatedAt: now,
  });

  res.json({ success: true, data: { libraryId: finalLibraryId, resume, isDuplicate, parsedFields: Object.keys(parsed), fileInfo: { name: originalname, size, ext, mimeType: mimetype } } });
}));

// PATCH /api/resumes/:id/status
const VALID_STATUSES = ['pending', 'parsed', 'reviewing', 'reviewed', 'interviewed', 'offered', 'hired', 'rejected', 'archived'];
router.patch('/:id/status', asyncHandler((req, res) => {
  const { status, notes, tags } = req.body;
  if (status && !VALID_STATUSES.includes(status)) {
    throw new BusinessError(`无效的状态值: ${status}，允许的状态: ${VALID_STATUSES.join(', ')}`, 400);
  }
  const now = new Date().toISOString();
  const row = queryOne('SELECT * FROM resumes WHERE library_id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ success: false, error: '简历不存在' });

  let sql = 'UPDATE resumes SET status = ?, updated_at = ?';
  const params = [status, now];
  if (notes !== undefined) { sql += ', notes = ?'; params.push(notes); }
  if (tags !== undefined)  { sql += ', tags = ?';  params.push(JSON.stringify(tags)); }
  sql += ' WHERE library_id = ?';
  params.push(req.params.id);

  runWrite(sql, params);
  res.json({ success: true, data: {} });
}));

// DELETE /api/resumes/:id
router.delete('/:id', asyncHandler((req, res) => {
  const db = getDb();
  const row = queryOne('SELECT library_id FROM resumes WHERE library_id = ?', [req.params.id]);
  if (!row) return res.status(404).json({ success: false, error: '简历不存在' });

  db.run('DELETE FROM resume_education WHERE resume_id = ?', [req.params.id]);
  db.run('DELETE FROM resume_work_experience WHERE resume_id = ?', [req.params.id]);
  db.run('DELETE FROM resume_skills WHERE resume_id = ?', [req.params.id]);
  db.run('DELETE FROM resume_projects WHERE resume_id = ?', [req.params.id]);
  runWrite('DELETE FROM resumes WHERE library_id = ?', [req.params.id]);
  res.json({ success: true, data: {} });
}));

// POST /api/resumes/batch-delete
router.post('/batch-delete', asyncHandler((req, res) => {
  const db = getDb();
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ success: false, error: '请提供要删除的简历ID列表' });

  let deletedCount = 0;
  const notFound = [];
  for (const id of ids) {
    const row = queryOne('SELECT library_id FROM resumes WHERE library_id = ?', [id]);
    if (!row) { notFound.push(id); continue; }
    db.run('DELETE FROM resume_education WHERE resume_id = ?', [id]);
    db.run('DELETE FROM resume_work_experience WHERE resume_id = ?', [id]);
    db.run('DELETE FROM resume_skills WHERE resume_id = ?', [id]);
    db.run('DELETE FROM resume_projects WHERE resume_id = ?', [id]);
    runWrite('DELETE FROM resumes WHERE library_id = ?', [id]);
    deletedCount++;
  }
  persistDB();
  res.json({ success: true, data: { deletedCount, notFound, total: ids.length } });
}));

module.exports = router;

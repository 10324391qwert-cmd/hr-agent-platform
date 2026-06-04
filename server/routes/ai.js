/**
 * AI 相关路由
 */

const express = require('express');
const multer = require('multer');
const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const { getAIConfig, saveAIConfig, testAI, aiParseText, aiParseFile, aiScoreResume, aiBatchScoreResumes, aiParseJD, aiGenerateJD, aiBatchGenerateJD, saveResumeScore, getResumeScores } = require('../services/aiService');
const { asyncHandler } = require('../middleware/errorHandler');

// GET /api/settings/ai-config
router.get('/settings/ai-config', asyncHandler((_req, res) => {
  res.json({ success: true, data: getAIConfig() });
}));

// PUT /api/settings/ai-config
router.put('/settings/ai-config', asyncHandler((req, res) => {
  saveAIConfig(req.body);
  res.json({ success: true, data: {} });
}));

// POST /api/settings/ai-test
router.post('/settings/ai-test', asyncHandler(async (req, res) => {
  const result = await testAI(req.body);
  res.json({ success: true, data: result });
}));

// POST /api/ai-parse
router.post('/ai-parse', asyncHandler(async (req, res) => {
  const { text, engine } = req.body;
  if (!text || !text.trim()) return res.status(400).json({ success: false, error: '请提供简历文本' });
  const parsed = await aiParseText(text, engine);
  res.json({ success: true, data: parsed });
}));

// POST /api/ai-parse-file
router.post('/ai-parse-file', upload.single('file'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, error: '请上传文件' });
  const { engine } = req.body;
  const result = await aiParseFile(req.file.buffer, req.file.originalname, engine);
  res.json({ success: true, data: result });
}));

// POST /api/ai-score
router.post('/ai-score', asyncHandler(async (req, res) => {
  const { resume, jd } = req.body;
  if (!resume) return res.status(400).json({ success: false, error: '请提供简历数据' });
  const scoreResult = await aiScoreResume(resume, jd);
  res.json({ success: true, data: scoreResult });
}));

// POST /api/scores/batch-get — 批量获取简历评分
router.post('/scores/batch-get', asyncHandler((req, res) => {
  const { resumeIds } = req.body;
  if (!Array.isArray(resumeIds)) return res.status(400).json({ success: false, error: 'resumeIds 必须是数组' });
  const scoreMap = getResumeScores(resumeIds);
  // 转换为 { resumeId: scoreData } 格式
  const result = {};
  for (const [resumeId, scoreData] of scoreMap) {
    result[resumeId] = scoreData;
  }
  res.json({ success: true, data: result });
}));

// POST /api/scores/save — 保存简历评分
router.post('/scores/save', asyncHandler(async (req, res) => {
  const { resumeId, jdId, overallScore, dimensionScores, aiAnalysis, engine } = req.body;
  if (!resumeId) return res.status(400).json({ success: false, error: 'resumeId 不能为空' });
  if (typeof overallScore !== 'number') return res.status(400).json({ success: false, error: 'overallScore 不能为空' });

  const id = await saveResumeScore({
    resumeId,
    jdId: jdId || null,
    overallScore,
    dimensionScores: dimensionScores || [],
    aiAnalysis: aiAnalysis || null,
    engine: engine || 'rule',
    createdAt: new Date().toISOString(),
  });
  res.json({ success: true, data: { id } });
}));

// POST /api/ai-batch-score — 批量 AI 评分（多简历，可选 JD，返回排名列表）
router.post('/ai-batch-score', asyncHandler(async (req, res) => {
  const { resumes, jd } = req.body;
  if (!Array.isArray(resumes) || resumes.length === 0) {
    return res.status(400).json({ success: false, error: '请提供简历数组' });
  }
  if (resumes.length > 50) {
    return res.status(400).json({ success: false, error: '单次批量评分不超过50条' });
  }

  // 若传入 jd.jdText，自动解析筛选标准并挂到 _parsed
  if (jd?.jdText) {
    try {
      const parsed = await aiParseJD(jd.jdText);
      jd._parsed = parsed;
    } catch (e) {
      console.warn('[ai-batch-score] JD 解析失败，继续评分:', e.message);
    }
  }

  const result = await aiBatchScoreResumes(resumes, jd || null);
  res.json({ success: true, data: result });
}));

// POST /api/ai-parse-jd — AI 解析 JD 文本，提取筛选标准卡片
router.post('/ai-parse-jd', asyncHandler(async (req, res) => {
  const { jdText } = req.body;
  if (!jdText || !jdText.trim()) {
    return res.status(400).json({ success: false, error: '请提供 JD 文本' });
  }
  const criteria = await aiParseJD(jdText);
  res.json({ success: true, data: criteria });
}));

// POST /api/ai-generate-jd
router.post('/ai-generate-jd', asyncHandler(async (req, res) => {
  const { jobTitle } = req.body;
  // 修复：先校验类型，再调用 .trim()，避免非字符串类型抛 TypeError 返回 500
  if (!jobTitle || typeof jobTitle !== 'string' || !jobTitle.trim()) {
    return res.status(400).json({ success: false, error: '请提供岗位名称' });
  }
  const jd = await aiGenerateJD(req.body);
  res.json({ success: true, data: jd });
}));

// POST /api/ai-batch-generate-jd
router.post('/ai-batch-generate-jd', asyncHandler(async (req, res) => {
  const { jobs } = req.body;
  if (!Array.isArray(jobs) || jobs.length === 0) return res.status(400).json({ success: false, error: '请提供岗位列表' });
  if (jobs.length > 20) return res.status(400).json({ success: false, error: '单次批量生成不超过20个岗位' });
  const result = await aiBatchGenerateJD(jobs);
  res.json({ success: true, data: result });
}));

module.exports = router;

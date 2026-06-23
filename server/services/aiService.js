/**
 * AI 配置与解析业务逻辑层
 */

const { runWrite, getDb } = require('../db');
const { parseResumeWithAI, testConnection: testAIConnection, generateJDWithAI, scoreResumeWithAI, parseResumeWithVision, httpRequest, extractJSON } = require('../aiParser');

// ============================================================
// 评分结果内存缓存（进程内，避免重复调用AI）
//  key: `${resumeId}::${jdId || 'general'}`, value: { result, expireAt }
// ============================================================
const scoreCache = new Map();
const SCORE_CACHE_TTL = 60 * 60 * 1000; // 1小时

function getCachedScore(resumeId, jdId) {
  const key = `${resumeId}::${jdId || 'general'}`;
  const entry = scoreCache.get(key);
  if (entry && entry.expireAt > Date.now()) {
    return entry.result;
  }
  scoreCache.delete(key);
  return null;
}

function setCachedScore(resumeId, jdId, result) {
  const key = `${resumeId}::${jdId || 'general'}`;
  scoreCache.set(key, { result, expireAt: Date.now() + SCORE_CACHE_TTL });
}

// ============================================================
// JD 解析结果内存缓存（相同JD文本直接返回）
// ============================================================
const jdParseCache = new Map();
const JD_CACHE_TTL = 10 * 60 * 1000; // 10分钟

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return String(hash);
}

function getCachedJdParse(jdText) {
  const key = simpleHash(jdText);
  const entry = jdParseCache.get(key);
  if (entry && entry.expireAt > Date.now()) {
    return entry.result;
  }
  jdParseCache.delete(key);
  return null;
}

function setCachedJdParse(jdText, result) {
  const key = simpleHash(jdText);
  jdParseCache.set(key, { result, expireAt: Date.now() + JD_CACHE_TTL });
  // 限制缓存大小，最多 100 条
  if (jdParseCache.size > 100) {
    const firstKey = jdParseCache.keys().next().value;
    jdParseCache.delete(firstKey);
  }
}

/**
 * AI 解析技能名后处理规范化
 * 清除技能名中的冗余描述（如 "Postman接口测试" → "Postman"）
 */
function normalizeAISkills(skills) {
  if (!Array.isArray(skills)) return skills;

  // 常见技术关键词映射（用于从复合名中提取核心技能名）
  const techMap = {
    'postman': 'Postman', 'jmeter': 'JMeter', 'selenium': 'Selenium',
    'python': 'Python', 'java': 'Java', 'mysql': 'MySQL', 'redis': 'Redis',
    'docker': 'Docker', 'git': 'Git', 'linux': 'Linux', 'nginx': 'Nginx',
    'react': 'React', 'vue': 'Vue', 'angular': 'Angular', 'node': 'Node.js',
    'spring': 'Spring', 'django': 'Django', 'flask': 'Flask',
    'mongodb': 'MongoDB', 'postgresql': 'PostgreSQL', 'oracle': 'Oracle',
    'kafka': 'Kafka', 'rabbitmq': 'RabbitMQ', 'elasticsearch': 'Elasticsearch',
    'jenkins': 'Jenkins', 'kubernetes': 'Kubernetes', 'tomcat': 'Tomcat',
    'maven': 'Maven', 'webpack': 'Webpack', 'vite': 'Vite',
    'junit': 'JUnit', 'testng': 'TestNG',
    'html': 'HTML', 'css': 'CSS', 'sql': 'SQL',
    'photoshop': 'PhotoShop', 'eclipse': 'Eclipse', 'idea': 'IDEA',
    'pycharm': 'PyCharm', 'office': 'Office',
    'tensorflow': 'TensorFlow', 'pytorch': 'PyTorch',
    'android': 'Android', 'ios': 'iOS', 'flutter': 'Flutter',
    'aws': 'AWS', 'azure': 'Azure',
    'mybatis': 'MyBatis', 'springmvc': 'SpringMVC',
    'servlet': 'Servlet', 'jsp': 'JSP', 'jquery': 'jQuery',
  };

  // 需要剥离的中文后缀描述
  const suffixPatterns = [
    /接口测试$/i, /性能测试$/i, /自动化测试$/i, /压力测试$/i, /功能测试$/i, /测试$/i,
    /开发$/i, /编程$/i, /框架$/i, /技术$/i, /工具$/i, /平台$/i, /语言$/i,
    /数据库$/i, /管理$/i, /运维$/i, /部署$/i, /设计$/i, /配置$/i,
    /使用$/i, /应用$/i, /实现$/i, /搭建$/i, /操作$/i, /分析$/i,
  ];

  const normalized = [];
  const seen = new Set();

  for (const skill of skills) {
    let name = typeof skill === 'string' ? skill : (skill.name || '');
    const level = typeof skill === 'string' ? 'intermediate' : (skill.level || 'intermediate');
    name = name.trim();
    if (!name) continue;

    // 策略1：尝试匹配已知技术关键词
    let matched = false;
    for (const [key, standard] of Object.entries(techMap)) {
      if (name.toLowerCase().includes(key)) {
        if (!seen.has(standard)) {
          seen.add(standard);
          normalized.push({ name: standard, level });
        }
        matched = true;
        break;
      }
    }
    if (matched) continue;

    // 策略2：剥离中文后缀描述
    let cleanName = name;
    for (const pat of suffixPatterns) {
      cleanName = cleanName.replace(pat, '');
    }
    cleanName = cleanName.trim();
    if (cleanName.length < 2) continue;

    // 如果剥离后名称变短了，检查是否变成了已知技术
    if (cleanName.toLowerCase() !== name.toLowerCase()) {
      const techKey = cleanName.toLowerCase();
      if (techMap[techKey]) {
        if (!seen.has(techMap[techKey])) {
          seen.add(techMap[techKey]);
          normalized.push({ name: techMap[techKey], level });
        }
        continue;
      }
    }

    // 策略3：保留清理后的名称
    if (!seen.has(cleanName)) {
      seen.add(cleanName);
      normalized.push({ name: cleanName, level });
    }
  }

  return normalized;
}

function getAIConfig() {
  const db = getDb();
  const rows = db.exec("SELECT key, value FROM ai_config");
  const config = {};
  if (rows[0]) {
    for (const [key, value] of rows[0].values) {
      config[key] = value;
    }
  }
  return config;
}

function saveAIConfig(body) {
  const db = getDb();
  const allowedKeys = ['engine', 'ollamaUrl', 'ollamaModel', 'cloudUrl', 'cloudModel', 'cloudApiKey', 'jdModel', 'scoreModel'];
  for (const [key, value] of Object.entries(body)) {
    if (!allowedKeys.includes(key)) continue;
    const exists = db.exec("SELECT 1 FROM ai_config WHERE key = ?", [key]);
    if (exists[0] && exists[0].values.length > 0) {
      runWrite("UPDATE ai_config SET value = ? WHERE key = ?", [String(value), key]);
    } else {
      runWrite("INSERT INTO ai_config (key, value) VALUES (?, ?)", [key, String(value)]);
    }
  }
}

async function testAI(body) {
  const dbConfig = getAIConfig();
  const config = { ...dbConfig, ...body };
  return await testAIConnection(config);
}

async function aiParseText(text, engine) {
  const config = getAIConfig();
  if (engine) config.engine = engine;
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  console.log(`[AI解析] 引擎=${config.engine}, 文本长度=${text.length}`);
  const parsed = await parseResumeWithAI(text, config);
  // 技能名后处理规范化
  if (parsed.skills && Array.isArray(parsed.skills)) {
    parsed.skills = normalizeAISkills(parsed.skills);
  }
  console.log(`[AI解析] 完成, 提取字段: ${Object.keys(parsed).filter(k => parsed[k] !== null && parsed[k] !== undefined).join(', ')}`);
  return parsed;
}

async function aiParseFile(buffer, originalname, engine) {
  const pdfParse = require('pdf-parse');
  const mammoth = require('mammoth');
  const { parseExcel } = require('../parser/fileParser');

  const ext = originalname.split('.').pop().toLowerCase();
  let rawText = '';
  let isImagePdf = false;

  switch (ext) {
    case 'pdf': {
      const pdfData = await pdfParse(buffer);
      rawText = pdfData.text || '';
      if (!rawText.trim()) {
        isImagePdf = true;
        console.log(`[AI解析] 检测到图片型PDF: ${originalname}`);
      }
      break;
    }
    case 'docx': {
      const result = await mammoth.extractRawText({ buffer });
      rawText = result.value || '';
      break;
    }
    case 'doc':
      throw new Error('暂不支持 .doc 格式，请转换为 .docx 后上传');
    case 'xls':
    case 'xlsx':
      rawText = parseExcel(buffer);
      break;
    case 'txt':
    case 'md':
      rawText = buffer.toString('utf-8');
      break;
    default:
      throw new Error(`未知格式: .${ext}`);
  }

  const config = getAIConfig();
  if (engine) config.engine = engine;
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  if (isImagePdf) {
    console.log(`[AI视觉解析] 文件=${originalname}, 引擎=${config.engine}`);
    try {
      const parsed = await parseResumeWithVision(buffer, config);
      console.log(`[AI视觉解析] 完成`);
      return { parsed, rawContent: `[图片型PDF简历 - ${originalname}，通过AI视觉模型解析]`, originalname, parseMode: 'vision' };
    } catch (visionErr) {
      throw new Error(`该PDF为扫描件/图片型，视觉解析失败：${visionErr.message}。建议配置云端API使用视觉模型`);
    }
  }

  if (!rawText.trim()) throw new Error('文件内容为空或无法提取文本');

  console.log(`[AI解析] 文件=${originalname}, 引擎=${config.engine}, 文本长度=${rawText.length}`);
  const parsed = await parseResumeWithAI(rawText, config);
  // 技能名后处理规范化
  if (parsed.skills && Array.isArray(parsed.skills)) {
    parsed.skills = normalizeAISkills(parsed.skills);
  }
  return { parsed, rawContent: rawText, originalname };
}

async function aiScoreResume(resume, jd) {
  const config = getAIConfig();
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  const resumeId = resume.id || resume.libraryId;
  const jdId = jd?.id || null;

  // 检查内存缓存（1小时内同一简历+同一JD 直接返回）
  const cached = getCachedScore(resumeId, jdId);
  if (cached) {
    console.log(`[AI评分] 命中缓存, 候选人=${resume.name || '未知'}, 得分=${cached.overallScore}`);
    return cached;
  }

  console.log(`[AI评分] 引擎=${config.engine}, 候选人=${resume.name || '未知'}, JD=${jd?.title || '无'}`);
  const scoreResult = await scoreResumeWithAI(resume, jd || null, config);
  console.log(`[AI评分] 完成, 综合得分=${scoreResult.overallScore}`);

  // 写入内存缓存
  setCachedScore(resumeId, jdId, scoreResult);

  // 持久化到数据库
  await saveResumeScore({
    resumeId,
    jdId,
    overallScore: scoreResult.overallScore,
    dimensionScores: scoreResult.dimensionScores || [],
    aiAnalysis: scoreResult.aiAnalysis || null,
    engine: config.engine,
  });

  return scoreResult;
}

/**
 * 保存简历评分结果到数据库
 */
async function saveResumeScore(scoreData) {
  const { runWrite } = require('../db');
  const id = `score-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();

  runWrite(
    `INSERT OR REPLACE INTO resume_scores
      (id, resume_id, jd_id, overall_score, dimension_scores, ai_analysis, engine, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      scoreData.resumeId || 'unknown',
      scoreData.jdId || null,
      scoreData.overallScore,
      JSON.stringify(scoreData.dimensionScores || []),
      scoreData.aiAnalysis ? JSON.stringify(scoreData.aiAnalysis) : null,
      scoreData.engine || 'rule',
      scoreData.createdAt || now,
      now,
    ]
  );
  return id;
}

/**
 * 批量获取简历的评分（按 resumeId 列表）
 * @param {string[]} resumeIds
 * @returns {Map<string, object>} resumeId -> scoreData
 */
function getResumeScores(resumeIds) {
  if (!resumeIds || resumeIds.length === 0) return new Map();
  const { getDb } = require('../db');
  const db = getDb();

  const placeholders = resumeIds.map(() => '?').join(',');
  const rows = db.exec(`
    SELECT * FROM resume_scores WHERE resume_id IN (${placeholders})
  `, resumeIds);

  const scoreMap = new Map();
  if (rows.length > 0 && rows[0].values) {
    const columns = rows[0].columns;
    for (const row of rows[0].values) {
      const obj = Object.fromEntries(columns.map((col, i) => [col, row[i]]));
      scoreMap.set(obj.resume_id, {
        id: obj.id,
        resumeId: obj.resume_id,
        jdId: obj.jd_id,
        overallScore: obj.overall_score,
        dimensionScores: JSON.parse(obj.dimension_scores || '[]'),
        aiAnalysis: obj.ai_analysis ? JSON.parse(obj.ai_analysis) : null,
        engine: obj.engine,
        createdAt: obj.created_at,
        updatedAt: obj.updated_at,
      });
    }
  }
  return scoreMap;
}

async function aiGenerateJD(jobData) {
  const config = getAIConfig();
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  console.log(`[AI-JD] 岗位=${jobData.jobTitle}, 引擎=${config.engine}`);
  const jd = await generateJDWithAI(jobData, config);
  console.log(`[AI-JD] 生成完成, 岗位=${jd.title || jobData.jobTitle}`);
  return jd;
}

async function aiBatchGenerateJD(jobs) {
  const config = getAIConfig();
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  console.log(`[AI-JD-BATCH] 批量生成 ${jobs.length} 个岗位, 引擎=${config.engine}`);

  // 构建任务列表（过滤掉空岗位名）
  const tasks = [];
  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    if (!job.jobTitle || (typeof job.jobTitle === 'string' && !job.jobTitle.trim())) {
      tasks.push(Promise.resolve({ ok: false, index: i, jobTitle: job.jobTitle || '', error: '岗位名称为空' }));
    } else {
      tasks.push(
        generateJDWithAI(job, config)
          .then(jd => {
            console.log(`[AI-JD-BATCH] (${i + 1}/${jobs.length}) 成功: ${job.jobTitle}`);
            return { ok: true, index: i, jd };
          })
          .catch(e => {
            console.error(`[AI-JD-BATCH] (${i + 1}/${jobs.length}) 失败: ${e.message}`);
            return { ok: false, index: i, jobTitle: job.jobTitle, error: e.message };
          })
      );
    }
  }

  // 并发控制：最多同时 5 个请求
  const CONCURRENCY = 5;
  const allResults = [];
  for (let offset = 0; offset < tasks.length; offset += CONCURRENCY) {
    const batch = tasks.slice(offset, offset + CONCURRENCY);
    const batchResults = await Promise.all(batch);
    allResults.push(...batchResults);
  }

  // 按 index 排序还原顺序
  allResults.sort((a, b) => a.index - b.index);

  const results = allResults.filter(r => r.ok).map(r => ({ index: r.index, ...r.jd }));
  const errors = allResults.filter(r => !r.ok).map(r => ({ index: r.index, jobTitle: r.jobTitle, error: r.error }));

  console.log(`[AI-JD-BATCH] 批量完成: 成功${results.length}, 失败${errors.length}`);
  return { results, errors };
}

/**
 * 批量 AI 评分（多简历对同一JD）
 * @param {object[]} resumes  简历对象数组
 * @param {object|null} jd    目标JD（可为null）
 * @returns {{ results: object[], errors: object[] }}
 */
/**
 * 批量 AI 评分（多简历对同一JD）—— 并发控制版
 * 最多同时 5 个请求，避免串行等待
 */
async function aiBatchScoreResumes(resumes, jd) {
  const config = getAIConfig();
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  console.log(`[AI批量评分] 共 ${resumes.length} 条简历, JD=${jd?.title || '无'}, 引擎=${config.engine}`);

  const CONCURRENCY = 5;
  const results = [];
  const errors = [];
  let nextIndex = 0;

  /**
   * 处理单条简历评分
   */
  async function scoreOne(resume, index) {
    try {
      console.log(`[AI批量评分] (${index + 1}/${resumes.length}) 候选人=${resume.name || '未知'}`);
      const scoreResult = await scoreResumeWithAI(resume, jd || null, config);

      // 持久化
      await saveResumeScore({
        resumeId: resume.id || resume.libraryId,
        jdId: jd?.id || null,
        overallScore: scoreResult.overallScore,
        dimensionScores: scoreResult.dimensionScores || [],
        aiAnalysis: scoreResult.aiAnalysis || null,
        engine: config.engine,
      });

      return { ok: true, index, resumeId: resume.id || resume.libraryId, name: resume.name, ...scoreResult };
    } catch (e) {
      console.error(`[AI批量评分] (${index + 1}/${resumes.length}) 失败: ${e.message}`);
      return { ok: false, index, resumeId: resume.id || resume.libraryId, name: resume.name, error: e.message };
    }
  }

  /**
   * Worker：不断从 nextIndex 取任务，直到全部完成
   */
  async function worker() {
    while (nextIndex < resumes.length) {
      const i = nextIndex++;
      const r = await scoreOne(resumes[i], i);
      if (r.ok) results.push(r);
      else errors.push({ resumeId: r.resumeId, name: r.name, error: r.error });
    }
  }

  // 启动 CONCURRENCY 个 worker 并发处理
  const workerCount = Math.min(CONCURRENCY, resumes.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  // 按综合得分倒序排名
  results.sort((a, b) => b.overallScore - a.overallScore);
  results.forEach((r, idx) => { r.rank = idx + 1; });

  console.log(`[AI批量评分] 完成: 成功${results.length}, 失败${errors.length}`);
  return { results, errors };
}

/**
 * AI 解析 JD，提取筛选标准卡片
 * @param {string} jdText  JD 原始文本
 * @returns {object} 筛选标准对象
 */
async function aiParseJD(jdText) {
  // 检查 JD 解析缓存（10分钟内相同JD文本直接返回）
  const cached = getCachedJdParse(jdText);
  if (cached) {
    console.log(`[AI-JD-Parse] 命中缓存`);
    return cached;
  }

  const config = getAIConfig();
  if (!config.engine) throw new Error('请先在系统设置中配置 AI 解析引擎');

  const { extractJSON, httpRequest } = require('../aiParser');
  const JD_PARSE_PROMPT = `你是资深 HR 专家，请从以下职位描述（JD）中提取关键筛选标准，以严格 JSON 格式返回。

输出格式：
{
  "mustHave": ["必须满足的条件1","条件2"],
  "niceToHave": ["加分项1","加分项2"],
  "dealBreakers": ["一票否决项1"],
  "keySkills": ["关键技能1","技能2"],
  "experienceYears": 最低年限数字或null,
  "educationLevel": "最低学历要求或null",
  "summary": "一句话描述理想候选人"
}

只输出JSON，不要任何解释。以下是JD内容：
`;

  const engine = config.engine || 'ollama';
  let raw;

  if (engine === 'ollama') {
    const baseUrl = (config.ollamaUrl || 'http://localhost:11434').replace('://localhost:', '://127.0.0.1:');
    const model = config.ollamaModel || 'qwen3:4b';
    const response = await httpRequest(`${baseUrl}/api/chat`, {
      method: 'POST',
      timeout: 120000,
    }, {
      model,
      messages: [
        { role: 'system', content: '你是HR专家，严格输出JSON。/no_think' },
        { role: 'user', content: JD_PARSE_PROMPT + jdText }
      ],
      temperature: 0.1,
      stream: false,
      options: { num_predict: 2048, num_ctx: 4096 }
    });
    if (!response.ok) throw new Error(`Ollama 请求失败 (${response.status}): ${response.text}`);
    const data = JSON.parse(response.text);
    raw = data.message?.content || '';
  } else if (engine === 'cloud') {
    const baseUrl = config.cloudUrl || 'https://api.siliconflow.cn/v1';
    const model = config.cloudModel || 'Qwen/Qwen3-8B';
    const apiKey = config.cloudApiKey;
    if (!apiKey) throw new Error('云端 API 需要配置 API Key');
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: '你是HR专家，严格输出JSON，不要输出任何解释。' },
          { role: 'user', content: JD_PARSE_PROMPT + jdText }
        ],
        temperature: 0.1, max_tokens: 2048,
      }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`云端 API 请求失败 (${response.status}): ${errText}`);
    }
    const data = await response.json();
    raw = data.choices?.[0]?.message?.content || '';
  } else {
    throw new Error(`未知 AI 引擎: ${engine}`);
  }

  const result = extractJSON(raw);
  // 写入 JD 解析缓存
  setCachedJdParse(jdText, result);
  return result;
}

module.exports = { getAIConfig, saveAIConfig, testAI, aiParseText, aiParseFile, aiScoreResume, aiBatchScoreResumes, aiParseJD, aiGenerateJD, aiBatchGenerateJD, saveResumeScore, getResumeScores };

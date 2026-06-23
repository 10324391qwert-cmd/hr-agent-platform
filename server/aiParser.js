/**
 * AI 简历解析服务
 * 支持两种引擎：Ollama（本地） 和 云端 API（SiliconFlow/阿里百炼/OpenAI兼容）
 * 支持视觉解析：图片型PDF通过 qwen-vl 多模态模型解析
 */

const http = require('http');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * 自动检测 Python 可执行路径
 * 优先级：环境变量 PYTHON_PATH > 常见安装目录 > 系统 PATH
 */
function findPython() {
  if (process.env.PYTHON_PATH && fs.existsSync(process.env.PYTHON_PATH)) {
    return process.env.PYTHON_PATH;
  }
  const candidates = [
    'D:\\python\\python.exe',
    'C:\\Python313\\python.exe',
    'C:\\Python312\\python.exe',
    'C:\\Python311\\python.exe',
    'C:\\Python310\\python.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python313', 'python.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python311', 'python.exe'),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return 'python';
}

/**
 * 使用 Node.js http 模块发送请求（避免 undici headers 超时限制）
 */
function httpRequest(url, options = {}, body = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const reqOpts = {
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname,
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: options.timeout || 600000,
    };
    const req = http.request(reqOpts, (res) => {
      let chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('end', () => {
        const responseBody = Buffer.concat(chunks).toString('utf8');
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: responseBody });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('请求超时')); });
    if (body) {
      const data = typeof body === 'string' ? body : JSON.stringify(body);
      req.setHeader('Content-Type', 'application/json');
      req.setHeader('Content-Length', Buffer.byteLength(data));
      req.write(data);
    }
    req.end();
  });
}

const PARSE_PROMPT = `你是一个专业的HR助手，请从以下简历文本中提取关键信息，并以严格的JSON格式返回结果。

要求：
- 所有字段必须存在，若未提及则填 null
- 工作经历按时间倒序排列
- 技能只保留技术类或职业类关键词
- 教育经历按时间倒序排列
- 不添加任何解释或额外文本，只输出JSON

输出格式如下：
{
  "name": "姓名",
  "phone": "手机号",
  "email": "邮箱",
  "gender": "性别（男/女）",
  "age": 年龄数字或null,
  "location": "所在城市",
  "expected_salary_min": 期望最低薪资数字或null,
  "expected_salary_max": 期望最高薪资数字或null,
  "education": [
    {
      "school": "学校名",
      "major": "专业",
      "degree": "学历（本科/硕士/博士/大专/专科等）",
      "startDate": "开始时间 如2020-09",
      "endDate": "结束时间 如2024-06 或 至今"
    }
  ],
  "workExperience": [
    {
      "company": "公司名",
      "position": "职位",
      "department": "部门",
      "startDate": "开始时间",
      "endDate": "结束时间 或 至今",
      "description": "工作描述",
      "achievements": ["成就1", "成就2"]
    }
  ],
  "skills": [
    {
      "name": "技能名",
      "level": "beginner/intermediate/advanced/expert",
      "years": 使用年数或null
    }
  ],
  "certifications": ["证书1", "证书2"],
  "selfEvaluation": "自我评价内容",
  "projects": [
    {
      "name": "项目名",
      "role": "角色",
      "startDate": "开始时间",
      "endDate": "结束时间",
      "description": "项目描述",
      "technologies": ["技术1", "技术2"]
    }
  ]
}

请开始分析：`;

// ============================================================
// Ollama 引擎（本地部署）
// ============================================================

async function parseWithOllama(text, config) {
  let baseUrl = config.ollamaUrl || 'http://localhost:11434';
  // Node.js 的 localhost 可能解析为 IPv6 ::1，而 Ollama 只监听 IPv4 127.0.0.1
  baseUrl = baseUrl.replace('://localhost:', '://127.0.0.1:');
  const model = config.ollamaModel || 'qwen3:4b';

  const response = await httpRequest(`${baseUrl}/api/chat`, {
    method: 'POST',
    timeout: 600000,
  }, {
    model,
    messages: [
      { role: 'system', content: '你是专业HR助手，从简历文本中提取结构化信息，严格输出JSON，不要输出任何其他内容。/no_think' },
      { role: 'user', content: PARSE_PROMPT + '\n' + text }
    ],
    temperature: 0.1,
    stream: false,
    options: {
      num_predict: 4096,
      num_ctx: 4096,
    }
  });

  if (!response.ok) {
    throw new Error(`Ollama 请求失败 (${response.status}): ${response.text}`);
  }

  const data = JSON.parse(response.text);
  const content = data.message?.content || '';

  return extractJSON(content);
}

// ============================================================
// 云端 API 引擎（OpenAI 兼容格式）
// 支持：硅基流动、阿里百炼、DeepSeek 等
// ============================================================

async function parseWithCloud(text, config) {
  const baseUrl = config.cloudUrl || 'https://api.siliconflow.cn/v1';
  const model = config.cloudModel || 'Qwen/Qwen3-8B';
  const apiKey = config.cloudApiKey;

  if (!apiKey) {
    throw new Error('云端 API 需要配置 API Key');
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是专业HR助手，从简历文本中提取结构化信息，严格输出JSON，不要输出任何其他内容。' },
        { role: 'user', content: PARSE_PROMPT + '\n' + text }
      ],
      temperature: 0.1,
      max_tokens: 8192,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(120000), // 2分钟超时
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`云端 API 请求失败 (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';

  return extractJSON(content);
}

// ============================================================
// JSON 提取（容错：模型可能输出额外文本）
// ============================================================

function extractJSON(text) {
  // 去掉 <think...</think> 思考过程（Qwen3/DeepSeek 等模型）
  let cleaned = text.replace(/<think[\s\S]*?<\/think>/g, '').trim();
  // 去掉 <thinking...</thinking> 思考过程（DeepSeek V4 等模型）
  cleaned = cleaned.replace(/<thinking[\s\S]*?<\/thinking>/g, '').trim();
  // 去掉开头可能的 ```json 标记但缺少闭合 ``` 的情况
  cleaned = cleaned.replace(/^```json\s*/i, '').trim();

  // 尝试直接解析
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    // 继续尝试提取
  }

  // 提取 ```json ... ``` 包裹的内容
  const codeBlockMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch (_) {}
  }

  // 提取最外层大括号
  const braceMatch = cleaned.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    try {
      return JSON.parse(braceMatch[0]);
    } catch (_) {}
  }

  throw new Error('无法从模型输出中提取有效 JSON');
}

// ============================================================
// 统一入口
// ============================================================

/**
 * 用 AI 引擎解析简历文本
 * @param {string} text - 简历原始文本
 * @param {object} config - AI 配置 { engine: 'ollama'|'cloud', ... }
 * @returns {Promise<object>} - 结构化简历数据
 */
async function parseResumeWithAI(text, config) {
  if (!text || !text.trim()) {
    throw new Error('简历文本为空');
  }

  // 截断过长文本（保留前 32000 字符）
  const truncated = text.length > 32000 ? text.substring(0, 32000) : text;

  const engine = config.engine || 'ollama';

  if (engine === 'ollama') {
    return parseWithOllama(truncated, config);
  } else if (engine === 'cloud') {
    return parseWithCloud(truncated, config);
  } else {
    throw new Error(`未知的 AI 引擎: ${engine}`);
  }
}

/**
 * 测试 AI 引擎连通性
 * @param {object} config - AI 配置
 * @returns {Promise<{ ok: boolean, message: string, model?: string }>}
 */
async function testConnection(config) {
  const engine = config.engine || 'ollama';

  try {
    if (engine === 'ollama') {
      let baseUrl = config.ollamaUrl || 'http://localhost:11434';
      // Node.js 的 localhost 可能解析为 IPv6 ::1，而 Ollama 只监听 IPv4 127.0.0.1
      baseUrl = baseUrl.replace('://localhost:', '://127.0.0.1:');
      const res = await httpRequest(`${baseUrl}/api/tags`, { method: 'GET', timeout: 10000 });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = JSON.parse(res.text);
      const models = (data.models || []).map(m => m.name);
      const targetModel = config.ollamaModel || 'qwen3:4b';
      const hasModel = models.some(m => m.includes(targetModel.replace(':latest', '')));
      return {
        ok: true,
        message: hasModel
          ? `Ollama 连接成功，已安装 ${models.length} 个模型`
          : `Ollama 连接成功，但未找到模型 ${targetModel}，请先拉取：ollama pull ${targetModel}`,
        models,
      };
    } else {
      const baseUrl = config.cloudUrl || 'https://api.siliconflow.cn/v1';
      const apiKey = config.cloudApiKey;
      if (!apiKey) {
        return { ok: false, message: '请配置 API Key' };
      }
      // 用一个简单请求测试
      const res = await fetch(`${baseUrl}/models`, {
        headers: { 'Authorization': `Bearer ${apiKey}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { ok: false, message: `API 连接失败 (${res.status}): ${errText.substring(0, 200)}` };
      }
      return { ok: true, message: '云端 API 连接成功' };
    }
  } catch (err) {
    if (err.name === 'TimeoutError' || err.code === 'ECONNREFUSED') {
      return {
        ok: false,
        message: engine === 'ollama'
          ? '无法连接 Ollama，请确认已安装并启动（ollama serve）'
          : '无法连接云端 API，请检查网络和 URL',
      };
    }
    return { ok: false, message: `连接测试失败: ${err.message}` };
  }
}

module.exports = { parseResumeWithAI, testConnection, generateJDWithAI, scoreResumeWithAI, parseResumeWithVision, pdfToImages, httpRequest, extractJSON };

// ============================================================
// 视觉解析：图片型PDF → 页面渲染为图片 → qwen-vl 多模态模型解析
// ============================================================

/**
 * 将 PDF buffer 转为页面图片 base64 列表
 * 通过 Python (PyMuPDF) 子进程实现
 * @param {Buffer} pdfBuffer - PDF 二进制数据
 * @param {number} maxPages - 最大页数
 * @returns {Promise<Array<{page: number, base64: string, width: number, height: number}>>}
 */
function pdfToImages(pdfBuffer, maxPages = 5) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, 'pdf_buffer_to_images.py');
    const pythonPath = findPython();

    const child = execFile(pythonPath, [scriptPath, String(maxPages)], {
      maxBuffer: 50 * 1024 * 1024, // 50MB buffer for base64 images
      timeout: 30000,
    }, (error, stdout, stderr) => {
      if (error) {
        reject(new Error(`PDF转图片失败: ${error.message}`));
        return;
      }

      try {
        const lines = stdout.trim().split('\n').filter(l => l.trim());
        const results = [];
        for (const line of lines) {
          const obj = JSON.parse(line);
          if (obj.error) {
            reject(new Error(`PDF转图片失败: ${obj.error}`));
            return;
          }
          results.push(obj);
        }
        resolve(results);
      } catch (e) {
        reject(new Error(`PDF转图片结果解析失败: ${e.message}`));
      }
    });

    // 将 PDF buffer 通过 stdin 传给 Python
    child.stdin.write(pdfBuffer);
    child.stdin.end();
  });
}

/**
 * 用视觉模型解析图片型简历PDF
 * 将PDF页面渲染为图片，通过阿里百炼 qwen-vl 模型解析
 * @param {Buffer} pdfBuffer - PDF 二进制数据
 * @param {object} config - AI 配置（需要云端API，需支持视觉模型）
 * @returns {Promise<object>} - 结构化简历数据
 */
async function parseResumeWithVision(pdfBuffer, config) {
  // 视觉解析目前只支持云端API
  if (config.engine === 'ollama') {
    throw new Error('图片型PDF需要使用云端API引擎（阿里百炼 qwen-vl）进行视觉解析，请先在系统设置中配置云端API');
  }

  const apiKey = config.cloudApiKey;
  if (!apiKey) {
    throw new Error('视觉解析需要配置云端 API Key');
  }

  // 1. 将 PDF 转为图片
  console.log('[视觉解析] 开始将PDF转为图片...');
  const images = await pdfToImages(pdfBuffer, 5);
  console.log(`[视觉解析] 转换完成，共 ${images.length} 页`);

  // 2. 构建多模态请求的 messages
  const content = [
    {
      type: 'text',
      text: PARSE_PROMPT + '\n\n请从以下简历图片中提取信息。这是一份图片型/扫描件简历，请仔细识别图片中的文字内容并提取。'
    }
  ];

  // 添加每页图片
  for (const img of images) {
    content.push({
      type: 'image_url',
      image_url: {
        url: `data:image/jpeg;base64,${img.base64}`
      }
    });
  }

  // 3. 确定模型 — 如果用户配置的模型是普通文本模型，自动切换到视觉模型
  let model = config.cloudModel || 'Qwen/Qwen3-8B';
  const textOnlyModels = [
    'qwen-max', 'qwen-plus', 'qwen-turbo',
    'Qwen/Qwen3-8B', 'Qwen/Qwen3-4B',
    'deepseek-chat', 'deepseek-v4-pro', 'deepseek-v4',
    'deepseek-reasoner',
  ];
  let needVisionModel = false;
  if (textOnlyModels.some(m => model.includes(m))) {
    model = 'qwen2.5-vl-72b-instruct';
    console.log(`[视觉解析] 自动切换模型: ${config.cloudModel} → ${model}`);
    needVisionModel = true;
  }

  // 4. 确定端点 — 视觉模型(qwen-vl)只在阿里百炼可用，强制使用百炼端点
  const DASHSCOPE_URL = 'https://dashscope.aliyuncs.com/compatible-mode/v1';
  let baseUrl = config.cloudUrl || DASHSCOPE_URL;
  if (needVisionModel && !baseUrl.includes('dashscope') && !baseUrl.includes('aliyun')) {
    console.log(`[视觉解析] 自动切换API端点: ${baseUrl} → ${DASHSCOPE_URL}（视觉模型需要百炼）`);
    baseUrl = DASHSCOPE_URL;
  }

  // 5. 调用云端 API（OpenAI 兼容格式）
  console.log(`[视觉解析] 调用模型: ${model}, 端点: ${baseUrl}, 图片数: ${images.length}`);

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是专业HR助手，从简历图片中提取结构化信息，严格输出JSON，不要输出任何其他内容。' },
        { role: 'user', content }
      ],
      temperature: 0.1,
      max_tokens: 8192,
    }),
    signal: AbortSignal.timeout(180000), // 视觉解析给3分钟超时
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`视觉解析 API 请求失败 (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const resultText = data.choices?.[0]?.message?.content || '';

  console.log(`[视觉解析] 完成, 响应长度: ${resultText.length}`);
  return extractJSON(resultText);
}

// ============================================================
// AI JD 生成
// ============================================================

const JD_PROMPT = `你是专业HR助手，根据岗位信息生成JD，严格输出JSON，不要输出任何其他内容，不要思考过程。

输出格式：
{
  "title": "岗位名称",
  "department": "部门",
  "level": "职级",
  "location": "工作地点",
  "salaryMin": 最低月薪数字或null,
  "salaryMax": 最高月薪数字或null,
  "description": "1-2句话概括",
  "responsibilities": ["职责1","职责2","职责3","职责4","职责5"],
  "requirements": ["要求1","要求2","要求3","要求4","要求5"],
  "skills": ["技能1","技能2","技能3","技能4","技能5"],
  "benefits": ["福利1","福利2","福利3","福利4","福利5"]
}

要求：职责5条、要求5条、技能5项、福利5条，内容专业具体。`;



async function generateWithOllama(prompt, config) {
  let baseUrl = config.ollamaUrl || 'http://localhost:11434';
  baseUrl = baseUrl.replace('://localhost:', '://127.0.0.1:');
  const model = config.ollamaModel || 'qwen3:4b';

  const response = await httpRequest(`${baseUrl}/api/chat`, {
    method: 'POST',
    timeout: 600000,
  }, {
    model,
    messages: [
      { role: 'system', content: '你是专业HR助手，根据岗位信息生成职位描述，严格输出JSON，不要输出任何其他内容，不要思考过程。/no_think' },
      { role: 'user', content: prompt + '\n\n/no_think' }
    ],
    temperature: 0.7,
    stream: false,
    options: {
      num_predict: 2048,
      num_ctx: 4096,
    }
  });

  if (!response.ok) {
    throw new Error(`Ollama 请求失败 (${response.status}): ${response.text}`);
  }

  const data = JSON.parse(response.text);
  const content = data.message?.content || '';
  return extractJSON(content);
}

async function generateWithCloud(prompt, config) {
  const baseUrl = config.cloudUrl || 'https://api.siliconflow.cn/v1';
  const apiKey = config.cloudApiKey;

  // JD 生成使用独立模型（优先用 jdModel，否则降级到通用 cloudModel）
  const model = config.jdModel || config.cloudModel || 'Qwen/Qwen3-8B';

  if (!apiKey) {
    throw new Error('云端 API 需要配置 API Key');
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是专业HR助手，根据岗位信息生成职位描述，严格输出JSON，不要输出任何其他内容，不要思考过程。' },
        { role: 'user', content: prompt + '\n\n/no_think' }
      ],
      temperature: 0.7,
      max_tokens: 2048,
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`云端 API 请求失败 (${response.status}): ${errText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';
  return extractJSON(content);
}

/**
 * 用 AI 引擎生成 JD
 * @param {object} params - { jobTitle, department, level, location, salaryRange, additionalRequirements }
 * @param {object} config - AI 配置
 * @returns {Promise<object>} - JD 数据
 */
async function generateJDWithAI(params, config) {
  if (!params.jobTitle || !params.jobTitle.trim()) {
    throw new Error('请提供岗位名称');
  }

  // 构建用户提示
  let userInfo = `岗位名称：${params.jobTitle}`;
  if (params.department) userInfo += `\n所属部门：${params.department}`;
  if (params.level) userInfo += `\n职级：${params.level}`;
  if (params.location) userInfo += `\n工作地点：${params.location}`;
  if (params.salaryRange) {
    userInfo += `\n薪资范围：${params.salaryRange.min}-${params.salaryRange.max}元/月`;
  }
  if (params.additionalRequirements) {
    userInfo += `\n额外要求：${params.additionalRequirements}`;
  }

  const prompt = JD_PROMPT + '\n' + userInfo;
  const engine = config.engine || 'ollama';

  if (engine === 'ollama') {
    return generateWithOllama(prompt, config);
  } else if (engine === 'cloud') {
    return generateWithCloud(prompt, config);
  } else {
    throw new Error(`未知的 AI 引擎: ${engine}`);
  }
}

// ============================================================
// AI 简历评分
// ============================================================

const SCORE_PROMPT = `你是一位资深 HR 专家，请对以下简历进行多维度综合评分，并以严格的 JSON 格式返回结果。

评分维度及权重：
1. 教育背景 (education)：15%
2. 工作经验 (workExperience)：35%
3. 技能匹配 (skills)：25%
4. 项目经验 (projectExperience)：15%
5. 证书资质 (certifications)：5%
6. 稳定性 (stability)：3%
7. 发展潜力 (potential)：2%

评分规则：每个维度满分100分。overallScore=各维度分×权重之和（四舍五入）。

筛选结论规则：
- "pass"（推荐进入面试）：overallScore>=75 且无致命红旗，且满足所有"必须满足"项
- "pending"（待定，需进一步了解）：overallScore在60-74之间，或有重要问题待确认
- "reject"（不推荐）：overallScore<60、存在致命红旗、存在一票否决项、核心必须满足项缺失

一票否决项（dealBreakers）：若JD中有明确的一票否决项，简历若命中任意一项，结论直接为 reject，并在 redFlags 中标注为 fatal。

红旗级别定义：
- "fatal"（致命）：学历造假迹象、工作经历造假、关键技能严重不符
- "major"（重要）：频繁跳槽（<1年/次）、工作空窗期>1年、与JD核心要求明显不符
- "minor"（轻微）：信息不完整、轻微经验不足、薪资预期偏高

输出严格JSON，格式如下：
{
  "overallScore": 综合得分数字,
  "dimensionScores": [
    {"dimension":"education","score":分数,"weight":0.15,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"workExperience","score":分数,"weight":0.35,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"skills","score":分数,"weight":0.25,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"projectExperience","score":分数,"weight":0.15,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"certifications","score":分数,"weight":0.05,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"stability","score":分数,"weight":0.03,"details":"说明","matchedItems":[],"missedItems":[]},
    {"dimension":"potential","score":分数,"weight":0.02,"details":"说明","matchedItems":[],"missedItems":[]}
  ],
  "aiAnalysis": {
    "summary": "综合评价2-3句",
    "strengths": ["优势1","优势2"],
    "weaknesses": ["不足1"],
    "recommendations": ["建议1","建议2"],
    "interviewSuggestions": ["面试问题或重点考察方向1","面试问题2"]
  },
  "conclusion": "pass或pending或reject",
  "conclusionReason": "一句话说明筛选结论原因",
  "redFlags": [
    {"level":"fatal或major或minor","content":"红旗描述"}
  ],
  "highlights": ["亮点1","亮点2"]
}

注意：redFlags 若无异常则为空数组 []，highlights 列出最多3条核心亮点。

请分析以下内容：`;

function resumeToText(resume) {
  const lines = [];
  lines.push(`【候选人】${resume.name || '未知'}`);
  if (resume.age) lines.push(`年龄：${resume.age}岁`);
  if (resume.location) lines.push(`所在城市：${resume.location}`);

  if (resume.education && resume.education.length > 0) {
    lines.push('\n【教育背景】');
    for (const edu of resume.education) {
      lines.push(`- ${edu.school || ''} ${edu.degree || ''} ${edu.major || ''} (${edu.startDate || ''}~${edu.endDate || ''})`);
    }
  }

  if (resume.workExperience && resume.workExperience.length > 0) {
    lines.push('\n【工作经历】');
    for (const exp of resume.workExperience) {
      lines.push(`- ${exp.company || ''} | ${exp.position || ''} (${exp.startDate || ''}~${exp.endDate || ''})`);
      if (exp.description) lines.push(`  描述：${exp.description.substring(0, 200)}`);
    }
  }

  if (resume.skills && resume.skills.length > 0) {
    lines.push('\n【技能】');
    lines.push(resume.skills.map(s => `${s.name}(${s.level || ''})`).join('、'));
  }

  if (resume.projects && resume.projects.length > 0) {
    lines.push('\n【项目经验】');
    for (const proj of resume.projects) {
      lines.push(`- ${proj.name || ''} | 角色：${proj.role || ''}`);
      if (proj.technologies && proj.technologies.length > 0) {
        lines.push(`  技术栈：${proj.technologies.join('、')}`);
      }
    }
  }

  const certs = resume.certifications || [];
  if (certs.length > 0) {
    lines.push('\n【证书】');
    lines.push(certs.map(c => (typeof c === 'string' ? c : (c.name || ''))).join('、'));
  }

  if (resume.selfEvaluation) {
    lines.push('\n【自我评价】');
    lines.push(resume.selfEvaluation.substring(0, 300));
  }

  return lines.join('\n');
}

async function scoreResumeWithAI(resume, jd, config) {
  let userContent = SCORE_PROMPT;
  userContent += '\n\n' + resumeToText(resume);

  if (jd) {
    userContent += '\n\n【目标岗位】';
    userContent += `\n岗位：${jd.title || ''}`;
    if (jd.department) userContent += `\n部门：${jd.department}`;
    if (jd.level) userContent += `\n职级：${jd.level}`;
    if (jd.location) userContent += `\n工作地点：${jd.location}`;
    if (jd.salary_min || jd.salary_max) {
      userContent += `\n薪资范围：${jd.salary_min ? jd.salary_min + 'k' : '面议'} - ${jd.salary_max ? jd.salary_max + 'k' : '面议'}`;
    }
    if (jd.description) userContent += `\n岗位职责：${jd.description}`;
    if (jd.responsibilities && jd.responsibilities.length > 0) {
      userContent += `\n主要职责：${jd.responsibilities.join('；')}`;
    }
    if (jd.requirements && jd.requirements.length > 0) {
      userContent += `\n任职要求：${jd.requirements.join('；')}`;
    }
    if (jd.skills && jd.skills.length > 0) {
      userContent += `\n技能要求：${jd.skills.join('、')}`;
    }
    if (jd.benefits && jd.benefits.length > 0) {
      userContent += `\n福利待遇：${jd.benefits.join('；')}`;
    }
    // 注入解析后的结构化 JD 筛选标准
    if (jd._parsed) {
      const p = jd._parsed;
      if (p.mustHave && p.mustHave.length > 0) {
        userContent += `\n【必须满足】${p.mustHave.join('；')}`;
      }
      if (p.niceToHave && p.niceToHave.length > 0) {
        userContent += `\n【加分项】${p.niceToHave.join('；')}`;
      }
      if (p.dealBreakers && p.dealBreakers.length > 0) {
        userContent += `\n【一票否决项】${p.dealBreakers.join('；')}`;
      }
      if (p.experienceYears) {
        userContent += `\n经验要求：${p.experienceYears}`;
      }
      if (p.educationLevel) {
        userContent += `\n学历要求：${p.educationLevel}`;
      }
    }
  } else {
    userContent += '\n\n【目标岗位】未指定，请进行通用综合评分。';
  }

  const engine = config.engine || 'ollama';
  let raw;

  if (engine === 'ollama') {
    let baseUrl = config.ollamaUrl || 'http://localhost:11434';
    baseUrl = baseUrl.replace('://localhost:', '://127.0.0.1:');
    const model = config.ollamaModel || 'qwen3:4b';

    const response = await httpRequest(`${baseUrl}/api/chat`, {
      method: 'POST',
      timeout: 600000,
    }, {
      model,
      messages: [
        { role: 'system', content: '你是资深HR专家，对简历进行多维度评分，严格输出JSON，不要输出任何其他内容。/no_think' },
        { role: 'user', content: userContent }
      ],
      temperature: 0.1,
      stream: false,
      options: { num_predict: 4096, num_ctx: 8192 }
    });

    if (!response.ok) {
      throw new Error(`Ollama 请求失败 (${response.status}): ${response.text}`);
    }
    const data = JSON.parse(response.text);
    raw = data.message?.content || '';

  } else if (engine === 'cloud') {
    const baseUrl = config.cloudUrl || 'https://api.siliconflow.cn/v1';
    // 评分使用独立模型配置，降级到通用 cloudModel
    const model = config.scoreModel || config.cloudModel || 'Qwen/Qwen3-8B';
    const apiKey = config.cloudApiKey;
    if (!apiKey) throw new Error('云端 API 需要配置 API Key');

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: '你是资深HR专家，对简历进行多维度评分，严格输出JSON，不要输出任何其他内容。不要思考过程，直接输出结果。' },
          { role: 'user', content: userContent + '\n\n/no_think' }
        ],
        temperature: 0.1,
        max_tokens: 2048,
        response_format: { type: 'json_object' },
      }),
      signal: AbortSignal.timeout(120000),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`云端 API 请求失败 (${response.status}): ${errText}`);
    }
    const data = await response.json();
    raw = data.choices?.[0]?.message?.content || '';

  } else {
    throw new Error(`未知的 AI 引擎: ${engine}`);
  }

  // 调试日志：记录模型原始输出前200字
  console.log(`[AI评分] 模型原始输出前200字: ${raw.substring(0, 200)}`);

  const result = extractJSON(raw);

  // 校验并补全 overallScore
  if (typeof result.overallScore !== 'number') {
    if (Array.isArray(result.dimensionScores)) {
      result.overallScore = Math.round(
        result.dimensionScores.reduce((s, d) => s + (d.score || 0) * (d.weight || 0), 0)
      );
    } else {
      result.overallScore = 0;
    }
  }
  result.overallScore = Math.min(Math.max(result.overallScore, 0), 100);

  return result;
}


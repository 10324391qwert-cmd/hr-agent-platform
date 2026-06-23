/**
 * BOSS 直聘简历同步服务
 * 调用 Python sync_boss_resumes.py 下载简历，然后解析 JSON 入库
 */

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const { findDuplicate, insertResume } = require('./resumeService');
const { runWrite, runTransaction } = require('../db');

// ---- 配置 ----
// Python 路径：优先环境变量，其次 WorkBuddy boss-toolkit venv，最后系统 python
function findPython() {
  if (process.env.BOSS_SYNC_PYTHON) return process.env.BOSS_SYNC_PYTHON;
  const candidates = [
    path.join(require('os').homedir(), '.workbuddy', 'binaries', 'python', 'envs', 'boss-toolkit', 'Scripts', 'python.exe'),
    path.join(require('os').homedir(), '.workbuddy', 'binaries', 'python', 'envs', 'boss-toolkit', 'bin', 'python'),
    'python3',
    'python',
  ];
  const fs2 = require('fs');
  for (const c of candidates) {
    if (c.includes('\\') || c.includes('/')) {
      if (fs2.existsSync(c)) return c;
    } else {
      return c; // 系统命令，直接用
    }
  }
  return 'python';
}

// boss-agent-cli 路径：优先环境变量，其次常见安装位置
function findBossBin() {
  if (process.env.BOSS_BIN) return process.env.BOSS_BIN;
  const os = require('os');
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', 'boss.exe'),
    path.join(os.homedir(), '.local', 'bin', 'boss'),
    path.join(os.homedir(), 'AppData', 'Roaming', 'Python', 'Scripts', 'boss.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'boss', 'boss.exe'),
    'boss', // 系统 PATH
  ];
  const fs2 = require('fs');
  for (const c of candidates) {
    if (c.includes('\\') || c.includes('/')) {
      if (fs2.existsSync(c)) return c;
    } else {
      return c;
    }
  }
  return 'boss';
}

const BOSS_PYTHON = findPython();
const SYNC_SCRIPT = path.join(__dirname, '..', 'tools', 'sync_boss_resumes.py');
const BOSS_BIN = findBossBin();
const DEFAULT_ROOT = path.join(require('os').homedir(), 'WorkBuddy', 'boss-resumes');

// 确保使用正确的 Python 环境和 boss 命令
const BOSS_ENV = {
  ...process.env,
  PYTHONIOENCODING: 'utf-8',
  PATH: `${path.dirname(BOSS_BIN)};${process.env.PATH || ''}`,
};

// ---- 同步状态管理 ----
let syncState = {
  running: false,
  mode: null,       // 'refresh-jobs' | 'sync-all' | 'sync-job'
  startedAt: null,
  totals: null,
  error: null,
  lastResult: null,
};

function getSyncState() {
  return { ...syncState };
}

/**
 * 运行 Python 同步脚本
 * @param {string} mode - 'refresh-jobs' | 'sync-all' | 'sync-job'
 * @param {object} options - { jobId, dryRun, force, max, verbose }
 * @returns {Promise<object>}
 */
function runSync(mode, options = {}) {
  return new Promise((resolve, reject) => {
    if (syncState.running) {
      return reject(new Error('同步任务正在进行中，请等待完成'));
    }

    syncState = {
      running: true,
      mode,
      startedAt: new Date().toISOString(),
      totals: null,
      error: null,
      lastResult: null,
    };

    // --verbose 是顶层参数，必须放在 mode 子命令之前
    const topArgs = [SYNC_SCRIPT];
    if (options.verbose) topArgs.push('--verbose');
    const args = [...topArgs, mode];
    if (options.jobId) args.push('--job-id', String(options.jobId));
    if (options.dryRun) args.push('--dry-run');
    if (options.force) args.push('--force');
    if (options.max) args.push('--max', String(options.max));

    console.log(`[BOSS-SYNC] Running: ${BOSS_PYTHON} ${args.join(' ')}`);

    // 确保工作目录存在
    if (!fs.existsSync(DEFAULT_ROOT)) {
      fs.mkdirSync(DEFAULT_ROOT, { recursive: true });
    }

    const child = spawn(BOSS_PYTHON, args, {
      cwd: DEFAULT_ROOT,
      env: BOSS_ENV,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 10 * 60 * 1000, // 10 min timeout
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => { stdout += d.toString('utf-8'); });
    child.stderr.on('data', (d) => { stderr += d.toString('utf-8'); });

    child.on('close', (code) => {
      syncState.running = false;
      if (code !== 0) {
        syncState.error = stderr || `Exit code ${code}`;
        reject(new Error(syncState.error));
      } else {
        try {
          const result = JSON.parse(stdout.trim());
          syncState.lastResult = result;
          syncState.totals = result.totals || {};
          resolve(result);
        } catch (e) {
          syncState.error = `无法解析脚本输出: ${stdout.substring(0, 200)}`;
          reject(new Error(syncState.error));
        }
      }
    });

    child.on('error', (err) => {
      syncState.running = false;
      syncState.error = err.message;
      reject(err);
    });
  });
}

/**
 * 扫描已下载的简历文件，转换格式并入库
 * @param {object} options - { source, importMethod }
 * @returns {Promise<object>}
 */
function importDownloadedResumes(options = {}) {
  const root = DEFAULT_ROOT;
  const batchId = `BOSS_BATCH${Date.now()}`;
  const now = new Date().toISOString();
  let imported = 0, skipped = 0, failed = 0;
  const results = [];

  if (!fs.existsSync(root)) {
    return { success: false, error: '简历目录不存在，请先执行同步' };
  }

  // 扫描所有 jobs 下的 resumes 目录
  const jobsDir = path.join(root, 'jobs');
  if (!fs.existsSync(jobsDir)) {
    return { success: true, data: { batchId, imported: 0, skipped: 0, failed: 0, message: '暂无已下载简历' } };
  }

  const jobDirs = fs.readdirSync(jobsDir, { withFileTypes: true })
    .filter(d => d.isDirectory());

  runWrite(`INSERT INTO import_batches VALUES (?,?,?,?,?,?,?,?,?)`, [
    batchId, options.importMethod || 'boss_sync', options.source || 'boss',
    0, 0, 0, now, null, 'running'
  ]);

  for (const jobDir of jobDirs) {
    const resumesDir = path.join(jobsDir, jobDir.name, 'resumes');
    if (!fs.existsSync(resumesDir)) continue;

    const candDirs = fs.readdirSync(resumesDir, { withFileTypes: true })
      .filter(d => d.isDirectory());

    for (const candDir of candDirs) {
      const resumeJsonPath = path.join(resumesDir, candDir.name, 'resume.json');
      if (!fs.existsSync(resumeJsonPath)) continue;

      try {
        const raw = JSON.parse(fs.readFileSync(resumeJsonPath, 'utf-8'));
        const resume = mapBossResumeToPlatform(raw, options);
        if (!resume.name) {
          skipped++;
          results.push({ name: '未知', status: 'skipped', reason: '姓名为空' });
          continue;
        }

        const dup = findDuplicate(resume.name, resume.phone, resume.email, resume.sourceId);
        const libraryId = dup
          ? dup.library_id
          : `LIB${Date.now()}${Math.random().toString(36).substr(2, 6).toUpperCase()}`;

        insertResume({
          ...resume,
          libraryId,
          importMethod: options.importMethod || 'boss_sync',
          importBatchId: batchId,
          originalSource: options.source || 'boss',
          isDuplicate: !!dup,
          createdAt: now,
          updatedAt: now,
        });

        results.push({ name: resume.name, libraryId, isDuplicate: !!dup });
        dup ? skipped++ : imported++;
      } catch (e) {
        failed++;
        results.push({ name: candDir.name, status: 'failed', error: e.message });
      }
    }
  }

  const completedAt = new Date().toISOString();
  runWrite(
    `UPDATE import_batches SET total_count=?, success_count=?, fail_count=?, completed_at=?, status='completed' WHERE id=?`,
    [imported + skipped + failed, imported, failed, completedAt, batchId]
  );

  return {
    success: true,
    data: { batchId, imported, skipped, failed, total: imported + skipped + failed, results },
  };
}

/**
 * 将 BOSS 直聘的简历 JSON 映射为平台格式
 */
function mapBossResumeToPlatform(raw, options = {}) {
  const data = raw.data || {};
  const basic = data.basic || {};

  // 姓名
  const name = basic.name || '';
  // 性别
  const genderMap = { '男': 'male', '女': 'female' };
  const gender = genderMap[basic.gender] || null;
  // 年龄
  const age = basic.age ? parseInt(basic.age) : null;
  // 学历
  const degreeMap = { '博士': '博士', '硕士': '硕士', '本科': '本科', '大专': '大专', '高中': '高中', '初中及以下': '初中' };
  const degree = degreeMap[basic.degree] || basic.degree || '';
  // 工作年限
  const workYears = basic.work_years || '';

  // 教育
  const educationList = (data.education || []).map((e, i) => ({
    id: `edu_${Date.now()}_${i}`,
    school: e.school || '',
    major: e.major || '',
    degree: e.degree || '',
    startDate: e.start || '',
    endDate: e.end || '',
    isFullTime: true,
  }));

  // 工作经历
  const workList = (data.work_experience || []).map((w, i) => ({
    id: `work_${Date.now()}_${i}`,
    company: w.company || '',
    position: w.position || '',
    department: w.department || null,
    startDate: w.start || '',
    endDate: w.end || '',
    isCurrent: !w.end || w.end === '至今',
    description: Array.isArray(w.responsibility) ? w.responsibility.join('\n') : (w.responsibility || ''),
    achievements: [],
  }));

  // 技能（从 keywords 字段或 description 提取）
  const skills = [];
  if (data.skills) {
    for (const s of data.skills) {
      skills.push({ name: typeof s === 'string' ? s : (s.name || ''), level: s.level || '', years: null });
    }
  }
  // 从工作经历的 keywords 补充技能
  if (!skills.length) {
    const seen = new Set();
    for (const w of (data.work_experience || [])) {
      if (w.keywords && Array.isArray(w.keywords)) {
        for (const kw of w.keywords) {
          if (kw && !seen.has(kw)) {
            seen.add(kw);
            skills.push({ name: kw, level: '', years: null });
          }
        }
      }
    }
  }

  // 项目经历
  const projects = (data.project_experience || []).map((p, i) => ({
    id: `proj_${Date.now()}_${i}`,
    name: p.project_name || p.name || '',
    role: p.role || '',
    startDate: p.start || '',
    endDate: p.end || '',
    description: Array.isArray(p.description) ? p.description.join('\n') : (p.description || ''),
    technologies: [],
  }));

  // 证书
  const certifications = data.certifications || [];

  // 求职意向
  const expectation = data.expectation || {};
  const expectedLocation = expectation.location || '';
  const expectedSalary = expectation.salary ? parseSalaryRange(expectation.salary) : undefined;

  // raw content
  let rawContent = '';
  const resumeMdPath = path.join(DEFAULT_ROOT, 'jobs', options._candDir || '', 'resume.md');
  // 构建纯文本 rawContent
  rawContent = buildRawContent(name, gender, age, degree, workYears, educationList, workList, skills, projects);

  return {
    id: `BOSS_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    source: 'boss',
    sourceId: null, // BOSS 没有 sourceId，用 name+phone 去重
    name,
    email: null,
    phone: null,
    gender,
    age,
    location: null,
    education: educationList,
    workExperience: workList,
    skills: skills.slice(0, 30),
    projects,
    certifications,
    rawContent,
    selfEvaluation: null,
    expectedSalary,
    expectedLocation,
    school: educationList[0]?.school || '',
    major: educationList[0]?.major || '',
    degree,
    status: 'parsed',
    dataQuality: (name ? 10 : 0) + (educationList.length > 0 ? 10 : 0) + (workList.length > 0 ? 10 : 0),
  };
}

function parseSalaryRange(salaryStr) {
  // 格式: "15-25K" / "15-25K·13薪" / "200-300元/天"
  const m = salaryStr.match(/(\d+)\s*[-~]\s*(\d+)\s*[kK千]?/);
  if (m) {
    return { min: parseInt(m[1]) * 1000, max: parseInt(m[2]) * 1000 };
  }
  const daily = salaryStr.match(/(\d+)\s*[-~]\s*(\d+)\s*元\/天/);
  if (daily) {
    return { min: parseInt(daily[1]) * 22 * 1000, max: parseInt(daily[2]) * 22 * 1000 }; // 月薪估算
  }
  return undefined;
}

function buildRawContent(name, gender, age, degree, workYears, edu, work, skills, projects) {
  const lines = [];
  if (name) lines.push(`姓名：${name}`);
  if (gender) lines.push(`性别：${gender === 'male' ? '男' : '女'}`);
  if (age) lines.push(`年龄：${age}`);
  if (degree) lines.push(`学历：${degree}`);
  if (workYears) lines.push(`工作年限：${workYears}`);
  lines.push('');
  if (edu.length) {
    lines.push('教育经历');
    for (const e of edu) {
      lines.push(`${e.school} ${e.major} ${e.degree} (${e.startDate}-${e.endDate})`);
    }
    lines.push('');
  }
  if (work.length) {
    lines.push('工作经历');
    for (const w of work) {
      lines.push(`${w.position} @ ${w.company} (${w.startDate}-${w.endDate})`);
      if (w.description) lines.push(w.description);
    }
    lines.push('');
  }
  if (skills.length) {
    lines.push('专业技能');
    lines.push(skills.map(s => s.name).join('、'));
    lines.push('');
  }
  return lines.join('\n');
}

/**
 * 获取 job_index.json 中的在线岗位列表
 */
function getBossJobs() {
  const indexPath = path.join(DEFAULT_ROOT, 'job_index.json');
  if (!fs.existsSync(indexPath)) {
    return { jobs: [], message: '岗位索引不存在，请先执行"刷新岗位"' };
  }
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
  return {
    jobs: (index.jobs || []).map(j => ({
      id: j.id,
      encryptJobId: j.encryptJobId,
      name: j.name,
      salary: j.salary,
      location: j.location,
      updatedAt: j.updated_at,
    })),
    updatedAt: index.updated_at,
  };
}

/**
 * 获取简历根目录下已下载简历的统计
 */
function getSyncStats() {
  const root = DEFAULT_ROOT;
  if (!fs.existsSync(root)) {
    return { totalResumes: 0, totalJobs: 0 };
  }

  const jobsDir = path.join(root, 'jobs');
  let totalResumes = 0;
  let totalJobs = 0;

  if (fs.existsSync(jobsDir)) {
    const jobDirs = fs.readdirSync(jobsDir, { withFileTypes: true }).filter(d => d.isDirectory());
    totalJobs = jobDirs.length;
    for (const jd of jobDirs) {
      const ciPath = path.join(jobsDir, jd.name, 'candidate_index.json');
      if (fs.existsSync(ciPath)) {
        const ci = JSON.parse(fs.readFileSync(ciPath, 'utf-8'));
        const candidates = ci.candidates || {};
        // Count downloaded resumes
        for (const [key, val] of Object.entries(candidates)) {
          if (val.status === 'downloaded') totalResumes++;
        }
      }
    }
  }

  return { totalResumes, totalJobs, root };
}

module.exports = {
  runSync,
  importDownloadedResumes,
  getBossJobs,
  getSyncStats,
  getSyncState,
  DEFAULT_ROOT,
};

/**
 * 数据库初始化与操作层
 * sql.js (SQLite) — 纯 JS，无需编译
 */

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'hr_agent.db');

let db;

async function initDB() {
  const initSqlJs = require('sql.js');
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
    console.log(`[DB] 已加载已有数据库: ${DB_PATH}`);
  } else {
    db = new SQL.Database();
    console.log(`[DB] 创建新数据库: ${DB_PATH}`);
  }

  createTables();
  persistDB();
}

// ---- 防抖持久化 ----
let _persistTimer = null;
let _pendingPersist = false;

/**
 * 立即将内存数据库写入磁盘（同步）
 */
function persistDB() {
  if (_persistTimer) {
    clearTimeout(_persistTimer);
    _persistTimer = null;
  }
  _pendingPersist = false;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

/**
 * 防抖持久化：500ms 内多次调用只触发一次写盘
 * 进程退出前会强制 flush
 */
function schedulePersist() {
  _pendingPersist = true;
  if (_persistTimer) clearTimeout(_persistTimer);
  _persistTimer = setTimeout(() => {
    _persistTimer = null;
    _pendingPersist = false;
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  }, 500);
}

// 进程退出前确保最后一批写入落盘
process.on('exit', () => {
  if (_pendingPersist && db) persistDB();
});
process.on('SIGINT', () => { if (_pendingPersist && db) persistDB(); process.exit(0); });
process.on('SIGTERM', () => { if (_pendingPersist && db) persistDB(); process.exit(0); });

/**
 * 执行一条写入 SQL，触发防抖持久化
 */
function runWrite(sql, params = []) {
  db.run(sql, params);
  schedulePersist();
}

/**
 * 在事务中执行多条写入操作，最后只做一次持久化
 * @param {Function} fn - 接收 db 实例的同步回调，内部直接调用 db.run(...)
 */
function runTransaction(fn) {
  db.run('BEGIN');
  try {
    fn(db);
    db.run('COMMIT');
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
  schedulePersist();
}

function queryRows(sql, params = []) {
  const result = db.exec(sql, params);
  if (!result.length) return [];
  const cols = result[0].columns;
  return result[0].values.map(vals => {
    const obj = {};
    cols.forEach((c, i) => { obj[c] = vals[i]; });
    return obj;
  });
}

function queryOne(sql, params = []) {
  const rows = queryRows(sql, params);
  return rows[0] || null;
}

function getDb() {
  return db;
}

function getDBPath() {
  return DB_PATH;
}

// ============================================================
// 建表 DDL
// ============================================================

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS resumes (
      library_id    TEXT PRIMARY KEY,
      id            TEXT NOT NULL,
      name          TEXT NOT NULL,
      email         TEXT,
      phone         TEXT,
      gender        TEXT,
      age           INTEGER,
      location      TEXT,
      source        TEXT,
      source_id     TEXT,
      status        TEXT DEFAULT 'new',
      import_method TEXT,
      import_batch_id TEXT,
      original_source TEXT,
      data_quality  INTEGER DEFAULT 0,
      is_duplicate  INTEGER DEFAULT 0,
      duplicate_of  TEXT,
      tags          TEXT DEFAULT '[]',
      notes         TEXT,
      archived_at   TEXT,
      archived_by   TEXT,
      self_evaluation TEXT,
      raw_content   TEXT,
      expected_location TEXT,
      expected_salary_min INTEGER,
      expected_salary_max INTEGER,
      created_at    TEXT NOT NULL,
      updated_at    TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resume_education (
      id          TEXT PRIMARY KEY,
      resume_id   TEXT NOT NULL,
      school      TEXT,
      major       TEXT,
      degree      TEXT,
      start_date  TEXT,
      end_date    TEXT,
      is_full_time INTEGER DEFAULT 1,
      FOREIGN KEY (resume_id) REFERENCES resumes(library_id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resume_work_experience (
      id          TEXT PRIMARY KEY,
      resume_id   TEXT NOT NULL,
      company     TEXT,
      position    TEXT,
      department  TEXT,
      start_date  TEXT,
      end_date    TEXT,
      is_current  INTEGER DEFAULT 0,
      description TEXT,
      achievements TEXT DEFAULT '[]',
      FOREIGN KEY (resume_id) REFERENCES resumes(library_id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resume_skills (
      id        TEXT PRIMARY KEY,
      resume_id TEXT NOT NULL,
      name      TEXT,
      level     TEXT,
      years     INTEGER,
      FOREIGN KEY (resume_id) REFERENCES resumes(library_id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resume_projects (
      id          TEXT PRIMARY KEY,
      resume_id   TEXT NOT NULL,
      name        TEXT,
      role        TEXT,
      start_date  TEXT,
      end_date    TEXT,
      description TEXT,
      technologies TEXT DEFAULT '[]',
      url         TEXT,
      FOREIGN KEY (resume_id) REFERENCES resumes(library_id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS import_batches (
      id            TEXT PRIMARY KEY,
      method        TEXT,
      source        TEXT,
      total_count   INTEGER DEFAULT 0,
      success_count INTEGER DEFAULT 0,
      fail_count    INTEGER DEFAULT 0,
      started_at    TEXT,
      completed_at  TEXT,
      status        TEXT DEFAULT 'running'
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS resume_scores (
      id              TEXT PRIMARY KEY,
      resume_id       TEXT NOT NULL,
      jd_id           TEXT,
      overall_score   INTEGER NOT NULL DEFAULT 0,
      dimension_scores TEXT NOT NULL DEFAULT '[]',
      ai_analysis     TEXT,
      engine          TEXT DEFAULT 'rule',
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL,
      UNIQUE(resume_id, jd_id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS ai_config (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS roles (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL UNIQUE,
      label       TEXT,
      description TEXT,
      permissions TEXT DEFAULT '[]',
      is_system   INTEGER DEFAULT 0,
      created_at  TEXT,
      updated_at  TEXT
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id            TEXT PRIMARY KEY,
      username      TEXT NOT NULL UNIQUE,
      name          TEXT,
      email         TEXT,
      phone         TEXT,
      role_id       TEXT,
      department    TEXT,
      status        TEXT DEFAULT 'active',
      avatar        TEXT,
      password_hash TEXT,
      last_login    TEXT,
      created_at    TEXT,
      updated_at    TEXT,
      FOREIGN KEY (role_id) REFERENCES roles(id)
    )
  `);

  // 确保 password_hash 列存在（从旧版升级）
  try {
    const userCols = db.exec("PRAGMA table_info(users)");
    if (userCols[0]) {
      const colNames = userCols[0].values.map(r => r[1]);
      if (!colNames.includes('password_hash')) {
        db.run('ALTER TABLE users ADD COLUMN password_hash TEXT');
        console.log('[DB] 已为 users 表添加 password_hash 列');
      }
    }
  } catch (e) {
    console.warn('[DB] 检查 password_hash 列时出错:', e.message);
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS job_descriptions (
      id              TEXT PRIMARY KEY,
      title           TEXT NOT NULL,
      department      TEXT,
      level           TEXT,
      location        TEXT,
      salary_min      INTEGER,
      salary_max      INTEGER,
      description     TEXT,
      responsibilities TEXT DEFAULT '[]',
      requirements    TEXT DEFAULT '[]',
      skills          TEXT DEFAULT '[]',
      benefits        TEXT DEFAULT '[]',
      source          TEXT DEFAULT 'rule',
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL
    )
  `);

  // 插入默认角色
  const defaultRoles = [
    { id: 'role_admin', name: 'admin', label: '系统管理员', description: '拥有所有权限', permissions: '["all"]', is_system: 1 },
    { id: 'role_hr_manager', name: 'hr_manager', label: 'HR经理', description: '管理简历、JD和团队', permissions: '["resume:read","resume:write","jd:read","jd:write","score:read","score:write"]', is_system: 1 },
    { id: 'role_hr', name: 'hr', label: 'HR专员', description: '日常简历处理和JD管理', permissions: '["resume:read","resume:write","jd:read","score:read"]', is_system: 1 },
    { id: 'role_viewer', name: 'viewer', label: '只读用户', description: '仅查看数据', permissions: '["resume:read","jd:read","score:read"]', is_system: 1 },
  ];

  for (const r of defaultRoles) {
    const exists = db.exec("SELECT 1 FROM roles WHERE id = ?", [r.id]);
    if (!exists[0] || exists[0].values.length === 0) {
      const now = new Date().toISOString();
      runWrite(
        "INSERT INTO roles (id, name, label, description, permissions, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [r.id, r.name, r.label, r.description, r.permissions, r.is_system, now, now]
      );
    }
  }

  // 插入默认管理员（初始密码 admin123）
  const bcryptjs = require('bcryptjs');
  const adminExists = db.exec("SELECT 1 FROM users WHERE username = 'admin'");
  if (!adminExists[0] || adminExists[0].values.length === 0) {
    const now = new Date().toISOString();
    const defaultHash = bcryptjs.hashSync('admin123', 10);
    runWrite(
      "INSERT INTO users (id, username, name, email, role_id, department, status, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ['user_admin', 'admin', '系统管理员', 'admin@hr-agent.com', 'role_admin', '技术部', 'active', defaultHash, now, now]
    );
  } else {
    // 如果已有 admin 但无密码 hash，补上
    const adminRow = db.exec("SELECT password_hash FROM users WHERE username = 'admin'");
    if (adminRow[0] && adminRow[0].values.length && !adminRow[0].values[0][0]) {
      const defaultHash = bcryptjs.hashSync('admin123', 10);
      runWrite("UPDATE users SET password_hash = ? WHERE username = 'admin'", [defaultHash]);
      console.log('[DB] 已为默认管理员设置初始密码');
    }
  }

  persistDB();
  console.log('[DB] 数据表初始化完成');
}

module.exports = { initDB, persistDB, schedulePersist, runWrite, runTransaction, queryRows, queryOne, getDb, getDBPath };

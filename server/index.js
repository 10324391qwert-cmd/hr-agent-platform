/**
 * HR Agent Platform - 后端入口
 * 技术栈：Express + sql.js（纯 JS SQLite，无需编译）
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const { initDB, getDBPath } = require('./db');
const mountRoutes = require('./routes');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3001;

// CORS 配置 - 限制允许的源
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : ['http://localhost:3001', 'http://localhost:5173'];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`[CORS] 拒绝未授权的来源：${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json({ limit: process.env.MAX_FILE_SIZE || '10mb' }));
app.use(express.urlencoded({ extended: true, limit: process.env.MAX_FILE_SIZE || '10mb' }));

// 前端静态文件托管
const DIST_PATH = path.join(__dirname, '..', 'dist');
if (fs.existsSync(DIST_PATH)) {
  app.use(express.static(DIST_PATH));
  console.log(`[静态文件] 已挂载前端: ${DIST_PATH}`);
} else {
  console.warn(`[静态文件] 未找到 dist 目录，跳过前端托管`);
  console.warn('  运行 "node node_modules/vite/bin/vite.js build" 构建前端');
}

// 健康检查
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, dbPath: getDBPath(), time: new Date().toISOString() });
});

// API 路由
mountRoutes(app);

// 全局错误处理
app.use(errorHandler);

// SPA fallback
app.get('*', (req, res) => {
  const indexPath = path.join(DIST_PATH, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

// 启动
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n✅ HR Agent 数据库服务已启动`);
    console.log(`   地址: http://localhost:${PORT}`);
    console.log(`   数据库文件: ${getDBPath()}`);
    console.log(`   API 文档: GET /api/health 检查状态\n`);
  });
}).catch(err => {
  console.error('[启动失败]', err);
  process.exit(1);
});

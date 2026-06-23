# HR Agent Platform 部署指南

## 环境要求

| 依赖 | 最低版本 | 必需 | 说明 |
|------|---------|------|------|
| Node.js | v18+ | 是 | 后端运行时 |
| Python | 3.10+ | 否 | 图片型PDF视觉解析（不用可跳过） |
| PyMuPDF | - | 否 | `pip install PyMuPDF`，配合上面的 Python |
| Ollama | 0.21+ | 否 | 本地AI引擎（可用云端API替代） |

## 快速部署

### 方式一：使用打包脚本（推荐）

1. 在当前开发机上双击 `package-for-deploy.bat`
2. 脚本会自动构建前端 + 收集文件 + 安装依赖
3. 将生成的 `hr-agent-platform-deploy` 文件夹复制到目标机器
4. 在目标机器上安装 Node.js（https://nodejs.org/，选 LTS 版本）
5. 双击 `start.bat` 启动

### 方式二：手动部署

1. 复制整个项目文件夹到目标机器
2. 安装 Node.js（v18+）
3. 打开终端，进入项目目录：
   ```
   cd server
   npm install --omit=dev
   ```
4. 如果前端 `dist/` 目录不存在，先构建：
   ```
   npm install
   node node_modules/vite/bin/vite.js build
   ```
5. 双击 `start.bat` 或运行：
   ```
   cd server
   node index.js
   ```
6. 浏览器打开 http://localhost:3001

## 环境变量配置

复制 `.env.example` 为 `.env`，按需修改：

```
# 服务端口
PORT=3001

# JWT 密钥（生产环境务必修改！）
# 生成方法：node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
JWT_SECRET=your-secret-key-change-in-production-min-32-chars

# Python 路径（图片PDF视觉解析用，留空则自动检测）
PYTHON_PATH=

# 文件大小限制
MAX_FILE_SIZE=20971520
```

## 功能模块与可选依赖

### AI 解析（必需云端API或本地Ollama）

登录后在 **系统设置 → AI 解析** 中配置：

- 云端 API（推荐）：DeepSeek / 阿里百炼 / 硅基流动，填入 API Key 即可
- Ollama 本地：安装 Ollama（https://ollama.com/），下载模型后配置地址

### 图片型PDF视觉解析（可选）

如果需要处理扫描件/图片型PDF：
1. 安装 Python 3.10+（https://www.python.org/downloads/）
2. 安装 PyMuPDF：`pip install PyMuPDF`
3. 设置环境变量 `PYTHON_PATH` 指向 python.exe（可选，不设则自动检测）

### BOSS直聘简历同步（可选）

1. 安装 Python 3.10+
2. 安装 boss-agent-cli：`pip install boss-agent-cli` 或 `uv tool install boss-agent-cli`
3. 安装 patchright：`pip install patchright`
4. 首次使用需登录 BOSS 直聘

## 数据库

- 使用 SQLite，数据库文件：`server/hr_agent.db`
- 首次启动自动创建，无需手动建表
- 默认管理员：admin / admin123（登录后请立即修改密码）

## 常见问题

**Q: 启动后访问页面显示空白？**
A: 前端未构建。运行 `node node_modules/vite/bin/vite.js build` 生成 dist 目录。

**Q: AI 评分报错"请先配置AI引擎"？**
A: 登录后进入系统设置 → AI 解析，选择云端 API 并填入 API Key 和模型名称。

**Q: 图片PDF解析失败？**
A: 需要安装 Python + PyMuPDF。或改用云端AI解析（不需要Python）。

**Q: 端口 3001 被占用？**
A: 修改 .env 中的 PORT 值，或在 start.bat 启动前关闭占用的程序。

**Q: 如何备份数据？**
A: 复制 `server/hr_agent.db` 文件即可。恢复时放回原位。

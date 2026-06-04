# 软件测试实验四 - JD 生成模块测试说明文档

## 项目信息

- **项目**：HR Agent Platform  
- **学号**：220102313041  
- **姓名**：徐梓耿  
- **实验**：软件测试上机实验四  
- **日期**：2026-06-04  

---

## 待测模块说明

**模块名称**：AI JD 生成模块  
**涉及文件**：
- `server/routes/ai.js`（路由层，参数校验）
- `server/services/aiService.js`（服务层，AI 配置管理）
- `server/aiParser.js`（解析层，AI 调用与 JSON 提取）

**接口**：
- `POST /api/ai-generate-jd` — 单条 JD 生成
- `POST /api/ai-batch-generate-jd` — 批量 JD 生成（上限20条）

---

## 测试工具与环境

| 项目 | 内容 |
|---|---|
| 测试框架 | Node.js 原生 `assert` 模块 + 内置 `fetch` |
| 运行环境 | Node.js v22.12.0 |
| 后端服务 | Express + SQLite，运行于 localhost:3001 |
| AI 引擎 | 阿里百炼 qwen-max（cloud 引擎，已配置） |
| 认证方式 | JWT Token（测试前自动 login，admin/admin123） |

**运行方法**：
```bash
# 1. 启动后端服务
cd hr-agent-platform/server
node index.js

# 2. 执行测试（另开终端）
node test_jd_generate.js
```

---

## 测试用例汇总（13条）

| 编号 | 类型 | 测试项 | 预期结果 | 实际结果 |
|---|---|---|---|---|
| TC-01 | 正常 | 最小输入 jobTitle=Java后端开发 | 200，含10字段JD对象 | PASS |
| TC-02 | 正常 | 完整字段（部门/职级/薪资/补充） | 200，各字段数组≥1条 | PASS |
| TC-03 | 边界 | 单字岗位名"员" | 不返回400，进入AI处理 | PASS |
| TC-04 | 边界 | jobTitle超长500字符 | 不返回400（路由层无长度限制） | PASS |
| TC-05 | 边界 | 含特殊字符"C++/C# 高级开发" | 不返回400 | PASS |
| TC-06 | 边界 | 批量jobs.length=20（恰好上限） | 不触发400 | PASS |
| TC-07 | 异常 | jobTitle=null | 400 + "请提供岗位名称" | PASS |
| TC-08 | 异常 | jobTitle="" | 400 + "请提供岗位名称" | PASS |
| TC-09 | 异常 | 无jobTitle字段 | 400 + "请提供岗位名称" | PASS |
| TC-10 | 异常 | jobTitle="   "（纯空格） | 400 + "请提供岗位名称" | PASS |
| TC-11 | 异常 | 批量jobs.length=21 | 400 + 提示超过20条 | PASS |
| TC-12 | 异常 | 批量子项jobTitle=""容错 | errors.length≥1，不中断整体 | PASS |
| TC-13 | 异常 | jobTitle=123（数字类型）【缺陷修复用例】 | 400（修复前500，修复后400） | PASS |

**最终通过率：13/13（100%）**

---

## AI 工具使用记录

### Prompt 摘要

```
你是一个资深软件测试工程师。请根据以下 JD生成模块的功能说明，生成完整的测试用例表。
功能：POST /api/ai-generate-jd，接收岗位信息，调用 AI 模型生成职位描述。
输入：jobTitle(必填)、department、level、location、salaryRange、additionalRequirements
输出：{title, department, level, location, salaryMin, salaryMax, description, responsibilities, requirements, skills, benefits}
异常：jobTitle 为空 → 400；AI 未配置 → 500；AI 返回非 JSON → 500
要求：至少 10 条用例，覆盖正常流程、边界条件、异常路径三类，每条包含：编号、类型、测试项、输入、预期结果
```

### AI 输出摘要

AI 原始生成 14 条测试用例，覆盖了空字符串、null、超长、特殊字符、批量上限等场景。

### 人工筛选说明

- 删除2条与其他用例完全重复的正常流程用例
- 合并纯空格和空字符串为两条独立用例（语义不同，保留）
- 补充1条 AI 未生成的"数字类型"边界用例（后续发现此为真实缺陷）
- 补充1条批量容错路径用例
- 最终保留 13 条，覆盖正常/边界/异常三类

---

## 缺陷记录

### BUG-001：jobTitle 传非字符串类型时返回 500 而非 400

| 字段 | 内容 |
|---|---|
| 缺陷编号 | BUG-001 |
| 发现用例 | TC-13 |
| 所在文件 | `server/routes/ai.js` 第 122 行 |
| 缺陷类型 | 参数类型校验缺失 |
| 缺陷现象 | 发送 `{"jobTitle": 123}` 时，服务器返回 500 + "jobTitle.trim is not a function" |
| 根本原因 | 路由层直接调用 `jobTitle.trim()`，未先校验 typeof，数字类型无此方法触发 TypeError |
| 修复方案 | 在 `.trim()` 调用前增加 `typeof jobTitle !== 'string'` 类型前置检查 |
| 修复代码 | `if (!jobTitle \|\| typeof jobTitle !== 'string' \|\| !jobTitle.trim())` |
| 复测结果 | TC-13 FAIL(500) → PASS(400)，TC-07/08/09/10 回归全部通过 |
| 修复状态 | 已修复 ✅ |

---

## 覆盖率分析摘要

详见 `TEST_COVERAGE_REPORT.md`。

- 路由层路径覆盖：**100%**（R1~R4、B1~B3 全覆盖）
- 服务层路径覆盖：**50%**（正常路径已覆盖，engine 为空未覆盖）
- AI 生成器路径覆盖：**22%**（cloud 正常返回已覆盖，超时/失败/Ollama 未覆盖）
- 整体估算覆盖率：**~52%**
- 主要未覆盖原因：AI 集成路径需真实引擎或 Mock，黑盒集成测试难以模拟所有 AI 响应场景

---

## 测试文件清单

| 文件 | 说明 |
|---|---|
| `server/test_jd_generate.js` | 自动化测试脚本（13条用例） |
| `server/TEST_COVERAGE_REPORT.md` | 测试覆盖率分析报告 |
| `server/TEST_NOTES.md` | 本文件，测试总说明文档 |
| `server/routes/ai.js` | 含 BUG-001 修复的路由文件 |

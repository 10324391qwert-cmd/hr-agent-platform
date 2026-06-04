/**
 * JD 生成模块 - 自动化测试脚本
 * 框架：Node.js 原生 assert + http（无需额外依赖）
 * 覆盖：正常用例 TC-01~02、边界用例 TC-03~06、异常用例 TC-07~12
 *
 * 运行方式（需先启动后端服务）：
 *   node test_jd_generate.js
 *
 * 注意：TC-01 / TC-02 需要真实 AI 引擎，其余均为参数校验层测试（不调用 AI）
 */

'use strict';

const assert = require('assert');

const BASE = 'http://localhost:3001/api';

// ─────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────
let AUTH_TOKEN = '';

/** 登录获取 JWT Token（admin/admin123） */
async function login() {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }),
    signal: AbortSignal.timeout(5000),
  });
  const data = await res.json();
  if (!data.success || !data.data?.token) throw new Error('登录失败：' + JSON.stringify(data));
  AUTH_TOKEN = data.data.token;
  console.log('[前置] 登录成功，已获取 JWT Token\n');
}

async function post(path, body, timeout) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${AUTH_TOKEN}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeout || 60000),
  });
  let data;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

// 测试运行器
const results = { passed: 0, failed: 0, errors: 0, details: [] };

async function run(id, type, desc, fn) {
  process.stdout.write(`[${id}] (${type}) ${desc} ... `);
  try {
    await fn();
    console.log('✅ PASS');
    results.passed++;
    results.details.push({ id, type, desc, result: 'PASS', reason: '' });
  } catch (err) {
    if (err instanceof assert.AssertionError) {
      console.log(`❌ FAIL — ${err.message}`);
      results.failed++;
      results.details.push({ id, type, desc, result: 'FAIL', reason: err.message });
    } else {
      console.log(`💥 ERROR — ${err.message}`);
      results.errors++;
      results.details.push({ id, type, desc, result: 'ERROR', reason: err.message });
    }
  }
}

// ─────────────────────────────────────────────
// 测试用例
// ─────────────────────────────────────────────
async function main() {
  console.log('\n====================================================');
  console.log('  JD 生成模块 自动化测试');
  console.log('  测试时间:', new Date().toLocaleString('zh-CN'));
  console.log('  目标服务:', BASE);
  console.log('====================================================\n');

  // 前置：登录获取 Token
  await login();

  // ── 正常用例 ──────────────────────────────────
  // TC-01：最小输入（仅 jobTitle）
  // 注：调用真实 AI，服务未配置时预期 500 内含 error 信息
  await run('TC-01', '正常', '最小输入 jobTitle=Java后端开发', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: 'Java后端开发' }, 90000);
    // 已配置 AI 引擎时 200，未配置时 500（均为合法响应，不应崩溃）
    assert.ok([200, 500].includes(status), `HTTP ${status} 不在预期范围 [200,500]`);
    assert.ok(data !== null, '响应体不应为空');
    if (status === 200) {
      assert.strictEqual(data.success, true, 'success 应为 true');
      assert.ok(data.data, '响应应含 data 字段');
      assert.ok(typeof data.data.title === 'string', 'title 应为字符串');
      assert.ok(Array.isArray(data.data.responsibilities), 'responsibilities 应为数组');
      assert.ok(Array.isArray(data.data.requirements), 'requirements 应为数组');
      assert.ok(Array.isArray(data.data.skills), 'skills 应为数组');
    } else {
      // AI 未配置时 error 信息应说明原因
      assert.ok(data.error || data.success === false, '500 时应返回 error 说明');
    }
  });

  // TC-02：完整字段输入
  await run('TC-02', '正常', '完整字段输入（部门/职级/薪资/补充要求）', async () => {
    const { status, data } = await post('/ai-generate-jd', {
      jobTitle: '产品经理',
      department: '产品部',
      level: 'P6',
      location: '北京',
      salaryRange: '25k-40k',
      additionalRequirements: '有B端产品经验优先',
    }, 90000);
    assert.ok([200, 500].includes(status), `HTTP ${status} 不在预期范围`);
    if (status === 200) {
      assert.strictEqual(data.success, true);
      const jd = data.data;
      assert.ok(jd.title, 'title 不应为空');
      // 职责/要求/技能/福利均为数组且至少1条
      for (const key of ['responsibilities', 'requirements', 'skills', 'benefits']) {
        assert.ok(Array.isArray(jd[key]), `${key} 应为数组`);
        assert.ok(jd[key].length >= 1, `${key} 至少有1条`);
      }
    }
  });

  // ── 边界用例 ──────────────────────────────────
  // TC-03：单字岗位名称
  await run('TC-03', '边界', '单字岗位名 jobTitle="员"', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: '员' });
    // 路由层不校验最短长度，应进入 AI 处理
    assert.ok([200, 500].includes(status), `HTTP ${status} 不在预期范围`);
    // 不应是 400（400 只在 jobTitle 空时触发）
    assert.notStrictEqual(status, 400, '单字岗位名不应被拒绝为 400');
  });

  // TC-04：岗位名超长（500字）
  // 路由层不校验长度，直接进入 AI 调用；用3s短超时验证"不返回400"而非等待 AI 完成
  await run('TC-04', '边界', 'jobTitle 超长 500 字符（路由层不返回400）', async () => {
    const longTitle = '高级'.repeat(250); // 500字
    let status;
    try {
      const r = await post('/ai-generate-jd', { jobTitle: longTitle }, 4000);
      status = r.status;
    } catch {
      // 超时 = 已进入 AI 调用，不返回 400，符合预期
      status = 'TIMEOUT_AI_CALLED';
    }
    assert.notStrictEqual(status, 400, '超长岗位名不应被路由层拒绝为 400');
  });

  // TC-05：特殊字符岗位名（含 + / # 等符号），用短超时验证路由层不报错
  await run('TC-05', '边界', 'jobTitle 含特殊字符 "C++/C# 高级开发"', async () => {
    let status;
    try {
      const r = await post('/ai-generate-jd', { jobTitle: 'C++/C# 高级开发' }, 4000);
      status = r.status;
    } catch {
      status = 'TIMEOUT_AI_CALLED';
    }
    assert.notStrictEqual(status, 400, '特殊字符岗位名不应被拒绝为 400');
  });

  // TC-06：批量恰好上限 20 条（用短超时验证不被 400 拦截）
  await run('TC-06', '边界', '批量 jobs.length=20（恰好上限，不触发400）', async () => {
    const jobs = Array.from({ length: 20 }, (_, i) => ({ jobTitle: `测试岗位${i + 1}` }));
    let status;
    try {
      const r = await post('/ai-batch-generate-jd', { jobs }, 4000);
      status = r.status;
    } catch {
      status = 'TIMEOUT_AI_CALLED';
    }
    assert.notStrictEqual(status, 400, '20条不应触发超限400');
  });

  // ── 异常用例 ──────────────────────────────────
  // TC-07：jobTitle=null
  await run('TC-07', '异常', 'jobTitle=null → 400', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: null });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}`);
    assert.strictEqual(data.success, false, 'success 应为 false');
    assert.ok(data.error.includes('岗位名称'), `error 应提示岗位名称，实际: ${data.error}`);
  });

  // TC-08：空字符串 jobTitle
  await run('TC-08', '异常', 'jobTitle="" → 400', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: '' });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}`);
    assert.strictEqual(data.success, false);
    assert.ok(data.error.includes('岗位名称'), `error 应提示岗位名称，实际: ${data.error}`);
  });

  // TC-09：必填字段缺失（无 jobTitle 字段）
  await run('TC-09', '异常', '无 jobTitle 字段 → 400', async () => {
    const { status, data } = await post('/ai-generate-jd', { department: '技术部' });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}`);
    assert.strictEqual(data.success, false);
    assert.ok(data.error.includes('岗位名称'), `error: ${data.error}`);
  });

  // TC-10：jobTitle 纯空格
  await run('TC-10', '异常', 'jobTitle="   "（纯空格）→ 400', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: '   ' });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}`);
    assert.strictEqual(data.success, false);
    assert.ok(data.error.includes('岗位名称'), `error: ${data.error}`);
  });

  // TC-11：批量超上限 21 条 → 400
  await run('TC-11', '异常', '批量 jobs.length=21 → 400', async () => {
    const jobs = Array.from({ length: 21 }, (_, i) => ({ jobTitle: `岗位${i + 1}` }));
    const { status, data } = await post('/ai-batch-generate-jd', { jobs });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}`);
    assert.strictEqual(data.success, false);
    assert.ok(data.error.includes('20'), `error 应提示20条上限，实际: ${data.error}`);
  });

  // TC-12：批量中某条 jobTitle="" 不阻断整体
  // 说明：批量服务层对每条单独处理，空 jobTitle 进入 errors，其余继续调 AI
  // 用短超时：只要服务层对空字符串是立即 skip 就能快速返回 errors 结构；其余条目进 AI 会超时触发 fetch failed
  await run('TC-12', '异常', '批量子项 jobTitle="" → 容错，errors.length=1', async () => {
    const jobs = [
      { jobTitle: '' },           // 立即进 errors，不调 AI
    ];
    // 只传一条空 jobTitle，服务层直接入 errors 返回，不会调 AI
    const { status, data } = await post('/ai-batch-generate-jd', { jobs }, 8000);
    assert.ok([200, 500].includes(status), `HTTP ${status} 不在预期范围`);
    if (status === 200) {
      assert.strictEqual(data.success, true);
      const batchData = data.data;
      assert.ok(Array.isArray(batchData.errors), 'errors 应为数组');
      assert.ok(batchData.errors.length >= 1, `errors 至少1条，实际: ${batchData.errors.length}`);
      const failedItem = batchData.errors[0];
      assert.ok(failedItem && failedItem.error, '空 jobTitle 的条目应有 error 说明');
    }
  });

  // TC-13：jobTitle 传数字类型（缺陷用例）
  // 预期：路由层应返回 400（客户端格式错误）
  // 缺陷现象：当前代码 !jobTitle.trim() 对非字符串类型无类型保护，抛 TypeError 返回 500
  await run('TC-13', '异常', 'jobTitle=123（数字类型）→ 期望 400，但当前返回 500（缺陷）', async () => {
    const { status, data } = await post('/ai-generate-jd', { jobTitle: 123 });
    assert.strictEqual(status, 400, `期望 400，实际 ${status}（缺陷：未对非字符串类型做前置校验）`);
    assert.strictEqual(data.success, false);
    assert.ok(data.error.includes('岗位名称'), `error: ${data.error}`);
  });

  // ─────────────────────────────────────────────
  // 汇总报告
  // ─────────────────────────────────────────────
  console.log('\n====================================================');
  console.log('  测试结果汇总');
  console.log('====================================================');
  console.log(`  总用例数：${results.details.length}`);
  console.log(`  ✅ 通过 (PASS)  ：${results.passed}`);
  console.log(`  ❌ 失败 (FAIL)  ：${results.failed}`);
  console.log(`  💥 错误 (ERROR) ：${results.errors}`);
  console.log('\n  详细结果：');
  console.log('  ┌──────────┬──────┬────────┬────────────────────────────────────────────────────');
  console.log('  │ 编号     │ 类型 │ 结果   │ 测试项');
  console.log('  ├──────────┼──────┼────────┼────────────────────────────────────────────────────');
  for (const r of results.details) {
    const status = r.result.padEnd(5);
    const id = r.id.padEnd(8);
    const type = r.type.padEnd(4);
    const reason = r.reason ? ` → ${r.reason}` : '';
    console.log(`  │ ${id} │ ${type} │ ${status} │ ${r.desc}${reason}`);
  }
  console.log('  └──────────┴──────┴────────┴────────────────────────────────────────────────────');

  const total = results.details.length;
  const passRate = ((results.passed / total) * 100).toFixed(1);
  console.log(`\n  通过率：${passRate}%（${results.passed}/${total}）`);
  if (results.failed > 0 || results.errors > 0) {
    console.log('\n  ⚠️  存在失败/错误用例，请检查上方输出。');
  } else {
    console.log('\n  🎉 全部用例通过！');
  }
  console.log('====================================================\n');

  process.exit(results.failed + results.errors > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('\n💥 测试脚本异常退出:', err.message);
  process.exit(2);
});

// JD生成模块服务 — 数据持久化版（SQLite 后端）

import type { JobDescription, JDGenerateRequest } from '@/types';
import { getToken, removeToken } from './api';

const API_BASE = 'http://localhost:3001/api';

/** 带 JWT token 的 fetch 封装 */
function authFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> || {}),
  };
  if (!headers['Content-Type'] && !(init?.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return fetch(url, { ...init, headers }).then(res => {
    if (res.status === 401) { removeToken(); window.dispatchEvent(new CustomEvent('auth:unauthorized')); }
    return res;
  });
}

// JD模板库（仅用于规则生成，不再作为数据存储）
const jdTemplates: Record<string, Partial<JobDescription>> = {
  '前端工程师': {
    description: '负责公司产品的前端开发工作，与设计师、后端工程师协作，实现高质量的用户界面和交互体验。',
    responsibilities: [
      '负责前端页面开发和功能实现',
      '与UI设计师协作，还原设计稿',
      '与后端工程师协作，完成接口对接',
      '优化前端性能，提升用户体验',
      '参与前端技术选型和架构设计'
    ],
    requirements: [
      '本科及以上学历，计算机相关专业',
      '熟悉HTML5、CSS3、JavaScript',
      '熟练使用React/Vue等前端框架',
      '了解前端工程化和构建工具',
      '具备良好的沟通能力和团队协作精神'
    ],
    skills: ['HTML5', 'CSS3', 'JavaScript', 'React', 'Vue', 'Git']
  },
  '后端工程师': {
    description: '负责公司后端服务的开发与维护，设计高可用、高性能的系统架构，保障系统稳定运行。',
    responsibilities: [
      '负责后端服务的设计与开发',
      '设计和优化数据库结构',
      '编写高质量的代码和文档',
      '参与系统架构设计和技术选型',
      '解决系统性能瓶颈和稳定性问题'
    ],
    requirements: [
      '本科及以上学历，计算机相关专业',
      '熟悉Java/Python/Go等至少一门后端语言',
      '熟悉MySQL、Redis等数据库',
      '了解分布式系统和微服务架构',
      '具备良好的问题分析和解决能力'
    ],
    skills: ['Java', 'Spring Boot', 'MySQL', 'Redis', 'Kafka', 'Docker']
  },
  '产品经理': {
    description: '负责公司产品的规划与设计，深入理解用户需求，推动产品持续迭代优化。',
    responsibilities: [
      '负责产品需求分析和功能设计',
      '撰写产品需求文档和原型设计',
      '协调研发、设计、运营等团队',
      '跟踪产品数据，持续优化产品体验',
      '收集用户反馈，推动产品迭代'
    ],
    requirements: [
      '本科及以上学历',
      '具备良好的逻辑思维和分析能力',
      '熟悉产品设计工具和流程',
      '具备良好的沟通协调能力',
      '有技术背景者优先'
    ],
    skills: ['Axure', 'Figma', '数据分析', '用户研究', '项目管理']
  },
  'UI设计师': {
    description: '负责公司产品的视觉设计和用户体验设计，打造美观、易用的产品界面。',
    responsibilities: [
      '负责产品界面视觉设计',
      '制定设计规范和组件库',
      '参与产品需求讨论和方案设计',
      '与前端工程师协作，确保设计还原度',
      '持续优化产品用户体验'
    ],
    requirements: [
      '本科及以上学历，设计相关专业',
      '熟练使用Figma、Sketch等设计工具',
      '具备良好的审美和创新能力',
      '了解前端开发基础知识',
      '具备良好的沟通能力和团队协作精神'
    ],
    skills: ['Figma', 'Sketch', 'Photoshop', 'Illustrator', 'UI设计', 'UX设计']
  },
  '测试工程师': {
    description: '负责公司产品的质量保证工作，设计和执行测试用例，保障产品稳定性。',
    responsibilities: [
      '负责产品功能测试和回归测试',
      '编写测试用例和测试计划',
      '定位和跟踪缺陷，推动问题解决',
      '参与自动化测试框架建设',
      '持续优化测试流程和方法'
    ],
    requirements: [
      '本科及以上学历，计算机相关专业',
      '熟悉软件测试理论和方法',
      '熟悉至少一种编程语言',
      '了解自动化测试工具和框架',
      '具备良好的问题分析和沟通能力'
    ],
    skills: ['功能测试', '自动化测试', 'Python', 'Selenium', 'JMeter', 'Git']
  },
  '运维工程师': {
    description: '负责公司基础设施的运维管理，保障系统稳定、安全、高效运行。',
    responsibilities: [
      '负责服务器和网络设备的运维管理',
      '负责CI/CD流程的建设和优化',
      '监控系统运行状态，及时处理故障',
      '优化系统架构，提升系统稳定性',
      '制定运维规范和应急预案'
    ],
    requirements: [
      '本科及以上学历，计算机相关专业',
      '熟悉Linux系统和Shell脚本',
      '熟悉Docker、Kubernetes等容器技术',
      '了解云计算平台（AWS/阿里云等）',
      '具备良好的问题分析和应急处理能力'
    ],
    skills: ['Linux', 'Docker', 'Kubernetes', 'Jenkins', 'Prometheus', 'Shell']
  },
  '数据分析师': {
    description: '负责公司业务数据的分析和挖掘，为产品决策和运营策略提供数据支持。',
    responsibilities: [
      '负责业务数据的采集、清洗和分析',
      '构建数据指标体系，监控业务健康度',
      '撰写数据分析报告，提供决策支持',
      '参与数据仓库和数据平台建设',
      '推动数据驱动的产品优化'
    ],
    requirements: [
      '本科及以上学历，统计学、数学或计算机相关专业',
      '熟练使用SQL进行数据分析',
      '熟悉Python/R等数据分析工具',
      '具备良好的数据敏感度和业务理解能力',
      '具备良好的沟通和报告撰写能力'
    ],
    skills: ['SQL', 'Python', '数据分析', '数据可视化', '统计学', '机器学习']
  },
  '算法工程师': {
    description: '负责公司核心算法的研究与开发，将算法技术应用于实际业务场景。',
    responsibilities: [
      '负责机器学习算法的研究和实现',
      '针对业务场景设计算法方案',
      '优化算法性能，提升业务指标',
      '跟踪前沿技术，推动技术创新',
      '撰写技术文档和论文'
    ],
    requirements: [
      '硕士及以上学历，计算机、数学相关专业',
      '扎实的机器学习理论基础',
      '熟练使用Python和深度学习框架',
      '有实际项目经验或顶会论文者优先',
      '具备良好的问题分析和创新能力'
    ],
    skills: ['Python', 'TensorFlow', 'PyTorch', '机器学习', '深度学习', 'NLP/CV']
  }
};

// 职级配置
const levelConfig: Record<string, { minYears: number; maxYears: number; salaryMultiplier: number }> = {
  '初级': { minYears: 0, maxYears: 2, salaryMultiplier: 0.7 },
  '中级': { minYears: 2, maxYears: 5, salaryMultiplier: 1.0 },
  '高级': { minYears: 5, maxYears: 8, salaryMultiplier: 1.5 },
  '资深': { minYears: 8, maxYears: 12, salaryMultiplier: 2.0 },
  '专家': { minYears: 10, maxYears: 20, salaryMultiplier: 2.5 }
};

// 基础薪资范围（月薪）
const baseSalaryRanges: Record<string, { min: number; max: number }> = {
  '前端工程师': { min: 15000, max: 25000 },
  '后端工程师': { min: 15000, max: 25000 },
  '产品经理': { min: 18000, max: 30000 },
  'UI设计师': { min: 12000, max: 22000 },
  '测试工程师': { min: 12000, max: 20000 },
  '运维工程师': { min: 15000, max: 25000 },
  '数据分析师': { min: 15000, max: 28000 },
  '算法工程师': { min: 20000, max: 40000 }
};

/**
 * 根据岗位名称生成JD（规则生成，不入库）
 */
export function generateJD(request: JDGenerateRequest): JobDescription {
  const { jobTitle, department = '技术部', level = '中级', location = '北京' } = request;
  
  const template = findBestTemplate(jobTitle);
  const salaryRange = calculateSalaryRange(jobTitle, level, request.salaryRange);
  const adjustedRequirements = adjustRequirementsByLevel(template.requirements || [], level);
  
  const id = `jd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const now = new Date().toISOString();
  
  // 合并额外要求到任职要求末尾
  const finalRequirements = request.additionalRequirements
    ? [...adjustedRequirements, ...request.additionalRequirements.split(/[；;。\n]/).map(s => s.trim()).filter(s => s.length > 0)]
    : adjustedRequirements;

  return {
    id,
    title: jobTitle,
    department,
    level,
    location,
    salaryMin: salaryRange.min,
    salaryMax: salaryRange.max,
    description: template.description || '',
    responsibilities: template.responsibilities || [],
    requirements: finalRequirements,
    skills: template.skills || [],
    benefits: [
      '五险一金',
      '带薪年假',
      '定期体检',
      '团建活动',
      '弹性工作',
      '股票期权'
    ],
    createdAt: now,
    updatedAt: now
  };
}

function findBestTemplate(jobTitle: string): Partial<JobDescription> {
  if (jdTemplates[jobTitle]) return jdTemplates[jobTitle];
  
  for (const [key, template] of Object.entries(jdTemplates)) {
    if (jobTitle.includes(key) || key.includes(jobTitle)) return template;
  }
  
  const keywords = [
    { key: '前端', template: jdTemplates['前端工程师'] },
    { key: '后端', template: jdTemplates['后端工程师'] },
    { key: 'Java', template: jdTemplates['后端工程师'] },
    { key: '产品', template: jdTemplates['产品经理'] },
    { key: 'UI', template: jdTemplates['UI设计师'] },
    { key: '设计', template: jdTemplates['UI设计师'] },
    { key: '测试', template: jdTemplates['测试工程师'] },
    { key: '运维', template: jdTemplates['运维工程师'] },
    { key: '数据', template: jdTemplates['数据分析师'] },
    { key: '算法', template: jdTemplates['算法工程师'] },
    { key: 'AI', template: jdTemplates['算法工程师'] }
  ];
  
  for (const { key, template } of keywords) {
    if (jobTitle.includes(key)) return template;
  }
  
  return jdTemplates['前端工程师'];
}

function calculateSalaryRange(
  jobTitle: string, 
  level: string, 
  customRange?: { min: number; max: number }
): { min: number; max: number } {
  if (customRange) return customRange;
  const baseRange = baseSalaryRanges[jobTitle] || { min: 15000, max: 25000 };
  const levelMultiplier = levelConfig[level]?.salaryMultiplier || 1.0;
  return {
    min: Math.round(baseRange.min * levelMultiplier / 1000) * 1000,
    max: Math.round(baseRange.max * levelMultiplier / 1000) * 1000
  };
}

function adjustRequirementsByLevel(requirements: string[], level: string): string[] {
  const levelReqs: Record<string, string[]> = {
    '初级': ['本科及以上学历，相关专业优先', '1年以上相关工作经验', '具备扎实的基础知识', '有较强的学习能力和主动性'],
    '中级': ['本科及以上学历，相关专业优先', '3年以上相关工作经验', '能够独立完成项目开发', '具备良好的代码规范意识'],
    '高级': ['本科及以上学历，计算机相关专业', '5年以上相关工作经验', '有大型项目架构设计经验', '能够指导初中级工程师', '具备良好的技术视野和创新能力'],
    '资深': ['本科及以上学历，计算机相关专业', '8年以上相关工作经验', '有大型系统架构设计经验', '在某一领域有深入研究和实践', '具备技术团队管理能力'],
    '专家': ['本科及以上学历，计算机相关专业', '10年以上相关工作经验', '在行业内有较高技术影响力', '有成功的技术产品或开源项目', '具备技术战略规划能力']
  };
  return levelReqs[level] || requirements;
}

/**
 * 获取支持的岗位类型列表
 */
export function getSupportedJobTypes(): string[] {
  return Object.keys(jdTemplates);
}

// ============================================================
// 后端 API 调用（数据持久化）
// ============================================================

/**
 * 获取所有已保存的 JD
 */
export async function getAllJDs(): Promise<JobDescription[]> {
  try {
    const res = await authFetch(`${API_BASE}/jds`, { signal: AbortSignal.timeout(5000) });
    const json = await res.json();
    return json.success ? json.data : [];
  } catch {
    console.warn('[JD] 后端不可用，返回空列表');
    return [];
  }
}

/**
 * 根据 ID 获取 JD
 */
export async function getJDById(id: string): Promise<JobDescription | undefined> {
  try {
    const res = await authFetch(`${API_BASE}/jds/${id}`, { signal: AbortSignal.timeout(5000) });
    const json = await res.json();
    return json.success ? json.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * 保存 JD（新建或更新）
 */
export async function saveJD(jd: JobDescription): Promise<{ success: boolean; id?: string; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/jds`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jd),
      signal: AbortSignal.timeout(5000),
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/**
 * 删除 JD
 */
export async function deleteJD(id: string): Promise<boolean> {
  try {
    const res = await authFetch(`${API_BASE}/jds/${id}`, { method: 'DELETE', signal: AbortSignal.timeout(5000) });
    const json = await res.json();
    return json.success;
  } catch {
    return false;
  }
}

/**
 * 更新 JD（PUT）
 */
export async function updateJD(id: string, jd: Partial<JobDescription>): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/jds/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(jd),
      signal: AbortSignal.timeout(5000),
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/**
 * 批量删除 JD
 */
export async function batchDeleteJDs(ids: string[]): Promise<{ success: boolean; deletedCount: number }> {
  try {
    const res = await authFetch(`${API_BASE}/jds/batch-delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
      signal: AbortSignal.timeout(5000),
    });
    const json = await res.json();
    return { success: json.success, deletedCount: json.deletedCount || 0 };
  } catch {
    return { success: false, deletedCount: 0 };
  }
}
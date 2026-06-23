// 简历库数据库服务 - 对接本地后端（Express + SQLite）
// 后端地址：http://localhost:3001
// 数据库文件：server/hr_agent.db（永久保存，重启不丢失）

import type { Resume, ResumeSource, ResumeStatus } from '@/types';
import { getToken, removeToken } from './api';

const API_BASE = 'http://localhost:3001/api';

/**
 * 带 JWT token 的 fetch 封装
 * 自动注入 Authorization header，401 时清除 token
 */
function authFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(init?.headers as Record<string, string> || {}),
  };
  // 如果没有显式设 Content-Type 且不是 FormData，默认设 JSON
  if (!headers['Content-Type'] && !(init?.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return fetch(url, { ...init, headers }).then(res => {
    if (res.status === 401) {
      removeToken();
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }
    return res;
  });
}

// ============================================
// 类型定义
// ============================================

export interface ResumeLibraryRecord extends Resume {
  libraryId: string;
  importBatchId?: string;
  importMethod: 'crawler' | 'upload' | 'api' | 'manual';
  originalSource: ResumeSource;
  dataQuality: number;
  isDuplicate: boolean;
  duplicateOf?: string;
  tags: string[];
  notes?: string;
  archivedAt?: string;
  archivedBy?: string;
}

export interface ImportBatch {
  id: string;
  method: 'crawler' | 'upload' | 'api' | 'manual';
  source: ResumeSource;
  totalCount: number;
  successCount: number;
  failCount: number;
  startedAt: string;
  completedAt?: string;
  status: 'running' | 'completed' | 'failed';
}

// ============================================
// 检查后端连接
// ============================================

let _backendAvailable: boolean | null = null;
let _lastCheckTime = 0;

export async function checkBackendAvailable(): Promise<boolean> {
  // 如果之前检测成功，缓存5分钟；失败则每次都重试
  const now = Date.now();
  if (_backendAvailable === true && now - _lastCheckTime < 5 * 60 * 1000) return true;
  if (_backendAvailable === false && now - _lastCheckTime < 10 * 1000) return false;
  try {
    const res = await fetch(`${API_BASE}/health`, { signal: AbortSignal.timeout(3000) }); // health 不需要 token
    _backendAvailable = res.ok;
    _lastCheckTime = now;
  } catch {
    _backendAvailable = false;
    _lastCheckTime = now;
  }
  return _backendAvailable;
}

// 重置缓存（用于重连）
export function resetBackendCache() {
  _backendAvailable = null;
}

// ============================================
// 简历库核心操作
// ============================================

/**
 * 将简历保存到库（含去重）
 */
export async function saveToLibrary(
  resume: Resume,
  options: {
    importMethod: 'crawler' | 'upload' | 'api' | 'manual';
    batchId?: string;
    checkDuplicate?: boolean;
  }
): Promise<{ success: boolean; libraryId?: string; isDuplicate?: boolean; error?: string }> {
  const { importMethod, batchId } = options;

  const available = await checkBackendAvailable();
  if (!available) {
    console.warn('[简历库] 后端不可用，数据将不会被持久化。请启动 server/index.js');
    return { success: false, error: '后端服务未启动，请运行 server/index.js' };
  }

  try {
    const payload = {
      ...resume,
      importMethod,
      importBatchId: batchId,
      originalSource: resume.source,
    };

    const res = await authFetch(`${API_BASE}/resumes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    const d = json.data || {};
    return { success: json.success, libraryId: d.libraryId, isDuplicate: d.isDuplicate, error: json.error };
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/**
 * 批量保存简历到库
 */
export async function batchSaveToLibrary(
  resumes: Resume[],
  options: {
    importMethod: 'crawler' | 'upload' | 'api' | 'manual';
    source: ResumeSource;
  }
): Promise<ImportBatch> {
  const { importMethod, source } = options;

  const available = await checkBackendAvailable();
  if (!available) {
    throw new Error('后端服务未启动，请运行 server/index.js');
  }

  const res = await authFetch(`${API_BASE}/resumes/batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resumes, importMethod, source }),
  });

  const json = await res.json();
  if (!json.success) throw new Error(json.error);

  const d = json.data || {};
  return {
    id: d.batchId,
    method: importMethod,
    source,
    totalCount: d.total,
    successCount: d.successCount,
    failCount: d.failCount,
    startedAt: new Date().toISOString(),
    completedAt: new Date().toISOString(),
    status: 'completed',
  };
}

/**
 * 从文件导入并入库 - 通过后端解析接口处理不同格式
 * 
 * 支持 PDF、DOCX、XLS/XLSX、TXT/MD
 * 后端自动按格式解析提取文本和结构化数据
 */
export async function importFromFile(
  file: File,
  options: { parseContent?: boolean; source: ResumeSource }
): Promise<{ success: boolean; resume?: Resume; error?: string }> {
  const { source } = options;

  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, error: '后端服务未启动，请运行 server/index.js' };
  }

  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('source', source || 'upload');
    formData.append('importMethod', 'upload');

    const res = await authFetch(`${API_BASE}/resumes/parse`, {
      method: 'POST',
      body: formData,
    });

    const json = await res.json();

    if (json.success) {
      const d = json.data || {};
      return { success: true, resume: d.resume };
    } else {
      return { success: false, error: json.error || '解析失败' };
    }
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

// ============================================
// 简历库查询操作
// ============================================

/**
 * 获取所有简历（支持过滤）
 */
export async function getLibraryResumes(
  filters?: {
    status?: ResumeStatus;
    source?: ResumeSource;
    tags?: string[];
    tag?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<ResumeLibraryRecord[]> {
  const available = await checkBackendAvailable();
  if (!available) return [];

  const params = new URLSearchParams();
  if (filters?.status)    params.set('status', filters.status);
  if (filters?.source)    params.set('source', filters.source);
  if (filters?.startDate) params.set('startDate', filters.startDate);
  if (filters?.endDate)   params.set('endDate', filters.endDate);
  if (filters?.tag)       params.set('tag', filters.tag);

  const res = await authFetch(`${API_BASE}/resumes?${params}`);
  const json = await res.json();
  return json.success ? json.data : [];
}

/**
 * 获取简历库中所有已使用的标签
 */
export async function getAllTags(): Promise<string[]> {
  const available = await checkBackendAvailable();
  if (!available) return [];

  const res = await authFetch(`${API_BASE}/tags`);
  const json = await res.json();
  return json.success ? json.data : [];
}

/**
 * 更新简历的标签
 */
export async function updateResumeTags(libraryId: string, tags: string[]): Promise<boolean> {
  const available = await checkBackendAvailable();
  if (!available) return false;

  const res = await authFetch(`${API_BASE}/resumes/${libraryId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tags }),
  });
  const json = await res.json();
  return json.success;
}

/**
 * 根据 ID 获取单条简历
 */
export async function getLibraryResumeById(libraryId: string): Promise<ResumeLibraryRecord | undefined> {
  const available = await checkBackendAvailable();
  if (!available) return undefined;

  const res = await authFetch(`${API_BASE}/resumes/${libraryId}`);
  const json = await res.json();
  return json.success ? json.data : undefined;
}

/**
 * 搜索简历库
 */
export async function searchLibrary(query: string): Promise<ResumeLibraryRecord[]> {
  const available = await checkBackendAvailable();
  if (!available) return [];

  const res = await authFetch(`${API_BASE}/resumes?q=${encodeURIComponent(query)}`);
  const json = await res.json();
  return json.success ? json.data : [];
}

/**
 * 获取导入批次列表
 */
export async function getImportBatches(): Promise<ImportBatch[]> {
  const available = await checkBackendAvailable();
  if (!available) return [];

  const res = await authFetch(`${API_BASE}/batches`);
  const json = await res.json();
  return json.success ? json.data : [];
}

// ============================================
// 简历库管理操作
// ============================================

/**
 * 更新简历状态
 */
export async function updateLibraryResumeStatus(
  libraryId: string,
  status: ResumeStatus,
  options?: { notes?: string; tags?: string[] }
): Promise<boolean> {
  const available = await checkBackendAvailable();
  if (!available) return false;

  const res = await authFetch(`${API_BASE}/resumes/${libraryId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, ...options }),
  });
  const json = await res.json();
  return json.success;
}

/**
 * 归档简历
 */
export async function archiveResume(libraryId: string, archivedBy: string): Promise<boolean> {
  return updateLibraryResumeStatus(libraryId, 'archived', {
    notes: `归档人: ${archivedBy}`,
  });
}

/**
 * 删除简历
 */
export async function deleteFromLibrary(libraryId: string): Promise<boolean> {
  const available = await checkBackendAvailable();
  if (!available) return false;

  const res = await authFetch(`${API_BASE}/resumes/${libraryId}`, { method: 'DELETE' });
  const json = await res.json();
  return json.success;
}

/**
 * 批量删除简历
 */
export async function batchDeleteFromLibrary(ids: string[]): Promise<{ success: boolean; deletedCount: number; notFound: string[]; total: number }> {
  const available = await checkBackendAvailable();
  if (!available) return { success: false, deletedCount: 0, notFound: ids, total: ids.length };

  const res = await authFetch(`${API_BASE}/resumes/batch-delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
  const json = await res.json();
  const d = json.data || {};
  return { success: json.success, deletedCount: d.deletedCount || 0, notFound: d.notFound || [], total: d.total || ids.length };
}

/**
 * 获取统计数据
 */
export async function getLibraryStats(): Promise<{
  total: number;
  newToday: number;
  pendingReview: number;
  bySource: { source: string; count: number }[];
  byStatus: { status: string; count: number }[];
}> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { total: 0, newToday: 0, pendingReview: 0, bySource: [], byStatus: [] };
  }

  const res = await authFetch(`${API_BASE}/stats`);
  const json = await res.json();
  return json.success ? json.data : { total: 0, newToday: 0, pendingReview: 0, bySource: [], byStatus: [] };
}

/**
 * 初始化（兼容旧调用，检测后端连接）
 */
export async function initLibraryDB(): Promise<void> {
  const available = await checkBackendAvailable();
  if (available) {
    console.log('[简历库] 已连接本地数据库，数据将永久保存');
  } else {
    console.warn('[简历库] ⚠️ 后端服务未检测到，请启动：');
    console.warn('  cd server && node index.js');
  }
}

// ============================================
// 分块处理器
// ============================================

export interface ChunkResult {
  chunkIndex: number;
  source: 'excel' | 'text';
  sheetName?: string;
  rowIndex?: number;
  data: Record<string, any>;
  rawContent?: string;
}

export interface ChunkParseResponse {
  success: boolean;
  totalChunks: number;
  chunks: ChunkResult[];
  fileInfo: { name: string; size: number; ext: string; mimeType: string };
  error?: string;
}

/**
 * 分块解析文件 - 返回拆分预览，不入库
 */
export async function chunkParseFile(file: File): Promise<ChunkParseResponse> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, totalChunks: 0, chunks: [], fileInfo: { name: file.name, size: file.size, ext: '', mimeType: '' }, error: '后端服务未启动' };
  }

  try {
    const formData = new FormData();
    formData.append('file', file);

    const res = await authFetch(`${API_BASE}/resumes/chunk-parse`, {
      method: 'POST',
      body: formData,
    });

    const json = await res.json();
    // 后端已统一为 { success, data: { totalChunks, chunks, fileInfo } } 格式
    const d = json.data || {};
    return {
      success: json.success,
      totalChunks: d.totalChunks || 0,
      chunks: d.chunks || [],
      fileInfo: d.fileInfo || { name: file.name, size: file.size, ext: '', mimeType: '' },
      error: json.error,
    };
  } catch (e) {
    return { success: false, totalChunks: 0, chunks: [], fileInfo: { name: file.name, size: file.size, ext: '', mimeType: '' }, error: String(e) };
  }
}

/**
 * 批量保存分块结果到简历库
 */
export async function chunkSaveToLibrary(
  chunks: Record<string, any>[],
  options: { source?: ResumeSource; importMethod?: string }
): Promise<{ success: boolean; successCount: number; failCount: number; total: number; results: any[] }> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, successCount: 0, failCount: 0, total: 0, results: [] };
  }

  try {
    const res = await authFetch(`${API_BASE}/resumes/chunk-save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chunks,
        source: options.source || 'upload',
        importMethod: options.importMethod || 'upload',
      }),
    });

    const json = await res.json();
    const d = json.data || {};
    return { success: json.success, successCount: d.successCount || 0, failCount: d.failCount || 0, total: d.total || chunks.length, results: d.results || [] };
  } catch (e) {
    return { success: false, successCount: 0, failCount: 0, total: chunks.length, results: [] };
  }
}

/**
 * 纯文本分块解析 - 将粘贴的文本按分隔符拆分为多份简历预览
 */
export async function chunkParseText(text: string): Promise<ChunkParseResponse> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, totalChunks: 0, chunks: [], fileInfo: { name: '文本输入', size: 0, ext: 'txt', mimeType: 'text/plain' }, error: '后端服务未启动' };
  }

  try {
    const res = await authFetch(`${API_BASE}/resumes/chunk-text`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    const json = await res.json();
    // 后端已统一为 { success, data: { totalChunks, chunks, fileInfo } } 格式
    const d = json.data || {};
    return {
      success: json.success,
      totalChunks: d.totalChunks || 0,
      chunks: d.chunks || [],
      fileInfo: d.fileInfo || { name: '文本输入', size: 0, ext: 'txt', mimeType: 'text/plain' },
      error: json.error,
    };
  } catch (e) {
    return { success: false, totalChunks: 0, chunks: [], fileInfo: { name: '文本输入', size: 0, ext: 'txt', mimeType: 'text/plain' }, error: String(e) };
  }
}

// ============================================
// AI 解析服务
// ============================================

export interface AIConfig {
  engine: 'ollama' | 'cloud';
  ollamaUrl?: string;
  ollamaModel?: string;
  cloudUrl?: string;
  cloudModel?: string;
  cloudApiKey?: string;
  jdModel?: string;
  scoreModel?: string;
}

export interface AITestResult {
  ok: boolean;
  message: string;
  models?: string[];
}

export interface AIParseResult {
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  gender?: string | null;
  age?: number | null;
  location?: string | null;
  expected_salary_min?: number | null;
  expected_salary_max?: number | null;
  education?: Array<{
    school?: string;
    major?: string;
    degree?: string;
    startDate?: string;
    endDate?: string;
  }>;
  workExperience?: Array<{
    company?: string;
    position?: string;
    department?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
    achievements?: string[];
  }>;
  skills?: Array<{
    name?: string;
    level?: string;
    years?: number | null;
  }>;
  certifications?: string[];
  selfEvaluation?: string | null;
  projects?: Array<{
    name?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    description?: string;
    technologies?: string[];
  }>;
}

/** 获取 AI 配置 */
export async function getAIConfig(): Promise<AIConfig> {
  try {
    const res = await authFetch(`${API_BASE}/settings/ai-config`);
    const json = await res.json();
    return json.data || { engine: 'ollama' };
  } catch {
    return { engine: 'ollama' };
  }
}

/** 保存 AI 配置 */
export async function saveAIConfig(config: Partial<AIConfig>): Promise<boolean> {
  const res = await authFetch(`${API_BASE}/settings/ai-config`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  const json = await res.json();
  return json.success;
}

/** 测试 AI 连接 */
export async function testAIConnection(config: Partial<AIConfig>): Promise<AITestResult> {
  const res = await authFetch(`${API_BASE}/settings/ai-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  const json = await res.json();
  return json.data;
}

/** 用 AI 解析简历文本 */
export async function aiParseText(text: string, engine?: string): Promise<{ success: boolean; data?: AIParseResult; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/ai-parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, engine }),
      signal: AbortSignal.timeout(600000), // 10分钟超时（Ollama CPU推理可能很慢）
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 用 AI 解析上传的简历文件 */
export async function aiParseFile(file: File, engine?: string): Promise<{
  success: boolean;
  data?: { parsed: AIParseResult; rawContent: string; originalname: string };
  error?: string;
}> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, error: '后端服务未启动' };
  }

  try {
    const formData = new FormData();
    formData.append('file', file);
    if (engine) formData.append('engine', engine);

    const res = await authFetch(`${API_BASE}/ai-parse-file`, {
      method: 'POST',
      body: formData,
      signal: AbortSignal.timeout(600000), // 10分钟超时（Ollama CPU推理可能很慢）
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 用 AI 生成 JD */
export async function aiGenerateJD(params: {
  jobTitle: string;
  department?: string;
  level?: string;
  location?: string;
  salaryRange?: { min: number; max: number };
  additionalRequirements?: string;
}): Promise<{
  success: boolean;
  data?: {
    title: string;
    department: string;
    level: string;
    location: string;
    salaryMin?: number;
    salaryMax?: number;
    description: string;
    responsibilities: string[];
    requirements: string[];
    skills: string[];
    benefits: string[];
  };
  error?: string;
}> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, error: '后端服务未启动' };
  }

  try {
    const res = await authFetch(`${API_BASE}/ai-generate-jd`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(600000),
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

// ============================================
// BOSS 直聘简历同步服务
// ============================================

export interface BossJob {
  id: number;
  encryptJobId: string;
  name: string;
  salary: string;
  location: string;
  updatedAt?: string;
}

export interface BossSyncStatus {
  running: boolean;
  mode: string | null;
  startedAt: string | null;
  totals: Record<string, number> | null;
  error: string | null;
  lastResult: any;
  stats: { totalResumes: number; totalJobs: number };
  jobs: { jobs: BossJob[]; updatedAt?: string };
}

export interface BossSyncResult {
  ok: boolean;
  resume_root: string;
  mode: string;
  totals: {
    candidates_discovered: number;
    downloaded: number;
    skipped_existing: number;
    pending_security_id: number;
    failed: number;
  };
}

export interface BossImportResult {
  batchId: string;
  imported: number;
  skipped: number;
  failed: number;
  total: number;
  results: Array<{ name: string; libraryId?: string; isDuplicate?: boolean; status?: string; reason?: string; error?: string }>;
}

/** 获取 BOSS 同步状态、统计和岗位列表 */
export async function getBossSyncStatus(): Promise<{ success: boolean; data: BossSyncStatus }> {
  try {
    const res = await authFetch(`${API_BASE}/resumes/sync-boss/status`);
    return await res.json();
  } catch (e) {
    return { success: false, data: { running: false, mode: null, startedAt: null, totals: null, error: String(e), lastResult: null, stats: { totalResumes: 0, totalJobs: 0 }, jobs: { jobs: [] } } };
  }
}

/** 刷新在线岗位列表 */
export async function bossRefreshJobs(): Promise<{ success: boolean; data?: BossSyncResult; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/resumes/sync-boss/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 同步所有岗位的简历 */
export async function bossSyncAll(opts?: { dryRun?: boolean; force?: boolean; max?: number }): Promise<{ success: boolean; data?: BossSyncResult; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/resumes/sync-boss/sync-all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts || {}),
      signal: AbortSignal.timeout(600000), // 10 min
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 同步单个岗位的简历 */
export async function bossSyncJob(jobId: string, opts?: { dryRun?: boolean; force?: boolean; max?: number }): Promise<{ success: boolean; data?: BossSyncResult; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/resumes/sync-boss/sync-job`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId, ...opts }),
      signal: AbortSignal.timeout(600000),
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 将已下载的简历导入平台数据库 */
export async function bossImportResumes(): Promise<{ success: boolean; data?: BossImportResult; error?: string }> {
  try {
    const res = await authFetch(`${API_BASE}/resumes/sync-boss/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

/** 用 AI 批量生成 JD */
export async function aiBatchGenerateJD(jobs: {
  jobTitle: string;
  department?: string;
  level?: string;
  location?: string;
  salaryRange?: { min: number; max: number };
  additionalRequirements?: string;
}[]): Promise<{
  success: boolean;
  data?: {
    results: {
      index: number;
      title: string;
      department: string;
      level: string;
      location: string;
      salaryMin?: number;
      salaryMax?: number;
      description: string;
      responsibilities: string[];
      requirements: string[];
      skills: string[];
      benefits: string[];
    }[];
    errors: { index: number; jobTitle: string; error: string }[];
  };
  error?: string;
}> {
  const available = await checkBackendAvailable();
  if (!available) {
    return { success: false, error: '后端服务未启动' };
  }

  try {
    const res = await authFetch(`${API_BASE}/ai-batch-generate-jd`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobs }),
      signal: AbortSignal.timeout(1800000), // 30 min for batch
    });
    return await res.json();
  } catch (e) {
    return { success: false, error: String(e) };
  }
}

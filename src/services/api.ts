/**
 * 统一 API 封装层
 * - 自动注入 JWT token
 * - 401 自动跳登录
 * - 统一错误处理
 */

const API_BASE = 'http://localhost:3001/api';

// ============================================
// Token 管理
// ============================================

const TOKEN_KEY = 'hr_agent_token';
const USER_KEY = 'hr_agent_user';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  roleId: string;
  roleName: string;
  role: string;
  permissions: string[];
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getAuthUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function setAuthUser(user: AuthUser): void {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function isAuthenticated(): boolean {
  return !!getToken();
}

export function hasPermission(permission: string): boolean {
  const user = getAuthUser();
  if (!user) return false;
  if (user.permissions.includes('all')) return true;
  return user.permissions.includes(permission);
}

// ============================================
// 统一 fetch 封装
// ============================================

let onUnauthorized: (() => void) | null = null;

export function setOnUnauthorized(cb: () => void) {
  onUnauthorized = cb;
}

async function request<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; code?: string }> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const json = await res.json();

  if (res.status === 401) {
    // token 过期或无效 → 清除并触发跳转
    removeToken();
    if (onUnauthorized) onUnauthorized();
    return { success: false, error: json.error || '登录已过期，请重新登录', code: json.code };
  }

  if (res.status === 403) {
    return { success: false, error: json.error || '权限不足' };
  }

  return json;
}

// ============================================
// HTTP 方法快捷封装
// ============================================

export const api = {
  get: <T = any>(path: string) => request<T>(path, { method: 'GET' }),

  post: <T = any>(path: string, body?: any) =>
    request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),

  put: <T = any>(path: string, body?: any) =>
    request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined }),

  patch: <T = any>(path: string, body?: any) =>
    request<T>(path, { method: 'PATCH', body: body ? JSON.stringify(body) : undefined }),

  delete: <T = any>(path: string) => request<T>(path, { method: 'DELETE' }),

  /** 文件上传（自动设置 multipart） */
  upload: <T = any>(path: string, formData: FormData) => {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;
    // 不设 Content-Type，让浏览器自动设 multipart boundary
    return fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers,
      body: formData,
    }).then(res => res.json());
  },
};

// ============================================
// 认证 API
// ============================================

export async function login(username: string, password: string) {
  const result = await api.post<{ token: string; user: AuthUser }>('/auth/login', { username, password });
  if (result.success && result.data) {
    setToken(result.data.token);
    setAuthUser(result.data.user);
  }
  return result;
}

export async function getMe() {
  return api.get<AuthUser>('/auth/me');
}

export async function changePassword(oldPassword: string, newPassword: string) {
  return api.put('/auth/password', { oldPassword, newPassword });
}

export async function resetPassword(userId: string, newPassword: string) {
  return api.post('/auth/reset-password', { userId, newPassword });
}

export function logout() {
  removeToken();
}

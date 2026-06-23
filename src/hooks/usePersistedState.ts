import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'hr-agent-state';

/**
 * 持久化状态的结构
 */
interface PersistedState {
  currentPage: string;
  sidebarOpen: boolean;
  // ResumeLibrary 专用
  libraryFilters?: {
    searchQuery?: string;
    statusFilter?: string;
    sourceFilter?: string;
  };
}

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { currentPage: 'dashboard', sidebarOpen: true };
}

function saveState(state: PersistedState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

/**
 * usePersistedState - 将状态同时同步到 localStorage
 * @param key 状态键名
 * @param defaultValue 默认值
 */
export function usePersistedState<T>(key: keyof PersistedState, defaultValue: T) {
  const initial = loadState();
  const [value, setValue] = useState<T>((initial[key] as T) ?? defaultValue);

  useEffect(() => {
    const state = loadState();
    (state as any)[key] = value;
    saveState(state);
  }, [key, value]);

  return [value, setValue] as const;
}

/**
 * useLibraryFilters - 简历库筛选状态，URL 优先，localStorage 兜底
 */
export function useLibraryFilters() {
  // 初始化：从 URL 读取，URL 没有则从 localStorage 读
  const getInitial = () => {
    const params = new URLSearchParams(window.location.search);
    const urlFilters = {
      searchQuery: params.get('q') || '',
      statusFilter: params.get('status') || 'all',
      sourceFilter: params.get('source') || 'all',
    };
    // URL 优先，否则用 localStorage
    const stored = loadState();
    return {
      searchQuery: urlFilters.searchQuery || stored.libraryFilters?.searchQuery || '',
      statusFilter: urlFilters.statusFilter || stored.libraryFilters?.statusFilter || 'all',
      sourceFilter: urlFilters.sourceFilter || stored.libraryFilters?.sourceFilter || 'all',
    };
  };

  const [filters, setFilters] = useState(getInitial);

  // 同步到 URL（replace 当前 history，避免污染浏览器历史）
  const updateFilters = useCallback((updates: Partial<typeof filters>) => {
    setFilters(prev => {
      const next = { ...prev, ...updates };

      // 更新 URL 参数
      const params = new URLSearchParams(window.location.search);
      if (updates.searchQuery !== undefined) {
        if (updates.searchQuery) params.set('q', updates.searchQuery);
        else params.delete('q');
      }
      if (updates.statusFilter !== undefined) {
        if (updates.statusFilter && updates.statusFilter !== 'all') params.set('status', updates.statusFilter);
        else params.delete('status');
      }
      if (updates.sourceFilter !== undefined) {
        if (updates.sourceFilter && updates.sourceFilter !== 'all') params.set('source', updates.sourceFilter);
        else params.delete('source');
      }

      const search = params.toString();
      const newUrl = search
        ? `${window.location.pathname}?${search}`
        : window.location.pathname;
      window.history.replaceState(null, '', newUrl);

      // 持久化到 localStorage
      const state = loadState();
      state.libraryFilters = next;
      saveState(state);

      return next;
    });
  }, []);

  return [filters, updateFilters] as const;
}

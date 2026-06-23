// HR智能体平台 - 辅助函数（来源/状态映射）

import type { ResumeSource } from '@/types';

// ==================== 辅助函数 ====================

export function getSourceName(source: ResumeSource): string {
  const names: Record<ResumeSource, string> = {
    boss: 'Boss直聘',
    zhilian: '智联招聘',
    liepin: '猎聘',
    '51job': '前程无忧',
    upload: '本地上传',
    email: '邮件导入',
    api: 'API接入'
  };
  return names[source] || source;
}

export function getStatusName(status: string): string {
  const names: Record<string, string> = {
    new: '新导入',
    parsed: '已解析',
    scored: '已评分',
    reviewed: '已审核',
    archived: '已归档'
  };
  return names[status] || status;
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    new: 'bg-blue-100 text-blue-800',
    parsed: 'bg-yellow-100 text-yellow-800',
    scored: 'bg-green-100 text-green-800',
    reviewed: 'bg-purple-100 text-purple-800',
    archived: 'bg-gray-100 text-gray-800'
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

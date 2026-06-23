import { useState, useEffect } from 'react';
import { 
  Briefcase, 
  Users, 
  FileText, 
  TrendingUp,
  Calendar,
  Award,
  ArrowUpRight
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { getSourceName } from '@/data/mockData';
import { api } from '@/services/api';
import type { ResumeSource } from '@/types';

type Page = 'dashboard' | 'jd' | 'collect' | 'score' | 'library';

interface DashboardProps {
  onNavigate?: (page: Page) => void;
  currentPage?: string;
}

interface DashboardData {
  total: number;
  newToday: number;
  pendingReview: number;
  sourceDistribution: { source: string; count: number }[];
  topSkills: { name: string; count: number }[];
  byStatus: { status: string; count: number }[];
  recentTrend: { date: string; count: number }[];
}

export function Dashboard({ onNavigate, currentPage }: DashboardProps) {
  const [stats, setStats] = useState<DashboardData>({
    total: 0,
    newToday: 0,
    pendingReview: 0,
    sourceDistribution: [],
    topSkills: [],
    byStatus: [],
    recentTrend: []
  });
  const [loading, setLoading] = useState(true);

  // 切换到仪表盘页面时重新加载数据
  useEffect(() => {
    if (currentPage === 'dashboard') {
      loadDashboardData();
    }
  }, [currentPage]);

  async function loadDashboardData() {
    try {
      const json = await api.get<DashboardData>('/dashboard');
      if (json.success && json.data) {
        setStats(json.data);
      }
    } catch (e) {
      console.warn('[仪表盘] 后端不可用，显示空数据', e);
    } finally {
      setLoading(false);
    }
  }

  const sourceColors: Record<string, string> = {
    boss: 'bg-blue-500',
    zhilian: 'bg-green-500',
    liepin: 'bg-purple-500',
    '51job': 'bg-orange-500',
    upload: 'bg-gray-500',
    email: 'bg-pink-500',
    api: 'bg-cyan-500'
  };

  const maxSkillCount = stats.topSkills.length > 0 ? stats.topSkills[0].count : 1;

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">仪表盘</h1>
          <p className="text-muted-foreground mt-1">
            欢迎使用HR智能体平台，实时掌握招聘动态
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="h-4 w-4" />
          {new Date().toLocaleDateString('zh-CN', { 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric',
            weekday: 'long'
          })}
        </div>
      </div>

      {/* 核心指标卡片 */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">简历总数</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '...' : stats.total}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-green-600 flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" />
                +{stats.newToday} 今日新增
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">待审核简历</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '...' : stats.pendingReview}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-yellow-600">需要尽快处理</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">简历来源数</CardTitle>
            <Briefcase className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '...' : stats.sourceDistribution.length}</div>
            <p className="text-xs text-muted-foreground">
              <span className="text-blue-600">多渠道采集</span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">热门技能数</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{loading ? '...' : stats.topSkills.length}</div>
            <p className="text-xs text-muted-foreground">
              <span className={stats.topSkills.length > 0 ? 'text-green-600' : 'text-muted-foreground'}>
                {stats.topSkills.length > 0 ? `最热门: ${stats.topSkills[0]?.name || '-'}` : '暂无数据'}
              </span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 详细统计 */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* 来源分布 */}
        <Card>
          <CardHeader>
            <CardTitle>简历来源分布</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.sourceDistribution.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                暂无数据，请先采集简历
              </p>
            ) : (
              <div className="space-y-4">
                {stats.sourceDistribution.map((item) => (
                  <div key={item.source} className="flex items-center gap-4">
                    <div className={`w-3 h-3 rounded-full ${sourceColors[item.source] || 'bg-gray-400'}`} />
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">
                          {getSourceName(item.source as ResumeSource)}
                        </span>
                        <span className="text-sm text-muted-foreground">{item.count} 份</span>
                      </div>
                      <Progress 
                        value={stats.total > 0 ? (item.count / stats.total) * 100 : 0} 
                        className="h-2"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 热门技能 */}
        <Card>
          <CardHeader>
            <CardTitle>热门技能TOP5</CardTitle>
          </CardHeader>
          <CardContent>
            {stats.topSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                暂无数据，请先采集简历
              </p>
            ) : (
              <div className="space-y-4">
                {stats.topSkills.map((skill, index) => (
                  <div key={skill.name} className="flex items-center gap-4">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold">
                      {index + 1}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium">{skill.name}</span>
                        <Badge variant="secondary">{skill.count} 人</Badge>
                      </div>
                      <Progress 
                        value={(skill.count / maxSkillCount) * 100} 
                        className="h-2"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 快捷操作 */}
      <Card>
        <CardHeader>
          <CardTitle>快捷操作</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            <div
              onClick={() => onNavigate?.('jd')}
              className="flex items-center gap-3 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                <FileText className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="font-medium">生成JD</p>
                <p className="text-xs text-muted-foreground">快速创建职位描述</p>
              </div>
            </div>
            <div
              onClick={() => onNavigate?.('collect')}
              className="flex items-center gap-3 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                <Users className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="font-medium">采集简历</p>
                <p className="text-xs text-muted-foreground">从招聘网站导入</p>
              </div>
            </div>
            <div
              onClick={() => onNavigate?.('score')}
              className="flex items-center gap-3 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="font-medium">批量评分</p>
                <p className="text-xs text-muted-foreground">AI智能评估简历</p>
              </div>
            </div>
            <div
              onClick={() => onNavigate?.('library')}
              className="flex items-center gap-3 p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors cursor-pointer"
            >
              <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
                <Award className="h-5 w-5 text-orange-600" />
              </div>
              <div>
                <p className="font-medium">查看报告</p>
                <p className="text-xs text-muted-foreground">招聘数据分析</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

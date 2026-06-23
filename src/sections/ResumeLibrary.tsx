// 简历库管理页面

import { useState, useEffect, useCallback } from 'react';
import {
  Search,
  Filter,
  Download,
  Eye,
  Star,
  Trash2,
  RotateCw,
  User,
  MapPin,
  Mail,
  Phone,
  Briefcase,
  GraduationCap,
  Zap,
  Calendar,
  MoreHorizontal,
  TrendingUp,
  CheckCircle2,
  X,
  Brain,
  FolderGit2,
  Award,
  Wallet,
  FileText,
  Target,
  Link,
  Clock,
  Inbox,
  FileSearch,
  FileCheck,
  ClipboardCheck,
  Archive,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useToast } from '@/hooks/use-toast';
import { useLibraryFilters } from '@/hooks/usePersistedState';
import { 
  getLibraryResumes, 
  searchLibrary, 
  deleteFromLibrary, 
  batchDeleteFromLibrary,
  updateLibraryResumeStatus,
  getLibraryStats,
  type ResumeLibraryRecord 
} from '@/services/resumeLibraryDB';
import { getResumeScore, scoreResume, loadScoresFromDB } from '@/services/scoringService';
import { getSourceName, getStatusName, getStatusColor } from '@/data/mockData';
import type { ResumeScore, ResumeSource } from '@/types';

/**
 * 判断 rawContent 是否为 Base64 编码的二进制内容
 * Base64 字符串只包含 A-Z a-z 0-9 + / =，且长度较长、无换行
 */
function isBase64Content(content: string): boolean {
  if (!content || content.length < 100) return false;
  // 纯文本通常包含换行、中文、空格等
  // Base64 只含字母数字+/=
  const stripped = content.replace(/\s/g, '');
  return /^[A-Za-z0-9+/=]+$/.test(stripped) && stripped.length > 200;
}

/**
 * 原始简历内容查看器
 * - 纯文本：直接显示
 * - 二进制文件（PDF/Word 等 Base64）：提供下载按钮
 */
function RawContentViewer({ rawContent, fileName }: { rawContent: string; fileName: string }) {
  const isBinary = isBase64Content(rawContent);

  const handleDownload = useCallback(() => {
    // 从 Base64 生成下载链接
    const byteChars = atob(rawContent);
    const byteNumbers = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      byteNumbers[i] = byteChars.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'resume'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [rawContent, fileName]);

  if (isBinary) {
    return (
      <div className="mt-3 p-3 bg-gray-50 rounded-lg">
        <div className="flex items-center gap-3">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">
            此简历为二进制文件（PDF/Word/Excel），无法直接预览文本
          </span>
          <button
            onClick={handleDownload}
            className="text-sm text-primary hover:underline flex items-center gap-1"
          >
            <Download className="h-3 w-3" />
            下载原始文件
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 p-3 bg-gray-50 rounded-lg">
      <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
        {rawContent}
      </pre>
    </div>
  );
}

export function ResumeLibrary() {
  const { toast } = useToast();
  const [resumes, setResumes] = useState<ResumeLibraryRecord[]>([]);
  const [filteredResumes, setFilteredResumes] = useState<ResumeLibraryRecord[]>([]);
  const [filters, setFilters] = useLibraryFilters();
  const { searchQuery, statusFilter, sourceFilter } = filters;
  const [selectedResume, setSelectedResume] = useState<ResumeLibraryRecord | null>(null);
  const [selectedScore, setSelectedScore] = useState<ResumeScore | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [stats, setStats] = useState({ total: 0, newToday: 0, byStatus: [] as { status: string; count: number }[] });
  const [isFilterLoading, setIsFilterLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBatchDeleteOpen, setIsBatchDeleteOpen] = useState(false);
  const [isBatchDeleting, setIsBatchDeleting] = useState(false);

  // 从简历库独立数据库加载数据
  const loadLibraryData = async (showLoading = false) => {
    if (showLoading) setIsFilterLoading(true);
    try {
      const status = statusFilter === 'all' ? undefined : statusFilter;
      const source = sourceFilter === 'all' ? undefined : sourceFilter;

      // 带上所有过滤条件加载数据
      const data = await getLibraryResumes({ status, source });
      setResumes(data);

      // 搜索过滤：搜索时也带上 status 过滤
      let result = data;
      if (searchQuery) {
        const searchResult = await searchLibrary(searchQuery);
        // 在搜索结果中再按当前 status/source 过滤
        result = searchResult.filter(r => {
          if (status && r.status !== status) return false;
          if (source && (r.originalSource || r.source) !== source) return false;
          return true;
        });
      }
      setFilteredResumes(result);

      // 批量加载评分（从数据库持久化存储恢复）
      if (result.length > 0) {
        await loadScoresFromDB(result.map(r => r.id));
      }

      // 更新统计
      const libraryStats = await getLibraryStats();
      setStats({ total: libraryStats.total, newToday: libraryStats.newToday, byStatus: libraryStats.byStatus });
    } finally {
      if (showLoading) setIsFilterLoading(false);
    }
  };

  useEffect(() => {
    loadLibraryData();
    // 定时刷新（每10秒静默检查新数据，不触发 loading 状态）
    const interval = setInterval(() => loadLibraryData(false), 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    loadLibraryData(true);
  }, [statusFilter, sourceFilter, searchQuery]);

  const handleViewDetail = (resume: ResumeLibraryRecord) => {
    setSelectedResume(resume);
    const score = getResumeScore(resume.id);
    setSelectedScore(score || null);
    setIsDetailOpen(true);
  };

  const handleDelete = async (libraryId: string) => {
    await deleteFromLibrary(libraryId);
    loadLibraryData();
    toast({ title: '已从简历库删除' });
  };

  const handleStatusChange = async (libraryId: string, status: ResumeLibraryRecord['status']) => {
    await updateLibraryResumeStatus(libraryId, status);
    loadLibraryData();
    toast({ title: '状态已更新' });
  };

  const handleQuickScore = (resume: ResumeLibraryRecord) => {
    const score = scoreResume(resume);
    loadLibraryData();
    toast({ title: 'AI评分完成', description: `综合得分: ${score.overallScore}分` });
  };

  const toggleSelect = (libraryId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(libraryId) ? next.delete(libraryId) : next.add(libraryId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredResumes.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredResumes.map(r => r.libraryId)));
    }
  };

  const handleBatchDelete = async () => {
    if (selectedIds.size === 0) return;
    setIsBatchDeleting(true);
    try {
      const result = await batchDeleteFromLibrary([...selectedIds]);
      if (result.success) {
        toast({ title: '批量删除完成', description: `成功删除 ${result.deletedCount} 份简历` });
        setSelectedIds(new Set());
        loadLibraryData();
      } else {
        toast({ title: '批量删除失败', variant: 'destructive' });
      }
    } finally {
      setIsBatchDeleting(false);
      setIsBatchDeleteOpen(false);
    }
  };

  const getSkillLevelText = (level: string) => {
    const map: Record<string, string> = {
      beginner: '入门', intermediate: '熟悉', advanced: '精通', expert: '专家'
    };
    return map[level] || level;
  };

  const getSkillLevelColor = (level: string) => {
    const map: Record<string, string> = {
      beginner: 'bg-gray-100 text-gray-700',
      intermediate: 'bg-blue-100 text-blue-700',
      advanced: 'bg-green-100 text-green-700',
      expert: 'bg-purple-100 text-purple-700'
    };
    return map[level] || 'bg-gray-100 text-gray-700';
  };

  const sources: { value: ResumeSource | 'all'; label: string }[] = [
    { value: 'all', label: '全部来源' },
    { value: 'boss', label: 'Boss直聘' },
    { value: 'zhilian', label: '智联招聘' },
    { value: 'liepin', label: '猎聘' },
    { value: '51job', label: '前程无忧' },
    { value: 'upload', label: '本地上传' },
  ];

  const statuses = [
    { value: 'all', label: '全部', icon: <Inbox className="h-4 w-4" />, color: 'bg-gray-100 text-gray-700 hover:bg-gray-200', activeColor: 'bg-gray-700 text-white' },
    { value: 'new', label: '新导入', icon: <Inbox className="h-4 w-4" />, color: 'bg-blue-50 text-blue-700 hover:bg-blue-100', activeColor: 'bg-blue-600 text-white' },
    { value: 'parsed', label: '已解析', icon: <FileSearch className="h-4 w-4" />, color: 'bg-yellow-50 text-yellow-700 hover:bg-yellow-100', activeColor: 'bg-yellow-600 text-white' },
    { value: 'scored', label: '已评分', icon: <FileCheck className="h-4 w-4" />, color: 'bg-green-50 text-green-700 hover:bg-green-100', activeColor: 'bg-green-600 text-white' },
    { value: 'reviewed', label: '已审核', icon: <ClipboardCheck className="h-4 w-4" />, color: 'bg-purple-50 text-purple-700 hover:bg-purple-100', activeColor: 'bg-purple-600 text-white' },
    { value: 'archived', label: '已归档', icon: <Archive className="h-4 w-4" />, color: 'bg-slate-50 text-slate-700 hover:bg-slate-100', activeColor: 'bg-slate-600 text-white' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">简历库</h1>
          <p className="text-muted-foreground mt-1">
            共 {filteredResumes.length} / {stats.total} 份简历
            {stats.newToday > 0 && (
              <span className="ml-2 text-green-600">今日新增 {stats.newToday} 份</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {selectedIds.size > 0 && (
            <>
              <Badge variant="secondary" className="gap-1">
                已选 {selectedIds.size} 项
              </Badge>
              <Button variant="outline" size="sm" onClick={() => setSelectedIds(new Set())}>
                取消选择
              </Button>
              <Button variant="destructive" size="sm" onClick={() => setIsBatchDeleteOpen(true)} disabled={isBatchDeleting}>
                <Trash2 className="h-4 w-4 mr-1" />
                批量删除 ({selectedIds.size})
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => loadLibraryData()}>
            <RotateCw className="h-4 w-4 mr-2" />
            刷新
          </Button>
          <Button variant="outline">
            <Download className="h-4 w-4 mr-2" />
            导出列表
          </Button>
        </div>
      </div>

      {/* 状态导航栏 */}
      <div className="flex flex-wrap gap-2">
        {statuses.map(s => {
          const count = s.value === 'all'
            ? stats.total
            : (stats.byStatus.find(b => b.status === s.value)?.count || 0);
          const isActive = statusFilter === s.value;
          return (
            <button
              key={s.value}
              onClick={() => setFilters({ statusFilter: s.value })}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-all ${
                isActive ? s.activeColor : s.color
              }`}
            >
              {s.icon}
              <span>{s.label}</span>
              <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                isActive ? 'bg-white/20' : 'bg-black/5'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 搜索与来源过滤 */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="搜索姓名、公司、技能..."
            value={searchQuery}
            onChange={e => setFilters({ searchQuery: e.target.value })}
            className="pl-9"
          />
          {searchQuery && (
            <button
              onClick={() => setFilters({ searchQuery: '' })}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Select value={sourceFilter} onValueChange={v => setFilters({ sourceFilter: v })}>
          <SelectTrigger className="w-[140px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sources.map(s => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {filteredResumes.length > 0 && (
          <div className="flex items-center gap-2 ml-auto">
            <Checkbox
              checked={selectedIds.size === filteredResumes.length && filteredResumes.length > 0}
              onCheckedChange={toggleSelectAll}
            />
            <span className="text-sm text-muted-foreground">全选</span>
          </div>
        )}
      </div>

      {/* 简历卡片列表 - 使用固定最小高度防止切换时跳动 */}
      <div style={{ minHeight: '60vh' }}>
        {isFilterLoading && filteredResumes.length === 0 ? (
          <div className="grid gap-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Card key={i} className="animate-pulse">
                <CardContent className="p-5">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-full bg-muted shrink-0" />
                    <div className="flex-1 space-y-3">
                      <div className="h-5 w-32 bg-muted rounded" />
                      <div className="h-4 w-48 bg-muted rounded" />
                      <div className="h-4 w-24 bg-muted rounded" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredResumes.length === 0 ? (
          <Card>
            <CardContent className="py-16 text-center text-muted-foreground">
              <User className="h-12 w-12 mx-auto mb-4 opacity-40" />
              <p className="text-lg">没有找到匹配的简历</p>
              <p className="text-sm mt-1">请调整筛选条件或前往简历采集模块导入</p>
            </CardContent>
          </Card>
        ) : (
          <div className={`grid gap-4 transition-opacity duration-200 ${isFilterLoading ? 'opacity-60' : 'opacity-100'}`}>
            {filteredResumes.map(resume => {
              const score = getResumeScore(resume.id);
              return (
                <Card key={resume.id} className={`hover:shadow-md transition-shadow ${selectedIds.has(resume.libraryId) ? 'ring-2 ring-primary/50 bg-primary/[0.02]' : ''}`}>
                  <CardContent className="p-5">
                    <div className="flex items-start gap-4">
                      {/* 选择框 */}
                      <div className="pt-1">
                        <Checkbox
                          checked={selectedIds.has(resume.libraryId)}
                          onCheckedChange={() => toggleSelect(resume.libraryId)}
                        />
                      </div>
                      {/* 头像 */}
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary/20 to-primary/40 flex items-center justify-center shrink-0">
                        <span className="text-lg font-bold text-primary">
                          {resume.name.charAt(0)}
                        </span>
                      </div>

                      {/* 主信息 */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h3 className="text-lg font-semibold">{resume.name}</h3>
                          <Badge className={getStatusColor(resume.status)}>
                            {getStatusName(resume.status)}
                          </Badge>
                          <Badge variant="outline">{getSourceName(resume.originalSource || resume.source)}</Badge>
                          {score && (
                            <div className="flex items-center gap-1.5 ml-auto">
                              <TrendingUp className="h-4 w-4 text-muted-foreground" />
                              <span className={`font-bold text-sm ${
                                score.overallScore >= 85 ? 'text-green-600' :
                                score.overallScore >= 70 ? 'text-blue-600' :
                                score.overallScore >= 60 ? 'text-yellow-600' : 'text-red-600'
                              }`}>
                                {score.overallScore}分
                              </span>
                            </div>
                          )}
                        </div>

                        {/* 基本信息行 - 固定行高 */}
                        <div className="flex flex-wrap gap-4 mt-2 text-sm text-muted-foreground min-h-[24px]">
                          {resume.workExperience[0] && (
                            <span className="flex items-center gap-1">
                              <Briefcase className="h-3.5 w-3.5" />
                              {resume.workExperience[0].company} · {resume.workExperience[0].position}
                            </span>
                          )}
                          {resume.education[0] && (
                            <span className="flex items-center gap-1">
                              <GraduationCap className="h-3.5 w-3.5" />
                              {resume.education[0].school} · {resume.education[0].degree}
                            </span>
                          )}
                          {resume.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {resume.location}
                            </span>
                          )}
                          {resume.age && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {resume.age}岁
                            </span>
                          )}
                        </div>

                        {/* 技能标签 - 固定行高 */}
                        <div className="flex flex-wrap gap-1.5 mt-3 min-h-[24px]">
                          {resume.skills.slice(0, 6).map(skill => (
                            <span
                              key={skill.name}
                              className={`text-xs px-2 py-0.5 rounded-full ${getSkillLevelColor(skill.level)}`}
                            >
                              {skill.name}
                            </span>
                          ))}
                          {resume.skills.length > 6 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                              +{resume.skills.length - 6}
                            </span>
                          )}
                        </div>

                        {/* 薪资期望 - 固定行高占位 */}
                        <div className="min-h-[20px] mt-2">
                          {resume.expectedSalary && (
                            <p className="text-xs text-muted-foreground">
                              期望薪资：¥{resume.expectedSalary.min / 1000}K - ¥{resume.expectedSalary.max / 1000}K
                            </p>
                          )}
                        </div>
                      </div>

                      {/* 操作按钮 */}
                      <div className="flex items-center gap-2 shrink-0">
                        <Button variant="outline" size="sm" onClick={() => handleViewDetail(resume)}>
                          <Eye className="h-4 w-4 mr-1" />
                          详情
                        </Button>
                        {!score && (
                          <Button variant="outline" size="sm" onClick={() => handleQuickScore(resume)}>
                            <Brain className="h-4 w-4 mr-1" />
                            评分
                          </Button>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleStatusChange(resume.libraryId, 'reviewed')}>
                              <CheckCircle2 className="h-4 w-4 mr-2 text-green-500" />
                              标记已审核
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleStatusChange(resume.libraryId, 'archived')}>
                              <Star className="h-4 w-4 mr-2 text-yellow-500" />
                              归档简历
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDelete(resume.libraryId)}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              删除简历
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* 简历详情弹窗 */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary/20 to-primary/40 flex items-center justify-center">
                <span className="font-bold text-primary">
                  {selectedResume?.name.charAt(0)}
                </span>
              </div>
              {selectedResume?.name} 的简历详情
            </DialogTitle>
          </DialogHeader>
          {selectedResume && (
            <ScrollArea className="max-h-[70vh] pr-4">
              <div className="space-y-6">
                {/* 基本信息 */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  {selectedResume.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      <span>{selectedResume.email}</span>
                    </div>
                  )}
                  {selectedResume.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      <span>{selectedResume.phone}</span>
                    </div>
                  )}
                  {selectedResume.location && (
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span>{selectedResume.location}</span>
                    </div>
                  )}
                  {selectedResume.age && (
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      <span>{selectedResume.age}岁 · {selectedResume.gender}</span>
                    </div>
                  )}
                </div>

                <Separator />

                {/* AI评分 */}
                {selectedScore && (
                  <div>
                    <h4 className="font-semibold mb-3 flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" />
                      AI评分
                    </h4>
                    <div className="flex items-center gap-4 mb-3">
                      <div className={`text-4xl font-bold ${
                        selectedScore.overallScore >= 85 ? 'text-green-600' :
                        selectedScore.overallScore >= 70 ? 'text-blue-600' :
                        selectedScore.overallScore >= 60 ? 'text-yellow-600' : 'text-red-600'
                      }`}>
                        {selectedScore.overallScore}
                        <span className="text-lg text-muted-foreground">/100</span>
                      </div>
                      <div className="flex-1 space-y-1.5">
                        {selectedScore.dimensionScores.slice(0, 4).map(dim => (
                          <div key={dim.dimension} className="flex items-center gap-2 text-xs">
                            <span className="w-16 text-muted-foreground shrink-0">
                              {dim.dimension === 'education' ? '教育' :
                               dim.dimension === 'workExperience' ? '经验' :
                               dim.dimension === 'skills' ? '技能' : '项目'}
                            </span>
                            <Progress value={dim.score} className="h-1.5 flex-1" />
                            <span className="w-8 text-right font-medium">{dim.score}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    {selectedScore.aiAnalysis && (
                      <p className="text-sm text-muted-foreground bg-blue-50 p-3 rounded-lg">
                        {selectedScore.aiAnalysis.summary}
                      </p>
                    )}
                    <Separator className="mt-4" />
                  </div>
                )}

                {/* 教育经历 */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <GraduationCap className="h-4 w-4 text-primary" />
                    教育经历
                  </h4>
                  <div className="space-y-3">
                    {selectedResume.education.map(edu => (
                      <div key={edu.id} className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                        <div>
                          <p className="font-medium">{edu.school}</p>
                          <p className="text-sm text-muted-foreground">
                            {edu.degree} · {edu.major} · {edu.startDate} — {edu.endDate}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* 工作经历 */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-primary" />
                    工作经历
                  </h4>
                  <div className="space-y-4">
                    {selectedResume.workExperience.map(exp => (
                      <div key={exp.id} className="flex items-start gap-3">
                        <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <p className="font-medium">{exp.company}</p>
                            <span className="text-xs text-muted-foreground">
                              {exp.startDate} — {exp.isCurrent ? '至今' : exp.endDate}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground">{exp.position}</p>
                          <p className="text-sm mt-1">{exp.description}</p>
                          {exp.achievements && (
                            <ul className="mt-2 space-y-1">
                              {exp.achievements.map((a, i) => (
                                <li key={i} className="text-sm text-muted-foreground flex items-start gap-2">
                                  <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-green-500" />
                                  {a}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <Separator />

                {/* 技能 */}
                <div>
                  <h4 className="font-semibold mb-3 flex items-center gap-2">
                    <Zap className="h-4 w-4 text-primary" />
                    专业技能
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedResume.skills.map(skill => (
                      <div key={skill.name} className="flex items-center gap-1.5 border rounded-full px-3 py-1 text-sm">
                        <span>{skill.name}</span>
                        <Badge variant="secondary" className="text-xs px-1.5 py-0">
                          {getSkillLevelText(skill.level)}
                        </Badge>
                        {skill.years && (
                          <span className="text-xs text-muted-foreground">{skill.years}年</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 项目经验 */}
                {selectedResume.projects && selectedResume.projects.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <FolderGit2 className="h-4 w-4 text-primary" />
                        项目经验
                      </h4>
                      <div className="space-y-4">
                        {selectedResume.projects.map(proj => (
                          <div key={proj.id} className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                            <div className="flex-1">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <p className="font-medium">{proj.name}</p>
                                <span className="text-xs text-muted-foreground">
                                  {proj.startDate} — {proj.endDate}
                                </span>
                              </div>
                              <p className="text-sm text-muted-foreground">{proj.role}</p>
                              <p className="text-sm mt-1">{proj.description}</p>
                              {proj.technologies && proj.technologies.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2">
                                  {proj.technologies.map(tech => (
                                    <Badge key={tech} variant="outline" className="text-xs">
                                      {tech}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                              {proj.url && (
                                <a 
                                  href={proj.url} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="text-xs text-blue-500 hover:underline flex items-center gap-1 mt-2"
                                >
                                  <Link className="h-3 w-3" />
                                  项目链接
                                </a>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* 证书资质 */}
                {selectedResume.certifications && selectedResume.certifications.length > 0 && (
                  <>
                    <Separator />
                    <div>
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <Award className="h-4 w-4 text-primary" />
                        证书资质
                      </h4>
                      <div className="space-y-2">
                        {selectedResume.certifications.map((cert, idx) => (
                          <div key={idx} className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-primary mt-2 shrink-0" />
                            <div className="flex-1">
                              <div className="flex items-center justify-between flex-wrap gap-2">
                                <p className="font-medium">{cert.name}</p>
                                <span className="text-xs text-muted-foreground">{cert.date}</span>
                              </div>
                              <p className="text-sm text-muted-foreground">颁发机构：{cert.issuer}</p>
                              {cert.expiryDate && (
                                <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                                  <Clock className="h-3 w-3" />
                                  有效期至：{cert.expiryDate}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* 期望信息 */}
                {(selectedResume.expectedSalary || selectedResume.expectedLocation) && (
                  <>
                    <Separator />
                    <div>
                      <h4 className="font-semibold mb-3 flex items-center gap-2">
                        <Target className="h-4 w-4 text-primary" />
                        求职意向
                      </h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {selectedResume.expectedSalary && (
                          <div className="flex items-center gap-2">
                            <Wallet className="h-4 w-4 text-muted-foreground" />
                            <span>
                              期望薪资：
                              <span className="font-medium text-green-600">
                                ¥{selectedResume.expectedSalary.min / 1000}K - ¥{selectedResume.expectedSalary.max / 1000}K
                              </span>
                            </span>
                          </div>
                        )}
                        {selectedResume.expectedLocation && (
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-muted-foreground" />
                            <span>期望地点：{selectedResume.expectedLocation}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* 自我评价 */}
                {selectedResume.selfEvaluation && (
                  <>
                    <Separator />
                    <div>
                      <h4 className="font-semibold mb-2 flex items-center gap-2">
                        <User className="h-4 w-4 text-primary" />
                        自我评价
                      </h4>
                      <p className="text-sm text-muted-foreground leading-relaxed">{selectedResume.selfEvaluation}</p>
                    </div>
                  </>
                )}

                {/* 原始内容（可折叠） */}
                {selectedResume.rawContent && (
                  <>
                    <Separator />
                    <details className="group">
                      <summary className="flex items-center gap-2 cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                        <span>查看原始简历内容</span>
                        <span className="text-xs opacity-50">(点击展开)</span>
                      </summary>
                      <RawContentViewer
                        rawContent={selectedResume.rawContent}
                        fileName={selectedResume.name}
                      />
                    </details>
                  </>
                )}
              </div>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>

      {/* 批量删除确认 */}
      <AlertDialog open={isBatchDeleteOpen} onOpenChange={setIsBatchDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认批量删除</AlertDialogTitle>
            <AlertDialogDescription>
              即将删除 {selectedIds.size} 份简历，此操作不可撤销。确定要继续吗？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={handleBatchDelete}
              disabled={isBatchDeleting}
            >
              {isBatchDeleting ? '删除中...' : `确认删除 (${selectedIds.size})`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

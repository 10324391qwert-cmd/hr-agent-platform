// 简历采集模块

import { useState, useEffect, useRef } from 'react';
import {
  Upload, Globe, FileText, RotateCw, Trash2,
  CheckCircle2, Clock, AlertCircle, ChevronDown, ChevronUp,
  Save, Layers, GraduationCap, Briefcase, Wrench, Loader2, FileUp,
  FileSpreadsheet, FileType2, Sparkles, FolderOpen, Search,
  RefreshCw, Download, Database, Users,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import {
  chunkParseFile, chunkParseText, chunkSaveToLibrary, aiParseText, aiParseFile, getAIConfig,
  type ChunkResult, type AIConfig,
  getBossSyncStatus, bossRefreshJobs, bossSyncAll, bossSyncJob, bossImportResumes,
  type BossSyncStatus, type BossJob,
} from '@/services/resumeLibraryDB';

// ═══════ 常量 ═══════

const FILE_TYPE_META: Record<string, { label: string; icon: React.ReactNode; bg: string; fg: string }> = {
  pdf:  { label: 'PDF 文档',   icon: <FileType2 className="h-5 w-5" />,       bg: 'bg-red-100',   fg: 'text-red-600' },
  docx: { label: 'Word 文档',  icon: <FileText className="h-5 w-5" />,        bg: 'bg-blue-100',  fg: 'text-blue-600' },
  doc:  { label: 'Word 文档',  icon: <FileText className="h-5 w-5" />,        bg: 'bg-blue-100',  fg: 'text-blue-600' },
  xls:  { label: 'Excel 表格', icon: <FileSpreadsheet className="h-5 w-5" />, bg: 'bg-green-100', fg: 'text-green-600' },
  xlsx: { label: 'Excel 表格', icon: <FileSpreadsheet className="h-5 w-5" />, bg: 'bg-green-100', fg: 'text-green-600' },
  txt:  { label: '文本文件',   icon: <FileText className="h-5 w-5" />,        bg: 'bg-gray-100',  fg: 'text-gray-600' },
  md:   { label: 'Markdown',   icon: <FileText className="h-5 w-5" />,        bg: 'bg-gray-100',  fg: 'text-gray-600' },
};
const DEFAULT_FILE_META = { label: '未知格式', icon: <FileText className="h-5 w-5" />, bg: 'bg-gray-100', fg: 'text-gray-600' };

const CHUNK_EDIT_FIELDS = [
  { key: 'name', label: '姓名' }, { key: 'phone', label: '电话' },
  { key: 'email', label: '邮箱' }, { key: 'location', label: '所在地' },
  { key: 'gender', label: '性别' }, { key: 'age', label: '年龄' },
] as const;

// ═══════ 工具函数 ═══════

function getExt(filename: string): string { return filename.split('.').pop()?.toLowerCase() || ''; }
function getFileMeta(filename: string) { return FILE_TYPE_META[getExt(filename)] || DEFAULT_FILE_META; }
function formatSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024, units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + units[i];
}

// ═══════ 子组件：分块编辑面板 ═══════

function ChunkEditPanel({ data, onFieldChange }: { data: Record<string, any>; onFieldChange: (field: string, value: string) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {CHUNK_EDIT_FIELDS.map(f => (
          <div key={f.key}>
            <label className="text-xs text-muted-foreground">{f.label}</label>
            <Input className="h-8 text-sm" value={data[f.key] ?? ''} onChange={e => onFieldChange(f.key, e.target.value)} />
          </div>
        ))}
      </div>
      {Array.isArray(data.education) && data.education.length > 0 && (
        <div>
          <label className="text-xs text-muted-foreground flex items-center gap-1"><GraduationCap className="h-3 w-3" /> 教育经历</label>
          <div className="space-y-1.5 mt-1">
            {data.education.map((edu: any, i: number) => (
              <div key={i} className="text-xs bg-blue-50/50 rounded p-2 border border-blue-100/50">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-blue-700">{edu.school || '未知学校'}</span>
                  {edu.degree && <Badge variant="outline" className="text-[10px] h-4 px-1">{edu.degree}</Badge>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-muted-foreground">
                  {edu.major && <span>{edu.major}</span>}
                  {(edu.startDate || edu.endDate) && <span>{edu.startDate}{edu.startDate && edu.endDate ? ' - ' : ''}{edu.endDate}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {Array.isArray(data.workExperience) && data.workExperience.length > 0 && (
        <div>
          <label className="text-xs text-muted-foreground flex items-center gap-1"><Briefcase className="h-3 w-3" /> 工作经历</label>
          <div className="space-y-1.5 mt-1">
            {data.workExperience.map((work: any, i: number) => (
              <div key={i} className="text-xs bg-green-50/50 rounded p-2 border border-green-100/50">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-green-700">{work.company || '未知公司'}</span>
                  {work.position && <Badge variant="outline" className="text-[10px] h-4 px-1">{work.position}</Badge>}
                  {work.isCurrent && <Badge className="text-[10px] h-4 px-1 bg-green-500">在职</Badge>}
                </div>
                <div className="flex items-center gap-2 mt-0.5 text-muted-foreground">
                  {(work.startDate || work.endDate) && <span>{work.startDate}{work.startDate && work.endDate ? ' - ' : ''}{work.endDate}</span>}
                </div>
                {work.description && <p className="mt-1 text-muted-foreground whitespace-pre-wrap">{work.description}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
      {Array.isArray(data.skills) && data.skills.length > 0 && (
        <div>
          <label className="text-xs text-muted-foreground flex items-center gap-1"><Wrench className="h-3 w-3" /> 专业技能</label>
          <div className="flex flex-wrap gap-1 mt-1">
            {data.skills.map((s: any, i: number) => <Badge key={i} variant="secondary" className="text-xs">{s.name || s}</Badge>)}
          </div>
        </div>
      )}
      {data.rawContent && (
        <div>
          <label className="text-xs text-muted-foreground">原始内容</label>
          <pre className="text-xs bg-muted/50 p-2 rounded mt-1 max-h-[100px] overflow-y-auto whitespace-pre-wrap">{data.rawContent}</pre>
        </div>
      )}
    </div>
  );
}

// ═══════ 子组件：分块卡片头部 ═══════

function ChunkCardHeader({ data, isSelected, rowIndex, isExpanded, onToggleSelect, onToggleExpand }: {
  data: Record<string, any>; isSelected: boolean; rowIndex?: number; isExpanded: boolean;
  onToggleSelect: () => void; onToggleExpand: () => void;
}) {
  return (
    <div className="flex items-center gap-2 p-3 cursor-pointer" onClick={onToggleSelect}>
      <input type="checkbox" checked={isSelected} onChange={onToggleSelect} className="h-4 w-4 rounded border-gray-300 shrink-0" />
      <div className="flex-1 min-w-0">
        <span className="font-medium text-sm">{data.name || '未识别姓名'}</span>
        {data.phone && <span className="text-muted-foreground text-xs ml-2">{data.phone}</span>}
        {data.email && <span className="text-muted-foreground text-xs ml-2">{data.email}</span>}
        <div className="flex items-center gap-1.5 mt-0.5">
          {data.education?.length > 0 && <span className="text-[10px] text-muted-foreground"><GraduationCap className="h-2.5 w-2.5 inline" /> {data.education.length}</span>}
          {data.workExperience?.length > 0 && <span className="text-[10px] text-muted-foreground"><Briefcase className="h-2.5 w-2.5 inline" /> {data.workExperience.length}</span>}
          {data.skills?.length > 0 && <span className="text-[10px] text-muted-foreground"><Wrench className="h-2.5 w-2.5 inline" /> {data.skills.length}</span>}
        </div>
      </div>
      {rowIndex != null && <Badge variant="outline" className="text-xs shrink-0">行 {rowIndex}</Badge>}
      <Button variant="ghost" size="sm" className="h-6 w-6 p-0 shrink-0" onClick={e => { e.stopPropagation(); onToggleExpand(); }}>
        {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </Button>
    </div>
  );
}

// ═══════ 子组件：文件/任务状态 Badge ═══════

function FileStatusBadge({ status }: { status: string }) {
  switch (status) {
    case 'success':   return <Badge variant="default" className="bg-green-500"><CheckCircle2 className="h-3 w-3 mr-1" />已入库</Badge>;
    case 'parsing':   return <Badge variant="secondary"><RotateCw className="h-3 w-3 mr-1 animate-spin" />解析中</Badge>;
    case 'chunked':   return <Badge variant="default" className="bg-blue-500"><Layers className="h-3 w-3 mr-1" />已分块</Badge>;
    case 'uploading': return <Badge variant="secondary"><RotateCw className="h-3 w-3 mr-1 animate-spin" />入库中</Badge>;
    case 'pending':   return <Badge variant="outline"><Clock className="h-3 w-3 mr-1" />等待中</Badge>;
    case 'error':     return <Badge variant="destructive"><AlertCircle className="h-3 w-3 mr-1" />失败</Badge>;
    default: return null;
  }
}

// ═══════ 子组件：拖拽上传区 ═══════

function DropZone({ isDragOver, onDragOver, onDragLeave, onDrop, onClick }: {
  isDragOver: boolean; onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void; onDrop: (e: React.DragEvent) => void; onClick: () => void;
}) {
  return (
    <div
      className={`border-2 border-dashed rounded-xl p-12 text-center transition-all duration-200 cursor-pointer ${
        isDragOver ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-muted-foreground/25 hover:bg-accent/50 hover:border-muted-foreground/40'
      }`}
      onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop} onClick={onClick}
    >
      <div className={`w-16 h-16 mx-auto mb-4 rounded-full flex items-center justify-center transition-colors ${isDragOver ? 'bg-primary/10' : 'bg-muted'}`}>
        <FileUp className={`h-8 w-8 transition-colors ${isDragOver ? 'text-primary' : 'text-muted-foreground'}`} />
      </div>
      <h3 className="text-lg font-medium mb-2">{isDragOver ? '松开以上传文件' : '拖拽文件到此处'}</h3>
      <p className="text-sm text-muted-foreground mb-4">或点击选择文件，支持 PDF、DOCX、XLS、XLSX、TXT</p>
      <Button variant="outline" onClick={e => { e.stopPropagation(); onClick(); }}>
        <FolderOpen className="h-4 w-4 mr-2" />选择文件
      </Button>
    </div>
  );
}

// ═══════ 子组件：BOSS 直聘同步面板 ═══════

function BossSyncPanel() {
  const { toast } = useToast();
  const [status, setStatus] = useState<BossSyncStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [importing, setImporting] = useState(false);

  // 加载状态
  const refresh = async () => {
    setLoading(true);
    try {
      const res = await getBossSyncStatus();
      if (res.success) setStatus(res.data);
    } catch { /* ignore */ }
    finally { setLoading(false); }
  };

  useEffect(() => { refresh(); }, []);

  // 刷新岗位
  const handleRefresh = async () => {
    setLoading(true);
    try {
      const res = await bossRefreshJobs();
      if (res.success) {
        toast({ title: '岗位刷新成功', description: `发现 ${res.data?.totals?.candidates_discovered ?? 0} 个候选人` });
      } else {
        toast({ title: '刷新失败', description: res.error, variant: 'destructive' });
      }
    } catch (e: any) {
      toast({ title: '刷新失败', description: e.message, variant: 'destructive' });
    }
    finally { await refresh(); }
  };

  // 全量同步
  const handleSyncAll = async () => {
    setSyncing(true);
    try {
      const res = await bossSyncAll();
      if (res.success) {
        const t = res.data?.totals;
        toast({ title: '同步完成', description: `下载 ${t?.downloaded ?? 0} 份，跳过 ${t?.skipped_existing ?? 0} 份，失败 ${t?.failed ?? 0} 份` });
      } else {
        toast({ title: '同步失败', description: res.error, variant: 'destructive' });
      }
    } catch (e: any) {
      toast({ title: '同步失败', description: e.message, variant: 'destructive' });
    }
    finally { setSyncing(false); await refresh(); }
  };

  // 单岗位同步
  const handleSyncJob = async (jobId: string) => {
    setSyncing(true);
    try {
      const res = await bossSyncJob(jobId);
      if (res.success) {
        toast({ title: '岗位同步完成', description: `下载 ${res.data?.totals?.downloaded ?? 0} 份简历` });
      } else {
        toast({ title: '同步失败', description: res.error, variant: 'destructive' });
      }
    } catch (e: any) {
      toast({ title: '同步失败', description: e.message, variant: 'destructive' });
    }
    finally { setSyncing(false); await refresh(); }
  };

  // 导入已下载简历
  const handleImport = async () => {
    setImporting(true);
    try {
      const res = await bossImportResumes();
      if (res.success && res.data) {
        toast({ title: '导入完成', description: `成功 ${res.data.imported} 份，跳过 ${res.data.skipped} 份，失败 ${res.data.failed} 份` });
      } else {
        toast({ title: '导入失败', description: res.error, variant: 'destructive' });
      }
    } catch (e: any) {
      toast({ title: '导入失败', description: e.message, variant: 'destructive' });
    }
    finally { setImporting(false); await refresh(); }
  };

  const jobs: BossJob[] = status?.jobs?.jobs || [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Database className="h-5 w-5 text-blue-500" />
          BOSS 直聘简历同步
        </CardTitle>
        <CardDescription>从 BOSS 直聘在线岗位同步候选人简历，需要本地已登录 BOSS 直聘（Edge/Chrome CDP 端口 9222）</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 状态概览 */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-blue-50 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-blue-600">{status?.stats?.totalJobs ?? 0}</p>
            <p className="text-xs text-muted-foreground">在线岗位</p>
          </div>
          <div className="bg-green-50 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-green-600">{status?.stats?.totalResumes ?? 0}</p>
            <p className="text-xs text-muted-foreground">已下载简历</p>
          </div>
          <div className="bg-amber-50 rounded-lg p-3 text-center">
            <p className="text-2xl font-bold text-amber-600">{status?.running ? '1' : '0'}</p>
            <p className="text-xs text-muted-foreground">进行中任务</p>
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={loading || syncing}>
            {loading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
            刷新岗位
          </Button>
          <Button size="sm" onClick={handleSyncAll} disabled={loading || syncing || importing}>
            {syncing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Download className="h-4 w-4 mr-1" />}
            {syncing ? '同步中...' : '全量同步'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleImport} disabled={loading || syncing || importing}>
            {importing ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Users className="h-4 w-4 mr-1" />}
            {importing ? '导入中...' : '导入到简历库'}
          </Button>
        </div>

        {/* 同步进度提示 */}
        {status?.running && (
          <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-lg text-sm text-blue-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>正在执行：{status.mode}（开始于 {status.startedAt ? new Date(status.startedAt).toLocaleTimeString('zh-CN') : ''}）</span>
          </div>
        )}

        {/* 最近同步结果 */}
        {status?.lastResult && (
          <div className="p-3 bg-muted/50 rounded-lg text-sm">
            <p className="font-medium mb-1">最近同步结果</p>
            <div className="flex gap-4 text-muted-foreground">
              <span>发现: {status.lastResult.totals?.candidates_discovered ?? 0}</span>
              <span>下载: {status.lastResult.totals?.downloaded ?? 0}</span>
              <span>跳过: {status.lastResult.totals?.skipped_existing ?? 0}</span>
              <span>失败: {status.lastResult.totals?.failed ?? 0}</span>
            </div>
          </div>
        )}

        {/* 岗位列表 */}
        {jobs.length > 0 && (
          <div>
            <h4 className="text-sm font-medium mb-2 flex items-center gap-1">
              <Briefcase className="h-3.5 w-3.5" /> 在线岗位（{jobs.length}）
            </h4>
            <div className="max-h-[300px] overflow-y-auto space-y-2">
              {jobs.map(job => (
                <div key={job.id} className="flex items-center justify-between p-2 border rounded-lg text-sm">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{job.name}</p>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      {job.salary && <span>{job.salary}</span>}
                      {job.location && <span>{job.location}</span>}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="h-7 text-xs shrink-0" disabled={syncing} onClick={() => handleSyncJob(String(job.id))}>
                    <Download className="h-3 w-3 mr-1" />同步
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 错误提示 */}
        {status?.error && (
          <div className="p-3 bg-red-50 rounded-lg text-sm text-red-700">
            <AlertCircle className="h-4 w-4 inline mr-1" />
            {status.error}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ═══════ 类型 ═══════

type FileStatus = 'pending' | 'parsing' | 'chunked' | 'uploading' | 'success' | 'error';
interface UploadedFile { id: string; name: string; size: number; typeLabel: string; status: FileStatus; progress: number; }
interface ChunkState { chunks: ChunkResult[]; selectedChunks: Set<number>; expandedChunk: number | null; editData: Map<number, Record<string, any>>; saving: boolean; }

// ═══════ 主组件 ═══════

export function ResumeCollector() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('crawler');

  // 文件上传
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [chunkResults, setChunkResults] = useState<Map<string, ChunkState>>(new Map());
  const [aiParsingFileId, setAiParsingFileId] = useState<string | null>(null);

  // 文本解析
  const [resumeText, setResumeText] = useState('');
  const [isParsingText, setIsParsingText] = useState(false);
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [textChunks, setTextChunks] = useState<ChunkState | null>(null);
  const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);

  useEffect(() => {
    getAIConfig().then(cfg => setAiConfig(cfg));
  }, []);

  // ──── 文件上传 & 分块 ────

  const processFiles = async (files: FileList) => {
    const valid = Array.from(files).filter(f => Object.keys(FILE_TYPE_META).includes(getExt(f.name)));
    if (valid.length === 0) { toast({ title: '无有效文件', description: '请上传 PDF、DOCX、Excel 或文本文件', variant: 'destructive' }); return; }

    const newFiles: UploadedFile[] = valid.map(f => ({
      id: Math.random().toString(36).substring(2, 9), name: f.name, size: f.size,
      typeLabel: getFileMeta(f.name).label, status: 'pending' as FileStatus, progress: 0,
    }));
    setUploadedFiles(prev => [...newFiles, ...prev]);

    // 保存 File 引用供 AI 解析使用
    for (let i = 0; i < newFiles.length; i++) {
      savedFilesRef.current.set(newFiles[i].id, valid[i]);
    }

    for (let i = 0; i < newFiles.length; i++) {
      const entry = newFiles[i];
      setUploadedFiles(prev => prev.map(f => f.id === entry.id ? { ...f, status: 'parsing' } : f));
      try {
        const result = await chunkParseFile(valid[i]);
        if (result.success && result.totalChunks > 0) {
          const editMap = new Map<number, Record<string, any>>();
          result.chunks.forEach(c => editMap.set(c.chunkIndex, { ...c.data, rawContent: c.rawContent }));
          setChunkResults(prev => new Map(prev).set(entry.id, {
            chunks: result.chunks, selectedChunks: new Set(result.chunks.map(c => c.chunkIndex)),
            expandedChunk: null, editData: editMap, saving: false,
          }));
          setUploadedFiles(prev => prev.map(f => f.id === entry.id ? { ...f, status: 'chunked', progress: 100 } : f));
        } else {
          // 图片型PDF：保留文件引用，允许用户点击AI解析
          const isImagePdf = (result as any).isImagePdf === true;
          setUploadedFiles(prev => prev.map(f => f.id === entry.id ? { ...f, status: isImagePdf ? 'pending' : 'error' } : f));
          toast({
            title: isImagePdf ? '扫描件PDF，请使用AI解析' : '解析失败',
            description: result.error || '未识别到有效数据',
            variant: isImagePdf ? 'default' : 'destructive',
            duration: isImagePdf ? 8000 : 4000,
          });
        }
      } catch (error) {
        setUploadedFiles(prev => prev.map(f => f.id === entry.id ? { ...f, status: 'error' } : f));
        toast({ title: '解析失败', description: `${entry.name}: ${error}`, variant: 'destructive' });
      }
    }
  };

  // 保存 File 引用（供 AI 解析时使用）
  const savedFilesRef = useRef<Map<string, File>>(new Map());

  // AI 解析上传的文件
  const handleAiParseFile = async (fileId: string) => {
    const file = savedFilesRef.current.get(fileId);
    if (!file) {
      toast({ title: '文件引用已丢失', description: '请重新上传文件', variant: 'destructive' });
      return;
    }

    setAiParsingFileId(fileId);
    setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'parsing' } : f));
    setChunkResults(prev => { const m = new Map(prev); m.delete(fileId); return m; });

    try {
      const result = await aiParseFile(file);
      if (result.success && result.data) {
        const p = result.data.parsed;
        const chunk: ChunkResult = {
          chunkIndex: 0, source: 'text', rawContent: result.data.rawContent,
          data: {
            name: p.name || '未识别姓名', email: p.email, phone: p.phone, gender: p.gender, age: p.age,
            location: p.location, expectedSalaryMin: p.expected_salary_min, expectedSalaryMax: p.expected_salary_max,
            education: (p.education || []).map((e: any) => ({ school: e.school || '', major: e.major || '', degree: e.degree || '', startDate: e.startDate || '', endDate: e.endDate || '' })),
            workExperience: (p.workExperience || []).map((w: any) => ({ company: w.company || '', position: w.position || '', department: w.department || '', startDate: w.startDate || '', endDate: w.endDate || '', isCurrent: w.endDate === '至今', description: w.description || '', achievements: w.achievements || [] })),
            skills: (p.skills || []).map((s: any) => ({ name: s.name || '', level: s.level || 'intermediate', years: s.years })),
            certifications: p.certifications || [], selfEvaluation: p.selfEvaluation,
            projects: (p.projects || []).map((pr: any) => ({ name: pr.name || '', role: pr.role || '', startDate: pr.startDate || '', endDate: pr.endDate || '', description: pr.description || '', technologies: pr.technologies || [] })),
          },
        };
        const editMap = new Map<number, Record<string, any>>();
        editMap.set(0, { ...chunk.data, rawContent: chunk.rawContent });
        setChunkResults(prev => new Map(prev).set(fileId, {
          chunks: [chunk], selectedChunks: new Set([0]), expandedChunk: 0, editData: editMap, saving: false,
        }));
        setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'chunked', progress: 100 } : f));
        toast({ title: 'AI 解析完成', description: `引擎：${aiConfig?.engine === 'cloud' ? '云端 API' : 'Ollama 本地'}` });
      } else {
        setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'error' } : f));
        toast({ title: 'AI 解析失败', description: result.error || '未知错误', variant: 'destructive' });
      }
    } catch (error) {
      setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'error' } : f));
      toast({ title: 'AI 解析失败', description: String(error), variant: 'destructive' });
    } finally {
      setAiParsingFileId(null);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) processFiles(files);
    e.target.value = '';
  };
  const handleDragOver  = (e: React.DragEvent) => { e.preventDefault(); setIsDragOver(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDragOver(false); };
  const handleDrop      = (e: React.DragEvent) => { e.preventDefault(); setIsDragOver(false); if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files); };
  const removeFile      = (id: string) => { setUploadedFiles(prev => prev.filter(f => f.id !== id)); setChunkResults(prev => { const m = new Map(prev); m.delete(id); return m; }); };

  const updateChunkState = (fileId: string, updater: (s: ChunkState) => ChunkState) => {
    setChunkResults(prev => { const next = new Map(prev); const s = next.get(fileId); if (!s) return prev; next.set(fileId, updater(s)); return next; });
  };
  const toggleChunkSelection = (fileId: string, ci: number) => updateChunkState(fileId, s => { const ns = new Set(s.selectedChunks); ns.has(ci) ? ns.delete(ci) : ns.add(ci); return { ...s, selectedChunks: ns }; });
  const toggleSelectAll = (fileId: string) => updateChunkState(fileId, s => ({ ...s, selectedChunks: s.selectedChunks.size === s.chunks.length ? new Set<number>() : new Set(s.chunks.map(c => c.chunkIndex)) }));
  const updateChunkEdit = (fileId: string, ci: number, field: string, value: string) => updateChunkState(fileId, s => { const ne = new Map(s.editData); ne.set(ci, { ...(ne.get(ci) || {}), [field]: value }); return { ...s, editData: ne }; });

  const handleSaveChunks = async (fileId: string) => {
    const cs = chunkResults.get(fileId);
    if (!cs) return;
    const selectedData = cs.chunks.filter(c => cs.selectedChunks.has(c.chunkIndex)).map(c => ({ ...c.data, ...(cs.editData.get(c.chunkIndex) || {}) }));
    if (selectedData.length === 0) { toast({ title: '未选择简历', description: '请至少选择一份简历', variant: 'destructive' }); return; }

    updateChunkState(fileId, s => ({ ...s, saving: true }));
    setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'uploading' } : f));
    const result = await chunkSaveToLibrary(selectedData, { source: 'upload' });
    if (result.success) {
      setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'success', progress: 100 } : f));
      toast({ title: '入库成功', description: `成功导入 ${result.successCount}/${result.total} 份简历` });
      setTimeout(() => setChunkResults(prev => { const m = new Map(prev); m.delete(fileId); return m; }), 2000);
    } else {
      setUploadedFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'error' } : f));
      toast({ title: '入库失败', variant: 'destructive' });
    }
    updateChunkState(fileId, s => ({ ...s, saving: false }));
  };

  // ──── 文本解析 ────

  const buildChunkState = (chunks: ChunkResult[], defaultExpanded = false): ChunkState => {
    const editMap = new Map<number, Record<string, any>>();
    chunks.forEach(c => editMap.set(c.chunkIndex, { ...c.data, rawContent: c.rawContent }));
    return { chunks, selectedChunks: new Set(chunks.map(c => c.chunkIndex)), expandedChunk: defaultExpanded ? 0 : null, editData: editMap, saving: false };
  };

  const handleParseText = async () => {
    if (!resumeText.trim()) { toast({ title: '请输入简历文本', variant: 'destructive' }); return; }
    setIsParsingText(true); setTextChunks(null);
    try {
      const result = await chunkParseText(resumeText);
      if (result.success && result.totalChunks > 0) { setTextChunks(buildChunkState(result.chunks)); toast({ title: '分块解析完成', description: `识别到 ${result.totalChunks} 份简历` }); }
      else toast({ title: '解析失败', description: result.error || '未识别到有效数据', variant: 'destructive' });
    } catch (error) { toast({ title: '解析失败', description: String(error), variant: 'destructive' }); }
    finally { setIsParsingText(false); }
  };

  const handleAiParse = async () => {
    if (!resumeText.trim()) { toast({ title: '请输入简历文本', variant: 'destructive' }); return; }
    setIsAiParsing(true); setTextChunks(null);
    try {
      const result = await aiParseText(resumeText);
      if (result.success && result.data) {
        const p = result.data;
        const chunk: ChunkResult = {
          chunkIndex: 0, source: 'text', rawContent: resumeText,
          data: {
            name: p.name || '未识别姓名', email: p.email, phone: p.phone, gender: p.gender, age: p.age,
            location: p.location, expectedSalaryMin: p.expected_salary_min, expectedSalaryMax: p.expected_salary_max,
            education: (p.education || []).map((e: any) => ({ school: e.school || '', major: e.major || '', degree: e.degree || '', startDate: e.startDate || '', endDate: e.endDate || '' })),
            workExperience: (p.workExperience || []).map((w: any) => ({ company: w.company || '', position: w.position || '', department: w.department || '', startDate: w.startDate || '', endDate: w.endDate || '', isCurrent: w.endDate === '至今', description: w.description || '', achievements: w.achievements || [] })),
            skills: (p.skills || []).map((s: any) => ({ name: s.name || '', level: s.level || 'intermediate', years: s.years })),
            certifications: p.certifications || [], selfEvaluation: p.selfEvaluation,
            projects: (p.projects || []).map((pr: any) => ({ name: pr.name || '', role: pr.role || '', startDate: pr.startDate || '', endDate: pr.endDate || '', description: pr.description || '', technologies: pr.technologies || [] })),
          },
        };
        setTextChunks(buildChunkState([chunk], true));
        toast({ title: 'AI 解析完成', description: `引擎：${aiConfig?.engine === 'cloud' ? '云端 API' : 'Ollama 本地'}` });
      } else { toast({ title: 'AI 解析失败', description: result.error || '未知错误', variant: 'destructive' }); }
    } catch (error) { toast({ title: 'AI 解析失败', description: String(error), variant: 'destructive' }); }
    finally { setIsAiParsing(false); }
  };

  const toggleTextChunkSelection = (ci: number) => setTextChunks(prev => { if (!prev) return prev; const ns = new Set(prev.selectedChunks); ns.has(ci) ? ns.delete(ci) : ns.add(ci); return { ...prev, selectedChunks: ns }; });
  const toggleTextSelectAll = () => setTextChunks(prev => { if (!prev) return prev; return { ...prev, selectedChunks: prev.selectedChunks.size === prev.chunks.length ? new Set<number>() : new Set(prev.chunks.map(c => c.chunkIndex)) }; });
  const updateTextEdit = (ci: number, field: string, value: string) => setTextChunks(prev => { if (!prev) return prev; const ne = new Map(prev.editData); ne.set(ci, { ...(ne.get(ci) || {}), [field]: value }); return { ...prev, editData: ne }; });

  const handleTextSave = async () => {
    if (!textChunks) return;
    const selectedData = textChunks.chunks.filter(c => textChunks.selectedChunks.has(c.chunkIndex)).map(c => ({ ...c.data, ...(textChunks.editData.get(c.chunkIndex) || {}) }));
    if (selectedData.length === 0) { toast({ title: '未选择简历', variant: 'destructive' }); return; }
    setTextChunks(prev => prev ? { ...prev, saving: true } : prev);
    const result = await chunkSaveToLibrary(selectedData, { source: 'upload', importMethod: 'manual' });
    if (result.success) { toast({ title: '入库成功', description: `成功导入 ${result.successCount}/${result.total} 份简历` }); setTextChunks(null); setResumeText(''); }
    else { toast({ title: '入库失败', variant: 'destructive' }); setTextChunks(prev => prev ? { ...prev, saving: false } : prev); }
  };

  // ═══════ 渲染 ═══════

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">简历采集</h1>
        <p className="text-muted-foreground mt-1">多渠道简历采集，支持 BOSS 直聘同步、文件上传（自动分块）、文本解析</p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 lg:w-[500px]">
          <TabsTrigger value="crawler"><Database className="h-4 w-4 mr-2" />爬虫采集</TabsTrigger>
          <TabsTrigger value="upload"><Upload className="h-4 w-4 mr-2" />文件上传</TabsTrigger>
          <TabsTrigger value="parse"><FileText className="h-4 w-4 mr-2" />文本解析</TabsTrigger>
        </TabsList>

        {/* ═══════ BOSS 直聘采集 ═══════ */}
        <TabsContent value="crawler" className="space-y-4">
          <BossSyncPanel />
        </TabsContent>

        {/* ═══════ 文件上传 ═══════ */}
        <TabsContent value="upload" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>批量上传简历</CardTitle><CardDescription>上传后自动分块解析，预览确认后入库。支持 PDF、DOCX、XLS/XLSX、TXT</CardDescription></CardHeader>
            <CardContent>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.docx,.doc,.xls,.xlsx,.txt,.md" className="hidden" onChange={handleFileInput} />
              <DropZone isDragOver={isDragOver} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop} onClick={() => fileInputRef.current?.click()} />

              {uploadedFiles.length > 0 && (
                <div className="mt-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-medium">上传列表</h4>
                    <span className="text-sm text-muted-foreground">共 {uploadedFiles.length} 个文件</span>
                  </div>
                  {uploadedFiles.map(file => {
                    const meta = getFileMeta(file.name);
                    const cs = chunkResults.get(file.id);
                    return (
                      <div key={file.id} className="border rounded-lg overflow-hidden">
                        <div className="flex items-center gap-3 p-3 bg-accent/30">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${meta.bg} ${meta.fg}`}>{meta.icon}</div>
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate" title={file.name}>{file.name}</p>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>{file.typeLabel}</span><span>·</span><span>{formatSize(file.size)}</span></div>
                          </div>
                          <div className="flex items-center gap-2">
                            <FileStatusBadge status={file.status} />
                            {(file.status === 'chunked' || file.status === 'error' || file.status === 'pending') && aiConfig?.engine && (
                              <Button variant="outline" size="sm" className="h-8 text-xs" disabled={aiParsingFileId === file.id} onClick={() => handleAiParseFile(file.id)}>
                                {aiParsingFileId === file.id ? <><Loader2 className="h-3 w-3 mr-1 animate-spin" />AI解析中</> : <><Sparkles className="h-3 w-3 mr-1" />AI智能解析</>}
                              </Button>
                            )}
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => removeFile(file.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </div>
                        </div>
                        {cs && file.status === 'chunked' && (
                          <div className="border-t">
                            <div className="flex items-center justify-between p-3 bg-muted/30">
                              <div className="flex items-center gap-3"><Layers className="h-4 w-4 text-blue-500" /><span className="text-sm font-medium">识别到 {cs.chunks.length} 份简历，已选 {cs.selectedChunks.size} 份</span></div>
                              <div className="flex items-center gap-2">
                                <Button variant="outline" size="sm" onClick={() => toggleSelectAll(file.id)}>{cs.selectedChunks.size === cs.chunks.length ? '取消全选' : '全选'}</Button>
                                <Button size="sm" disabled={cs.selectedChunks.size === 0 || cs.saving} onClick={() => handleSaveChunks(file.id)}><Save className="h-4 w-4 mr-1" />{cs.saving ? '入库中...' : `确认入库 (${cs.selectedChunks.size})`}</Button>
                              </div>
                            </div>
                            <div className="max-h-[400px] overflow-y-auto p-3 space-y-2">
                              {cs.chunks.map(chunk => {
                                const data = cs.editData.get(chunk.chunkIndex) || chunk.data;
                                const isSelected = cs.selectedChunks.has(chunk.chunkIndex);
                                const isExpanded = cs.expandedChunk === chunk.chunkIndex;
                                return (
                                  <div key={chunk.chunkIndex} className={`border rounded-lg transition-colors ${isSelected ? 'border-blue-300 bg-blue-50/30' : 'border-muted bg-muted/10'}`}>
                                    <ChunkCardHeader data={data} isSelected={isSelected} rowIndex={chunk.source === 'excel' ? chunk.rowIndex : undefined} isExpanded={isExpanded}
                                      onToggleSelect={() => toggleChunkSelection(file.id, chunk.chunkIndex)}
                                      onToggleExpand={() => updateChunkState(file.id, s => ({ ...s, expandedChunk: isExpanded ? null : chunk.chunkIndex }))}
                                    />
                                    {isExpanded && (
                                      <div className="border-t p-3 bg-white">
                                        <ChunkEditPanel data={data} onFieldChange={(field, value) => updateChunkEdit(file.id, chunk.chunkIndex, field, value)} />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* 格式提示 */}
          <div className="grid gap-4 md:grid-cols-4">
            {[
              { ext: 'PDF', bg: 'bg-red-100', fg: 'text-red-600', desc: '推荐格式', icon: <FileType2 className="h-6 w-6" /> },
              { ext: 'DOCX', bg: 'bg-blue-100', fg: 'text-blue-600', desc: 'Word 文档', icon: <FileText className="h-6 w-6" /> },
              { ext: 'Excel', bg: 'bg-green-100', fg: 'text-green-600', desc: 'XLS/XLSX 按行分块', icon: <FileSpreadsheet className="h-6 w-6" /> },
              { ext: 'TXT', bg: 'bg-gray-100', fg: 'text-gray-600', desc: '纯文本', icon: <FileText className="h-6 w-6" /> },
            ].map(fmt => (
              <Card key={fmt.ext}>
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-full ${fmt.bg} flex items-center justify-center ${fmt.fg}`}>{fmt.icon}</div>
                    <div><p className="text-2xl font-bold">{fmt.ext}</p><p className="text-sm text-muted-foreground">{fmt.desc}</p></div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* ═══════ 文本解析 ═══════ */}
        <TabsContent value="parse" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>简历文本</CardTitle><CardDescription>粘贴简历文本，系统自动分块解析。支持多份简历，用空行或分隔线隔开</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  placeholder={"在此粘贴简历文本...\n\n多份简历可用以下方式分隔：\n- 连续空行\n- 分隔线（--- 或 ===）\n- 数字编号"}
                  value={resumeText}
                  onChange={e => { setResumeText(e.target.value); setTextChunks(null); }}
                  rows={20}
                  className="font-mono text-sm"
                />
                <div className="flex gap-3">
                  <Button className="flex-1" variant="outline" onClick={handleParseText} disabled={!resumeText.trim() || isParsingText || isAiParsing}>
                    {isParsingText ? <><RotateCw className="h-4 w-4 mr-2 animate-spin" />解析中...</> : <><Search className="h-4 w-4 mr-2" />规则解析</>}
                  </Button>
                  <Button className="flex-1" onClick={handleAiParse} disabled={!resumeText.trim() || isParsingText || isAiParsing}>
                    {isAiParsing ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />AI 解析中...</> : <><Sparkles className="h-4 w-4 mr-2" />AI 智能解析</>}
                  </Button>
                </div>
                {aiConfig?.engine && (
                  <p className="text-xs text-muted-foreground text-center">当前引擎：{aiConfig.engine === 'cloud' ? '云端 API' : 'Ollama 本地'} · 可在系统设置中切换</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>分块预览</CardTitle>
                <CardDescription>{textChunks ? `识别到 ${textChunks.chunks.length} 份简历` : '解析结果将在此展示'}</CardDescription>
              </CardHeader>
              <CardContent>
                {textChunks ? (
                  <div className="space-y-3 max-h-[600px] overflow-y-auto pr-2">
                    <div className="flex items-center justify-between p-2 bg-muted/30 rounded-lg">
                      <span className="text-sm">已选 <span className="font-medium text-blue-600">{textChunks.selectedChunks.size}</span> / {textChunks.chunks.length} 份</span>
                      <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={toggleTextSelectAll}>{textChunks.selectedChunks.size === textChunks.chunks.length ? '取消全选' : '全选'}</Button>
                        <Button size="sm" disabled={textChunks.selectedChunks.size === 0 || textChunks.saving} onClick={handleTextSave}>
                          <Save className="h-4 w-4 mr-1" />{textChunks.saving ? '入库中...' : `确认入库 (${textChunks.selectedChunks.size})`}
                        </Button>
                      </div>
                    </div>
                    {textChunks.chunks.map(chunk => {
                      const data = textChunks.editData.get(chunk.chunkIndex) || chunk.data;
                      const isSelected = textChunks.selectedChunks.has(chunk.chunkIndex);
                      const isExpanded = textChunks.expandedChunk === chunk.chunkIndex;
                      return (
                        <div key={chunk.chunkIndex} className={`border rounded-lg transition-colors ${isSelected ? 'border-blue-300 bg-blue-50/30' : 'border-muted bg-muted/10'}`}>
                          <ChunkCardHeader data={data} isSelected={isSelected} isExpanded={isExpanded}
                            onToggleSelect={() => toggleTextChunkSelection(chunk.chunkIndex)}
                            onToggleExpand={() => setTextChunks(prev => prev ? { ...prev, expandedChunk: isExpanded ? null : chunk.chunkIndex } : prev)}
                          />
                          {isExpanded && (
                            <div className="border-t p-3 bg-white">
                              <ChunkEditPanel data={data} onFieldChange={(field, value) => updateTextEdit(chunk.chunkIndex, field, value)} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="h-[400px] flex items-center justify-center text-muted-foreground">
                    <div className="text-center">
                      <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>在左侧粘贴简历文本</p>
                      <p className="text-sm">点击"规则解析"或"AI 智能解析"后在此查看结果</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
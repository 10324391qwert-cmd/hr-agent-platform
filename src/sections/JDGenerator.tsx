// JD生成模块

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  Sparkles, 
  Copy, 
  Check, 
  Briefcase, 
  Building2, 
  MapPin, 
  GraduationCap,
  DollarSign,
  Plus,
  Trash2,
  Save,
  FileText,
  Search,
  X,
  Loader2,
  Brain,
  ListChecks,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
  Pencil,
  Eye
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { Checkbox } from '@/components/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { generateJD, getAllJDs, saveJD, deleteJD, updateJD, getSupportedJobTypes } from '@/services/jdService';
import { aiGenerateJD, aiBatchGenerateJD, getAIConfig, type AIConfig } from '@/services/resumeLibraryDB';
import type { JobDescription, JDGenerateRequest } from '@/types';

// 批量生成的单条结果状态
interface BatchResultItem {
  jobTitle: string;
  status: 'pending' | 'generating' | 'success' | 'failed';
  jd?: JobDescription;
  error?: string;
}

export function JDGenerator() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('generate');
  
  // 生成表单状态
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('技术部');
  const [level, setLevel] = useState('中级');
  const [location, setLocation] = useState('北京');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  
  // 生成的JD
  const [generatedJD, setGeneratedJD] = useState<JobDescription | null>(null);
  const [savedJDs, setSavedJDs] = useState<JobDescription[]>([]);
  const [copied, setCopied] = useState<string | null>(null); // null 或 jd.id / 'generated'
  
  // 搜索
  const [searchQuery, setSearchQuery] = useState('');

  // AI 生成状态
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiConfig, setAiConfig] = useState<AIConfig | null>(null);

  // 批量生成状态
  const [batchJobTitles, setBatchJobTitles] = useState('');
  const [batchDepartment, setBatchDepartment] = useState('技术部');
  const [batchLevel, setBatchLevel] = useState('中级');
  const [batchLocation, setBatchLocation] = useState('北京');
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchPreviewIndex, setBatchPreviewIndex] = useState(-1);

  // 编辑状态
  const [editingJD, setEditingJD] = useState<JobDescription | null>(null);
  // 查看详情
  const [viewingJD, setViewingJD] = useState<JobDescription | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editSalaryMin, setEditSalaryMin] = useState('');
  const [editSalaryMax, setEditSalaryMax] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editResponsibilities, setEditResponsibilities] = useState('');
  const [editRequirements, setEditRequirements] = useState('');
  const [editSkills, setEditSkills] = useState('');
  const [editBenefits, setEditBenefits] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  // 批量删除
  const [selectedJdIds, setSelectedJdIds] = useState<string[]>([]);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingJdId, setDeletingJdId] = useState<string | null>(null);
  const [showBatchDeleteConfirm, setShowBatchDeleteConfirm] = useState(false);

  // 岗位名称联想
  const [showTitleDropdown, setShowTitleDropdown] = useState(false);
  const titleDropdownRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  // 支持的岗位类型（必须在 useMemo 之前声明，避免 TDZ）
  const supportedJobTypes = getSupportedJobTypes();

  // 岗位名称联想列表
  const titleSuggestions = useMemo(() => {
    const savedTitles = [...new Set(savedJDs.map(j => j.title))];
    const allTitles = [...new Set([...savedTitles, ...supportedJobTypes])];
    if (!jobTitle.trim()) return allTitles.slice(0, 10);
    return allTitles
      .filter(t => t.toLowerCase().includes(jobTitle.toLowerCase()))
      .slice(0, 10);
  }, [jobTitle, savedJDs, supportedJobTypes]);

  // 点击外部关闭下拉
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (titleDropdownRef.current && !titleDropdownRef.current.contains(e.target as Node)) {
        setShowTitleDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // 异步加载 JD 列表
  const refreshJDs = useCallback(async () => {
    const jds = await getAllJDs();
    setSavedJDs(jds);
  }, []);

  useEffect(() => {
    refreshJDs();
    getAIConfig().then(c => setAiConfig(c));
  }, [refreshJDs]);

  const filteredJDs = searchQuery.trim()
    ? savedJDs.filter(jd => {
        const q = searchQuery.toLowerCase();
        return (
          jd.title.toLowerCase().includes(q) ||
          jd.department.toLowerCase().includes(q) ||
          jd.location.toLowerCase().includes(q) ||
          jd.level.toLowerCase().includes(q) ||
          jd.skills.some(s => s.toLowerCase().includes(q)) ||
          jd.description.toLowerCase().includes(q)
        );
      })
    : savedJDs;
  
  const levels = ['初级', '中级', '高级', '资深', '专家'];
  const departments = ['技术部', '产品部', '设计部', '运营部', '市场部', '销售部', '人事部', '财务部'];
  const locations = ['北京', '上海', '深圳', '杭州', '广州', '成都', '武汉', '西安', '东莞','惠州'];

  const handleGenerate = () => {
    if (!jobTitle.trim()) {
      toast({
        title: '请输入岗位名称',
        variant: 'destructive'
      });
      return;
    }
    
    const request: JDGenerateRequest = {
      jobTitle: jobTitle.trim(),
      department,
      level,
      location,
      salaryRange: salaryMin && salaryMax ? {
        min: parseInt(salaryMin),
        max: parseInt(salaryMax)
      } : undefined,
      additionalRequirements: additionalRequirements.trim() || undefined
    };
    
    const jd = generateJD(request);
    setGeneratedJD(jd);
    
    toast({
      title: 'JD生成成功',
      description: `已生成"${jd.title}"的职位描述`
    });
  };

  const handleAiGenerate = async () => {
    if (!jobTitle.trim()) {
      toast({ title: '请输入岗位名称', variant: 'destructive' });
      return;
    }

    setAiGenerating(true);
    toast({ title: 'AI 生成中', description: '正在使用 AI 生成 JD，可能需要数分钟...', variant: 'default' });

    try {
      const result = await aiGenerateJD({
        jobTitle: jobTitle.trim(),
        department,
        level,
        location,
        salaryRange: salaryMin && salaryMax ? { min: parseInt(salaryMin), max: parseInt(salaryMax) } : undefined,
        additionalRequirements: additionalRequirements.trim() || undefined,
      });

      if (result.success && result.data) {
        const d = result.data;
        const aiJD: JobDescription = {
          id: crypto.randomUUID(),
          title: d.title || jobTitle.trim(),
          department: d.department || department,
          level: d.level || level,
          location: d.location || location,
          salaryMin: d.salaryMin,
          salaryMax: d.salaryMax,
          description: d.description || '',
          responsibilities: d.responsibilities || [],
          requirements: d.requirements || [],
          skills: d.skills || [],
          benefits: d.benefits || [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        setGeneratedJD(aiJD);
        toast({ title: 'AI 生成成功', description: `已用 AI 生成"${aiJD.title}"的职位描述` });
      } else {
        toast({ title: 'AI 生成失败', description: result.error || '未知错误', variant: 'destructive' });
      }
    } catch (error) {
      toast({ title: 'AI 生成失败', description: String(error), variant: 'destructive' });
    } finally {
      setAiGenerating(false);
    }
  };

  // 批量 AI 生成
  const handleBatchGenerate = async () => {
    const titles = batchJobTitles
      .split('\n')
      .map(t => t.trim())
      .filter(t => t.length > 0);

    if (titles.length === 0) {
      toast({ title: '请输入至少一个岗位名称', variant: 'destructive' });
      return;
    }

    setBatchGenerating(true);
    setBatchPreviewIndex(-1);

    // 初始化结果列表
    const initialResults: BatchResultItem[] = titles.map(t => ({
      jobTitle: t,
      status: 'pending',
    }));
    setBatchResults(initialResults);

    toast({ 
      title: '批量 AI 生成已启动', 
      description: `共 ${titles.length} 个岗位，正在逐一生成...`, 
    });

    try {
      const result = await aiBatchGenerateJD(
        titles.map(jobTitle => ({
          jobTitle,
          department: batchDepartment,
          level: batchLevel,
          location: batchLocation,
        }))
      );

      if (result.success && result.data) {
        const { results, errors } = result.data;

        const newResults: BatchResultItem[] = titles.map((title, i) => {
          const successItem = results.find(r => r.index === i);
          const errorItem = errors.find(e => e.index === i);

          if (successItem) {
            const d = successItem;
            return {
              jobTitle: title,
              status: 'success' as const,
              jd: {
                id: crypto.randomUUID(),
                title: d.title || title,
                department: d.department || batchDepartment,
                level: d.level || batchLevel,
                location: d.location || batchLocation,
                salaryMin: d.salaryMin,
                salaryMax: d.salaryMax,
                description: d.description || '',
                responsibilities: d.responsibilities || [],
                requirements: d.requirements || [],
                skills: d.skills || [],
                benefits: d.benefits || [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            };
          } else if (errorItem) {
            return {
              jobTitle: title,
              status: 'failed' as const,
              error: errorItem.error,
            };
          }
          return { jobTitle: title, status: 'failed' as const, error: '未知错误' };
        });

        setBatchResults(newResults);

        const successCount = newResults.filter(r => r.status === 'success').length;
        const failCount = newResults.filter(r => r.status === 'failed').length;
        toast({ 
          title: '批量生成完成', 
          description: `成功 ${successCount} 个${failCount > 0 ? `，失败 ${failCount} 个` : ''}`,
          variant: failCount > 0 ? 'destructive' : 'default',
        });

        // 自动预览第一个成功的
        const firstSuccess = newResults.findIndex(r => r.status === 'success');
        if (firstSuccess >= 0) setBatchPreviewIndex(firstSuccess);
      } else {
        // 整体失败
        setBatchResults(titles.map(t => ({ jobTitle: t, status: 'failed', error: result.error || '未知错误' })));
        toast({ title: '批量生成失败', description: result.error || '未知错误', variant: 'destructive' });
      }
    } catch (error) {
      setBatchResults(titles.map(t => ({ jobTitle: t, status: 'failed', error: String(error) })));
      toast({ title: '批量生成失败', description: String(error), variant: 'destructive' });
    } finally {
      setBatchGenerating(false);
    }
  };

  // 批量保存所有成功结果
  const handleBatchSaveAll = async () => {
    let count = 0;
    for (const r of batchResults) {
      if (r.status === 'success' && r.jd) {
        const result = await saveJD(r.jd);
        if (result.success) count++;
      }
    }
    await refreshJDs();
    toast({ title: '批量保存成功', description: `已保存 ${count} 个 JD 到数据库` });
  };

  // 批量保存单个
  const handleBatchSaveOne = async (index: number) => {
    const item = batchResults[index];
    if (item.jd) {
      const result = await saveJD(item.jd);
      if (result.success) {
        await refreshJDs();
        toast({ title: '保存成功', description: `"${item.jd.title}" 已保存到数据库` });
      } else {
        toast({ title: '保存失败', description: result.error || '未知错误', variant: 'destructive' });
      }
    }
  };

  const handleSave = async () => {
    if (!generatedJD) return;
    
    const result = await saveJD(generatedJD);
    if (result.success) {
      await refreshJDs();
      toast({ title: '保存成功', description: 'JD已保存到数据库' });
    } else {
      toast({ title: '保存失败', description: result.error || '未知错误', variant: 'destructive' });
    }
  };

  const handleCopy = (jd: JobDescription, key: string = 'generated') => {
    const jdText = formatJDForCopy(jd);
    navigator.clipboard.writeText(jdText);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
    toast({ title: '已复制到剪贴板' });
  };

  const handleDeleteClick = (id: string) => {
    setDeletingJdId(id);
    setShowDeleteConfirm(true);
  };

  const confirmSingleDelete = async () => {
    if (!deletingJdId) return;
    const ok = await deleteJD(deletingJdId);
    if (ok) {
      setSelectedJdIds(prev => prev.filter(x => x !== deletingJdId));
      await refreshJDs();
      toast({ title: '删除成功' });
    } else {
      toast({ title: '删除失败', variant: 'destructive' });
    }
    setShowDeleteConfirm(false);
    setDeletingJdId(null);
  };

  const toggleSelect = (id: string) => {
    setSelectedJdIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectAll = () => {
    if (selectedJdIds.length === filteredJDs.length) {
      setSelectedJdIds([]);
    } else {
      setSelectedJdIds(filteredJDs.map(j => j.id));
    }
  };

  const handleBatchDelete = async () => {
    let successCount = 0;
    let failCount = 0;
    for (const id of selectedJdIds) {
      const ok = await deleteJD(id);
      if (ok) {
        successCount++;
      } else {
        failCount++;
      }
    }
    setSelectedJdIds([]);
    await refreshJDs();
    setShowBatchDeleteConfirm(false);
    if (failCount === 0) {
      toast({ title: `成功删除 ${successCount} 条JD` });
    } else {
      toast({ title: `删除完成：成功 ${successCount}，失败 ${failCount}`, variant: 'destructive' });
    }
  };

  const formatJDForCopy = (jd: JobDescription): string => {
    return `
${jd.title}

【公司简介】
${jd.description}

【岗位职责】
${jd.responsibilities.map((r, i) => `${i + 1}. ${r}`).join('\n')}

【任职要求】
${jd.requirements.map((r, i) => `${i + 1}. ${r}`).join('\n')}

【技能要求】
${jd.skills.join('、')}

【薪资范围】
${jd.salaryMin && jd.salaryMax ? `¥${jd.salaryMin / 1000}K-${jd.salaryMax / 1000}K` : '面议'}

【工作地点】
${jd.location}

【福利待遇】
${jd.benefits?.join('、') || '五险一金、带薪年假'}
    `.trim();
  };

  const loadJD = (jd: JobDescription) => {
    setJobTitle(jd.title);
    setDepartment(jd.department);
    setLevel(jd.level);
    setLocation(jd.location);
    if (jd.salaryMin) setSalaryMin(jd.salaryMin.toString());
    if (jd.salaryMax) setSalaryMax(jd.salaryMax.toString());
    setGeneratedJD(jd);
    setActiveTab('generate');
  };

  // 进入编辑模式
  const startEdit = (jd: JobDescription) => {
    setEditingJD(jd);
    setEditTitle(jd.title);
    setEditDepartment(jd.department);
    setEditLevel(jd.level);
    setEditLocation(jd.location);
    setEditSalaryMin(jd.salaryMin?.toString() || '');
    setEditSalaryMax(jd.salaryMax?.toString() || '');
    setEditDescription(jd.description);
    setEditResponsibilities(jd.responsibilities.join('\n'));
    setEditRequirements(jd.requirements.join('\n'));
    setEditSkills(jd.skills.join('、'));
    setEditBenefits(jd.benefits?.join('、') || '');
  };

  // 取消编辑
  const cancelEdit = () => {
    setEditingJD(null);
  };

  // 保存编辑
  const handleEditSave = async () => {
    if (!editingJD) return;
    setEditSaving(true);
    try {
      const updated: Partial<JobDescription> = {
        title: editTitle.trim() || editingJD.title,
        department: editDepartment,
        level: editLevel,
        location: editLocation,
        salaryMin: editSalaryMin ? parseInt(editSalaryMin) : undefined,
        salaryMax: editSalaryMax ? parseInt(editSalaryMax) : undefined,
        description: editDescription,
        responsibilities: editResponsibilities.split('\n').map(s => s.trim()).filter(Boolean),
        requirements: editRequirements.split('\n').map(s => s.trim()).filter(Boolean),
        skills: editSkills.split(/[、,，]/).map(s => s.trim()).filter(Boolean),
        benefits: editBenefits.split(/[、,，]/).map(s => s.trim()).filter(Boolean),
      };
      const result = await updateJD(editingJD.id, updated);
      if (result.success) {
        await refreshJDs();
        setEditingJD(null);
        toast({ title: '修改已保存' });
      } else {
        toast({ title: '保存失败', description: result.error || '未知错误', variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: '保存失败', description: String(e), variant: 'destructive' });
    } finally {
      setEditSaving(false);
    }
  };

  // 高亮匹配文本
  const highlightMatch = (text: string, query: string) => {
    if (!query.trim()) return <span>{text}</span>;
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return (
      <span>
        {parts.map((part, i) =>
          regex.test(part) ? (
            <mark key={i} className="bg-yellow-200 text-yellow-900 rounded px-0.5">{part}</mark>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  // 渲染 JD 预览卡片
  const renderJDPreview = (jd: JobDescription, editable: boolean = false) => (
    <div className="space-y-6">
      {/* 标题 */}
      <div>
        {editable ? (
          <Input
            className="text-2xl font-bold h-auto border-0 border-b-2 rounded-none px-0 focus-visible:ring-0 border-transparent focus:border-primary"
            value={editTitle}
            onChange={e => setEditTitle(e.target.value)}
            placeholder="岗位名称"
          />
        ) : (
          <h2 className="text-2xl font-bold">{jd.title}</h2>
        )}
        <div className="flex flex-wrap gap-2 mt-2 items-center">
          {editable ? (
            <>
              <Select value={editDepartment} onValueChange={setEditDepartment}>
                <SelectTrigger className="w-auto h-6 text-xs border-0 p-0 gap-1 focus:ring-0">
                  <Building2 className="h-3 w-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {departments.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={editLevel} onValueChange={setEditLevel}>
                <SelectTrigger className="w-auto h-6 text-xs border-0 p-0 gap-1 focus:ring-0">
                  <GraduationCap className="h-3 w-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {levels.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={editLocation} onValueChange={setEditLocation}>
                <SelectTrigger className="w-auto h-6 text-xs border-0 p-0 gap-1 focus:ring-0">
                  <MapPin className="h-3 w-3" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {locations.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1 text-xs">
                <DollarSign className="h-3 w-3" />
                <Input type="number" placeholder="最低" value={editSalaryMin} onChange={e => setEditSalaryMin(e.target.value)} className="w-16 h-6 text-xs px-1" />
                <span>-</span>
                <Input type="number" placeholder="最高" value={editSalaryMax} onChange={e => setEditSalaryMax(e.target.value)} className="w-16 h-6 text-xs px-1" />
                <span>K</span>
              </div>
            </>
          ) : (
            <>
              <Badge variant="secondary">
                <Building2 className="h-3 w-3 mr-1" />
                {jd.department}
              </Badge>
              <Badge variant="secondary">
                <GraduationCap className="h-3 w-3 mr-1" />
                {jd.level}
              </Badge>
              <Badge variant="secondary">
                <MapPin className="h-3 w-3 mr-1" />
                {jd.location}
              </Badge>
              {jd.salaryMin && jd.salaryMax && (
                <Badge variant="secondary">
                  <DollarSign className="h-3 w-3 mr-1" />
                  ¥{jd.salaryMin / 1000}K-{jd.salaryMax / 1000}K
                </Badge>
              )}
            </>
          )}
        </div>
      </div>

      <Separator />

      {/* 职位描述 */}
      <div>
        <h3 className="font-semibold mb-2">职位描述</h3>
        {editable ? (
          <Textarea value={editDescription} onChange={e => setEditDescription(e.target.value)} rows={3} className="resize-y" />
        ) : (
          <p className="text-muted-foreground">{jd.description}</p>
        )}
      </div>

      {/* 岗位职责 */}
      <div>
        <h3 className="font-semibold mb-2">岗位职责</h3>
        {editable ? (
          <Textarea value={editResponsibilities} onChange={e => setEditResponsibilities(e.target.value)} rows={5} placeholder="每行一条职责" className="resize-y" />
        ) : (
          <ul className="space-y-2">
            {jd.responsibilities.map((item, index) => (
              <li key={index} className="flex gap-2 text-muted-foreground">
                <span className="text-primary font-medium">{index + 1}.</span>
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 任职要求 */}
      <div>
        <h3 className="font-semibold mb-2">任职要求</h3>
        {editable ? (
          <Textarea value={editRequirements} onChange={e => setEditRequirements(e.target.value)} rows={5} placeholder="每行一条要求" className="resize-y" />
        ) : (
          <ul className="space-y-2">
            {jd.requirements.map((item, index) => (
              <li key={index} className="flex gap-2 text-muted-foreground">
                <span className="text-primary font-medium">{index + 1}.</span>
                {item}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 技能要求 */}
      <div>
        <h3 className="font-semibold mb-2">技能要求</h3>
        {editable ? (
          <Input value={editSkills} onChange={e => setEditSkills(e.target.value)} placeholder="用顿号或逗号分隔，如：React、TypeScript、Node.js" />
        ) : (
          <div className="flex flex-wrap gap-2">
            {jd.skills.map((skill) => (
              <Badge key={skill} variant="outline">{skill}</Badge>
            ))}
          </div>
        )}
      </div>

      {/* 福利待遇 */}
      <div>
        <h3 className="font-semibold mb-2">福利待遇</h3>
        {editable ? (
          <Input value={editBenefits} onChange={e => setEditBenefits(e.target.value)} placeholder="用顿号或逗号分隔，如：五险一金、带薪年假" />
        ) : jd.benefits && jd.benefits.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {jd.benefits.map((benefit) => (
              <Badge key={benefit} variant="secondary">{benefit}</Badge>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* 页面标题 */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight">JD生成器</h1>
        <p className="text-muted-foreground mt-1">
          智能生成标准化的职位描述，支持多种岗位模板与批量生成
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 lg:w-[500px]">
          <TabsTrigger value="generate">
            <Sparkles className="h-4 w-4 mr-2" />
            生成JD
          </TabsTrigger>
          <TabsTrigger value="batch">
            <ListChecks className="h-4 w-4 mr-2" />
            批量生成
          </TabsTrigger>
          <TabsTrigger value="list">
            <FileText className="h-4 w-4 mr-2" />
            已保存 ({savedJDs.length})
          </TabsTrigger>
        </TabsList>

        {/* 单个生成 */}
        <TabsContent value="generate" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* 生成表单 */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-primary" />
                  职位信息
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 岗位名称 */}
                <div className="space-y-2" ref={titleDropdownRef}>
                  <Label htmlFor="jobTitle">岗位名称 *</Label>
                  <div className="relative">
                    <Input
                      ref={titleInputRef}
                      id="jobTitle"
                      placeholder="例如：高级前端工程师"
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                      onFocus={() => setShowTitleDropdown(true)}
                    />
                    {showTitleDropdown && titleSuggestions.length > 0 && (
                      <div className="absolute z-50 w-full mt-1 bg-popover border rounded-md shadow-lg max-h-48 overflow-auto">
                        {titleSuggestions.map((title) => (
                          <div
                            key={title}
                            className="px-3 py-2 cursor-pointer hover:bg-accent text-sm"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              setJobTitle(title);
                              setShowTitleDropdown(false);
                              titleInputRef.current?.focus();
                            }}
                          >
                            {title}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {supportedJobTypes.slice(0, 6).map((type) => (
                      <Badge
                        key={type}
                        variant="secondary"
                        className="cursor-pointer hover:bg-primary/20"
                        onClick={() => setJobTitle(type)}
                      >
                        {type}
                      </Badge>
                    ))}
                  </div>
                </div>

                {/* 部门和职级 */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>所属部门</Label>
                    <Select value={department} onValueChange={setDepartment}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {departments.map((dept) => (
                          <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>职级</Label>
                    <Select value={level} onValueChange={setLevel}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {levels.map((l) => (
                          <SelectItem key={l} value={l}>{l}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* 工作地点 */}
                <div className="space-y-2">
                  <Label>工作地点</Label>
                  <Select value={location} onValueChange={setLocation}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map((loc) => (
                        <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 薪资范围 */}
                <div className="space-y-2">
                  <Label>薪资范围（月薪，可选）</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      placeholder="最低"
                      value={salaryMin}
                      onChange={(e) => setSalaryMin(e.target.value)}
                      className="flex-1"
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      placeholder="最高"
                      value={salaryMax}
                      onChange={(e) => setSalaryMax(e.target.value)}
                      className="flex-1"
                    />
                    <span className="text-muted-foreground whitespace-nowrap">元</span>
                  </div>
                </div>

                {/* 额外要求 */}
                <div className="space-y-2">
                  <Label htmlFor="additional">额外要求（可选）</Label>
                  <Textarea
                    id="additional"
                    placeholder="输入其他特殊要求，如：必须有电商行业经验、英语流利等"
                    value={additionalRequirements}
                    onChange={(e) => setAdditionalRequirements(e.target.value)}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Button 
                    className="w-full" 
                    onClick={handleGenerate}
                    disabled={!jobTitle.trim() || aiGenerating}
                  >
                    <Sparkles className="h-4 w-4 mr-2" />
                    规则生成
                  </Button>
                  {aiConfig?.engine && (
                    <Button 
                      variant="outline"
                      className="w-full" 
                      onClick={handleAiGenerate}
                      disabled={!jobTitle.trim() || aiGenerating}
                    >
                      {aiGenerating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Brain className="h-4 w-4 mr-2" />}
                      {aiGenerating ? 'AI 生成中...' : `AI 生成（${aiConfig.engine === 'cloud' ? '云端' : 'Ollama'}）`}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 预览区域 */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  预览
                </CardTitle>
                {generatedJD && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleCopy(generatedJD)}>
                      {copied === 'generated' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                      <span className="ml-1">{copied === 'generated' ? '已复制' : '复制'}</span>
                    </Button>
                    <Button variant="outline" size="sm" onClick={handleSave}>
                      <Save className="h-4 w-4 mr-1" />
                      保存
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {generatedJD ? (
                  <ScrollArea className="h-[500px] pr-4">
                    {renderJDPreview(generatedJD)}
                  </ScrollArea>
                ) : (
                  <div className="h-[500px] flex items-center justify-center text-muted-foreground">
                    <div className="text-center">
                      <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>填写左侧表单并点击生成</p>
                      <p className="text-sm">即可预览JD内容</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 批量生成 */}
        <TabsContent value="batch" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* 左侧：批量输入 */}
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ListChecks className="h-5 w-5 text-primary" />
                    批量岗位输入
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* 岗位列表输入 */}
                  <div className="space-y-2">
                    <Label>岗位名称列表（每行一个）</Label>
                    <Textarea
                      placeholder={"前端工程师\n后端工程师\n产品经理\nUI设计师\n数据分析师"}
                      value={batchJobTitles}
                      onChange={(e) => setBatchJobTitles(e.target.value)}
                      rows={8}
                      disabled={batchGenerating}
                    />
                    <p className="text-xs text-muted-foreground">
                      每行输入一个岗位名称，支持任意岗位类型
                    </p>
                  </div>

                  {/* 快捷添加预设岗位 */}
                  <div className="space-y-2">
                    <Label>快捷添加</Label>
                    <div className="flex flex-wrap gap-1">
                      {supportedJobTypes.map((type) => (
                        <Badge
                          key={type}
                          variant="secondary"
                          className="cursor-pointer hover:bg-primary/20"
                          onClick={() => {
                            if (!batchGenerating) {
                              setBatchJobTitles(prev => 
                                prev ? prev + '\n' + type : type
                              );
                            }
                          }}
                        >
                          + {type}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  {/* 公共配置 */}
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label>部门</Label>
                      <Select value={batchDepartment} onValueChange={setBatchDepartment} disabled={batchGenerating}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {departments.map((dept) => (
                            <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>职级</Label>
                      <Select value={batchLevel} onValueChange={setBatchLevel} disabled={batchGenerating}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {levels.map((l) => (
                            <SelectItem key={l} value={l}>{l}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>地点</Label>
                      <Select value={batchLocation} onValueChange={setBatchLocation} disabled={batchGenerating}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {locations.map((loc) => (
                            <SelectItem key={loc} value={loc}>{loc}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {/* 生成按钮 */}
                  <div className="space-y-2">
                    {aiConfig?.engine && (
                      <Button 
                        className="w-full" 
                        onClick={handleBatchGenerate}
                        disabled={batchGenerating || !batchJobTitles.trim()}
                      >
                        {batchGenerating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Brain className="h-4 w-4 mr-2" />}
                        {batchGenerating 
                          ? `批量生成中... (${batchResults.filter(r => r.status === 'success' || r.status === 'failed').length}/${batchResults.length})`
                          : `AI 批量生成（${aiConfig.engine === 'cloud' ? '云端' : 'Ollama'}）`
                        }
                      </Button>
                    )}
                    <Button 
                      variant="outline"
                      className="w-full"
                      onClick={() => {
                        // 规则批量生成
                        const titles = batchJobTitles.split('\n').map(t => t.trim()).filter(t => t.length > 0);
                        if (titles.length === 0) {
                          toast({ title: '请输入岗位名称', variant: 'destructive' });
                          return;
                        }
                        const results: BatchResultItem[] = titles.map(title => {
                          const jd = generateJD({
                            jobTitle: title,
                            department: batchDepartment,
                            level: batchLevel,
                            location: batchLocation,
                          });
                          return { jobTitle: title, status: 'success' as const, jd };
                        });
                        setBatchResults(results);
                        if (results.length > 0) setBatchPreviewIndex(0);
                        toast({ title: '规则批量生成完成', description: `已生成 ${results.length} 个 JD` });
                      }}
                      disabled={batchGenerating || !batchJobTitles.trim()}
                    >
                      <Sparkles className="h-4 w-4 mr-2" />
                      规则批量生成
                    </Button>
                    {!aiConfig?.engine && (
                      <p className="text-xs text-muted-foreground text-center">
                        AI 批量生成需先在系统设置中配置 AI 引擎
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* 生成结果列表 */}
              {batchResults.length > 0 && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardTitle className="text-base">生成结果</CardTitle>
                    <div className="flex gap-2">
                      {batchResults.some(r => r.status === 'success') && (
                        <Button variant="outline" size="sm" onClick={handleBatchSaveAll}>
                          <Save className="h-3 w-3 mr-1" />
                          全部保存
                        </Button>
                      )}
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => { setBatchResults([]); setBatchPreviewIndex(-1); }}
                      >
                        清空
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-1">
                      {batchResults.map((item, index) => (
                        <div
                          key={index}
                          className={`flex items-center justify-between p-2 rounded-md cursor-pointer transition-colors ${
                            batchPreviewIndex === index ? 'bg-primary/10 border border-primary/20' : 'hover:bg-accent/50'
                          }`}
                          onClick={() => setBatchPreviewIndex(index)}
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            {item.status === 'pending' && <Clock className="h-4 w-4 text-muted-foreground shrink-0" />}
                            {item.status === 'generating' && <Loader2 className="h-4 w-4 animate-spin text-blue-500 shrink-0" />}
                            {item.status === 'success' && <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />}
                            {item.status === 'failed' && <XCircle className="h-4 w-4 text-destructive shrink-0" />}
                            <span className="truncate text-sm">{item.jobTitle}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {item.status === 'success' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 px-2"
                                onClick={(e) => { e.stopPropagation(); handleBatchSaveOne(index); }}
                              >
                                <Save className="h-3 w-3" />
                              </Button>
                            )}
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          </div>
                        </div>
                      ))}
                    </div>
                    {/* 统计 */}
                    <div className="flex gap-3 mt-3 pt-3 border-t text-xs text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3 text-green-500" />
                        成功 {batchResults.filter(r => r.status === 'success').length}
                      </span>
                      <span className="flex items-center gap-1">
                        <XCircle className="h-3 w-3 text-destructive" />
                        失败 {batchResults.filter(r => r.status === 'failed').length}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* 右侧：批量预览 */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-primary" />
                  {batchPreviewIndex >= 0 && batchResults[batchPreviewIndex]
                    ? batchResults[batchPreviewIndex].jd?.title || batchResults[batchPreviewIndex].jobTitle
                    : '预览'
                  }
                </CardTitle>
                {batchPreviewIndex >= 0 && batchResults[batchPreviewIndex]?.jd && (
                  <div className="flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => handleCopy(batchResults[batchPreviewIndex].jd!)}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      onClick={() => handleBatchSaveOne(batchPreviewIndex)}
                    >
                      <Save className="h-4 w-4 mr-1" />
                      保存
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {batchPreviewIndex >= 0 && batchResults[batchPreviewIndex] ? (
                  batchResults[batchPreviewIndex].status === 'success' && batchResults[batchPreviewIndex].jd ? (
                    <ScrollArea className="h-[600px] pr-4">
                      {renderJDPreview(batchResults[batchPreviewIndex].jd!)}
                    </ScrollArea>
                  ) : (
                    <div className="h-[600px] flex items-center justify-center text-muted-foreground">
                      <div className="text-center">
                        <XCircle className="h-12 w-12 mx-auto mb-4 text-destructive opacity-50" />
                        <p>生成失败</p>
                        <p className="text-sm mt-1">{batchResults[batchPreviewIndex].error}</p>
                      </div>
                    </div>
                  )
                ) : (
                  <div className="h-[600px] flex items-center justify-center text-muted-foreground">
                    <div className="text-center">
                      <ListChecks className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>输入岗位列表并点击批量生成</p>
                      <p className="text-sm">可在左侧结果列表中点击切换预览</p>
                    </div>
                  </div>
                )}
                {/* 底部切换导航 */}
                {batchResults.filter(r => r.status === 'success').length > 1 && (
                  <div className="flex items-center justify-center gap-4 pt-4 border-t mt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={batchPreviewIndex <= 0}
                      onClick={() => {
                        let idx = batchPreviewIndex - 1;
                        while (idx >= 0 && batchResults[idx].status !== 'success') idx--;
                        if (idx >= 0) setBatchPreviewIndex(idx);
                      }}
                    >
                      上一个
                    </Button>
                    <span className="text-sm text-muted-foreground">
                      {batchPreviewIndex + 1} / {batchResults.length}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={batchPreviewIndex >= batchResults.length - 1}
                      onClick={() => {
                        let idx = batchPreviewIndex + 1;
                        while (idx < batchResults.length && batchResults[idx].status !== 'success') idx++;
                        if (idx < batchResults.length) setBatchPreviewIndex(idx);
                      }}
                    >
                      下一个
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 已保存列表 */}
        <TabsContent value="list">
          {editingJD ? (
            /* ---- 编辑模式：直接在预览中编辑 ---- */
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Pencil className="h-5 w-5 text-primary" />
                  编辑：{editTitle || editingJD.title}
                </CardTitle>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleEditSave} disabled={editSaving}>
                    {editSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
                    保存修改
                  </Button>
                  <Button variant="outline" size="sm" onClick={cancelEdit} disabled={editSaving}>
                    取消
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[650px] pr-4">
                  {renderJDPreview(editingJD, true)}
                </ScrollArea>
              </CardContent>
            </Card>
          ) : (
            /* ---- 列表模式 ---- */
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="flex items-center gap-3">
                    {savedJDs.length > 0 && (
                      <Checkbox
                        checked={selectedJdIds.length === filteredJDs.length && filteredJDs.length > 0}
                        onCheckedChange={selectAll}
                        aria-label="全选"
                      />
                    )}
                    <CardTitle>已保存的JD</CardTitle>
                    {selectedJdIds.length > 0 && (
                      <Badge variant="secondary">{selectedJdIds.length} 条已选</Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedJdIds.length > 0 && (
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setShowBatchDeleteConfirm(true)}
                      >
                        <Trash2 className="h-4 w-4 mr-1" />
                        删除已选（{selectedJdIds.length}）
                      </Button>
                    )}
                    <div className="relative w-64">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder="搜索职位、部门、技能…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9 pr-8"
                      />
                      {searchQuery && (
                        <button
                          onClick={() => setSearchQuery('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                {searchQuery && (
                  <p className="text-sm text-muted-foreground mt-1">
                    共找到 <span className="font-medium text-foreground">{filteredJDs.length}</span> 条结果
                  </p>
                )}
              </CardHeader>
              <CardContent>
                {savedJDs.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Briefcase className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>暂无保存的JD</p>
                    <Button 
                      variant="outline" 
                      className="mt-4"
                      onClick={() => setActiveTab('generate')}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      去生成
                    </Button>
                  </div>
                ) : filteredJDs.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Search className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>没有找到匹配的JD</p>
                    <p className="text-sm mt-1">试试换个关键词</p>
                    <Button 
                      variant="outline" 
                      className="mt-4"
                      onClick={() => setSearchQuery('')}
                    >
                      清空搜索
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {filteredJDs.map((jd) => (
                      <div 
                        key={jd.id} 
                        className="flex items-center gap-3 p-4 border rounded-lg hover:bg-accent/50 transition-colors"
                      >
                        <Checkbox
                          checked={selectedJdIds.includes(jd.id)}
                          onCheckedChange={() => toggleSelect(jd.id)}
                          aria-label={`选择 ${jd.title}`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold truncate">{jd.title}</h3>
                            <Badge variant="secondary">{jd.level}</Badge>
                          </div>
                          <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                            <span>{jd.department}</span>
                            <span>·</span>
                            <span>{jd.location}</span>
                            <span>·</span>
                            <span>
                              {jd.salaryMin && jd.salaryMax 
                                ? `¥${jd.salaryMin / 1000}K-${jd.salaryMax / 1000}K` 
                                : '薪资面议'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1 mt-2">
                            {jd.skills.slice(0, 5).map((skill) => (
                              <Badge key={skill} variant="outline" className="text-xs">
                                {skill}
                              </Badge>
                            ))}
                            {jd.skills.length > 5 && (
                              <Badge variant="outline" className="text-xs">
                                +{jd.skills.length - 5}
                              </Badge>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setViewingJD(jd)}
                            title="查看JD详情"
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            查看
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleCopy(jd, jd.id)}
                            title="复制JD内容"
                          >
                            {copied === jd.id ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => startEdit(jd)}>
                            <Pencil className="h-4 w-4 mr-1" />
                            编辑
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => handleDeleteClick(jd.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* ═══════ 查看JD详情 Dialog ═══════ */}
      <Dialog open={!!viewingJD} onOpenChange={(open) => { if (!open) setViewingJD(null); }}>
        <DialogContent className="max-w-3xl w-full p-0 overflow-hidden">
          {viewingJD && (
            <>
              {/* ── 顶部 Hero 区 ── */}
              <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-background px-6 pt-6 pb-4 border-b">
                <DialogHeader className="mb-0">
                  <DialogTitle className="text-2xl font-bold flex items-center gap-3 leading-tight">
                    {viewingJD.title}
                    <Badge className="text-sm font-normal shrink-0">{viewingJD.level}</Badge>
                  </DialogTitle>
                </DialogHeader>
                {/* 元信息行 */}
                <div className="flex flex-wrap gap-3 mt-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Building2 className="h-4 w-4 text-primary/70" />
                    {viewingJD.department}
                  </span>
                  <span className="flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-primary/70" />
                    {viewingJD.location}
                  </span>
                  {viewingJD.salaryMin && viewingJD.salaryMax ? (
                    <span className="flex items-center gap-1 font-semibold text-primary">
                      <DollarSign className="h-4 w-4" />
                      ¥{viewingJD.salaryMin / 1000}K – {viewingJD.salaryMax / 1000}K
                    </span>
                  ) : (
                    <span className="flex items-center gap-1">
                      <DollarSign className="h-4 w-4 text-primary/70" />
                      薪资面议
                    </span>
                  )}
                </div>
                {/* 技能标签 */}
                {viewingJD.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {viewingJD.skills.map(skill => (
                      <Badge key={skill} variant="outline" className="text-xs bg-background/80">
                        {skill}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* ── 正文内容 ── */}
              <ScrollArea className="max-h-[55vh]">
                <div className="px-6 py-5 space-y-6">

                  {/* 职位描述 */}
                  {viewingJD.description && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                        <Briefcase className="h-4 w-4" />职位描述
                      </h3>
                      <p className="text-sm leading-relaxed text-foreground/80 bg-muted/40 rounded-lg p-3">
                        {viewingJD.description}
                      </p>
                    </div>
                  )}

                  {/* 岗位职责 */}
                  {viewingJD.responsibilities.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                        <ListChecks className="h-4 w-4" />岗位职责
                      </h3>
                      <ul className="space-y-1.5">
                        {viewingJD.responsibilities.map((item, i) => (
                          <li key={i} className="flex gap-2 text-sm text-foreground/80">
                            <span className="mt-0.5 flex-shrink-0 h-5 w-5 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center">
                              {i + 1}
                            </span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 任职要求 */}
                  {viewingJD.requirements.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                        <GraduationCap className="h-4 w-4" />任职要求
                      </h3>
                      <ul className="space-y-1.5">
                        {viewingJD.requirements.map((item, i) => (
                          <li key={i} className="flex gap-2 text-sm text-foreground/80">
                            <CheckCircle2 className="h-4 w-4 text-green-500 flex-shrink-0 mt-0.5" />
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 福利待遇 */}
                  {viewingJD.benefits && viewingJD.benefits.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                        <Sparkles className="h-4 w-4" />福利待遇
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {viewingJD.benefits.map(b => (
                          <span key={b} className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800">
                            {b}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>

              {/* ── 底部操作栏 ── */}
              <div className="flex items-center justify-end gap-2 px-6 py-3 border-t bg-muted/20">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(viewingJD, viewingJD.id)}
                >
                  {copied === viewingJD.id
                    ? <><Check className="h-4 w-4 mr-1 text-green-500" />已复制</>
                    : <><Copy className="h-4 w-4 mr-1" />复制内容</>
                  }
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { setViewingJD(null); startEdit(viewingJD); }}
                >
                  <Pencil className="h-4 w-4 mr-1" />
                  编辑
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setViewingJD(null)}>
                  关闭
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* 单条删除确认 */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除这条JD吗？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSingleDelete}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 批量删除确认 */}
      <AlertDialog open={showBatchDeleteConfirm} onOpenChange={setShowBatchDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认批量删除</AlertDialogTitle>
            <AlertDialogDescription>
              确定要删除选中的 {selectedJdIds.length} 条JD吗？此操作不可撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchDelete}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
}
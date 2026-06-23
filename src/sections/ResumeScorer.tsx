// 简历评分模块

import { useState, useEffect, useRef } from 'react';
import {
  Star,
  Brain,
  Target,
  TrendingUp,
  Award,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Zap,
  BarChart3,
  FileText,
  User,
  Briefcase,
  GraduationCap,
  Calendar,
  Lightbulb,
  ThumbsUp,
  ThumbsDown,
  Flag,
  Sparkles,
  MessageSquare,
  ListChecks,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { getAllJDs } from '@/services/jdService';
import { scoreResume, getAllScores, aiScoreResume, aiBatchScoreResumes, type BatchScoreResult } from '@/services/scoringService';
import { getStatusName, getStatusColor, getSourceName } from '@/data/mockData';
import { getLibraryResumes, type ResumeLibraryRecord } from '@/services/resumeLibraryDB';
import type { JobDescription, ResumeScore, ScreeningConclusion, RedFlag } from '@/types';

export function ResumeScorer() {
  const { toast } = useToast();
  const [resumes, setResumes] = useState<ResumeLibraryRecord[]>([]);
  const [jds, setJDs] = useState<JobDescription[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState<string>('');
  const [selectedJDId, setSelectedJDId] = useState<string>('');
  const [currentScore, setCurrentScore] = useState<ResumeScore | null>(null);
  const [isScoring, setIsScoring] = useState(false);
  const [scoringMode, setScoringMode] = useState<'idle' | 'ai' | 'rule' | 'done'>('idle');
  const [allScores, setAllScores] = useState<ResumeScore[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getAllJDs().then(jds => setJDs(jds));
    setAllScores(getAllScores());
    // 从简历库加载真实数据
    setLoadingResumes(true);
    getLibraryResumes().then(list => {
      setResumes(list);
      setLoadingResumes(false);
    }).catch(() => {
      setLoadingResumes(false);
    });
  }, []);

  const handleScore = async () => {
    if (!selectedResumeId) {
      toast({ title: '请选择简历', variant: 'destructive' });
      return;
    }

    const resume = resumes.find(r => r.id === selectedResumeId);
    if (!resume) return;

    const jd = selectedJDId ? jds.find(j => j.id === selectedJDId) : undefined;

    setIsScoring(true);
    setScoringMode('ai');

    // 优先尝试 AI 评分
    const aiResult = await aiScoreResume(resume, jd ?? null);

    if ('score' in aiResult) {
      setCurrentScore(aiResult.score);
      setAllScores(getAllScores());
      setScoringMode('done');
      setIsScoring(false);
      toast({
        title: 'AI 评分完成',
        description: `综合得分: ${aiResult.score.overallScore}分`
      });
      return;
    }

    // AI 失败，降级到规则引擎
    setScoringMode('rule');
    const ruleScore = scoreResume(resume, jd);
    setCurrentScore(ruleScore);
    setAllScores(getAllScores());
    setScoringMode('done');
    setIsScoring(false);
    toast({
      title: '评分完成（规则引擎）',
      description: `AI 评分不可用：${aiResult.error}。已使用规则引擎，综合得分: ${ruleScore.overallScore}分`,
    });
  };

  const getScoreColor = (score: number) => {
    if (score >= 85) return 'text-green-600';
    if (score >= 70) return 'text-blue-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getDimensionIcon = (dimension: string) => {
    switch (dimension) {
      case 'education':
        return <GraduationCap className="h-4 w-4" />;
      case 'workExperience':
        return <Briefcase className="h-4 w-4" />;
      case 'skills':
        return <Zap className="h-4 w-4" />;
      case 'projectExperience':
        return <Target className="h-4 w-4" />;
      case 'certifications':
        return <Award className="h-4 w-4" />;
      case 'stability':
        return <Calendar className="h-4 w-4" />;
      case 'potential':
        return <TrendingUp className="h-4 w-4" />;
      default:
        return <Star className="h-4 w-4" />;
    }
  };

  const getDimensionName = (dimension: string) => {
    const names: Record<string, string> = {
      education: '教育背景',
      workExperience: '工作经验',
      skills: '技能匹配',
      projectExperience: '项目经验',
      certifications: '证书资质',
      stability: '稳定性',
      potential: '发展潜力'
    };
    return names[dimension] || dimension;
  };

  const selectedResume = resumes.find(r => r.id === selectedResumeId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">简历评分</h1>
      </div>

      {/* ═══════ 横向滚动简历卡片 ═══════ */}
      <div className="space-y-2 min-h-[130px]">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <LayoutGrid className="h-4 w-4" />
          {loadingResumes ? '加载中...' : `简历库（${resumes.length}条）`}
        </div>
        {loadingResumes ? (
          <div className="flex gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex-shrink-0 w-52 h-[104px] rounded-lg border-2 border-border bg-card animate-pulse" />
            ))}
          </div>
        ) : resumes.length > 0 ? (
          <div className="relative group">
            <button
              onClick={() => {
                const viewport = scrollAreaRef.current?.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
                if (viewport) viewport.scrollBy({ left: -220 * 3, behavior: 'smooth' });
              }}
              className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1 z-10 w-8 h-8 rounded-full bg-white border shadow-md flex items-center justify-center hover:bg-gray-50 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                const viewport = scrollAreaRef.current?.querySelector('[data-slot="scroll-area-viewport"]') as HTMLElement;
                if (viewport) viewport.scrollBy({ left: 220 * 3, behavior: 'smooth' });
              }}
              className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 z-10 w-8 h-8 rounded-full bg-white border shadow-md flex items-center justify-center hover:bg-gray-50 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <ScrollArea ref={scrollAreaRef} className="w-full" orientation="horizontal">
              <div className="flex gap-3 pb-3 min-w-max">
                {resumes.map((resume) => {
                  const isSelected = resume.id === selectedResumeId;
                  return (
                    <button
                      key={resume.id}
                      onClick={() => setSelectedResumeId(resume.id)}
                      className={[
                        'flex-shrink-0 w-52 text-left rounded-lg border-2 p-3 transition-all duration-150',
                        'hover:shadow-md hover:-translate-y-0.5',
                        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                        isSelected
                          ? 'border-primary bg-primary/5 shadow-sm ring-2 ring-primary/20'
                          : 'border-border bg-card hover:border-primary/40'
                      ].join(' ')}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <User className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                          <span className="font-semibold text-sm truncate">{resume.name}</span>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="h-4 w-4 text-primary flex-shrink-0" />
                        )}
                      </div>
                      {resume.school && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground truncate mb-1">
                          <GraduationCap className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">{resume.school}</span>
                        </div>
                      )}
                      {resume.major && (
                        <div className="text-xs text-muted-foreground/70 truncate mb-1.5 pl-4">
                          {resume.major}{resume.degree ? ` · ${resume.degree}` : ''}
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                          {getSourceName(resume.source)}
                        </Badge>
                        {resume.status && (
                          <Badge
                            className="text-[10px] px-1.5 py-0 font-normal"
                            style={{
                              backgroundColor: `${getStatusColor(resume.status)}20`,
                              color: getStatusColor(resume.status),
                              borderColor: `${getStatusColor(resume.status)}40`
                            }}
                          >
                            {getStatusName(resume.status)}
                          </Badge>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <div className="flex items-center justify-center h-[104px] rounded-lg border border-dashed text-sm text-muted-foreground">
            暂无简历，请先上传或同步简历
          </div>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Brain className="h-5 w-5 text-primary" />
              选择简历
            </CardTitle>
            <CardDescription>
              选择要评分的简历和目标职位
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">选择简历 *</label>
              <Select value={selectedResumeId} onValueChange={setSelectedResumeId} disabled={loadingResumes}>
                <SelectTrigger>
                  <SelectValue placeholder={loadingResumes ? '加载中...' : resumes.length === 0 ? '简历库暂无数据' : '请选择简历'} />
                </SelectTrigger>
                <SelectContent>
                  {resumes.map((resume) => (
                    <SelectItem key={resume.id} value={resume.id}>
                      <div className="flex items-center gap-2">
                        <User className="h-3 w-3" />
                        {resume.name}
                        <span className="text-muted-foreground">
                          ({getSourceName(resume.source)})
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!loadingResumes && resumes.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  简历库为空，请先在「简历采集」中导入简历
                </p>
              )}
              {!loadingResumes && resumes.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  简历库共 {resumes.length} 条记录
                </p>
              )}
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">目标职位（可选）</label>
              <Select value={selectedJDId} onValueChange={setSelectedJDId}>
                <SelectTrigger>
                  <SelectValue placeholder="选择职位进行匹配评分" />
                </SelectTrigger>
                <SelectContent>
                  {[...jds]
                    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
                    .filter((jd, index, arr) => arr.findIndex(j => j.title === jd.title) === index)
                    .map((jd) => (
                      <SelectItem key={jd.id} value={jd.id}>
                        <div className="flex items-center gap-2">
                          <Briefcase className="h-3 w-3" />
                          {jd.title}
                        </div>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <Button
              className="w-full"
              onClick={handleScore}
              disabled={!selectedResumeId || isScoring}
            >
              {isScoring ? (
                <>
                  <div className="animate-spin mr-2 h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
                  {scoringMode === 'rule' ? '规则引擎评分中...' : 'AI 评分中...'}
                </>
              ) : (
                <>
                  <Brain className="h-4 w-4 mr-2" />
                  开始 AI 评分
                </>
              )}
            </Button>

            {selectedResume && (
              <div className="mt-6 p-4 bg-muted rounded-lg">
                <h4 className="font-medium mb-3">简历预览</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">姓名</span>
                    <span className="font-medium">{selectedResume.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">来源</span>
                    <span>{getSourceName(selectedResume.source)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">状态</span>
                    <Badge className={getStatusColor(selectedResume.status)}>
                      {getStatusName(selectedResume.status)}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">技能</span>
                    <span>{selectedResume.skills.length} 项</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">经验</span>
                    <span>{selectedResume.workExperience.length} 段</span>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              评分结果
              {currentScore && (
                <Badge
                  variant="outline"
                  className={currentScore.id.startsWith('score-ai-')
                    ? 'border-blue-400 text-blue-600 text-xs'
                    : 'border-gray-400 text-gray-500 text-xs'}
                >
                  {currentScore.id.startsWith('score-ai-') ? '🤖 AI 评分' : '📋 规则引擎'}
                </Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {currentScore ? (
              <ScrollArea className="h-[600px] pr-4">
                <div className="space-y-6">
                  <div className="text-center p-6 bg-gradient-to-br from-primary/5 to-primary/10 rounded-xl">
                    <p className="text-muted-foreground mb-2">综合匹配度</p>
                    <div className={`text-6xl font-bold ${getScoreColor(currentScore.overallScore)}`}>
                      {currentScore.overallScore}
                      <span className="text-2xl text-muted-foreground">/100</span>
                    </div>
                    <div className="flex justify-center gap-2 mt-4">
                      {currentScore.overallScore >= 85 && (
                        <Badge variant="default" className="bg-green-500">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          强烈推荐
                        </Badge>
                      )}
                      {currentScore.overallScore >= 70 && currentScore.overallScore < 85 && (
                        <Badge variant="default" className="bg-blue-500">
                          <CheckCircle2 className="h-3 w-3 mr-1" />
                          推荐面试
                        </Badge>
                      )}
                      {currentScore.overallScore >= 60 && currentScore.overallScore < 70 && (
                        <Badge variant="secondary">
                          <AlertCircle className="h-3 w-3 mr-1" />
                          可考虑
                        </Badge>
                      )}
                      {currentScore.overallScore < 60 && (
                        <Badge variant="destructive">
                          <XCircle className="h-3 w-3 mr-1" />
                          不推荐
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-4">维度评分</h3>
                    <div className="space-y-4">
                      {currentScore.dimensionScores.map((dim) => (
                        <div key={dim.dimension} className="space-y-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              {getDimensionIcon(dim.dimension)}
                              <span className="font-medium">{getDimensionName(dim.dimension)}</span>
                              <span className="text-xs text-muted-foreground">
                                权重 {Math.round(dim.weight * 100)}%
                              </span>
                            </div>
                            <span className={`font-bold ${getScoreColor(dim.score)}`}>
                              {dim.score}分
                            </span>
                          </div>
                          <Progress value={dim.score} className="h-2" />
                          <p className="text-sm text-muted-foreground">{dim.details}</p>
                          {Array.isArray(dim.matchedItems) && dim.matchedItems.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {dim.matchedItems.map((item, idx) => (
                                <Badge key={idx} variant="outline" className="text-xs bg-green-50">
                                  <CheckCircle2 className="h-3 w-3 mr-1 text-green-500" />
                                  {item}
                                </Badge>
                              ))}
                            </div>
                          )}
                          {Array.isArray(dim.missedItems) && dim.missedItems.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {dim.missedItems.map((item, idx) => (
                                <Badge key={idx} variant="outline" className="text-xs bg-red-50">
                                  <XCircle className="h-3 w-3 mr-1 text-red-500" />
                                  {item}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <Separator />

                  {currentScore.aiAnalysis && (
                    <div className="space-y-4">
                      <h3 className="font-semibold flex items-center gap-2">
                        <Brain className="h-5 w-5 text-primary" />
                        AI智能分析
                      </h3>

                      <div className="p-4 bg-blue-50 rounded-lg">
                        <h4 className="font-medium text-blue-900 mb-2">综合评价</h4>
                        <p className="text-sm text-blue-800">{currentScore.aiAnalysis.summary}</p>
                      </div>

                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="p-4 bg-green-50 rounded-lg">
                          <h4 className="font-medium text-green-900 mb-2 flex items-center gap-2">
                            <ThumbsUp className="h-4 w-4" />
                            优势
                          </h4>
                          <ul className="space-y-1">
                            {(currentScore.aiAnalysis.strengths || []).map((s, i) => (
                              <li key={i} className="text-sm text-green-800 flex items-start gap-2">
                                <CheckCircle2 className="h-3 w-3 mt-0.5 shrink-0" />
                                {s}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-4 bg-red-50 rounded-lg">
                          <h4 className="font-medium text-red-900 mb-2 flex items-center gap-2">
                            <ThumbsDown className="h-4 w-4" />
                            不足
                          </h4>
                          <ul className="space-y-1">
                            {(currentScore.aiAnalysis.weaknesses || []).map((w, i) => (
                              <li key={i} className="text-sm text-red-800 flex items-start gap-2">
                                <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
                                {w}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="p-4 bg-amber-50 rounded-lg">
                        <h4 className="font-medium text-amber-900 mb-2 flex items-center gap-2">
                          <Lightbulb className="h-4 w-4" />
                          建议
                        </h4>
                        <ul className="space-y-1">
                          {(currentScore.aiAnalysis.recommendations || []).map((r, i) => (
                            <li key={i} className="text-sm text-amber-800 flex items-start gap-2">
                              <span className="font-bold">{i + 1}.</span>
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            ) : (
              <div className="h-[600px] flex items-center justify-center text-muted-foreground">
                <div className="text-center">
                  <BarChart3 className="h-16 w-16 mx-auto mb-4 opacity-50" />
                  <p className="text-lg font-medium">选择简历开始评分</p>
                  <p className="text-sm mt-2">AI将从多个维度智能评估候选人</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

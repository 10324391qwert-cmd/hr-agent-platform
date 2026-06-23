// 简历评分模块服务

import type {
  Resume,
  JobDescription,
  ResumeScore,
  DimensionScore,
  AIAnalysis,
  ScoreDimension,
  ScoringRule,
  JDScreeningCriteria
} from '@/types';
import { api } from '@/services/api';

// 评分内存缓存（替代原 scoreCache）
const scoreCache: ResumeScore[] = [];

/**
 * 从数据库批量加载评分结果（按 resumeId 列表）
 * 加载后合并到内存缓存 scoreCache
 */
export async function loadScoresFromDB(resumeIds: string[]): Promise<Map<string, ResumeScore>> {
  if (!resumeIds || resumeIds.length === 0) return new Map();
  try {
    const json = await api.post('/scores/batch-get', { resumeIds });
    if (!json.success || !json.data) return new Map();

    const map = new Map<string, ResumeScore>();
    const data = json.data as Record<string, any>;
    for (const [resumeId, scoreData] of Object.entries(data)) {
      const score: ResumeScore = {
        id: scoreData.id,
        resumeId: scoreData.resumeId,
        jdId: scoreData.jdId || undefined,
        overallScore: scoreData.overallScore,
        dimensionScores: scoreData.dimensionScores || [],
        aiAnalysis: scoreData.aiAnalysis || undefined,
        createdAt: scoreData.createdAt || new Date().toISOString(),
      };
      // 写入内存缓存
      const existingIdx = scoreCache.findIndex(s => s.resumeId === resumeId);
      if (existingIdx >= 0) {
        scoreCache[existingIdx] = score;
      } else {
        scoreCache.push(score);
      }
      map.set(resumeId, score);
    }
    return map;
  } catch {
    return new Map();
  }
}

/**
 * 保存评分到数据库
 */
async function saveScoreToDB(score: ResumeScore): Promise<void> {
  try {
    await api.post('/scores/save', {
      resumeId: score.resumeId,
      jdId: score.jdId || null,
      overallScore: score.overallScore,
      dimensionScores: score.dimensionScores,
      aiAnalysis: score.aiAnalysis || null,
      engine: 'ai',
    });
  } catch (e) {
    console.warn('[评分持久化] 保存失败:', e);
  }
}

/**
 * 调用后端 AI 对简历进行多维度综合评分
 * 成功时返回 { score: ResumeScore }
 * 失败时返回 { error: string }（前端可降级到规则引擎并展示错误原因）
 */
export async function aiScoreResume(
  resume: Resume,
  jd?: JobDescription | null
): Promise<{ score: ResumeScore } | { error: string }> {
  try {
    const json = await api.post('/ai-score', { resume, jd: jd ?? null });
    if (!json.success) {
      return { error: json.error || 'AI 评分请求失败' };
    }

    const data = json.data;
    // 将后端返回结构映射为前端 ResumeScore 类型
    // 防御：aiAnalysis 内部字段可能缺失，补全为数组
    const rawAiAnalysis = data.aiAnalysis;
    const safeAiAnalysis = rawAiAnalysis ? {
      summary: rawAiAnalysis.summary || '',
      strengths: Array.isArray(rawAiAnalysis.strengths) ? rawAiAnalysis.strengths : [],
      weaknesses: Array.isArray(rawAiAnalysis.weaknesses) ? rawAiAnalysis.weaknesses : [],
      recommendations: Array.isArray(rawAiAnalysis.recommendations) ? rawAiAnalysis.recommendations : [],
      matchReason: rawAiAnalysis.matchReason || undefined,
      riskFactors: Array.isArray(rawAiAnalysis.riskFactors) ? rawAiAnalysis.riskFactors : undefined,
      interviewSuggestions: Array.isArray(rawAiAnalysis.interviewSuggestions) ? rawAiAnalysis.interviewSuggestions : undefined,
    } : undefined;

    const score: ResumeScore = {
      id: `score-ai-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      resumeId: resume.id,
      jdId: jd?.id,
      overallScore: data.overallScore,
      dimensionScores: Array.isArray(data.dimensionScores)
        ? data.dimensionScores.map((d: any) => ({
            ...d,
            matchedItems: Array.isArray(d.matchedItems) ? d.matchedItems : [],
            missedItems: Array.isArray(d.missedItems) ? d.missedItems : [],
          }))
        : [],
      aiAnalysis: safeAiAnalysis,
      conclusion: data.conclusion || undefined,
      conclusionReason: data.conclusionReason || undefined,
      redFlags: Array.isArray(data.redFlags) ? data.redFlags : undefined,
      highlights: Array.isArray(data.highlights) ? data.highlights : undefined,
      createdAt: new Date().toISOString(),
    };

    // 同步到内存缓存
    const existingIndex = scoreCache.findIndex(s => s.resumeId === resume.id);
    if (existingIndex >= 0) {
      scoreCache[existingIndex] = score;
    } else {
      scoreCache.push(score);
    }

    // 持久化到数据库
    saveScoreToDB(score);

    return { score };
  } catch (err: any) {
    return { error: err?.message || '网络请求异常' };
  }
}

// 评分维度权重配置
const dimensionWeights: Record<ScoreDimension, number> = {
  education: 0.15,
  workExperience: 0.35,
  skills: 0.25,
  projectExperience: 0.15,
  certifications: 0.05,
  stability: 0.03,
  potential: 0.02
};

// 评分规则库
const scoringRules: ScoringRule[] = [
  {
    id: 'rule-edu-001',
    name: '985/211院校',
    dimension: 'education',
    weight: 0.4,
    rules: [
      { condition: 'school', operator: 'contains', value: '清华', score: 100 },
      { condition: 'school', operator: 'contains', value: '北大', score: 100 },
      { condition: 'school', operator: 'contains', value: '复旦', score: 95 },
      { condition: 'school', operator: 'contains', value: '浙大', score: 95 },
      { condition: 'school', operator: 'contains', value: '上海交大', score: 95 },
      { condition: 'school', operator: 'contains', value: '大学', score: 80 }
    ],
    isActive: true
  },
  {
    id: 'rule-edu-002',
    name: '学历层次',
    dimension: 'education',
    weight: 0.35,
    rules: [
      { condition: 'degree', operator: 'contains', value: '博士', score: 100 },
      { condition: 'degree', operator: 'contains', value: '硕士', score: 90 },
      { condition: 'degree', operator: 'contains', value: '本科', score: 80 },
      { condition: 'degree', operator: 'contains', value: '专科', score: 60 }
    ],
    isActive: true
  },
  {
    id: 'rule-edu-003',
    name: '专业匹配',
    dimension: 'education',
    weight: 0.25,
    rules: [
      { condition: 'major', operator: 'contains', value: '计算机', score: 100 },
      { condition: 'major', operator: 'contains', value: '软件', score: 95 },
      { condition: 'major', operator: 'contains', value: '信息', score: 90 },
      { condition: 'major', operator: 'contains', value: '电子', score: 85 }
    ],
    isActive: true
  },
  {
    id: 'rule-exp-001',
    name: '工作年限',
    dimension: 'workExperience',
    weight: 0.3,
    rules: [
      { condition: 'years', operator: 'gte', value: 10, score: 100 },
      { condition: 'years', operator: 'gte', value: 8, score: 95 },
      { condition: 'years', operator: 'gte', value: 5, score: 90 },
      { condition: 'years', operator: 'gte', value: 3, score: 80 },
      { condition: 'years', operator: 'gte', value: 1, score: 60 }
    ],
    isActive: true
  },
  {
    id: 'rule-exp-002',
    name: '大厂背景',
    dimension: 'workExperience',
    weight: 0.25,
    rules: [
      { condition: 'company', operator: 'contains', value: '字节', score: 100 },
      { condition: 'company', operator: 'contains', value: '阿里', score: 100 },
      { condition: 'company', operator: 'contains', value: '腾讯', score: 100 },
      { condition: 'company', operator: 'contains', value: '百度', score: 95 },
      { condition: 'company', operator: 'contains', value: '美团', score: 95 },
      { condition: 'company', operator: 'contains', value: '京东', score: 95 },
      { condition: 'company', operator: 'contains', value: '华为', score: 95 },
      { condition: 'company', operator: 'contains', value: '网易', score: 90 }
    ],
    isActive: true
  },
  {
    id: 'rule-exp-003',
    name: '管理经验',
    dimension: 'workExperience',
    weight: 0.25,
    rules: [
      { condition: 'position', operator: 'contains', value: '总监', score: 100 },
      { condition: 'position', operator: 'contains', value: '经理', score: 90 },
      { condition: 'position', operator: 'contains', value: '主管', score: 85 },
      { condition: 'position', operator: 'contains', value: '负责人', score: 80 },
      { condition: 'position', operator: 'contains', value: '组长', score: 75 },
      { condition: 'position', operator: 'contains', value: '高级', score: 70 }
    ],
    isActive: true
  },
  {
    id: 'rule-exp-004',
    name: '稳定性',
    dimension: 'stability',
    weight: 1,
    rules: [
      { condition: 'avgTenure', operator: 'gte', value: 4, score: 100 },
      { condition: 'avgTenure', operator: 'gte', value: 3, score: 90 },
      { condition: 'avgTenure', operator: 'gte', value: 2, score: 80 },
      { condition: 'avgTenure', operator: 'gte', value: 1.5, score: 70 },
      { condition: 'avgTenure', operator: 'gte', value: 1, score: 60 }
    ],
    isActive: true
  }
];

/**
 * 对简历进行评分
 */
export function scoreResume(resume: Resume, jd?: JobDescription): ResumeScore {
  const dimensionScores: DimensionScore[] = [];
  
  // 教育背景评分
  dimensionScores.push(scoreEducation(resume, jd));
  
  // 工作经验评分
  dimensionScores.push(scoreWorkExperience(resume, jd));
  
  // 技能评分
  dimensionScores.push(scoreSkills(resume, jd));
  
  // 项目经验评分
  dimensionScores.push(scoreProjectExperience(resume, jd));
  
  // 证书评分
  dimensionScores.push(scoreCertifications(resume, jd));
  
  // 稳定性评分
  dimensionScores.push(scoreStability(resume));
  
  // 潜力评分
  dimensionScores.push(scorePotential(resume));
  
  // 计算总分
  const overallScore = Math.round(
    dimensionScores.reduce((sum, ds) => sum + ds.score * ds.weight, 0)
  );
  
  // 生成AI分析
  const aiAnalysis = generateAIAnalysis(resume, dimensionScores, jd);
  
  const score: ResumeScore = {
    id: `score-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    resumeId: resume.id,
    jdId: jd?.id,
    overallScore: Math.min(overallScore, 100),
    dimensionScores,
    aiAnalysis,
    createdAt: new Date().toISOString()
  };
  
  // 保存评分结果到内存
  const existingIndex = scoreCache.findIndex(s => s.resumeId === resume.id);
  if (existingIndex >= 0) {
    scoreCache[existingIndex] = score;
  } else {
    scoreCache.push(score);
  }

  // 持久化到数据库
  saveScoreToDB(score);

  return score;
}

/**
 * 教育背景评分
 */
function scoreEducation(resume: Resume, jd?: JobDescription): DimensionScore {
  const education = resume.education[0];
  if (!education) {
    return {
      dimension: 'education',
      score: 0,
      weight: dimensionWeights.education,
      details: '无教育背景信息',
      missedItems: ['学历信息']
    };
  }
  
  let score = 0;
  const matchedItems: string[] = [];
  const missedItems: string[] = [];
  
  // 学校评分
  const topSchools = ['清华', '北大', '复旦', '浙大', '上海交大', '南大', '中科大'];
  const isTopSchool = topSchools.some(s => education.school.includes(s));
  
  if (isTopSchool) {
    score += 40;
    matchedItems.push('985/211院校');
  } else if (education.school.includes('大学')) {
    score += 30;
    matchedItems.push('本科院校');
  } else {
    missedItems.push('知名院校');
  }
  
  // 学历评分
  const degreeScores: Record<string, number> = {
    '博士': 35,
    '硕士': 30,
    '本科': 25,
    '专科': 15
  };
  
  for (const [deg, degScore] of Object.entries(degreeScores)) {
    if (education.degree.includes(deg)) {
      score += degScore;
      matchedItems.push(`${deg}学历`);
      break;
    }
  }
  
  // 专业匹配
  const techMajors = ['计算机', '软件', '信息', '电子', '通信'];
  const isTechMajor = techMajors.some(m => education.major.includes(m));
  
  if (isTechMajor) {
    score += 25;
    matchedItems.push('相关专业');
  } else {
    missedItems.push('相关专业背景');
  }
  
  // 与JD要求对比
  if (jd?.requirements) {
    const eduRequirement = jd.requirements.find(r => 
      r.includes('学历') || r.includes('本科') || r.includes('硕士')
    );
    
    if (eduRequirement) {
      if (education.degree.includes('本科') || education.degree.includes('硕士') || education.degree.includes('博士')) {
        matchedItems.push('符合学历要求');
      } else {
        missedItems.push('不符合学历要求');
      }
    }
  }
  
  return {
    dimension: 'education',
    score: Math.min(score, 100),
    weight: dimensionWeights.education,
    details: `${education.school} ${education.degree}，${education.major}专业`,
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined,
    missedItems: missedItems.length > 0 ? missedItems : undefined
  };
}

/**
 * 工作经验评分
 */
function scoreWorkExperience(resume: Resume, jd?: JobDescription): DimensionScore {
  const experiences = resume.workExperience;
  
  if (experiences.length === 0) {
    return {
      dimension: 'workExperience',
      score: 0,
      weight: dimensionWeights.workExperience,
      details: '无工作经验',
      missedItems: ['工作经验']
    };
  }
  
  let score = 0;
  const matchedItems: string[] = [];
  const missedItems: string[] = [];
  
  // 计算总工作年限
  let totalYears = 0;
  const topCompanies = ['字节', '阿里', '腾讯', '百度', '美团', '京东', '华为', '网易', '滴滴', '快手'];
  let hasTopCompany = false;
  let hasManagementExp = false;
  
  for (const exp of experiences) {
    const start = new Date(exp.startDate);
    const end = exp.isCurrent ? new Date() : new Date(exp.endDate);
    const years = (end.getTime() - start.getTime()) / (365 * 24 * 60 * 60 * 1000);
    totalYears += years;
    
    if (topCompanies.some(c => exp.company.includes(c))) {
      hasTopCompany = true;
    }
    
    const managementTitles = ['总监', '经理', '主管', '负责人', '组长'];
    if (managementTitles.some(t => exp.position.includes(t))) {
      hasManagementExp = true;
    }
  }
  
  // 工作年限评分
  if (totalYears >= 10) {
    score += 30;
    matchedItems.push('10年+经验');
  } else if (totalYears >= 5) {
    score += 25;
    matchedItems.push('5年+经验');
  } else if (totalYears >= 3) {
    score += 20;
    matchedItems.push('3年+经验');
  } else if (totalYears >= 1) {
    score += 15;
    matchedItems.push('1年+经验');
  } else {
    missedItems.push('经验不足');
  }
  
  // 大厂背景
  if (hasTopCompany) {
    score += 25;
    matchedItems.push('大厂背景');
  } else {
    missedItems.push('大厂背景');
  }
  
  // 管理经验
  if (hasManagementExp) {
    score += 25;
    matchedItems.push('管理经验');
  }
  
  // 公司数量（稳定性考虑）
  if (experiences.length <= 3) {
    score += 10;
  } else if (experiences.length <= 5) {
    score += 5;
  }
  
  // 与JD匹配
  if (jd?.requirements) {
    const expRequirement = jd.requirements.find(r => r.includes('年') && r.includes('经验'));
    if (expRequirement) {
      const requiredYears = parseInt(expRequirement.match(/\d+/)?.[0] || '0');
      if (totalYears >= requiredYears) {
        matchedItems.push(`符合${requiredYears}年+经验要求`);
      } else {
        missedItems.push(`不符合${requiredYears}年+经验要求`);
      }
    }
  }
  
  return {
    dimension: 'workExperience',
    score: Math.min(score, 100),
    weight: dimensionWeights.workExperience,
    details: `${experiences.length}段工作经历，共${Math.round(totalYears)}年经验`,
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined,
    missedItems: missedItems.length > 0 ? missedItems : undefined
  };
}

/**
 * 技能评分
 */
function scoreSkills(resume: Resume, jd?: JobDescription): DimensionScore {
  const skills = resume.skills;
  
  if (skills.length === 0) {
    return {
      dimension: 'skills',
      score: 0,
      weight: dimensionWeights.skills,
      details: '无技能信息',
      missedItems: ['技能信息']
    };
  }
  
  let score = 0;
  const matchedItems: string[] = [];
  const missedItems: string[] = [];
  
  // 技能数量
  if (skills.length >= 8) {
    score += 20;
  } else if (skills.length >= 5) {
    score += 15;
  } else if (skills.length >= 3) {
    score += 10;
  }
  
  // 技能深度
  const expertSkills = skills.filter(s => s.level === 'expert').length;
  const advancedSkills = skills.filter(s => s.level === 'advanced').length;
  
  if (expertSkills >= 2) {
    score += 25;
    matchedItems.push(`${expertSkills}项精通技能`);
  } else if (expertSkills >= 1 || advancedSkills >= 3) {
    score += 20;
    matchedItems.push('技能掌握良好');
  }
  
  // 与JD技能要求匹配
  if (jd?.skills && jd.skills.length > 0) {
    const requiredSkills = jd.skills.map(s => s.toLowerCase());
    const candidateSkills = skills.map(s => s.name.toLowerCase());
    
    let matchedCount = 0;
    for (const reqSkill of requiredSkills) {
      if (candidateSkills.some(s => s.includes(reqSkill) || reqSkill.includes(s))) {
        matchedCount++;
        matchedItems.push(reqSkill);
      } else {
        missedItems.push(reqSkill);
      }
    }
    
    const matchRate = matchedCount / requiredSkills.length;
    score += Math.round(matchRate * 40);
  } else {
    score += 30; // 无JD时给基础分
  }
  
  return {
    dimension: 'skills',
    score: Math.min(score, 100),
    weight: dimensionWeights.skills,
    details: `${skills.length}项技能，${expertSkills}项精通`,
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined,
    missedItems: missedItems.length > 0 ? missedItems : undefined
  };
}

/**
 * 项目经验评分
 */
function scoreProjectExperience(resume: Resume, jd?: JobDescription): DimensionScore {
  const projects = resume.projects || [];
  
  if (projects.length === 0) {
    return {
      dimension: 'projectExperience',
      score: 50,
      weight: dimensionWeights.projectExperience,
      details: '无项目经验记录',
      missedItems: ['项目经验']
    };
  }
  
  let score = 0;
  const matchedItems: string[] = [];
  
  // 项目数量
  if (projects.length >= 5) {
    score += 30;
    matchedItems.push('丰富的项目经验');
  } else if (projects.length >= 3) {
    score += 25;
    matchedItems.push('项目经验良好');
  } else {
    score += 20;
  }
  
  // 项目复杂度（根据描述长度和角色判断）
  let complexProjects = 0;
  for (const proj of projects) {
    if (proj.description.length > 50 && 
        (proj.role.includes('负责') || proj.role.includes('主导') || proj.role.includes('架构'))) {
      complexProjects++;
    }
  }
  
  if (complexProjects >= 2) {
    score += 30;
    matchedItems.push('主导过核心项目');
  } else if (complexProjects >= 1) {
    score += 20;
  }
  
  // 技术栈多样性
  const allTechnologies = new Set<string>();
  for (const proj of projects) {
    proj.technologies?.forEach(t => allTechnologies.add(t));
  }
  
  if (allTechnologies.size >= 5) {
    score += 20;
    matchedItems.push('技术栈广泛');
  } else if (allTechnologies.size >= 3) {
    score += 15;
  }
  
  // 在线项目/开源贡献
  const hasOnlineProjects = projects.some(p => p.url);
  if (hasOnlineProjects) {
    score += 10;
    matchedItems.push('有在线作品');
  }
  
  return {
    dimension: 'projectExperience',
    score: Math.min(score, 100),
    weight: dimensionWeights.projectExperience,
    details: `${projects.length}个项目，${complexProjects}个核心项目`,
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined
  };
}

/**
 * 证书评分
 */
function scoreCertifications(resume: Resume, jd?: JobDescription): DimensionScore {
  const certifications = resume.certifications || [];
  
  if (certifications.length === 0) {
    return {
      dimension: 'certifications',
      score: 50,
      weight: dimensionWeights.certifications,
      details: '无证书记录'
    };
  }
  
  let score = 60;
  const matchedItems: string[] = [];
  
  // 证书数量
  if (certifications.length >= 3) {
    score += 20;
    matchedItems.push('多项专业认证');
  } else if (certifications.length >= 1) {
    score += 10;
    matchedItems.push('有专业认证');
  }
  
  // 知名认证
  const topCertifications = ['AWS', 'Google', 'Microsoft', 'Oracle', 'Cisco', 'PMP'];
  const hasTopCert = certifications.some(c => 
    topCertifications.some(tc => c.name.includes(tc) || c.issuer.includes(tc))
  );
  
  if (hasTopCert) {
    score += 20;
    matchedItems.push('知名厂商认证');
  }
  
  return {
    dimension: 'certifications',
    score: Math.min(score, 100),
    weight: dimensionWeights.certifications,
    details: `${certifications.length}项证书`,
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined
  };
}

/**
 * 稳定性评分
 */
function scoreStability(resume: Resume): DimensionScore {
  const experiences = resume.workExperience;
  
  if (experiences.length === 0) {
    return {
      dimension: 'stability',
      score: 50,
      weight: dimensionWeights.stability,
      details: '无法评估稳定性'
    };
  }
  
  // 计算平均在职时间
  let totalTenure = 0;
  for (const exp of experiences) {
    const start = new Date(exp.startDate);
    const end = exp.isCurrent ? new Date() : new Date(exp.endDate);
    const years = (end.getTime() - start.getTime()) / (365 * 24 * 60 * 60 * 1000);
    totalTenure += years;
  }
  
  const avgTenure = totalTenure / experiences.length;
  
  let score = 0;
  if (avgTenure >= 4) {
    score = 100;
  } else if (avgTenure >= 3) {
    score = 90;
  } else if (avgTenure >= 2) {
    score = 80;
  } else if (avgTenure >= 1.5) {
    score = 70;
  } else if (avgTenure >= 1) {
    score = 60;
  } else {
    score = 40;
  }
  
  // 频繁跳槽惩罚
  if (experiences.length >= 5 && avgTenure < 2) {
    score -= 20;
  }
  
  return {
    dimension: 'stability',
    score: Math.max(score, 0),
    weight: dimensionWeights.stability,
    details: `平均在职${avgTenure.toFixed(1)}年，${experiences.length}段工作经历`
  };
}

/**
 * 潜力评分
 */
function scorePotential(resume: Resume): DimensionScore {
  let score = 60;
  const matchedItems: string[] = [];
  
  // 学历背景
  const hasGoodEducation = resume.education.some(e => 
    e.degree.includes('硕士') || e.degree.includes('博士') ||
    ['清华', '北大', '复旦', '浙大'].some(s => e.school.includes(s))
  );
  
  if (hasGoodEducation) {
    score += 15;
    matchedItems.push('优秀教育背景');
  }
  
  // 技能广度
  if (resume.skills.length >= 5) {
    score += 10;
    matchedItems.push('技能广泛');
  }
  
  // 项目多样性
  if ((resume.projects?.length || 0) >= 3) {
    score += 10;
    matchedItems.push('项目经验丰富');
  }
  
  // 成长速度（根据职位晋升判断）
  const positions = resume.workExperience.map(e => e.position);
  const hasPromotion = positions.some((p, i) => {
    if (i === 0) return false;
    const seniorKeywords = ['高级', '资深', '专家', '经理', '总监'];
    return seniorKeywords.some(k => p.includes(k)) && 
           !seniorKeywords.some(k => positions[i-1].includes(k));
  });
  
  if (hasPromotion) {
    score += 15;
    matchedItems.push('有晋升记录');
  }
  
  return {
    dimension: 'potential',
    score: Math.min(score, 100),
    weight: dimensionWeights.potential,
    details: '综合评估发展潜力',
    matchedItems: matchedItems.length > 0 ? matchedItems : undefined
  };
}

/**
 * 生成AI分析
 */
function generateAIAnalysis(
  resume: Resume, 
  dimensionScores: DimensionScore[], 
  jd?: JobDescription
): AIAnalysis {
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const recommendations: string[] = [];
  
  // 分析各维度
  for (const ds of dimensionScores) {
    if (ds.score >= 85) {
      if (ds.matchedItems) {
        strengths.push(...ds.matchedItems.slice(0, 2));
      }
    } else if (ds.score < 60) {
      if (ds.missedItems) {
        weaknesses.push(...ds.missedItems.slice(0, 2));
      }
    }
  }
  
  // 生成建议
  const overallScore = dimensionScores.reduce((sum, ds) => sum + ds.score * ds.weight, 0);
  
  if (overallScore >= 85) {
    recommendations.push('建议优先面试');
    recommendations.push('可重点考察技术深度');
  } else if (overallScore >= 70) {
    recommendations.push('建议安排面试');
    recommendations.push('重点考察不足之处');
  } else if (overallScore >= 60) {
    recommendations.push('可作为备选');
    recommendations.push('需重点评估匹配度');
  } else {
    recommendations.push('建议暂不推进');
  }
  
  // 生成总结
  const summary = generateSummary(resume, overallScore, jd);
  
  return {
    summary,
    strengths: [...new Set(strengths)].slice(0, 5),
    weaknesses: [...new Set(weaknesses)].slice(0, 5),
    recommendations: [...new Set(recommendations)].slice(0, 5),
    matchReason: jd ? `与"${jd.title}"岗位匹配度${Math.round(overallScore)}%` : undefined
  };
}

/**
 * 生成总结
 */
function generateSummary(resume: Resume, score: number, jd?: JobDescription): string {
  const parts: string[] = [];
  
  // 基本信息
  parts.push(`${resume.name}，`);
  
  // 教育
  if (resume.education.length > 0) {
    const edu = resume.education[0];
    parts.push(`${edu.school}${edu.degree}，`);
  }
  
  // 经验
  const totalYears = resume.workExperience.reduce((sum, exp) => {
    const start = new Date(exp.startDate);
    const end = exp.isCurrent ? new Date() : new Date(exp.endDate);
    return sum + (end.getTime() - start.getTime()) / (365 * 24 * 60 * 60 * 1000);
  }, 0);
  
  if (totalYears > 0) {
    parts.push(`${Math.round(totalYears)}年工作经验，`);
  }
  
  // 当前/最近职位
  if (resume.workExperience.length > 0) {
    const latest = resume.workExperience[0];
    parts.push(`曾任${latest.company}${latest.position}。`);
  }
  
  // 评价
  if (score >= 85) {
    parts.push('综合素质优秀');
  } else if (score >= 70) {
    parts.push('综合素质良好');
  } else if (score >= 60) {
    parts.push('综合素质一般');
  } else {
    parts.push('综合素质有待提升');
  }
  
  if (jd) {
    parts.push(`，与"${jd.title}"岗位${score >= 70 ? '较为匹配' : '匹配度一般'}`);
  }
  
  return parts.join('');
}

/**
 * 获取简历评分
 */
export function getResumeScore(resumeId: string): ResumeScore | undefined {
  return scoreCache.find(s => s.resumeId === resumeId);
}

/**
 * 获取所有评分
 */
export function getAllScores(): ResumeScore[] {
  return scoreCache;
}

/**
 * 批量评分
 */
export function batchScoreResumes(resumes: Resume[], jd?: JobDescription): ResumeScore[] {
  return resumes.map(r => scoreResume(r, jd));
}

/**
 * 获取评分规则
 */
export function getScoringRules(): ScoringRule[] {
  return scoringRules;
}

/**
 * 更新评分规则
 */
export function updateScoringRule(rule: ScoringRule): ScoringRule {
  const existingIndex = scoringRules.findIndex(r => r.id === rule.id);
  if (existingIndex >= 0) {
    scoringRules[existingIndex] = rule;
  } else {
    scoringRules.push(rule);
  }
  return rule;
}

/**
 * 批量 AI 评分（多简历 → 排名列表）
 * 返回 { results: BatchScoreResult[], errors: {resumeId, name, error}[] }
 */
export interface BatchScoreResult extends ResumeScore {
  name: string;
  rank: number;
}

export async function aiBatchScoreResumes(
  resumes: Resume[],
  jd?: JobDescription | null
): Promise<{ results: BatchScoreResult[]; errors: { resumeId: string; name: string; error: string }[] }> {
  try {
    const json = await api.post('/ai-batch-score', { resumes, jd: jd ?? null });
    if (!json.success) throw new Error(json.error || '批量评分请求失败');
    return json.data;
  } catch (err: any) {
    throw new Error(err?.message || '批量评分网络请求异常');
  }
}

/**
 * AI 解析 JD 文本，提取筛选标准卡片
 */
export async function aiParseJDCriteria(
  jdText: string
): Promise<JDScreeningCriteria> {
  const json = await api.post('/ai-parse-jd', { jdText });
  if (!json.success) throw new Error(json.error || 'JD 解析失败');
  return json.data as JDScreeningCriteria;
}

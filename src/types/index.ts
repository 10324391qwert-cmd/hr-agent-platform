// HR智能体平台 - 类型定义

// ==================== JD生成模块 ====================

export interface JobDescription {
  id: string;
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
  benefits?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface JDGenerateRequest {
  jobTitle: string;
  department?: string;
  level?: string;
  location?: string;
  salaryRange?: { min: number; max: number };
  additionalRequirements?: string;
}

// ==================== 简历采集模块 ====================

export type ResumeSource = 'boss' | 'zhilian' | 'liepin' | '51job' | 'upload' | 'email' | 'api';

export interface Resume {
  id: string;
  source: ResumeSource;
  sourceId?: string;
  name: string;
  email?: string;
  phone?: string;
  gender?: string;
  age?: number;
  location?: string;
  education: Education[];
  workExperience: WorkExperience[];
  projects?: Project[];
  skills: Skill[];
  certifications?: Certification[];
  selfEvaluation?: string;
  expectedSalary?: { min: number; max: number };
  expectedLocation?: string;
  rawContent?: string;
  parsedData?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  status: ResumeStatus;
}

export type ResumeStatus = 'new' | 'parsed' | 'scored' | 'reviewed' | 'archived';

export interface Education {
  id: string;
  school: string;
  major: string;
  degree: string;
  startDate: string;
  endDate: string;
  isFullTime: boolean;
}

export interface WorkExperience {
  id: string;
  company: string;
  position: string;
  department?: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  description: string;
  achievements?: string[];
}

export interface Project {
  id: string;
  name: string;
  role: string;
  startDate: string;
  endDate: string;
  description: string;
  technologies?: string[];
  url?: string;
}

export interface Skill {
  name: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'expert';
  years?: number;
}

export interface Certification {
  name: string;
  issuer: string;
  date: string;
  expiryDate?: string;
}

export interface ResumeImportConfig {
  id: string;
  name: string;
  source: ResumeSource;
  config: Record<string, any>;
  isActive: boolean;
  lastSyncAt?: string;
}

// ==================== 简历评分模块 ====================

export type ScreeningConclusion = 'pass' | 'pending' | 'reject';

export interface RedFlag {
  level: 'fatal' | 'major' | 'minor';
  content: string;
}

export interface ResumeScore {
  id: string;
  resumeId: string;
  jdId?: string;
  overallScore: number;
  dimensionScores: DimensionScore[];
  aiAnalysis?: AIAnalysis;
  conclusion?: ScreeningConclusion;
  conclusionReason?: string;
  redFlags?: RedFlag[];
  highlights?: string[];
  createdAt: string;
}

export interface DimensionScore {
  dimension: ScoreDimension;
  score: number;
  weight: number;
  details: string;
  matchedItems?: string[];
  missedItems?: string[];
}

export type ScoreDimension = 
  | 'education' 
  | 'workExperience' 
  | 'skills' 
  | 'projectExperience' 
  | 'certifications' 
  | 'stability' 
  | 'potential';

export interface AIAnalysis {
  summary: string;
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  matchReason?: string;
  riskFactors?: string[];
  interviewSuggestions?: string[];
}

/** JD 筛选标准卡片（来自 /api/ai-parse-jd） */
export interface JDScreeningCriteria {
  mustHave: string[];
  niceToHave: string[];
  dealBreakers: string[];
  keySkills: string[];
  experienceYears: number | null;
  educationLevel: string | null;
  summary: string;
}

export interface ScoringRule {
  id: string;
  name: string;
  dimension: ScoreDimension;
  rules: RuleItem[];
  weight: number;
  isActive: boolean;
}

export interface RuleItem {
  condition: string;
  operator: 'eq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'regex';
  value: any;
  score: number;
}

// ==================== 系统模块 ====================

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  createdAt: string;
}

export type UserRole = 'admin' | 'hr' | 'manager' | 'viewer';

export interface DashboardStats {
  totalResumes: number;
  newResumesToday: number;
  pendingReview: number;
  averageScore: number;
  topSkills: { name: string; count: number }[];
  sourceDistribution: { source: ResumeSource; count: number }[];
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// ==================== 爬虫模块 ====================

export interface CrawlerTask {
  id: string;
  source: ResumeSource;
  status: 'pending' | 'running' | 'completed' | 'failed';
  config: CrawlerConfig;
  progress: {
    total: number;
    processed: number;
    succeeded: number;
    failed: number;
  };
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface CrawlerConfig {
  keywords?: string[];
  locations?: string[];
  experienceRange?: { min: number; max: number };
  educationLevel?: string[];
  salaryRange?: { min: number; max: number };
  maxPages?: number;
  filters?: Record<string, any>;
}

// 系统设置页面 - 用户管理 & 角色管理

import { useState, useEffect } from 'react';
import {
  Settings,
  Users,
  Shield,
  Plus,
  Edit3,
  Trash2,
  Search,
  UserPlus,
  MoreHorizontal,
  Mail,
  Phone,
  Building2,
  CheckCircle2,
  XCircle,
  Clock,
  Lock,
  Brain,
  Wifi,
  WifiOff,
  Server,
  Cloud,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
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
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { getAIConfig, saveAIConfig, testAIConnection, type AIConfig, type AITestResult } from '@/services/resumeLibraryDB';

// ---- 类型 ----

interface Role {
  id: string;
  name: string;
  label: string;
  description: string;
  permissions: string[];
  is_system: number;
  created_at: string;
  updated_at: string;
}

interface User {
  id: string;
  username: string;
  name: string;
  email: string;
  phone: string;
  roleId: string;
  roleName: string;
  department: string;
  status: string;
  avatar: string;
  lastLogin: string;
  createdAt: string;
  updatedAt: string;
}

const API_BASE = 'http://localhost:3001/api';

// ---- API 辅助 ----

async function apiGet<T>(path: string): Promise<T[]> {
  try {
    const res = await fetch(`${API_BASE}${path}`);
    const json = await res.json();
    return json.success ? json.data : [];
  } catch { return []; }
}

async function apiPost(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function apiPut(path: string, body: Record<string, unknown>) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function apiDelete(path: string) {
  const res = await fetch(`${API_BASE}${path}`, { method: 'DELETE' });
  return res.json();
}

// ---- 权限名称映射 ----

const permissionLabels: Record<string, string> = {
  all: '全部权限',
  'resume:read': '查看简历',
  'resume:write': '编辑简历',
  'jd:read': '查看JD',
  'jd:write': '编辑JD',
  'score:read': '查看评分',
  'score:write': '执行评分',
  'user:read': '查看用户',
  'user:write': '管理用户',
  'role:read': '查看角色',
  'role:write': '管理角色',
};

const allPermissions = Object.keys(permissionLabels).filter(k => k !== 'all');

function getPermissionLabel(key: string) {
  return permissionLabels[key] || key;
}

function statusBadge(status: string) {
  if (status === 'active') return <Badge className="bg-green-100 text-green-700 border-green-200">正常</Badge>;
  if (status === 'disabled') return <Badge className="bg-gray-100 text-gray-600 border-gray-200">已禁用</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

// ============================================================
// 主组件
// ============================================================

export function SystemSettings() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('users');

  // ---- 用户状态 ----
  const [users, setUsers] = useState<User[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [userForm, setUserForm] = useState({ username: '', name: '', email: '', phone: '', roleId: 'role_hr', department: '', status: 'active' });

  // ---- 角色状态 ----
  const [roles, setRoles] = useState<Role[]>([]);
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [roleForm, setRoleForm] = useState({ name: '', label: '', description: '', permissions: [] as string[] });

  // ---- AI 解析配置 ----
  const [aiConfig, setAiConfig] = useState<AIConfig>({ engine: 'ollama', ollamaUrl: 'http://localhost:11434', ollamaModel: 'qwen3:4b', cloudUrl: 'https://api.siliconflow.cn/v1', cloudModel: 'Qwen/Qwen3-8B', cloudApiKey: '', jdModel: '', scoreModel: '' });
  const [aiTestResult, setAiTestResult] = useState<AITestResult | null>(null);
  const [aiTesting, setAiTesting] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);

  // ---- 加载数据 ----

  async function loadUsers() {
    const data = await apiGet<User>('/users');
    setUsers(data);
  }

  async function loadRoles() {
    const data = await apiGet<Role>('/roles');
    // 解析 permissions 字段
    setRoles(data.map(r => ({ ...r, permissions: typeof r.permissions === 'string' ? JSON.parse(r.permissions) : r.permissions })));
  }

  useEffect(() => {
    loadUsers();
    loadRoles();
    getAIConfig().then(cfg => {
      if (cfg && Object.keys(cfg).length > 0) {
        setAiConfig(prev => ({ ...prev, ...cfg }));
      }
    });
  }, []);

  // ---- 用户操作 ----

  const filteredUsers = users.filter(u => {
    if (!userSearch) return true;
    const q = userSearch.toLowerCase();
    return u.name?.toLowerCase().includes(q) || u.username?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q) || u.department?.toLowerCase().includes(q);
  });

  function openAddUser() {
    setEditingUser(null);
    setUserForm({ username: '', name: '', email: '', phone: '', roleId: 'role_hr', department: '', status: 'active' });
    setUserDialogOpen(true);
  }

  function openEditUser(user: User) {
    setEditingUser(user);
    setUserForm({
      username: user.username,
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      roleId: user.roleId || 'role_hr',
      department: user.department || '',
      status: user.status || 'active',
    });
    setUserDialogOpen(true);
  }

  async function saveUser() {
    if (!userForm.username.trim()) {
      toast({ title: '请输入用户名', variant: 'destructive' });
      return;
    }
    try {
      if (editingUser) {
        await apiPut(`/users/${editingUser.id}`, userForm);
        toast({ title: '用户已更新' });
      } else {
        await apiPost('/users', userForm);
        toast({ title: '用户已创建' });
      }
      setUserDialogOpen(false);
      loadUsers();
    } catch (e) {
      toast({ title: '操作失败', description: String(e), variant: 'destructive' });
    }
  }

  async function deleteUser(id: string) {
    const result = await apiDelete(`/users/${id}`);
    if (result.success) {
      toast({ title: '用户已删除' });
      loadUsers();
    } else {
      toast({ title: result.error || '删除失败', variant: 'destructive' });
    }
  }

  // ---- 角色操作 ----

  function openAddRole() {
    setEditingRole(null);
    setRoleForm({ name: '', label: '', description: '', permissions: [] });
    setRoleDialogOpen(true);
  }

  function openEditRole(role: Role) {
    setEditingRole(role);
    setRoleForm({
      name: role.name,
      label: role.label || '',
      description: role.description || '',
      permissions: role.permissions || [],
    });
    setRoleDialogOpen(true);
  }

  async function saveRole() {
    if (!roleForm.name.trim()) {
      toast({ title: '请输入角色标识', variant: 'destructive' });
      return;
    }
    try {
      if (editingRole) {
        await apiPut(`/roles/${editingRole.id}`, roleForm);
        toast({ title: '角色已更新' });
      } else {
        await apiPost('/roles', roleForm);
        toast({ title: '角色已创建' });
      }
      setRoleDialogOpen(false);
      loadRoles();
    } catch (e) {
      toast({ title: '操作失败', description: String(e), variant: 'destructive' });
    }
  }

  async function deleteRole(id: string) {
    const result = await apiDelete(`/roles/${id}`);
    if (result.success) {
      toast({ title: '角色已删除' });
      loadRoles();
    } else {
      toast({ title: result.error || '删除失败', variant: 'destructive' });
    }
  }

  function togglePermission(perm: string) {
    setRoleForm(prev => ({
      ...prev,
      permissions: prev.permissions.includes(perm)
        ? prev.permissions.filter(p => p !== perm)
        : [...prev.permissions, perm],
    }));
  }

  // ============================================================
  // 渲染
  // ============================================================

  return (
    <div className="space-y-6">
      {/* 页头 */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
          <Settings className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">系统设置</h1>
          <p className="text-sm text-muted-foreground">管理平台用户和角色权限</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" />
            用户管理
          </TabsTrigger>
          <TabsTrigger value="roles" className="gap-2">
            <Shield className="h-4 w-4" />
            角色管理
          </TabsTrigger>
          <TabsTrigger value="ai" className="gap-2">
            <Brain className="h-4 w-4" />
            AI 解析
          </TabsTrigger>
        </TabsList>

        {/* ==================== 用户管理 ==================== */}
        <TabsContent value="users" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <CardTitle className="text-base">用户列表</CardTitle>
              <div className="flex items-center gap-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="搜索用户..."
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    className="pl-9 w-56 h-9"
                  />
                </div>
                <Button size="sm" onClick={openAddUser} className="gap-1.5">
                  <UserPlus className="h-4 w-4" />
                  添加用户
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12">头像</TableHead>
                    <TableHead>用户名</TableHead>
                    <TableHead>姓名</TableHead>
                    <TableHead>邮箱</TableHead>
                    <TableHead>手机号</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>部门</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>最后登录</TableHead>
                    <TableHead className="w-12">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredUsers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-10 text-muted-foreground">
                        {userSearch ? '没有匹配的用户' : '暂无用户数据'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredUsers.map(user => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/30 to-primary/60 flex items-center justify-center text-xs font-bold text-primary">
                            {(user.name || user.username || '?')[0].toUpperCase()}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{user.username}</TableCell>
                        <TableCell>{user.name || '-'}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {user.email ? (
                            <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{user.email}</span>
                          ) : '-'}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {user.phone ? (
                            <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{user.phone}</span>
                          ) : '-'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{user.roleName}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {user.department ? (
                            <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{user.department}</span>
                          ) : '-'}
                        </TableCell>
                        <TableCell>{statusBadge(user.status)}</TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {user.lastLogin ? (
                            <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{new Date(user.lastLogin).toLocaleDateString()}</span>
                          ) : '从未登录'}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditUser(user)}>
                                <Edit3 className="h-4 w-4 mr-2" /> 编辑
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => deleteUser(user.id)}
                                disabled={user.id === 'user_admin'}
                              >
                                <Trash2 className="h-4 w-4 mr-2" /> 删除
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ==================== 角色管理 ==================== */}
        <TabsContent value="roles" className="mt-4">
          <div className="flex justify-end mb-4">
            <Button size="sm" onClick={openAddRole} className="gap-1.5">
              <Plus className="h-4 w-4" />
              添加角色
            </Button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {roles.map(role => (
              <Card key={role.id} className="relative">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Shield className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <CardTitle className="text-base">{role.label || role.name}</CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          标识: {role.name}
                          {role.is_system ? <span className="ml-2 text-orange-500">系统内置</span> : null}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditRole(role)}>
                        <Edit3 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive"
                        onClick={() => deleteRole(role.id)}
                        disabled={!!role.is_system}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {role.description && (
                    <p className="text-sm text-muted-foreground mb-3">{role.description}</p>
                  )}
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-2">权限列表</p>
                    <div className="flex flex-wrap gap-1.5">
                      {role.permissions.includes('all') ? (
                        <Badge className="bg-primary/10 text-primary border-primary/20">
                          <Lock className="h-3 w-3 mr-1" />
                          全部权限
                        </Badge>
                      ) : (
                        role.permissions.map(perm => (
                          <Badge key={perm} variant="outline" className="text-xs">
                            {getPermissionLabel(perm)}
                          </Badge>
                        ))
                      )}
                      {role.permissions.length === 0 && !role.permissions.includes('all') && (
                        <span className="text-xs text-muted-foreground">无权限</span>
                      )}
                    </div>
                  </div>
                  <Separator className="my-3" />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>创建于 {new Date(role.created_at).toLocaleDateString()}</span>
                    <span>用户数: {users.filter(u => u.roleId === role.id).length}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* ==================== AI 解析配置 ==================== */}
        <TabsContent value="ai" className="mt-4">
          <div className="grid gap-6 max-w-2xl">
            {/* 引擎选择 */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Brain className="h-5 w-5 text-purple-500" />
                  解析引擎
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  选择用于简历解析的 AI 引擎。Ollama 为本地部署（免费，隐私安全），云端 API 速度快但需联网和 API Key。
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <button
                    onClick={() => setAiConfig(prev => ({ ...prev, engine: 'ollama' }))}
                    className={`flex flex-col items-start gap-2 p-4 rounded-lg border-2 transition-all ${
                      aiConfig.engine === 'ollama'
                        ? 'border-purple-500 bg-purple-50'
                        : 'border-border hover:border-purple-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Server className="h-5 w-5 text-purple-500" />
                      <span className="font-medium">Ollama 本地</span>
                    </div>
                    <span className="text-xs text-muted-foreground">免费 · 隐私安全 · 速度较慢</span>
                  </button>
                  <button
                    onClick={() => setAiConfig(prev => ({ ...prev, engine: 'cloud' }))}
                    className={`flex flex-col items-start gap-2 p-4 rounded-lg border-2 transition-all ${
                      aiConfig.engine === 'cloud'
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-border hover:border-blue-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Cloud className="h-5 w-5 text-blue-500" />
                      <span className="font-medium">云端 API</span>
                    </div>
                    <span className="text-xs text-muted-foreground">快速 · 按量付费 · 需联网</span>
                  </button>
                </div>
              </CardContent>
            </Card>

            {/* Ollama 配置 */}
            {aiConfig.engine === 'ollama' && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Server className="h-5 w-5" />
                    Ollama 配置
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>服务地址</Label>
                      <Input
                        value={aiConfig.ollamaUrl || ''}
                        onChange={e => setAiConfig(prev => ({ ...prev, ollamaUrl: e.target.value }))}
                        placeholder="http://localhost:11434"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>模型名称</Label>
                      <Input
                        value={aiConfig.ollamaModel || ''}
                        onChange={e => setAiConfig(prev => ({ ...prev, ollamaModel: e.target.value }))}
                        placeholder="qwen3:4b"
                      />
                    </div>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-3 text-xs text-muted-foreground space-y-1">
                    <p>推荐模型（按显存需求排序）：</p>
                    <p>· qwen3:1.7b — 最小模型，CPU 也可运行</p>
                    <p>· qwen3:4b — 推荐入门模型，4GB 显存</p>
                    <p>· qwen3:8b — 更精准，8GB 显存</p>
                    <p className="pt-1">安装方式：先装 Ollama（ollama.com），然后运行 ollama pull qwen3:4b</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 云端 API 配置 */}
            {aiConfig.engine === 'cloud' && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Cloud className="h-5 w-5" />
                    云端 API 配置
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>API 地址</Label>
                    <Input
                      value={aiConfig.cloudUrl || ''}
                      onChange={e => setAiConfig(prev => ({ ...prev, cloudUrl: e.target.value }))}
                      placeholder="https://api.siliconflow.cn/v1"
                    />
                    <p className="text-xs text-muted-foreground">
                      支持 OpenAI 兼容格式的 API：硅基流动、阿里百炼、DeepSeek 等
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>模型</Label>
                    <Input
                      value={aiConfig.cloudModel || ''}
                      onChange={e => setAiConfig(prev => ({ ...prev, cloudModel: e.target.value }))}
                      placeholder="Qwen/Qwen3-8B"
                    />
                    <p className="text-xs text-muted-foreground">
                      硅基流动推荐：Qwen/Qwen3-8B（免费额度）| 阿里百炼推荐：qwen-plus
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>API Key</Label>
                    <Input
                      type="password"
                      value={aiConfig.cloudApiKey || ''}
                      onChange={e => setAiConfig(prev => ({ ...prev, cloudApiKey: e.target.value }))}
                      placeholder="sk-..."
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>JD 生成模型（可选）</Label>
                    <Input
                      value={aiConfig.jdModel || ''}
                      onChange={e => setAiConfig(prev => ({ ...prev, jdModel: e.target.value }))}
                      placeholder="留空则使用上方模型"
                    />
                    <p className="text-xs text-muted-foreground">
                      JD 生成可用更轻量模型加速，如 qwen-plus；留空则与上方模型一致
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>评分模型（可选）</Label>
                    <Input
                      value={aiConfig.scoreModel || ''}
                      onChange={e => setAiConfig(prev => ({ ...prev, scoreModel: e.target.value }))}
                      placeholder="留空则使用上方模型"
                    />
                    <p className="text-xs text-muted-foreground">
                      评分可用更快模型降低延迟，如 deepseek-chat；留空则与上方模型一致
                    </p>
                  </div>
                  <div className="bg-muted/50 rounded-lg p-3 text-xs text-muted-foreground space-y-1">
                    <p>推荐服务商：</p>
                    <p>· 硅基流动（siliconflow.cn）— 注册送免费额度，API 地址 https://api.siliconflow.cn/v1</p>
                    <p>· 阿里百炼（dashscope.aliyuncs.com）— API 地址 https://dashscope.aliyuncs.com/compatible-mode/v1</p>
                    <p>· DeepSeek（platform.deepseek.com）— API 地址 https://api.deepseek.com/v1</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 测试连接 & 保存 */}
            <Card>
              <CardContent className="pt-6 space-y-4">
                {aiTestResult && (
                  <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${
                    aiTestResult.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                  }`}>
                    {aiTestResult.ok ? <Wifi className="h-4 w-4 mt-0.5 shrink-0" /> : <WifiOff className="h-4 w-4 mt-0.5 shrink-0" />}
                    <div>
                      <p className="font-medium">{aiTestResult.ok ? '连接成功' : '连接失败'}</p>
                      <p className="text-xs mt-0.5">{aiTestResult.message}</p>
                      {aiTestResult.models && aiTestResult.models.length > 0 && (
                        <p className="text-xs mt-1">已安装模型：{aiTestResult.models.slice(0, 5).join(', ')}{aiTestResult.models.length > 5 ? '...' : ''}</p>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    onClick={async () => {
                      setAiTesting(true);
                      setAiTestResult(null);
                      try {
                        const result = await testAIConnection(aiConfig);
                        setAiTestResult(result);
                      } catch (e) {
                        setAiTestResult({ ok: false, message: String(e) });
                      }
                      setAiTesting(false);
                    }}
                    disabled={aiTesting}
                  >
                    {aiTesting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Wifi className="h-4 w-4 mr-2" />}
                    测试连接
                  </Button>
                  <Button
                    onClick={async () => {
                      setAiSaving(true);
                      try {
                        const ok = await saveAIConfig(aiConfig);
                        if (ok) {
                          toast({ title: 'AI 配置已保存' });
                        } else {
                          toast({ title: '保存失败', variant: 'destructive' });
                        }
                      } catch (e) {
                        toast({ title: '保存失败', description: String(e), variant: 'destructive' });
                      }
                      setAiSaving(false);
                    }}
                    disabled={aiSaving}
                  >
                    {aiSaving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Settings className="h-4 w-4 mr-2" />}
                    保存配置
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {/* ==================== 用户编辑弹窗 ==================== */}
      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingUser ? '编辑用户' : '添加用户'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>用户名 *</Label>
                <Input
                  value={userForm.username}
                  onChange={e => setUserForm(prev => ({ ...prev, username: e.target.value }))}
                  placeholder="输入用户名"
                  disabled={!!editingUser}
                />
              </div>
              <div className="space-y-2">
                <Label>姓名</Label>
                <Input
                  value={userForm.name}
                  onChange={e => setUserForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="输入姓名"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>邮箱</Label>
                <Input
                  type="email"
                  value={userForm.email}
                  onChange={e => setUserForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="user@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label>手机号</Label>
                <Input
                  value={userForm.phone}
                  onChange={e => setUserForm(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="13800138000"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>角色</Label>
                <Select value={userForm.roleId} onValueChange={v => setUserForm(prev => ({ ...prev, roleId: v }))}>
                  <SelectTrigger>
                    <SelectValue placeholder="选择角色" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map(role => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.label || role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>部门</Label>
                <Input
                  value={userForm.department}
                  onChange={e => setUserForm(prev => ({ ...prev, department: e.target.value }))}
                  placeholder="输入部门"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>状态</Label>
              <Select value={userForm.status} onValueChange={v => setUserForm(prev => ({ ...prev, status: v }))}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">
                    <span className="flex items-center gap-2"><CheckCircle2 className="h-3 w-3 text-green-500" />正常</span>
                  </SelectItem>
                  <SelectItem value="disabled">
                    <span className="flex items-center gap-2"><XCircle className="h-3 w-3 text-gray-400" />已禁用</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUserDialogOpen(false)}>取消</Button>
            <Button onClick={saveUser}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ==================== 角色编辑弹窗 ==================== */}
      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingRole ? '编辑角色' : '添加角色'}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>角色标识 *</Label>
                <Input
                  value={roleForm.name}
                  onChange={e => setRoleForm(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="例如: hr_manager"
                  disabled={!!editingRole?.is_system}
                />
              </div>
              <div className="space-y-2">
                <Label>显示名称</Label>
                <Input
                  value={roleForm.label}
                  onChange={e => setRoleForm(prev => ({ ...prev, label: e.target.value }))}
                  placeholder="例如: HR经理"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>描述</Label>
              <Textarea
                value={roleForm.description}
                onChange={e => setRoleForm(prev => ({ ...prev, description: e.target.value }))}
                placeholder="角色描述..."
                rows={2}
              />
            </div>
            <div className="space-y-2">
              <Label>权限</Label>
              <div className="grid grid-cols-2 gap-2 border rounded-lg p-3">
                {allPermissions.map(perm => (
                  <label key={perm} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={roleForm.permissions.includes(perm)}
                      onChange={() => togglePermission(perm)}
                      className="rounded"
                    />
                    {getPermissionLabel(perm)}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleDialogOpen(false)}>取消</Button>
            <Button onClick={saveRole}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  FileText,
  Download,
  Star,
  Users,
  Settings,
  Menu,
  X,
  Bot,
  ChevronRight,
  Bell,
  Search,
  LogOut
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Dashboard } from '@/sections/Dashboard';
import { JDGenerator } from '@/sections/JDGenerator';
import { ResumeCollector } from '@/sections/ResumeCollector';
import { ResumeScorer } from '@/sections/ResumeScorer';
import { ResumeLibrary } from '@/sections/ResumeLibrary';
import { SystemSettings } from '@/sections/SystemSettings';
import { Login } from '@/sections/Login';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { initLibraryDB } from '@/services/resumeLibraryDB';
import {
  isAuthenticated,
  getAuthUser,
  setOnUnauthorized,
  logout as doLogout,
} from '@/services/api';
import { usePersistedState } from '@/hooks/usePersistedState';

type Page = 'dashboard' | 'jd' | 'collect' | 'score' | 'library' | 'settings';

interface NavItem {
  id: Page;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

const navItems: NavItem[] = [
  {
    id: 'dashboard',
    label: '数据仪表盘',
    icon: <LayoutDashboard className="h-5 w-5" />,
  },
  {
    id: 'jd',
    label: 'JD生成',
    icon: <FileText className="h-5 w-5" />,
  },
  {
    id: 'collect',
    label: '简历采集',
    icon: <Download className="h-5 w-5" />,
  },
  {
    id: 'score',
    label: 'AI评分',
    icon: <Star className="h-5 w-5" />,
  },
  {
    id: 'library',
    label: '简历库',
    icon: <Users className="h-5 w-5" />,
  },
];

export default function App() {
  const [authed, setAuthed] = useState(isAuthenticated());
  const [currentPage, setCurrentPage] = usePersistedState<Page>('currentPage', 'score');
  const [sidebarOpen, setSidebarOpen] = usePersistedState('sidebarOpen', true);

  const handleLogin = useCallback(() => {
    setAuthed(true);
  }, []);

  const handleLogout = useCallback(() => {
    doLogout();
    setAuthed(false);
  }, []);

  // 401 时自动跳转登录（api.ts 和 authFetch 两种来源）
  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthed(false);
    });
    const handler = () => setAuthed(false);
    window.addEventListener('auth:unauthorized', handler);
    return () => window.removeEventListener('auth:unauthorized', handler);
  }, []);

  // 初始化简历库数据库
  useEffect(() => {
    if (authed) initLibraryDB();
  }, [authed]);

  // ── 未登录 → 显示登录页 ──
  if (!authed) {
    return <Login onLogin={handleLogin} />;
  }

  const user = getAuthUser();

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard onNavigate={setCurrentPage} currentPage={currentPage} />;
      case 'jd': return <JDGenerator />;
      case 'collect': return <ResumeCollector />;
      case 'score': return <ResumeScorer />;
      case 'library': return <ResumeLibrary />;
      case 'settings': return <SystemSettings />;
      default: return <Dashboard currentPage={currentPage} />;
    }
  };

  const currentNav = currentPage === 'settings'
    ? { id: 'settings' as Page, label: '系统设置', icon: <Settings className="h-5 w-5" /> }
    : navItems.find(n => n.id === currentPage);

  return (
    <div className="min-h-screen bg-background flex">
      {/* ── 侧边栏 ── */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-0 overflow-hidden'
        } transition-all duration-300 bg-card border-r flex flex-col shrink-0`}
      >
        {/* Logo */}
        <div className="h-16 px-6 flex items-center gap-3 border-b">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center">
            <Bot className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <p className="font-bold text-sm leading-tight">HR智能体</p>
            <p className="text-xs text-muted-foreground">多源简历管理平台</p>
          </div>
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          <p className="text-xs font-semibold text-muted-foreground px-3 mb-2 uppercase tracking-wider">
            主要功能
          </p>
          {navItems.map(item => (
            <button
              key={item.id}
              onClick={() => setCurrentPage(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                currentPage === item.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-accent'
              }`}
            >
              {item.icon}
              <span className="flex-1 text-left">{item.label}</span>
              {item.badge && (
                <Badge
                  variant={currentPage === item.id ? 'secondary' : 'default'}
                  className={`text-xs px-1.5 py-0 ${
                    currentPage === item.id
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-blue-500 text-white'
                  }`}
                >
                  {item.badge}
                </Badge>
              )}
              {currentPage === item.id && (
                <ChevronRight className="h-4 w-4 opacity-70" />
              )}
            </button>
          ))}

          <Separator className="my-3" />
          <p className="text-xs font-semibold text-muted-foreground px-3 mb-2 uppercase tracking-wider">
            系统
          </p>
          <button
            onClick={() => setCurrentPage('settings')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              currentPage === 'settings'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent'
            }`}
          >
            <Settings className="h-5 w-5" />
            <span className="flex-1 text-left">系统设置</span>
            {currentPage === 'settings' && <ChevronRight className="h-4 w-4 opacity-70" />}
          </button>
        </nav>

        {/* 底部用户信息 + 退出 */}
        <div className="px-4 py-3 border-t">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary/30 to-primary/60 flex items-center justify-center shrink-0">
              <span className="text-[10px] font-bold text-primary">
                {user?.name?.charAt(0) || 'U'}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate">{user?.name || '用户'}</p>
              <p className="text-[10px] text-muted-foreground truncate">{user?.roleName || ''}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-xs text-muted-foreground hover:text-red-500"
            onClick={handleLogout}
          >
            <LogOut className="h-3.5 w-3.5 mr-1.5" />
            退出登录
          </Button>
        </div>
      </aside>

      {/* ── 主内容区 ── */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 顶栏 */}
        <header className="h-16 px-6 border-b bg-card flex items-center gap-4 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>

          {/* 面包屑 */}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">HR智能体</span>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
            <span className="font-medium">{currentNav?.label}</span>
          </div>

          <div className="flex-1" />

          {/* 顶栏右侧 */}
          <div className="flex items-center gap-3">
            <div className="relative hidden md:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="全局搜索..."
                className="pl-9 w-52 h-9 text-sm"
              />
            </div>
            <Button variant="ghost" size="icon" className="relative">
              <Bell className="h-5 w-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full" />
            </Button>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary/30 to-primary/60 flex items-center justify-center">
              <span className="text-xs font-bold text-primary">
                {user?.name?.charAt(0) || 'U'}
              </span>
            </div>
          </div>
        </header>

        {/* 页面内容 */}
        <main className="flex-1 overflow-auto">
          <div className="max-w-7xl mx-auto p-6">
            <ErrorBoundary>
              {renderPage()}
            </ErrorBoundary>
          </div>
        </main>
      </div>
    </div>
  );
}

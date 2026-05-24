import React from 'react';
import {
  Settings, Users, ClipboardList, Archive, LayoutDashboard, LogOut,
  ListTodo, ShieldAlert, UserCog, Trophy, MonitorPlay, CalendarCheck,
  BarChart2, Layers, X, Bell, BellOff, BellRing,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../utils';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { usePushNotifications } from '../hooks/usePushNotifications';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

function PushButton({ compact = false }: { compact?: boolean }) {
  const { status, subscribe, unsubscribe, sendTest } = usePushNotifications();

  if (status === 'unsupported') return null;

  if (status === 'subscribed') {
    return (
      <div className={cn('flex items-center gap-2', compact ? 'justify-center' : '')}>
        <button
          onClick={unsubscribe}
          title="إيقاف الإشعارات"
          className={cn(
            'flex items-center gap-2 rounded-xl text-emerald-400 hover:bg-emerald-500/10 transition-all',
            compact ? 'p-2' : 'px-3 py-2 text-xs font-medium'
          )}
        >
          <BellRing size={16} />
          {!compact && <span>الإشعارات مفعّلة</span>}
        </button>
        {!compact && (
          <button
            onClick={sendTest}
            title="اختبار إشعار"
            className="px-2 py-1 rounded-lg text-xs text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-all"
          >
            اختبار
          </button>
        )}
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <button
        disabled
        title="الإشعارات محظورة من المتصفح"
        className={cn(
          'flex items-center gap-2 rounded-xl text-zinc-600 cursor-not-allowed',
          compact ? 'p-2' : 'px-3 py-2 text-xs font-medium'
        )}
      >
        <BellOff size={16} />
        {!compact && <span>الإشعارات محظورة</span>}
      </button>
    );
  }

  return (
    <button
      onClick={subscribe}
      disabled={status === 'loading'}
      title="تفعيل الإشعارات"
      className={cn(
        'flex items-center gap-2 rounded-xl text-zinc-400 hover:bg-white/5 hover:text-zinc-200 transition-all',
        compact ? 'p-2' : 'px-3 py-2 text-xs font-medium',
        status === 'loading' && 'opacity-60 cursor-wait'
      )}
    >
      <Bell size={16} />
      {!compact && <span>{status === 'loading' ? 'جارٍ التفعيل…' : 'تفعيل الإشعارات'}</span>}
    </button>
  );
}

export { PushButton };

export default function Sidebar({ activeTab, setActiveTab, isOpen, setIsOpen }: SidebarProps) {
  const { user, logout, isAdmin, hasPermission } = useAuth();
  const { settings } = useData();

  const close = () => setIsOpen(false);
  const navigate = (tab: string) => {
    setActiveTab(tab);
    close();
  };

  const menuItems = [
    { id: 'dashboard',        label: 'الداش بورد',                   icon: LayoutDashboard, permKey: 'dashboard',        color: 'emerald' },
    { id: 'assignment',       label: 'توزيع المهام',                  icon: ListTodo,        permKey: 'assignment',        color: 'emerald' },
    { id: 'task-templates',   label: 'قوالب المهام اليومية',          icon: ListTodo,        permKey: 'assignment',        color: 'emerald' },
    { id: 'session',          label: 'تسجيل جلسة',                   icon: ClipboardList,   permKey: 'session',           color: 'emerald' },
    { id: 'employees',        label: 'الموظفين والبروفايلات',         icon: Users,           permKey: 'employees',         color: 'emerald' },
    { id: 'mistakes',         label: 'خزنة الأخطاء (QC)',            icon: ShieldAlert,     permKey: 'mistakes',          color: 'emerald' },
    { id: 'employee-of-month',label: 'موظف الشهر',                   icon: Trophy,          permKey: 'employee-of-month', color: 'emerald' },
    { id: 'archive',          label: 'الأرشيف',                       icon: Archive,         permKey: 'archive',           color: 'emerald' },
    { id: 'settings',         label: 'إدارة البيانات والنسخ الاحتياطي', icon: Settings,     permKey: 'settings',          color: 'emerald' },
  ];

  const adminItems = [
    { id: 'attendance',        label: 'الحضور والالتزام',         icon: CalendarCheck, color: 'blue'   },
    { id: 'attendance-report', label: 'تقرير الحضور الشهري',      icon: BarChart2,     color: 'blue'   },
    { id: 'monitor',           label: 'مراقبة مباشرة',            icon: MonitorPlay,   color: 'yellow', pulse: true },
    { id: 'post-sessions',     label: 'متابعة جلسات البوستات',    icon: Layers,        color: 'orange' },
    { id: 'users',             label: 'إدارة المستخدمين',          icon: UserCog,       color: 'purple' },
  ];

  const colorMap: Record<string, string> = {
    emerald: 'bg-emerald-600/10 text-emerald-500 border-emerald-500/20',
    blue:    'bg-blue-600/10 text-blue-400 border-blue-500/20',
    yellow:  'bg-yellow-600/10 text-yellow-400 border-yellow-500/20',
    orange:  'bg-orange-600/10 text-orange-400 border-orange-500/20',
    purple:  'bg-purple-600/10 text-purple-400 border-purple-500/20',
  };

  const iconColorMap: Record<string, string> = {
    emerald: 'text-emerald-500',
    blue:    'text-blue-400',
    yellow:  'text-yellow-400',
    orange:  'text-orange-400',
    purple:  'text-purple-400',
  };

  const visibleItems = menuItems.filter((item) => hasPermission(item.permKey));

  const appName = (settings as any)?.name || 'Dagga';

  return (
    <>
      {/* Mobile backdrop */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/70 z-40 lg:hidden"
            onClick={close}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 right-0 h-full w-[280px] bg-zinc-950 border-l border-zinc-800 z-50 flex flex-col',
          'transition-transform duration-300 ease-in-out',
          isOpen ? 'translate-x-0' : 'translate-x-full',
          'lg:translate-x-0',
        )}
      >
        {/* Header */}
        <div className="p-6 pb-4 border-b border-zinc-900 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Dagga"
              className="h-10 w-auto object-contain brightness-0 invert"
            />
            <div>
              <h1 className="text-xl font-bold text-emerald-400 tracking-tight">{appName}</h1>
              <p className="text-zinc-500 text-xs mt-0.5">لوحة التحكم الذكية</p>
            </div>
          </div>
          {/* Close on mobile */}
          <button
            onClick={close}
            className="lg:hidden p-2 rounded-xl text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
          {visibleItems.map((item) => (
            <button
              key={item.id}
              onClick={() => navigate(item.id)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group text-sm',
                activeTab === item.id
                  ? cn('border', colorMap[item.color])
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
              )}
            >
              <item.icon
                size={18}
                className={cn(
                  'shrink-0 transition-transform group-hover:scale-110',
                  activeTab === item.id ? iconColorMap[item.color] : 'text-zinc-500',
                )}
              />
              <span className="font-medium">{item.label}</span>
            </button>
          ))}

          {isAdmin && (
            <>
              <div className="pt-3 pb-1 px-3">
                <p className="text-[10px] font-semibold text-zinc-600 uppercase tracking-widest">
                  إدارة
                </p>
              </div>
              {adminItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all group text-sm',
                    activeTab === item.id
                      ? cn('border', colorMap[item.color])
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
                  )}
                >
                  <item.icon
                    size={18}
                    className={cn(
                      'shrink-0 transition-transform group-hover:scale-110',
                      activeTab === item.id ? iconColorMap[item.color] : 'text-zinc-500',
                    )}
                  />
                  <span className="font-medium">{item.label}</span>
                  {(item as any).pulse && activeTab !== item.id && (
                    <span className="mr-auto w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
                  )}
                </button>
              ))}
            </>
          )}
        </nav>

        {/* Footer */}
        <div className="px-4 pb-4 pt-3 border-t border-zinc-900 space-y-2">
          <PushButton />
          <div className="flex items-center gap-3 px-3 py-2">
            <div
              className={cn(
                'w-9 h-9 rounded-full flex items-center justify-center font-bold text-white shrink-0',
                isAdmin ? 'bg-emerald-600' : 'bg-zinc-700',
              )}
            >
              {user?.display_name?.charAt(0) || '?'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-zinc-100 truncate">{user?.display_name}</p>
              <p className="text-xs text-zinc-500">{isAdmin ? 'مدير النظام' : 'موظف'}</p>
            </div>
          </div>
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition-all text-sm"
          >
            <LogOut size={16} />
            <span className="font-medium">تسجيل الخروج</span>
          </button>
        </div>
      </aside>
    </>
  );
}

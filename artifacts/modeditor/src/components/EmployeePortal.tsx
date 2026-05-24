import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { User, ClipboardList, LogOut, Menu, X, Zap, CalendarCheck, Flame } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';
import EmployeeMyProfile from './EmployeeMyProfile';
import EmployeeTasksPage from './EmployeeTasksPage';
import EmployeeAttendancePage from './EmployeeAttendancePage';
import EmployeeExcellencePage from './EmployeeExcellencePage';

type Tab = 'profile' | 'tasks' | 'attendance' | 'excellence';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'صباح الخير';
  if (h < 18) return 'مساء الخير';
  return 'مساء النور';
}

export default function EmployeePortal() {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>('tasks');
  const [menuOpen, setMenuOpen] = useState(false);

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: 'tasks',      label: 'متابعة المهام',      icon: <ClipboardList size={18} /> },
    { id: 'attendance', label: 'الحضور والالتزام',   icon: <CalendarCheck size={18} /> },
    { id: 'excellence', label: 'التميز',              icon: <Flame size={18} /> },
    { id: 'profile',    label: 'بياناتي',             icon: <User size={18} /> },
  ];

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-zinc-100 flex flex-col" dir="rtl">

      {/* ── Top Nav ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#0a0a0a]/80 backdrop-blur-xl">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center gap-4">

          {/* Logo */}
          <div className="flex items-center gap-2 mr-auto">
            <div className="w-8 h-8 rounded-xl bg-emerald-500 flex items-center justify-center">
              <Zap size={16} className="text-black" fill="black" />
            </div>
            <span className="font-black text-lg tracking-tight text-white">Dagga</span>
          </div>

          {/* Desktop tabs */}
          <nav className="hidden sm:flex items-center bg-white/5 rounded-2xl p-1 gap-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200",
                  activeTab === tab.id
                    ? "text-black"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                {activeTab === tab.id && (
                  <motion.span
                    layoutId="tab-pill"
                    className={cn(
                      "absolute inset-0 rounded-xl",
                      tab.id === 'excellence' ? "bg-yellow-400" : "bg-emerald-400"
                    )}
                    transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{tab.icon}</span>
                <span className="relative z-10">{tab.label}</span>
              </button>
            ))}
          </nav>

          {/* Avatar + logout */}
          <div className="relative">
            <button
              onClick={() => setMenuOpen(p => !p)}
              className="flex items-center gap-2.5 bg-white/5 hover:bg-white/10 rounded-2xl px-3 py-2 transition-all"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-bold text-black text-sm shadow-lg shadow-emerald-500/20">
                {user?.display_name?.charAt(0) || 'م'}
              </div>
              <span className="hidden sm:block text-sm font-medium text-zinc-300 max-w-[100px] truncate">
                {user?.display_name}
              </span>
            </button>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: -8 }}
                  transition={{ duration: 0.12 }}
                  className="absolute left-0 top-full mt-2 w-52 bg-zinc-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden z-50"
                >
                  <div className="p-3 border-b border-white/5">
                    <p className="text-xs text-zinc-500">مسجّل دخول كـ</p>
                    <p className="font-semibold text-sm mt-0.5 truncate">{user?.display_name}</p>
                  </div>
                  <div className="p-2">
                    <button
                      onClick={() => { setMenuOpen(false); logout(); }}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-red-400 hover:bg-red-500/10 transition-all text-sm font-medium"
                    >
                      <LogOut size={16} />
                      تسجيل الخروج
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Mobile menu button */}
          <button
            onClick={() => setMenuOpen(p => !p)}
            className="sm:hidden p-2 rounded-xl bg-white/5 hover:bg-white/10 transition-all"
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>

        {/* Mobile tabs */}
        <div className="sm:hidden flex border-t border-white/5 overflow-x-auto scrollbar-none">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setMenuOpen(false); }}
              className={cn(
                "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-medium transition-all border-b-2 min-w-[72px] whitespace-nowrap px-2",
                activeTab === tab.id
                  ? tab.id === 'excellence'
                    ? "border-yellow-400 text-yellow-400"
                    : "border-emerald-400 text-emerald-400"
                  : "border-transparent text-zinc-500 hover:text-zinc-300"
              )}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </header>

      {/* Backdrop for dropdown on mobile */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 sm:hidden" onClick={() => setMenuOpen(false)} />
      )}

      {/* ── Greeting strip ───────────────────────────────────────────────── */}
      <div className="border-b border-white/5 bg-gradient-to-l from-emerald-500/5 to-transparent">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-zinc-500 font-medium">
              {new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </p>
            <h1 className="text-2xl sm:text-3xl font-black mt-0.5">
              {getGreeting()}، <span className="text-emerald-400">{user?.display_name?.split(' ')[0]}</span> 👋
            </h1>
          </div>
          <div className="hidden sm:block">
            <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl px-4 py-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm text-emerald-400 font-medium">نشط الآن</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            {activeTab === 'profile'    && <EmployeeMyProfile />}
            {activeTab === 'tasks'      && <EmployeeTasksPage />}
            {activeTab === 'attendance' && <EmployeeAttendancePage />}
            {activeTab === 'excellence' && <EmployeeExcellencePage />}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

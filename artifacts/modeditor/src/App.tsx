import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import LoginPage from './components/LoginPage';
import Sidebar, { PushButton } from './components/Sidebar';
import SettingsPage from './components/SettingsPage';
import EmployeesPage from './components/EmployeesPage';
import SessionPage from './components/SessionPage';
import ArchivePage from './components/ArchivePage';
import Dashboard from './components/Dashboard';
import TaskAssignmentPage from './components/TaskAssignmentPage';
import MistakesPage from './components/MistakesPage';
import EmployeeProfilePage from './components/EmployeeProfilePage';
import UsersManagementPage from './components/UsersManagementPage';
import EmployeeOfMonthPage from './components/EmployeeOfMonthPage';
import EmployeePortal from './components/EmployeePortal';
import LiveMonitorPage from './components/LiveMonitorPage';
import AttendancePage from './components/AttendancePage';
import AttendanceReportPage from './components/AttendanceReportPage';
import TaskTemplatesPage from './components/TaskTemplatesPage';
import PostSessionsMonitorPage from './components/PostSessionsMonitorPage';
import { Menu, Zap } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

function AppContent() {
  const { user, hasPermission, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [archiveSearchTerm, setArchiveSearchTerm] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return <LoginPage />;
  if (user.role === 'employee') return <EmployeePortal />;

  const navigateToArchive = (term: string) => {
    setArchiveSearchTerm(term);
    setActiveTab('archive');
  };

  const navigateToProfile = (empId: string) => {
    setSelectedEmployeeId(empId);
    setActiveTab('profile');
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return hasPermission('dashboard') ? <Dashboard /> : <NoAccess />;
      case 'session':
        return hasPermission('session') ? <SessionPage /> : <NoAccess />;
      case 'employees':
        return hasPermission('employees')
          ? <EmployeesPage onNavigateToArchive={navigateToArchive} onNavigateToProfile={navigateToProfile} />
          : <NoAccess />;
      case 'profile':
        return hasPermission('employees') && selectedEmployeeId
          ? <EmployeeProfilePage employeeId={selectedEmployeeId} onBack={() => setActiveTab('employees')} />
          : <EmployeesPage onNavigateToArchive={navigateToArchive} onNavigateToProfile={navigateToProfile} />;
      case 'mistakes':
        return hasPermission('mistakes') ? <MistakesPage /> : <NoAccess />;
      case 'archive':
        return hasPermission('archive')
          ? <ArchivePage initialSearchTerm={archiveSearchTerm} />
          : <NoAccess />;
      case 'assignment':
        return hasPermission('assignment') ? <TaskAssignmentPage /> : <NoAccess />;
      case 'settings':
        return hasPermission('settings') ? <SettingsPage /> : <NoAccess />;
      case 'users':
        return isAdmin ? <UsersManagementPage /> : <NoAccess />;
      case 'monitor':
        return isAdmin ? <LiveMonitorPage /> : <NoAccess />;
      case 'attendance':
        return isAdmin ? <AttendancePage /> : <NoAccess />;
      case 'attendance-report':
        return isAdmin ? <AttendanceReportPage /> : <NoAccess />;
      case 'task-templates':
        return hasPermission('assignment') ? <TaskTemplatesPage /> : <NoAccess />;
      case 'post-sessions':
        return isAdmin ? <PostSessionsMonitorPage /> : <NoAccess />;
      case 'employee-of-month':
        return hasPermission('employee-of-month') ? <EmployeeOfMonthPage /> : <NoAccess />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="min-h-screen bg-black text-zinc-100 font-sans" dir="rtl">

      {/* ── Mobile top bar ──────────────────────────────────────────── */}
      <header className="lg:hidden sticky top-0 z-30 h-14 flex items-center justify-between px-4 bg-black/95 backdrop-blur-xl border-b border-zinc-800">
        {/* Logo + title */}
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500 flex items-center justify-center">
            <Zap size={14} className="text-black" fill="black" />
          </div>
          <span className="font-black text-emerald-400 text-base tracking-tight">Dagga</span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <PushButton compact />
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-all"
            aria-label="فتح القائمة"
          >
            <Menu size={20} />
          </button>
        </div>
      </header>

      {/* ── Sidebar ─────────────────────────────────────────────────── */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />

      {/* ── Main content ────────────────────────────────────────────── */}
      <main className="lg:mr-[280px] p-4 sm:p-6 lg:p-12 min-h-screen">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {renderContent()}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}

function NoAccess() {
  return (
    <div className="flex flex-col items-center justify-center h-64 text-center">
      <div className="text-6xl mb-4">🔒</div>
      <h3 className="text-xl font-bold text-zinc-300">لا توجد صلاحية</h3>
      <p className="text-zinc-500 mt-2">ليس لديك صلاحية الوصول لهذا القسم. تواصل مع المدير.</p>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </AuthProvider>
  );
}

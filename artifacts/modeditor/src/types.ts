import { format } from 'date-fns';
import { ar } from 'date-fns/locale';

export interface CompanySettings {
  name: string;
  managerName: string; // This will now be used as Section Supervisor
  logo: string; // Base64 or URL
  commentToMessageFactor: number; // 1 comment = X messages (for leaderboard)
  commentsPerMinuteTarget: number; // Target comments per minute (default 3)
  avgMessagesPerHourTarget: number; // Target messages per hour (default 200)
  expectedMessagesPerMinute: number; // Expected speed (default 4)
  useManualMessageTarget?: boolean;
  manualMessageTarget?: number;
  normalMistakeDeduction: number;
  averageMistakeDeduction: number;
  criticalMistakeDeduction: number;
}

export interface MonthlyReport {
  id: string;
  month: string; // YYYY-MM
  totalSessions: number;
  totalMessages: number;
  totalComments: number;
  reportCount: number;
  notes: string;
}

export interface Employee {
  id: string;
  name: string;
  joinDate: string;
  profilePic?: string; // Base64
  baseShiftHours: number;
  baseBreakMinutes: number;
  baseBreakStart?: string; // HH:mm
  baseBreakEnd?: string;   // HH:mm
  shiftStartTime?: string; // HH:mm — when the employee's shift officially starts
  shiftEndTime?: string;   // HH:mm — when the employee's shift officially ends
}

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  user_id?: number;
  date: string;
  clock_in?: string;    // HH:MM
  clock_out?: string;   // HH:MM
  break_start?: string; // HH:MM
  break_end?: string;   // HH:MM
  break_minutes: number;
  total_work_minutes: number;
  status: 'pending' | 'present' | 'absent' | 'late' | 'left_early' | 'full_day';
  notes?: string;
  created_at?: string;
  updated_at?: string;
  emp_name?: string; // joined from mod_employees (admin view)
}

export interface Mistake {
  id: string;
  employeeId: string;
  date: string;
  screenshot: string; // Base64
  description: string;
  correction: string;
  severity: 'normal' | 'average' | 'critical';
  deduction: number; // Percentage
}

export interface Break {
  id: string;
  startTime: string;
  endTime: string;
  type: string;
}

export interface CommentEntry {
  postName: string;
  startCount: number;
  endCount: number;
  total: number;
}

export interface WorkSession {
  id: string;
  employeeId: string;
  date: string;
  // Messages section
  shiftHours: number;
  actualResponseStart: string;
  actualResponseEnd: string;
  actualResponseMinutes?: number;
  avgMessagesPerHour: number;
  // Messages section
  messagesEnabled: boolean;
  // Comments section
  commentsEnabled: boolean;
  commentWorkStart: string;
  commentWorkEnd: string;
  commentWorkMinutes?: number;
  commentEntries: CommentEntry[];
  // Breaks
  breaks: Break[];
}

export interface AdminChecklist {
  posts: boolean;
  reels: boolean;
  messages: boolean;
  singles: boolean;
  birthdays: boolean;
  filteredProblems: boolean;
  wholesaleSheet: boolean;
  managementAccessSheet: boolean;
  problemsSheet: boolean;
  otherPagesMessages: boolean;
  otherPagesComments: boolean;
}

export interface DailyReport {
  id: string;
  date: string;
  sessionIds: string[]; // IDs of sessions included in this report
  adminChecklist: AdminChecklist;
  adminNotes: string;
}

export interface TaskAssignment {
  id: string;
  employeeId: string;
  date: string;
  branches: {
    name: string;
    tasks: {
      id: string;
      name: string;
      selected: boolean;
      hours: number;
    }[];
  }[];
  createdAt: string;
  notes?: string;
}

export interface TaskTemplate {
  id: string;
  name: string;
  isCustom?: boolean;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  dateEarned: string;
}

export interface Certificate {
  id: string;
  type: 'month' | 'performance' | 'loyalty';
  employeeId: string;
  date: string;
  title: string;
  content: string;
}

export const STORAGE_KEYS = {
  COMPANY: 'company_settings',
  EMPLOYEES: 'employees_list',
  SESSIONS: 'work_sessions_list',
  REPORTS: 'daily_reports_archive',
  ASSIGNMENTS: 'task_assignments_list',
  TASK_TEMPLATES: 'custom_task_templates',
  MISTAKES: 'mistakes_list',
};

export const DEFAULT_CHECKLIST: AdminChecklist = {
  posts: false,
  reels: false,
  messages: false,
  singles: false,
  birthdays: false,
  filteredProblems: false,
  wholesaleSheet: false,
  managementAccessSheet: false,
  problemsSheet: false,
  otherPagesMessages: false,
  otherPagesComments: false,
};

export const formatDateArabic = (date: Date | string) => {
  return format(new Date(date), 'eeee, d MMMM yyyy', { locale: ar });
};

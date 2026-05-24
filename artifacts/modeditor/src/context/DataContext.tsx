import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../api';
import { useAuth } from './AuthContext';
import { CompanySettings, Employee, DailyReport, WorkSession, MonthlyReport, TaskAssignment, TaskTemplate, Mistake } from '../types';

interface DataContextType {
  settings: CompanySettings;
  employees: Employee[];
  sessions: WorkSession[];
  reports: DailyReport[];
  monthlyReports: MonthlyReport[];
  assignments: TaskAssignment[];
  taskTemplates: TaskTemplate[];
  mistakes: Mistake[];
  loading: boolean;
  refresh: () => Promise<void>;

  saveSettings: (s: CompanySettings) => Promise<void>;

  addEmployee: (e: Employee) => Promise<void>;
  updateEmployee: (e: Employee) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;

  addSession: (s: WorkSession) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;

  addReport: (r: DailyReport) => Promise<void>;
  deleteReport: (id: string) => Promise<void>;

  addMonthlyReport: (r: MonthlyReport) => Promise<void>;
  deleteMonthlyReport: (id: string) => Promise<void>;

  addAssignment: (a: TaskAssignment) => Promise<void>;
  deleteAssignment: (id: string) => Promise<void>;

  addTaskTemplate: (name: string) => Promise<TaskTemplate>;
  updateTaskTemplate: (id: string, name: string) => Promise<void>;
  deleteTaskTemplate: (id: string) => Promise<void>;

  addMistake: (m: Mistake) => Promise<void>;
  deleteMistake: (id: string) => Promise<void>;

  wipeDateData: (date: string) => Promise<void>;
  clearAllData: () => Promise<void>;
}

const defaultSettings: CompanySettings = {
  name: 'اسم الشركة',
  managerName: 'وائل',
  logo: '',
  commentToMessageFactor: 2,
  commentsPerMinuteTarget: 3,
  avgMessagesPerHourTarget: 200,
  expectedMessagesPerMinute: 4,
  normalMistakeDeduction: 2,
  averageMistakeDeduction: 5,
  criticalMistakeDeduction: 15,
};

const DataContext = createContext<DataContextType>(null!);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [settings, setSettings] = useState<CompanySettings>(defaultSettings);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [monthlyReports, setMonthlyReports] = useState<MonthlyReport[]>([]);
  const [assignments, setAssignments] = useState<TaskAssignment[]>([]);
  const [taskTemplates, setTaskTemplates] = useState<TaskTemplate[]>([]);
  const [mistakes, setMistakes] = useState<Mistake[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [s, e, sess, r, mr, a, tt, m] = await Promise.all([
        api.getSettings(),
        api.getEmployees(),
        api.getSessions(),
        api.getReports(),
        api.getMonthlyReports(),
        api.getAssignments(),
        api.getTaskTemplates(),
        api.getMistakes(),
      ]);
      setSettings(s);
      setEmployees(e);
      setSessions(sess);
      setReports(r);
      setMonthlyReports(mr);
      setAssignments(a);
      setTaskTemplates(tt);
      setMistakes(m);
    } catch (err) {
      console.error('Failed to load data', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      refresh();
    }
  }, [user, refresh]);

  const saveSettings = async (s: CompanySettings) => {
    await api.saveSettings(s);
    setSettings(s);
  };

  const addEmployee = async (e: Employee) => {
    await api.saveEmployee(e);
    setEmployees(prev => {
      const idx = prev.findIndex(x => x.id === e.id);
      if (idx > -1) { const n = [...prev]; n[idx] = e; return n; }
      return [...prev, e];
    });
  };

  const updateEmployee = async (e: Employee) => {
    await api.updateEmployee(e.id, e);
    setEmployees(prev => prev.map(x => x.id === e.id ? e : x));
  };

  const deleteEmployee = async (id: string) => {
    await api.deleteEmployee(id);
    setEmployees(prev => prev.filter(x => x.id !== id));
  };

  const addSession = async (s: WorkSession) => {
    await api.saveSession(s);
    setSessions(prev => {
      const idx = prev.findIndex(x => x.id === s.id);
      if (idx > -1) { const n = [...prev]; n[idx] = s; return n; }
      return [...prev, s];
    });
  };

  const deleteSession = async (id: string) => {
    await api.deleteSession(id);
    setSessions(prev => prev.filter(x => x.id !== id));
  };

  const addReport = async (r: DailyReport) => {
    await api.saveReport(r);
    setReports(prev => {
      const idx = prev.findIndex(x => x.id === r.id || x.date === r.date);
      if (idx > -1) { const n = [...prev]; n[idx] = r; return n; }
      return [...prev, r];
    });
  };

  const deleteReport = async (id: string) => {
    await api.deleteReport(id);
    setReports(prev => prev.filter(x => x.id !== id));
  };

  const addMonthlyReport = async (r: MonthlyReport) => {
    await api.saveMonthlyReport(r);
    setMonthlyReports(prev => {
      const idx = prev.findIndex(x => x.id === r.id || x.month === r.month);
      if (idx > -1) { const n = [...prev]; n[idx] = r; return n; }
      return [...prev, r];
    });
  };

  const deleteMonthlyReport = async (id: string) => {
    await api.deleteMonthlyReport(id);
    setMonthlyReports(prev => prev.filter(x => x.id !== id));
  };

  const addAssignment = async (a: TaskAssignment) => {
    await api.saveAssignment(a);
    setAssignments(prev => {
      const idx = prev.findIndex(x => x.id === a.id);
      if (idx > -1) { const n = [...prev]; n[idx] = a; return n; }
      return [...prev, a];
    });
  };

  const deleteAssignment = async (id: string) => {
    await api.deleteAssignment(id);
    setAssignments(prev => prev.filter(x => x.id !== id));
  };

  const addTaskTemplate = async (name: string): Promise<TaskTemplate> => {
    const t: TaskTemplate = { id: Date.now().toString(), name, isCustom: true };
    await api.saveTaskTemplate(t);
    setTaskTemplates(prev => [...prev, t]);
    return t;
  };

  const updateTaskTemplate = async (id: string, name: string): Promise<void> => {
    const existing = taskTemplates.find(t => t.id === id);
    if (!existing) return;
    const updated: TaskTemplate = { ...existing, name };
    await api.saveTaskTemplate(updated);
    setTaskTemplates(prev => prev.map(t => t.id === id ? updated : t));
  };

  const deleteTaskTemplate = async (id: string) => {
    await api.deleteTaskTemplate(id);
    setTaskTemplates(prev => prev.filter(x => x.id !== id));
  };

  const addMistake = async (m: Mistake) => {
    await api.saveMistake(m);
    setMistakes(prev => {
      const idx = prev.findIndex(x => x.id === m.id);
      if (idx > -1) { const n = [...prev]; n[idx] = m; return n; }
      return [...prev, m];
    });
  };

  const deleteMistake = async (id: string) => {
    await api.deleteMistake(id);
    setMistakes(prev => prev.filter(x => x.id !== id));
  };

  const wipeDateData = async (date: string) => {
    await api.wipeDate(date);
    setSessions(prev => prev.filter(x => x.date !== date));
    setReports(prev => prev.filter(x => x.date !== date));
    setAssignments(prev => prev.filter(x => x.date !== date));
  };

  const clearAllData = async () => {
    await api.clearAll();
    await refresh();
  };

  return (
    <DataContext.Provider value={{
      settings, employees, sessions, reports, monthlyReports, assignments, taskTemplates, mistakes, loading, refresh,
      saveSettings, addEmployee, updateEmployee, deleteEmployee,
      addSession, deleteSession, addReport, deleteReport,
      addMonthlyReport, deleteMonthlyReport, addAssignment, deleteAssignment,
      addTaskTemplate, updateTaskTemplate, deleteTaskTemplate, addMistake, deleteMistake,
      wipeDateData, clearAllData,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);

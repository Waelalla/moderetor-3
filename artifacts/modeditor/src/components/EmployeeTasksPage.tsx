import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  Plus, Trash2, Upload, CheckCircle2, Download, Loader2,
  Image as ImageIcon, ArrowLeftRight, ChevronDown, ChevronUp, Calendar,
  Clipboard, X, MessageSquare, Clock, CheckSquare, Square, Timer,
  AlarmClock, ListChecks
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, safeHtml2Canvas } from '../utils';
import { formatDateArabic } from '../types';
import { jsPDF } from 'jspdf';

interface PostEntry {
  id: string;
  beforeImage: string;
  beforeCount: number;
  afterImage: string;
  afterCount: number;
}

interface MsgLog {
  id: string;
  startTime: string; // "HH:MM"
  endTime: string;   // "HH:MM"
  note?: string;
}

interface TaskTemplate {
  id: string;
  name: string;
}

interface CommentSession {
  id: string;
  date: string;
  posts: PostEntry[];
  finalized: boolean;
  createdAt: string;
  displayName: string;
  msgLogs?: MsgLog[];
  completedTasks?: string[];
}

function uid() { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
function today() { return new Date().toISOString().slice(0, 10); }

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── helpers ─────────────────────────────────────────────────────────────
function calcHours(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const diff = (eh * 60 + em) - (sh * 60 + sm);
  return diff > 0 ? Math.round(diff / 60 * 100) / 100 : 0;
}
function fmtHours(h: number): string {
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  if (hrs === 0) return `${mins} دقيقة`;
  if (mins === 0) return `${hrs} ساعة`;
  return `${hrs} ساعة و${mins} دقيقة`;
}
function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

export default function EmployeeTasksPage() {
  const { user } = useAuth();
  const { settings: company } = useData();
  const [sessions, setSessions] = useState<CommentSession[]>([]);
  const [activeSession, setActiveSession] = useState<CommentSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pdfLoading, setPdfLoading] = useState<string | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<string | null>(null);
  const [taskTemplates, setTaskTemplates] = useState<TaskTemplate[]>([]);
  const [showMsgForm, setShowMsgForm] = useState(false);
  const [msgStart, setMsgStart] = useState('');
  const [msgEnd, setMsgEnd] = useState('');
  const [msgNote, setMsgNote] = useState('');
  const pdfRef = useRef<HTMLDivElement>(null);

  // Per-post auto-save tracking
  const debounceTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [savingPosts, setSavingPosts] = useState<Set<string>>(new Set());
  const [savedPosts, setSavedPosts] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadSessions();
    api.getTaskTemplates().then((t: TaskTemplate[]) => setTaskTemplates(t)).catch(() => {});
  }, []);

  const loadSessions = async () => {
    try {
      const data: CommentSession[] = await api.getCommentSessions();
      setSessions(data);
      const todaySession = data.find(s => s.date === today() && !s.finalized);
      if (todaySession) setActiveSession(todaySession);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const startNewSession = async () => {
    const session: CommentSession = {
      id: uid(),
      date: today(),
      posts: [],
      finalized: false,
      createdAt: new Date().toISOString(),
      displayName: user?.display_name || '',
    };
    setActiveSession(session);
    await saveSession(session);
  };

  const saveSession = async (session: CommentSession) => {
    setSaving(true);
    try {
      await api.saveCommentSession(session);
      setSessions(prev => {
        const exists = prev.find(s => s.id === session.id);
        return exists ? prev.map(s => s.id === session.id ? session : s) : [session, ...prev];
      });
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const addPost = () => {
    if (!activeSession) return;
    const newPost: PostEntry = {
      id: uid(),
      beforeImage: '',
      beforeCount: 0,
      afterImage: '',
      afterCount: 0,
    };
    const updated = { ...activeSession, posts: [...activeSession.posts, newPost] };
    setActiveSession(updated);
    saveSession(updated);
  };

  const updatePost = (postId: string, field: keyof PostEntry, value: string | number) => {
    if (!activeSession) return;
    const updated = {
      ...activeSession,
      posts: activeSession.posts.map(p => p.id === postId ? { ...p, [field]: value } : p),
    };
    setActiveSession(updated);
    // Debounced per-post auto-save
    const existing = debounceTimers.current.get(postId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(async () => {
      debounceTimers.current.delete(postId);
      setSavingPosts(prev => new Set(prev).add(postId));
      try {
        await api.saveCommentSession({ ...updated, updatedAt: new Date().toISOString() });
        setSessions(prev => {
          const exists = prev.find(s => s.id === updated.id);
          return exists ? prev.map(s => s.id === updated.id ? updated : s) : [updated, ...prev];
        });
        setSavedPosts(prev => { const n = new Set(prev); n.add(postId); return n; });
        setTimeout(() => setSavedPosts(prev => { const n = new Set(prev); n.delete(postId); return n; }), 2500);
      } catch { /* silent */ } finally {
        setSavingPosts(prev => { const n = new Set(prev); n.delete(postId); return n; });
      }
    }, 1400);
    debounceTimers.current.set(postId, timer);
  };

  const savePostUpdate = (session: CommentSession) => {
    saveSession(session);
  };

  const removePost = (postId: string) => {
    if (!activeSession) return;
    const updated = { ...activeSession, posts: activeSession.posts.filter(p => p.id !== postId) };
    setActiveSession(updated);
    saveSession(updated);
  };

  const handleImageUpload = async (postId: string, field: 'beforeImage' | 'afterImage', file: File) => {
    if (!activeSession) return;
    const base64 = await toBase64(file);
    const updated = {
      ...activeSession,
      posts: activeSession.posts.map(p => p.id === postId ? { ...p, [field]: base64 } : p),
    };
    setActiveSession(updated);
    saveSession(updated);
  };

  const handleImageClear = (postId: string, field: 'beforeImage' | 'afterImage') => {
    if (!activeSession) return;
    const updated = {
      ...activeSession,
      posts: activeSession.posts.map(p => p.id === postId ? { ...p, [field]: '' } : p),
    };
    setActiveSession(updated);
    saveSession(updated);
  };

  const finalizeDay = async () => {
    if (!activeSession) return;
    const updated = { ...activeSession, finalized: true };
    setActiveSession(null);
    await saveSession(updated);
    setSessions(prev => prev.map(s => s.id === updated.id ? updated : s));
  };

  // ── Messages handlers ───────────────────────────────────────────────────
  const addMsgLog = () => {
    if (!activeSession || !msgStart || !msgEnd) return;
    const hours = calcHours(msgStart, msgEnd);
    if (hours <= 0) return;
    const log: MsgLog = { id: uid(), startTime: msgStart, endTime: msgEnd, note: msgNote.trim() || undefined };
    const updated = { ...activeSession, msgLogs: [...(activeSession.msgLogs || []), log] };
    setActiveSession(updated);
    saveSession(updated);
    setMsgStart(''); setMsgEnd(''); setMsgNote(''); setShowMsgForm(false);
  };

  const removeMsgLog = (logId: string) => {
    if (!activeSession) return;
    const updated = { ...activeSession, msgLogs: (activeSession.msgLogs || []).filter(l => l.id !== logId) };
    setActiveSession(updated);
    saveSession(updated);
  };

  // ── Tasks handlers ────────────────────────────────────────────────────
  const toggleTask = (taskId: string) => {
    if (!activeSession) return;
    const current = activeSession.completedTasks || [];
    const updated = {
      ...activeSession,
      completedTasks: current.includes(taskId)
        ? current.filter(t => t !== taskId)
        : [...current, taskId],
    };
    setActiveSession(updated);
    saveSession(updated);
  };

  const generatePDF = async (session: CommentSession) => {
    setPdfLoading(session.id);
    const container = document.createElement('div');
    container.style.cssText = 'position:fixed;left:-9999px;top:0;z-index:-1;pointer-events:none;';
    document.body.appendChild(container);

    try {
      const totalBefore = session.posts.reduce((s, p) => s + p.beforeCount, 0);
      const totalAfter  = session.posts.reduce((s, p) => s + p.afterCount, 0);
      const totalNet    = session.posts.reduce((s, p) => s + (p.afterCount - p.beforeCount), 0);
      const POSTS_PER_PAGE = 3;
      const postPageCount = Math.ceil(session.posts.length / POSTS_PER_PAGE);
      const totalPages = postPageCount + 1; // +1 for summary

      const companyName = company?.name || 'Dagga';
      const managerName = company?.managerName || '';
      const logoSrc = company?.logo || '';

      const headerHtml = (pageLabel: string) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:24px;margin-bottom:28px;border-bottom:4px solid #059669;">
          <div>
            <h1 style="font-size:26px;font-weight:bold;color:#065f46;margin:0 0 6px 0;">${companyName}</h1>
            ${managerName ? `<p style="font-size:14px;color:#52525b;margin:0;">مشرف القسم: ${managerName}</p>` : ''}
          </div>
          ${logoSrc ? `<img src="${logoSrc}" style="height:64px;object-fit:contain;" />` : ''}
          <div style="text-align:left;">
            <p style="font-weight:bold;font-size:18px;color:#047857;margin:0 0 4px 0;">${session.date}</p>
            <p style="color:#a1a1aa;margin:0;font-size:12px;">${pageLabel}</p>
          </div>
        </div>`;

      const footerHtml = `
        <div style="margin-top:auto;padding-top:16px;border-top:1px solid #e4e4e7;text-align:center;color:#a1a1aa;font-size:11px;">
          تم إنشاء التقرير بواسطة نظام المديريتور — ${companyName}
        </div>`;

      const pageIds: string[] = [];

      // ── Post pages ──────────────────────────────────────────────────
      for (let pg = 0; pg < postPageCount; pg++) {
        const pageId = `_pdf_emp_${session.id}_pg${pg}`;
        pageIds.push(pageId);
        const pagePosts = session.posts.slice(pg * POSTS_PER_PAGE, (pg + 1) * POSTS_PER_PAGE);
        const fromIdx = pg * POSTS_PER_PAGE + 1;
        const toIdx   = Math.min((pg + 1) * POSTS_PER_PAGE, session.posts.length);

        const postsHtml = pagePosts.map((post, i) => {
          const globalIdx = pg * POSTS_PER_PAGE + i;
          const net = post.afterCount - post.beforeCount;
          const netColor = net >= 0 ? '#059669' : '#ef4444';
          const netBg    = net >= 0 ? '#ecfdf5' : '#fef2f2';
          const afterBorder = net >= 0 ? '#10b981' : '#ef4444';

          const imgBox = (src: string, border: string) =>
            src && src.startsWith('data:')
              ? `<img src="${src}" style="width:100%;height:160px;object-fit:cover;border-radius:8px;border:2px solid ${border};display:block;" />`
              : `<div style="width:100%;height:160px;background:#f4f4f5;border-radius:8px;border:2px dashed #d4d4d8;display:flex;align-items:center;justify-content:center;color:#a1a1aa;font-size:13px;">لا توجد صورة</div>`;

          return `
            <div style="border:2px solid #e4e4e7;border-radius:12px;padding:14px;margin-bottom:14px;background:#fafafa;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid #e4e4e7;">
                <div style="background:#059669;color:white;font-weight:bold;padding:4px 16px;border-radius:20px;font-size:13px;">بوست ${globalIdx + 1}</div>
                <div style="background:${netBg};color:${netColor};font-weight:bold;padding:4px 16px;border-radius:20px;font-size:13px;border:1px solid ${netColor};">
                  الصافي: ${net >= 0 ? '+' : ''}${net}
                </div>
              </div>
              <div style="display:flex;gap:16px;align-items:stretch;">
                <div style="flex:1;text-align:center;">
                  ${imgBox(post.beforeImage, '#d4d4d8')}
                  <p style="margin:8px 0 2px 0;color:#71717a;font-size:12px;font-weight:500;">قبل</p>
                  <p style="margin:0;font-weight:bold;font-size:26px;color:#2563eb;">${post.beforeCount}</p>
                </div>
                <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0 4px;">
                  <span style="font-size:22px;color:#059669;">&#8592;</span>
                </div>
                <div style="flex:1;text-align:center;">
                  ${imgBox(post.afterImage, afterBorder)}
                  <p style="margin:8px 0 2px 0;color:#71717a;font-size:12px;font-weight:500;">بعد</p>
                  <p style="margin:0;font-weight:bold;font-size:26px;color:${netColor};">${post.afterCount}</p>
                </div>
              </div>
            </div>`;
        }).join('');

        const div = document.createElement('div');
        div.id = pageId;
        div.style.cssText = 'background:#ffffff;color:#000000;padding:36px;width:794px;min-height:1123px;font-family:Arial,sans-serif;direction:rtl;box-sizing:border-box;display:flex;flex-direction:column;';
        div.innerHTML = `
          ${headerHtml(`تقرير البوستات اليومي — الموظف: ${session.displayName} — الصفحة ${pg + 1} من ${totalPages}`)}
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:12px 18px;margin-bottom:18px;display:flex;gap:24px;flex-wrap:wrap;font-size:13px;">
            <span><strong>الموظف:</strong> ${session.displayName}</span>
            <span><strong>التاريخ:</strong> ${session.date}</span>
            <span><strong>إجمالي البوستات:</strong> ${session.posts.length}</span>
          </div>
          <h2 style="font-size:16px;font-weight:bold;margin:0 0 14px 0;padding:10px 16px;background:#ecfdf5;border-right:6px solid #059669;color:#064e3b;border-radius:4px;">
            البوستات ${fromIdx} – ${toIdx}
          </h2>
          ${postsHtml}
          ${footerHtml}`;
        container.appendChild(div);
      }

      // ── Summary page ─────────────────────────────────────────────────
      const summaryId = `_pdf_emp_${session.id}_summary`;
      pageIds.push(summaryId);

      const tableRows = session.posts.map((p, i) => {
        const rNet = p.afterCount - p.beforeCount;
        const rColor = rNet >= 0 ? '#059669' : '#ef4444';
        return `
          <tr style="background:${i % 2 === 0 ? '#ffffff' : '#fafafa'};">
            <td style="border:1px solid #d4d4d8;padding:8px;text-align:center;font-weight:bold;">بوست ${i + 1}</td>
            <td style="border:1px solid #d4d4d8;padding:8px;text-align:center;color:#2563eb;font-weight:bold;">${p.beforeCount}</td>
            <td style="border:1px solid #d4d4d8;padding:8px;text-align:center;color:#059669;font-weight:bold;">${p.afterCount}</td>
            <td style="border:1px solid #d4d4d8;padding:8px;text-align:center;color:${rColor};font-weight:bold;">${rNet >= 0 ? '+' : ''}${rNet}</td>
          </tr>`;
      }).join('');

      // ── Completed tasks section ────────────────────────────────────────
      const completedIds = session.completedTasks || [];
      const completedTaskNames = completedIds
        .map(id => taskTemplates.find(t => t.id === id)?.name)
        .filter(Boolean) as string[];
      const pendingTaskNames = taskTemplates
        .filter(t => !completedIds.includes(t.id))
        .map(t => t.name);

      const tasksHtml = taskTemplates.length > 0 ? `
        <h3 style="font-size:15px;font-weight:bold;margin:28px 0 10px 0;color:#1e293b;padding:10px 14px;background:#f0fdf4;border-right:6px solid #059669;border-radius:4px;">
          المهام المطلوبة — المنجزة ${completedTaskNames.length} من ${taskTemplates.length}
        </h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
          ${taskTemplates.map(t => {
            const done = completedIds.includes(t.id);
            return `
              <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:10px;background:${done ? '#f0fdf4' : '#fafafa'};border:1px solid ${done ? '#86efac' : '#e4e4e7'};">
                <div style="width:20px;height:20px;border-radius:50%;border:2px solid ${done ? '#059669' : '#d4d4d8'};background:${done ? '#059669' : 'white'};display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  ${done ? '<span style="color:white;font-size:13px;font-weight:bold;">✓</span>' : ''}
                </div>
                <span style="font-size:13px;font-weight:600;color:${done ? '#065f46' : '#71717a'};text-decoration:${done ? 'none' : 'none'};">${t.name}</span>
                ${done ? '<span style="margin-right:auto;font-size:10px;background:#dcfce7;color:#166534;padding:2px 8px;border-radius:20px;font-weight:700;">منجز</span>' : '<span style="margin-right:auto;font-size:10px;background:#f4f4f5;color:#a1a1aa;padding:2px 8px;border-radius:20px;">لم يُنجز</span>'}
              </div>`;
          }).join('')}
        </div>
        ${completedTaskNames.length === taskTemplates.length ? `
          <div style="text-align:center;padding:10px;background:#f0fdf4;border:1px solid #86efac;border-radius:10px;color:#059669;font-weight:bold;font-size:13px;margin-bottom:8px;">
            🎉 أُنجزت جميع المهام المطلوبة!
          </div>` : ''}
      ` : '';

      const summaryDiv = document.createElement('div');
      summaryDiv.id = summaryId;
      summaryDiv.style.cssText = 'background:#ffffff;color:#000000;padding:36px;width:794px;min-height:1123px;font-family:Arial,sans-serif;direction:rtl;box-sizing:border-box;display:flex;flex-direction:column;';
      summaryDiv.innerHTML = `
        ${headerHtml(`ملخص تقرير البوستات — الموظف: ${session.displayName} — الصفحة ${totalPages} من ${totalPages}`)}
        <h2 style="font-size:18px;font-weight:bold;margin:0 0 20px 0;padding:12px 16px;background:#ecfdf5;border-right:6px solid #059669;color:#064e3b;border-radius:4px;">
          الملخص الإجمالي ليوم ${session.date}
        </h2>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:28px;">
          <div style="padding:20px;border-radius:14px;background:#f8fafc;border:1px solid #e2e8f0;text-align:center;">
            <p style="color:#71717a;font-size:12px;margin:0 0 6px 0;">عدد البوستات</p>
            <p style="font-weight:bold;font-size:30px;margin:0;color:#1e293b;">${session.posts.length}</p>
          </div>
          <div style="padding:20px;border-radius:14px;background:#eff6ff;border:1px solid #3b82f6;text-align:center;">
            <p style="color:#71717a;font-size:12px;margin:0 0 6px 0;">إجمالي قبل</p>
            <p style="font-weight:bold;font-size:30px;margin:0;color:#2563eb;">${totalBefore}</p>
          </div>
          <div style="padding:20px;border-radius:14px;background:#ecfdf5;border:1px solid #10b981;text-align:center;">
            <p style="color:#71717a;font-size:12px;margin:0 0 6px 0;">إجمالي بعد</p>
            <p style="font-weight:bold;font-size:30px;margin:0;color:#059669;">${totalAfter}</p>
          </div>
          <div style="padding:20px;border-radius:14px;background:${totalNet >= 0 ? '#ecfdf5' : '#fef2f2'};border:2px solid ${totalNet >= 0 ? '#10b981' : '#ef4444'};text-align:center;">
            <p style="color:#71717a;font-size:12px;margin:0 0 6px 0;">الصافي الإجمالي</p>
            <p style="font-weight:bold;font-size:30px;margin:0;color:${totalNet >= 0 ? '#059669' : '#ef4444'};">${totalNet >= 0 ? '+' : ''}${totalNet}</p>
          </div>
        </div>
        <h3 style="font-size:15px;font-weight:bold;margin:0 0 10px 0;color:#1e293b;">تفصيل كل بوست</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="background:#059669;color:white;">
              <th style="border:1px solid #d4d4d8;padding:10px;text-align:center;">البوست</th>
              <th style="border:1px solid #d4d4d8;padding:10px;text-align:center;">قبل</th>
              <th style="border:1px solid #d4d4d8;padding:10px;text-align:center;">بعد</th>
              <th style="border:1px solid #d4d4d8;padding:10px;text-align:center;">الصافي</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:bold;font-size:14px;">
              <td style="border:1px solid #d4d4d8;padding:10px;text-align:center;">الإجمالي</td>
              <td style="border:1px solid #d4d4d8;padding:10px;text-align:center;color:#2563eb;">${totalBefore}</td>
              <td style="border:1px solid #d4d4d8;padding:10px;text-align:center;color:#059669;">${totalAfter}</td>
              <td style="border:1px solid #d4d4d8;padding:10px;text-align:center;color:${totalNet >= 0 ? '#059669' : '#ef4444'};">${totalNet >= 0 ? '+' : ''}${totalNet}</td>
            </tr>
          </tfoot>
        </table>
        ${tasksHtml}
        ${footerHtml}`;
      container.appendChild(summaryDiv);

      // ── Render each page via html2canvas ─────────────────────────────
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();

      for (let i = 0; i < pageIds.length; i++) {
        const pageEl = document.getElementById(pageIds[i]);
        if (!pageEl) continue;
        const canvas = await safeHtml2Canvas(pageEl, { scale: 2 });
        const imgData = canvas.toDataURL('image/png');
        if (i > 0) pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, 0, pdfW, pdfH);
      }

      pdf.save(`تقرير-بوستات-${session.date}-${session.displayName}.pdf`);
    } catch (e) {
      console.error('PDF error:', e);
      alert('فشل إنشاء ملف PDF');
    } finally {
      container.remove();
      setPdfLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={32} className="animate-spin text-emerald-500" />
      </div>
    );
  }

  const pastSessions = sessions.filter(s => s.finalized || s.id !== activeSession?.id);
  const totalNet = (activeSession?.posts || []).reduce((sum, p) => sum + (p.afterCount - p.beforeCount), 0);

  return (
    <div className="space-y-8 pb-24" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-bold">متابعة المهام</h1>
          <p className="text-zinc-500 mt-1">سجّل الكومنتات الخاصة ببوستاتك اليومية</p>
        </div>
        {saving && (
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <Loader2 size={14} className="animate-spin" />
            جاري الحفظ...
          </div>
        )}
      </div>

      {/* Active session */}
      {!activeSession ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-10 text-center">
          <div className="w-20 h-20 rounded-3xl bg-emerald-500/10 flex items-center justify-center mx-auto mb-4">
            <Calendar size={36} className="text-emerald-500" />
          </div>
          <h3 className="text-xl font-bold mb-2">لا يوجد يوم نشط</h3>
          <p className="text-zinc-500 mb-6">اضغط الزر أدناه لبدء تتبع بوستات اليوم</p>
          <button
            onClick={startNewSession}
            className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-2xl transition-all"
          >
            ابدأ يوم جديد
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Today header */}
          <div className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-2xl px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
              <div>
                <p className="font-bold">يوم نشط</p>
                <p className="text-xs text-zinc-500">{formatDateArabic(activeSession.date)}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-zinc-400">{activeSession.posts.length} بوست</span>
              <span className={cn("text-sm font-bold", totalNet >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                الصافي: {totalNet >= 0 ? '+' : ''}{totalNet}
              </span>
            </div>
          </div>

          {/* Posts */}
          <AnimatePresence>
            {activeSession.posts.map((post, idx) => (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="bg-zinc-950 border border-zinc-800 rounded-3xl p-5"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-xl bg-emerald-600 flex items-center justify-center text-sm font-bold text-white">
                      {idx + 1}
                    </span>
                    <span className="font-semibold">بوست {idx + 1}</span>
                    {/* Per-post save indicator */}
                    {savingPosts.has(post.id) && (
                      <span className="flex items-center gap-1 text-[11px] text-zinc-500 bg-zinc-900 px-2 py-0.5 rounded-full border border-zinc-800">
                        <Loader2 size={10} className="animate-spin" />
                        حفظ...
                      </span>
                    )}
                    {!savingPosts.has(post.id) && savedPosts.has(post.id) && (
                      <span className="flex items-center gap-1 text-[11px] text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        <CheckCircle2 size={10} />
                        تم الحفظ
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {post.beforeCount > 0 || post.afterCount > 0 ? (
                      <span className={cn(
                        "text-sm font-bold px-3 py-1 rounded-full",
                        (post.afterCount - post.beforeCount) >= 0
                          ? 'text-emerald-400 bg-emerald-500/10'
                          : 'text-red-400 bg-red-500/10'
                      )}>
                        الصافي: {post.afterCount - post.beforeCount >= 0 ? '+' : ''}{post.afterCount - post.beforeCount}
                      </span>
                    ) : null}
                    <button
                      onClick={() => removePost(post.id)}
                      className="p-2 hover:bg-red-500/10 hover:text-red-400 text-zinc-500 rounded-xl transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Before */}
                  <PostImageSection
                    label="قبل الشغل"
                    labelColor="text-blue-400"
                    image={post.beforeImage}
                    count={post.beforeCount}
                    onImageUpload={file => handleImageUpload(post.id, 'beforeImage', file)}
                    onImageClear={() => handleImageClear(post.id, 'beforeImage')}
                    onCountChange={v => updatePost(post.id, 'beforeCount', v)}
                  />

                  {/* After */}
                  <PostImageSection
                    label="بعد الشغل"
                    labelColor="text-emerald-400"
                    image={post.afterImage}
                    count={post.afterCount}
                    onImageUpload={file => handleImageUpload(post.id, 'afterImage', file)}
                    onImageClear={() => handleImageClear(post.id, 'afterImage')}
                    onCountChange={v => updatePost(post.id, 'afterCount', v)}
                  />
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* ── Messages Section ─────────────────────────────────────── */}
          <MsgSection
            logs={activeSession.msgLogs || []}
            showForm={showMsgForm}
            msgStart={msgStart}
            msgEnd={msgEnd}
            msgNote={msgNote}
            onShowForm={() => { setShowMsgForm(true); setMsgStart(nowHHMM()); setMsgEnd(''); setMsgNote(''); }}
            onHideForm={() => setShowMsgForm(false)}
            onStartChange={setMsgStart}
            onEndChange={setMsgEnd}
            onNoteChange={setMsgNote}
            onAdd={addMsgLog}
            onRemove={removeMsgLog}
          />

          {/* ── Tasks Section ─────────────────────────────────────────── */}
          {taskTemplates.length > 0 && (
            <TasksSection
              templates={taskTemplates}
              completed={activeSession.completedTasks || []}
              onToggle={toggleTask}
            />
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-3">
            <button
              onClick={addPost}
              className="flex items-center gap-2 px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-xl transition-all"
            >
              <Plus size={18} />
              إضافة بوست
            </button>

            {activeSession.posts.length > 0 && (
              <>
                <button
                  onClick={() => generatePDF(activeSession)}
                  disabled={pdfLoading === activeSession.id}
                  className="flex items-center gap-2 px-5 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-medium rounded-xl transition-all disabled:opacity-50"
                >
                  {pdfLoading === activeSession.id ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
                  تصدير PDF
                </button>

                <button
                  onClick={finalizeDay}
                  className="flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all mr-auto"
                >
                  <CheckCircle2 size={18} />
                  إنهاء اليوم
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Past sessions */}
      {pastSessions.filter(s => s.finalized).length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-zinc-300">سجل الجلسات السابقة</h2>
          {pastSessions.filter(s => s.finalized).map(session => {
            const net = session.posts.reduce((sum, p) => sum + (p.afterCount - p.beforeCount), 0);
            const isExpanded = expandedHistory === session.id;
            return (
              <div key={session.id} className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden">
                <div
                  className="flex items-center justify-between p-4 cursor-pointer hover:bg-zinc-900 transition-all"
                  onClick={() => setExpandedHistory(isExpanded ? null : session.id)}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-zinc-800 flex items-center justify-center">
                      <CheckCircle2 size={18} className="text-emerald-500" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm">{formatDateArabic(session.date)}</p>
                      <p className="text-xs text-zinc-500">{session.posts.length} بوست</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={cn("text-sm font-bold", net >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                      صافي: {net >= 0 ? '+' : ''}{net}
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); generatePDF(session); }}
                      disabled={pdfLoading === session.id}
                      className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-xl transition-all text-zinc-400"
                    >
                      {pdfLoading === session.id ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                    </button>
                    {isExpanded ? <ChevronUp size={16} className="text-zinc-500" /> : <ChevronDown size={16} className="text-zinc-500" />}
                  </div>
                </div>

                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-zinc-800 p-4 space-y-3">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="text-zinc-500 text-xs">
                              <th className="text-right pb-2 font-medium">البوست</th>
                              <th className="text-center pb-2 font-medium">قبل</th>
                              <th className="text-center pb-2 font-medium">بعد</th>
                              <th className="text-center pb-2 font-medium">الصافي</th>
                            </tr>
                          </thead>
                          <tbody>
                            {session.posts.map((p, i) => {
                              const pNet = p.afterCount - p.beforeCount;
                              return (
                                <tr key={p.id} className="border-t border-zinc-900">
                                  <td className="py-2 text-zinc-300">بوست {i + 1}</td>
                                  <td className="py-2 text-center text-blue-400">{p.beforeCount}</td>
                                  <td className="py-2 text-center text-emerald-400">{p.afterCount}</td>
                                  <td className={cn("py-2 text-center font-bold", pNet >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                                    {pNet >= 0 ? '+' : ''}{pNet}
                                  </td>
                                </tr>
                              );
                            })}
                            <tr className="border-t-2 border-zinc-700">
                              <td className="pt-3 font-bold text-zinc-200">الإجمالي</td>
                              <td className="pt-3 text-center text-blue-400 font-bold">{session.posts.reduce((s, p) => s + p.beforeCount, 0)}</td>
                              <td className="pt-3 text-center text-emerald-400 font-bold">{session.posts.reduce((s, p) => s + p.afterCount, 0)}</td>
                              <td className={cn("pt-3 text-center font-bold text-lg", net >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                                {net >= 0 ? '+' : ''}{net}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Sub-component for before/after image+count — supports upload, paste (Ctrl+V), drag & drop
function PostImageSection({
  label, labelColor, image, count, onImageUpload, onImageClear, onCountChange
}: {
  label: string;
  labelColor: string;
  image: string;
  count: number;
  onImageUpload: (f: File) => void;
  onImageClear: () => void;
  onCountChange: (v: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const zoneRef = useRef<HTMLDivElement>(null);
  const [focused, setFocused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState(false);

  // Handle paste from clipboard (Ctrl+V) — only when this zone is focused
  const handlePaste = useCallback((e: ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          onImageUpload(file);
          setPasted(true);
          setTimeout(() => setPasted(false), 1500);
          e.preventDefault();
        }
      }
    }
  }, [onImageUpload]);

  useEffect(() => {
    const zone = zoneRef.current;
    if (!zone) return;
    zone.addEventListener('paste', handlePaste);
    return () => zone.removeEventListener('paste', handlePaste);
  }, [handlePaste]);

  // Drag & drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };
  const handleDragLeave = () => setDragging(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = Array.from(e.dataTransfer.files).find(f => f.type.startsWith('image/'));
    if (file) onImageUpload(file);
  };

  const clearImage = (e: React.MouseEvent) => {
    e.stopPropagation();
    onImageClear();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className={cn("text-sm font-bold", labelColor)}>{label}</p>
        {focused && (
          <span className="text-[10px] text-zinc-600 flex items-center gap-1 animate-pulse">
            <Clipboard size={10} />
            Ctrl+V للصق
          </span>
        )}
      </div>

      {/* Drop zone */}
      <div
        ref={zoneRef}
        tabIndex={0}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onClick={() => { inputRef.current?.click(); zoneRef.current?.focus(); }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          "relative w-full h-44 rounded-2xl border-2 cursor-pointer transition-all overflow-hidden group outline-none",
          dragging
            ? "border-emerald-400 bg-emerald-500/10 scale-[1.01]"
            : focused
            ? "border-emerald-500/50 bg-zinc-900"
            : "border-dashed border-zinc-700 hover:border-zinc-500 bg-zinc-900",
          pasted && "border-emerald-500 bg-emerald-500/5"
        )}
      >
        {/* Paste flash overlay */}
        <AnimatePresence>
          {pasted && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 flex items-center justify-center bg-emerald-500/20 backdrop-blur-sm"
            >
              <div className="flex flex-col items-center gap-2">
                <Clipboard size={28} className="text-emerald-400" />
                <span className="text-xs font-bold text-emerald-400">تم اللصق ✓</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Drag overlay */}
        <AnimatePresence>
          {dragging && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex items-center justify-center bg-emerald-500/10"
            >
              <div className="flex flex-col items-center gap-2">
                <Upload size={28} className="text-emerald-400" />
                <span className="text-xs font-bold text-emerald-400">أسقط الصورة هنا</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {image ? (
          <>
            <img src={image} alt="" className="w-full h-full object-cover" />
            {/* Hover: change image */}
            <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-all flex flex-col items-center justify-center gap-2">
              <Upload size={20} className="text-white" />
              <span className="text-[11px] text-zinc-300">تغيير الصورة</span>
              <span className="text-[10px] text-zinc-500">أو Ctrl+V للصق جديدة</span>
            </div>
            {/* Clear button */}
            <button
              onClick={clearImage}
              className="absolute top-2 left-2 z-10 p-1 bg-black/70 hover:bg-red-600 rounded-lg transition-all opacity-0 group-hover:opacity-100"
            >
              <X size={12} className="text-white" />
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full gap-3 px-4 text-center">
            <div className={cn(
              "w-14 h-14 rounded-2xl flex items-center justify-center transition-all",
              focused ? "bg-emerald-500/15" : "bg-zinc-800"
            )}>
              <ImageIcon size={26} className={focused ? "text-emerald-400" : "text-zinc-600"} />
            </div>
            <div className="space-y-1">
              <p className="text-xs text-zinc-400 font-medium">ارفع أو الصق صورة البوست</p>
              <div className="flex items-center justify-center gap-2 text-[10px] text-zinc-600">
                <span className="px-1.5 py-0.5 bg-zinc-800 rounded text-zinc-500 font-mono">Ctrl+V</span>
                <span>·</span>
                <span>سحب وإفلات</span>
                <span>·</span>
                <span>رفع ملف</span>
              </div>
            </div>
          </div>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => e.target.files?.[0] && onImageUpload(e.target.files[0])}
        />
      </div>

      {/* Count input */}
      <div className="space-y-1">
        <label className="text-xs text-zinc-500">عدد الكومنتات</label>
        <input
          type="number"
          min={0}
          value={count}
          onChange={e => onCountChange(Number(e.target.value))}
          onFocus={() => setFocused(false)}
          className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 text-lg font-bold text-center focus:outline-none focus:border-emerald-500/50 transition-all"
          placeholder="0"
        />
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MsgSection — track message work sessions (start → end time)
// ═══════════════════════════════════════════════════════════════
function MsgSection({
  logs, showForm, msgStart, msgEnd, msgNote,
  onShowForm, onHideForm, onStartChange, onEndChange, onNoteChange,
  onAdd, onRemove,
}: {
  logs: MsgLog[];
  showForm: boolean;
  msgStart: string; msgEnd: string; msgNote: string;
  onShowForm: () => void; onHideForm: () => void;
  onStartChange: (v: string) => void;
  onEndChange: (v: string) => void;
  onNoteChange: (v: string) => void;
  onAdd: () => void;
  onRemove: (id: string) => void;
}) {
  const totalHours = logs.reduce((sum, l) => sum + calcHours(l.startTime, l.endTime), 0);
  const canAdd = msgStart && msgEnd && calcHours(msgStart, msgEnd) > 0;

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-3xl overflow-hidden" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/60">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center">
            <MessageSquare size={18} className="text-blue-400" />
          </div>
          <div>
            <p className="font-bold text-sm">متابعة الرسايل</p>
            <p className="text-xs text-zinc-600">وقت الشغل على الرسايل النهارده</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {totalHours > 0 && (
            <div className="flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 rounded-xl px-3 py-1.5">
              <Timer size={13} className="text-blue-400" />
              <span className="text-blue-400 font-black text-sm tabular-nums">{fmtHours(totalHours)}</span>
            </div>
          )}
          <button
            onClick={showForm ? onHideForm : onShowForm}
            className={cn(
              "flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all",
              showForm
                ? "bg-zinc-800 text-zinc-400"
                : "bg-blue-600 hover:bg-blue-500 text-white"
            )}
          >
            {showForm ? <X size={15} /> : <Plus size={15} />}
            {showForm ? 'إلغاء' : 'إضافة'}
          </button>
        </div>
      </div>

      {/* Add form */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-zinc-800/60"
          >
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500 flex items-center gap-1.5"><AlarmClock size={11}/>وقت البداية</label>
                  <input
                    type="time"
                    value={msgStart}
                    onChange={e => onStartChange(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 font-bold text-center focus:outline-none focus:border-blue-500/50 transition-all tabular-nums"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-zinc-500 flex items-center gap-1.5"><AlarmClock size={11}/>وقت النهاية</label>
                  <input
                    type="time"
                    value={msgEnd}
                    onChange={e => onEndChange(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 font-bold text-center focus:outline-none focus:border-blue-500/50 transition-all tabular-nums"
                  />
                </div>
              </div>

              {/* Live preview of duration */}
              {msgStart && msgEnd && (
                <div className={cn(
                  "text-center py-2 rounded-xl text-sm font-bold transition-all",
                  calcHours(msgStart, msgEnd) > 0
                    ? "text-blue-400 bg-blue-500/8 border border-blue-500/15"
                    : "text-red-400 bg-red-500/8 border border-red-500/15"
                )}>
                  {calcHours(msgStart, msgEnd) > 0
                    ? <><Timer size={14} className="inline ml-1.5" />{fmtHours(calcHours(msgStart, msgEnd))}</>
                    : 'وقت النهاية قبل البداية!'
                  }
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-zinc-500">ملاحظة (اختياري)</label>
                <input
                  type="text"
                  value={msgNote}
                  onChange={e => onNoteChange(e.target.value)}
                  placeholder="مثلاً: جلسة الصبح"
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-xl px-4 py-3 text-zinc-100 text-sm focus:outline-none focus:border-blue-500/50 transition-all"
                />
              </div>

              <button
                onClick={onAdd}
                disabled={!canAdd}
                className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2"
              >
                <CheckCircle2 size={17} /> تسجيل الجلسة
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Logs list */}
      {logs.length === 0 && !showForm ? (
        <div className="py-8 text-center">
          <Clock size={28} className="text-zinc-800 mx-auto mb-2" />
          <p className="text-zinc-700 text-sm">لم تسجّل أي جلسة رسايل بعد</p>
        </div>
      ) : (
        <div className="p-4 space-y-2">
          {logs.map((log, i) => {
            const hrs = calcHours(log.startTime, log.endTime);
            return (
              <motion.div
                key={log.id}
                layout
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex items-center gap-4 bg-zinc-900/60 border border-zinc-800 rounded-2xl px-4 py-3"
              >
                <div className="w-8 h-8 rounded-xl bg-blue-500/10 flex items-center justify-center flex-shrink-0 text-xs font-black text-blue-400">
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-sm text-zinc-300 tabular-nums">
                      {log.startTime} → {log.endTime}
                    </span>
                    <span className="text-blue-400 font-bold text-sm">{fmtHours(hrs)}</span>
                  </div>
                  {log.note && <p className="text-xs text-zinc-600 mt-0.5 truncate">{log.note}</p>}
                </div>
                <button
                  onClick={() => onRemove(log.id)}
                  className="p-1.5 hover:bg-red-500/10 hover:text-red-400 text-zinc-700 rounded-lg transition-all flex-shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </motion.div>
            );
          })}

          {/* Total bar */}
          {logs.length > 1 && (
            <div className="flex items-center justify-between bg-blue-500/8 border border-blue-500/15 rounded-2xl px-4 py-3 mt-1">
              <span className="text-xs text-zinc-500 flex items-center gap-1.5"><Timer size={12}/>إجمالي وقت الرسايل</span>
              <span className="text-blue-400 font-black text-lg tabular-nums">{fmtHours(totalHours)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// TasksSection — required tasks checklist
// ═══════════════════════════════════════════════════════════════
function TasksSection({
  templates, completed, onToggle,
}: {
  templates: TaskTemplate[];
  completed: string[];
  onToggle: (id: string) => void;
}) {
  const doneCount = templates.filter(t => completed.includes(t.id)).length;
  const allDone = doneCount === templates.length;

  return (
    <div className="bg-zinc-950 border border-zinc-800 rounded-3xl overflow-hidden" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/60">
        <div className="flex items-center gap-3">
          <div className={cn(
            "w-9 h-9 rounded-xl flex items-center justify-center transition-all",
            allDone ? "bg-emerald-500/20" : "bg-amber-500/10"
          )}>
            <ListChecks size={18} className={allDone ? "text-emerald-400" : "text-amber-400"} />
          </div>
          <div>
            <p className="font-bold text-sm">المهمات المطلوبة</p>
            <p className="text-xs text-zinc-600">خلّص اللي خلصته من مهام النهارده</p>
          </div>
        </div>
        <div className={cn(
          "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-black tabular-nums transition-all",
          allDone
            ? "bg-emerald-500/12 border border-emerald-500/20 text-emerald-400"
            : "bg-zinc-800 text-zinc-400"
        )}>
          {allDone && <CheckCircle2 size={13} />}
          {doneCount}/{templates.length}
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-1 bg-zinc-900">
        <motion.div
          className={cn("h-full rounded-full transition-colors", allDone ? "bg-emerald-500" : "bg-amber-500")}
          initial={{ width: 0 }}
          animate={{ width: `${(doneCount / templates.length) * 100}%` }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
      </div>

      {/* Task list */}
      <div className="p-4 space-y-2">
        {templates.map(t => {
          const done = completed.includes(t.id);
          return (
            <motion.button
              key={t.id}
              layout
              onClick={() => onToggle(t.id)}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "w-full flex items-center gap-4 px-4 py-3.5 rounded-2xl border text-right transition-all",
                done
                  ? "bg-emerald-500/8 border-emerald-500/25 text-emerald-300"
                  : "bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:bg-zinc-900"
              )}
            >
              <div className={cn(
                "w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 transition-all",
                done ? "bg-emerald-500 text-black" : "bg-zinc-800 text-zinc-600"
              )}>
                {done
                  ? <CheckCircle2 size={15} className="stroke-[2.5]" />
                  : <Square size={13} />
                }
              </div>
              <span className={cn("flex-1 font-semibold text-sm", done && "line-through opacity-70")}>{t.name}</span>
              <AnimatePresence>
                {done && (
                  <motion.span
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.5 }}
                    className="text-[10px] text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 rounded-full px-2 py-0.5 flex-shrink-0"
                  >
                    تم ✓
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}

        {allDone && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center py-3 text-emerald-400 text-sm font-bold flex items-center justify-center gap-2"
          >
            <CheckCircle2 size={16} /> أنجزت كل المهمات المطلوبة! 🎉
          </motion.div>
        )}
      </div>
    </div>
  );
}

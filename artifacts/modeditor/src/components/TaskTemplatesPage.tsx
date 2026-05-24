import React, { useState, useRef } from 'react';
import { ListTodo, Plus, Pencil, Trash2, Check, X, GripVertical, Search } from 'lucide-react';
import { TaskTemplate } from '../types';
import { useData } from '../context/DataContext';
import { cn } from '../utils';
import { motion, AnimatePresence } from 'motion/react';

export default function TaskTemplatesPage() {
  const { taskTemplates, addTaskTemplate, updateTaskTemplate, deleteTaskTemplate } = useData();

  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const newInputRef = useRef<HTMLInputElement>(null);

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 2500);
  };

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    try {
      await addTaskTemplate(name);
      setNewName('');
      setAdding(false);
      showMsg('ok', `تمت إضافة "${name}"`);
    } catch { showMsg('err', 'فشل الإضافة'); }
  };

  const startEdit = (t: TaskTemplate) => {
    setEditingId(t.id);
    setEditName(t.name);
  };

  const handleSaveEdit = async (id: string) => {
    const name = editName.trim();
    if (!name) return;
    try {
      await updateTaskTemplate(id, name);
      setEditingId(null);
      showMsg('ok', 'تم التعديل');
    } catch { showMsg('err', 'فشل التعديل'); }
  };

  const handleDelete = async (t: TaskTemplate) => {
    if (!confirm(`حذف المهمة "${t.name}"؟`)) return;
    try {
      await deleteTaskTemplate(t.id);
      showMsg('ok', `تم حذف "${t.name}"`);
    } catch { showMsg('err', 'فشل الحذف'); }
  };

  const filtered = taskTemplates.filter(t =>
    !search || t.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 pb-20 max-w-2xl" dir="rtl">
      {/* Toast */}
      <AnimatePresence>
        {msg && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className={cn(
              'fixed top-8 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-sm font-bold border flex items-center gap-2',
              msg.type === 'ok'
                ? 'bg-emerald-950 border-emerald-600 text-emerald-300'
                : 'bg-red-950 border-red-600 text-red-300'
            )}
          >
            {msg.type === 'ok' ? <Check size={16} /> : <X size={16} />}
            {msg.text}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="flex justify-between items-end gap-4 flex-wrap">
        <div>
          <h2 className="text-3xl font-bold flex items-center gap-3">
            <ListTodo className="text-emerald-400" size={30} />
            قوالب المهام اليومية
          </h2>
          <p className="text-zinc-500 mt-1">
            {taskTemplates.length} مهمة مضافة — تُستخدم في توزيع المهام اليومي
          </p>
        </div>
        <button
          onClick={() => { setAdding(true); setTimeout(() => newInputRef.current?.focus(), 50); }}
          className="btn-primary bg-emerald-600 hover:bg-emerald-700 flex items-center gap-2"
        >
          <Plus size={18} />
          إضافة مهمة جديدة
        </button>
      </header>

      {/* Add new row */}
      <AnimatePresence>
        {adding && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="dark-card flex items-center gap-3 border border-emerald-500/30">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center flex-shrink-0">
                <Plus size={16} className="text-emerald-400" />
              </div>
              <input
                ref={newInputRef}
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') handleAdd();
                  if (e.key === 'Escape') { setAdding(false); setNewName(''); }
                }}
                placeholder="اسم المهمة الجديدة..."
                className="input-field flex-1 text-sm py-2"
              />
              <button
                onClick={handleAdd}
                disabled={!newName.trim()}
                className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 transition-all"
              >
                <Check size={16} />
              </button>
              <button
                onClick={() => { setAdding(false); setNewName(''); }}
                className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-all"
              >
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search */}
      {taskTemplates.length > 5 && (
        <div className="relative">
          <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-600" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="بحث في المهام..."
            className="input-field w-full text-sm pr-9 py-2"
          />
        </div>
      )}

      {/* Tasks list */}
      <div className="dark-card p-0 overflow-hidden divide-y divide-zinc-800">
        <AnimatePresence>
          {filtered.map((t, i) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-900/50 group transition-all"
            >
              {/* Index */}
              <span className="text-zinc-700 text-xs font-bold w-6 text-center flex-shrink-0">
                {i + 1}
              </span>

              {/* Name / Edit inline */}
              {editingId === t.id ? (
                <input
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') handleSaveEdit(t.id);
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                  autoFocus
                  className="input-field flex-1 text-sm py-1.5"
                />
              ) : (
                <span className="flex-1 text-sm font-medium text-zinc-200">{t.name}</span>
              )}

              {/* Actions */}
              <div className="flex items-center gap-1 flex-shrink-0">
                {editingId === t.id ? (
                  <>
                    <button
                      onClick={() => handleSaveEdit(t.id)}
                      className="p-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 text-emerald-400 hover:text-white transition-all"
                    >
                      <Check size={14} />
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-all"
                    >
                      <X size={14} />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => startEdit(t)}
                      className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-zinc-800 text-zinc-500 hover:text-amber-400 transition-all"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => handleDelete(t)}
                      className="p-1.5 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-red-500/10 text-zinc-500 hover:text-red-400 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {filtered.length === 0 && (
          <div className="py-16 text-center text-zinc-600 text-sm">
            {search ? 'لا توجد مهام تطابق البحث' : 'لا توجد قوالب مهام بعد. أضف أولى المهام.'}
          </div>
        )}
      </div>

      {/* Footer hint */}
      {taskTemplates.length > 0 && (
        <p className="text-xs text-zinc-600 text-center">
          اضغط على ✏️ لتعديل اسم المهمة مباشرة • Enter لحفظ • Esc للإلغاء
        </p>
      )}
    </div>
  );
}

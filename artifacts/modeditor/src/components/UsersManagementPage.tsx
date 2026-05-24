import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { Plus, Pencil, Trash2, Shield, User, Eye, EyeOff, X, Save, Key, Link } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../utils';

interface SystemUser {
  id: number;
  username: string;
  role: 'admin' | 'employee';
  display_name: string;
  permissions: Record<string, boolean>;
  employee_id?: string | null;
}

interface Employee {
  id: string;
  name: string;
}

const PERMISSIONS = [
  { key: 'dashboard', label: 'الداش بورد' },
  { key: 'assignment', label: 'توزيع المهام' },
  { key: 'session', label: 'تسجيل جلسة' },
  { key: 'employees', label: 'الموظفين والبروفايلات' },
  { key: 'mistakes', label: 'خزنة الأخطاء (QC)' },
  { key: 'employee-of-month', label: 'موظف الشهر' },
  { key: 'archive', label: 'الأرشيف' },
  { key: 'settings', label: 'إدارة البيانات' },
];

const emptyForm = {
  username: '',
  password: '',
  display_name: '',
  role: 'employee' as 'admin' | 'employee',
  permissions: {} as Record<string, boolean>,
  employee_id: '' as string,
};

export default function UsersManagementPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<number | null>(null);

  const loadData = async () => {
    try {
      const [usersData, employeesData] = await Promise.all([
        api.getUsers(),
        api.getEmployees(),
      ]);
      setUsers(usersData);
      setEmployees(employeesData);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => { loadData(); }, []);

  const openAdd = () => {
    setEditingUser(null);
    setForm(emptyForm);
    setError('');
    setShowModal(true);
  };

  const openEdit = (u: SystemUser) => {
    setEditingUser(u);
    setForm({
      username: u.username,
      password: '',
      display_name: u.display_name,
      role: u.role,
      permissions: { ...u.permissions },
      employee_id: u.employee_id || '',
    });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.username || !form.display_name) { setError('يرجى ملء الحقول المطلوبة'); return; }
    if (!editingUser && !form.password) { setError('كلمة المرور مطلوبة عند إنشاء مستخدم جديد'); return; }
    setLoading(true);
    setError('');
    try {
      const payload = {
        ...form,
        permissions: form.role === 'admin' ? { all: true } : form.permissions,
        employee_id: form.employee_id || null,
      };
      if (editingUser) {
        await api.updateUser(editingUser.id, payload);
      } else {
        await api.createUser(payload);
      }
      await loadData();
      setShowModal(false);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deleteUser(id);
      await loadData();
      setDeleteConfirm(null);
    } catch (err: unknown) {
      alert((err as Error).message);
    }
  };

  const togglePermission = (key: string) => {
    setForm(prev => ({ ...prev, permissions: { ...prev.permissions, [key]: !prev.permissions[key] } }));
  };

  const linkedEmployeeId = (u: SystemUser) => u.employee_id;
  const linkedEmployeeName = (u: SystemUser) => employees.find(e => e.id === u.employee_id)?.name;

  return (
    <div className="space-y-8 pb-20">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold">إدارة المستخدمين</h2>
          <p className="text-zinc-500 mt-2">أضف وعدل صلاحيات المستخدمين في النظام</p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all">
          <Plus size={20} />
          مستخدم جديد
        </button>
      </header>

      <div className="grid gap-4">
        {users.map(u => (
          <motion.div key={u.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className={cn("w-12 h-12 rounded-full flex items-center justify-center font-bold text-white text-lg", u.role === 'admin' ? 'bg-emerald-600' : 'bg-zinc-700')}>
                {u.display_name.charAt(0)}
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-lg">{u.display_name}</p>
                  {u.role === 'admin' && <span className="flex items-center gap-1 text-xs text-emerald-500 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full"><Shield size={10} /> مدير</span>}
                  {u.role === 'employee' && linkedEmployeeId(u) && (
                    <span className="flex items-center gap-1 text-xs text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded-full">
                      <Link size={10} /> {linkedEmployeeName(u) || 'موظف مرتبط'}
                    </span>
                  )}
                </div>
                <p className="text-zinc-500 text-sm">@{u.username}</p>
                {u.role === 'employee' && !u.permissions.all && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {PERMISSIONS.filter(p => u.permissions[p.key]).map(p => (
                      <span key={p.key} className="text-[10px] bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded-full">{p.label}</span>
                    ))}
                    {PERMISSIONS.filter(p => u.permissions[p.key]).length === 0 && (
                      <span className="text-[10px] text-zinc-500">بوابة الموظف فقط</span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => openEdit(u)} className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-xl transition-all text-zinc-300">
                <Pencil size={16} />
              </button>
              {u.username !== currentUser?.username && (
                deleteConfirm === u.id ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-red-400">تأكيد الحذف؟</span>
                    <button onClick={() => handleDelete(u.id)} className="px-3 py-1 bg-red-600 text-white text-xs rounded-lg">نعم</button>
                    <button onClick={() => setDeleteConfirm(null)} className="px-3 py-1 bg-zinc-700 text-white text-xs rounded-lg">لا</button>
                  </div>
                ) : (
                  <button onClick={() => setDeleteConfirm(u.id)} className="p-2 bg-zinc-800 hover:bg-red-500/20 rounded-xl transition-all text-zinc-500 hover:text-red-400">
                    <Trash2 size={16} />
                  </button>
                )
              )}
            </div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {showModal && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} className="bg-zinc-950 border border-zinc-800 rounded-3xl p-8 w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold">{editingUser ? 'تعديل مستخدم' : 'إضافة مستخدم جديد'}</h3>
                <button onClick={() => setShowModal(false)} className="p-2 hover:bg-zinc-800 rounded-xl transition-all"><X size={20} /></button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-500 uppercase">الاسم المعروض *</label>
                    <input value={form.display_name} onChange={e => setForm(p => ({ ...p, display_name: e.target.value }))} className="input-field w-full" placeholder="مثال: أحمد محمد" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs text-zinc-500 uppercase">اسم المستخدم *</label>
                    <div className="relative">
                      <User size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                      <input value={form.username} onChange={e => setForm(p => ({ ...p, username: e.target.value }))} className="input-field w-full pr-8" placeholder="مثال: ahmed" />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-zinc-500 uppercase">{editingUser ? 'كلمة المرور (اتركها فارغة للإبقاء عليها)' : 'كلمة المرور *'}</label>
                  <div className="relative">
                    <Key size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} className="input-field w-full pr-8 pl-10" placeholder="أدخل كلمة المرور" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs text-zinc-500 uppercase">الدور</label>
                  <div className="flex gap-3">
                    {[{ value: 'employee', label: 'موظف' }, { value: 'admin', label: 'مدير' }].map(r => (
                      <button key={r.value} type="button" onClick={() => setForm(p => ({ ...p, role: r.value as 'admin' | 'employee' }))}
                        className={cn("flex-1 py-2 rounded-xl border transition-all font-medium text-sm", form.role === r.value ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-zinc-900 border-zinc-700 text-zinc-400')}>
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                {form.role === 'employee' && (
                  <>
                    {/* Link to employee record */}
                    <div className="space-y-1">
                      <label className="text-xs text-zinc-500 uppercase flex items-center gap-1">
                        <Link size={11} /> ربط ببروفايل موظف (اختياري)
                      </label>
                      <select
                        value={form.employee_id}
                        onChange={e => setForm(p => ({ ...p, employee_id: e.target.value }))}
                        className="input-field w-full bg-zinc-900"
                      >
                        <option value="">— بدون ربط —</option>
                        {employees.map(emp => (
                          <option key={emp.id} value={emp.id}>{emp.name}</option>
                        ))}
                      </select>
                      <p className="text-[10px] text-zinc-600">عند الربط، سيظهر للموظف بياناته وسجلاته في بوابته</p>
                    </div>

                    {/* Permissions */}
                    <div className="space-y-2">
                      <label className="text-xs text-zinc-500 uppercase">صلاحيات لوحة الإدارة (اختياري)</label>
                      <p className="text-[10px] text-zinc-600">لو مفيش صلاحيات، الموظف هيشوف بوابته الخاصة فقط</p>
                      <div className="space-y-2">
                        {PERMISSIONS.map(p => (
                          <label key={p.key} className="flex items-center justify-between p-3 bg-zinc-900 rounded-xl cursor-pointer hover:bg-zinc-800 transition-all">
                            <span className="text-sm font-medium">{p.label}</span>
                            <div onClick={() => togglePermission(p.key)} className={cn("w-10 h-5 rounded-full transition-all relative cursor-pointer", form.permissions[p.key] ? 'bg-emerald-600' : 'bg-zinc-700')}>
                              <div className={cn("absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all", form.permissions[p.key] ? 'right-0.5' : 'right-5')} />
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {error && <p className="text-red-400 text-sm">{error}</p>}

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium rounded-xl transition-all">إلغاء</button>
                  <button type="submit" disabled={loading} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                    {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><Save size={16} /> {editingUser ? 'حفظ التعديلات' : 'إنشاء المستخدم'}</>}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

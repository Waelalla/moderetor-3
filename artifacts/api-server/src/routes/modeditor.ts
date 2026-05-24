import { Router } from "express";
import { pool } from "@workspace/db";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import webpush from "web-push";

// Configure VAPID for modeditor push
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY ?? "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY ?? "";
if (vapidPublicKey && vapidPrivateKey) {
  try {
    webpush.setVapidDetails("mailto:admin@dagga.local", vapidPublicKey, vapidPrivateKey);
  } catch {
    console.warn("[modeditor/push] VAPID setup failed");
  }
}

const router = Router();
const JWT_SECRET = process.env.MOD_JWT_SECRET || "dajja_management_secret_2024_secure_key";

// Cairo timezone helpers — server runs UTC, all recorded times must be Egypt local time
const TZ = "Africa/Cairo";
function cairoDate(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ }); // YYYY-MM-DD
}
function cairoTime(): string {
  return new Date().toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }); // HH:MM
}
function cairoMonth(): string {
  return cairoDate().slice(0, 7); // YYYY-MM
}
function cairoISO(): string {
  // Full ISO-like timestamp in Cairo local time, e.g. "2026-05-24T13:45:00"
  const now = new Date();
  const d = now.toLocaleDateString("en-CA", { timeZone: TZ });
  const t = now.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  return `${d}T${t}`;
}

async function initModeditorTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS mod_users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'employee',
      display_name TEXT NOT NULL,
      permissions JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_settings (id INT PRIMARY KEY, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_employees (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_sessions (id TEXT PRIMARY KEY, employee_id TEXT, date TEXT, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_reports (id TEXT PRIMARY KEY, date TEXT, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_monthly_reports (id TEXT PRIMARY KEY, month TEXT, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_assignments (id TEXT PRIMARY KEY, employee_id TEXT, date TEXT, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_task_templates (id TEXT PRIMARY KEY, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_mistakes (id TEXT PRIMARY KEY, employee_id TEXT, date TEXT, data JSONB NOT NULL)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS mod_employee_of_month (
    id TEXT PRIMARY KEY,
    employee_id TEXT NOT NULL,
    month TEXT NOT NULL,
    notes TEXT,
    image TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by TEXT
  )`);

  await pool.query(`ALTER TABLE mod_users ADD COLUMN IF NOT EXISTS employee_id TEXT`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mod_attendance (
      id TEXT PRIMARY KEY,
      employee_id TEXT NOT NULL,
      user_id INTEGER,
      date TEXT NOT NULL,
      clock_in TEXT,
      clock_out TEXT,
      break_start TEXT,
      break_end TEXT,
      break_minutes INTEGER DEFAULT 0,
      total_work_minutes INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending',
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS mod_attendance_emp_date ON mod_attendance (employee_id, date)`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mod_comment_sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      employee_id TEXT,
      date TEXT NOT NULL,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS mod_push_subscriptions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth_key TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);

  // Seed admin user
  const adminExists = await pool.query("SELECT id FROM mod_users WHERE role = 'admin' LIMIT 1");
  if (adminExists.rows.length === 0) {
    const hashed = await bcrypt.hash("123", 10);
    await pool.query(
      "INSERT INTO mod_users (username, password, role, display_name, permissions) VALUES ($1, $2, $3, $4, $5)",
      ["admin", hashed, "admin", "المدير", JSON.stringify({ all: true })]
    );
    console.log("Modeditor: default admin created (admin / 123)");
  }

  // Seed default task templates
  const hasTmpl = await pool.query("SELECT id FROM mod_task_templates LIMIT 1");
  if (hasTmpl.rows.length === 0) {
    const defaults = [
      { id: "messages", name: "رسايل البيدج" },
      { id: "negative", name: "كومنتات سلبية" },
      { id: "singles", name: "كومنتات سناجل" },
      { id: "birthdays", name: "أعياد الميلاد" },
      { id: "sponsored", name: "بوستات متمولة" },
    ];
    for (const t of defaults) {
      await pool.query("INSERT INTO mod_task_templates (id, data) VALUES ($1, $2) ON CONFLICT DO NOTHING", [t.id, JSON.stringify(t)]);
    }
  }

  // Seed default settings
  const hasSettings = await pool.query("SELECT id FROM mod_settings WHERE id = 1");
  if (hasSettings.rows.length === 0) {
    await pool.query("INSERT INTO mod_settings (id, data) VALUES (1, $1)", [
      JSON.stringify({
        name: "اسم الشركة", managerName: "المدير", logo: "",
        commentToMessageFactor: 2, commentsPerMinuteTarget: 3,
        avgMessagesPerHourTarget: 200, expectedMessagesPerMinute: 4,
        normalMistakeDeduction: 2, averageMistakeDeduction: 5, criticalMistakeDeduction: 15,
      }),
    ]);
  }
}

// Auth middleware
function auth(req: any, res: any, next: any) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Unauthorized" });
  try {
    req.modUser = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
}

function adminOnly(req: any, res: any, next: any) {
  if (req.modUser.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}

// Auth routes
router.post("/modeditor/auth/login", async (req, res): Promise<void> => {
  try {
    const { username, password } = req.body;
    const result = await pool.query("SELECT * FROM mod_users WHERE username = $1", [username]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.status(401).json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      return;
    }
    const perms = typeof user.permissions === "string" ? JSON.parse(user.permissions) : user.permissions;
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role, display_name: user.display_name, permissions: perms, employee_id: user.employee_id || null },
      JWT_SECRET,
      { expiresIn: "7d" }
    );
    res.json({ token, user: { id: user.id, username: user.username, role: user.role, display_name: user.display_name, permissions: perms, employee_id: user.employee_id || null } });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── Push Notification routes ─────────────────────────────────────────────────

router.get("/modeditor/push/vapid-key", auth, (_req, res): void => {
  if (!vapidPublicKey) { res.status(503).json({ error: "Push notifications not configured" }); return; }
  res.json({ publicKey: vapidPublicKey });
});

router.post("/modeditor/push/subscribe", auth, async (req: any, res): Promise<void> => {
  try {
    const { endpoint, keys } = req.body as { endpoint: string; keys: { p256dh: string; auth: string } };
    if (!endpoint || !keys?.p256dh || !keys?.auth) { res.status(400).json({ error: "endpoint و keys مطلوبان" }); return; }
    await pool.query(
      `INSERT INTO mod_push_subscriptions (user_id, endpoint, p256dh, auth_key)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (endpoint) DO UPDATE SET user_id=$1, p256dh=$3, auth_key=$4`,
      [req.modUser.id, endpoint, keys.p256dh, keys.auth]
    );
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/push/subscribe", auth, async (req: any, res): Promise<void> => {
  try {
    const { endpoint } = req.body as { endpoint: string };
    if (endpoint) await pool.query("DELETE FROM mod_push_subscriptions WHERE endpoint=$1", [endpoint]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/push/test", auth, async (req: any, res): Promise<void> => {
  try {
    const subs = await pool.query("SELECT * FROM mod_push_subscriptions WHERE user_id=$1", [req.modUser.id]);
    if (!subs.rows.length) { res.status(404).json({ error: "لا يوجد اشتراك للإشعارات" }); return; }
    const payload = JSON.stringify({ title: "اختبار الإشعارات", body: "تم تفعيل الإشعارات بنجاح! 🎉", icon: "/logo.png" });
    for (const sub of subs.rows) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload);
      } catch (sendErr: any) {
        if (sendErr.statusCode === 404 || sendErr.statusCode === 410) {
          await pool.query("DELETE FROM mod_push_subscriptions WHERE id=$1", [sub.id]);
        }
      }
    }
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Helper: send push to a modeditor user (used by other routes)
export async function sendModPushToUser(userId: number, title: string, body: string, link?: string) {
  if (!vapidPublicKey || !vapidPrivateKey) return;
  try {
    const subs = await pool.query("SELECT * FROM mod_push_subscriptions WHERE user_id=$1", [userId]);
    const payload = JSON.stringify({ title, body, icon: "/logo.png", link });
    for (const sub of subs.rows) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } }, payload);
      } catch (sendErr: any) {
        if (sendErr.statusCode === 404 || sendErr.statusCode === 410) {
          await pool.query("DELETE FROM mod_push_subscriptions WHERE id=$1", [sub.id]);
        }
      }
    }
  } catch { /* silent */ }
}

// Users routes
router.get("/modeditor/users", auth, adminOnly, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT id, username, role, display_name, permissions, employee_id, created_at FROM mod_users");
    res.json(result.rows.map((u) => ({ ...u, permissions: typeof u.permissions === "string" ? JSON.parse(u.permissions) : u.permissions })));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/users", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    const { username, password, role, display_name, permissions, employee_id } = req.body;
    if (!username || !password || !display_name) { res.status(400).json({ error: "البيانات غير مكتملة" }); return; }
    const hashed = await bcrypt.hash(password, 10);
    const result = await pool.query(
      "INSERT INTO mod_users (username, password, role, display_name, permissions, employee_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [username, hashed, role || "employee", display_name, JSON.stringify(permissions || {}), employee_id || null]
    );
    res.json({ id: result.rows[0].id, username, role: role || "employee", display_name, permissions: permissions || {}, employee_id: employee_id || null });
  } catch (e: any) { res.status(400).json({ error: "اسم المستخدم موجود مسبقاً" }); }
});

router.put("/modeditor/users/:id", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    const { username, password, role, display_name, permissions, employee_id } = req.body;
    const existing = await pool.query("SELECT * FROM mod_users WHERE id = $1", [req.params.id]);
    const user = existing.rows[0];
    if (!user) { res.status(404).json({ error: "المستخدم غير موجود" }); return; }
    const newPassword = password ? await bcrypt.hash(password, 10) : user.password;
    const existingPerms = typeof user.permissions === "string" ? JSON.parse(user.permissions) : user.permissions;
    await pool.query(
      "UPDATE mod_users SET username=$1, password=$2, role=$3, display_name=$4, permissions=$5, employee_id=$6 WHERE id=$7",
      [username || user.username, newPassword, role || user.role, display_name || user.display_name,
       JSON.stringify(permissions !== undefined ? permissions : existingPerms),
       employee_id !== undefined ? (employee_id || null) : user.employee_id,
       req.params.id]
    );
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/users/:id", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_users WHERE id = $1 AND role != 'admin'", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Settings
router.get("/modeditor/settings", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_settings WHERE id = 1");
    const row = result.rows[0];
    res.json(row ? (typeof row.data === "string" ? JSON.parse(row.data) : row.data) : {});
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put("/modeditor/settings", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("UPDATE mod_settings SET data = $1 WHERE id = 1", [JSON.stringify(req.body)]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employees
router.get("/modeditor/employees", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_employees");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/employees", auth, async (req, res): Promise<void> => {
  try {
    const emp = req.body;
    await pool.query("INSERT INTO mod_employees (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = $2", [emp.id, JSON.stringify(emp)]);
    res.json(emp);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put("/modeditor/employees/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("UPDATE mod_employees SET data = $1 WHERE id = $2", [JSON.stringify(req.body), req.params.id]);
    res.json(req.body);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/employees/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_employees WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Sessions
router.get("/modeditor/sessions", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_sessions");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/sessions", auth, async (req, res): Promise<void> => {
  try {
    const s = req.body;
    await pool.query("INSERT INTO mod_sessions (id, employee_id, date, data) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET data = $4",
      [s.id, s.employeeId, s.date, JSON.stringify(s)]);
    res.json(s);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/sessions/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_sessions WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Reports
router.get("/modeditor/reports", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_reports");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/reports", auth, async (req, res): Promise<void> => {
  try {
    const r = req.body;
    await pool.query("INSERT INTO mod_reports (id, date, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET data = $3",
      [r.id, r.date, JSON.stringify(r)]);
    res.json(r);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/reports/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_reports WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Monthly Reports
router.get("/modeditor/monthly-reports", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_monthly_reports");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/monthly-reports", auth, async (req, res): Promise<void> => {
  try {
    const r = req.body;
    await pool.query("INSERT INTO mod_monthly_reports (id, month, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO UPDATE SET data = $3",
      [r.id, r.month, JSON.stringify(r)]);
    res.json(r);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/monthly-reports/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_monthly_reports WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Assignments
router.get("/modeditor/assignments", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_assignments");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/assignments", auth, async (req, res): Promise<void> => {
  try {
    const a = req.body;
    await pool.query("INSERT INTO mod_assignments (id, employee_id, date, data) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET data = $4",
      [a.id, a.employeeId, a.date, JSON.stringify(a)]);
    res.json(a);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/assignments/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_assignments WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Task Templates
router.get("/modeditor/task-templates", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_task_templates");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/task-templates", auth, async (req, res): Promise<void> => {
  try {
    const t = req.body;
    await pool.query("INSERT INTO mod_task_templates (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = $2",
      [t.id, JSON.stringify(t)]);
    res.json(t);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/task-templates/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_task_templates WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Mistakes
router.get("/modeditor/mistakes", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT data FROM mod_mistakes");
    res.json(result.rows.map((r) => (typeof r.data === "string" ? JSON.parse(r.data) : r.data)));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/mistakes", auth, async (req, res): Promise<void> => {
  try {
    const m = req.body;
    await pool.query("INSERT INTO mod_mistakes (id, employee_id, date, data) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET data = $4",
      [m.id, m.employeeId, m.date, JSON.stringify(m)]);
    res.json(m);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/mistakes/:id", auth, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_mistakes WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Leaderboard / Scoring ──────────────────────────────────────────────────
router.get("/modeditor/leaderboard", auth, async (req, res): Promise<void> => {
  try {
    const month = (req.query.month as string) || cairoMonth();

    const [settingsRes, sessionsRes, mistakesRes, assignmentsRes, employeesRes] = await Promise.all([
      pool.query("SELECT data FROM mod_settings WHERE id = 1"),
      pool.query("SELECT employee_id, data FROM mod_sessions WHERE date LIKE $1", [`${month}%`]),
      pool.query("SELECT employee_id, data FROM mod_mistakes WHERE date LIKE $1", [`${month}%`]),
      pool.query("SELECT employee_id, data FROM mod_assignments WHERE date LIKE $1", [`${month}%`]),
      pool.query("SELECT data FROM mod_employees"),
    ]);

    const settings = settingsRes.rows[0]?.data || {};
    const msgTarget: number = settings.avgMessagesPerHourTarget || 200;
    const cpmTarget: number = settings.commentsPerMinuteTarget || 3;
    const normalDed: number = settings.normalMistakeDeduction || 2;
    const avgDed: number = settings.averageMistakeDeduction || 5;
    const critDed: number = settings.criticalMistakeDeduction || 15;

    const employees: any[] = employeesRes.rows.map((r) =>
      typeof r.data === "string" ? JSON.parse(r.data) : r.data
    );

    if (employees.length === 0) {
      res.json({ leaderboard: [], suggested: null, month });
      return;
    }

    const parse = (row: any) =>
      typeof row.data === "string" ? JSON.parse(row.data) : row.data;

    const sessionsByEmp: Record<string, any[]> = {};
    const mistakesByEmp: Record<string, any[]> = {};
    const assignmentsByEmp: Record<string, any[]> = {};

    for (const row of sessionsRes.rows) {
      const d = parse(row);
      const id = row.employee_id || d.employeeId;
      (sessionsByEmp[id] ??= []).push(d);
    }
    for (const row of mistakesRes.rows) {
      const d = parse(row);
      const id = row.employee_id || d.employeeId;
      (mistakesByEmp[id] ??= []).push(d);
    }
    for (const row of assignmentsRes.rows) {
      const d = parse(row);
      const id = row.employee_id || d.employeeId;
      (assignmentsByEmp[id] ??= []).push(d);
    }

    const maxSessions = Math.max(...employees.map((e) => (sessionsByEmp[e.id] || []).length), 1);

    const leaderboard = employees.map((emp) => {
      const sessions: any[] = sessionsByEmp[emp.id] || [];
      const mistakes: any[] = mistakesByEmp[emp.id] || [];
      const assignments: any[] = assignmentsByEmp[emp.id] || [];

      // 1. الفاعلية (40 pts) — avg messages/hour vs target
      const msgSessions = sessions.filter((s) => s.messagesEnabled && (s.avgMessagesPerHour || 0) > 0);
      let effectiveness = 0;
      if (msgSessions.length > 0) {
        const avg = msgSessions.reduce((sum, s) => sum + (s.avgMessagesPerHour || 0), 0) / msgSessions.length;
        effectiveness = Math.min(40, Math.round((avg / msgTarget) * 40));
      }

      // 2. السرعة (20 pts) — combined message speed + comment speed per session
      // Each session contributes a speed ratio from whichever work types were active.
      // Message speed:  avgMessagesPerHour / msgTarget
      // Comment speed:  (comments / commentWorkMinutes) / cpmTarget
      // Session ratio = average of available ratios; final = average across sessions × 20
      let speedRatioSum = 0;
      let speedSessionCount = 0;
      for (const s of sessions) {
        const sessionRatios: number[] = [];

        // Message speed component — use if the session recorded a non-zero msg rate
        const msgPerHour: number = s.avgMessagesPerHour || 0;
        if (msgPerHour > 0) {
          sessionRatios.push(msgPerHour / msgTarget);
        }

        // Comment speed component — use if the session has comment work time + entries
        const commentMin: number = s.commentWorkMinutes || 0;
        if (s.commentsEnabled && commentMin > 0) {
          const entries: any[] = s.commentEntries || [];
          const totalComments: number = entries.reduce((cs: number, e: any) => cs + (e.total || 0), 0);
          if (totalComments > 0) {
            sessionRatios.push((totalComments / commentMin) / cpmTarget);
          }
        }

        if (sessionRatios.length > 0) {
          speedRatioSum += sessionRatios.reduce((a, b) => a + b, 0) / sessionRatios.length;
          speedSessionCount++;
        }
      }
      const speed =
        speedSessionCount > 0
          ? Math.min(20, Math.round((speedRatioSum / speedSessionCount) * 20))
          : 0;

      // 3. الجودة (20 pts) — fewer / lighter mistakes = higher score
      // Use the stored deduction % on each mistake (configured in settings) as direct quality point loss.
      // e.g. normal=2% → -2 pts, average=5% → -5 pts, critical=15% → -15 pts (out of 20 max)
      const qualityDed = mistakes.reduce((sum, m) => {
        // prefer the stored per-mistake deduction value; fall back to settings-based defaults
        const pts =
          typeof m.deduction === "number" && m.deduction > 0
            ? m.deduction
            : m.severity === "critical"
            ? critDed
            : m.severity === "average"
            ? avgDed
            : normalDed;
        return sum + pts;
      }, 0);
      const quality = Math.max(0, 20 - qualityDed);

      // Also compute raw mistake impact for reporting
      const mistakeImpact = qualityDed;

      // 4. الالتزام (10 pts) — sessions count relative to busiest employee this month
      const commitment =
        sessions.length === 0 ? 0 : Math.min(10, Math.round((sessions.length / maxSessions) * 10));

      // 5. الإنجاز (10 pts) — task assignments completion rate
      let achievement = sessions.length > 0 ? 5 : 0;
      if (assignments.length > 0) {
        let totalTasks = 0, completedTasks = 0;
        for (const a of assignments) {
          for (const branch of a.branches || []) {
            for (const task of branch.tasks || []) {
              totalTasks++;
              if (task.selected) completedTasks++;
            }
          }
        }
        if (totalTasks > 0)
          achievement = Math.min(10, Math.round((completedTasks / totalTasks) * 10));
      }

      const total = effectiveness + speed + quality + commitment + achievement;

      return {
        employeeId: emp.id,
        employeeName: emp.name,
        profilePic: emp.profilePic || null,
        sessionCount: sessions.length,
        mistakeCount: mistakes.length,
        mistakeImpact,          // total quality points deducted by mistakes
        scores: { effectiveness, speed, quality, commitment, achievement },
        total,
      };
    });

    leaderboard.sort((a, b) => b.total - a.total);
    const ranked = leaderboard.map((e, i) => ({ ...e, rank: i + 1 }));
    const suggested = ranked.find((e) => e.sessionCount > 0) || null;

    res.json({ leaderboard: ranked, suggested, month });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// Employee of Month
router.get("/modeditor/employee-of-month", auth, async (_req, res): Promise<void> => {
  try {
    const result = await pool.query("SELECT * FROM mod_employee_of_month ORDER BY month DESC");
    res.json(result.rows);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/employee-of-month", auth, async (req, res): Promise<void> => {
  try {
    const { id, employee_id, month, notes, image } = req.body;
    const user = (req as any).modUser;
    await pool.query(
      `INSERT INTO mod_employee_of_month (id, employee_id, month, notes, image, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET employee_id=$2, month=$3, notes=$4, image=$5`,
      [id, employee_id, month, notes || null, image || null, user?.username || null]
    );
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/employee-of-month/:id", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_employee_of_month WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: Live monitor — today's comment sessions for all employees with linked users
router.get("/modeditor/monitor/live", auth, adminOnly, async (_req, res): Promise<void> => {
  try {
    const today = cairoDate();
    const [usersRes, sessionsRes] = await Promise.all([
      pool.query("SELECT id, username, display_name, employee_id FROM mod_users WHERE employee_id IS NOT NULL"),
      pool.query("SELECT data FROM mod_comment_sessions WHERE date = $1 ORDER BY created_at DESC", [today]),
    ]);
    const sessions = sessionsRes.rows.map(r => typeof r.data === "string" ? JSON.parse(r.data) : r.data);
    const result = usersRes.rows.map((u: any) => {
      const empSessions = sessions.filter((s: any) => s.userId === u.id || s.employeeId === u.employee_id);
      const active = empSessions.find((s: any) => !s.finalized) || null;
      const finalized = empSessions.filter((s: any) => s.finalized);
      return {
        userId: u.id,
        username: u.username,
        displayName: u.display_name,
        employeeId: u.employee_id,
        activeSession: active,
        finalizedSessions: finalized,
        lastUpdated: active?.updatedAt || active?.createdAt || null,
      };
    });
    res.json({ date: today, employees: result, fetchedAt: cairoISO() });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: Get comment sessions by employee_id + date (to import into session)
router.get("/modeditor/comment-sessions-by-employee", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    const { employeeId, date } = req.query as { employeeId?: string; date?: string };
    if (!employeeId) { res.status(400).json({ error: "employeeId required" }); return; }
    let query = "SELECT data FROM mod_comment_sessions WHERE employee_id = $1";
    const params: string[] = [employeeId];
    if (date) { query += " AND date = $2"; params.push(date as string); }
    query += " ORDER BY created_at DESC";
    const result = await pool.query(query, params);
    res.json(result.rows.map(r => typeof r.data === "string" ? JSON.parse(r.data) : r.data));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Employee Portal Routes ────────────────────────────────────────────────
router.get("/modeditor/employee/profile", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    const userRes = await pool.query("SELECT employee_id FROM mod_users WHERE id = $1", [userId]);
    const employeeId = userRes.rows[0]?.employee_id;
    if (!employeeId) { res.json({ employee: null, sessions: [], mistakes: [] }); return; }
    const [empRes, sessionsRes, mistakesRes] = await Promise.all([
      pool.query("SELECT data FROM mod_employees WHERE id = $1", [employeeId]),
      pool.query("SELECT data FROM mod_sessions WHERE employee_id = $1 ORDER BY date DESC", [employeeId]),
      pool.query("SELECT data FROM mod_mistakes WHERE employee_id = $1 ORDER BY date DESC", [employeeId]),
    ]);
    const employee = empRes.rows[0] ? (typeof empRes.rows[0].data === "string" ? JSON.parse(empRes.rows[0].data) : empRes.rows[0].data) : null;
    const sessions = sessionsRes.rows.map(r => typeof r.data === "string" ? JSON.parse(r.data) : r.data);
    const mistakes = mistakesRes.rows.map(r => typeof r.data === "string" ? JSON.parse(r.data) : r.data);
    res.json({ employee, sessions, mistakes });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get("/modeditor/employee/comment-sessions", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    const result = await pool.query("SELECT data FROM mod_comment_sessions WHERE user_id = $1 ORDER BY created_at DESC", [userId]);
    res.json(result.rows.map(r => typeof r.data === "string" ? JSON.parse(r.data) : r.data));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post("/modeditor/employee/comment-sessions", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    const employeeId = req.modUser.employee_id || null;
    const session = { ...req.body, userId, updatedAt: cairoISO() };
    await pool.query(
      "INSERT INTO mod_comment_sessions (id, user_id, employee_id, date, data) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO UPDATE SET data = $5",
      [session.id, userId, employeeId, session.date, JSON.stringify(session)]
    );
    res.json(session);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete("/modeditor/employee/comment-sessions/:id", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    await pool.query("DELETE FROM mod_comment_sessions WHERE id = $1 AND user_id = $2", [req.params.id, userId]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── Attendance ────────────────────────────────────────────────────────────

// Employee: clock in
router.post("/modeditor/employee/clock-in", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.status(400).json({ error: "حساب الموظف غير مرتبط ببروفايل" }); return; }
    const today = cairoDate();
    const clockIn = cairoTime(); // HH:MM Cairo local

    // Get employee shift info to compute status
    const empRes = await pool.query("SELECT data FROM mod_employees WHERE id = $1", [employeeId]);
    const emp = empRes.rows[0] ? (typeof empRes.rows[0].data === "string" ? JSON.parse(empRes.rows[0].data) : empRes.rows[0].data) : null;
    let status = "present";
    if (emp?.shiftStartTime) {
      const [sh, sm] = emp.shiftStartTime.split(":").map(Number);
      const [ch, cm] = clockIn.split(":").map(Number);
      const shiftMins = sh * 60 + sm;
      const clockMins = ch * 60 + cm;
      if (clockMins > shiftMins + 15) status = "late";
    }

    const existing = await pool.query("SELECT id FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employeeId, today]);
    const id = existing.rows[0]?.id || Date.now().toString();
    if (existing.rows[0]) {
      await pool.query("UPDATE mod_attendance SET clock_in=$1, status=$2, user_id=$3, updated_at=NOW() WHERE id=$4",
        [clockIn, status, userId, id]);
    } else {
      await pool.query("INSERT INTO mod_attendance (id, employee_id, user_id, date, clock_in, status) VALUES ($1,$2,$3,$4,$5,$6)",
        [id, employeeId, userId, today, clockIn, status]);
    }
    const rec = await pool.query("SELECT * FROM mod_attendance WHERE id = $1", [id]);
    res.json(rec.rows[0]);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employee: clock out
router.post("/modeditor/employee/clock-out", auth, async (req: any, res): Promise<void> => {
  try {
    const userId = req.modUser.id;
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.status(400).json({ error: "حساب الموظف غير مرتبط ببروفايل" }); return; }
    const today = cairoDate();
    const clockOut = cairoTime();

    const existing = await pool.query("SELECT * FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employeeId, today]);
    if (!existing.rows[0]) { res.status(400).json({ error: "لم يتم تسجيل الحضور أولاً" }); return; }
    const rec = existing.rows[0];

    // Calculate total work minutes
    let totalWork = 0;
    if (rec.clock_in) {
      const [ih, im] = rec.clock_in.split(":").map(Number);
      const [oh, om] = clockOut.split(":").map(Number);
      totalWork = Math.max(0, (oh * 60 + om) - (ih * 60 + im) - (rec.break_minutes || 0));
    }

    // Determine if left early
    const empRes = await pool.query("SELECT data FROM mod_employees WHERE id = $1", [employeeId]);
    const emp = empRes.rows[0] ? (typeof empRes.rows[0].data === "string" ? JSON.parse(empRes.rows[0].data) : empRes.rows[0].data) : null;
    let newStatus = rec.status;
    if (emp?.shiftEndTime) {
      const [eh, em] = emp.shiftEndTime.split(":").map(Number);
      const [oh, om] = clockOut.split(":").map(Number);
      const endMins = eh * 60 + em;
      const outMins = oh * 60 + om;
      if (outMins < endMins - 10) {
        newStatus = rec.status === "late" ? "late" : "left_early";
      } else {
        newStatus = rec.status === "late" ? "late" : "full_day";
      }
    }

    await pool.query("UPDATE mod_attendance SET clock_out=$1, total_work_minutes=$2, status=$3, updated_at=NOW() WHERE id=$4",
      [clockOut, totalWork, newStatus, rec.id]);
    const updated = await pool.query("SELECT * FROM mod_attendance WHERE id = $1", [rec.id]);
    res.json(updated.rows[0]);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employee: break start
router.post("/modeditor/employee/break-start", auth, async (req: any, res): Promise<void> => {
  try {
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.status(400).json({ error: "حساب الموظف غير مرتبط ببروفايل" }); return; }
    const today = cairoDate();
    const breakStart = cairoTime();
    const existing = await pool.query("SELECT * FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employeeId, today]);
    if (!existing.rows[0]) { res.status(400).json({ error: "لم يتم تسجيل الحضور أولاً" }); return; }
    await pool.query("UPDATE mod_attendance SET break_start=$1, updated_at=NOW() WHERE id=$2", [breakStart, existing.rows[0].id]);
    const updated = await pool.query("SELECT * FROM mod_attendance WHERE id = $1", [existing.rows[0].id]);
    res.json(updated.rows[0]);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employee: break end
router.post("/modeditor/employee/break-end", auth, async (req: any, res): Promise<void> => {
  try {
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.status(400).json({ error: "حساب الموظف غير مرتبط ببروفايل" }); return; }
    const today = cairoDate();
    const breakEnd = cairoTime();
    const existing = await pool.query("SELECT * FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employeeId, today]);
    if (!existing.rows[0]?.break_start) { res.status(400).json({ error: "لم يتم بدء البريك أولاً" }); return; }
    const rec = existing.rows[0];
    const [bsh, bsm] = rec.break_start.split(":").map(Number);
    const [beh, bem] = breakEnd.split(":").map(Number);
    const newBreakMins = (rec.break_minutes || 0) + Math.max(0, (beh * 60 + bem) - (bsh * 60 + bsm));
    await pool.query("UPDATE mod_attendance SET break_end=$1, break_minutes=$2, updated_at=NOW() WHERE id=$3",
      [breakEnd, newBreakMins, rec.id]);
    const updated = await pool.query("SELECT * FROM mod_attendance WHERE id = $1", [rec.id]);
    res.json(updated.rows[0]);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employee: get own attendance
router.get("/modeditor/employee/attendance", auth, async (req: any, res): Promise<void> => {
  try {
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.json([]); return; }
    const result = await pool.query("SELECT * FROM mod_attendance WHERE employee_id = $1 ORDER BY date DESC LIMIT 60", [employeeId]);
    res.json(result.rows);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Employee: get today's attendance record
router.get("/modeditor/employee/attendance/today", auth, async (req: any, res): Promise<void> => {
  try {
    const employeeId = req.modUser.employee_id || null;
    if (!employeeId) { res.json(null); return; }
    const today = cairoDate();
    const result = await pool.query("SELECT * FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employeeId, today]);
    res.json(result.rows[0] || null);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: monthly attendance report
router.get("/modeditor/attendance/monthly-report", auth, async (req, res): Promise<void> => {
  try {
    const month = (req.query.month as string) || cairoMonth();

    const [empRes, attRes, sessRes] = await Promise.all([
      pool.query("SELECT data FROM mod_employees"),
      pool.query(
        `SELECT a.* FROM mod_attendance a WHERE a.date LIKE $1 ORDER BY a.date ASC`,
        [`${month}%`]
      ),
      pool.query(
        `SELECT employee_id, data FROM mod_comment_sessions WHERE date LIKE $1`,
        [`${month}%`]
      ),
    ]);

    const employees: any[] = empRes.rows.map((r) =>
      typeof r.data === "string" ? JSON.parse(r.data) : r.data
    );
    const records: any[] = attRes.rows;

    // Aggregate comment sessions per employee_id
    const sessionsByEmp: Record<string, any[]> = {};
    for (const row of sessRes.rows) {
      if (!row.employee_id) continue;
      const sess = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      (sessionsByEmp[row.employee_id] ??= []).push(sess);
    }

    // Collect all unique work dates recorded this month → denominator for commitment rate
    const allDates = new Set(records.map((r) => r.date));
    const workDays = allDates.size || 1; // avoid /0

    const byEmp: Record<string, any[]> = {};
    for (const r of records) {
      (byEmp[r.employee_id] ??= []).push(r);
    }

    const PRESENT = ["present", "full_day", "late", "left_early"];

    const stats = employees.map((emp) => {
      const recs: any[] = byEmp[emp.id] || [];
      const presentDays    = recs.filter((r) => PRESENT.includes(r.status)).length;
      const absentDays     = recs.filter((r) => r.status === "absent").length;
      const lateDays       = recs.filter((r) => r.status === "late").length;
      const leftEarlyDays  = recs.filter((r) => r.status === "left_early").length;
      const totalWorkMins  = recs.reduce((s, r) => s + (r.total_work_minutes || 0), 0);
      const avgWorkMins    = presentDays > 0 ? Math.round(totalWorkMins / presentDays) : 0;
      const commitmentRate = Math.round((presentDays / workDays) * 100);

      // Daily work minutes per date for sparkline
      const dailyMinutes = recs
        .filter((r) => PRESENT.includes(r.status))
        .map((r) => ({ date: r.date, minutes: r.total_work_minutes || 0 }));

      // Peak late hour
      const lateTimes = recs
        .filter((r) => r.status === "late" && r.clock_in)
        .map((r) => r.clock_in as string);

      // Posts & completed tasks aggregation from comment sessions
      const empSessions: any[] = sessionsByEmp[emp.id] || [];
      let totalPosts = 0;
      let totalNetComments = 0;
      const completedTaskIds = new Set<string>();
      for (const sess of empSessions) {
        const posts: any[] = sess.posts || [];
        totalPosts += posts.length;
        totalNetComments += posts.reduce((s: number, p: any) => s + ((p.afterCount || 0) - (p.beforeCount || 0)), 0);
        for (const tid of (sess.completedTasks || [])) completedTaskIds.add(tid);
      }

      return {
        employeeId: emp.id,
        employeeName: emp.name,
        profilePic: emp.profilePic || null,
        presentDays,
        absentDays,
        lateDays,
        leftEarlyDays,
        totalWorkMins,
        avgWorkMins,
        commitmentRate,
        lateTimes,
        dailyMinutes,
        totalPosts,
        totalNetComments,
        completedTasksCount: completedTaskIds.size,
      };
    });

    stats.sort((a, b) => b.commitmentRate - a.commitmentRate);

    res.json({ month, workDays, stats, uniqueDates: [...allDates].sort() });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: get attendance (optionally filtered by date/employee)
router.get("/modeditor/attendance", auth, async (req, res): Promise<void> => {
  try {
    const { date, employee_id } = req.query as { date?: string; employee_id?: string };
    let query = "SELECT a.*, e.data as emp_data FROM mod_attendance a LEFT JOIN mod_employees e ON e.id = a.employee_id";
    const params: string[] = [];
    const conditions: string[] = [];
    if (date) { params.push(date); conditions.push(`a.date = $${params.length}`); }
    if (employee_id) { params.push(employee_id); conditions.push(`a.employee_id = $${params.length}`); }
    if (conditions.length) query += " WHERE " + conditions.join(" AND ");
    query += " ORDER BY a.date DESC, a.clock_in ASC";
    const result = await pool.query(query, params);
    res.json(result.rows.map(r => ({
      ...r,
      emp_name: r.emp_data ? (typeof r.emp_data === "string" ? JSON.parse(r.emp_data) : r.emp_data).name : null,
    })));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: mark absent
router.post("/modeditor/attendance/absent", auth, async (req, res): Promise<void> => {
  try {
    const { employee_id, date, notes } = req.body;
    if (!employee_id || !date) { res.status(400).json({ error: "employee_id and date required" }); return; }
    const existing = await pool.query("SELECT id FROM mod_attendance WHERE employee_id = $1 AND date = $2", [employee_id, date]);
    const id = existing.rows[0]?.id || Date.now().toString();
    if (existing.rows[0]) {
      await pool.query("UPDATE mod_attendance SET status='absent', notes=$1, updated_at=NOW() WHERE id=$2", [notes || null, id]);
    } else {
      await pool.query("INSERT INTO mod_attendance (id, employee_id, date, status, notes) VALUES ($1,$2,$3,'absent',$4)",
        [id, employee_id, date, notes || null]);
    }
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Admin: delete attendance record
router.delete("/modeditor/attendance/:id", auth, adminOnly, async (req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_attendance WHERE id = $1", [req.params.id]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Wipe date
router.delete("/modeditor/wipe-date/:date", auth, async (req, res): Promise<void> => {
  try {
    const date = req.params.date;
    await pool.query("DELETE FROM mod_sessions WHERE date = $1", [date]);
    await pool.query("DELETE FROM mod_reports WHERE date = $1", [date]);
    await pool.query("DELETE FROM mod_assignments WHERE date = $1", [date]);
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Clear all
router.delete("/modeditor/clear-all", auth, adminOnly, async (_req, res): Promise<void> => {
  try {
    await pool.query("DELETE FROM mod_sessions");
    await pool.query("DELETE FROM mod_reports");
    await pool.query("DELETE FROM mod_monthly_reports");
    await pool.query("DELETE FROM mod_assignments");
    await pool.query("DELETE FROM mod_mistakes");
    await pool.query("DELETE FROM mod_employees");
    res.json({ success: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export { initModeditorTables };
export default router;

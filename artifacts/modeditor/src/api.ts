const BASE = '/api/modeditor';

function getToken() {
  return localStorage.getItem('mod_auth_token') || '';
}

async function request(method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${getToken()}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

export const api = {
  login: (username: string, password: string) => request('POST', '/auth/login', { username, password }),

  getUsers: () => request('GET', '/users'),
  createUser: (user: unknown) => request('POST', '/users', user),
  updateUser: (id: number, user: unknown) => request('PUT', `/users/${id}`, user),
  deleteUser: (id: number) => request('DELETE', `/users/${id}`),

  getSettings: () => request('GET', '/settings'),
  saveSettings: (data: unknown) => request('PUT', '/settings', data),

  getEmployees: () => request('GET', '/employees'),
  saveEmployee: (emp: unknown) => request('POST', '/employees', emp),
  updateEmployee: (id: string, emp: unknown) => request('PUT', `/employees/${id}`, emp),
  deleteEmployee: (id: string) => request('DELETE', `/employees/${id}`),

  getSessions: () => request('GET', '/sessions'),
  saveSession: (s: unknown) => request('POST', '/sessions', s),
  deleteSession: (id: string) => request('DELETE', `/sessions/${id}`),

  getReports: () => request('GET', '/reports'),
  saveReport: (r: unknown) => request('POST', '/reports', r),
  deleteReport: (id: string) => request('DELETE', `/reports/${id}`),

  getMonthlyReports: () => request('GET', '/monthly-reports'),
  saveMonthlyReport: (r: unknown) => request('POST', '/monthly-reports', r),
  deleteMonthlyReport: (id: string) => request('DELETE', `/monthly-reports/${id}`),

  getAssignments: () => request('GET', '/assignments'),
  saveAssignment: (a: unknown) => request('POST', '/assignments', a),
  deleteAssignment: (id: string) => request('DELETE', `/assignments/${id}`),

  getTaskTemplates: () => request('GET', '/task-templates'),
  saveTaskTemplate: (t: unknown) => request('POST', '/task-templates', t),
  deleteTaskTemplate: (id: string) => request('DELETE', `/task-templates/${id}`),

  getMistakes: () => request('GET', '/mistakes'),
  saveMistake: (m: unknown) => request('POST', '/mistakes', m),
  deleteMistake: (id: string) => request('DELETE', `/mistakes/${id}`),

  wipeDate: (date: string) => request('DELETE', `/wipe-date/${date}`),
  clearAll: () => request('DELETE', '/clear-all'),

  getEmployeeOfMonth: () => request('GET', '/employee-of-month'),
  saveEmployeeOfMonth: (data: unknown) => request('POST', '/employee-of-month', data),
  deleteEmployeeOfMonth: (id: string) => request('DELETE', `/employee-of-month/${id}`),

  getLeaderboard: (month: string) => request('GET', `/leaderboard?month=${month}`),

  getCommentSessionsByEmployee: (employeeId: string, date?: string) =>
    request('GET', `/comment-sessions-by-employee?employeeId=${employeeId}${date ? `&date=${date}` : ''}`),
  getLiveMonitor: () => request('GET', '/monitor/live'),

  getEmployeeProfile: () => request('GET', '/employee/profile'),
  getCommentSessions: () => request('GET', '/employee/comment-sessions'),
  saveCommentSession: (s: unknown) => request('POST', '/employee/comment-sessions', s),
  deleteCommentSession: (id: string) => request('DELETE', `/employee/comment-sessions/${id}`),

  // Attendance
  clockIn: () => request('POST', '/employee/clock-in'),
  clockOut: () => request('POST', '/employee/clock-out'),
  breakStart: () => request('POST', '/employee/break-start'),
  breakEnd: () => request('POST', '/employee/break-end'),
  getMyAttendance: () => request('GET', '/employee/attendance'),
  getTodayAttendance: () => request('GET', '/employee/attendance/today'),
  getAttendance: (date?: string, employee_id?: string) => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (employee_id) params.set('employee_id', employee_id);
    const qs = params.toString();
    return request('GET', `/attendance${qs ? '?' + qs : ''}`);
  },
  markAbsent: (data: unknown) => request('POST', '/attendance/absent', data),
  deleteAttendance: (id: string) => request('DELETE', `/attendance/${id}`),
  getAttendanceMonthlyReport: (month: string) => request('GET', `/attendance/monthly-report?month=${month}`),
};

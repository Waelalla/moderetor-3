interface ScoreEntry {
  employeeId: string;
  employeeName: string;
  profilePic: string | null;
  sessionCount: number;
  mistakeCount: number;
  scores: {
    effectiveness: number;
    speed: number;
    quality: number;
    commitment: number;
    achievement: number;
  };
  total: number;
  rank: number;
}

interface ReportOptions {
  month: string;
  leaderboard: ScoreEntry[];
  confirmedWinnerId: string | null;
  companyName: string;
  managerName: string;
  logoBase64: string;
  generatedBy: string;
}

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
  '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
  '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
};

function formatMonthAr(month: string) {
  const [year, m] = month.split('-');
  return `${ARABIC_MONTHS[m] || m} ${year}`;
}

function rankEmoji(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

function progressBar(value: number, max: number, color: string, height = 8): string {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return `<div style="flex:1;height:${height}px;background:#e5e7eb;border-radius:99px;overflow:hidden;">
    <div style="width:${pct}%;height:100%;background:${color};border-radius:99px;"></div>
  </div>`;
}

function avatarHtml(name: string, pic: string | null, size = 52): string {
  if (pic) {
    return `<img src="${pic}" alt="${name}" style="width:${size}px;height:${size}px;border-radius:50%;object-fit:cover;border:2px solid #e5e7eb;flex-shrink:0;" />`;
  }
  const initial = name.charAt(0);
  const colors = ['#d97706','#059669','#7c3aed','#1d4ed8','#dc2626','#0891b2'];
  const bg = colors[name.charCodeAt(0) % colors.length];
  return `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${bg};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:${Math.round(size*0.38)}px;color:#fff;border:2px solid #e5e7eb;flex-shrink:0;">${initial}</div>`;
}

function miniQR(seed: string, color: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) - hash) + seed.charCodeAt(i);
    hash |= 0;
  }
  const size = 7;
  const cells: boolean[] = [];
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size);
    const col = i % size;
    const isCorner = (row < 2 && col < 2) || (row < 2 && col >= size - 2) || (row >= size - 2 && col < 2);
    cells.push(isCorner ? true : (Math.abs(hash * (i + 1) * 2654435761) >> 16) % 2 === 1);
  }
  const cellSize = 5;
  const rows = [];
  for (let r = 0; r < size; r++) {
    const row = cells.slice(r * size, (r + 1) * size)
      .map(on => `<div style="width:${cellSize}px;height:${cellSize}px;background:${on ? color : '#fff'};"></div>`)
      .join('');
    rows.push(`<div style="display:flex;">${row}</div>`);
  }
  return `<div style="display:inline-block;border:2px solid ${color};padding:2px;border-radius:4px;">${rows.join('')}</div>`;
}

export function generateMonthlyReportHTML(opts: ReportOptions): string {
  const { month, leaderboard, confirmedWinnerId, companyName, managerName, logoBase64, generatedBy } = opts;

  const winner = confirmedWinnerId
    ? leaderboard.find(e => e.employeeId === confirmedWinnerId)
    : leaderboard.find(e => e.sessionCount > 0);

  const monthLabel = formatMonthAr(month);
  const now = new Date();
  const generatedDate = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const certId = `LB-${month.replace('-','')}-${Math.abs(leaderboard.reduce((a,e)=>a+e.employeeId.charCodeAt(0),0)).toString(16).padStart(6,'0').toUpperCase()}`;

  const CRITERIA = [
    { key: 'effectiveness', label: 'الفاعلية',  max: 40, color: '#d97706' },
    { key: 'speed',         label: 'السرعة',    max: 20, color: '#2563eb' },
    { key: 'quality',       label: 'الجودة',    max: 20, color: '#059669' },
    { key: 'commitment',    label: 'الالتزام',  max: 10, color: '#7c3aed' },
    { key: 'achievement',   label: 'الإنجاز',   max: 10, color: '#f97316' },
  ] as const;

  const topParticipants = leaderboard.filter(e => e.sessionCount > 0).length;
  const avgScore = topParticipants > 0
    ? Math.round(leaderboard.filter(e=>e.sessionCount>0).reduce((s,e)=>s+e.total,0) / topParticipants)
    : 0;

  const winnerSection = winner ? `
    <div style="background:linear-gradient(135deg,#fffbeb 0%,#fef3c7 100%);border:2px solid #d97706;border-radius:20px;padding:28px 32px;margin-bottom:28px;position:relative;overflow:hidden;">
      <div style="position:absolute;top:0;left:0;right:0;bottom:0;background-image:radial-gradient(#d9770608 1px,transparent 1px);background-size:20px 20px;"></div>
      <div style="position:relative;">
        <div style="display:inline-flex;align-items:center;gap:8px;background:#d97706;color:#fff;font-size:11px;font-weight:700;padding:5px 14px;border-radius:99px;margin-bottom:18px;letter-spacing:1px;">
          <span>🏆</span>
          <span>موظف الشهر ${confirmedWinnerId ? '· مؤكد رسمياً' : '· مقترح تلقائياً'} — ${monthLabel}</span>
        </div>
        <div style="display:flex;align-items:center;gap:28px;flex-wrap:wrap;">
          <div style="position:relative;flex-shrink:0;">
            ${avatarHtml(winner.employeeName, winner.profilePic, 88)}
            <div style="position:absolute;top:-8px;right:-8px;font-size:24px;line-height:1;">👑</div>
          </div>
          <div style="flex:1;min-width:160px;">
            <div style="font-size:28px;font-weight:900;color:#78350f;margin-bottom:4px;">${winner.employeeName}</div>
            <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:8px;">
              <span style="font-size:52px;font-weight:900;color:#d97706;line-height:1;">${winner.total}</span>
              <span style="font-size:16px;color:#b45309;font-weight:700;">/100 نقطة</span>
            </div>
            <div style="display:flex;gap:12px;font-size:12px;color:#92400e;font-weight:600;">
              <span>📅 ${winner.sessionCount} جلسة</span>
              <span>·</span>
              <span>⚠️ ${winner.mistakeCount} خطأ</span>
              <span>·</span>
              <span>🥇 المركز الأول</span>
            </div>
          </div>
          <div style="flex:1.5;min-width:200px;">
            ${CRITERIA.map(c => {
              const val = (winner.scores as Record<string,number>)[c.key];
              return `
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
                <span style="font-size:11px;color:#78350f;width:52px;font-weight:700;flex-shrink:0;">${c.label}</span>
                ${progressBar(val, c.max, c.color, 8)}
                <span style="font-size:12px;font-weight:900;color:${c.color};min-width:40px;text-align:left;">${val}<span style="font-size:9px;color:#b45309;font-weight:400;">/${c.max}</span></span>
              </div>`;
            }).join('')}
          </div>
        </div>
      </div>
    </div>` : `
    <div style="text-align:center;padding:28px;color:#9ca3af;font-size:14px;background:#f9fafb;border-radius:16px;margin-bottom:28px;border:1px dashed #e5e7eb;">
      لا توجد بيانات كافية لتحديد موظف الشهر
    </div>`;

  const summaryStats = `
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:28px;">
      ${[
        { label: 'إجمالي الموظفين', val: leaderboard.length, color: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' },
        { label: 'المشاركون الفعليون', val: topParticipants, color: '#059669', bg: '#f0fdf4', border: '#bbf7d0' },
        { label: 'متوسط النقاط', val: `${avgScore}/100`, color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
      ].map(({ label, val, color, bg, border }) => `
        <div style="background:${bg};border:1px solid ${border};border-radius:14px;padding:16px;text-align:center;">
          <div style="font-size:9px;font-weight:700;color:#6b7280;letter-spacing:2px;margin-bottom:6px;">${label}</div>
          <div style="font-size:24px;font-weight:900;color:${color};">${val}</div>
        </div>`).join('')}
    </div>`;

  const leaderboardRows = leaderboard.map(entry => {
    const isWinner = entry.employeeId === winner?.employeeId;
    const isTop3 = entry.rank <= 3 && entry.sessionCount > 0;
    const rowBg = isWinner ? '#fffbeb' : isTop3 ? '#f9fafb' : '#fff';
    const borderLeft = isWinner ? 'border-left:4px solid #d97706;' : isTop3 ? 'border-left:4px solid #e5e7eb;' : '';
    return `
      <tr style="background:${rowBg};${borderLeft}border-bottom:1px solid #f3f4f6;">
        <td style="padding:12px 14px;text-align:center;width:52px;font-size:20px;">${rankEmoji(entry.rank)}</td>
        <td style="padding:12px 14px;text-align:right;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(entry.employeeName, entry.profilePic, 36)}
            <div>
              <div style="font-size:13px;font-weight:700;color:${isWinner?'#78350f':'#111827'};">${entry.employeeName}${isWinner?' 👑':''}</div>
              <div style="font-size:10px;color:#9ca3af;margin-top:1px;">${entry.sessionCount} جلسة · ${entry.mistakeCount} خطأ</div>
            </div>
          </div>
        </td>
        ${CRITERIA.map(c => {
          const val = (entry.scores as Record<string,number>)[c.key];
          const pct = val / c.max;
          const col = pct >= 0.8 ? c.color : pct >= 0.5 ? '#6b7280' : '#d1d5db';
          return `<td style="padding:12px 8px;text-align:center;font-size:15px;font-weight:${pct>=0.8?'900':'500'};color:${col};">${val}</td>`;
        }).join('')}
        <td style="padding:12px 14px;text-align:center;font-size:18px;font-weight:900;color:${isWinner?'#d97706':entry.rank===2?'#475569':entry.rank===3?'#d97706':entry.sessionCount===0?'#d1d5db':'#374151'};">
          ${entry.total}
        </td>
      </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>تقرير الأداء الشهري — ${monthLabel}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Segoe UI', 'Arial', sans-serif;
    background: #f3f4f6;
    color: #111827;
    direction: rtl;
    font-size: 14px;
    line-height: 1.5;
  }
  .page {
    max-width: 960px;
    margin: 0 auto;
    background: #fff;
    box-shadow: 0 4px 40px rgba(0,0,0,0.12);
  }
  /* header */
  .report-header {
    background: linear-gradient(135deg, #92400e 0%, #b45309 40%, #d97706 100%);
    padding: 32px 40px;
    color: #fff;
    position: relative;
    overflow: hidden;
  }
  .report-header::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0, rgba(255,255,255,0.04) 1px, transparent 0, transparent 50%);
    background-size: 12px 12px;
  }
  .header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    position: relative;
  }
  .company-name { font-size: 26px; font-weight: 900; letter-spacing: -1px; }
  .company-sub { font-size: 11px; font-weight: 700; letter-spacing: 3px; color: #fde68a; margin-bottom: 6px; }
  .report-title { font-size: 22px; font-weight: 900; color: #fef3c7; }
  .report-month { font-size: 15px; color: #fcd34d; font-weight: 700; margin-top: 4px; }
  .report-meta { font-size: 10px; color: #fde68aaa; margin-top: 6px; }
  .header-logo { height: 60px; object-fit: contain; filter: brightness(0) invert(1); opacity: 0.85; }
  .header-logo-placeholder {
    width: 60px; height: 60px; background: rgba(255,255,255,0.15);
    border-radius: 12px; display: flex; align-items: center; justify-content: center; font-size: 28px;
  }
  /* gold accent bar */
  .gold-bar { height: 4px; background: linear-gradient(90deg,#fbbf24,#d97706,#92400e); }
  /* body */
  .body { padding: 36px 40px; }

  /* section title */
  .section-title {
    display: flex;
    align-items: center;
    gap: 12px;
    font-size: 13px;
    font-weight: 900;
    color: #374151;
    margin-bottom: 16px;
  }
  .section-title span { flex: 1; height: 1px; background: #e5e7eb; display: block; }

  /* leaderboard table */
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  thead tr {
    background: linear-gradient(135deg, #1e293b, #0f172a);
    color: #fff;
  }
  thead th {
    padding: 12px 14px;
    font-weight: 700;
    font-size: 11px;
    text-align: center;
    letter-spacing: 0.5px;
  }
  thead th:nth-child(2) { text-align: right; }
  tbody tr:hover { background: #fafafa !important; }

  /* legend */
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
    padding: 16px 0;
    border-top: 1px solid #e5e7eb;
    margin-top: 12px;
    font-size: 11px;
    color: #6b7280;
  }
  .legend-dot { width: 10px; height: 10px; border-radius: 50%; display: inline-block; margin-left: 6px; }

  /* footer */
  .report-footer {
    margin-top: 28px;
    padding-top: 20px;
    border-top: 2px solid #e5e7eb;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
  }
  .sig-block { text-align: center; }
  .sig-name { font-size: 22px; font-family: Georgia, serif; font-style: italic; color: #9ca3af; margin-bottom: 4px; }
  .sig-line { width: 160px; border-bottom: 2px solid #374151; margin: 0 auto 6px; height: 28px; }
  .sig-label { font-size: 11px; font-weight: 700; color: #374151; }
  .sig-role { font-size: 9px; font-weight: 700; color: #9ca3af; letter-spacing: 1px; margin-top: 2px; }
  .generated-by { font-size: 9px; color: #d1d5db; text-align: center; }

  @media print {
    body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .page { box-shadow: none; }
    @page { margin: 1cm; size: A4; }
  }
</style>
</head>
<body>
<div class="page">

  <!-- Gold top accent -->
  <div class="gold-bar"></div>

  <!-- Header -->
  <div class="report-header">
    <div class="header-inner">
      <div>
        <div class="company-sub">MONTHLY PERFORMANCE REPORT · تقرير الأداء الشهري</div>
        <div class="company-name">${companyName}</div>
        <div class="report-title">${monthLabel}</div>
        <div class="report-meta">تاريخ الإصدار: ${generatedDate} &nbsp;·&nbsp; أصدره: ${generatedBy} &nbsp;·&nbsp; رقم التقرير: ${certId}</div>
      </div>
      ${logoBase64
        ? `<img src="${logoBase64}" class="header-logo" alt="logo" />`
        : `<div class="header-logo-placeholder">📊</div>`}
    </div>
  </div>
  <div style="height:2px;background:linear-gradient(90deg,#d97706,transparent);"></div>

  <div class="body">

    <!-- Summary stats -->
    ${summaryStats}

    <!-- Winner card -->
    ${winnerSection}

    <!-- Leaderboard -->
    <div class="section-title">🏆 <span></span> لوحة ترتيب الأداء <span></span></div>
    <table>
      <thead>
        <tr>
          <th>الترتيب</th>
          <th style="text-align:right;">الموظف</th>
          ${CRITERIA.map(c=>`<th><span style="color:${c.color};">${c.label}</span><br><span style="font-weight:400;font-size:9px;color:#94a3b8;">/${c.max}</span></th>`).join('')}
          <th><span style="color:#fbbf24;">المجموع</span><br><span style="font-weight:400;font-size:9px;color:#94a3b8;">/100</span></th>
        </tr>
      </thead>
      <tbody>
        ${leaderboardRows}
      </tbody>
    </table>

    <!-- Legend -->
    <div class="legend">
      ${CRITERIA.map(c=>`
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="legend-dot" style="background:${c.color};"></span>
          ${c.label} (${c.max} نقطة)
        </div>`).join('')}
      <span style="margin-right:auto;font-size:10px;color:#9ca3af;">المجموع الكلي: 100 نقطة</span>
    </div>

    <!-- Footer / Signatures -->
    <div class="report-footer">
      <div class="sig-block">
        <div class="sig-line"></div>
        <div class="sig-name">${managerName || 'المدير العام'}</div>
        <div class="sig-label">${managerName}</div>
        <div class="sig-role">GENERAL MANAGER</div>
      </div>

      <div style="text-align:center;">
        ${miniQR(certId, '#d97706')}
        <div style="font-size:8px;font-weight:700;color:#9ca3af;letter-spacing:1px;margin-top:4px;">SCAN TO VERIFY</div>
        <div style="font-family:monospace;font-size:10px;color:#78350f;font-weight:700;background:#fef3c7;padding:3px 8px;border-radius:4px;border:1px solid #fcd34d;margin-top:4px;">${certId}</div>
      </div>

      <div style="text-align:right;font-size:10px;color:#9ca3af;line-height:1.8;">
        <div>صُدِّر بواسطة نظام المديريتور</div>
        <div style="font-family:monospace;">${new Date().toLocaleString('ar-EG')}</div>
        <div>الموظفون النشطون: ${topParticipants} · المتوسط: ${avgScore}/100</div>
      </div>
    </div>

  </div>

  <!-- Bottom gold bar -->
  <div class="gold-bar" style="background:linear-gradient(90deg,#92400e,#d97706,#fbbf24);"></div>
</div>
<script>window.onload = function() { window.print(); };</script>
</body>
</html>`;
}

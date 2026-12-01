export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON = MONTHS.map((m) => m.slice(0, 3));
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HOUR = 3600 * 1000;
export const DAY = 24 * HOUR;
export const EDIT_WINDOW = 30 * HOUR;

const pad = (n) => String(n).padStart(2, '0');

export function startOf(type, ts) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  if (type === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (type === 'month') d.setDate(1);
  if (type === 'year') d.setMonth(0, 1);
  return d.getTime();
}

export function shift(type, ts, n) {
  const d = new Date(ts);
  if (type === 'day') d.setDate(d.getDate() + n);
  if (type === 'week') d.setDate(d.getDate() + 7 * n);
  if (type === 'month') d.setMonth(d.getMonth() + n, 1);
  if (type === 'year') d.setFullYear(d.getFullYear() + n, 0, 1);
  return d.getTime();
}

export function range(type, ts) {
  const start = startOf(type, ts);
  return { start, end: shift(type, start, 1) };
}

export function isSameDay(a, b) {
  return startOf('day', a) === startOf('day', b);
}

export function daysInPeriod(type, start) {
  return Math.round((shift(type, start, 1) - start) / DAY);
}

export function periodLabel(type, start) {
  const d = new Date(start);
  const now = Date.now();
  if (type === 'day') {
    if (start === startOf('day', now)) return 'Aaj';
    if (start === startOf('day', now - DAY)) return 'Kal';
    return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}`;
  }
  if (type === 'week') {
    if (start === startOf('week', now)) return 'Is hafte';
    const e = new Date(shift('week', start, 1) - DAY);
    return `${d.getDate()} ${MON[d.getMonth()]} – ${e.getDate()} ${MON[e.getMonth()]}`;
  }
  if (type === 'month') return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return String(d.getFullYear());
}

export function shortLabel(type, start) {
  const d = new Date(start);
  if (type === 'day') return DAYS[d.getDay()].slice(0, 2);
  if (type === 'week') return `${d.getDate()} ${MON[d.getMonth()]}`;
  if (type === 'month') return MON[d.getMonth()];
  return String(d.getFullYear());
}

export const PREV_LABEL = { day: 'pichhle din', week: 'pichhle hafte', month: 'pichhle mahine', year: 'pichhle saal' };

export function fmtTime(ts) {
  const d = new Date(ts);
  const h = d.getHours();
  return `${h % 12 || 12}:${pad(d.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

export function fmtDay(ts) {
  const d = new Date(ts);
  if (isSameDay(ts, Date.now())) return 'Aaj';
  if (isSameDay(ts, Date.now() - DAY)) return 'Kal';
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`;
}

export function fmtDateTime(ts) {
  return `${fmtDay(ts)}, ${fmtTime(ts)}`;
}

export function ymd(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function hms(ts) {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function canEdit(expense) {
  return Date.now() - expense.addedAt < EDIT_WINDOW;
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

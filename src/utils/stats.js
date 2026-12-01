import { DAY, DAYS, MONTHS, range, shift, startOf } from './date';
import { inr } from './money';
import { itemKey } from './parse';
import { HABIT_IDS } from '../data/categories';

export const sum = (list) => list.reduce((s, e) => s + e.amount, 0);

export function inRange(list, start, end, categoryId) {
  return list.filter((e) => e.date >= start && e.date < end && (!categoryId || e.categoryId === categoryId));
}

export function byCategory(list) {
  const map = {};
  list.forEach((e) => {
    map[e.categoryId] = map[e.categoryId] || { categoryId: e.categoryId, total: 0, count: 0 };
    map[e.categoryId].total += e.amount;
    map[e.categoryId].count += 1;
  });
  return Object.values(map).sort((a, b) => b.total - a.total);
}

function groupItems(list) {
  const map = {};
  list.forEach((e) => {
    const k = itemKey(e.item);
    map[k] = map[k] || { item: e.item, categoryId: e.categoryId, total: 0, count: 0 };
    map[k].total += e.amount;
    map[k].count += 1;
  });
  return Object.values(map);
}

export const topItems = (list, n = 5) => groupItems(list).sort((a, b) => b.total - a.total).slice(0, n);
export const frequentItems = (list, n = 5) => groupItems(list).sort((a, b) => b.count - a.count || b.total - a.total).slice(0, n);

export function trend(list, type, anchor, count = 6, categoryId) {
  const out = [];
  let start = shift(type, startOf(type, anchor), -(count - 1));
  for (let i = 0; i < count; i += 1) {
    const end = shift(type, start, 1);
    out.push({ start, total: sum(inRange(list, start, end, categoryId)) });
    start = end;
  }
  return out;
}

export function quickItems(expenses, days = 45, n = 8) {
  const since = Date.now() - days * DAY;
  const map = {};
  for (const e of expenses) {
    if (e.date < since) break;
    const k = `${itemKey(e.item)}|${e.amount}|${e.categoryId}`;
    map[k] = map[k] || { key: k, item: e.item, amount: e.amount, categoryId: e.categoryId, count: 0 };
    map[k].count += 1;
  }
  return Object.values(map).filter((q) => q.count > 1).sort((a, b) => b.count - a.count).slice(0, n);
}

export function periodTotal(list, type, ts = Date.now()) {
  const { start, end } = range(type, ts);
  return sum(inRange(list, start, end));
}

export function sameRangeLastYear(type, start) {
  const d = new Date(start);
  d.setFullYear(d.getFullYear() - 1);
  return range(type, d.getTime());
}

export function dayTotals(list, start, end) {
  const totals = {};
  inRange(list, start, end).forEach((e) => {
    const k = startOf('day', e.date);
    totals[k] = (totals[k] || 0) + e.amount;
  });
  return totals;
}

// Completed days only (today is not over yet).
export function noSpendDays(list, start, end) {
  const totals = dayTotals(list, start, end);
  const today = startOf('day', Date.now());
  const out = [];
  for (let d = new Date(start); d.getTime() < end && d.getTime() < today; d.setDate(d.getDate() + 1)) {
    if (!totals[d.getTime()]) out.push(d.getTime());
  }
  return out;
}

export function monthForecast(expenses, now = Date.now()) {
  const { start, end } = range('month', now);
  const spent = sum(inRange(expenses, start, now + 1));
  const elapsed = Math.max(1, (now - start) / DAY);
  const days = Math.round((end - start) / DAY);
  return { spent, perDay: spent / elapsed, forecast: elapsed < 2 ? null : (spent / elapsed) * days, daysLeft: Math.ceil((end - now) / DAY) };
}

function median(values) {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Flags an expense far above what is normal for its category (or overall).
export function unusualExpense(expense, expenses) {
  const others = expenses.filter((e) => e.id !== expense.id);
  const sameCat = others.filter((e) => e.categoryId === expense.categoryId).map((e) => e.amount);
  if (sameCat.length >= 5) {
    const typical = median(sameCat);
    if (expense.amount >= typical * 3 && expense.amount - typical >= 100) return { typical, scope: 'category' };
    return null;
  }
  const all = others.map((e) => e.amount);
  if (all.length >= 15) {
    const typical = median(all);
    if (expense.amount >= typical * 6 && expense.amount >= 500) return { typical, scope: 'all' };
  }
  return null;
}

export function loanInfo(loan, payments) {
  const paid = payments.filter((p) => p.loanId === loan.id).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, Math.round((loan.amount - paid) * 100) / 100);
  const settled = remaining <= 0;
  const dueIn = loan.dueDate ? Math.round((startOf('day', loan.dueDate) - startOf('day', Date.now())) / DAY) : null;
  return { paid, remaining, settled, dueIn, overdue: !settled && dueIn !== null && dueIn < 0 };
}

export function loanTotals(loans, payments) {
  const out = { lent: 0, borrowed: 0, lentCount: 0, borrowedCount: 0 };
  loans.forEach((l) => {
    const { remaining, settled } = loanInfo(l, payments);
    if (settled) return;
    out[l.type] += remaining;
    out[`${l.type}Count`] += 1;
  });
  return out;
}

const fmtDayMonth = (ts) => `${new Date(ts).getDate()} ${MONTHS[new Date(ts).getMonth()]}`;

// Plain-language observations about the current month.
export function buildInsights({ expenses, incomes, categoryMap, monthlyBudget, now = Date.now() }) {
  const out = [];
  const { start, end } = range('month', now);
  const prevStart = shift('month', start, -1);
  const sameSpan = Math.min(now - start, start - prevStart);
  const cur = inRange(expenses, start, now + 1);
  const prev = inRange(expenses, prevStart, prevStart + sameSpan + 1);
  const curTotal = sum(cur);
  const prevTotal = sum(prev);
  const name = (id) => categoryMap[id]?.name || 'Other';
  const emoji = (id) => categoryMap[id]?.emoji || '📦';

  if (!cur.length) return [{ icon: '🌱', tone: 'info', text: 'Is mahine abhi tak koi kharcha nahi. Pehla kharcha likho!' }];

  if (prevTotal > 0) {
    const diff = curTotal - prevTotal;
    if (Math.abs(diff) >= 1) {
      out.push({
        icon: diff > 0 ? '📈' : '📉',
        tone: diff > 0 ? 'bad' : 'good',
        text: `Pichhle mahine isi date tak se ${inr(Math.abs(diff))} ${diff > 0 ? 'zyada' : 'kam'} kharch hua (${Math.abs(Math.round((diff / prevTotal) * 100))}%).`,
      });
    }
  }

  const prevCats = Object.fromEntries(byCategory(prev).map((x) => [x.categoryId, x.total]));
  const cats = byCategory(cur);
  const rising = cats
    .filter((x) => prevCats[x.categoryId] > 0 && x.total >= 200)
    .map((x) => ({ ...x, pct: Math.round(((x.total - prevCats[x.categoryId]) / prevCats[x.categoryId]) * 100) }))
    .filter((x) => x.pct >= 10)
    .sort((a, b) => b.pct - a.pct)[0];
  if (rising) out.push({ icon: emoji(rising.categoryId), tone: 'bad', text: `Is mahine ${name(rising.categoryId)} ka kharcha ${rising.pct}% badh gaya.` });

  cats.filter((x) => HABIT_IDS.includes(x.categoryId)).forEach((x) => {
    out.push({ icon: emoji(x.categoryId), tone: 'bad', text: `${name(x.categoryId)} par is mahine ${inr(x.total)} kharch hue (${x.count} baar).` });
  });

  if (cats[0]) {
    out.push({ icon: emoji(cats[0].categoryId), tone: 'info', text: `Sabse zyada kharcha ${name(cats[0].categoryId)} par: ${inr(cats[0].total)} (${Math.round((cats[0].total / curTotal) * 100)}%).` });
  }

  const zero = noSpendDays(expenses, start, end);
  if (zero.length) out.push({ icon: '🟢', tone: 'good', text: `Is mahine ${zero.length} din bina kisi kharche ke nikle.` });

  const days = Object.entries(dayTotals(expenses, start, end)).sort((a, b) => b[1] - a[1]);
  if (days.length >= 3) out.push({ icon: '🔥', tone: 'info', text: `Sabse mehenga din ${fmtDayMonth(Number(days[0][0]))} tha: ${inr(days[0][1])}.` });

  const biggest = [...cur].sort((a, b) => b.amount - a.amount)[0];
  if (biggest && cur.length >= 3) out.push({ icon: '💸', tone: 'info', text: `Sabse bada single kharcha: ${biggest.item} ${inr(biggest.amount)}.` });

  const freq = frequentItems(cur, 1)[0];
  if (freq && freq.count >= 3) out.push({ icon: '🔁', tone: 'info', text: `${freq.item} is mahine ${freq.count} baar liya (${inr(freq.total)}).` });

  const fc = monthForecast(expenses, now);
  if (fc.forecast) {
    const over = monthlyBudget && fc.forecast > monthlyBudget;
    out.push({
      icon: '🔮',
      tone: over ? 'bad' : 'info',
      text: `Isi raftaar se mahine ke end tak ~${inr(Math.round(fc.forecast))} kharch hoga${over ? `, budget se ${inr(Math.round(fc.forecast - monthlyBudget))} zyada` : ''}.`,
    });
  }

  const income = sum(inRange(incomes, start, end));
  if (income > 0) {
    const saved = income - curTotal;
    out.push({
      icon: saved >= 0 ? '🐷' : '⚠️',
      tone: saved >= 0 ? 'good' : 'bad',
      text: saved >= 0
        ? `Is mahine income ka ${Math.round((saved / income) * 100)}% bacha hua hai (${inr(saved)}).`
        : `Is mahine income se ${inr(-saved)} zyada kharch ho gaya.`,
    });
  }

  const last90 = inRange(expenses, now - 90 * DAY, now + 1);
  if (last90.length >= 20) {
    const byDay = [0, 0, 0, 0, 0, 0, 0];
    last90.forEach((e) => { byDay[new Date(e.date).getDay()] += e.amount; });
    const top = byDay.indexOf(Math.max(...byDay));
    out.push({ icon: '📅', tone: 'info', text: `Aapka sabse zyada kharcha ${DAYS[top]} ko hota hai.` });
  }

  return out;
}

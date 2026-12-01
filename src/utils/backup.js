import * as XLSX from 'xlsx';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { hms, ymd } from './date';

const ENTRY_HEADERS = ['Type', 'Date', 'Time', 'Item', 'Amount', 'Category', 'Note', 'Timestamp', 'ID'];
const LOAN_HEADERS = ['ID', 'Type', 'Person', 'Amount', 'Date', 'Due Date', 'Note', 'Timestamp', 'Due Timestamp', 'Added At'];
const PAY_HEADERS = ['ID', 'Loan ID', 'Amount', 'Date', 'Time', 'Note', 'Timestamp'];
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const TYPE_LABEL = { expense: 'Kharcha', income: 'Income' };
const LOAN_LABEL = { lent: 'Diya', borrowed: 'Liya' };

function entryRows(list, kind, categoryMap) {
  return [...list]
    .sort((a, b) => a.date - b.date)
    .map((e) => [TYPE_LABEL[kind], ymd(e.date), hms(e.date), e.item, e.amount, categoryMap[e.categoryId]?.name || 'Other', e.note || '', e.date, e.id]);
}

function sheetOf(headers, rows, widths) {
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  sheet['!cols'] = widths.map((wch) => ({ wch }));
  return sheet;
}

export async function exportData({ expenses, incomes, loans, payments, categoryMap }, kind) {
  const expRows = entryRows(expenses, 'expense', categoryMap);
  const incRows = entryRows(incomes, 'income', categoryMap);
  const entryWidths = [9, 12, 10, 22, 10, 20, 24, 15, 22];

  const file = new File(Paths.cache, `kharcha-backup-${ymd(Date.now())}.${kind}`);
  if (file.exists) file.delete();
  file.create();

  if (kind === 'csv') {
    await file.write(`﻿${XLSX.utils.sheet_to_csv(sheetOf(ENTRY_HEADERS, [...expRows, ...incRows], entryWidths))}`);
  } else {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheetOf(ENTRY_HEADERS, expRows, entryWidths), 'Kharcha');
    XLSX.utils.book_append_sheet(book, sheetOf(ENTRY_HEADERS, incRows, entryWidths), 'Income');
    XLSX.utils.book_append_sheet(book, sheetOf(LOAN_HEADERS, loans.map((l) => [
      l.id, LOAN_LABEL[l.type], l.person, l.amount, ymd(l.date), l.dueDate ? ymd(l.dueDate) : '', l.note || '', l.date, l.dueDate || '', l.addedAt,
    ]), [22, 7, 18, 10, 12, 12, 24, 15, 15, 15]), 'Udhaar');
    XLSX.utils.book_append_sheet(book, sheetOf(PAY_HEADERS, payments.map((p) => [
      p.id, p.loanId, p.amount, ymd(p.date), hms(p.date), p.note || '', p.date,
    ]), [22, 22, 10, 12, 10, 24, 15]), 'Payments');
    await file.write(new Uint8Array(XLSX.write(book, { bookType: 'xlsx', type: 'array' })));
  }

  await Sharing.shareAsync(file.uri, {
    mimeType: kind === 'csv' ? 'text/csv' : XLSX_MIME,
    UTI: kind === 'csv' ? 'public.comma-separated-values-text' : 'org.openxmlformats.spreadsheetml.sheet',
    dialogTitle: 'Backup file save karo',
  });
  return expRows.length + incRows.length + (kind === 'csv' ? 0 : loans.length);
}

const lowerKeys = (raw) => {
  const row = {};
  Object.keys(raw).forEach((k) => { row[k.trim().toLowerCase()] = raw[k]; });
  return row;
};
const readSheet = (book, name) => {
  const sheetName = book.SheetNames.find((n) => n.trim().toLowerCase() === name);
  return sheetName ? XLSX.utils.sheet_to_json(book.Sheets[sheetName], { defval: '', raw: true }).map(lowerKeys) : null;
};

export async function pickImportFile() {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;

  const asset = res.assets[0];
  const name = asset.name || '';
  if (!/\.(csv|xlsx|xls)$/i.test(name)) throw new Error('Sirf .xlsx ya .csv file chunein');

  const file = new File(asset.uri);
  const book = /\.csv$/i.test(name)
    ? XLSX.read((await file.text()).replace(/^﻿/, ''), { type: 'string', raw: true })
    : XLSX.read(await file.bytes(), { type: 'array' });

  const out = { expenses: [], incomes: [], loans: [], payments: [], invalid: 0 };
  const known = ['kharcha', 'income'].map((n) => readSheet(book, n));
  const entrySheets = known.some(Boolean)
    ? known.filter(Boolean)
    : [XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { defval: '', raw: true }).map(lowerKeys)];

  entrySheets.flat().forEach((row) => {
    const e = toEntry(row);
    if (!e) { out.invalid += 1; return; }
    out[/income|aamdani/i.test(String(row.type ?? '')) ? 'incomes' : 'expenses'].push(e);
  });

  (readSheet(book, 'udhaar') || []).forEach((row) => {
    const l = toLoan(row);
    if (l) out.loans.push(l); else out.invalid += 1;
  });
  (readSheet(book, 'payments') || []).forEach((row) => {
    const p = toPayment(row);
    if (p) out.payments.push(p); else out.invalid += 1;
  });
  return out;
}

const toAmount = (v) => Number(String(v ?? '').replace(/₹|rs\.?|,|\s/gi, ''));

function toEntry(row) {
  const item = String(row.item ?? '').trim();
  const amount = toAmount(row.amount);
  const date = resolveDate(row.date, row.time, row.timestamp);
  if (!item || !(amount > 0) || !date) return null;
  return {
    id: String(row.id ?? '').trim(),
    item,
    amount,
    category: String(row.category ?? '').trim() || 'Other',
    note: String(row.note ?? '').trim(),
    date,
  };
}

function toLoan(row) {
  const person = String(row.person ?? '').trim();
  const amount = toAmount(row.amount);
  const date = resolveDate(row.date, '', row.timestamp);
  if (!person || !(amount > 0) || !date) return null;
  const dueDate = row['due date'] || row['due timestamp'] ? resolveDate(row['due date'], '', row['due timestamp']) : null;
  return {
    id: String(row.id ?? '').trim() || `l_imp_${date}_${person.toLowerCase()}`,
    type: /liya|borrow/i.test(String(row.type ?? '')) ? 'borrowed' : 'lent',
    person,
    amount,
    date,
    dueDate,
    note: String(row.note ?? '').trim(),
    addedAt: Number(row['added at']) || date,
  };
}

function toPayment(row) {
  const loanId = String(row['loan id'] ?? '').trim();
  const amount = toAmount(row.amount);
  const date = resolveDate(row.date, row.time, row.timestamp);
  if (!loanId || !(amount > 0) || !date) return null;
  return { id: String(row.id ?? '').trim() || `p_imp_${date}_${loanId}`, loanId, amount, date, note: String(row.note ?? '').trim() };
}

// Exact Timestamp is preferred, but only if Excel hasn't mangled it (must agree with Date+Time).
function resolveDate(dateCell, timeCell, tsCell) {
  const fromCells = combine(parseDay(dateCell), parseTime(timeCell));
  const ts = Number(tsCell);
  const tsValid = Number.isFinite(ts) && ts > 946684800000 && Number.isInteger(ts);
  if (fromCells && tsValid && Math.abs(ts - fromCells) < 86400000) return ts;
  if (fromCells) return fromCells;
  return tsValid ? ts : null;
}

function combine(day, secs) {
  if (!day) return null;
  const d = new Date(day.y, day.m - 1, day.d, 0, 0, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  return d.getTime() + (secs || 0) * 1000;
}

function parseDay(v) {
  if (v instanceof Date) return { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate() };
  if (typeof v === 'number' && v > 0) {
    const d = new Date(Math.round((Math.floor(v) - 25569) * 86400000));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) return { y: m[3].length === 2 ? 2000 + +m[3] : +m[3], m: +m[2], d: +m[1] };
  return null;
}

function parseTime(v) {
  if (v instanceof Date) return v.getHours() * 3600 + v.getMinutes() * 60 + v.getSeconds();
  if (typeof v === 'number') return Math.round((v % 1) * 86400);
  const m = String(v ?? '').trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!m) return 0;
  let h = +m[1] % 24;
  if (m[4]) h = (h % 12) + (/pm/i.test(m[4]) ? 12 : 0);
  return h * 3600 + +m[2] * 60 + +(m[3] || 0);
}

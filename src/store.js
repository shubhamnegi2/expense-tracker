import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import * as db from './db';
import {
  CATEGORY_SEED_VERSION, DEFAULT_CATEGORIES, DEFAULT_INCOME_SOURCES, EXTRA_CATEGORIES, OTHER_ID, OTHER_INCOME_ID,
} from './data/categories';
import { CAT_COLORS, dark, light } from './theme';
import { itemKey } from './utils/parse';

const StoreContext = createContext(null);

export const uid = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const byDateDesc = (a, b) => b.date - a.date;
const secondKey = (ts) => Math.floor(ts / 1000);
const OTHER = { expense: OTHER_ID, income: OTHER_INCOME_ID };
const LIST_KEY = { expense: 'expenses', income: 'incomes' };

function parseJson(text, fallback) {
  try { return text ? JSON.parse(text) : fallback; } catch { return fallback; }
}

function readSettings(kv) {
  return {
    theme: kv.theme || 'system',
    lock: kv.lock === '1',
    monthlyBudget: Number(kv.monthlyBudget) || 0,
    itemMap: parseJson(kv.itemMap, {}),
    favorites: parseJson(kv.favorites, []),
    lastBackupAt: Number(kv.lastBackupAt) || 0,
  };
}

const memoryKey = (kind, item) => (kind === 'income' ? `i:${itemKey(item)}` : itemKey(item));

export function StoreProvider({ children }) {
  const initial = useMemo(() => db.initDb(DEFAULT_CATEGORIES, DEFAULT_INCOME_SOURCES, {
    extraCategories: EXTRA_CATEGORIES,
    seedVersion: CATEGORY_SEED_VERSION,
  }), []);
  const [expenses, setExpenses] = useState(initial.expenses);
  const [incomes, setIncomes] = useState(initial.incomes);
  const [allCategories, setAllCategories] = useState(initial.categories);
  const [trash, setTrash] = useState(initial.trash);
  const [loans, setLoans] = useState(initial.loans);
  const [payments, setPayments] = useState(initial.payments);
  const [settings, setSettings] = useState(() => readSettings(initial.kv));

  const ref = useRef({});
  ref.current = { expenses, incomes, allCategories, settings, loans, payments, trash };
  const setList = useMemo(() => ({ expense: setExpenses, income: setIncomes }), []);

  const system = useColorScheme();
  const colors = (settings.theme === 'system' ? system : settings.theme) === 'dark' ? dark : light;

  const categories = useMemo(() => allCategories.filter((c) => c.kind !== 'income'), [allCategories]);
  const incomeCategories = useMemo(() => allCategories.filter((c) => c.kind === 'income'), [allCategories]);
  const categoryMap = useMemo(() => Object.fromEntries(allCategories.map((c) => [c.id, c])), [allCategories]);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => ({ ...s, ...patch }));
    Object.entries(patch).forEach(([k, v]) => {
      db.setKv(k, typeof v === 'object' ? JSON.stringify(v) : typeof v === 'boolean' ? (v ? '1' : '0') : v);
    });
    ref.current.settings = { ...ref.current.settings, ...patch };
  }, []);

  const rememberItem = useCallback((kind, item, categoryId) => {
    const key = memoryKey(kind, item);
    if (ref.current.settings.itemMap[key] === categoryId) return;
    updateSettings({ itemMap: { ...ref.current.settings.itemMap, [key]: categoryId } });
  }, [updateSettings]);

  const recallCategory = useCallback((kind, item) => ref.current.settings.itemMap[memoryKey(kind, item)] || null, []);

  // ---------- categories ----------
  const addCategory = useCallback((name, kind = 'expense') => {
    const list = ref.current.allCategories;
    const clean = name.trim();
    const existing = list.find((c) => c.kind === kind && c.name.toLowerCase() === clean.toLowerCase());
    if (existing) return existing;
    const cat = {
      id: uid('c'),
      name: clean.replace(/^./, (ch) => ch.toUpperCase()),
      emoji: kind === 'income' ? '💵' : '🏷️',
      color: CAT_COLORS[list.length % CAT_COLORS.length],
      aliases: '',
      budget: 0,
      sort: Math.max(0, ...list.map((c) => c.sort)) + 1,
      kind,
    };
    db.saveCategory(cat);
    ref.current.allCategories = [...list, cat];
    setAllCategories(ref.current.allCategories);
    return cat;
  }, []);

  const updateCategory = useCallback((cat) => {
    db.saveCategory(cat);
    setAllCategories((list) => list.map((c) => (c.id === cat.id ? cat : c)));
  }, []);

  // ---------- expenses & incomes ----------
  const addEntry = useCallback((kind, { item, amount, categoryId, note, date }) => {
    const now = Date.now();
    const entry = { id: uid(kind === 'income' ? 'i' : 'e'), item, amount, categoryId, note: note || '', date: date || now, addedAt: now };
    db.saveEntry(kind, entry);
    setList[kind]((list) => [entry, ...list].sort(byDateDesc));
    rememberItem(kind, item, categoryId);
    return entry;
  }, [rememberItem, setList]);

  const updateEntry = useCallback((kind, entry) => {
    db.saveEntry(kind, entry);
    setList[kind]((list) => list.map((e) => (e.id === entry.id ? entry : e)).sort(byDateDesc));
    rememberItem(kind, entry.item, entry.categoryId);
  }, [rememberItem, setList]);

  const trashEntries = useCallback((kind, list) => {
    if (!list.length) return [];
    const deletedAt = Date.now();
    db.moveToTrash(kind, list, deletedAt);
    const ids = new Set(list.map((e) => e.id));
    setList[kind]((all) => all.filter((e) => !ids.has(e.id)));
    const items = list.map((e) => ({ ...e, kind, deletedAt }));
    setTrash((t) => [...items, ...t.filter((x) => !ids.has(x.id))]);
    return items;
  }, [setList]);

  const deleteEntryForever = useCallback((kind, id) => {
    db.deleteEntry(kind, id);
    setList[kind]((all) => all.filter((e) => e.id !== id));
  }, [setList]);

  const restoreTrash = useCallback((items) => {
    if (!items.length) return;
    db.restoreFromTrash(items);
    const ids = new Set(items.map((t) => t.id));
    setTrash((t) => t.filter((x) => !ids.has(x.id)));
    ['expense', 'income'].forEach((kind) => {
      const back = items.filter((t) => t.kind === kind).map(({ kind: _k, deletedAt: _d, ...e }) => e);
      if (back.length) setList[kind]((all) => [...all.filter((e) => !ids.has(e.id)), ...back].sort(byDateDesc));
    });
  }, [setList]);

  const purgeTrash = useCallback((ids) => {
    db.deleteTrash(ids);
    const set = new Set(ids);
    setTrash((t) => t.filter((x) => !set.has(x.id)));
  }, []);

  const moveToOther = useCallback((kind, ids) => {
    if (!ids.length) return;
    db.reassignCategory(kind, ids, OTHER[kind]);
    const set = new Set(ids);
    setList[kind]((all) => all.map((e) => (set.has(e.id) ? { ...e, categoryId: OTHER[kind] } : e)));
  }, [setList]);

  // ---------- favorites ----------
  const isFavorite = useCallback((e) => ref.current.settings.favorites.some(
    (f) => itemKey(f.item) === itemKey(e.item) && f.amount === e.amount && f.categoryId === e.categoryId,
  ), []);

  const toggleFavorite = useCallback((e) => {
    const favs = ref.current.settings.favorites;
    const match = (f) => itemKey(f.item) === itemKey(e.item) && f.amount === e.amount && f.categoryId === e.categoryId;
    const exists = favs.some(match);
    updateSettings({
      favorites: exists ? favs.filter((f) => !match(f)) : [...favs, { id: uid('f'), item: e.item, amount: e.amount, categoryId: e.categoryId }],
    });
    return !exists;
  }, [updateSettings]);

  const removeFavorite = useCallback((id) => {
    updateSettings({ favorites: ref.current.settings.favorites.filter((f) => f.id !== id) });
  }, [updateSettings]);

  // ---------- udhaar ----------
  const saveLoan = useCallback((loan) => {
    const full = { ...loan, id: loan.id || uid('l'), addedAt: loan.addedAt || Date.now() };
    db.saveLoan(full);
    setLoans((list) => [full, ...list.filter((l) => l.id !== full.id)].sort(byDateDesc));
    return full;
  }, []);

  const removeLoan = useCallback((id) => {
    db.deleteLoan(id);
    setLoans((list) => list.filter((l) => l.id !== id));
    setPayments((list) => list.filter((p) => p.loanId !== id));
  }, []);

  const addPayment = useCallback((loanId, amount, note) => {
    const p = { id: uid('p'), loanId, amount, date: Date.now(), note: note || '' };
    db.savePayment(p);
    setPayments((list) => [...list, p]);
    return p;
  }, []);

  const removePayment = useCallback((id) => {
    db.deletePayment(id);
    setPayments((list) => list.filter((p) => p.id !== id));
  }, []);

  // ---------- import / wipe ----------
  // Duplicate = same ID, or (when no ID) exact same time-to-second + item + amount + category + note.
  const importData = useCallback((data) => {
    const result = { added: 0, skipped: 0 };
    ['expense', 'income'].forEach((kind) => {
      const rows = data[LIST_KEY[kind]] || [];
      if (!rows.length) return;
      const existing = ref.current[LIST_KEY[kind]];
      const catName = (id) => (ref.current.allCategories.find((c) => c.id === id)?.name || 'Other').toLowerCase();
      const signature = (ts, item, amount, category, note) => (
        [secondKey(ts), itemKey(item), Number(amount), category.trim().toLowerCase(), (note || '').trim().toLowerCase()].join('|')
      );
      const ids = new Set(existing.map((e) => e.id));
      const sigs = new Set(existing.map((e) => signature(e.date, e.item, e.amount, catName(e.categoryId), e.note)));
      const added = [];
      rows.forEach((entry) => {
        const sig = signature(entry.date, entry.item, entry.amount, entry.category, entry.note);
        if (entry.id ? ids.has(entry.id) : sigs.has(sig)) { result.skipped += 1; return; }
        const id = entry.id || uid(kind === 'income' ? 'i' : 'e');
        ids.add(id);
        sigs.add(sig);
        const cat = addCategory(entry.category, kind);
        added.push({ id, item: entry.item, amount: entry.amount, categoryId: cat.id, note: entry.note, date: entry.date, addedAt: entry.date });
      });
      if (added.length) {
        db.saveEntries(kind, added);
        setList[kind]((list) => [...list, ...added].sort(byDateDesc));
        result.added += added.length;
      }
    });

    const loanIds = new Set(ref.current.loans.map((l) => l.id));
    const newLoans = (data.loans || []).filter((l) => !loanIds.has(l.id));
    const payIds = new Set(ref.current.payments.map((p) => p.id));
    const allLoanIds = new Set([...loanIds, ...newLoans.map((l) => l.id)]);
    const newPays = (data.payments || []).filter((p) => !payIds.has(p.id) && allLoanIds.has(p.loanId));
    result.skipped += (data.loans || []).length - newLoans.length + (data.payments || []).length - newPays.length;
    if (newLoans.length || newPays.length) {
      db.importLoans(newLoans, newPays);
      setLoans((list) => [...list, ...newLoans].sort(byDateDesc));
      setPayments((list) => [...list, ...newPays]);
      result.added += newLoans.length + newPays.length;
    }
    return result;
  }, [addCategory, setList]);

  const wipeEntries = useCallback(() => {
    const { expenses: e, incomes: i } = ref.current;
    trashEntries('expense', e);
    trashEntries('income', i);
    return e.length + i.length;
  }, [trashEntries]);

  const value = useMemo(() => ({
    expenses, incomes, categories, incomeCategories, allCategories, categoryMap, trash, loans, payments, settings, colors,
    addEntry, updateEntry, trashEntries, deleteEntryForever, restoreTrash, purgeTrash, moveToOther,
    addCategory, updateCategory, updateSettings, recallCategory,
    isFavorite, toggleFavorite, removeFavorite,
    saveLoan, removeLoan, addPayment, removePayment,
    importData, wipeEntries,
  }), [expenses, incomes, categories, incomeCategories, allCategories, categoryMap, trash, loans, payments, settings, colors,
    addEntry, updateEntry, trashEntries, deleteEntryForever, restoreTrash, purgeTrash, moveToOther,
    addCategory, updateCategory, updateSettings, recallCategory,
    isFavorite, toggleFavorite, removeFavorite,
    saveLoan, removeLoan, addPayment, removePayment, importData, wipeEntries]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
export const useColors = () => useContext(StoreContext).colors;

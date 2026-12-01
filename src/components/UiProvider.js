import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { canEdit, range } from '../utils/date';
import { inr } from '../utils/money';
import { inRange, sum, unusualExpense } from '../utils/stats';
import EditSheet from './EditSheet';

const UiContext = createContext(null);
const ICONS = { success: 'checkmark-circle', error: 'alert-circle', warn: 'warning', info: 'information-circle' };

export function UiProvider({ children, bottomOffset = 90 }) {
  const store = useStore();
  const c = store.colors;
  const [toast, setToast] = useState(null);
  const [sheet, setSheet] = useState(null);
  const timer = useRef(null);
  const latest = useRef(store);
  latest.current = store;

  const showToast = useCallback((t) => {
    clearTimeout(timer.current);
    setToast({ ...t, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), t.duration || 2600);
  }, []);

  const budgetWarning = useCallback((expense) => {
    const { expenses, categoryMap, settings } = latest.current;
    const { start, end } = range('month', expense.date);
    if (start !== range('month', Date.now()).start) return null;
    const all = expenses.filter((e) => e.id !== expense.id).concat(expense);
    const cat = categoryMap[expense.categoryId];
    const checks = [
      cat?.budget ? { name: cat.name, limit: cat.budget, used: sum(inRange(all, start, end, cat.id)) } : null,
      settings.monthlyBudget ? { name: 'Mahine ka budget', limit: settings.monthlyBudget, used: sum(inRange(all, start, end)) } : null,
    ].filter(Boolean);
    for (const b of checks) {
      if (b.used > b.limit) return `${b.name} ${inr(b.used - b.limit)} se cross ho gaya!`;
      if (b.used >= b.limit * 0.8) return `${b.name} ka ${Math.round((b.used / b.limit) * 100)}% use ho gaya`;
    }
    return null;
  }, []);

  const onSaved = useCallback((entry, edited, kind = 'expense', undo) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const cat = latest.current.categoryMap[entry.categoryId];
    const base = `${edited ? 'Update' : 'Save'} ho gaya · ${kind === 'income' ? '+' : ''}${inr(entry.amount)}${cat ? ` · ${cat.name}` : ''}`;
    const action = undo ? { label: 'UNDO', onPress: undo } : undefined;
    if (kind === 'expense') {
      const big = unusualExpense(entry, latest.current.expenses);
      if (big) {
        showToast({ type: 'warn', text: `Ye kharcha normal se bahut bada hai! Aam taur par ~${inr(Math.round(big.typical))}`, duration: 4500, action });
        return;
      }
      const warn = budgetWarning(entry);
      if (warn) { showToast({ type: 'warn', text: warn, duration: 4000, action }); return; }
    }
    showToast({ type: 'success', text: base, action, duration: undo ? 4000 : 2600 });
  }, [budgetWarning, showToast]);

  const onDeleted = useCallback((entry, kind = 'expense') => {
    const items = latest.current.trashEntries(kind, [entry]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    showToast({
      type: 'info',
      text: `${entry.item} delete hua (7 din tak Trash mein)`,
      duration: 5000,
      action: { label: 'UNDO', onPress: () => latest.current.restoreTrash(items) },
    });
  }, [showToast]);

  const addEntry = useCallback((kind, payload, { favorite } = {}) => {
    const entry = latest.current.addEntry(kind, payload);
    if (favorite && kind === 'expense' && !latest.current.isFavorite(entry)) latest.current.toggleFavorite(entry);
    onSaved(entry, false, kind);
    return entry;
  }, [onSaved]);

  const quickAdd = useCallback((fav) => {
    const entry = latest.current.addEntry('expense', { item: fav.item, amount: fav.amount, categoryId: fav.categoryId });
    onSaved(entry, false, 'expense', () => latest.current.deleteEntryForever('expense', entry.id));
  }, [onSaved]);

  const openEdit = useCallback((entry, kind = 'expense') => {
    if (canEdit(entry)) setSheet({ entry, kind });
    else showToast({ type: 'info', text: '30 ghante ke baad edit/delete band ho jata hai 🔒' });
  }, [showToast]);

  const value = useMemo(() => ({ showToast, openEdit, addEntry, quickAdd }), [showToast, openEdit, addEntry, quickAdd]);

  const tone = toast && { success: c.success, error: c.danger, warn: c.warn, info: c.primary }[toast.type || 'info'];

  return (
    <UiContext.Provider value={value}>
      {children}
      <EditSheet state={sheet} onClose={() => setSheet(null)} onSaved={onSaved} onDeleted={onDeleted} />
      {toast && (
        <Animated.View
          key={toast.id}
          entering={FadeInDown.springify().damping(16)}
          exiting={FadeOutDown.duration(200)}
          style={[st.toast, { bottom: bottomOffset, backgroundColor: c.mode === 'dark' ? '#2A2D3A' : '#1C1E29' }]}
        >
          <Ionicons name={ICONS[toast.type || 'info']} size={20} color={tone} />
          <Text style={st.toastText} numberOfLines={2}>{toast.text}</Text>
          {toast.action && (
            <Pressable hitSlop={10} onPress={() => { toast.action.onPress(); setToast(null); }}>
              <Text style={{ color: '#A99CFF', fontWeight: '900', marginLeft: 8 }}>{toast.action.label}</Text>
            </Pressable>
          )}
        </Animated.View>
      )}
    </UiContext.Provider>
  );
}

export const useUi = () => useContext(UiContext);

const st = StyleSheet.create({
  toast: {
    position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingVertical: 14, borderRadius: 18,
    shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  toastText: { color: '#fff', fontWeight: '600', fontSize: 14, flex: 1 },
});

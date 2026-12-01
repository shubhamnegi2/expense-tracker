import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { fmtDateTime } from '../utils/date';
import { itemKey } from '../utils/parse';
import { CatIcon, PressableScale } from './ui';

const MAX_ROWS = 8;

function aliasMatches(item, list) {
  const words = itemKey(item).split(/\s+/).filter((w) => w.length >= 3);
  if (!words.length) return [];
  return list.filter((cat) => {
    const pool = `${cat.name} ${cat.aliases || ''}`.toLowerCase().split(/[\s/]+/).filter((w) => w.length >= 3);
    return words.some((w) => pool.some((p) => p.startsWith(w) || w.startsWith(p)));
  });
}

function searchMatches(q, list) {
  return list
    .filter((cat) => cat.name.toLowerCase().includes(q) || (cat.aliases || '').toLowerCase().split(/\s+/).some((a) => a.startsWith(q)))
    .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)));
}

export default function EntryForm({ kind = 'expense', initial, onSubmit, submitLabel = 'Save', onFocusChange }) {
  const store = useStore();
  const { colors: c, categoryMap, recallCategory, addCategory } = store;
  const list = kind === 'income' ? store.incomeCategories : store.categories;
  const entries = kind === 'income' ? store.incomes : store.expenses;

  const [item, setItem] = useState(initial?.item || '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [catId, setCatId] = useState(initial?.categoryId || null);
  const [manualCat, setManualCat] = useState(!!initial);
  const [query, setQuery] = useState('');
  const [catFocused, setCatFocused] = useState(false);
  const [date, setDate] = useState(new Date(initial?.date || Date.now()));
  const [dateTouched, setDateTouched] = useState(!!initial);
  const [note, setNote] = useState(initial?.note || '');
  const [fav, setFav] = useState(false);
  const [iosPicker, setIosPicker] = useState(false);
  const [error, setError] = useState(null);

  const amountRef = useRef(null);
  const catRef = useRef(null);
  const itemRef = useRef(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  useEffect(() => {
    if (manualCat || !item.trim()) return;
    const remembered = recallCategory(kind, item);
    setCatId(remembered && categoryMap[remembered] ? remembered : null);
  }, [item, kind, manualCat, recallCategory, categoryMap]);

  useEffect(() => { if (!initial) { setCatId(null); setManualCat(false); setQuery(''); } }, [kind, initial]);

  const recent = useMemo(() => {
    const ids = [];
    for (const e of entries) {
      if (!ids.includes(e.categoryId) && categoryMap[e.categoryId]) ids.push(e.categoryId);
      if (ids.length >= 5) break;
    }
    return ids.map((id) => categoryMap[id]).filter((cat) => (cat.kind || 'expense') === kind);
  }, [entries, categoryMap, kind]);

  const suggested = useMemo(() => {
    const out = [];
    const remembered = item.trim() && recallCategory(kind, item);
    if (remembered && categoryMap[remembered]) out.push(categoryMap[remembered]);
    aliasMatches(item, list).forEach((cat) => { if (out.length < 4 && !out.includes(cat)) out.push(cat); });
    return out;
  }, [item, list, kind, recallCategory, categoryMap]);

  const q = query.trim().toLowerCase();
  const dropdown = useMemo(() => {
    if (q) {
      const found = searchMatches(q, list).slice(0, MAX_ROWS);
      const exact = list.some((cat) => cat.name.toLowerCase() === q);
      return [...(exact ? [] : [{ type: 'create', key: 'create' }]), ...found.map((cat) => ({ type: 'cat', key: cat.id, cat }))];
    }
    const rows = [];
    const seen = new Set();
    const push = (label, cats) => {
      const fresh = cats.filter((cat) => !seen.has(cat.id));
      if (!fresh.length) return;
      rows.push({ type: 'header', key: `h_${label}`, label });
      fresh.forEach((cat) => { seen.add(cat.id); rows.push({ type: 'cat', key: `${label}_${cat.id}`, cat }); });
    };
    push('Suggested', suggested);
    push('Recent', recent);
    push('Sab categories', list.slice(0, 40));
    return rows;
  }, [q, list, suggested, recent]);

  const selected = catId && categoryMap[catId];

  const pick = (cat) => {
    Haptics.selectionAsync().catch(() => {});
    setCatId(cat.id);
    setManualCat(true);
    setQuery('');
    setCatFocused(false);
    setError(null);
    catRef.current?.blur();
  };

  const createFromQuery = () => pick(addCategory(query, kind));

  const fail = (msg) => {
    setError(msg);
    shake.value = withSequence(...[-9, 9, -6, 6, 0].map((v) => withTiming(v, { duration: 55 })));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };

  const submit = () => {
    const name = item.trim();
    const value = Number(amount.replace(/,/g, ''));
    if (!name) { fail('Naam likho (kya liya?)'); itemRef.current?.focus(); return; }
    if (!(value > 0)) { fail('Sahi price likho'); amountRef.current?.focus(); return; }
    let categoryId = catId;
    if (!categoryId && query.trim()) categoryId = addCategory(query, kind).id;
    if (!categoryId) { fail('Category chuno ya nayi likho'); catRef.current?.focus(); return; }

    const payload = {
      item: name.charAt(0).toUpperCase() + name.slice(1),
      amount: Math.round(value * 100) / 100,
      categoryId,
      note: note.trim(),
      date: dateTouched ? date.getTime() : Date.now(),
    };
    onSubmit(payload, { favorite: fav });
    if (!initial) {
      setItem(''); setAmount(''); setCatId(null); setManualCat(false); setQuery('');
      setNote(''); setFav(false); setDateTouched(false); setDate(new Date()); setError(null);
      itemRef.current?.blur(); amountRef.current?.blur(); catRef.current?.blur();
    }
  };

  const pickDate = () => {
    if (Platform.OS !== 'android') { setIosPicker((v) => !v); return; }
    DateTimePickerAndroid.open({
      value: date,
      mode: 'date',
      maximumDate: new Date(),
      onValueChange: (_, day) => {
        DateTimePickerAndroid.open({
          value: day,
          mode: 'time',
          onValueChange: (__, time) => {
            const next = new Date(day);
            next.setHours(time.getHours(), time.getMinutes(), new Date().getSeconds(), 0);
            setDate(next.getTime() > Date.now() ? new Date() : next);
            setDateTouched(true);
          },
        });
      },
    });
  };

  const focusCat = (on) => { setCatFocused(on); onFocusChange?.(on); };
  const field = [st.field, { backgroundColor: c.input, color: c.text }];

  return (
    <Animated.View style={shakeStyle}>
      <View style={st.topRow}>
        <View style={[st.box, { flex: 1.6, backgroundColor: c.input }]}>
          <Text style={[st.label, { color: c.sub }]}>{kind === 'income' ? 'Kahan se?' : 'Kya liya?'}</Text>
          <TextInput
            ref={itemRef}
            value={item}
            onChangeText={(v) => { setItem(v); setError(null); }}
            placeholder={kind === 'income' ? 'Salary' : 'Ande'}
            placeholderTextColor={c.faint}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => amountRef.current?.focus()}
            style={[field, { backgroundColor: 'transparent' }]}
          />
        </View>
        <View style={[st.box, { flex: 1, backgroundColor: c.input }]}>
          <Text style={[st.label, { color: c.sub }]}>Price</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: c.sub, fontSize: 17, fontWeight: '800' }}>₹</Text>
            <TextInput
              ref={amountRef}
              value={amount}
              onChangeText={(v) => { setAmount(v.replace(/[^\d.]/g, '')); setError(null); }}
              placeholder="0"
              placeholderTextColor={c.faint}
              keyboardType="decimal-pad"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => catRef.current?.focus()}
              style={[field, { backgroundColor: 'transparent', flex: 1, paddingLeft: 4 }]}
            />
          </View>
        </View>
      </View>

      <View style={[st.box, { backgroundColor: c.input, marginTop: 8, borderWidth: 1.5, borderColor: catFocused ? c.primary : 'transparent' }]}>
        <Text style={[st.label, { color: c.sub }]}>{kind === 'income' ? 'Source' : 'Category'}</Text>
        {selected && !catFocused ? (
          <Animated.View entering={FadeIn.duration(200)} style={st.selectedRow}>
            <CatIcon category={selected} size={30} />
            <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, flex: 1, marginLeft: 10 }}>{selected.name}</Text>
            <Pressable hitSlop={10} onPress={() => { setCatId(null); setManualCat(true); setTimeout(() => catRef.current?.focus(), 50); }}>
              <Text style={{ color: c.primary, fontWeight: '800' }}>Badlo</Text>
            </Pressable>
          </Animated.View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="search" size={16} color={c.sub} />
            <TextInput
              ref={catRef}
              value={query}
              onChangeText={setQuery}
              onFocus={() => focusCat(true)}
              onBlur={() => focusCat(false)}
              placeholder="Search karo ya nayi likho…"
              placeholderTextColor={c.faint}
              returnKeyType="done"
              onSubmitEditing={() => {
                const first = dropdown.find((r) => r.type !== 'header');
                if (first?.type === 'create') createFromQuery();
                else if (first) pick(first.cat);
              }}
              style={[field, { backgroundColor: 'transparent', flex: 1, paddingLeft: 8 }]}
            />
          </View>
        )}
      </View>

      {!catFocused && !selected && suggested.length > 0 && (
        <Animated.View entering={FadeInDown.duration(220)} style={st.suggestRow}>
          {suggested.map((cat) => (
            <PressableScale key={cat.id} onPress={() => pick(cat)} style={[st.suggestChip, { backgroundColor: c.primarySoft }]}>
              <Text>{cat.emoji}</Text>
              <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13 }}>{cat.name}</Text>
            </PressableScale>
          ))}
        </Animated.View>
      )}

      {catFocused && (
        <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOut.duration(150)} style={[st.dropdown, { backgroundColor: c.card, borderColor: c.border }]}>
          {dropdown.map((row) => {
            if (row.type === 'header') return <Text key={row.key} style={[st.header, { color: c.sub }]}>{row.label}</Text>;
            if (row.type === 'create') {
              return (
                <PressableScale key={row.key} onPress={createFromQuery} style={[st.dropRow, { backgroundColor: c.primarySoft }]}>
                  <View style={[st.plus, { backgroundColor: c.primary }]}><Ionicons name="add" size={18} color={c.onPrimary} /></View>
                  <Text style={{ color: c.text, fontWeight: '700', flex: 1 }}>
                    Nayi category: <Text style={{ color: c.primary }}>“{query.trim()}”</Text>
                  </Text>
                </PressableScale>
              );
            }
            return (
              <PressableScale key={row.key} onPress={() => pick(row.cat)} style={st.dropRow} haptic={false}>
                <CatIcon category={row.cat} size={30} />
                <Text style={{ color: c.text, fontWeight: '600', flex: 1, marginLeft: 10 }}>{row.cat.name}</Text>
                {row.cat.id === catId && <Ionicons name="checkmark-circle" size={18} color={c.primary} />}
              </PressableScale>
            );
          })}
          {!dropdown.length && <Text style={{ color: c.sub, padding: 10 }}>Kuch nahi mila</Text>}
        </Animated.View>
      )}

      <View style={st.metaRow}>
        <PressableScale onPress={pickDate} style={[st.metaChip, { backgroundColor: c.input }]}>
          <Ionicons name="time-outline" size={14} color={c.primary} />
          <Text style={{ color: c.text, fontWeight: '600', fontSize: 12.5 }}>{dateTouched ? fmtDateTime(date.getTime()) : 'Abhi'}</Text>
        </PressableScale>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Note (optional)"
          placeholderTextColor={c.faint}
          style={[st.note, { backgroundColor: c.input, color: c.text }]}
        />
        {!initial && kind === 'expense' && (
          <PressableScale onPress={() => setFav((v) => !v)} style={[st.metaChip, { backgroundColor: fav ? c.primarySoft : c.input }]}>
            <Ionicons name={fav ? 'star' : 'star-outline'} size={16} color={fav ? '#F5B301' : c.sub} />
          </PressableScale>
        )}
      </View>

      {iosPicker && (
        <DateTimePicker
          value={date}
          mode="datetime"
          display="spinner"
          maximumDate={new Date()}
          onValueChange={(_, d) => { setDate(d); setDateTouched(true); }}
          themeVariant={c.mode}
        />
      )}

      {!!error && <Animated.Text entering={FadeIn} style={{ color: c.danger, fontWeight: '700', marginTop: 8 }}>{error}</Animated.Text>}

      <PressableScale onPress={submit} style={[st.submit, { backgroundColor: kind === 'income' ? c.success : c.primary }]}>
        <Ionicons name={initial ? 'checkmark' : 'add'} size={20} color="#fff" />
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{submitLabel}</Text>
      </PressableScale>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  topRow: { flexDirection: 'row', gap: 8 },
  box: { borderRadius: 16, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2 },
  label: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  field: { fontSize: 17, fontWeight: '700', paddingVertical: Platform.OS === 'ios' ? 8 : 4 },
  selectedRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  suggestRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  suggestChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  dropdown: { marginTop: 6, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, padding: 6 },
  header: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 8, marginBottom: 2, marginLeft: 6 },
  dropRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingHorizontal: 6, borderRadius: 12 },
  plus: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, borderRadius: 12, minHeight: 38 },
  note: { flex: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13 },
  submit: { flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', height: 52, borderRadius: 16, marginTop: 12 },
});

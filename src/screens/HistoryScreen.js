import React, { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { useUi } from '../components/UiProvider';
import { CategoryChips, Empty, ExpenseRow, PeriodNav, ScreenTitle, Segmented } from '../components/ui';
import { fmtDay, range, startOf } from '../utils/date';
import { inr } from '../utils/money';
import { sum } from '../utils/stats';
import CalendarScreen from './CalendarScreen';

const PERIODS = [
  { key: 'all', label: 'Sab' }, { key: 'day', label: 'Din' }, { key: 'week', label: 'Hafta' },
  { key: 'month', label: 'Mahina' }, { key: 'year', label: 'Saal' },
];
const MODES = [{ key: 'expense', label: 'Kharcha' }, { key: 'income', label: 'Income' }, { key: 'calendar', label: 'Calendar' }];

function EntryList({ kind, modeSwitch }) {
  const store = useStore();
  const { categoryMap, colors: c } = store;
  const list = kind === 'income' ? store.incomes : store.expenses;
  const cats = kind === 'income' ? store.incomeCategories : store.categories;
  const { openEdit, showToast } = useUi();
  const [period, setPeriod] = useState('month');
  const [anchor, setAnchor] = useState(Date.now());
  const [catId, setCatId] = useState(null);
  const [query, setQuery] = useState('');

  const usedCats = useMemo(() => {
    const ids = new Set(list.map((e) => e.categoryId));
    return cats.filter((cat) => ids.has(cat.id));
  }, [list, cats]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const r = period === 'all' ? null : range(period, anchor);
    return list.filter((e) => (!r || (e.date >= r.start && e.date < r.end))
      && (!catId || e.categoryId === catId)
      && (!q || e.item.toLowerCase().includes(q) || (e.note || '').toLowerCase().includes(q)));
  }, [list, period, anchor, catId, query]);

  const sections = useMemo(() => {
    const map = new Map();
    filtered.forEach((e) => {
      const k = startOf('day', e.date);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(e);
    });
    return [...map.entries()].map(([day, data]) => ({ day, data, total: sum(data) }));
  }, [filtered]);

  const toggleFav = (e) => {
    const added = store.toggleFavorite(e);
    showToast({ type: 'success', text: added ? `⭐ ${e.item} favorite mein add` : 'Favorite se hata diya' });
  };

  const header = (
    <View>
      <ScreenTitle title="Hisaab" sub={kind === 'income' ? 'Saari income' : 'Saare kharche'} />
      {modeSwitch}
      <View style={[st.search, { backgroundColor: c.card, borderColor: c.border }]}>
        <Ionicons name="search" size={18} color={c.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={kind === 'income' ? 'Search… (salary)' : 'Search… (ande, chai)'}
          placeholderTextColor={c.faint}
          style={{ flex: 1, color: c.text, fontSize: 15, paddingVertical: 11, marginLeft: 8 }}
        />
        {!!query && <Ionicons name="close-circle" size={18} color={c.sub} onPress={() => setQuery('')} />}
      </View>
      <Segmented options={PERIODS} value={period} onChange={(p) => { setPeriod(p); setAnchor(Date.now()); }} />
      {period !== 'all' && <PeriodNav type={period} anchor={anchor} onChange={setAnchor} />}
      {usedCats.length > 0 && <CategoryChips categories={usedCats} value={catId} onChange={setCatId} />}
      <View style={[st.summary, { backgroundColor: kind === 'income' ? c.successSoft : c.primarySoft }]}>
        <Text style={{ color: kind === 'income' ? c.success : c.primary, fontWeight: '700' }}>{filtered.length} entries</Text>
        <Text style={{ color: kind === 'income' ? c.success : c.primary, fontWeight: '900', fontSize: 18 }}>
          {kind === 'income' ? '+' : ''}{inr(sum(filtered))}
        </Text>
      </View>
    </View>
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(e) => e.id}
      ListHeaderComponent={header}
      contentContainerStyle={st.wrap}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      initialNumToRender={20}
      windowSize={11}
      renderSectionHeader={({ section }) => (
        <View style={st.dayHead}>
          <Text style={{ color: c.text, fontWeight: '800', fontSize: 14 }}>{fmtDay(section.day)}</Text>
          <Text style={{ color: c.sub, fontWeight: '700', fontSize: 13 }}>{inr(section.total)}</Text>
        </View>
      )}
      renderItem={({ item, index }) => (
        <View style={[st.rowCard, { backgroundColor: c.card }]}>
          <ExpenseRow
            expense={item}
            index={index}
            income={kind === 'income'}
            category={categoryMap[item.categoryId]}
            onPress={(e) => openEdit(e, kind)}
            onLongPress={kind === 'expense' ? toggleFav : undefined}
          />
        </View>
      )}
      ListEmptyComponent={<Empty emoji="🔍" title="Kuch nahi mila" sub="Filter ya search badal ke dekho" />}
    />
  );
}

export default function HistoryScreen() {
  const [mode, setMode] = useState('expense');
  const modeSwitch = <Segmented options={MODES} value={mode} onChange={setMode} />;
  if (mode === 'calendar') return <CalendarScreen modeSwitch={modeSwitch} />;
  return <EntryList key={mode} kind={mode} modeSwitch={modeSwitch} />;
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, marginBottom: 12 },
  summary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 16, padding: 14, marginTop: 12 },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, marginBottom: 6, paddingHorizontal: 4 },
  rowCard: { borderRadius: 16, paddingHorizontal: 12, marginBottom: 6 },
});

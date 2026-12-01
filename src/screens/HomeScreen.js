import React, { useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeInRight } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { useUi } from '../components/UiProvider';
import EntryForm from '../components/EntryForm';
import { Card, Empty, ExpenseRow, PressableScale, SectionTitle, Segmented } from '../components/ui';
import { DAYS, greeting, MONTHS, range } from '../utils/date';
import { inr, inrShort } from '../utils/money';
import { buildInsights, inRange, loanInfo, monthForecast, periodTotal, quickItems, sum } from '../utils/stats';

const TONE = { good: 'success', bad: 'danger', info: 'primary' };

export default function HomeScreen({ onNavigate }) {
  const store = useStore();
  const { expenses, incomes, categoryMap, settings, loans, payments, colors: c } = store;
  const { addEntry, quickAdd, openEdit, showToast } = useUi();
  const { width } = useWindowDimensions();
  const [kind, setKind] = useState('expense');

  const balance = useMemo(() => sum(incomes) - sum(expenses), [incomes, expenses]);
  const today = useMemo(() => {
    const { start, end } = range('day', Date.now());
    return [
      ...inRange(expenses, start, end).map((e) => ({ e, kind: 'expense' })),
      ...inRange(incomes, start, end).map((e) => ({ e, kind: 'income' })),
    ].sort((a, b) => b.e.date - a.e.date);
  }, [expenses, incomes]);
  const todaySpent = useMemo(() => sum(today.filter((t) => t.kind === 'expense').map((t) => t.e)), [today]);
  const week = useMemo(() => periodTotal(expenses, 'week'), [expenses]);
  const monthIncome = useMemo(() => periodTotal(incomes, 'month'), [incomes]);
  const fc = useMemo(() => monthForecast(expenses), [expenses]);
  const quick = useMemo(() => {
    const favKeys = new Set(settings.favorites.map((f) => `${f.item.toLowerCase()}|${f.amount}|${f.categoryId}`));
    return quickItems(expenses).filter((q) => !favKeys.has(q.key)).slice(0, 6);
  }, [expenses, settings.favorites]);
  const insights = useMemo(() => buildInsights({ expenses, incomes, categoryMap, monthlyBudget: settings.monthlyBudget }), [expenses, incomes, categoryMap, settings.monthlyBudget]);
  const dueLoans = useMemo(() => loans
    .map((l) => ({ l, info: loanInfo(l, payments) }))
    .filter(({ info }) => !info.settled && info.dueIn !== null && info.dueIn <= 3)
    .sort((a, b) => a.info.dueIn - b.info.dueIn), [loans, payments]);

  const budget = settings.monthlyBudget;
  const used = budget ? fc.spent / budget : 0;
  const now = new Date();
  const cardW = width - 40 - 40;

  const toggleFav = (e) => {
    const added = store.toggleFavorite(e);
    showToast({ type: 'success', text: added ? `⭐ ${e.item} ${inr(e.amount)} favorite mein add` : 'Favorite se hata diya' });
  };

  const removeFav = (f) => Alert.alert('Favorite hatayein?', `${f.item} ${inr(f.amount)}`, [
    { text: 'Nahi' },
    { text: 'Hatao', style: 'destructive', onPress: () => store.removeFavorite(f.id) },
  ]);

  return (
    <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInDown.duration(400)}>
        <Text style={{ color: c.sub, fontSize: 14, fontWeight: '600' }}>
          {DAYS[now.getDay()]}, {now.getDate()} {MONTHS[now.getMonth()]}
        </Text>
        <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16 }}>{greeting()} 👋</Text>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(60).duration(450)} style={[st.hero, { backgroundColor: c.primary }]}>
        <View style={st.heroBlob} />
        <Text style={st.heroLabel}>Balance (income − kharcha)</Text>
        <Text style={[st.heroAmount, balance < 0 && { color: '#FFD1D1' }]}>{inr(balance)}</Text>
        <View style={st.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={st.heroSmallLabel}>Is mahine income</Text>
            <Text style={st.heroSmall}>+{inr(monthIncome)}</Text>
          </View>
          <View style={st.heroDivider} />
          <View style={{ flex: 1 }}>
            <Text style={st.heroSmallLabel}>Is mahine kharcha</Text>
            <Text style={st.heroSmall}>−{inr(fc.spent)}</Text>
          </View>
        </View>
        {!!budget && (
          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Text style={st.heroSmallLabel}>Budget {inr(budget)}</Text>
              <Text style={[st.heroSmallLabel, { color: used > 1 ? '#FFD1D1' : '#fff' }]}>
                {used > 1 ? `${inr(fc.spent - budget)} zyada` : `${inr(budget - fc.spent)} bacha`}
              </Text>
            </View>
            <View style={{ height: 6, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
              <View style={{ height: 6, width: `${Math.min(100, used * 100)}%`, backgroundColor: used > 1 ? '#FF8A8A' : used > 0.8 ? '#FFD166' : '#fff' }} />
            </View>
          </View>
        )}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(100).duration(450)} style={st.grid}>
        {[
          { label: 'Aaj', value: inr(todaySpent), icon: 'today' },
          { label: 'Is hafte', value: inr(week), icon: 'calendar' },
          { label: 'Rozana avg', value: inr(Math.round(fc.perDay)), icon: 'stats-chart' },
          { label: 'Month-end tak', value: fc.forecast ? `~${inrShort(fc.forecast)}` : '—', icon: 'trending-up' },
        ].map((x) => (
          <View key={x.label} style={[st.gridItem, { backgroundColor: c.card, borderColor: c.border }]}>
            <Ionicons name={x.icon} size={15} color={c.primary} />
            <Text style={{ color: c.sub, fontSize: 11.5, fontWeight: '600', marginTop: 4 }}>{x.label}</Text>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 16, fontWeight: '900' }}>{x.value}</Text>
          </View>
        ))}
      </Animated.View>

      <Card delay={140}>
        <Segmented
          options={[{ key: 'expense', label: '− Kharcha' }, { key: 'income', label: '+ Income' }]}
          value={kind}
          onChange={setKind}
        />
        <EntryForm
          kind={kind}
          onSubmit={(payload, opts) => addEntry(kind, payload, opts)}
          submitLabel={kind === 'income' ? 'Income save karo' : 'Kharcha save karo'}
        />
      </Card>

      {kind === 'expense' && (settings.favorites.length > 0 || quick.length > 0) && (
        <Animated.View entering={FadeInDown.delay(180)}>
          <Text style={[st.miniTitle, { color: c.sub }]}>Ek tap mein save ⚡ <Text style={{ fontWeight: '500' }}>(long-press = hatao)</Text></Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -20, marginBottom: 14 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
            {settings.favorites.map((f) => (
              <PressableScale key={f.id} onPress={() => quickAdd(f)} onLongPress={() => removeFav(f)} style={[st.quick, { backgroundColor: c.primarySoft }]}>
                <Ionicons name="star" size={12} color="#F5B301" />
                <Text style={{ color: c.primary, fontWeight: '700', fontSize: 13 }}>{categoryMap[f.categoryId]?.emoji} {f.item} {inr(f.amount)}</Text>
              </PressableScale>
            ))}
            {quick.map((q) => (
              <PressableScale key={q.key} onPress={() => quickAdd(q)} onLongPress={() => toggleFav(q)} style={[st.quick, { backgroundColor: c.input }]}>
                <Ionicons name="flash" size={12} color={c.sub} />
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>{categoryMap[q.categoryId]?.emoji} {q.item} {inr(q.amount)}</Text>
              </PressableScale>
            ))}
          </ScrollView>
        </Animated.View>
      )}

      {dueLoans.length > 0 && (
        <PressableScale onPress={() => onNavigate?.('loans')} style={[st.alert, { backgroundColor: c.dangerSoft }]} haptic={false}>
          <Ionicons name="alarm" size={20} color={c.danger} />
          <View style={{ flex: 1 }}>
            {dueLoans.slice(0, 3).map(({ l, info }) => (
              <Text key={l.id} style={{ color: c.danger, fontWeight: '700', fontSize: 13 }}>
                {l.person}: {inr(info.remaining)} {l.type === 'lent' ? 'wapas aane' : 'wapas dene'}{' '}
                {info.dueIn < 0 ? `the ${-info.dueIn} din pehle` : info.dueIn === 0 ? 'aaj hain' : `hain ${info.dueIn} din mein`}
              </Text>
            ))}
          </View>
          <Ionicons name="chevron-forward" size={18} color={c.danger} />
        </PressableScale>
      )}

      {insights.length > 0 && (
        <View style={{ marginBottom: 14 }}>
          <SectionTitle>Smart insights 💡</SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardW + 10}
            decelerationRate="fast"
            style={{ marginHorizontal: -20 }}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
          >
            {insights.map((ins, i) => (
              <Animated.View key={ins.text} entering={FadeInRight.delay(i * 70).duration(350)} style={[st.insight, { width: cardW, backgroundColor: c.card, borderColor: c.border }]}>
                <View style={[st.insightIcon, { backgroundColor: `${c[TONE[ins.tone]]}22` }]}>
                  <Text style={{ fontSize: 20 }}>{ins.icon}</Text>
                </View>
                <Text style={{ color: c.text, fontWeight: '600', fontSize: 14, flex: 1, lineHeight: 20 }}>{ins.text}</Text>
              </Animated.View>
            ))}
          </ScrollView>
        </View>
      )}

      <Card delay={220}>
        <SectionTitle right={<Text style={{ color: c.sub, fontWeight: '600' }}>{today.length} entries</Text>}>Aaj</SectionTitle>
        {today.length === 0
          ? <Empty emoji="☕" title="Aaj abhi tak kuch nahi likha" sub="Upar naam, price aur category bharo" />
          : today.map(({ e, kind: k }, i) => (
            <ExpenseRow
              key={e.id}
              index={i}
              expense={e}
              income={k === 'income'}
              category={categoryMap[e.categoryId]}
              onPress={() => openEdit(e, k)}
              onLongPress={k === 'expense' ? toggleFav : undefined}
            />
          ))}
        {today.length > 0 && <Text style={{ color: c.faint, fontSize: 11.5, textAlign: 'center', marginTop: 6 }}>Tap = edit · Long-press = ⭐ favorite</Text>}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  hero: { borderRadius: 26, padding: 20, marginBottom: 12, overflow: 'hidden' },
  heroBlob: { position: 'absolute', width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.09)', right: -70, top: -90 },
  heroLabel: { color: 'rgba(255,255,255,0.8)', fontWeight: '700', fontSize: 13 },
  heroAmount: { color: '#fff', fontSize: 38, fontWeight: '900', letterSpacing: -1, marginVertical: 4 },
  heroRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 14 },
  heroDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.25)' },
  heroSmallLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600' },
  heroSmall: { color: '#fff', fontSize: 16, fontWeight: '800' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  gridItem: { flexGrow: 1, flexBasis: '45%', borderRadius: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth },
  miniTitle: { fontSize: 12, fontWeight: '800', marginBottom: 8 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 14 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, padding: 14, marginBottom: 14 },
  insight: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 14, borderWidth: StyleSheet.hairlineWidth, minHeight: 84 },
  insightIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});

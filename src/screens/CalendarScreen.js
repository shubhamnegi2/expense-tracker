import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useStore } from '../store';
import { useUi } from '../components/UiProvider';
import { Card, Empty, ExpenseRow, PeriodNav, PressableScale, ScreenTitle, SectionTitle } from '../components/ui';
import { DAY, fmtDay, range, startOf } from '../utils/date';
import { inr, inrShort } from '../utils/money';
import { dayTotals, inRange, noSpendDays, sum } from '../utils/stats';

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function CalendarScreen({ modeSwitch }) {
  const { expenses, categoryMap, colors: c } = useStore();
  const { openEdit } = useUi();
  const [anchor, setAnchor] = useState(Date.now());
  const [selected, setSelected] = useState(startOf('day', Date.now()));

  const { start, end } = range('month', anchor);
  const monthTotal = useMemo(() => sum(inRange(expenses, start, end)), [expenses, start, end]);
  const zeroDays = useMemo(() => new Set(noSpendDays(expenses, start, end)), [expenses, start, end]);

  const { cells, max } = useMemo(() => {
    const totals = dayTotals(expenses, start, end);
    const out = Array((new Date(start).getDay() + 6) % 7).fill(null);
    for (let d = new Date(start); d.getTime() < end; d.setDate(d.getDate() + 1)) {
      out.push({ ts: d.getTime(), day: d.getDate(), total: totals[d.getTime()] || 0 });
    }
    while (out.length % 7) out.push(null);
    return { cells: out, max: Math.max(1, ...Object.values(totals)) };
  }, [expenses, start, end]);

  const dayList = useMemo(() => {
    const r = range('day', selected);
    return inRange(expenses, r.start, r.end);
  }, [expenses, selected]);

  const today = startOf('day', Date.now());
  const daysSoFar = Math.max(1, Math.min(Math.round((end - start) / DAY), Math.ceil((Math.min(Date.now(), end) - start) / DAY)));

  return (
    <ScrollView contentContainerStyle={st.wrap} showsVerticalScrollIndicator={false}>
      <ScreenTitle title="Hisaab" sub="Din-wise kharcha" />
      {modeSwitch}
      <PeriodNav type="month" anchor={anchor} onChange={setAnchor} />

      <View style={st.statRow}>
        {[
          { label: 'Total', value: inr(monthTotal) },
          { label: 'Rozana avg', value: inr(Math.round(monthTotal / daysSoFar)) },
          { label: 'No-spend din', value: `${zeroDays.size} 🟢` },
        ].map((x) => (
          <View key={x.label} style={[st.stat, { backgroundColor: c.card, borderColor: c.border }]}>
            <Text style={{ color: c.sub, fontSize: 11.5, fontWeight: '600' }}>{x.label}</Text>
            <Text numberOfLines={1} style={{ color: c.text, fontSize: 16, fontWeight: '900' }}>{x.value}</Text>
          </View>
        ))}
      </View>

      <Card>
        <View style={st.grid}>
          {WEEK.map((w, i) => (
            <Text key={`${w}${i}`} style={[st.weekDay, { color: c.sub }]}>{w}</Text>
          ))}
        </View>
        <Animated.View key={start} entering={FadeIn.duration(300)} style={st.grid}>
          {cells.map((cell, i) => {
            if (!cell) return <View key={`x${i}`} style={st.cell} />;
            const isSel = cell.ts === selected;
            const isToday = cell.ts === today;
            const future = cell.ts > today;
            const heat = cell.total ? 0.15 + 0.7 * (cell.total / max) : 0;
            const alpha = Math.round(heat * 255).toString(16).padStart(2, '0');
            const strong = heat > 0.55;
            return (
              <View key={cell.ts} style={st.cell}>
                <PressableScale
                  disabled={future}
                  onPress={() => setSelected(cell.ts)}
                  style={[st.cellInner, {
                    backgroundColor: isSel ? c.text : cell.total ? `${c.primary}${alpha}` : 'transparent',
                    borderColor: isToday && !isSel ? c.primary : 'transparent',
                  }]}
                >
                  <Text style={{ color: isSel ? c.bg : strong ? '#fff' : future ? c.faint : c.text, fontWeight: '800', fontSize: 14 }}>{cell.day}</Text>
                  {!!cell.total && (
                    <Text numberOfLines={1} style={{ color: isSel ? c.bg : strong ? '#fff' : c.text, fontSize: 9, fontWeight: '700', opacity: 0.9 }}>
                      {inrShort(cell.total)}
                    </Text>
                  )}
                  {zeroDays.has(cell.ts) && <View style={[st.dot, { backgroundColor: c.success }]} />}
                </PressableScale>
              </View>
            );
          })}
        </Animated.View>
        <View style={st.legend}>
          <Text style={{ color: c.sub, fontSize: 11 }}>Kam</Text>
          {[0.15, 0.35, 0.55, 0.85].map((h) => (
            <View key={h} style={[st.legendBox, { backgroundColor: `${c.primary}${Math.round(h * 255).toString(16).padStart(2, '0')}` }]} />
          ))}
          <Text style={{ color: c.sub, fontSize: 11 }}>Zyada</Text>
          <View style={[st.dot, { position: 'relative', bottom: 0, backgroundColor: c.success, marginLeft: 12 }]} />
          <Text style={{ color: c.sub, fontSize: 11 }}>Zero kharcha</Text>
        </View>
      </Card>

      <Card>
        <SectionTitle right={<Text style={{ color: c.primary, fontWeight: '900' }}>{inr(sum(dayList))}</Text>}>
          {fmtDay(selected)}
        </SectionTitle>
        {dayList.length === 0
          ? <Empty emoji={zeroDays.has(selected) ? '🟢' : '🌙'} title={zeroDays.has(selected) ? 'No-spend day! Shabaash 👏' : 'Is din koi kharcha nahi'} />
          : dayList.map((e, i) => (
            <ExpenseRow key={e.id} index={i} expense={e} category={categoryMap[e.categoryId]} onPress={() => openEdit(e, 'expense')} />
          ))}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  statRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  stat: { flex: 1, borderRadius: 16, padding: 12, borderWidth: StyleSheet.hairlineWidth, gap: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekDay: { width: `${100 / 7}%`, textAlign: 'center', fontWeight: '800', fontSize: 12, marginBottom: 6 },
  cell: { width: `${100 / 7}%`, aspectRatio: 0.92, padding: 2.5 },
  cellInner: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  dot: { position: 'absolute', bottom: 4, width: 5, height: 5, borderRadius: 3 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12, justifyContent: 'center' },
  legendBox: { width: 14, height: 14, borderRadius: 4 },
});

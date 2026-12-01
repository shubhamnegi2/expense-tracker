import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { useStore } from '../store';
import {
  Bar, CatIcon, CategoryChips, Change, Card, Empty, PeriodNav, PressableScale, ScreenTitle, SectionTitle, Segmented,
} from '../components/ui';
import { daysInPeriod, periodLabel, PREV_LABEL, range, shift, shortLabel, startOf } from '../utils/date';
import { inr, inrShort, pctChange } from '../utils/money';
import {
  byCategory, frequentItems, inRange, monthForecast, noSpendDays, sameRangeLastYear, sum, topItems, trend,
} from '../utils/stats';

const PREV_TITLE = { day: 'Pichhla din', week: 'Pichhla hafta', month: 'Pichhla mahina', year: 'Pichhla saal' };
const PERIODS = [{ key: 'day', label: 'Din' }, { key: 'week', label: 'Hafta' }, { key: 'month', label: 'Mahina' }, { key: 'year', label: 'Saal' }];

function TrendBar({ ratio, active, label, value, index }) {
  const { colors: c } = useStore();
  const h = useSharedValue(0);
  useEffect(() => { h.value = withDelay(index * 60, withSpring(ratio, { damping: 16 })); }, [ratio, index, h]);
  const anim = useAnimatedStyle(() => ({ height: `${Math.max(2, h.value * 100)}%` }));
  return (
    <View style={st.trendCol}>
      <Text numberOfLines={1} style={{ color: active ? c.primary : c.sub, fontSize: 10, fontWeight: '700', marginBottom: 4 }}>{value ? inrShort(value) : ''}</Text>
      <View style={st.trendTrack}>
        <Animated.View style={[st.trendFill, { backgroundColor: active ? c.primary : `${c.primary}55` }, anim]} />
      </View>
      <Text numberOfLines={1} style={{ color: active ? c.text : c.sub, fontSize: 11, fontWeight: active ? '800' : '600', marginTop: 6 }}>{label}</Text>
    </View>
  );
}

export default function StatsScreen() {
  const { expenses, incomes, categories, categoryMap, settings, colors: c } = useStore();
  const [period, setPeriod] = useState('month');
  const [anchor, setAnchor] = useState(Date.now());
  const [catId, setCatId] = useState(null);
  const [topMode, setTopMode] = useState('amount');

  const data = useMemo(() => {
    const { start, end } = range(period, anchor);
    const prevStart = shift(period, start, -1);
    const now = inRange(expenses, start, end, catId);
    const prev = inRange(expenses, prevStart, start, catId);
    const prevByCat = Object.fromEntries(byCategory(prev).map((x) => [x.categoryId, x.total]));
    const cats = byCategory(now).map((x) => ({ ...x, prev: prevByCat[x.categoryId] || 0 }));
    const movers = byCategory([...now, ...prev]).map((x) => {
      const curr = cats.find((k) => k.categoryId === x.categoryId)?.total || 0;
      const before = prevByCat[x.categoryId] || 0;
      return { categoryId: x.categoryId, diff: curr - before, pct: pctChange(curr, before) };
    }).filter((m) => m.diff !== 0);
    const elapsed = Math.min(daysInPeriod(period, start), Math.ceil((Math.min(Date.now(), end) - start) / 86400000));
    const ly = sameRangeLastYear(period, start);
    const isCurrentMonth = period === 'month' && start === startOf('month', Date.now());
    return {
      start,
      total: sum(now),
      prevTotal: sum(prev),
      lastYear: period === 'year' ? null : { start: ly.start, total: sum(inRange(expenses, ly.start, ly.end, catId)) },
      income: sum(inRange(incomes, start, end)),
      zeroDays: period === 'day' ? null : noSpendDays(expenses, start, end).length,
      forecast: isCurrentMonth && !catId ? monthForecast(expenses).forecast : null,
      count: now.length,
      cats,
      top: topItems(now),
      frequent: frequentItems(now),
      trend: trend(expenses, period, anchor, 6, catId),
      up: movers.filter((m) => m.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3),
      down: movers.filter((m) => m.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 3),
      perDay: period === 'day' ? null : sum(now) / Math.max(1, elapsed),
    };
  }, [expenses, incomes, period, anchor, catId]);

  const usedCats = useMemo(() => {
    const ids = new Set(expenses.map((e) => e.categoryId));
    return categories.filter((cat) => ids.has(cat.id));
  }, [expenses, categories]);

  const trendMax = Math.max(1, ...data.trend.map((t) => t.total));
  const current = startOf(period, anchor);
  const diff = data.total - data.prevTotal;
  const selectedCat = catId && categoryMap[catId];

  return (
    <ScrollView contentContainerStyle={st.wrap} showsVerticalScrollIndicator={false}>
      <ScreenTitle title="Report" sub="Comparison & insights" />
      <Segmented options={PERIODS} value={period} onChange={(p) => { setPeriod(p); setAnchor(Date.now()); }} />
      <PeriodNav type={period} anchor={anchor} onChange={setAnchor} />
      {usedCats.length > 0 && <CategoryChips categories={usedCats} value={catId} onChange={setCatId} />}
      <View style={{ height: 14 }} />

      <Card style={{ backgroundColor: c.primary, borderColor: c.primary }}>
        <Text style={st.heroLabel}>{selectedCat ? `${selectedCat.emoji} ${selectedCat.name}` : 'Total kharcha'}</Text>
        <Text style={st.heroAmount}>{inr(data.total)}</Text>
        <View style={st.heroPill}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>
            {data.prevTotal || data.total
              ? `${diff > 0 ? '▲' : diff < 0 ? '▼' : '='} ${inr(Math.abs(diff))} ${PREV_LABEL[period]} se ${diff > 0 ? 'zyada' : diff < 0 ? 'kam' : ''}`
              : 'Koi data nahi'}
            {data.prevTotal > 0 && diff !== 0 ? ` (${Math.abs(pctChange(data.total, data.prevTotal))}%)` : ''}
          </Text>
        </View>
        <View style={st.heroStats}>
          <View><Text style={st.heroSmallLabel}>Entries</Text><Text style={st.heroSmall}>{data.count}</Text></View>
          {data.perDay !== null && <View><Text style={st.heroSmallLabel}>Rozana avg</Text><Text style={st.heroSmall}>{inr(Math.round(data.perDay))}</Text></View>}
          <View><Text style={st.heroSmallLabel}>{PREV_TITLE[period]}</Text><Text style={st.heroSmall}>{inr(data.prevTotal)}</Text></View>
        </View>
        {data.lastYear && (
          <View style={st.heroFoot}>
            <Text style={st.heroSmallLabel}>Pichhle saal ({periodLabel(period, data.lastYear.start)})</Text>
            <Text style={{ color: '#fff', fontWeight: '800' }}>
              {inr(data.lastYear.total)}
              {data.lastYear.total > 0 ? `  ${data.total >= data.lastYear.total ? '▲' : '▼'} ${Math.abs(pctChange(data.total, data.lastYear.total))}%` : ''}
            </Text>
          </View>
        )}
        {data.forecast && (
          <View style={st.heroFoot}>
            <Text style={st.heroSmallLabel}>🔮 Month-end tak (andaza)</Text>
            <Text style={{ color: settings.monthlyBudget && data.forecast > settings.monthlyBudget ? '#FFD1D1' : '#fff', fontWeight: '800' }}>
              ~{inr(Math.round(data.forecast))}
            </Text>
          </View>
        )}
      </Card>

      {!catId && (data.income > 0 || data.total > 0) && (
        <Card delay={30}>
          <SectionTitle>Income vs Kharcha</SectionTitle>
          {[
            { label: 'Income', value: data.income, color: c.success },
            { label: 'Kharcha', value: data.total, color: c.danger },
          ].map((x) => (
            <View key={x.label} style={{ marginBottom: 10 }}>
              <View style={st.catTop}>
                <Text style={{ color: c.text, fontWeight: '700' }}>{x.label}</Text>
                <Text style={{ color: x.color, fontWeight: '800' }}>{inr(x.value)}</Text>
              </View>
              <Bar ratio={x.value / Math.max(1, data.income, data.total)} color={x.color} />
            </View>
          ))}
          <View style={[st.saveRow, { backgroundColor: data.income - data.total >= 0 ? c.successSoft : c.dangerSoft }]}>
            <Text style={{ color: data.income - data.total >= 0 ? c.success : c.danger, fontWeight: '800' }}>
              {data.income - data.total >= 0 ? '🐷 Bachat' : '⚠️ Income se zyada kharcha'}
            </Text>
            <Text style={{ color: data.income - data.total >= 0 ? c.success : c.danger, fontWeight: '900' }}>
              {inr(Math.abs(data.income - data.total))}
              {data.income > 0 ? ` (${Math.round(((data.income - data.total) / data.income) * 100)}%)` : ''}
            </Text>
          </View>
          {data.zeroDays !== null && (
            <Text style={{ color: c.sub, fontSize: 12.5, marginTop: 10 }}>🟢 Is period mein {data.zeroDays} din bina kisi kharche ke.</Text>
          )}
        </Card>
      )}

      <Card delay={60}>
        <SectionTitle>Trend</SectionTitle>
        <View style={st.trendRow}>
          {data.trend.map((t, i) => (
            <TrendBar key={`${period}${t.start}`} index={i} ratio={t.total / trendMax} active={t.start === current} label={shortLabel(period, t.start)} value={t.total} />
          ))}
        </View>
      </Card>

      {!catId && (
        <Card delay={120}>
          <SectionTitle>Category wise</SectionTitle>
          {data.cats.length === 0 && <Empty emoji="📊" title="Is period mein koi kharcha nahi" />}
          {data.cats.map((x, i) => {
            const cat = categoryMap[x.categoryId];
            return (
              <PressableScale key={x.categoryId} onPress={() => setCatId(x.categoryId)} style={st.catRow}>
                <CatIcon category={cat} size={38} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={st.catTop}>
                    <Text numberOfLines={1} style={{ color: c.text, fontWeight: '700', flex: 1 }}>{cat?.name || 'Other'}</Text>
                    <Text style={{ color: c.text, fontWeight: '800' }}>{inr(x.total)}</Text>
                  </View>
                  <Bar ratio={x.total / data.cats[0].total} color={cat?.color} delay={i * 60} />
                  <View style={[st.catTop, { marginTop: 4 }]}>
                    <Text style={{ color: c.sub, fontSize: 12 }}>{Math.round((x.total / data.total) * 100)}% · {x.count} entries</Text>
                    <Change pct={pctChange(x.total, x.prev)} />
                  </View>
                </View>
              </PressableScale>
            );
          })}
        </Card>
      )}

      {!catId && (data.up.length > 0 || data.down.length > 0) && (
        <Card delay={180}>
          <SectionTitle>Kya badha, kya ghata</SectionTitle>
          {[...data.up, ...data.down].map((m) => {
            const cat = categoryMap[m.categoryId];
            const up = m.diff > 0;
            return (
              <View key={m.categoryId} style={st.moverRow}>
                <Text style={{ fontSize: 18, width: 30 }}>{cat?.emoji}</Text>
                <Text numberOfLines={1} style={{ color: c.text, fontWeight: '600', flex: 1 }}>{cat?.name}</Text>
                <View style={[st.moverPill, { backgroundColor: up ? c.dangerSoft : c.successSoft }]}>
                  <Text style={{ color: up ? c.danger : c.success, fontWeight: '800', fontSize: 13 }}>
                    {up ? '+' : '−'}{inr(Math.abs(m.diff))}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
      )}

      <Card delay={240}>
        <SectionTitle>Top cheezein</SectionTitle>
        <Segmented
          options={[{ key: 'amount', label: 'Sabse mehengi' }, { key: 'count', label: 'Sabse zyada baar' }]}
          value={topMode}
          onChange={setTopMode}
        />
        {data.top.length === 0 && <Empty emoji="🏆" title="Abhi kuch nahi" />}
        {(topMode === 'amount' ? data.top : data.frequent).map((t, i) => (
          <View key={t.item} style={st.moverRow}>
            <Text style={[st.rank, { color: i === 0 ? c.primary : c.sub }]}>{i + 1}</Text>
            <Text style={{ fontSize: 18, marginRight: 8 }}>{categoryMap[t.categoryId]?.emoji}</Text>
            <Text numberOfLines={1} style={{ color: c.text, fontWeight: '600', flex: 1 }}>
              {t.item} <Text style={{ color: c.sub, fontSize: 12 }}>{topMode === 'amount' ? `×${t.count}` : inr(t.total)}</Text>
            </Text>
            <Text style={{ color: c.text, fontWeight: '800' }}>{topMode === 'amount' ? inr(t.total) : `${t.count} baar`}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontWeight: '700' },
  heroAmount: { color: '#fff', fontSize: 36, fontWeight: '900', letterSpacing: -1, marginVertical: 4 },
  heroPill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  heroStats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  heroSmallLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '600' },
  heroSmall: { color: '#fff', fontSize: 16, fontWeight: '800', marginTop: 2 },
  heroFoot: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.3)' },
  saveRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 14, padding: 12, marginTop: 4 },
  trendRow: { flexDirection: 'row', height: 170, gap: 8 },
  trendCol: { flex: 1, alignItems: 'center' },
  trendTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  trendFill: { width: '100%', borderRadius: 10 },
  catRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  catTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  moverRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  moverPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  rank: { width: 24, fontWeight: '900', fontSize: 16 },
});

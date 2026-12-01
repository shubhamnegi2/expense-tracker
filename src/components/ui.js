import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn, FadeInDown, FadeOut, LinearTransition, useAnimatedStyle, useSharedValue, withSpring, withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../store';
import { canEdit, fmtTime, periodLabel, shift, startOf } from '../utils/date';
import { inr } from '../utils/money';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export const tap = () => Haptics.selectionAsync().catch(() => {});

export function PressableScale({ onPress, style, children, disabled, haptic = true, ...rest }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={() => { scale.value = withSpring(0.96, { damping: 15, stiffness: 300 }); }}
      onPressOut={() => { scale.value = withSpring(1, { damping: 12, stiffness: 250 }); }}
      onPress={(e) => { if (haptic) tap(); onPress?.(e); }}
      style={[style, anim, disabled && { opacity: 0.45 }]}
    >
      {children}
    </AnimatedPressable>
  );
}

export function Card({ style, children, delay = 0 }) {
  const c = useColors();
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(380)}
      style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, style]}
    >
      {children}
    </Animated.View>
  );
}

export function SectionTitle({ children, right }) {
  const c = useColors();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: c.text }]}>{children}</Text>
      {right}
    </View>
  );
}

export function ScreenTitle({ title, sub }) {
  const c = useColors();
  return (
    <View style={{ marginBottom: 14 }}>
      {!!sub && <Text style={{ color: c.sub, fontSize: 13, fontWeight: '600' }}>{sub}</Text>}
      <Text style={{ color: c.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 }}>{title}</Text>
    </View>
  );
}

export function Segmented({ options, value, onChange }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.key === value));
  const x = useSharedValue(0);
  const seg = width / options.length;

  useEffect(() => { x.value = withSpring(index * seg, { damping: 18, stiffness: 180 }); }, [index, seg, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width - 8)}
      style={[styles.segment, { backgroundColor: c.input }]}
    >
      {width > 0 && (
        <Animated.View style={[styles.segmentPill, { width: seg, backgroundColor: c.card }, pill]} />
      )}
      {options.map((o) => (
        <Pressable key={o.key} style={styles.segmentItem} onPress={() => { tap(); onChange(o.key); }}>
          <Text style={{ color: o.key === value ? c.text : c.sub, fontWeight: '700', fontSize: 13 }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PeriodNav({ type, anchor, onChange }) {
  const c = useColors();
  const start = startOf(type, anchor);
  const atNow = start >= startOf(type, Date.now());
  return (
    <View style={styles.periodNav}>
      <PressableScale onPress={() => onChange(shift(type, start, -1))} style={[styles.navBtn, { backgroundColor: c.input }]}>
        <Ionicons name="chevron-back" size={18} color={c.text} />
      </PressableScale>
      <Animated.Text key={`${type}${start}`} entering={FadeIn.duration(250)} style={[styles.periodText, { color: c.text }]}>
        {periodLabel(type, start)}
      </Animated.Text>
      <PressableScale disabled={atNow} onPress={() => onChange(shift(type, start, 1))} style={[styles.navBtn, { backgroundColor: c.input }]}>
        <Ionicons name="chevron-forward" size={18} color={c.text} />
      </PressableScale>
    </View>
  );
}

export function CategoryChips({ categories, value, onChange }) {
  const c = useColors();
  const all = [{ id: null, name: 'Sab', emoji: '✨' }, ...categories];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }} style={{ marginHorizontal: -20 }}>
      <View style={{ width: 12 }} />
      {all.map((cat) => {
        const active = value === cat.id;
        return (
          <PressableScale
            key={cat.id || 'all'}
            onPress={() => onChange(cat.id)}
            style={[styles.chip, { backgroundColor: active ? c.primary : c.card, borderColor: active ? c.primary : c.border }]}
          >
            <Text style={{ fontSize: 14 }}>{cat.emoji}</Text>
            <Text style={{ color: active ? c.onPrimary : c.text, fontWeight: '600', fontSize: 13 }}>{cat.name}</Text>
          </PressableScale>
        );
      })}
      <View style={{ width: 12 }} />
    </ScrollView>
  );
}

export function CatIcon({ category, size = 42 }) {
  return (
    <View style={[styles.catIcon, { width: size, height: size, borderRadius: size * 0.32, backgroundColor: `${category?.color || '#888'}22` }]}>
      <Text style={{ fontSize: size * 0.48 }}>{category?.emoji || '📦'}</Text>
    </View>
  );
}

export function ExpenseRow({ expense, category, onPress, onLongPress, showDate, income, index = 0 }) {
  const c = useColors();
  const editable = canEdit(expense);
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(320)} exiting={FadeOut.duration(200)} layout={LinearTransition.springify().damping(18)}>
      <PressableScale onPress={() => onPress?.(expense)} onLongPress={onLongPress ? () => { tap(); onLongPress(expense); } : undefined} style={styles.row} haptic={false}>
        <CatIcon category={category} />
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text numberOfLines={1} style={[styles.rowTitle, { color: c.text }]}>{expense.item}</Text>
          <Text numberOfLines={1} style={{ color: c.sub, fontSize: 12.5, marginTop: 2 }}>
            {category?.name || 'Other'} · {showDate ? `${new Date(expense.date).getDate()}/${new Date(expense.date).getMonth() + 1} ` : ''}{fmtTime(expense.date)}
            {expense.note ? ` · ${expense.note}` : ''}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.rowAmount, { color: income ? c.success : c.text }]}>{income ? '+' : ''}{inr(expense.amount)}</Text>
          {!editable && <Ionicons name="lock-closed" size={11} color={c.faint} style={{ marginTop: 3 }} />}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

export function Bar({ ratio, color, height = 8, delay = 0 }) {
  const c = useColors();
  const w = useSharedValue(0);
  useEffect(() => { w.value = withTiming(Math.max(0, Math.min(1, ratio || 0)), { duration: 700 + delay }); }, [ratio, delay, w]);
  const anim = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: c.input, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color || c.primary }, anim]} />
    </View>
  );
}

export function Empty({ emoji = '🪹', title, sub }) {
  const c = useColors();
  return (
    <Animated.View entering={FadeIn.duration(400)} style={{ alignItems: 'center', paddingVertical: 36 }}>
      <Text style={{ fontSize: 44 }}>{emoji}</Text>
      <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, marginTop: 10 }}>{title}</Text>
      {!!sub && <Text style={{ color: c.sub, fontSize: 13, marginTop: 4, textAlign: 'center' }}>{sub}</Text>}
    </Animated.View>
  );
}

export function Change({ pct, inverse }) {
  const c = useColors();
  if (pct === null) return <Text style={{ color: c.sub, fontSize: 12, fontWeight: '600' }}>naya</Text>;
  if (pct === 0) return <Text style={{ color: c.sub, fontSize: 12, fontWeight: '600' }}>same</Text>;
  const up = pct > 0;
  const color = up !== !!inverse ? c.danger : c.success;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Ionicons name={up ? 'arrow-up' : 'arrow-down'} size={12} color={color} />
      <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{Math.abs(pct)}%</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 16, borderWidth: StyleSheet.hairlineWidth, marginBottom: 14 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  segment: { flexDirection: 'row', borderRadius: 14, padding: 4, marginBottom: 12 },
  segmentPill: { position: 'absolute', top: 4, bottom: 4, left: 4, borderRadius: 11, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 9 },
  periodNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  navBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  periodText: { fontSize: 16, fontWeight: '800' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  catIcon: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rowTitle: { fontSize: 15.5, fontWeight: '700' },
  rowAmount: { fontSize: 15.5, fontWeight: '800' },
});

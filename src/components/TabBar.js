import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../store';
import { tap } from './ui';

export default function TabBar({ tabs, value, onChange }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const index = tabs.findIndex((t) => t.key === value);
  const seg = (width - 12) / tabs.length;
  const x = useSharedValue(0);

  useEffect(() => { x.value = withSpring(index * seg, { damping: 18, stiffness: 200 }); }, [index, seg, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={[st.wrap, { bottom: Math.max(insets.bottom, 10) + 6 }]} pointerEvents="box-none">
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[st.bar, { backgroundColor: c.card, borderColor: c.border }]}
      >
        {width > 0 && <Animated.View style={[st.pill, { width: seg, backgroundColor: c.primarySoft }, pill]} />}
        {tabs.map((t) => {
          const active = t.key === value;
          return (
            <Pressable key={t.key} style={st.item} onPress={() => { if (!active) { tap(); onChange(t.key); } }}>
              <Ionicons name={active ? t.icon : `${t.icon}-outline`} size={21} color={active ? c.primary : c.sub} />
              <Text style={{ color: active ? c.primary : c.sub, fontSize: 10.5, fontWeight: '700', marginTop: 2 }}>{t.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: 14, right: 14 },
  bar: {
    flexDirection: 'row', borderRadius: 24, padding: 6, borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12,
  },
  pill: { position: 'absolute', top: 6, bottom: 6, left: 6, borderRadius: 18 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
});

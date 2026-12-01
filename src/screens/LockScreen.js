import React, { useCallback, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../store';
import { PressableScale } from '../components/ui';

export default function LockScreen({ onUnlock }) {
  const c = useColors();

  const unlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Kharcha kholne ke liye unlock karo' });
    if (res.success) onUnlock();
  }, [onUnlock]);

  useEffect(() => { unlock(); }, [unlock]);

  return (
    <View style={[StyleSheet.absoluteFill, st.wrap, { backgroundColor: c.bg }]}>
      <Animated.View entering={ZoomIn.springify().damping(14)} style={[st.logo, { backgroundColor: c.primary }]}>
        <Text style={{ fontSize: 44 }}>💰</Text>
      </Animated.View>
      <Animated.Text entering={FadeIn.delay(150)} style={{ color: c.text, fontSize: 24, fontWeight: '900', marginTop: 20 }}>Kharcha</Animated.Text>
      <Text style={{ color: c.sub, marginTop: 6 }}>App locked hai</Text>
      <PressableScale onPress={unlock} style={[st.btn, { backgroundColor: c.primary }]}>
        <Ionicons name="finger-print" size={20} color={c.onPrimary} />
        <Text style={{ color: c.onPrimary, fontWeight: '800', fontSize: 16 }}>Unlock</Text>
      </PressableScale>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  logo: { width: 96, height: 96, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 36, paddingHorizontal: 28, height: 52, borderRadius: 18 },
});

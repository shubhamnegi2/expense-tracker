import React, { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from './src/store';
import { UiProvider } from './src/components/UiProvider';
import TabBar from './src/components/TabBar';
import HomeScreen from './src/screens/HomeScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import LoansScreen from './src/screens/LoansScreen';
import StatsScreen from './src/screens/StatsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import LockScreen from './src/screens/LockScreen';

const TABS = [
  { key: 'home', label: 'Home', icon: 'home', Screen: HomeScreen },
  { key: 'history', label: 'Hisaab', icon: 'list', Screen: HistoryScreen },
  { key: 'loans', label: 'Udhaar', icon: 'people', Screen: LoansScreen },
  { key: 'stats', label: 'Report', icon: 'pie-chart', Screen: StatsScreen },
  { key: 'settings', label: 'Settings', icon: 'settings', Screen: SettingsScreen },
];
const RELOCK_AFTER = 60 * 1000;

function Root() {
  const { colors: c, settings } = useStore();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState('home');
  const [locked, setLocked] = useState(settings.lock);
  const leftAt = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      if (state === 'active' && settings.lock && leftAt.current && Date.now() - leftAt.current > RELOCK_AFTER) setLocked(true);
    });
    return () => sub.remove();
  }, [settings.lock]);

  const { Screen } = TABS.find((t) => t.key === tab);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
      <StatusBar style={c.mode === 'dark' ? 'light' : 'dark'} />
      <UiProvider bottomOffset={Math.max(insets.bottom, 10) + 90}>
        <Animated.View key={tab} entering={FadeIn.duration(220)} style={{ flex: 1 }}>
          <Screen onNavigate={setTab} />
        </Animated.View>
        <TabBar tabs={TABS} value={tab} onChange={setTab} />
      </UiProvider>
      {locked && <LockScreen onUnlock={() => setLocked(false)} />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

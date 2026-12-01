import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '../store';
import { fmtDay } from '../utils/date';
import { PressableScale } from './ui';

export default function DateField({ label, value, onChange, minimumDate, maximumDate, clearable }) {
  const c = useColors();
  const [ios, setIos] = useState(false);

  const open = () => {
    if (Platform.OS !== 'android') { setIos((v) => !v); return; }
    DateTimePickerAndroid.open({
      value: new Date(value || Date.now()),
      mode: 'date',
      minimumDate,
      maximumDate,
      onValueChange: (_, d) => onChange(new Date(d).setHours(12, 0, 0, 0)),
    });
  };

  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.sub, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>{label}</Text>
      <PressableScale onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.input, borderRadius: 14, paddingHorizontal: 12, height: 46 }}>
        <Ionicons name="calendar-outline" size={16} color={c.primary} />
        <Text style={{ color: value ? c.text : c.faint, fontWeight: '700', flex: 1 }}>{value ? fmtDay(value) : 'Chuno'}</Text>
        {clearable && !!value && (
          <Pressable hitSlop={10} onPress={() => onChange(null)}>
            <Ionicons name="close-circle" size={17} color={c.sub} />
          </Pressable>
        )}
      </PressableScale>
      {ios && (
        <DateTimePicker
          value={new Date(value || Date.now())}
          mode="date"
          display="inline"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_, d) => { onChange(new Date(d).setHours(12, 0, 0, 0)); setIos(false); }}
          themeVariant={c.mode}
        />
      )}
    </View>
  );
}

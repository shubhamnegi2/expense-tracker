import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { canEdit, EDIT_WINDOW, HOUR } from '../utils/date';
import EntryForm from './EntryForm';
import { PressableScale } from './ui';

export default function EditSheet({ state, onClose, onSaved, onDeleted }) {
  const { colors: c, updateEntry, isFavorite, toggleFavorite } = useStore();
  const insets = useSafeAreaInsets();
  if (!state) return null;

  const { entry, kind } = state;
  const hoursLeft = Math.max(0, Math.ceil((EDIT_WINDOW - (Date.now() - entry.addedAt)) / HOUR));
  const fav = kind === 'expense' && isFavorite(entry);

  const save = (payload) => {
    if (!canEdit(entry)) { onClose(); return; }
    const next = { ...entry, ...payload };
    updateEntry(kind, next);
    onSaved(next, true, kind);
    onClose();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={onClose} />
        <Animated.View
          entering={SlideInDown.springify().damping(20).stiffness(160)}
          style={[st.sheet, { backgroundColor: c.bg, paddingBottom: insets.bottom + 12 }]}
        >
          <View style={[st.handle, { backgroundColor: c.border }]} />
          <View style={st.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{kind === 'income' ? 'Income edit' : 'Kharcha edit'}</Text>
              <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>🔓 {hoursLeft} ghante tak edit/delete ho sakta hai</Text>
            </View>
            {kind === 'expense' && (
              <PressableScale onPress={() => toggleFavorite(entry)} style={[st.iconBtn, { backgroundColor: c.input }]}>
                <Ionicons name={fav ? 'star' : 'star-outline'} size={19} color={fav ? '#F5B301' : c.sub} />
              </PressableScale>
            )}
            <PressableScale onPress={() => { onDeleted(entry, kind); onClose(); }} style={[st.iconBtn, { backgroundColor: c.dangerSoft }]}>
              <Ionicons name="trash-outline" size={19} color={c.danger} />
            </PressableScale>
            <PressableScale onPress={onClose} style={[st.iconBtn, { backgroundColor: c.input }]}>
              <Ionicons name="close" size={20} color={c.text} />
            </PressableScale>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <EntryForm kind={kind} initial={entry} onSubmit={save} submitLabel="Update karo" />
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const st = StyleSheet.create({
  sheet: { maxHeight: '92%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18 },
  handle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10, marginBottom: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});

import React, { useMemo, useState } from 'react';
import { FlatList, Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInRight } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { CAT_COLORS } from '../theme';
import { CatIcon, PressableScale, Segmented } from '../components/ui';
import { inr } from '../utils/money';

function Editor({ cat, count, onDone }) {
  const { colors: c, updateCategory } = useStore();
  const [name, setName] = useState(cat.name);
  const [emoji, setEmoji] = useState(cat.emoji);
  const [color, setColor] = useState(cat.color);
  const [budget, setBudget] = useState(cat.budget ? String(cat.budget) : '');

  const save = () => {
    if (!name.trim()) return;
    updateCategory({ ...cat, name: name.trim(), emoji: emoji.trim() || '🏷️', color, budget: Number(budget) || 0 });
    onDone();
  };

  const field = [st.field, { backgroundColor: c.card, borderColor: c.border, color: c.text }];

  return (
    <Animated.View entering={FadeInRight.duration(260)} style={{ flex: 1, padding: 20 }}>
      <View style={{ alignItems: 'center', marginBottom: 20 }}>
        <CatIcon category={{ emoji: emoji || '🏷️', color }} size={72} />
        <Text style={{ color: c.sub, fontSize: 12, marginTop: 8 }}>{count} entries</Text>
      </View>
      <Text style={[st.label, { color: c.sub }]}>Naam</Text>
      <TextInput value={name} onChangeText={setName} style={field} />
      <Text style={[st.label, { color: c.sub }]}>Emoji</Text>
      <TextInput value={emoji} onChangeText={(v) => setEmoji([...v].slice(-2).join(''))} style={field} />
      <Text style={[st.label, { color: c.sub }]}>Rang</Text>
      <View style={st.colors}>
        {CAT_COLORS.map((col) => (
          <PressableScale key={col} onPress={() => setColor(col)} style={[st.swatch, { backgroundColor: col, borderColor: color === col ? c.text : 'transparent' }]} />
        ))}
      </View>
      {cat.kind !== 'income' && (
        <>
          <Text style={[st.label, { color: c.sub }]}>Mahine ka budget (optional)</Text>
          <TextInput value={budget} onChangeText={(v) => setBudget(v.replace(/[^\d.]/g, ''))} keyboardType="numeric" placeholder="jaise 1000" placeholderTextColor={c.faint} style={field} />
        </>
      )}

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
        <PressableScale onPress={save} style={[st.btn, { flex: 1, backgroundColor: c.primary }]}>
          <Text style={{ color: c.onPrimary, fontWeight: '800' }}>Save</Text>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

export default function CategoriesModal({ visible, onClose }) {
  const { categories, incomeCategories, expenses, incomes, colors: c, addCategory } = useStore();
  const [editing, setEditing] = useState(null);
  const [newName, setNewName] = useState('');
  const [kind, setKind] = useState('expense');
  const list = kind === 'income' ? incomeCategories : categories;

  const counts = useMemo(() => {
    const m = {};
    [...expenses, ...incomes].forEach((e) => { m[e.categoryId] = (m[e.categoryId] || 0) + 1; });
    return m;
  }, [expenses, incomes]);

  const create = () => {
    if (!newName.trim()) return;
    const cat = addCategory(newName, kind);
    setNewName('');
    setEditing(cat);
  };

  const current = editing && [...categories, ...incomeCategories].find((x) => x.id === editing.id);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => (editing ? setEditing(null) : onClose())}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={st.top}>
          <PressableScale onPress={() => (editing ? setEditing(null) : onClose())} style={[st.back, { backgroundColor: c.input }]}>
            <Ionicons name={editing ? 'chevron-back' : 'close'} size={20} color={c.text} />
          </PressableScale>
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800' }}>{editing ? 'Category edit' : `Categories (${list.length})`}</Text>
        </View>
        {!current && (
          <View style={{ paddingHorizontal: 20 }}>
            <Segmented options={[{ key: 'expense', label: 'Kharcha' }, { key: 'income', label: 'Income sources' }]} value={kind} onChange={setKind} />
          </View>
        )}

        {current ? (
          <Editor key={current.id} cat={current} count={counts[current.id] || 0} onDone={() => setEditing(null)} />
        ) : (
          <Animated.View entering={FadeIn} style={{ flex: 1 }}>
            <View style={[st.addRow, { backgroundColor: c.card, borderColor: c.border }]}>
              <TextInput
                value={newName}
                onChangeText={setNewName}
                placeholder="Nayi category ka naam"
                placeholderTextColor={c.faint}
                onSubmitEditing={create}
                style={{ flex: 1, color: c.text, fontSize: 15, paddingVertical: 12 }}
              />
              <PressableScale onPress={create} style={[st.addBtn, { backgroundColor: c.primary }]}>
                <Ionicons name="add" size={22} color={c.onPrimary} />
              </PressableScale>
            </View>
            <FlatList
              data={list}
              keyExtractor={(x) => x.id}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <PressableScale onPress={() => setEditing(item)} style={st.row} haptic={false}>
                  <CatIcon category={item} size={40} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ color: c.text, fontWeight: '700', fontSize: 15 }}>{item.name}</Text>
                    <Text style={{ color: c.sub, fontSize: 12 }}>
                      {counts[item.id] || 0} entries{item.budget ? ` · budget ${inr(item.budget)}` : ''}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={c.faint} />
                </PressableScale>
              )}
            />
          </Animated.View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  back: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  addRow: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 10, borderRadius: 16, paddingLeft: 14, paddingRight: 6, borderWidth: StyleSheet.hairlineWidth },
  addBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  label: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 6 },
  field: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, borderWidth: StyleSheet.hairlineWidth },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  btn: { height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
});

import React, { useMemo, useState } from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import Animated, { FadeInDown, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useStore } from '../store';
import { useUi } from '../components/UiProvider';
import DateField from '../components/DateField';
import { Bar, Card, Empty, PressableScale, ScreenTitle, Segmented } from '../components/ui';
import { fmtDateTime, fmtDay } from '../utils/date';
import { inr } from '../utils/money';
import { loanInfo, loanTotals } from '../utils/stats';

const TYPE = {
  lent: { label: 'Diya', long: 'Maine diya', hint: 'wapas milenge', icon: 'arrow-up-circle' },
  borrowed: { label: 'Liya', long: 'Maine liya', hint: 'wapas dene hain', icon: 'arrow-down-circle' },
};

function Sheet({ onClose, children }) {
  const { colors: c } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.backdrop }]} onPress={onClose} />
        <Animated.View entering={SlideInDown.springify().damping(20).stiffness(160)} style={[st.sheet, { backgroundColor: c.bg, paddingBottom: insets.bottom + 14 }]}>
          <View style={[st.handle, { backgroundColor: c.border }]} />
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function LoanForm({ loan, defaultType, onClose }) {
  const { colors: c, loans, saveLoan } = useStore();
  const { showToast } = useUi();
  const [type, setType] = useState(loan?.type || defaultType);
  const [person, setPerson] = useState(loan?.person || '');
  const [amount, setAmount] = useState(loan ? String(loan.amount) : '');
  const [date, setDate] = useState(loan?.date || Date.now());
  const [dueDate, setDueDate] = useState(loan?.dueDate || null);
  const [note, setNote] = useState(loan?.note || '');
  const [error, setError] = useState(null);

  const people = useMemo(() => [...new Set(loans.map((l) => l.person))]
    .filter((p) => person.trim() && p.toLowerCase().startsWith(person.trim().toLowerCase()) && p.toLowerCase() !== person.trim().toLowerCase())
    .slice(0, 5), [loans, person]);

  const save = () => {
    const value = Number(amount);
    if (!person.trim()) { setError('Naam likho'); return; }
    if (!(value > 0)) { setError('Sahi amount likho'); return; }
    saveLoan({ ...loan, type, person: person.trim(), amount: value, date, dueDate, note: note.trim() });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast({ type: 'success', text: loan ? 'Udhaar update ho gaya' : `${person.trim()} ka ${inr(value)} save ho gaya` });
    onClose();
  };

  const input = [st.input, { backgroundColor: c.input, color: c.text }];

  return (
    <Sheet onClose={onClose}>
      <Text style={[st.sheetTitle, { color: c.text }]}>{loan ? 'Udhaar edit' : 'Naya udhaar'}</Text>
      <Segmented
        options={[{ key: 'lent', label: '↑ Maine diya' }, { key: 'borrowed', label: '↓ Maine liya' }]}
        value={type}
        onChange={setType}
      />
      <Text style={[st.label, { color: c.sub }]}>{type === 'lent' ? 'Kisko diya?' : 'Kisse liya?'}</Text>
      <TextInput value={person} onChangeText={(v) => { setPerson(v); setError(null); }} placeholder="Naam (jaise Rahul)" placeholderTextColor={c.faint} style={input} />
      {people.length > 0 && (
        <View style={st.chips}>
          {people.map((p) => (
            <PressableScale key={p} onPress={() => setPerson(p)} style={[st.chip, { backgroundColor: c.primarySoft }]}>
              <Text style={{ color: c.primary, fontWeight: '700' }}>{p}</Text>
            </PressableScale>
          ))}
        </View>
      )}
      <Text style={[st.label, { color: c.sub }]}>Amount</Text>
      <TextInput value={amount} onChangeText={(v) => { setAmount(v.replace(/[^\d.]/g, '')); setError(null); }} keyboardType="decimal-pad" placeholder="₹ 0" placeholderTextColor={c.faint} style={input} />
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
        <DateField label="Kab" value={date} onChange={(v) => v && setDate(v)} maximumDate={new Date()} />
        <DateField label="Wapas kab tak" value={dueDate} onChange={setDueDate} minimumDate={new Date(date)} clearable />
      </View>
      <Text style={[st.label, { color: c.sub }]}>Note</Text>
      <TextInput value={note} onChangeText={setNote} placeholder="Optional" placeholderTextColor={c.faint} style={input} />
      {!!error && <Text style={{ color: c.danger, fontWeight: '700', marginTop: 10 }}>{error}</Text>}
      <PressableScale onPress={save} style={[st.primaryBtn, { backgroundColor: c.primary }]}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Save karo</Text>
      </PressableScale>
    </Sheet>
  );
}

function LoanDetail({ loan, onClose, onEdit }) {
  const { colors: c, payments, addPayment, removePayment, removeLoan } = useStore();
  const { showToast } = useUi();
  const [pay, setPay] = useState('');
  const info = loanInfo(loan, payments);
  const history = payments.filter((p) => p.loanId === loan.id).sort((a, b) => b.date - a.date);

  const doPay = (value) => {
    const v = Math.min(Number(value), info.remaining);
    if (!(v > 0)) return;
    addPayment(loan.id, v);
    setPay('');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast({ type: 'success', text: v >= info.remaining ? `${loan.person} ka hisaab clear! 🎉` : `${inr(v)} payment save` });
  };

  const del = () => Alert.alert(`${loan.person} ka udhaar delete karein?`, 'Saari payments bhi delete hongi.', [
    { text: 'Nahi' },
    { text: 'Delete', style: 'destructive', onPress: () => { removeLoan(loan.id); onClose(); } },
  ]);

  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.sub, fontWeight: '700' }}>{TYPE[loan.type].long}</Text>
          <Text style={[st.sheetTitle, { color: c.text, marginBottom: 0 }]}>{loan.person}</Text>
        </View>
        <PressableScale onPress={onEdit} style={[st.iconBtn, { backgroundColor: c.input }]}>
          <Ionicons name="create-outline" size={19} color={c.text} />
        </PressableScale>
        <PressableScale onPress={del} style={[st.iconBtn, { backgroundColor: c.dangerSoft }]}>
          <Ionicons name="trash-outline" size={19} color={c.danger} />
        </PressableScale>
      </View>

      <View style={[st.detailCard, { backgroundColor: info.settled ? c.successSoft : c.card, borderColor: c.border }]}>
        <Text style={{ color: c.sub, fontWeight: '600' }}>{info.settled ? 'Hisaab clear ✅' : `Baaki (${TYPE[loan.type].hint})`}</Text>
        <Text style={{ color: info.settled ? c.success : c.text, fontSize: 32, fontWeight: '900' }}>{inr(info.remaining)}</Text>
        <Bar ratio={info.paid / loan.amount} color={c.success} />
        <Text style={{ color: c.sub, fontSize: 12, marginTop: 6 }}>{inr(info.paid)} wapas hua · total {inr(loan.amount)}</Text>
        <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>
          {fmtDay(loan.date)}{loan.dueDate ? ` · wapas: ${fmtDay(loan.dueDate)}` : ''}{loan.note ? ` · ${loan.note}` : ''}
        </Text>
        {info.overdue && <Text style={{ color: c.danger, fontWeight: '800', marginTop: 6 }}>⏰ {-info.dueIn} din late</Text>}
      </View>

      {!info.settled && (
        <>
          <Text style={[st.label, { color: c.sub }]}>{loan.type === 'lent' ? 'Kitne wapas mile?' : 'Kitne wapas diye?'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={pay}
              onChangeText={(v) => setPay(v.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="₹ amount"
              placeholderTextColor={c.faint}
              style={[st.input, { flex: 1, backgroundColor: c.input, color: c.text }]}
            />
            <PressableScale onPress={() => doPay(pay)} style={[st.payBtn, { backgroundColor: c.primary }]}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>Add</Text>
            </PressableScale>
          </View>
          <PressableScale onPress={() => doPay(info.remaining)} style={[st.primaryBtn, { backgroundColor: c.success }]}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>Poora {inr(info.remaining)} clear karo</Text>
          </PressableScale>
        </>
      )}

      {history.length > 0 && (
        <>
          <Text style={[st.label, { color: c.sub }]}>Payments (long-press = delete)</Text>
          {history.map((p) => (
            <PressableScale
              key={p.id}
              haptic={false}
              onLongPress={() => Alert.alert('Payment delete karein?', inr(p.amount), [
                { text: 'Nahi' }, { text: 'Delete', style: 'destructive', onPress: () => removePayment(p.id) },
              ])}
              style={[st.payRow, { borderColor: c.border }]}
            >
              <Ionicons name="checkmark-circle" size={18} color={c.success} />
              <Text style={{ color: c.text, flex: 1, marginLeft: 8 }}>{fmtDateTime(p.date)}</Text>
              <Text style={{ color: c.success, fontWeight: '800' }}>{inr(p.amount)}</Text>
            </PressableScale>
          ))}
        </>
      )}
    </Sheet>
  );
}

export default function LoansScreen() {
  const { colors: c, loans, payments } = useStore();
  const [tab, setTab] = useState('lent');
  const [form, setForm] = useState(null);
  const [detailId, setDetailId] = useState(null);

  const totals = useMemo(() => loanTotals(loans, payments), [loans, payments]);
  const list = useMemo(() => loans
    .map((l) => ({ l, info: loanInfo(l, payments) }))
    .filter(({ l, info }) => (tab === 'settled' ? info.settled : !info.settled && l.type === tab))
    .sort((a, b) => (a.info.dueIn ?? 9999) - (b.info.dueIn ?? 9999) || b.l.date - a.l.date), [loans, payments, tab]);

  const detail = detailId && loans.find((l) => l.id === detailId);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={st.wrap} showsVerticalScrollIndicator={false}>
        <ScreenTitle title="Udhaar" sub="Lena-dena ka hisaab" />

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
          {[
            { key: 'lent', title: 'Mujhe milne hain', value: totals.lent, n: totals.lentCount, color: c.success, soft: c.successSoft },
            { key: 'borrowed', title: 'Mujhe dene hain', value: totals.borrowed, n: totals.borrowedCount, color: c.danger, soft: c.dangerSoft },
          ].map((x, i) => (
            <Animated.View key={x.key} entering={FadeInDown.delay(i * 60)} style={[st.total, { backgroundColor: x.soft }]}>
              <Ionicons name={TYPE[x.key].icon} size={22} color={x.color} />
              <Text style={{ color: x.color, fontWeight: '700', fontSize: 12.5, marginTop: 6 }}>{x.title}</Text>
              <Text numberOfLines={1} style={{ color: x.color, fontWeight: '900', fontSize: 22 }}>{inr(x.value)}</Text>
              <Text style={{ color: x.color, fontSize: 11.5, opacity: 0.8 }}>{x.n} log</Text>
            </Animated.View>
          ))}
        </View>

        <PressableScale onPress={() => setForm({ type: tab === 'borrowed' ? 'borrowed' : 'lent' })} style={[st.primaryBtn, { backgroundColor: c.primary, marginTop: 0, marginBottom: 14 }]}>
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Naya udhaar likho</Text>
        </PressableScale>

        <Segmented
          options={[{ key: 'lent', label: 'Diya' }, { key: 'borrowed', label: 'Liya' }, { key: 'settled', label: 'Clear ho gaye' }]}
          value={tab}
          onChange={setTab}
        />

        <Card>
          {list.length === 0 && <Empty emoji="🤝" title={tab === 'settled' ? 'Abhi koi clear nahi hua' : 'Koi udhaar nahi'} sub={tab === 'settled' ? null : 'Upar button se naya likho'} />}
          {list.map(({ l, info }, i) => (
            <Animated.View key={l.id} entering={FadeInDown.delay(Math.min(i, 8) * 40)}>
              <PressableScale onPress={() => setDetailId(l.id)} style={st.loanRow} haptic={false}>
                <View style={[st.avatar, { backgroundColor: l.type === 'lent' ? c.successSoft : c.dangerSoft }]}>
                  <Text style={{ color: l.type === 'lent' ? c.success : c.danger, fontWeight: '900', fontSize: 17 }}>{l.person.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ color: c.text, fontWeight: '700', fontSize: 15.5 }}>{l.person}</Text>
                  <Text style={{ color: info.overdue ? c.danger : c.sub, fontSize: 12, marginTop: 2, fontWeight: info.overdue ? '700' : '400' }}>
                    {info.settled ? `Clear · ${inr(l.amount)}`
                      : info.overdue ? `⏰ ${-info.dueIn} din late`
                        : info.dueIn !== null ? (info.dueIn === 0 ? 'Aaj wapas' : `${info.dueIn} din mein wapas`)
                          : fmtDay(l.date)}
                  </Text>
                  {!info.settled && info.paid > 0 && <View style={{ marginTop: 6 }}><Bar ratio={info.paid / l.amount} color={c.success} height={5} /></View>}
                </View>
                <View style={{ alignItems: 'flex-end', marginLeft: 10 }}>
                  <Text style={{ color: c.text, fontWeight: '900', fontSize: 16 }}>{inr(info.settled ? l.amount : info.remaining)}</Text>
                  {!info.settled && info.paid > 0 && <Text style={{ color: c.sub, fontSize: 11 }}>of {inr(l.amount)}</Text>}
                </View>
              </PressableScale>
            </Animated.View>
          ))}
        </Card>
      </ScrollView>

      {form && <LoanForm loan={form.loan} defaultType={form.type} onClose={() => setForm(null)} />}
      {detail && !form && (
        <LoanDetail loan={detail} onClose={() => setDetailId(null)} onEdit={() => setForm({ loan: detail })} />
      )}
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18 },
  handle: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 10, marginBottom: 12 },
  sheetTitle: { fontSize: 22, fontWeight: '900', marginBottom: 12 },
  label: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 6 },
  input: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
  primaryBtn: { flexDirection: 'row', gap: 6, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  iconBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  detailCard: { borderRadius: 20, padding: 16, marginTop: 14, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  payBtn: { paddingHorizontal: 22, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  payRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  total: { flex: 1, borderRadius: 20, padding: 14 },
  loanRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});

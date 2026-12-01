import React, { useMemo } from 'react';
import { Alert, FlatList, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { Card, CatIcon, Empty, PressableScale } from '../components/ui';
import { canEdit, DAY, fmtDateTime } from '../utils/date';
import { inr } from '../utils/money';
import { itemKey } from '../utils/parse';

function Shell({ visible, title, onClose, children }) {
  const { colors: c } = useStore();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <View style={st.top}>
          <PressableScale onPress={onClose} style={[st.back, { backgroundColor: c.input }]}>
            <Ionicons name="close" size={20} color={c.text} />
          </PressableScale>
          <Text style={{ color: c.text, fontSize: 20, fontWeight: '800', flex: 1 }}>{title}</Text>
        </View>
        {children}
      </SafeAreaView>
    </Modal>
  );
}

export function TrashModal({ visible, onClose }) {
  const { colors: c, trash, categoryMap, restoreTrash, purgeTrash } = useStore();

  const emptyAll = () => Alert.alert('Trash khali karein?', `${trash.length} entries hamesha ke liye delete hongi.`, [
    { text: 'Nahi' },
    { text: 'Delete', style: 'destructive', onPress: () => purgeTrash(trash.map((t) => t.id)) },
  ]);

  return (
    <Shell visible={visible} title={`Trash (${trash.length})`} onClose={onClose}>
      <Text style={{ color: c.sub, paddingHorizontal: 20, marginBottom: 10 }}>Delete hui entries 7 din tak yahan rehti hain, phir apne aap hat jati hain.</Text>
      {trash.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 10 }}>
          <PressableScale onPress={() => restoreTrash(trash)} style={[st.btn, { backgroundColor: c.primarySoft, flex: 1 }]}>
            <Text style={{ color: c.primary, fontWeight: '800' }}>Sab wapas lao</Text>
          </PressableScale>
          <PressableScale onPress={emptyAll} style={[st.btn, { backgroundColor: c.dangerSoft, flex: 1 }]}>
            <Text style={{ color: c.danger, fontWeight: '800' }}>Trash khali karo</Text>
          </PressableScale>
        </View>
      )}
      <FlatList
        data={trash}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListEmptyComponent={<Empty emoji="🗑️" title="Trash khali hai" />}
        renderItem={({ item: t, index }) => {
          const left = Math.max(0, Math.ceil((t.deletedAt + 7 * DAY - Date.now()) / DAY));
          return (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 30)} style={[st.trashRow, { backgroundColor: c.card }]}>
              <CatIcon category={categoryMap[t.categoryId]} size={38} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>{t.item} <Text style={{ color: t.kind === 'income' ? c.success : c.text }}>{t.kind === 'income' ? '+' : ''}{inr(t.amount)}</Text></Text>
                <Text style={{ color: c.sub, fontSize: 12 }}>{fmtDateTime(t.date)} · {left} din baaki</Text>
              </View>
              <PressableScale onPress={() => restoreTrash([t])} style={[st.smallBtn, { backgroundColor: c.primarySoft }]}>
                <Ionicons name="arrow-undo" size={17} color={c.primary} />
              </PressableScale>
              <PressableScale onPress={() => purgeTrash([t.id])} style={[st.smallBtn, { backgroundColor: c.dangerSoft, marginLeft: 6 }]}>
                <Ionicons name="close" size={17} color={c.danger} />
              </PressableScale>
            </Animated.View>
          );
        }}
      />
    </Shell>
  );
}

export function healthReport({ expenses, incomes, categoryMap, settings }) {
  const out = { duplicates: [], missing: [], invalid: [], future: [] };
  const now = Date.now();
  [['expense', expenses], ['income', incomes]].forEach(([kind, list]) => {
    const groups = {};
    list.forEach((e) => {
      const k = `${itemKey(e.item)}|${e.amount}|${e.categoryId}`;
      if (!groups[k]) groups[k] = [];
      groups[k].push(e);
      if (!categoryMap[e.categoryId]) out.missing.push({ e, kind });
      if (!Number.isFinite(e.amount) || e.amount <= 0 || e.amount > 1e7) out.invalid.push({ e, kind });
      if (e.date > now + 5 * 60000) out.future.push({ e, kind });
    });
    Object.values(groups).forEach((g) => {
      g.sort((a, b) => a.date - b.date);
      for (let i = 1; i < g.length; i += 1) {
        if (g[i].date - g[i - 1].date < 2 * 60000) out.duplicates.push({ e: g[i], kind, twin: g[i - 1] });
      }
    });
  });
  const backupDays = settings.lastBackupAt ? Math.floor((now - settings.lastBackupAt) / DAY) : null;
  out.backupOk = backupDays !== null && backupDays <= 7;
  out.backupDays = backupDays;
  out.count = out.duplicates.length + out.missing.length + out.invalid.length + out.future.length + (out.backupOk ? 0 : 1);
  return out;
}

export function HealthModal({ visible, onClose, onBackup }) {
  const store = useStore();
  const { colors: c, categoryMap, trashEntries, moveToOther } = store;
  const report = useMemo(() => healthReport(store), [store]);

  // Health Check may bypass the 30h lock, but only after explicit confirmation and only into Trash (7-day undo).
  const trashGroup = (rows) => {
    const locked = rows.filter((r) => !canEdit(r.e)).length;
    const run = () => ['expense', 'income'].forEach((kind) => trashEntries(kind, rows.filter((r) => r.kind === kind).map((r) => r.e)));
    Alert.alert(
      `${rows.length} entries Trash mein daalein?`,
      `${locked ? `${locked} entries 30 ghante se purani hain (normally locked). ` : ''}7 din tak Trash se wapas la sakte ho.`,
      [{ text: 'Nahi' }, { text: 'Haan, Trash mein daalo', style: 'destructive', onPress: run }],
    );
  };

  const Section = ({ icon, title, sub, rows, action, actionLabel, delay }) => (
    <Card delay={delay}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ionicons name={rows.length ? icon : 'checkmark-circle'} size={22} color={rows.length ? c.warn : c.success} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>{title}</Text>
          <Text style={{ color: c.sub, fontSize: 12 }}>{rows.length ? sub : 'Sab theek hai'}</Text>
        </View>
        {rows.length > 0 && <Text style={{ color: c.warn, fontWeight: '900', fontSize: 18 }}>{rows.length}</Text>}
      </View>
      {rows.slice(0, 6).map(({ e, kind }) => (
        <View key={`${kind}${e.id}`} style={st.issueRow}>
          <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>{categoryMap[e.categoryId]?.emoji || '❓'} {e.item}</Text>
          <Text style={{ color: c.sub, fontSize: 12, marginRight: 8 }}>{fmtDateTime(e.date)}</Text>
          <Text style={{ color: c.text, fontWeight: '700' }}>{inr(e.amount)}</Text>
        </View>
      ))}
      {rows.length > 6 && <Text style={{ color: c.sub, fontSize: 12, marginTop: 4 }}>+{rows.length - 6} aur</Text>}
      {rows.length > 0 && action && (
        <PressableScale onPress={action} style={[st.btn, { backgroundColor: c.primarySoft, marginTop: 10 }]}>
          <Text style={{ color: c.primary, fontWeight: '800' }}>{actionLabel}</Text>
        </PressableScale>
      )}
    </Card>
  );

  return (
    <Shell visible={visible} title="Data Health Check" onClose={onClose}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, paddingBottom: 40 }}>
        <Animated.View entering={FadeInDown} style={[st.score, { backgroundColor: report.count ? c.dangerSoft : c.successSoft }]}>
          <Text style={{ fontSize: 40 }}>{report.count ? '🩺' : '💚'}</Text>
          <Text style={{ color: report.count ? c.danger : c.success, fontWeight: '900', fontSize: 18, marginTop: 4 }}>
            {report.count ? `${report.count} cheezein dekhni hain` : 'Data bilkul healthy hai!'}
          </Text>
        </Animated.View>

        <Card delay={40}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Ionicons name={report.backupOk ? 'checkmark-circle' : 'cloud-offline'} size={22} color={report.backupOk ? c.success : c.warn} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }}>Backup status</Text>
              <Text style={{ color: c.sub, fontSize: 12 }}>
                {report.backupDays === null ? 'Abhi tak kabhi backup nahi liya' : report.backupDays === 0 ? 'Aaj backup liya ✅' : `Aakhri backup ${report.backupDays} din pehle`}
              </Text>
            </View>
          </View>
          {!report.backupOk && (
            <PressableScale onPress={onBackup} style={[st.btn, { backgroundColor: c.primary, marginTop: 10 }]}>
              <Text style={{ color: '#fff', fontWeight: '800' }}>Abhi Excel backup lo</Text>
            </PressableScale>
          )}
        </Card>

        <Section delay={80} icon="copy" title="Duplicate entries" sub="Same cheez, same price, 2 minute ke andar dobara" rows={report.duplicates} action={() => trashGroup(report.duplicates)} actionLabel="Duplicates ko Trash mein daalo" />
        <Section delay={120} icon="help-circle" title="Missing category" sub="Inki category exist nahi karti" rows={report.missing} action={() => ['expense', 'income'].forEach((k) => moveToOther(k, report.missing.filter((r) => r.kind === k).map((r) => r.e.id)))} actionLabel='"Other" mein daalo' />
        <Section delay={160} icon="alert-circle" title="Galat amount" sub="0, minus ya 1 crore se zyada" rows={report.invalid} action={() => trashGroup(report.invalid)} actionLabel="Trash mein daalo" />
        <Section delay={200} icon="time" title="Future date" sub="Aane wali date ki entries" rows={report.future} action={() => trashGroup(report.future)} actionLabel="Trash mein daalo" />
      </ScrollView>
    </Shell>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 },
  back: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btn: { height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
  smallBtn: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  trashRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 10, marginBottom: 8 },
  score: { alignItems: 'center', borderRadius: 22, padding: 18, marginBottom: 14 },
  issueRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
});

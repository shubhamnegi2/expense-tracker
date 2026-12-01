import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { useUi } from '../components/UiProvider';
import { Card, PressableScale, ScreenTitle, SectionTitle, Segmented } from '../components/ui';
import CategoriesModal from './CategoriesModal';
import { HealthModal, healthReport, TrashModal } from './ToolsModals';
import { exportData, pickImportFile } from '../utils/backup';
import { sum } from '../utils/stats';
import { inr } from '../utils/money';

function Row({ icon, label, sub, right, onPress, danger, busy }) {
  const { colors: c } = useStore();
  const body = (
    <View style={st.row}>
      <View style={[st.rowIcon, { backgroundColor: danger ? c.dangerSoft : c.primarySoft }]}>
        <Ionicons name={icon} size={18} color={danger ? c.danger : c.primary} />
      </View>
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={{ color: danger ? c.danger : c.text, fontWeight: '700', fontSize: 15 }}>{label}</Text>
        {!!sub && <Text style={{ color: c.sub, fontSize: 12, marginTop: 2 }}>{sub}</Text>}
      </View>
      {busy ? <ActivityIndicator color={c.primary} /> : right ?? (onPress && <Ionicons name="chevron-forward" size={18} color={c.faint} />)}
    </View>
  );
  return onPress ? <PressableScale onPress={onPress} disabled={busy} haptic={false}>{body}</PressableScale> : body;
}

export default function SettingsScreen() {
  const store = useStore();
  const { settings, colors: c, expenses, incomes, loans, payments, trash, allCategories, categoryMap, updateSettings, importData, wipeEntries } = store;
  const { showToast } = useUi();
  const [showCats, setShowCats] = useState(false);
  const [showTrash, setShowTrash] = useState(false);
  const [showHealth, setShowHealth] = useState(false);
  const health = useMemo(() => healthReport(store), [store]);
  const backupText = !settings.lastBackupAt ? 'Kabhi backup nahi liya ⚠️'
    : health.backupDays === 0 ? 'Aakhri backup: aaj ✅' : `Aakhri backup: ${health.backupDays} din pehle${health.backupOk ? '' : ' ⚠️'}`;
  const [budget, setBudget] = useState(settings.monthlyBudget ? String(settings.monthlyBudget) : '');
  const [busy, setBusy] = useState(null);

  const toggleLock = async (on) => {
    if (on) {
      const enrolled = await LocalAuthentication.getEnrolledLevelAsync();
      if (enrolled === LocalAuthentication.SecurityLevel.NONE) {
        showToast({ type: 'error', text: 'Phone mein pehle screen lock (PIN/fingerprint) lagao' });
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'App lock on karne ke liye confirm karo' });
      if (!res.success) return;
    }
    updateSettings({ lock: on });
    showToast({ type: 'success', text: on ? 'App lock on 🔒' : 'App lock off' });
  };

  const doExport = async (kind) => {
    if (!expenses.length && !incomes.length && !loans.length) { showToast({ type: 'info', text: 'Export karne ke liye koi data nahi hai' }); return; }
    setBusy(kind);
    try {
      const n = await exportData({ expenses, incomes, loans, payments, categoryMap }, kind);
      if (kind === 'xlsx') updateSettings({ lastBackupAt: Date.now() });
      showToast({ type: 'success', text: `${n} entries export ho gayi` });
    } catch (err) {
      showToast({ type: 'error', text: err?.message || 'Export fail ho gaya' });
    } finally {
      setBusy(null);
    }
  };

  const doImport = async () => {
    setBusy('import');
    try {
      const res = await pickImportFile();
      if (!res) return;
      if (!res.expenses.length && !res.incomes.length && !res.loans.length) { showToast({ type: 'error', text: 'File mein koi sahi entry nahi mili' }); return; }
      const { added, skipped } = importData(res);
      Alert.alert(
        'Import ho gaya ✅',
        `${added} nayi entries add hui.\n${skipped} pehle se thi (skip).${res.invalid ? `\n${res.invalid} galat rows chhod di.` : ''}`,
      );
    } catch (err) {
      showToast({ type: 'error', text: err?.message || 'Import fail ho gaya' });
    } finally {
      setBusy(null);
    }
  };

  const wipe = () => {
    Alert.alert(
      'Saara kharcha + income delete karein?',
      '7 din tak Trash se wapas la sakte ho. Phir bhi pehle Excel export kar lo.',
      [
        { text: 'Cancel' },
        { text: 'Pehle export', onPress: () => doExport('xlsx') },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => Alert.alert('Pakka?', `${expenses.length + incomes.length} entries Trash mein jayengi.`, [
            { text: 'Nahi' },
            { text: 'Haan, delete', style: 'destructive', onPress: () => { const n = wipeEntries(); showToast({ type: 'info', text: `${n} entries Trash mein gayi` }); } },
          ]),
        },
      ],
    );
  };

  const saveBudget = () => {
    const value = Number(budget) || 0;
    if (value === settings.monthlyBudget) return;
    updateSettings({ monthlyBudget: value });
    showToast({ type: 'success', text: value ? `Budget ${inr(value)} set` : 'Budget hata diya' });
  };

  return (
    <ScrollView contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <ScreenTitle title="Settings" sub={`${expenses.length} kharche · ${incomes.length} income · ${inr(sum(expenses))} total`} />

      <Card>
        <SectionTitle>Theme</SectionTitle>
        <Segmented
          options={[{ key: 'system', label: 'Auto' }, { key: 'light', label: 'Light' }, { key: 'dark', label: 'Dark' }]}
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme })}
        />
        <Row
          icon="finger-print"
          label="App lock"
          sub="Fingerprint / phone PIN se khulega"
          right={<Switch value={settings.lock} onValueChange={toggleLock} trackColor={{ true: c.primary }} thumbColor="#fff" />}
        />
      </Card>

      <Card delay={60}>
        <SectionTitle>Budget</SectionTitle>
        <View style={[st.budget, { backgroundColor: c.input }]}>
          <Text style={{ color: c.sub, fontSize: 18, fontWeight: '800' }}>₹</Text>
          <TextInput
            value={budget}
            onChangeText={(v) => setBudget(v.replace(/[^\d.]/g, ''))}
            onEndEditing={saveBudget}
            onSubmitEditing={saveBudget}
            keyboardType="numeric"
            placeholder="Mahine ka budget (jaise 15000)"
            placeholderTextColor={c.faint}
            style={{ flex: 1, color: c.text, fontSize: 16, fontWeight: '700', paddingVertical: 12, marginLeft: 6 }}
          />
        </View>
        <Text style={{ color: c.sub, fontSize: 12, marginTop: 8 }}>80% hone par aur cross hone par warning milegi. Category ka alag budget Categories mein set karo.</Text>
      </Card>

      <Card delay={120}>
        <SectionTitle>Categories</SectionTitle>
        <Row icon="pricetags" label="Categories manage karo" sub={`${allCategories.length} categories + income sources · naam, emoji, rang, budget`} onPress={() => setShowCats(true)} />
      </Card>

      <Card delay={150}>
        <SectionTitle>Data</SectionTitle>
        <Row icon="pulse" label="Data Health Check" sub={health.count ? `${health.count} cheezein dekhni hain` : 'Sab theek hai ✅'} onPress={() => setShowHealth(true)} />
        <Row icon="trash-bin" label="Trash / Recently deleted" sub={`${trash.length} entries · 7 din tak recover`} onPress={() => setShowTrash(true)} />
      </Card>

      <Card delay={180}>
        <SectionTitle>Backup</SectionTitle>
        <Text style={{ color: health.backupOk ? c.success : c.warn, fontWeight: '700', fontSize: 12.5, marginBottom: 4 }}>{backupText}</Text>
        <Row icon="document-text" label="Excel export (.xlsx)" sub="Sab kuch: kharcha, income, udhaar" onPress={() => doExport('xlsx')} busy={busy === 'xlsx'} />
        <Row icon="code-download" label="CSV export (.csv)" sub="Sirf kharcha + income (udhaar nahi)" onPress={() => doExport('csv')} busy={busy === 'csv'} />
        <Row icon="cloud-upload" label="Import (Excel / CSV)" sub="Same entry dobara nahi judegi" onPress={doImport} busy={busy === 'import'} />
        <View style={[st.note, { backgroundColor: c.primarySoft }]}>
          <Ionicons name="logo-google" size={14} color={c.primary} />
          <Text style={{ color: c.primary, fontSize: 12, flex: 1, fontWeight: '600' }}>Google Drive sync baad mein aayega. Tab tak har hafte Excel export karke Drive mein rakh lo.</Text>
        </View>
      </Card>

      <Card delay={240}>
        <Row icon="trash" label="Saara kharcha delete karo" danger onPress={wipe} />
      </Card>

      <Text style={{ color: c.faint, textAlign: 'center', fontSize: 12, marginTop: 6 }}>Kharcha v1.0 · data sirf is phone mein hai</Text>

      <CategoriesModal visible={showCats} onClose={() => setShowCats(false)} />
      <TrashModal visible={showTrash} onClose={() => setShowTrash(false)} />
      <HealthModal visible={showHealth} onClose={() => setShowHealth(false)} onBackup={() => { setShowHealth(false); doExport('xlsx'); }} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 20, paddingBottom: 130 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rowIcon: { width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  budget: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 14 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 12, padding: 10, marginTop: 8 },
});

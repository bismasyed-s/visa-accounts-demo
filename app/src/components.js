import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { colors } from './theme';
import { addMonths, niceMonth, thisMonth } from './format';

// Loads data from the server and keeps loading / error state.
export function useLoad(loader, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const run = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError(null);
    try {
      const result = await loader();
      if (alive.current) setData(result);
    } catch (e) {
      if (alive.current) setError(e.message);
    } finally {
      if (alive.current) { setLoading(false); setRefreshing(false); }
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { run(); }, [run]);
  return { data, loading, refreshing, error, reload: () => run(false), refresh: () => run(true) };
}

export function Header({ title, subtitle, onBack, right }) {
  return (
    <View style={s.header}>
      <View style={s.headerRow}>
        {onBack ? (
          <Pressable onPress={onBack} hitSlop={12} style={s.back}>
            <Text style={s.backText}>‹</Text>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle} numberOfLines={1}>{title}</Text>
          {subtitle ? <Text style={s.headerSub} numberOfLines={1}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
    </View>
  );
}

export function Loading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  return (
    <View style={s.center}>
      <ActivityIndicator size="large" color={colors.navy} />
      <Text style={s.muted}>{slow ? 'Waking up the server...\nThis can take up to a minute the first time.' : 'Loading...'}</Text>
    </View>
  );
}

export function ErrorView({ message, onRetry }) {
  return (
    <View style={s.center}>
      <Text style={s.errorTitle}>Something went wrong</Text>
      <Text style={s.muted}>{message}</Text>
      <Button title="Try again" onPress={onRetry} style={{ marginTop: 16, alignSelf: 'center', paddingHorizontal: 32 }} />
    </View>
  );
}

export function Empty({ text }) {
  return <Text style={[s.muted, { padding: 24 }]}>{text}</Text>;
}

export function Card({ children, style, onPress, onLongPress }) {
  if (onPress || onLongPress) {
    return (
      <Pressable onPress={onPress} onLongPress={onLongPress}
        style={({ pressed }) => [s.card, style, pressed && { opacity: 0.75 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary', disabled, loading, style, small }) {
  const k = {
    primary: { bg: colors.navy, fg: '#fff' },
    gold: { bg: colors.gold, fg: colors.navyDark },
    outline: { bg: 'transparent', fg: colors.navy, border: colors.navy },
    danger: { bg: 'transparent', fg: colors.red, border: colors.red },
  }[kind];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall,
        { backgroundColor: k.bg, borderColor: k.border || k.bg },
        (disabled || loading) && { opacity: 0.5 }, pressed && { opacity: 0.8 }, style,
      ]}>
      {loading ? <ActivityIndicator color={k.fg} /> : <Text style={[s.btnText, small && { fontSize: 13 }, { color: k.fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, ...props }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor="#9AA3B5" style={s.input} {...props} />
    </View>
  );
}

// A row of buttons to choose one option.
export function Choice({ label, options, value, onChange }) {
  return (
    <View style={{ marginBottom: 12 }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <View style={s.chips}>
        {options.map((o) => {
          const opt = typeof o === 'object' ? o : { value: o, label: o };
          const on = opt.value === value;
          return (
            <Pressable key={String(opt.value)} onPress={() => onChange(opt.value)} style={[s.chip, on && s.chipOn]}>
              <Text style={[s.chipText, on && s.chipTextOn]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Badge({ text, tone = 'muted' }) {
  const t = {
    green: [colors.greenBg, colors.green], red: [colors.redBg, colors.red],
    orange: [colors.orangeBg, colors.orange], gold: [colors.goldLight, colors.navy], muted: ['#EDF0F5', colors.muted],
  }[tone];
  return <View style={[s.badge, { backgroundColor: t[0] }]}><Text style={[s.badgeText, { color: t[1] }]}>{text}</Text></View>;
}

export function MonthPicker({ value, onChange }) {
  const isCurrent = value >= thisMonth();
  return (
    <View style={s.month}>
      <Pressable hitSlop={10} onPress={() => onChange(addMonths(value, -1))} style={s.monthBtn}>
        <Text style={s.monthArrow}>‹</Text>
      </Pressable>
      <Text style={s.monthText}>{niceMonth(value)}</Text>
      <Pressable hitSlop={10} disabled={isCurrent} onPress={() => onChange(addMonths(value, 1))}
        style={[s.monthBtn, isCurrent && { opacity: 0.3 }]}>
        <Text style={s.monthArrow}>›</Text>
      </Pressable>
    </View>
  );
}

// A bottom sheet with a form.
export function FormModal({ visible, title, onClose, onSave, saving, error, children, saveLabel = 'Save' }) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.modalWrap}>
        <View style={s.sheet}>
          <Text style={s.sheetTitle}>{title}</Text>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 460 }}>
            {children}
            {error ? <Text style={s.formError}>{error}</Text> : null}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Button title="Cancel" kind="outline" onPress={onClose} style={{ flex: 1 }} />
            <Button title={saveLabel} kind="gold" onPress={onSave} loading={saving} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Row({ label, value, bold, color }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={[s.rowValue, bold && { fontWeight: '700' }, color && { color }]}>{value}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  header: { backgroundColor: colors.navy, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, borderBottomWidth: 3, borderBottomColor: colors.gold },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  headerSub: { color: colors.goldLight, fontSize: 13, marginTop: 2 },
  back: { paddingRight: 12 },
  backText: { color: colors.gold, fontSize: 34, lineHeight: 34, fontWeight: '300' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  muted: { color: colors.muted, textAlign: 'center', marginTop: 10, lineHeight: 20 },
  errorTitle: { fontSize: 17, fontWeight: '700', color: colors.red },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  btn: { borderRadius: 10, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnSmall: { paddingVertical: 7, paddingHorizontal: 12 },
  btnText: { fontWeight: '700', fontSize: 15 },
  label: { color: colors.muted, fontSize: 13, marginBottom: 5, fontWeight: '600' },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 18, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: '#fff' },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { color: colors.text, fontSize: 13 },
  chipTextOn: { color: '#fff', fontWeight: '700' },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  month: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  monthBtn: { paddingHorizontal: 18, paddingVertical: 8 },
  monthArrow: { fontSize: 28, color: colors.navy, lineHeight: 30 },
  monthText: { fontSize: 16, fontWeight: '700', color: colors.navy },
  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(6,18,46,0.5)' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 28 },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.navy, marginBottom: 14 },
  formError: { color: colors.red, marginTop: 4, marginBottom: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  rowLabel: { color: colors.muted, fontSize: 14 },
  rowValue: { color: colors.text, fontSize: 14 },
  title: { fontSize: 16, fontWeight: '700', color: colors.text },
  section: { fontSize: 15, fontWeight: '700', color: colors.navy, marginTop: 8, marginBottom: 8 },
  list: { padding: 14, paddingBottom: 90 },
  fab: { position: 'absolute', right: 16, bottom: 16, backgroundColor: colors.gold, borderRadius: 28, paddingHorizontal: 20, paddingVertical: 14, elevation: 4 },
  fabText: { color: colors.navyDark, fontWeight: '800', fontSize: 15 },
});

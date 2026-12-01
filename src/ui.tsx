import React from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { C } from './theme';

export const Card = ({ children, style }: { children: React.ReactNode; style?: object }) => (
  <View style={[s.card, style]}>{children}</View>
);
export const Label = ({ children }: { children: React.ReactNode }) => <Text style={s.label}>{children}</Text>;
export const H1 = ({ children }: { children: React.ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const H2 = ({ children }: { children: React.ReactNode }) => <Text style={s.h2}>{children}</Text>;

export function Screen({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** `saving` bars stay their own colour past 100%: beating a savings target is good, overspending is not. */
export function Bar({ value, max, color, saving }: { value: number; max: number; color: string; saving?: boolean }) {
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const over = !saving && max > 0 && value > max;
  return (
    <View style={s.barTrack}>
      <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: over ? C.danger : color }} />
    </View>
  );
}

export function Button({
  title, onPress, kind = 'primary',
}: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btn,
        kind === 'primary' && { backgroundColor: C.accent },
        kind === 'ghost' && { backgroundColor: C.cardHi },
        kind === 'danger' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.danger },
        pressed && { opacity: 0.7 },
      ]}>
      <Text style={[s.btnText, kind === 'primary' && { color: C.onAccent }, kind === 'danger' && { color: C.danger }]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function Chips<T extends string>({
  options, value, onChange,
}: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} style={[s.chip, on && s.chipOn]}>
            <Text style={[s.chipText, on && { color: C.onAccent, fontWeight: '600' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({
  label, value, onChangeText, numeric, placeholder, multiline,
}: {
  label: string; value: string; onChangeText: (t: string) => void;
  numeric?: boolean; placeholder?: string; multiline?: boolean;
}) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        placeholder={placeholder}
        placeholderTextColor={C.dim}
        multiline={multiline}
        accessibilityLabel={label}
        style={[s.input, multiline && { minHeight: 96, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export function Sheet({
  visible, title, onClose, children,
}: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
        <View style={s.sheet}>
          <View style={[s.row, { marginBottom: 16 }]}>
            <Text style={s.h2}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={12}><Text style={{ color: C.dim, fontSize: 16 }}>Close</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 32 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const num = (t: string) => {
  const n = parseFloat(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export const s = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 120, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 16, marginBottom: 12 },
  label: { color: C.dim, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 6 },
  h1: { color: C.text, fontSize: 28, fontWeight: '700', marginBottom: 16, marginTop: 4 },
  h2: { color: C.text, fontSize: 19, fontWeight: '700' },
  barTrack: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden', marginTop: 10 },
  btn: { borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, alignItems: 'center', marginTop: 8 },
  btnText: { color: C.text, fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: { paddingVertical: 8, paddingHorizontal: 13, borderRadius: 999, backgroundColor: C.cardHi },
  chipOn: { backgroundColor: C.accent },
  chipText: { color: C.text, fontSize: 14 },
  input: { backgroundColor: C.cardHi, borderRadius: 12, padding: 12, color: C.text, fontSize: 16 },
  sheetWrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: C.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20,
    maxHeight: '88%', width: '100%', maxWidth: 560, alignSelf: 'center',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  text: { color: C.text, fontSize: 16 },
  dim: { color: C.dim, fontSize: 13 },
  big: { color: C.text, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  numText: { color: C.text, fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
});

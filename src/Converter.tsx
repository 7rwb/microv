import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useStore } from './store';
import { C } from './theme';
import { Card, Label, num, s } from './ui';

const show = (n: number) => (n > 0 ? String(Math.round(n * 100) / 100) : '');

/** Quick dollar ↔ dirham converter. Type in either box; the other follows. Rate comes from Settings. */
export function Converter() {
  const { state } = useStore();
  const rate = state.fx.USD || 3.6725;
  const [usd, setUsd] = useState('');
  const [aed, setAed] = useState('');

  const box = (label: string, value: string, onChange: (t: string) => void) => (
    <View style={{ flex: 1 }}>
      <Label>{label}</Label>
      <TextInput
        value={value}
        onChangeText={onChange}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={C.dim}
        accessibilityLabel={label}
        style={[s.input, { fontSize: 22, fontWeight: '600', fontVariant: ['tabular-nums'] }]}
      />
    </View>
  );

  return (
    <Card>
      <View style={[s.row, { marginBottom: 12 }]}>
        <Text style={s.h2}>Convert</Text>
        <Text style={s.dim}>$1 = {rate} AED</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {box('Dollars', usd, (t) => { setUsd(t); setAed(show(num(t) * rate)); })}
        {box('Dirhams', aed, (t) => { setAed(t); setUsd(show(num(t) / rate)); })}
      </View>
    </Card>
  );
}

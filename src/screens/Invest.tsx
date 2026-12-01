import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Converter } from '../Converter';
import { fmt, investPlan } from '../logic';
import { useStore } from '../store';
import { BUCKET_COLOR, C } from '../theme';
import { AppState } from '../types';
import { Button, Card, Field, H1, Label, Screen, Sheet, num, s } from '../ui';

type PickKey = 'etfs' | 'longStocks' | 'shortStocks';
const MAX_PICKS = 10;

function Stepper({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  const btn = (sign: -1 | 1) => {
    const next = value + sign;
    const off = next < 1 || next > MAX_PICKS;
    return (
      <Pressable
        onPress={() => !off && onChange(next)}
        accessibilityRole="button"
        accessibilityLabel={`${sign < 0 ? 'Fewer' : 'More'} ${label}`}
        style={({ pressed }) => [
          { width: 44, height: 44, borderRadius: 22, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
          (off || pressed) && { opacity: 0.4 },
        ]}>
        <Text style={{ color: C.text, fontSize: 22, lineHeight: 24 }}>{sign < 0 ? '−' : '+'}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      {btn(-1)}
      <Text style={[s.numText, { fontSize: 20, minWidth: 22, textAlign: 'center' }]}>{value}</Text>
      {btn(1)}
    </View>
  );
}

export function Invest() {
  const { state, dispatch } = useStore();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const cfg = state.invest;
  const amount = cfg.amount ?? state.bucketLimits.investments;
  const plan = investPlan(amount, cfg);
  const usdRate = state.fx.USD || 1;
  const usd = (aed: number) => `$${fmt(aed / usdRate)}`;
  const setCfg = (patch: Partial<AppState['invest']>) => dispatch({ type: 'set', patch: { invest: { ...cfg, ...patch } } });

  /** One slice of the plan: its total, a stepper for how many picks share it, and the amount for each. */
  const slice = (title: string, total: number, key: PickKey, unit: string, each: number, color: string) => (
    <Card>
      <View style={s.row}>
        <Text style={[s.h2, { color }]}>{title}</Text>
        <Text style={s.numText}>{fmt(total)} <Text style={s.dim}>{usd(total)}</Text></Text>
      </View>
      <View style={[s.row, { marginTop: 16 }]}>
        <Stepper value={cfg[key]} onChange={(n) => setCfg({ [key]: n })} label={`${unit}s`} />
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[s.numText, { fontSize: 24 }]}>{fmt(each)}</Text>
          <Text style={s.dim}>{usd(each)} {cfg[key] > 1 ? `per ${unit}` : `in one ${unit}`}</Text>
        </View>
      </View>
    </Card>
  );

  return (
    <Screen>
      <H1>Invest</H1>

      <Card>
        <Pressable onPress={() => { setValue(String(amount)); setEditing(true); }}>
          <Label>This month · tap to change</Label>
          <Text style={s.big}>
            <Text style={{ color: C.dim, fontSize: 18, fontWeight: '500' }}>AED </Text>{fmt(amount)}
          </Text>
          <Text style={[s.dim, { marginTop: 4 }]}>{usd(amount)}{cfg.amount == null ? ' · from your budget' : ''}</Text>
        </Pressable>
      </Card>

      <Text style={[s.label, { marginTop: 10, marginLeft: 4 }]}>
        Long term · 70% · {fmt(plan.longTerm)} · {usd(plan.longTerm)}
      </Text>
      {slice('ETFs', plan.etf, 'etfs', 'ETF', plan.perEtf, BUCKET_COLOR.investments)}
      {slice('Stocks', plan.longStock, 'longStocks', 'stock', plan.perLongStock, BUCKET_COLOR.investments)}

      <Text style={[s.label, { marginTop: 10, marginLeft: 4 }]}>
        Short term · 30% · {fmt(plan.shortTerm)} · {usd(plan.shortTerm)}
      </Text>
      {slice('Stocks', plan.shortTerm, 'shortStocks', 'stock', plan.perShortStock, BUCKET_COLOR.emergency)}

      <View style={{ height: 10 }} />
      <Converter />

      <Sheet visible={editing} title="Amount to invest" onClose={() => setEditing(false)}>
        <Field label="Amount (AED)" value={value} onChangeText={setValue} numeric placeholder="0" />
        <Button title="Save" onPress={() => { setCfg({ amount: Math.max(0, num(value)) }); setEditing(false); }} />
        <Button
          title={`Use budget amount (${fmt(state.bucketLimits.investments)})`}
          kind="ghost"
          onPress={() => { setCfg({ amount: null }); setEditing(false); }}
        />
      </Sheet>
    </Screen>
  );
}

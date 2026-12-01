import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { fmt, holdingCost, holdingValue, netWorth, totalsByBucket } from '../logic';
import { useStore } from '../store';
import { C } from '../theme';
import { Account, Currency, Holding, Shariah } from '../types';
import { Button, Card, Chips, Field, H1, H2, Label, Screen, Sheet, num, s } from '../ui';

const SHARIAH_LABEL: Record<Shariah, string> = { yes: 'Shariah compliant', no: 'Not compliant', unknown: 'Not checked' };
const SHARIAH_COLOR: Record<Shariah, string> = { yes: C.accent, no: C.danger, unknown: C.dim };

function HoldingSheet({ visible, holding, onClose }: { visible: boolean; holding: Holding | null; onClose: () => void }) {
  const { dispatch, newId } = useStore();
  const [f, setF] = useState({ name: '', ticker: '', platform: 'XTB', quantity: '', avgCost: '', price: '' });
  const [currency, setCurrency] = useState<Currency>('AED');
  const [shariah, setShariah] = useState<Shariah>('unknown');

  useEffect(() => {
    if (!visible) return;
    setF({
      name: holding?.name ?? '', ticker: holding?.ticker ?? '', platform: holding?.platform ?? 'XTB',
      quantity: holding ? String(holding.quantity) : '', avgCost: holding ? String(holding.avgCost) : '',
      price: holding ? String(holding.price) : '',
    });
    setCurrency(holding?.currency ?? 'AED');
    setShariah(holding?.shariah ?? 'unknown');
  }, [visible, holding]);

  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const save = () => {
    if (!f.name.trim() || !(num(f.quantity) > 0)) return;
    dispatch({
      type: 'saveHolding',
      holding: {
        id: holding?.id ?? newId(), name: f.name.trim(), ticker: f.ticker.trim().toUpperCase(),
        platform: f.platform.trim(), quantity: num(f.quantity), avgCost: num(f.avgCost),
        price: num(f.price) || num(f.avgCost), currency, shariah, updatedAt: new Date().toISOString(),
      },
    });
    onClose();
  };

  return (
    <Sheet visible={visible} title={holding ? 'Edit holding' : 'Add holding'} onClose={onClose}>
      <Field label="Name" value={f.name} onChangeText={set('name')} placeholder="ALEC Holdings" />
      <Field label="Ticker" value={f.ticker} onChangeText={set('ticker')} placeholder="ALEC" />
      <Label>Platform</Label>
      <Chips
        options={['XTB', 'xCube', 'Other'].map((p) => ({ id: p, label: p }))}
        value={['XTB', 'xCube'].includes(f.platform) ? f.platform : 'Other'}
        onChange={set('platform')}
      />
      <Label>Currency</Label>
      <Chips options={(['AED', 'USD', 'EUR'] as Currency[]).map((c) => ({ id: c, label: c }))} value={currency} onChange={setCurrency} />
      <Field label="Quantity" value={f.quantity} onChangeText={set('quantity')} numeric placeholder="0" />
      <Field label={`Average cost per unit (${currency})`} value={f.avgCost} onChangeText={set('avgCost')} numeric placeholder="0.00" />
      <Field label={`Current price per unit (${currency})`} value={f.price} onChangeText={set('price')} numeric placeholder="0.00" />
      <Label>Shariah status</Label>
      <Chips
        options={(['yes', 'no', 'unknown'] as Shariah[]).map((x) => ({ id: x, label: SHARIAH_LABEL[x] }))}
        value={shariah}
        onChange={setShariah}
      />
      <Button title="Save" onPress={save} />
      {holding && (
        <Button title="Delete" kind="danger" onPress={() => { dispatch({ type: 'deleteHolding', id: holding.id }); onClose(); }} />
      )}
    </Sheet>
  );
}

function AccountSheet({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const { dispatch } = useStore();
  const [label, setLabel] = useState('');
  const [balance, setBalance] = useState('');
  const [role, setRole] = useState<Account['role']>('current');
  useEffect(() => {
    if (!account) return;
    setLabel(account.label);
    setBalance(String(account.balance));
    setRole(account.role);
  }, [account]);
  return (
    <Sheet visible={!!account} title="Bank account" onClose={onClose}>
      <Text style={[s.dim, { marginBottom: 14 }]}>{account?.id}</Text>
      <Field label="Name" value={label} onChangeText={setLabel} />
      <Field label="Balance (AED)" value={balance} onChangeText={setBalance} numeric />
      <Label>Used for</Label>
      <Chips
        options={[{ id: 'current', label: 'Spending' }, { id: 'savings', label: 'Savings' }]}
        value={role}
        onChange={setRole}
      />
      <Button
        title="Save"
        onPress={() => {
          if (account) dispatch({ type: 'saveAccount', account: { ...account, label: label.trim() || account.id, balance: num(balance), role } });
          onClose();
        }}
      />
    </Sheet>
  );
}

export function Assets() {
  const { state, dispatch } = useStore();
  const [fatherOpen, setFatherOpen] = useState(false);
  const [opening, setOpening] = useState('');
  const [sheet, setSheet] = useState<{ open: boolean; holding: Holding | null }>({ open: false, holding: null });
  const [account, setAccount] = useState<Account | null>(null);
  const nw = netWorth(state);
  const cost = state.holdings.reduce((sum, h) => sum + holdingCost(h, state.fx), 0);
  const pl = nw.invested - cost;
  const compliant = state.holdings.filter((h) => h.shariah === 'yes').reduce((sum, h) => sum + holdingValue(h, state.fx), 0);

  return (
    <Screen>
      <H1>Assets</H1>
      <Card>
        <H2>Bank</H2>
        {state.accounts.map((a) => (
          <Pressable key={a.id} onPress={() => setAccount(a)} style={[s.row, { paddingTop: 14 }]}>
            <View style={{ flex: 1 }}>
              <Text style={s.text}>{a.label}</Text>
              <Text style={s.dim}>{a.role === 'savings' ? 'Savings' : 'Spending'} · {a.id}</Text>
            </View>
            <Text style={s.numText}>{fmt(a.balance, 2)}</Text>
          </Pressable>
        ))}
      </Card>

      <Card>
        <Pressable onPress={() => { setOpening(String(state.fatherOpening)); setFatherOpen(true); }}>
          <View style={s.row}>
            <H2>Emergency fund</H2>
            <Text style={s.numText}>{fmt(nw.emergency)}</Text>
          </View>
          <Text style={[s.dim, { marginTop: 4 }]}>
            Held with father · started at {fmt(state.fatherOpening)}, {fmt(totalsByBucket(state.transactions).emergency)} added since · tap to edit
          </Text>
        </Pressable>
      </Card>

      <Card>
        <View style={s.row}>
          <H2>Investments</H2>
          <Text style={s.numText}>{fmt(nw.invested)}</Text>
        </View>
        {state.holdings.length > 0 && (
          <Text style={[s.dim, { marginTop: 4 }]}>
            <Text style={{ color: pl >= 0 ? C.accent : C.danger }}>{pl >= 0 ? '+' : '−'}{fmt(Math.abs(pl))} profit</Text>
            {nw.invested > 0 ? ` · ${Math.round((compliant / nw.invested) * 100)}% marked Shariah compliant` : ''}
          </Text>
        )}
        {state.holdings.length === 0 && (
          <Text style={[s.dim, { marginTop: 10 }]}>
            XTB and xCube have no personal API, so holdings are entered by hand. Add each position, then update prices when you check the apps.
          </Text>
        )}
        {state.holdings.map((h) => {
          const value = holdingValue(h, state.fx);
          const gain = value - holdingCost(h, state.fx);
          return (
            <Pressable key={h.id} onPress={() => setSheet({ open: true, holding: h })} style={[s.row, { paddingTop: 14 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.text} numberOfLines={1}>{h.name}</Text>
                <Text style={s.dim}>
                  {h.platform}{h.ticker ? ` · ${h.ticker}` : ''} · <Text style={{ color: SHARIAH_COLOR[h.shariah] }}>{SHARIAH_LABEL[h.shariah]}</Text>
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.numText}>{fmt(value)}</Text>
                <Text style={[s.dim, { color: gain >= 0 ? C.accent : C.danger }]}>{gain >= 0 ? '+' : '−'}{fmt(Math.abs(gain))}</Text>
              </View>
            </Pressable>
          );
        })}
        <View style={{ height: 8 }} />
        <Button title="Add holding" kind="ghost" onPress={() => setSheet({ open: true, holding: null })} />
      </Card>

      <HoldingSheet visible={sheet.open} holding={sheet.holding} onClose={() => setSheet({ open: false, holding: null })} />
      <Sheet visible={fatherOpen} title="Emergency fund with father" onClose={() => setFatherOpen(false)}>
        <Field label="Starting amount (AED)" value={opening} onChangeText={setOpening} numeric />
        <Text style={[s.dim, { marginBottom: 8 }]}>What father was already holding for you before monthly deposits were logged here.</Text>
        <Button title="Save" onPress={() => { dispatch({ type: 'set', patch: { fatherOpening: Math.max(0, num(opening)) } }); setFatherOpen(false); }} />
      </Sheet>
      <AccountSheet account={account} onClose={() => setAccount(null)} />
    </Screen>
  );
}

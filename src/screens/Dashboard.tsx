import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { BUCKETS } from '../categories';
import { cycleRange, fmt, netWorth, safeToSpend, totalsByBucket, txnsInCycle } from '../logic';
import { useStore } from '../store';
import { BUCKET_COLOR, C } from '../theme';
import { Txn } from '../types';
import { TxnRow } from '../TxnRow';
import { TxnSheet } from '../TxnSheet';
import { Bar, Button, Card, H2, Label, Screen, s } from '../ui';

export function Dashboard() {
  const { state, dispatch, newId } = useStore();
  const [editing, setEditing] = useState<Txn | null>(null);
  const now = new Date();
  const nw = netWorth(state);
  const safe = safeToSpend(state, now);
  const totals = totalsByBucket(txnsInCycle(state.transactions, now, state.cycleStartDay));
  const target = state.bucketLimits.emergency;
  const fatherDue = Math.max(0, target - totals.emergency);
  const { end } = cycleRange(now, state.cycleStartDay);
  const month = now.toLocaleDateString('en-GB', { month: 'long' });
  const recent = state.transactions.filter((t) => t.category !== 'ignore').slice(0, 5);

  return (
    <Screen>
      {state.salary === 0 && (
        <Card style={{ borderWidth: 1, borderColor: C.warn }}>
          <Text style={s.text}>No plan loaded yet</Text>
          <Text style={[s.dim, { marginTop: 4 }]}>Open your setup link, or paste your setup file under Settings → Import.</Text>
        </Card>
      )}
      <Card>
        <Label>Net worth</Label>
        <Text style={s.big}>
          <Text style={{ color: C.dim, fontSize: 18, fontWeight: '500' }}>AED </Text>
          {fmt(nw.total)}
        </Text>
        <View style={[s.row, { marginTop: 14 }]}>
          {([['Cash', nw.bank], ['Emergency', nw.emergency], ['Invested', nw.invested]] as const).map(([k, v]) => (
            <View key={k} style={{ flex: 1 }}>
              <Text style={s.dim}>{k}</Text>
              <Text style={s.numText}>{fmt(v)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Card>
        <Label>Luxury allowance today</Label>
        <Text style={[s.big, { color: safe.remaining < 0 ? C.danger : C.accent }]}>
          <Text style={{ color: C.dim, fontSize: 18, fontWeight: '500' }}>AED </Text>
          {fmt(safe.perDay)}
        </Text>
        <Text style={[s.dim, { marginTop: 6 }]}>
          {safe.remaining >= 0
            ? `${fmt(safe.remaining)} of ${fmt(state.bucketLimits.luxury)} luxury left, ${safe.daysLeft} day${safe.daysLeft === 1 ? '' : 's'} to go`
            : `Over this month's luxury budget by ${fmt(-safe.remaining)}`}
        </Text>
      </Card>

      {target > 0 && (
        <Card style={fatherDue > 0 ? { borderWidth: 1, borderColor: C.warn } : undefined}>
          <Label>Deposit to father · {month}</Label>
          {fatherDue > 0 ? (
            <>
              <Text style={s.text}>
                {fmt(fatherDue)} still to hand over before {end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </Text>
              <Button
                title={`Mark ${fmt(fatherDue)} as given`}
                onPress={() =>
                  dispatch({
                    type: 'addTxn',
                    keepBalance: true, // the bank SMS for the transfer or withdrawal sets the balance
                    txn: {
                      id: newId(), date: new Date().toISOString(), amount: fatherDue, direction: 'debit',
                      merchant: 'Father', category: 'emergency', source: 'manual',
                    },
                  })
                }
              />
            </>
          ) : (
            <Text style={[s.text, { color: C.accent }]}>Done · {fmt(totals.emergency)} given this month</Text>
          )}
        </Card>
      )}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 12 }}>
        {BUCKETS.map((b) => {
          const value = totals[b.id];
          const limit = state.bucketLimits[b.id];
          const pct = limit > 0 ? Math.round((value / limit) * 100) : 0;
          return (
            <View key={b.id} style={[s.card, { flexBasis: '47%', flexGrow: 1, marginBottom: 0 }]}>
              <View style={s.row}>
                <Text style={[s.dim, { color: BUCKET_COLOR[b.id], fontWeight: '600' }]}>{b.label}</Text>
                <Text style={s.dim}>{pct}%</Text>
              </View>
              <Text style={[s.numText, { fontSize: 22, marginTop: 6 }]}>{fmt(value)}</Text>
              <Text style={s.dim}>{b.kind === 'save' ? 'of' : 'spent of'} {fmt(limit)}</Text>
              <Bar value={value} max={limit} color={BUCKET_COLOR[b.id]} saving={b.kind === 'save'} />
            </View>
          );
        })}
      </View>

      <Card>
        <H2>Recent</H2>
        {recent.length === 0 ? (
          <Text style={[s.dim, { marginTop: 10 }]}>
            Nothing logged yet. Bank SMS will appear here once the Shortcut is set up (see Settings).
          </Text>
        ) : (
          <View style={{ marginTop: 6 }}>
            {recent.map((t) => <TxnRow key={t.id} txn={t} onPress={() => setEditing(t)} />)}
          </View>
        )}
      </Card>
      <TxnSheet visible={!!editing} txn={editing} onClose={() => setEditing(null)} />
    </Screen>
  );
}

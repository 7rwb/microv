import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { BUCKETS, bucketOf } from '../categories';
import { useStore } from '../store';
import { BucketId, Txn } from '../types';
import { TxnRow } from '../TxnRow';
import { TxnSheet } from '../TxnSheet';
import { Button, Card, Chips, H1, Screen, s } from '../ui';

type Filter = 'all' | BucketId | 'income' | 'ignore';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...BUCKETS.map((b) => ({ id: b.id as Filter, label: b.label })),
  { id: 'income', label: 'Income' },
  { id: 'ignore', label: 'Ignored' },
];

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function Logs() {
  const { state } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [sheet, setSheet] = useState<{ open: boolean; txn: Txn | null }>({ open: false, txn: null });

  const groups = useMemo(() => {
    const list = state.transactions.filter((t) =>
      filter === 'all' ? t.category !== 'ignore'
        : filter === 'income' || filter === 'ignore' ? t.category === filter
        : bucketOf(t.category) === filter,
    );
    const out: { day: string; items: Txn[] }[] = [];
    for (const t of list) {
      const day = dayLabel(t.date);
      if (out.length && out[out.length - 1].day === day) out[out.length - 1].items.push(t);
      else out.push({ day, items: [t] });
    }
    return out;
  }, [state.transactions, filter]);

  return (
    <Screen>
      <H1>Logs</H1>
      <Chips options={FILTERS} value={filter} onChange={setFilter} />
      <Button title="Add transaction" kind="ghost" onPress={() => setSheet({ open: true, txn: null })} />
      <View style={{ height: 12 }} />
      {groups.length === 0 && (
        <Text style={s.dim}>
          {filter === 'ignore'
            ? 'No ignored transfers. Bank transfers with no named destination land here until you categorise them.'
            : 'No transactions here yet.'}
        </Text>
      )}
      {groups.map((g) => (
        <Card key={g.day}>
          <Text style={s.dim}>{g.day}</Text>
          {g.items.map((t) => <TxnRow key={t.id} txn={t} onPress={() => setSheet({ open: true, txn: t })} />)}
        </Card>
      ))}
      <TxnSheet visible={sheet.open} txn={sheet.txn} onClose={() => setSheet({ open: false, txn: null })} />
    </Screen>
  );
}

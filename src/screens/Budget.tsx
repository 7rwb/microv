import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BUCKETS, CATEGORIES } from '../categories';
import { fmt, totalsByBucket, totalsByCategory, txnsInCycle, cycleRange } from '../logic';
import { useStore } from '../store';
import { BUCKET_COLOR, C } from '../theme';
import { BucketId, CategoryId } from '../types';
import { Bar, Button, Card, Field, H1, Label, Screen, Sheet, num, s } from '../ui';

type Target = { kind: 'bucket'; id: BucketId; label: string } | { kind: 'category'; id: CategoryId; label: string } | { kind: 'salary'; label: string };

export function Budget() {
  const { state, dispatch } = useStore();
  const [target, setTarget] = useState<Target | null>(null);
  const [value, setValue] = useState('');
  const now = new Date();
  const cycle = txnsInCycle(state.transactions, now, state.cycleStartDay);
  const byBucket = totalsByBucket(cycle);
  const byCat = totalsByCategory(cycle);
  const planned = BUCKETS.reduce((sum, b) => sum + state.bucketLimits[b.id], 0);
  const unassigned = state.salary - planned;
  const { start, end } = cycleRange(now, state.cycleStartDay);
  const d = (x: Date) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

  const open = (t: Target, current: number) => {
    setTarget(t);
    setValue(current ? String(current) : '');
  };
  const save = () => {
    if (!target) return;
    const v = Math.max(0, num(value));
    if (target.kind === 'bucket') dispatch({ type: 'setBucketLimit', bucket: target.id, value: v });
    else if (target.kind === 'category') dispatch({ type: 'setCategoryLimit', category: target.id, value: v });
    else dispatch({ type: 'set', patch: { salary: v } });
    setTarget(null);
  };

  return (
    <Screen>
      <H1>Budget</H1>
      <Card>
        <Pressable onPress={() => open({ kind: 'salary', label: 'Monthly salary' }, state.salary)}>
          <Label>Monthly salary · tap to edit</Label>
          <Text style={s.big}>
            <Text style={{ color: C.dim, fontSize: 18, fontWeight: '500' }}>AED </Text>{fmt(state.salary)}
          </Text>
        </Pressable>
        <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 14, gap: 2 }}>
          {BUCKETS.map((b) => (
            <View key={b.id} style={{ flex: Math.max(state.bucketLimits[b.id], 1), backgroundColor: BUCKET_COLOR[b.id] }} />
          ))}
        </View>
        <Text style={[s.dim, { marginTop: 10 }]}>
          {d(start)} to {d(new Date(end.getTime() - 86_400_000))} ·{' '}
          {Math.abs(unassigned) < 1 ? 'every dirham is assigned'
            : unassigned > 0 ? `${fmt(unassigned)} not assigned to a bucket`
            : `buckets exceed salary by ${fmt(-unassigned)}`}
        </Text>
      </Card>

      {BUCKETS.map((b) => {
        const limit = state.bucketLimits[b.id];
        const cats = CATEGORIES.filter((c) => c.bucket === b.id && b.kind === 'spend');
        return (
          <Card key={b.id}>
            <Pressable onPress={() => open({ kind: 'bucket', id: b.id, label: `${b.label} monthly target` }, limit)}>
              <View style={s.row}>
                <Text style={[s.h2, { color: BUCKET_COLOR[b.id] }]}>{b.label}</Text>
                <Text style={s.dim}>{state.salary > 0 ? Math.round((limit / state.salary) * 100) : 0}% of salary</Text>
              </View>
              <View style={[s.row, { marginTop: 8 }]}>
                <Text style={s.numText}>{fmt(byBucket[b.id])}</Text>
                <Text style={s.dim}>
                  {b.kind === 'save' ? 'target' : 'limit'} {fmt(limit)} ·{' '}
                  {limit - byBucket[b.id] >= 0 ? `${fmt(limit - byBucket[b.id])} to go` : `${fmt(byBucket[b.id] - limit)} ${b.kind === 'save' ? 'above target' : 'over'}`}
                </Text>
              </View>
              <Bar value={byBucket[b.id]} max={limit} color={BUCKET_COLOR[b.id]} saving={b.kind === 'save'} />
            </Pressable>
            {cats.map((c) => {
              const spent = byCat[c.id] ?? 0;
              const catLimit = state.categoryLimits[c.id] ?? 0;
              if (!spent && !catLimit) return null;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => open({ kind: 'category', id: c.id, label: `${c.label} monthly limit` }, catLimit)}
                  style={{ marginTop: 14 }}>
                  <View style={s.row}>
                    <Text style={s.text}>{c.label}</Text>
                    <Text style={s.dim}>
                      <Text style={s.numText}>{fmt(spent)}</Text>{catLimit ? ` / ${fmt(catLimit)}` : ''}
                    </Text>
                  </View>
                  {catLimit > 0 && <Bar value={spent} max={catLimit} color={BUCKET_COLOR[b.id]} />}
                </Pressable>
              );
            })}
          </Card>
        );
      })}

      <Sheet visible={!!target} title={target?.label ?? ''} onClose={() => setTarget(null)}>
        <Field label="Amount (AED)" value={value} onChangeText={setValue} numeric placeholder="0" />
        <Button title="Save" onPress={save} />
      </Sheet>
    </Screen>
  );
}

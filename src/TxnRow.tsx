import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { bucketOf, categoryLabel } from './categories';
import { fmt } from './logic';
import { BUCKET_COLOR, C } from './theme';
import { Txn } from './types';
import { s } from './ui';

export function TxnRow({ txn, onPress }: { txn: Txn; onPress?: () => void }) {
  const bucket = bucketOf(txn.category);
  const time = new Date(txn.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, { paddingVertical: 11 }, pressed && { opacity: 0.6 }]}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: bucket ? BUCKET_COLOR[bucket] : C.line }} />
      <View style={{ flex: 1 }}>
        <Text style={s.text} numberOfLines={1}>{txn.merchant}</Text>
        <Text style={s.dim}>
          {categoryLabel(txn.category)} · {time}{txn.source === 'manual' ? ' · manual' : ''}
        </Text>
      </View>
      <Text style={[s.numText, txn.direction === 'credit' && { color: C.accent }]}>
        {txn.direction === 'credit' ? '+' : '−'}{fmt(txn.amount, 2)}
      </Text>
    </Pressable>
  );
}

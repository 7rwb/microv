import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { CATEGORIES } from './categories';
import { useStore } from './store';
import { CategoryId, Txn } from './types';
import { Button, Chips, Field, Label, Sheet, num, s } from './ui';

/** Add a manual transaction (txn = null) or edit an existing one. */
export function TxnSheet({ visible, txn, onClose }: { visible: boolean; txn: Txn | null; onClose: () => void }) {
  const { dispatch, newId } = useStore();
  const [merchant, setMerchant] = useState('');
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<'debit' | 'credit'>('debit');
  const [category, setCategory] = useState<CategoryId>('other');

  useEffect(() => {
    if (!visible) return;
    setMerchant(txn?.merchant ?? '');
    setAmount(txn ? String(txn.amount) : '');
    setDirection(txn?.direction ?? 'debit');
    setCategory(txn?.category ?? 'other');
  }, [visible, txn]);

  const save = () => {
    const value = num(amount);
    if (!(value > 0)) return;
    const name = merchant.trim() || 'Manual entry';
    if (txn) {
      dispatch({ type: 'updateTxn', id: txn.id, patch: { merchant: name, amount: value, direction, category }, learn: true });
    } else {
      dispatch({
        type: 'addTxn',
        txn: { id: newId(), date: new Date().toISOString(), amount: value, direction, merchant: name, category, source: 'manual' },
      });
    }
    onClose();
  };

  return (
    <Sheet visible={visible} title={txn ? 'Edit transaction' : 'Add transaction'} onClose={onClose}>
      <Field label="Merchant" value={merchant} onChangeText={setMerchant} placeholder="Where" />
      <Field label="Amount (AED)" value={amount} onChangeText={setAmount} numeric placeholder="0.00" />
      <Label>Type</Label>
      <Chips
        options={[{ id: 'debit', label: 'Money out' }, { id: 'credit', label: 'Money in' }]}
        value={direction}
        onChange={setDirection}
      />
      <Label>Category</Label>
      <Chips options={CATEGORIES} value={category} onChange={setCategory} />
      {txn?.source === 'sms' && (
        <Text style={[s.dim, { marginBottom: 8 }]}>
          Changing the category teaches MicroV to file future {txn.merchant} payments the same way.
        </Text>
      )}
      {txn?.raw ? (
        <View style={{ marginBottom: 8 }}>
          <Label>Original SMS</Label>
          <Text style={s.dim}>{txn.raw}</Text>
        </View>
      ) : null}
      <Button title="Save" onPress={save} />
      {txn && (
        <Button
          title="Delete"
          kind="danger"
          onPress={() => {
            dispatch({ type: 'deleteTxn', id: txn.id });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

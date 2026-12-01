import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: {} }));

import { initialState } from './defaults';
import { netWorth, totalsByBucket } from './logic';
import { parseBackup, reducer, smsToAction, splitSmsBatch } from './store';
import { AppState } from './types';

const feed = (state: AppState, sms: string[], now = new Date(2026, 11, 2, 9, 0)) => {
  const results: string[] = [];
  for (const m of sms) {
    const a = smsToAction(state, m, now);
    if (typeof a === 'string') results.push(a);
    else {
      state = reducer(state, a);
      results.push(a.type === 'seen' ? 'duplicate' : 'logged');
    }
  }
  return { state, results };
};

const ei = (head: string, amount: string, acctLine: string, time: string, bal: string) =>
  `${head}\nالمبلغ: AED ${amount}\n${acctLine}\nالتاريخ: ${time} 01/12/2026\nالرصيد الحالي: AED ${bal}`;
const XFER = 'تحويل عبر الخدمة المصرفية الإلكترونية';
const CUR = '111XXX11XXX01';
const SAV = '222XXX22XXX02';
const base: AppState = {
  ...initialState,
  fatherOpening: 10000,
  accounts: [
    { id: CUR, label: 'Current account', role: 'current', balance: 0 },
    { id: SAV, label: 'Savings', role: 'savings', balance: 0 },
  ],
};

// The real sequence from 1 Dec 2026.
const DAY = [
  ei('تم إستلام حوالة', '8,385.32', `إلى حساب: ${CUR}`, '15:32', '8,433.15'),
  ei(XFER, '4,433.15', `من حساب: ${CUR}`, '15:35', '4,000.00'),
  ei(XFER, '4,433.15', `إلى حساب: ${SAV}`, '15:35', '4,480.51'),
  ei(XFER, '500.00', `إلى حساب: ${SAV}`, '15:35', '4,980.51'),
  ei(XFER, '500.00', `من حساب: ${CUR}`, '15:35', '3,500.00'),
];

describe('SMS ingestion', () => {
  it('tracks both accounts; moves between own accounts are not spending or income', () => {
    const { state, results } = feed(base, DAY);
    expect(results).toEqual(['logged', 'logged', 'logged', 'logged', 'logged']);
    const bal = Object.fromEntries(state.accounts.map((a) => [a.id, a.balance]));
    expect(bal).toEqual({ [CUR]: 3500, [SAV]: 4980.51 });
    expect(totalsByBucket(state.transactions)).toEqual({ emergency: 0, investments: 0, expenses: 0, luxury: 0 });
    expect(state.transactions.filter((t) => t.category === 'income').map((t) => t.amount)).toEqual([8385.32]);
    expect(state.transactions.filter((t) => t.category === 'ignore')).toHaveLength(4);
    // cash in both accounts + 10,000 held with father
    expect(netWorth(state)).toMatchObject({ bank: 8480.51, emergency: 10000 });
  });

  it('marking the father deposit grows the emergency fund without touching the bank balance', () => {
    let { state } = feed(base, [DAY[0]]);
    state = reducer(state, {
      type: 'addTxn', keepBalance: true,
      txn: { id: 'f1', date: '2026-12-02T10:00:00', amount: 3500, direction: 'debit', merchant: 'Father', category: 'emergency', source: 'manual' },
    });
    expect(totalsByBucket(state.transactions).emergency).toBe(3500);
    expect(netWorth(state).emergency).toBe(13500);
    expect(state.accounts[0].balance).toBe(8433.15);
  });

  it('re-sending the same message is a duplicate', () => {
    const { results, state } = feed(base, [DAY[0], DAY[0]]);
    expect(results).toEqual(['logged', 'duplicate']);
    expect(state.transactions).toHaveLength(1);
  });

  it('card purchase updates the current balance and is categorised', () => {
    const { state } = feed(base, [
      'عملية دفع ببطاقة الخصمالمنتهية بالرقم: 1234لدى: ENOC-SITE NO-1080, DUBAIالمبلغ: AED 42.00التاريخ: 02/12/2026, 01:12الرصيد المتوفر: AED 3,464.52',
    ]);
    expect(state.transactions[0]).toMatchObject({ merchant: 'ENOC-SITE NO-1080', category: 'transport', direction: 'debit' });
    expect(state.accounts[0].balance).toBe(3464.52);
    expect(state.accounts[1].balance).toBe(0);
  });

  it('xCube notice counts as investing, but not twice when the card SMS also arrives', () => {
    const notice = 'AED 4,958.35 was successfully deposited to your xCube account.';
    const card = 'عملية دفع ببطاقة الخصم\nالمنتهية بالرقم: 1234\nلدى: XCUBE, Dubai\nالمبلغ: AED 4,958.35\nالتاريخ: 02/12/2026, 08:59\nالرصيد المتوفر: AED 10.00';
    expect(totalsByBucket(feed(base, [notice]).state.transactions).investments).toBe(4958.35);
    for (const order of [[notice, card], [card, notice]]) {
      const { state } = feed(base, order);
      expect(state.transactions).toHaveLength(1);
      expect(totalsByBucket(state.transactions).investments).toBe(4958.35);
    }
  });

  it('an account seen for the first time is added automatically', () => {
    const { state } = feed(initialState, [DAY[0]]);
    expect(state.accounts).toEqual([{ id: CUR, label: CUR, role: 'current', balance: 8433.15 }]);
  });

  it('import merges a saved plan over the defaults and ignores junk', () => {
    const loaded = reducer(initialState, { type: 'load', state: { salary: 5000, fatherOpening: 100 } as AppState });
    expect(loaded).toMatchObject({ salary: 5000, fatherOpening: 100, transactions: [], fx: initialState.fx });
    expect(parseBackup('not json')).toBeNull();
    expect(parseBackup('[1,2]')).toBeNull();
    expect(parseBackup('{"salary":5000}')).toEqual({ salary: 5000 });
  });

  it('a saved batch of messages splits back into single messages', () => {
    const batch = `${DAY[0]}\n=====\n${DAY[1]}\n=====\nYour OTP is 123456\n=====\n${DAY[0]}\n=====\n`;
    const parts = splitSmsBatch(batch);
    expect(parts).toHaveLength(4);
    expect(feed(base, parts).results).toEqual(['logged', 'logged', 'not_a_transaction', 'duplicate']);
    expect(splitSmsBatch(DAY[0])).toEqual([DAY[0]]);
    expect(splitSmsBatch('')).toEqual([]);
  });

  it('re-reading the same week of messages on later days never double counts', () => {
    const notice = 'AED 4,958.35 was successfully deposited to your xCube account.';
    const card = 'عملية دفع ببطاقة الخصم\nالمنتهية بالرقم: 1234\nلدى: XCUBE, Dubai\nالمبلغ: AED 4,958.35\nالتاريخ: 02/12/2026, 08:59\nالرصيد المتوفر: AED 10.00';
    const inbox = [DAY[0], card, notice];
    let state = base;
    for (let day = 2; day <= 8; day++) state = feed(state, inbox, new Date(2026, 11, day, 9, 0)).state;
    expect(state.transactions).toHaveLength(2);
    expect(totalsByBucket(state.transactions).investments).toBe(4958.35);
    // the same fixed deposit next month is a new event
    const next = feed(state, [notice], new Date(2027, 0, 2, 9, 0));
    expect(next.results).toEqual(['logged']);
    expect(totalsByBucket(next.state.transactions).investments).toBe(9916.7);
  });

  it('learns a merchant category from a manual correction, but not from generic names', () => {
    let { state } = feed(base, [DAY[1]]);
    state = reducer(state, { type: 'updateTxn', id: state.transactions[0].id, patch: { category: 'gear' }, learn: true });
    expect(state.merchantRules).toEqual({});
    state = reducer(state, {
      type: 'addTxn',
      txn: { id: 'm1', date: '2026-12-02T10:00:00', amount: 800, direction: 'debit', merchant: 'Some Shop', category: 'other', source: 'manual' },
    });
    state = reducer(state, { type: 'updateTxn', id: 'm1', patch: { category: 'gear' }, learn: true });
    expect(state.merchantRules).toEqual({ 'some shop': 'gear' });
  });
});

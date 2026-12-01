import { describe, expect, it } from 'vitest';
import { categorize } from './categories';
import { cycleRange, investPlan, safeToSpend, totalsByBucket } from './logic';
import { initialState } from './defaults';
import { Txn } from './types';

const t = (p: Partial<Txn>): Txn => ({
  id: Math.random().toString(), date: '2026-12-05T10:00:00', amount: 100, direction: 'debit',
  merchant: 'X', category: 'other', source: 'manual', ...p,
});

describe('logic', () => {
  it('cycle range respects start day', () => {
    const r = cycleRange(new Date(2026, 11, 10), 25);
    expect(r.start).toEqual(new Date(2026, 10, 25));
    expect(r.end).toEqual(new Date(2026, 11, 25));
    const r2 = cycleRange(new Date(2026, 11, 26), 25);
    expect(r2.start).toEqual(new Date(2026, 11, 25));
    expect(r2.end).toEqual(new Date(2027, 0, 25));
  });

  it('bucket totals net refunds and skip income', () => {
    const totals = totalsByBucket([
      t({ category: 'gear', amount: 800 }),
      t({ category: 'shopping', amount: 300 }),
      t({ category: 'shopping', amount: 100, direction: 'credit' }),
      t({ category: 'income', amount: 20000, direction: 'credit' }),
      t({ category: 'emergency', amount: 3500 }),
    ]);
    expect(totals).toEqual({ emergency: 3500, investments: 0, expenses: 800, luxury: 200 });
  });

  it('luxury allowance spreads what is left of the luxury budget over the days left', () => {
    const plan = { ...initialState, bucketLimits: { ...initialState.bucketLimits, luxury: 3000 } };
    expect(safeToSpend(plan, new Date(2026, 10, 1)).perDay).toBe(100);
    const s = { ...plan, transactions: [t({ category: 'dining', amount: 350 }), t({ category: 'food', amount: 900 })] };
    expect(safeToSpend(s, new Date(2026, 11, 22))).toMatchObject({ remaining: 2650, daysLeft: 10, perDay: 265 });
  });

  it('invest calculator matches the notebook and re-splits when the number of stocks changes', () => {
    const usd = (n: number) => Math.round(n / 3.6725);
    const p = investPlan(9761, { etfs: 1, longStocks: 2, shortStocks: 2 });
    expect([Math.round(p.longTerm), Math.round(p.shortTerm)]).toEqual([6833, 2928]);
    expect([usd(p.longTerm), usd(p.shortTerm), usd(p.etf), usd(p.perLongStock)]).toEqual([1861, 797, 930, 465]);
    expect(usd(investPlan(9761, { etfs: 1, longStocks: 3, shortStocks: 3 }).perLongStock)).toBe(310);
    expect(investPlan(9000, { etfs: 1, longStocks: 2, shortStocks: 3 }).perShortStock).toBe(900);
    const q = investPlan(9761, { etfs: 2, longStocks: 2, shortStocks: 3 });
    expect(q.perEtf * 2 + q.perLongStock * 2 + q.perShortStock * 3).toBeCloseTo(9761);
  });

  it('categorizes merchants, learned rules win', () => {
    expect(categorize('CARREFOUR MOE')).toBe('food');
    expect(categorize('TALABAT')).toBe('dining');
    expect(categorize('ENOC 1023')).toBe('transport');
    expect(categorize('XTB LIMITED')).toBe('investing');
    expect(categorize('SOME SHOP')).toBe('other');
    expect(categorize('SOME SHOP', { 'some shop': 'gear' })).toBe('gear');
  });
});

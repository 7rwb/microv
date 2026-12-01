import { bucketOf } from './categories';
import { AppState, BucketId, CategoryId, Holding, Txn } from './types';

/** Start (inclusive) and end (exclusive) of the budget cycle containing `now`. */
export function cycleRange(now: Date, startDay: number): { start: Date; end: Date } {
  const day = Math.min(Math.max(1, Math.round(startDay) || 1), 28);
  const start = new Date(now.getFullYear(), now.getMonth(), day);
  if (now < start) start.setMonth(start.getMonth() - 1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, day);
  return { start, end };
}

export function txnsInCycle(txns: Txn[], now: Date, startDay: number): Txn[] {
  const { start, end } = cycleRange(now, startDay);
  return txns.filter((t) => {
    const d = new Date(t.date);
    return d >= start && d < end;
  });
}

/** Net outflow for a transaction: debits count positive, refunds reduce the total. */
const signed = (t: Txn) => (t.direction === 'debit' ? t.amount : -t.amount);

export function totalsByBucket(txns: Txn[]): Record<BucketId, number> {
  const out: Record<BucketId, number> = { emergency: 0, investments: 0, expenses: 0, luxury: 0 };
  for (const t of txns) {
    const b = bucketOf(t.category);
    if (b) out[b] += signed(t);
  }
  return out;
}

export function totalsByCategory(txns: Txn[]): Partial<Record<CategoryId, number>> {
  const out: Partial<Record<CategoryId, number>> = {};
  for (const t of txns) {
    if (!bucketOf(t.category)) continue;
    out[t.category] = (out[t.category] ?? 0) + signed(t);
  }
  return out;
}

/** Daily luxury allowance: what is left of the luxury budget spread over the days left (2,850 / 30 = 95). */
export function safeToSpend(state: AppState, now: Date) {
  const cycle = txnsInCycle(state.transactions, now, state.cycleStartDay);
  const remaining = state.bucketLimits.luxury - totalsByBucket(cycle).luxury;
  const { end } = cycleRange(now, state.cycleStartDay);
  const daysLeft = Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 86_400_000));
  return { remaining, daysLeft, perDay: Math.max(0, remaining) / daysLeft };
}

/**
 * Invest calculator. 70% long term, split half ETFs and half long-term stocks;
 * 30% short term. Each slice is shared equally between the number of picks.
 */
export function investPlan(amount: number, picks: { etfs: number; longStocks: number; shortStocks: number }) {
  const each = (total: number, n: number) => total / Math.max(1, Math.round(n) || 1);
  const longTerm = amount * 0.7;
  const shortTerm = amount - longTerm;
  const etf = longTerm / 2;
  const longStock = longTerm - etf;
  return {
    longTerm, shortTerm, etf, longStock,
    perEtf: each(etf, picks.etfs),
    perLongStock: each(longStock, picks.longStocks),
    perShortStock: each(shortTerm, picks.shortStocks),
  };
}

export const holdingValue = (h: Holding, fx: AppState['fx']) => h.quantity * h.price * (fx[h.currency] ?? 1);
export const holdingCost = (h: Holding, fx: AppState['fx']) => h.quantity * h.avgCost * (fx[h.currency] ?? 1);

/** Emergency fund held with father: opening amount plus every logged deposit (minus withdrawals). */
export const fatherTotal = (state: AppState) => state.fatherOpening + totalsByBucket(state.transactions).emergency;

export function netWorth(state: AppState) {
  const bank = state.accounts.reduce((s, a) => s + a.balance, 0);
  const emergency = fatherTotal(state);
  const invested = state.holdings.reduce((s, h) => s + holdingValue(h, state.fx), 0);
  return { bank, emergency, invested, total: bank + emergency + invested };
}

export const fmt = (n: number, digits = 0) =>
  n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

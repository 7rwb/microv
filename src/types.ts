export type BucketId = 'emergency' | 'investments' | 'expenses' | 'luxury';

export type CategoryId =
  | 'gear' | 'coaching' | 'food' | 'transport' | 'bills' | 'health' | 'charity' | 'other'
  | 'shopping' | 'dining' | 'entertainment' | 'travel'
  | 'emergency' | 'investing' | 'income' | 'ignore';

export interface Txn {
  id: string;
  date: string; // ISO
  amount: number; // always positive, in AED
  direction: 'debit' | 'credit';
  merchant: string;
  category: CategoryId;
  source: 'sms' | 'manual';
  raw?: string;
  seenAt?: string; // when the SMS was handed to the app (date is the time printed in the SMS)
  account?: string; // masked account number from the SMS
  note?: string;
}

export type Currency = 'AED' | 'USD' | 'EUR';
export type Shariah = 'yes' | 'no' | 'unknown';

export interface Holding {
  id: string;
  name: string;
  ticker: string;
  platform: string; // XTB, xCube, ...
  quantity: number;
  avgCost: number; // per unit, in `currency`
  price: number; // per unit, in `currency`
  currency: Currency;
  shariah: Shariah;
  updatedAt: string;
}

export interface Account {
  id: string; // masked number as it appears in SMS, e.g. 111XXX11XXX01
  label: string;
  /** 'current' receives card spending; 'savings' is a side pot. Moves between own accounts are not spending. */
  role: 'current' | 'savings';
  balance: number;
}

export interface AppState {
  salary: number;
  cycleStartDay: number; // day of month the budget cycle starts (salary day)
  bucketLimits: Record<BucketId, number>;
  categoryLimits: Partial<Record<CategoryId, number>>;
  transactions: Txn[];
  holdings: Holding[];
  merchantRules: Record<string, CategoryId>; // learned: merchant key -> category
  accounts: Account[];
  /** Emergency fund held with father before the app started counting monthly deposits. */
  fatherOpening: number;
  fx: Record<Currency, number>; // to AED
  /** Messages already handled (text -> when first seen), so re-reading the inbox never double counts. */
  seenSms: Record<string, string>;
  /** Invest calculator: monthly amount (null = follow the Investments budget) and how many picks share each slice. */
  invest: { amount: number | null; etfs: number; longStocks: number; shortStocks: number };
}

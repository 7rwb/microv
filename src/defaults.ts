import { AppState } from './types';

// Neutral starting point. The personal plan (salary, limits, accounts) is loaded once on the
// phone through Settings -> Import, so no personal figures live in this public repository.
export const initialState: AppState = {
  salary: 0,
  cycleStartDay: 1,
  bucketLimits: { emergency: 0, investments: 0, expenses: 0, luxury: 0 },
  categoryLimits: {},
  transactions: [],
  holdings: [],
  merchantRules: {},
  accounts: [],
  fatherOpening: 0,
  invest: { amount: null, etfs: 1, longStocks: 2, shortStocks: 2 },
  seenSms: {},
  fx: { AED: 1, USD: 3.6725, EUR: 4.0 },
};

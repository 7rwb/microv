import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react';
import { categorize, merchantKey } from './categories';
import { initialState } from './defaults';
import { normalize, parseBankSms } from './sms/parser';
import { Account, AppState, BucketId, CategoryId, Holding, Txn } from './types';

const KEY = 'microv.state.v1';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Merchant names the parser makes up; never learn a category rule from these. */
const GENERIC = new Set(['transfer out', 'transfer in', 'incoming transfer', 'deposit', 'payment', 'atm withdrawal']);
const NOTICE = 'Deposit notice';

export type Action =
  | { type: 'load'; state: Partial<AppState> }
  | { type: 'seen'; text: string; at: string }
  | { type: 'addTxn'; txn: Txn; keepBalance?: boolean; setBalance?: { account: string; balance: number }; newAccount?: Account; replaceId?: string }
  | { type: 'updateTxn'; id: string; patch: Partial<Txn>; learn?: boolean }
  | { type: 'deleteTxn'; id: string }
  | { type: 'saveHolding'; holding: Holding }
  | { type: 'deleteHolding'; id: string }
  | { type: 'saveAccount'; account: Account }
  | { type: 'setBucketLimit'; bucket: BucketId; value: number }
  | { type: 'setCategoryLimit'; category: CategoryId; value: number }
  | { type: 'set'; patch: Partial<AppState> }
  | { type: 'reset' };

const DAY_MS = 86_400_000;
/** The Shortcut re-reads the last 7 days of messages each time, so remember what was handled for 30 days. */
function remember(seen: Record<string, string>, text: string, at: string): Record<string, string> {
  const cutoff = new Date(at).getTime() - 30 * DAY_MS;
  const kept = Object.fromEntries(Object.entries(seen).filter(([, when]) => new Date(when).getTime() >= cutoff));
  return { ...kept, [text]: kept[text] ?? at };
}

export function reducer(state: AppState, a: Action): AppState {
  switch (a.type) {
    case 'load':
      return { ...initialState, ...a.state };
    case 'seen':
      return { ...state, seenSms: remember(state.seenSms, a.text, a.at) };
    case 'addTxn': {
      let accounts = a.newAccount ? [...state.accounts, a.newAccount] : state.accounts;
      if (a.setBalance) {
        const sb = a.setBalance;
        accounts = accounts.map((x) => (x.id === sb.account ? { ...x, balance: sb.balance } : x));
      } else if (a.txn.source === 'manual' && !a.keepBalance) {
        // Manual entries move the first current account, since no SMS will.
        const cur = accounts.find((x) => x.role === 'current');
        const delta = a.txn.direction === 'credit' ? a.txn.amount : -a.txn.amount;
        if (cur) accounts = accounts.map((x) => (x === cur ? { ...x, balance: round2(x.balance + delta) } : x));
      }
      const transactions = [a.txn, ...state.transactions.filter((t) => t.id !== a.replaceId)].sort(
        (x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0),
      );
      const seenSms = a.txn.raw ? remember(state.seenSms, a.txn.raw, a.txn.seenAt ?? a.txn.date) : state.seenSms;
      return { ...state, accounts, transactions, seenSms };
    }
    case 'updateTxn': {
      const old = state.transactions.find((t) => t.id === a.id);
      if (!old) return state;
      const next = { ...old, ...a.patch };
      const key = merchantKey(next.merchant);
      const learn = a.learn && a.patch.category && a.patch.category !== old.category && !GENERIC.has(key);
      return {
        ...state,
        merchantRules: learn ? { ...state.merchantRules, [key]: a.patch.category! } : state.merchantRules,
        transactions: state.transactions.map((t) => (t.id === a.id ? next : t)),
      };
    }
    case 'deleteTxn':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== a.id) };
    case 'saveHolding': {
      const exists = state.holdings.some((h) => h.id === a.holding.id);
      return {
        ...state,
        holdings: exists
          ? state.holdings.map((h) => (h.id === a.holding.id ? a.holding : h))
          : [...state.holdings, a.holding],
      };
    }
    case 'deleteHolding':
      return { ...state, holdings: state.holdings.filter((h) => h.id !== a.id) };
    case 'saveAccount':
      return { ...state, accounts: state.accounts.map((x) => (x.id === a.account.id ? a.account : x)) };
    case 'setBucketLimit':
      return { ...state, bucketLimits: { ...state.bucketLimits, [a.bucket]: a.value } };
    case 'setCategoryLimit':
      return { ...state, categoryLimits: { ...state.categoryLimits, [a.category]: a.value } };
    case 'set':
      return { ...state, ...a.patch };
    case 'reset':
      return initialState;
  }
}

/** Parse a backup / setup file. Returns null unless it is a JSON object. */
export function parseBackup(text: string): Partial<AppState> | null {
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * The Shortcut saves every bank SMS to one file, each followed by a line of =====,
 * and hands the whole file over when MicroV is opened. Split it back into messages.
 */
export function splitSmsBatch(text: string): string[] {
  return text.split(/\s*={5,}\s*/).map((m) => m.trim()).filter(Boolean);
}

export type IngestResult = 'logged' | 'duplicate' | 'not_a_transaction';

/**
 * Turn a raw SMS into a transaction action.
 *
 * Logged transactions are from the point of view of spendable money:
 * a debit is money leaving it (spent, saved or invested), a credit is money coming back.
 */
export function smsToAction(state: AppState, raw: string, now = new Date()): Action | IngestResult {
  const p = parseBankSms(raw);
  if (!p) return 'not_a_transaction';
  const text = normalize(raw);
  const date = p.date ?? now.toISOString();
  const ageOk = (t: Txn, ms: number) => Math.abs(new Date(date).getTime() - new Date(t.date).getTime()) < ms;

  // The Shortcut hands over the last 7 days of messages every time the app opens, so most are repeats.
  // Bank messages carry their own timestamp + balance: identical text is always the same event.
  // Messages without a timestamp (xCube notice) count as a repeat for 8 days, then as a new event.
  const seenAt = state.seenSms[text];
  if (seenAt && (p.date || now.getTime() - new Date(seenAt).getTime() < 8 * DAY_MS)) return 'duplicate';
  const stamp = now.toISOString();

  const rate = state.fx[p.currency as keyof AppState['fx']];
  const amount = round2(p.amount * (rate ?? 1));
  const base = { id: uid(), date, amount, source: 'sms' as const, raw: text, seenAt: stamp };
  const fxNote = p.currency !== 'AED' ? `${p.currency} ${p.amount}${rate ? '' : ' (no FX rate, stored 1:1)'}` : undefined;

  // Broker's own "deposited" notice (xCube).
  if (p.kind === 'broker_deposit') {
    const key = merchantKey(p.merchant);
    const viaCard = state.transactions.some(
      (t) => t.category === 'investing' && t.note !== NOTICE && merchantKey(t.merchant).includes(key) && ageOk(t, 86_400_000),
    );
    if (viaCard) return { type: 'seen', text, at: stamp }; // the bank's card SMS already logged this top-up
    return { type: 'addTxn', txn: { ...base, direction: 'debit', merchant: p.merchant, category: 'investing', note: NOTICE } };
  }

  let account = p.account ? state.accounts.find((x) => x.id === p.account) : undefined;
  let newAccount: Account | undefined;
  if (p.account && !account) {
    account = newAccount = { id: p.account, label: p.account, role: 'current', balance: 0 };
  }
  // Card alerts don't name the account; the card draws on the current account.
  const balanceAccount = account ?? (p.kind === 'card' ? state.accounts.find((x) => x.role === 'current') : undefined);
  const setBalance =
    p.balance != null && !p.balanceIsCreditLimit && balanceAccount
      ? { account: balanceAccount.id, balance: p.balance }
      : undefined;

  let txn: Txn;
  {
    let category: CategoryId;
    if (p.isSalary || p.kind === 'incoming') category = 'income';
    // Online-banking transfers don't name the other side (own savings, father, a friend): not spending until told otherwise.
    else if (p.kind === 'transfer') category = 'ignore';
    else {
      category = categorize(p.merchant, state.merchantRules);
      if (p.direction === 'credit' && category === 'other') category = 'income';
    }
    txn = { ...base, account: account?.id, direction: p.direction, merchant: p.merchant, category, note: fxNote };
  }

  // If the broker's notice arrived first, the bank's card SMS supersedes it.
  const notice =
    txn.category === 'investing'
      ? state.transactions.find(
          (t) => t.note === NOTICE && merchantKey(txn.merchant).includes(merchantKey(t.merchant)) && ageOk(t, 86_400_000),
        )
      : undefined;

  return { type: 'addTxn', txn, setBalance, newAccount, replaceId: notice?.id };
}

interface Ctx {
  state: AppState;
  dispatch: React.Dispatch<Action>;
  ready: boolean;
  ingestSms: (raw: string) => IngestResult;
  /** Log every message in a batch; returns how many were new transactions. */
  ingestBatch: (text: string) => { logged: number; duplicates: number; unread: number; total: number; sample: string };
  newId: () => string;
}
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [ready, setReady] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((s) => {
        if (s) {
          const loaded = JSON.parse(s);
          stateRef.current = { ...initialState, ...loaded };
          dispatch({ type: 'load', state: loaded });
        }
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const ingestSms = (raw: string): IngestResult => {
    const action = smsToAction(stateRef.current, raw);
    if (typeof action === 'string') return action;
    dispatch(action);
    if (action.type === 'seen') {
      stateRef.current = reducer(stateRef.current, action);
      return 'duplicate';
    }
    stateRef.current = reducer(stateRef.current, action); // so a burst of SMS de-duplicates correctly
    return 'logged';
  };

  const ingestBatch = (text: string) => {
    const messages = splitSmsBatch(text);
    const results = messages.map((m) => ingestSms(m));
    const count = (r: IngestResult) => results.filter((x) => x === r).length;
    return {
      logged: count('logged'), duplicates: count('duplicate'), unread: count('not_a_transaction'),
      total: messages.length, sample: messages[results.indexOf('not_a_transaction')] ?? '',
    };
  };

  return (
    <StoreContext.Provider value={{ state, dispatch, ready, ingestSms, ingestBatch, newId: uid }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}

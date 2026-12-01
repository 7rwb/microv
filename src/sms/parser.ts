/**
 * Bank SMS parser.
 *
 * Primary format: Emirates Islamic ("EI SMS") Arabic alerts, which are
 * label/value messages, e.g.
 *
 *   عملية دفع ببطاقة الخصم
 *   المنتهية بالرقم: 1234
 *   لدى: ENOC-SITE NO-1080, DUBAI
 *   المبلغ: AED 42.00
 *   التاريخ: 02/12/2026, 01:12
 *   الرصيد المتوفر: AED 3,506.52
 *
 * Parsing is label-based, not line-based, so it still works when the
 * line breaks are lost (as happens when text is copied or passed in a URL).
 * Also handles the xCube deposit notice and a generic English fallback.
 */
export type SmsKind = 'card' | 'incoming' | 'transfer' | 'broker_deposit' | 'other';

export interface ParsedSms {
  kind: SmsKind;
  amount: number;
  currency: string;
  /** From the point of view of the account named in the SMS. */
  direction: 'debit' | 'credit';
  merchant: string;
  /** Balance of `account` after the transaction, if stated. */
  balance: number | null;
  balanceIsCreditLimit: boolean;
  /** Masked account number, e.g. 111XXX11XXX01 (transfers only). */
  account: string | null;
  cardLast4: string | null;
  /** Transaction time from the SMS, ISO string, if stated. */
  date: string | null;
  isSalary: boolean;
}

const NUM = '(\\d[\\d,]*(?:\\.\\d{1,2})?)';
const toNum = (s: string) => parseFloat(s.replace(/,/g, ''));

/** Strip bidi marks, convert Arabic-Indic digits, collapse whitespace. */
export function normalize(text: string): string {
  return text
    .replace(/[‎‏‪-‮⁦-⁩]/g, '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBankSms(text: string): ParsedSms | null {
  const sms = normalize(text);
  if (!sms) return null;
  if (/المبلغ\s*:/.test(sms)) return parseArabic(sms);
  return parseBroker(sms) ?? parseEnglish(sms);
}

// ---------- Emirates Islamic (Arabic) ----------

const AR_LABEL = '(?:المبلغ|التاريخ|الرصيد|لدى|من حساب|إلى حساب|الى حساب|المنتهية)';
const AR_NOT_TXN = /رمز التحقق|كلمة المرور|مرفوض|رفض|فشل|غير ناجح|OTP/i;

function parseArabic(sms: string): ParsedSms | null {
  if (AR_NOT_TXN.test(sms)) return null;
  const amt = sms.match(new RegExp(`المبلغ\\s*:\\s*([A-Z]{3})\\s*${NUM}`));
  if (!amt) return null;
  const amount = toNum(amt[2]);
  if (!(amount > 0)) return null;

  const bal = sms.match(new RegExp(`الرصيد\\s*(?:المتوفر|الحالي|المتاح)?\\s*:\\s*[A-Z]{3}\\s*${NUM}`));
  const merchantM = sms.match(new RegExp(`لدى\\s*:\\s*(.+?)\\s*(?=${AR_LABEL}|$)`));
  const card = sms.match(/المنتهية بالرقم\s*:\s*(\d{4})/);
  const acct = sms.match(/(من|إلى|الى) حساب\s*:\s*([0-9Xx*]+)/);

  const isCard = /عملية دفع|عملية شراء|ببطاقة/.test(sms) || !!merchantM;
  const isIncoming = /[اإ]ستلام حوالة|إيداع|ايداع|راتب/.test(sms);
  const isRefund = /استرداد|إرجاع|ارجاع|عكس/.test(sms);
  const isSalary = /راتب/.test(sms);

  let direction: 'debit' | 'credit';
  if (acct) direction = acct[1] === 'من' ? 'debit' : 'credit';
  else direction = isIncoming || isRefund ? 'credit' : 'debit';
  if (isRefund) direction = 'credit';

  let kind: SmsKind = 'other';
  if (isIncoming) kind = 'incoming';
  else if (/تحويل/.test(sms)) kind = 'transfer';
  else if (isCard) kind = 'card';

  let merchant = merchantM ? merchantM[1].split(',')[0].trim() : '';
  if (!merchant) {
    if (isSalary) merchant = 'Salary';
    else if (kind === 'incoming') merchant = 'Incoming transfer';
    else if (kind === 'transfer') merchant = direction === 'debit' ? 'Transfer out' : 'Transfer in';
    else if (/سحب/.test(sms)) merchant = 'ATM withdrawal';
    else merchant = direction === 'credit' ? 'Deposit' : 'Payment';
  }

  return {
    kind,
    amount,
    currency: amt[1],
    direction,
    merchant,
    balance: bal ? toNum(bal[1]) : null,
    balanceIsCreditLimit: /الحد الائتماني|حد الائتمان/.test(sms),
    account: acct ? acct[2].toUpperCase() : null,
    cardLast4: card ? card[1] : null,
    date: parseArabicDate(sms),
    isSalary,
  };
}

/** Handles both "02/12/2026, 01:12" and "15:32 01/12/2026" (day/month/year). */
function parseArabicDate(sms: string): string | null {
  const m = sms.match(
    /التاريخ\s*:\s*(?:(\d{1,2}):(\d{2})\s*,?\s*)?(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*,?\s*(\d{1,2}):(\d{2}))?/,
  );
  if (!m) return null;
  const hh = Number(m[1] ?? m[6] ?? 12);
  const mm = Number(m[2] ?? m[7] ?? 0);
  const d = new Date(Number(m[5]), Number(m[4]) - 1, Number(m[3]), hh, mm);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// ---------- xCube deposit notice ----------

function parseBroker(sms: string): ParsedSms | null {
  const m = sms.match(new RegExp(`([A-Z]{3})\\s*${NUM} was successfully deposited to your (\\w+) account`, 'i'));
  if (!m) return null;
  return {
    kind: 'broker_deposit',
    amount: toNum(m[2]),
    currency: m[1].toUpperCase(),
    // Money moved out of spendable cash into the investment account.
    direction: 'debit',
    merchant: m[3],
    balance: null,
    balanceIsCreditLimit: false,
    account: null,
    cardLast4: null,
    date: null,
    isSalary: false,
  };
}

// ---------- Generic English fallback ----------

const CUR = '(AED|DHS|DH|USD|EUR|GBP|SAR)';
const MONEY = new RegExp(`${CUR}\\.?\\s*${NUM}|${NUM}\\s*${CUR}\\b`, 'gi');
const NOT_A_TXN = /\b(otp|one[- ]time|verification code|passcode|declined|unsuccessful|failed|insufficient|do not share)\b/i;
const CREDIT = /\b(credited|deposit(?:ed)?|received|refund(?:ed)?|reversal|reversed|salary|cashback)\b/i;
const DEBIT = /\b(debited|purchase|used for|spent|withdraw(?:n|al)?|paid|payment|charged|deducted|transferred|transaction of)\b/i;
const BALANCE_BEFORE = /(bal(?:ance)?|limit|avl\.?(?:\s*cr\.?)?|available)\W*(?:is|of|:)?\W*$/i;
const normCur = (c: string) => (/^dh/i.test(c) ? 'AED' : c.toUpperCase());

function parseEnglish(sms: string): ParsedSms | null {
  if (NOT_A_TXN.test(sms)) return null;
  let amount: number | null = null;
  let currency = 'AED';
  let balance: number | null = null;
  let balanceIsCreditLimit = false;

  for (const m of sms.matchAll(MONEY)) {
    const value = toNum(m[2] ?? m[3]);
    const before = sms.slice(Math.max(0, m.index - 28), m.index);
    if (BALANCE_BEFORE.test(before)) {
      if (balance === null) {
        balance = value;
        balanceIsCreditLimit = /limit/i.test(before);
      }
    } else if (amount === null) {
      amount = value;
      currency = normCur(m[1] ?? m[4]);
    }
  }
  if (amount === null || !(amount > 0)) return null;

  const isCredit = CREDIT.test(sms);
  const isDebit = DEBIT.test(sms);
  if (!isCredit && !isDebit) return null;
  const direction: 'debit' | 'credit' =
    isCredit && (!isDebit || /\b(credited|refund|reversal|reversed|salary)\b/i.test(sms)) ? 'credit' : 'debit';
  const isSalary = direction === 'credit' && /\bsalary\b/i.test(sms);
  const card = sms.match(/(?:ending(?: with)?|x{2,}|\*{2,})\s*(\d{4})\b/i);

  let merchant = isSalary ? 'Salary' : '';
  if (!merchant) {
    const at = sms.match(
      /\bat\s+(.+?)(?=\s+on\s+\d|\s+dated\b|\s+(?:has|was|is|using|with|for)\s|\.\s|\.$|,?\s*(?:avl|available|bal(?:ance)?|your)\b|$)/i,
    );
    if (at) merchant = at[1].split(',')[0].trim();
  }
  if (!merchant) {
    if (/\batm\b|cash withdraw/i.test(sms)) merchant = 'ATM withdrawal';
    else merchant = direction === 'credit' ? 'Deposit' : 'Payment';
  }

  return {
    kind: /\bat\s/i.test(sms) ? 'card' : 'other',
    amount, currency, direction, merchant, balance, balanceIsCreditLimit,
    account: null, cardLast4: card ? card[1] : null, date: null, isSalary,
  };
}

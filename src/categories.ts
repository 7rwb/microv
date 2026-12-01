import { BucketId, CategoryId } from './types';

export const BUCKETS: { id: BucketId; label: string; kind: 'save' | 'spend' }[] = [
  { id: 'emergency', label: 'Emergency', kind: 'save' },
  { id: 'investments', label: 'Investments', kind: 'save' },
  { id: 'expenses', label: 'Expenses', kind: 'spend' },
  { id: 'luxury', label: 'Luxury', kind: 'spend' },
];

export const CATEGORIES: { id: CategoryId; label: string; bucket: BucketId | null }[] = [
  { id: 'gear', label: 'Gear', bucket: 'expenses' },
  { id: 'coaching', label: 'Coaching', bucket: 'expenses' },
  { id: 'food', label: 'Food', bucket: 'expenses' },
  { id: 'transport', label: 'Transport', bucket: 'expenses' },
  { id: 'bills', label: 'Bills', bucket: 'expenses' },
  { id: 'health', label: 'Health', bucket: 'expenses' },
  { id: 'charity', label: 'Charity', bucket: 'expenses' },
  { id: 'other', label: 'Other', bucket: 'expenses' },
  { id: 'shopping', label: 'Shopping', bucket: 'luxury' },
  { id: 'dining', label: 'Dining out', bucket: 'luxury' },
  { id: 'entertainment', label: 'Entertainment', bucket: 'luxury' },
  { id: 'travel', label: 'Travel', bucket: 'luxury' },
  { id: 'emergency', label: 'Deposit to father', bucket: 'emergency' },
  { id: 'investing', label: 'Investing', bucket: 'investments' },
  { id: 'income', label: 'Income', bucket: null },
  { id: 'ignore', label: 'Ignore', bucket: null },
];

const byId = new Map(CATEGORIES.map((c) => [c.id, c]));
export const categoryLabel = (id: CategoryId) => byId.get(id)?.label ?? id;
export const bucketOf = (id: CategoryId): BucketId | null => byId.get(id)?.bucket ?? null;

/** Normalised key used to remember a merchant's category. */
export const merchantKey = (merchant: string) =>
  merchant.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Built-in keyword rules, first match wins. User-learned rules take priority.
const RULES: [RegExp, CategoryId][] = [
  [/salary|payroll/, 'income'],
  [/xtb|xcube|x cube|sarwa|ibkr|interactive brokers|dfm|etoro/, 'investing'],
  [/carrefour|lulu|spinneys|waitrose|union coop|choithrams|viva|grandiose|kibsons|noon minutes|nesto|baqala|grocery|supermarket|hypermarket/, 'food'],
  [/talabat|deliveroo|careem food|restaurant|cafe|coffee|starbucks|mcdonald|kfc|shawarma|burger|pizza|sushi|grill|bakery|keeta/, 'dining'],
  [/enoc|adnoc|emarat|eppco|salik|rta|nol|careem|uber|taxi|parking|petrol|hala/, 'transport'],
  [/dewa|etisalat|\bdu\b|e&|empower|sewa|addc|telecom|virgin mobile|ejari|rent/, 'bills'],
  [/pharmacy|aster|life pharm|boots|clinic|hospital|medcare|mediclinic|\blab\b/, 'health'],
  [/gym|fitness first|gymnation|coach|trainer/, 'coaching'],
  [/netflix|spotify|shahid|osn|cinema|vox|reel|playstation|steam|apple com bill|youtube/, 'entertainment'],
  [/emirates airline|flydubai|etihad|air arabia|booking com|airbnb|hotel|expedia/, 'travel'],
  [/amazon|noon|namshi|shein|zara|h&m|nike|adidas|mall|ikea|sharaf|jumbo|apple store/, 'shopping'],
];

export function categorize(
  merchant: string,
  learned: Record<string, CategoryId> = {},
): CategoryId {
  const key = merchantKey(merchant);
  if (learned[key]) return learned[key];
  for (const [re, cat] of RULES) if (re.test(key)) return cat;
  return 'other';
}

/**
 * Derived statistics. Everything is computed from the transaction ledger — no static figures.
 */
import { CATEGORIES } from './catalog';
import { counts, isExpense, isIncome } from './engine';
import type { BankState, Category, Cents, Transaction } from './types';

export type Period = '7j' | '30j' | '3m' | '6m' | '1a';

export const PERIODS: { key: Period; label: string; days: number }[] = [
  { key: '7j', label: '7 j', days: 7 },
  { key: '30j', label: '30 j', days: 30 },
  { key: '3m', label: '3 m', days: 91 },
  { key: '6m', label: '6 m', days: 182 },
  { key: '1a', label: '1 an', days: 365 },
];

const DAY = 86_400_000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function monthKey(d: Date | string) {
  const x = typeof d === 'string' ? new Date(d) : d;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
}

/** End-of-day balance series for the selected accounts over the last `days` days. */
export function balanceSeries(state: BankState, days: number, accountIds?: string[], now = new Date()) {
  const ids = new Set(accountIds ?? state.accounts.filter((a) => !a.archived).map((a) => a.id));
  const relevant = state.transactions.filter((t) => ids.has(t.accountId) && counts(t)).sort((a, b) => a.date.localeCompare(b.date));
  const end = startOfDay(now).getTime() + DAY; // exclusive
  const begin = end - days * DAY;
  let running = 0;
  let i = 0;
  while (i < relevant.length && new Date(relevant[i].date).getTime() < begin) running += relevant[i++].amount;
  const points: { t: number; balance: Cents }[] = [];
  for (let d = begin; d < end; d += DAY) {
    const dayEnd = d + DAY;
    while (i < relevant.length && new Date(relevant[i].date).getTime() < dayEnd) running += relevant[i++].amount;
    points.push({ t: d, balance: running });
  }
  // Include everything (e.g. future-dated) so the last point equals the live balance.
  while (i < relevant.length) running += relevant[i++].amount;
  if (points.length) points[points.length - 1].balance = running;
  return points;
}

export interface MonthStats {
  key: string;
  label: string;
  income: Cents;
  expenses: Cents;
  net: Cents;
  byCategory: Record<Category, Cents>;
}

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export function monthLabel(key: string, long = false) {
  const [y, m] = key.split('-').map(Number);
  if (long) return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return MONTHS_FR[m - 1];
}

function emptyCats(): Record<Category, Cents> {
  return Object.fromEntries(CATEGORIES.map((c) => [c.key, 0])) as Record<Category, Cents>;
}

export function monthlyStats(state: BankState, months: number, now = new Date()): MonthStats[] {
  const result: MonthStats[] = [];
  const map = new Map<string, MonthStats>();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = monthKey(d);
    const ms: MonthStats = { key, label: monthLabel(key), income: 0, expenses: 0, net: 0, byCategory: emptyCats() };
    map.set(key, ms);
    result.push(ms);
  }
  const active = new Set(state.accounts.map((a) => a.id));
  for (const t of state.transactions) {
    if (!active.has(t.accountId)) continue;
    const ms = map.get(monthKey(t.date));
    if (!ms) continue;
    if (isExpense(t)) {
      ms.expenses += -t.amount;
      ms.byCategory[t.category] += -t.amount;
    } else if (isIncome(t)) ms.income += t.amount;
  }
  for (const ms of result) ms.net = ms.income - ms.expenses;
  return result;
}

/** Month-over-month change of total balance, in cents and percent. */
export function monthVariation(state: BankState, now = new Date()) {
  const series = balanceSeries(state, 400, undefined, now);
  const current = series[series.length - 1]?.balance ?? 0;
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0).getTime();
  const ref = [...series].reverse().find((p) => p.t <= lastMonthEnd)?.balance ?? current;
  const diff = current - ref;
  const pct = ref !== 0 ? (diff / Math.abs(ref)) * 100 : 0;
  return { diff, pct, reference: ref };
}

export function topCategories(ms: MonthStats, limit = 5) {
  return CATEGORIES.filter((c) => c.key !== 'income')
    .map((c) => ({ ...c, amount: ms.byCategory[c.key] }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}

export function sortByDateDesc(txs: Transaction[]) {
  return [...txs].sort((a, b) => b.date.localeCompare(a.date));
}

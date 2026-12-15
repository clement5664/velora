import { describe, expect, it } from 'vitest';
import { createInitialState } from './seed';
import * as E from './engine';
import { monthlyStats, balanceSeries } from './analytics';
import { parseAmount } from './money';

const now = new Date('2026-12-15T12:00:00');
const fresh = () => createInitialState(now);
const must = (r: ReturnType<typeof E.deposit>) => { if (!r.ok) throw new Error(r.error); return r.state; };

describe('seed', () => {
  it('totals exactly 4 850,75 €', () => {
    const s = fresh();
    expect(E.totalBalance(s)).toBe(485075);
    expect(E.balanceOf(s, 'acc_main')).toBe(312045);
  });
  it('opening balances are positive and history is never negative', () => {
    const s = fresh();
    for (const a of s.accounts) {
      const open = s.transactions.find((t) => t.id === `tx_seed_open_${a.id}`)!;
      expect(open.amount).toBeGreaterThan(0);
      const series = balanceSeries(s, 400, [a.id], now);
      expect(Math.min(...series.map((p) => p.balance))).toBeGreaterThanOrEqual(0);
    }
    console.log('openings', s.accounts.map((a) => s.transactions.find((t) => t.id === `tx_seed_open_${a.id}`)!.amount), 'tx', s.transactions.length);
  });
  it('is deterministic', () => {
    expect(fresh().transactions.map((t) => t.amount)).toEqual(fresh().transactions.map((t) => t.amount));
  });
});

describe('operations', () => {
  it('transfer of 100 € debits exactly 100 € and credits internal account', () => {
    let s = fresh();
    const a = E.balanceOf(s, 'acc_main'), b = E.balanceOf(s, 'acc_savings');
    s = must(E.transfer(s, { fromId: 'acc_main', to: { kind: 'account', id: 'acc_savings' }, amount: 10000 }, now));
    expect(E.balanceOf(s, 'acc_main')).toBe(a - 10000);
    expect(E.balanceOf(s, 'acc_savings')).toBe(b + 10000);
    expect(E.totalBalance(s)).toBe(485075);
  });
  it('external transfer only debits', () => {
    let s = fresh();
    s = must(E.transfer(s, { fromId: 'acc_main', to: { kind: 'beneficiary', id: 'ben_lea' }, amount: 10000 }, now));
    expect(E.totalBalance(s)).toBe(485075 - 10000);
  });
  it('rejects insufficient funds without overdraft and leaves state untouched', () => {
    const s = fresh();
    const r = E.transfer(s, { fromId: 'acc_travel', to: { kind: 'account', id: 'acc_main' }, amount: 23031 }, now);
    expect(r.ok).toBe(false);
    expect(E.totalBalance(s)).toBe(485075);
    expect(E.transfer(s, { fromId: 'acc_travel', to: { kind: 'account', id: 'acc_main' }, amount: 23030 }, now).ok).toBe(true);
  });
  it('overdraft allows up to the limit', () => {
    let s = fresh();
    s = { ...s, settings: { ...s.settings, allowOverdraft: true, overdraftLimit: 5000 } };
    expect(E.withdraw(s, { accountId: 'acc_travel', amount: 23030 + 5001 }, now).ok).toBe(false);
    s = must(E.withdraw(s, { accountId: 'acc_travel', amount: 23030 + 5000 }, now));
    expect(E.balanceOf(s, 'acc_travel')).toBe(-5000);
  });
  it('rejects invalid amounts', () => {
    const s = fresh();
    expect(E.deposit(s, { accountId: 'acc_main', amount: 0 }, now).ok).toBe(false);
    expect(E.deposit(s, { accountId: 'acc_main', amount: -5 }, now).ok).toBe(false);
    expect(E.deposit(s, { accountId: 'acc_main', amount: 1.5 }, now).ok).toBe(false);
    expect(E.transfer(s, { fromId: 'acc_main', to: { kind: 'account', id: 'acc_main' }, amount: 100 }, now).ok).toBe(false);
  });
  it('deposit then cancel restores balance; cancel internal transfer cancels both legs', () => {
    let s = fresh();
    s = must(E.deposit(s, { accountId: 'acc_main', amount: 5000 }, now));
    const dep = s.transactions[s.transactions.length - 1];
    s = must(E.cancelTransaction(s, dep.id, now));
    expect(E.totalBalance(s)).toBe(485075);
    const r = E.transfer(s, { fromId: 'acc_main', to: { kind: 'account', id: 'acc_travel' }, amount: 1000 }, now);
    s = must(r);
    s = must(E.cancelTransaction(s, r.ok ? (r.info!.txId as string) : '', now));
    expect(E.balanceOf(s, 'acc_travel')).toBe(23030);
    expect(E.balanceOf(s, 'acc_main')).toBe(312045);
    expect(E.deleteTransaction(s, dep.id).ok).toBe(true);
  });
  it('cannot cancel a credit already spent', () => {
    let s = fresh();
    const r = E.transfer(s, { fromId: 'acc_main', to: { kind: 'account', id: 'acc_travel' }, amount: 10000 }, now);
    s = must(r);
    s = must(E.withdraw(s, { accountId: 'acc_travel', amount: 33030 }, now));
    expect(E.cancelTransaction(s, r.ok ? (r.info!.txId as string) : '', now).ok).toBe(false);
  });
  it('card rules: frozen, inactive, limit', () => {
    let s = fresh();
    s = must(E.updateCard(s, 'card_online', { frozen: true }, now));
    expect(E.cardPayment(s, { cardId: 'card_online', merchant: 'pixel', amount: 100 }, now).ok).toBe(false);
    const spent = E.cardSpentThisMonth(s, 'card_online', now);
    s = must(E.updateCard(s, 'card_online', { frozen: false, monthlyLimit: spent + 10000 }, now));
    expect(E.cardPayment(s, { cardId: 'card_online', merchant: 'pixel', amount: 10001 }, now).ok).toBe(false);
    expect(E.cardPayment(s, { cardId: 'card_online', merchant: 'pixel', amount: 10000 }, now).ok).toBe(true);
    s = must(E.updateCard(s, 'card_online', { active: false }, now));
    expect(E.cardPayment(s, { cardId: 'card_online', merchant: 'pixel', amount: 1 }, now).ok).toBe(false);
  });
  it('setBalance records an adjustment', () => {
    let s = fresh();
    s = must(E.setBalance(s, 'acc_travel', 100000, now));
    expect(E.balanceOf(s, 'acc_travel')).toBe(100000);
  });
  it('request settle credits once', () => {
    let s = fresh();
    const r = E.createRequest(s, { accountId: 'acc_main', from: 'Léa', amount: 2500 }, now);
    s = must(r);
    const id = r.ok ? (r.info!.requestId as string) : '';
    s = must(E.settleRequest(s, id, now));
    expect(E.settleRequest(s, id, now).ok).toBe(false);
    expect(E.totalBalance(s)).toBe(485075 + 2500);
  });
  it('stats exclude internal transfers and opening balance', () => {
    const s = fresh();
    const ms = monthlyStats(s, 12, now);
    expect(ms.length).toBe(12);
    for (const m of ms.slice(0, -1)) { expect(m.byCategory.transfers).toBeLessThan(15000); expect(m.income).toBeGreaterThan(150000); }
  });
  it('budget alert emitted once', () => {
    let s = fresh();
    s = must(E.setBudget(s, { monthly: 1000, categories: {} }, now));
    const count = s.notifications.filter((n) => n.kind === 'budget').length;
    expect(count).toBeGreaterThanOrEqual(1);
    s = must(E.cardPayment(s, { cardId: 'card_main', merchant: 'nuvo', amount: 100 }, now));
    expect(s.notifications.filter((n) => n.kind === 'budget').length).toBe(count);
  });
});

describe('parseAmount', () => {
  it('parses french formats', () => {
    expect(parseAmount('1 234,56')).toBe(123456);
    expect(parseAmount('12')).toBe(1200);
    expect(parseAmount('0,5')).toBe(50);
    expect(parseAmount('12.345')).toBe(null);
    expect(parseAmount('abc')).toBe(null);
    expect(parseAmount('')).toBe(null);
  });
});

describe('virements automatiques', () => {
  it('crédite un virement de 15 à 300 € par créneau de 30 min, une seule fois', async () => {
    const { autoTransferFor, slotOf, SLOT_MS } = await import('./autoTransfers');
    const t0 = new Date('2026-12-15T10:05:00Z');
    const s0 = createInitialState(t0);
    const total0 = E.totalBalance(s0);
    const on = E.setAutoTransfers(s0, true, t0);
    if (!on.ok) throw new Error();
    const later = new Date(t0.getTime() + 3 * SLOT_MS);
    const s1 = E.applyAutoTransfers(on.state, later);
    const first = slotOf(t0.getTime());
    const expected = [1, 2, 3].map((i) => autoTransferFor(first + i).amount);
    expected.forEach((a) => expect(a >= 1500 && a <= 30000).toBe(true));
    expect(E.totalBalance(s1) - total0).toBe(expected.reduce((a, b) => a + b, 0));
    expect(E.applyAutoTransfers(s1, later)).toBe(s1);
    const off = E.setAutoTransfers(s1, false, later);
    if (!off.ok) throw new Error();
    expect(E.applyAutoTransfers(off.state, new Date(later.getTime() + 5 * SLOT_MS))).toBe(off.state);
  });
});

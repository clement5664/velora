/**
 * Pure business logic of the simulation.
 * Every operation takes the current state and returns either a brand-new state or an error.
 * The store commits the new state in a single assignment, which makes each operation atomic:
 * either all its effects (debit, credit, history, notifications) apply, or none do.
 */
import { autoTransferFor, slotOf } from './autoTransfers';
import { CATEGORY_MAP, MERCHANT_MAP } from './catalog';
import { demoAccountNumber, demoIban, demoLast4, reference, uid } from './ids';
import { formatMoney, MAX_OPERATION } from './money';
import type {
  Account,
  AccountKind,
  AppNotification,
  BankState,
  Beneficiary,
  Budget,
  Card,
  CardDesign,
  Category,
  Cents,
  MoneyRequest,
  NotificationKind,
  Result,
  SavingsGoal,
  Transaction,
} from './types';

const fail = (error: string): Result => ({ ok: false, error });
const ok = (state: BankState, info?: Record<string, unknown>): Result => ({ ok: true, state, info });

/* ------------------------------------------------------------------ */
/* Queries                                                             */
/* ------------------------------------------------------------------ */

export function counts(tx: Transaction) {
  return tx.status !== 'cancelled';
}

export function balanceOf(state: Pick<BankState, 'transactions'>, accountId: string): Cents {
  let sum = 0;
  for (const t of state.transactions) if (t.accountId === accountId && counts(t)) sum += t.amount;
  return sum;
}

export function totalBalance(state: Pick<BankState, 'transactions' | 'accounts'>): Cents {
  const ids = new Set(state.accounts.filter((a) => !a.archived).map((a) => a.id));
  let sum = 0;
  for (const t of state.transactions) if (ids.has(t.accountId) && counts(t)) sum += t.amount;
  return sum;
}

/** Spendable amount, including the simulated overdraft if enabled. */
export function availableOf(state: BankState, accountId: string): Cents {
  const overdraft = state.settings.allowOverdraft ? state.settings.overdraftLimit : 0;
  return balanceOf(state, accountId) + overdraft;
}

export function getAccount(state: BankState, id: string) {
  return state.accounts.find((a) => a.id === id && !a.archived);
}

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** True when a transaction is a real expense (not an internal move between own accounts). */
export function isExpense(t: Transaction) {
  return counts(t) && t.amount < 0 && !t.groupId && t.type !== 'adjustment';
}
export function isIncome(t: Transaction) {
  return counts(t) && t.amount > 0 && !t.groupId && t.type !== 'adjustment';
}

export function cardSpentThisMonth(state: BankState, cardId: string, now = new Date()): Cents {
  const key = monthKey(now);
  let sum = 0;
  for (const t of state.transactions)
    if (t.cardId === cardId && counts(t) && t.amount < 0 && monthKey(new Date(t.date)) === key) sum += -t.amount;
  return sum;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function validateAmount(amount: Cents): string | null {
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'Le montant doit être supérieur à 0 €.';
  if (amount > MAX_OPERATION) return `Le montant maximum par opération est de ${formatMoney(MAX_OPERATION)}.`;
  return null;
}

function makeTx(partial: Omit<Transaction, 'id' | 'reference' | 'origin' | 'status' | 'date'> & Partial<Pick<Transaction, 'status' | 'date'>>, now: Date): Transaction {
  return {
    id: uid('tx'),
    reference: reference(),
    origin: 'user',
    status: 'completed',
    date: now.toISOString(),
    ...partial,
  };
}

const NOTIF_SETTING: Partial<Record<NotificationKind, keyof BankState['settings']['notifications']>> = {
  deposit: 'deposit',
  withdrawal: 'deposit',
  transfer: 'transfer',
  request: 'transfer',
  spending: 'spending',
  budget: 'budget',
  card: 'card',
};

export function notify(state: BankState, n: { kind: NotificationKind; title: string; body: string; link?: string }, now = new Date()): BankState {
  const settingKey = NOTIF_SETTING[n.kind];
  if (settingKey && !state.settings.notifications[settingKey]) return state;
  const notif: AppNotification = { id: uid('ntf'), date: now.toISOString(), read: false, ...n };
  return { ...state, notifications: [notif, ...state.notifications].slice(0, 60) };
}

function insufficient(state: BankState, accountId: string, amount: Cents): string | null {
  const available = availableOf(state, accountId);
  if (amount > available) {
    const od = state.settings.allowOverdraft;
    return od
      ? `Solde insuffisant : ${formatMoney(Math.max(0, available))} disponibles, découvert inclus.`
      : `Solde insuffisant : ${formatMoney(Math.max(0, balanceOf(state, accountId)))} disponibles. Le découvert n’est pas autorisé sur ce compte.`;
  }
  return null;
}

/** Emits budget alerts (80 % / 100 %) for the month, at most once per threshold. */
export function checkBudgets(state: BankState, now = new Date()): BankState {
  const key = monthKey(now);
  const monthTx = state.transactions.filter((t) => isExpense(t) && monthKey(new Date(t.date)) === key);
  let next = state;
  const sent = new Set(state.alertsSent);

  const emit = (id: string, title: string, body: string) => {
    if (sent.has(id)) return;
    sent.add(id);
    next = notify(next, { kind: 'budget', title, body, link: '/statistiques' }, now);
  };

  const spent = monthTx.reduce((s, t) => s - t.amount, 0);
  if (state.budget.monthly > 0) {
    const ratio = spent / state.budget.monthly;
    if (ratio >= 1) emit(`${key}:global:100`, 'Budget mensuel dépassé', `Vous avez dépensé ${formatMoney(spent)} sur un budget de ${formatMoney(state.budget.monthly)}.`);
    else if (ratio >= 0.8) emit(`${key}:global:80`, 'Budget presque atteint', `${Math.round(ratio * 100)} % de votre budget mensuel est utilisé (${formatMoney(spent)} / ${formatMoney(state.budget.monthly)}).`);
  }
  for (const [cat, limit] of Object.entries(state.budget.categories) as [Category, Cents][]) {
    if (!limit) continue;
    const s = monthTx.filter((t) => t.category === cat).reduce((acc, t) => acc - t.amount, 0);
    const label = CATEGORY_MAP[cat].label;
    if (s >= limit) emit(`${key}:${cat}:100`, `Plafond « ${label} » dépassé`, `${formatMoney(s)} dépensés pour un plafond de ${formatMoney(limit)}.`);
    else if (s >= limit * 0.8) emit(`${key}:${cat}:80`, `Plafond « ${label} » presque atteint`, `${formatMoney(s)} sur ${formatMoney(limit)} ce mois-ci.`);
  }
  if (next === state && sent.size === state.alertsSent.length) return state;
  return { ...next, alertsSent: [...sent] };
}

/* ------------------------------------------------------------------ */
/* Money movements                                                     */
/* ------------------------------------------------------------------ */

export function deposit(state: BankState, p: { accountId: string; amount: Cents; source?: string; note?: string }, now = new Date()): Result {
  const err = validateAmount(p.amount);
  if (err) return fail(err);
  const acc = getAccount(state, p.accountId);
  if (!acc) return fail('Compte introuvable.');
  const tx = makeTx(
    {
      accountId: acc.id,
      type: 'deposit',
      amount: p.amount,
      description: 'Ajout d’argent',
      counterparty: p.source || 'Dépôt',
      category: 'income',
      note: p.note,
    },
    now,
  );
  let next: BankState = { ...state, transactions: [...state.transactions, tx] };
  next = notify(next, { kind: 'deposit', title: 'Dépôt effectué', body: `${formatMoney(p.amount)} ajoutés sur « ${acc.name} ».`, link: `/historique?tx=${tx.id}` }, now);
  return ok(next, { txId: tx.id });
}

export function withdraw(state: BankState, p: { accountId: string; amount: Cents; note?: string }, now = new Date()): Result {
  const err = validateAmount(p.amount);
  if (err) return fail(err);
  const acc = getAccount(state, p.accountId);
  if (!acc) return fail('Compte introuvable.');
  const ins = insufficient(state, acc.id, p.amount);
  if (ins) return fail(ins);
  const tx = makeTx(
    {
      accountId: acc.id,
      type: 'withdrawal',
      amount: -p.amount,
      description: 'Retrait d’argent',
      counterparty: 'Retrait',
      category: 'other',
      note: p.note,
    },
    now,
  );
  let next: BankState = { ...state, transactions: [...state.transactions, tx] };
  next = notify(next, { kind: 'withdrawal', title: 'Retrait effectué', body: `${formatMoney(p.amount)} retirés de « ${acc.name} ».`, link: `/historique?tx=${tx.id}` }, now);
  return ok(next, { txId: tx.id });
}

export type TransferTarget = { kind: 'account'; id: string } | { kind: 'beneficiary'; id: string };

export function transfer(state: BankState, p: { fromId: string; to: TransferTarget; amount: Cents; note?: string }, now = new Date()): Result {
  const err = validateAmount(p.amount);
  if (err) return fail(err);
  const from = getAccount(state, p.fromId);
  if (!from) return fail('Compte émetteur introuvable.');
  const note = p.note?.trim().slice(0, 140) || undefined;

  if (p.to.kind === 'account') {
    const to = getAccount(state, p.to.id);
    if (!to) return fail('Compte destinataire introuvable.');
    if (to.id === from.id) return fail('Le compte émetteur et le compte destinataire doivent être différents.');
    const ins = insufficient(state, from.id, p.amount);
    if (ins) return fail(ins);
    const groupId = uid('grp');
    const ref = reference();
    const out = makeTx({ accountId: from.id, type: 'transfer_out', amount: -p.amount, description: `Virement vers ${to.name}`, counterparty: to.name, category: 'transfers', note, groupId }, now);
    const inn = makeTx({ accountId: to.id, type: 'transfer_in', amount: p.amount, description: `Virement depuis ${from.name}`, counterparty: from.name, category: 'transfers', note, groupId }, now);
    out.reference = ref;
    inn.reference = ref;
    let next: BankState = { ...state, transactions: [...state.transactions, out, inn] };
    next = notify(next, { kind: 'transfer', title: 'Virement interne terminé', body: `${formatMoney(p.amount)} de « ${from.name} » vers « ${to.name} ».`, link: `/historique?tx=${out.id}` }, now);
    return ok(next, { txId: out.id, reference: ref });
  }

  const ben = state.beneficiaries.find((b) => b.id === p.to.id);
  if (!ben) return fail('Bénéficiaire introuvable.');
  const ins = insufficient(state, from.id, p.amount);
  if (ins) return fail(ins);
  const out = makeTx(
    { accountId: from.id, type: 'transfer_out', amount: -p.amount, description: `Virement à ${ben.name}`, counterparty: ben.name, category: 'transfers', note, beneficiaryId: ben.id },
    now,
  );
  let next: BankState = { ...state, transactions: [...state.transactions, out] };
  next = notify(next, { kind: 'transfer', title: 'Virement envoyé', body: `${formatMoney(p.amount)} envoyés à ${ben.name}.`, link: `/historique?tx=${out.id}` }, now);
  next = checkBudgets(next, now);
  return ok(next, { txId: out.id, reference: out.reference });
}

export function cardPayment(state: BankState, p: { cardId: string; merchant: string; amount: Cents }, now = new Date()): Result {
  const err = validateAmount(p.amount);
  if (err) return fail(err);
  const card = state.cards.find((c) => c.id === p.cardId);
  if (!card) return fail('Carte introuvable.');
  if (!card.active) return fail('Paiement refusé : la carte est désactivée.');
  if (card.frozen) return fail('Paiement refusé : la carte est gelée.');
  const merchant = MERCHANT_MAP[p.merchant];
  if (!merchant) return fail('Commerçant inconnu.');
  const spent = cardSpentThisMonth(state, card.id, now);
  if (spent + p.amount > card.monthlyLimit)
    return fail(`Paiement refusé : plafond mensuel atteint (${formatMoney(Math.max(0, card.monthlyLimit - spent))} restants sur ${formatMoney(card.monthlyLimit)}).`);
  const acc = getAccount(state, card.accountId);
  if (!acc) return fail('Le compte lié à la carte est introuvable.');
  const ins = insufficient(state, acc.id, p.amount);
  if (ins) return fail(`Paiement refusé. ${ins}`);
  const tx = makeTx(
    { accountId: acc.id, type: 'card', amount: -p.amount, description: `Paiement carte · ${card.label}`, counterparty: merchant.name, merchant: merchant.key, category: merchant.category, cardId: card.id },
    now,
  );
  let next: BankState = { ...state, transactions: [...state.transactions, tx] };
  next = notify(next, { kind: 'spending', title: 'Dépense enregistrée', body: `${formatMoney(p.amount)} chez ${merchant.name} avec « ${card.label} ».`, link: `/historique?tx=${tx.id}` }, now);
  next = checkBudgets(next, now);
  return ok(next, { txId: tx.id });
}

/** Sets an account balance to an exact value by recording an adjustment transaction. */
export function setBalance(state: BankState, accountId: string, target: Cents, now = new Date()): Result {
  const acc = getAccount(state, accountId);
  if (!acc) return fail('Compte introuvable.');
  if (!Number.isSafeInteger(target) || Math.abs(target) > MAX_OPERATION * 10) return fail('Montant invalide.');
  if (target < 0 && !state.settings.allowOverdraft) return fail('Un solde négatif nécessite d’activer le découvert autorisé.');
  if (target < 0 && -target > state.settings.overdraftLimit) return fail('Le solde dépasse le découvert autorisé.');
  const diff = target - balanceOf(state, accountId);
  if (diff === 0) return fail('Le solde est déjà de ce montant.');
  const tx = makeTx(
    { accountId, type: 'adjustment', amount: diff, description: 'Ajustement manuel du solde', counterparty: 'Ajustement', category: 'other' },
    now,
  );
  return ok({ ...state, transactions: [...state.transactions, tx] }, { txId: tx.id });
}

/* ------------------------------------------------------------------ */
/* Cancellation rules                                                   */
/* ------------------------------------------------------------------ */

export function canCancel(state: BankState, tx: Transaction): { ok: boolean; reason?: string } {
  if (tx.status === 'cancelled') return { ok: false, reason: 'Opération déjà annulée.' };
  if (tx.origin === 'seed' && tx.status !== 'pending') return { ok: false, reason: 'Cette opération est comptabilisée et ne peut plus être annulée.' };
  if (tx.type === 'income' && tx.origin === 'seed') return { ok: false, reason: 'Opération verrouillée.' };
  // Removing a credit must not push the account below what is allowed.
  const legs = tx.groupId ? state.transactions.filter((t) => t.groupId === tx.groupId) : [tx];
  for (const leg of legs) {
    if (leg.amount > 0) {
      const after = balanceOf(state, leg.accountId) - leg.amount;
      const floor = state.settings.allowOverdraft ? -state.settings.overdraftLimit : 0;
      if (after < floor) return { ok: false, reason: 'Annulation impossible : le compte crédité n’a plus les fonds suffisants.' };
    }
  }
  return { ok: true };
}

export function cancelTransaction(state: BankState, txId: string, now = new Date()): Result {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return fail('Opération introuvable.');
  const check = canCancel(state, tx);
  if (!check.ok) return fail(check.reason!);
  const ids = new Set(tx.groupId ? state.transactions.filter((t) => t.groupId === tx.groupId).map((t) => t.id) : [tx.id]);
  let next: BankState = { ...state, transactions: state.transactions.map((t) => (ids.has(t.id) ? { ...t, status: 'cancelled' as const } : t)) };
  next = notify(next, { kind: 'system', title: 'Opération annulée', body: `« ${tx.description} » (${formatMoney(Math.abs(tx.amount))}) a été annulée. Les soldes ont été recalculés.` }, now);
  return ok(next);
}

export function deleteTransaction(state: BankState, txId: string): Result {
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return fail('Opération introuvable.');
  if (tx.status !== 'cancelled') return fail('Seules les opérations annulées peuvent être supprimées de l’historique.');
  const ids = new Set(tx.groupId ? state.transactions.filter((t) => t.groupId === tx.groupId).map((t) => t.id) : [tx.id]);
  return ok({ ...state, transactions: state.transactions.filter((t) => !ids.has(t.id)) });
}

export function updateTransaction(state: BankState, txId: string, patch: Partial<Pick<Transaction, 'category' | 'note'>>): Result {
  if (!state.transactions.some((t) => t.id === txId)) return fail('Opération introuvable.');
  return ok({ ...state, transactions: state.transactions.map((t) => (t.id === txId ? { ...t, ...patch } : t)) });
}

/* ------------------------------------------------------------------ */
/* Accounts                                                             */
/* ------------------------------------------------------------------ */

export function createAccount(state: BankState, p: { name: string; kind: AccountKind; color: string; initial?: Cents }, now = new Date()): Result {
  const name = p.name.trim();
  if (!name) return fail('Donnez un nom au compte.');
  if (name.length > 32) return fail('Le nom est limité à 32 caractères.');
  if (state.accounts.filter((a) => !a.archived).length >= 8) return fail('Vous pouvez gérer jusqu’à 8 comptes.');
  const acc: Account = { id: uid('acc'), name, kind: p.kind, color: p.color, createdAt: now.toISOString(), iban: demoIban(), number: demoAccountNumber() };
  let next: BankState = { ...state, accounts: [...state.accounts, acc] };
  if (p.initial && p.initial > 0) {
    const r = deposit(next, { accountId: acc.id, amount: p.initial, source: 'Dépôt initial' }, now);
    if (!r.ok) return r;
    next = r.state;
  }
  return ok(next, { accountId: acc.id });
}

export function updateAccount(state: BankState, id: string, patch: Partial<Pick<Account, 'name' | 'color' | 'kind'>>): Result {
  if (!getAccount(state, id)) return fail('Compte introuvable.');
  if (patch.name !== undefined) {
    const n = patch.name.trim();
    if (!n) return fail('Le nom ne peut pas être vide.');
    if (n.length > 32) return fail('Le nom est limité à 32 caractères.');
    patch = { ...patch, name: n };
  }
  return ok({ ...state, accounts: state.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
}

export function closeAccount(state: BankState, id: string): Result {
  const acc = getAccount(state, id);
  if (!acc) return fail('Compte introuvable.');
  if (id === state.primaryAccountId) return fail('Le compte principal ne peut pas être clôturé.');
  if (balanceOf(state, id) !== 0) return fail('Videz le compte (virement vers un autre compte) avant de le clôturer.');
  if (state.cards.some((c) => c.accountId === id)) return fail('Des cartes sont liées à ce compte : supprimez-les ou rattachez-les ailleurs.');
  if (state.goals.some((g) => g.accountId === id)) return fail('Un objectif d’épargne utilise ce compte.');
  return ok({ ...state, accounts: state.accounts.map((a) => (a.id === id ? { ...a, archived: true } : a)) });
}

export function setPrimary(state: BankState, id: string): Result {
  if (!getAccount(state, id)) return fail('Compte introuvable.');
  return ok({ ...state, primaryAccountId: id });
}

/* ------------------------------------------------------------------ */
/* Cards                                                                */
/* ------------------------------------------------------------------ */

export function createCard(state: BankState, p: { label: string; holder: string; accountId: string; design: CardDesign; color: string; monthlyLimit: Cents }, now = new Date()): Result {
  if (!p.label.trim()) return fail('Donnez un nom à la carte.');
  if (!p.holder.trim()) return fail('Indiquez le nom affiché sur la carte.');
  if (!getAccount(state, p.accountId)) return fail('Compte lié introuvable.');
  if (state.cards.length >= 6) return fail('Maximum 6 cartes.');
  if (!Number.isSafeInteger(p.monthlyLimit) || p.monthlyLimit <= 0) return fail('Le plafond doit être supérieur à 0 €.');
  const exp = new Date(now);
  exp.setFullYear(exp.getFullYear() + 4);
  const card: Card = {
    id: uid('card'),
    accountId: p.accountId,
    label: p.label.trim().slice(0, 24),
    holder: p.holder.trim().toUpperCase().slice(0, 26),
    design: p.design,
    color: p.color,
    last4: demoLast4(),
    expiry: `${String(exp.getMonth() + 1).padStart(2, '0')}/${String(exp.getFullYear()).slice(2)}`,
    active: true,
    frozen: false,
    monthlyLimit: p.monthlyLimit,
    createdAt: now.toISOString(),
    virtual: true,
  };
  let next: BankState = { ...state, cards: [...state.cards, card] };
  next = notify(next, { kind: 'card', title: 'Carte virtuelle créée', body: `« ${card.label} » est prête à l’emploi.`, link: `/cartes?card=${card.id}` }, now);
  return ok(next, { cardId: card.id });
}

export function updateCard(state: BankState, id: string, patch: Partial<Pick<Card, 'label' | 'holder' | 'design' | 'color' | 'monthlyLimit' | 'active' | 'frozen' | 'accountId'>>, now = new Date()): Result {
  const card = state.cards.find((c) => c.id === id);
  if (!card) return fail('Carte introuvable.');
  if (patch.label !== undefined && !patch.label.trim()) return fail('Le nom de la carte ne peut pas être vide.');
  if (patch.holder !== undefined) {
    if (!patch.holder.trim()) return fail('Le nom affiché ne peut pas être vide.');
    patch = { ...patch, holder: patch.holder.trim().toUpperCase().slice(0, 26) };
  }
  if (patch.monthlyLimit !== undefined && (!Number.isSafeInteger(patch.monthlyLimit) || patch.monthlyLimit <= 0)) return fail('Le plafond doit être supérieur à 0 €.');
  if (patch.accountId !== undefined && !getAccount(state, patch.accountId)) return fail('Compte introuvable.');
  let next: BankState = { ...state, cards: state.cards.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
  if (patch.frozen !== undefined && patch.frozen !== card.frozen)
    next = notify(next, { kind: 'card', title: patch.frozen ? 'Carte gelée' : 'Carte dégelée', body: `« ${card.label} » ${patch.frozen ? 'refusera tout paiement jusqu’au dégel.' : 'accepte de nouveau les paiements simulés.'}` }, now);
  if (patch.active !== undefined && patch.active !== card.active)
    next = notify(next, { kind: 'card', title: patch.active ? 'Carte activée' : 'Carte désactivée', body: `« ${card.label} » a été ${patch.active ? 'activée' : 'désactivée'}.` }, now);
  return ok(next);
}

export function deleteCard(state: BankState, id: string): Result {
  if (!state.cards.some((c) => c.id === id)) return fail('Carte introuvable.');
  return ok({ ...state, cards: state.cards.filter((c) => c.id !== id) });
}

/* ------------------------------------------------------------------ */
/* Beneficiaries                                                        */
/* ------------------------------------------------------------------ */

export function saveBeneficiary(state: BankState, p: { id?: string; name: string; bank?: string; email?: string; color: string }, now = new Date()): Result {
  const name = p.name.trim();
  if (name.length < 2) return fail('Le nom du bénéficiaire doit contenir au moins 2 caractères.');
  if (name.length > 40) return fail('Le nom est limité à 40 caractères.');
  if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) return fail('Adresse email invalide.');
  if (p.id) {
    if (!state.beneficiaries.some((b) => b.id === p.id)) return fail('Bénéficiaire introuvable.');
    return ok({
      ...state,
      beneficiaries: state.beneficiaries.map((b) => (b.id === p.id ? { ...b, name, bank: p.bank?.trim() || b.bank, email: p.email?.trim() || undefined, color: p.color } : b)),
    });
  }
  if (state.beneficiaries.some((b) => b.name.toLowerCase() === name.toLowerCase())) return fail('Un bénéficiaire porte déjà ce nom.');
  const ben: Beneficiary = { id: uid('ben'), name, bank: p.bank?.trim() || 'Autre banque', email: p.email?.trim() || undefined, iban: demoIban(), color: p.color, createdAt: now.toISOString() };
  return ok({ ...state, beneficiaries: [...state.beneficiaries, ben] }, { beneficiaryId: ben.id });
}

export function deleteBeneficiary(state: BankState, id: string): Result {
  if (!state.beneficiaries.some((b) => b.id === id)) return fail('Bénéficiaire introuvable.');
  return ok({ ...state, beneficiaries: state.beneficiaries.filter((b) => b.id !== id) });
}

export function toggleFavorite(state: BankState, id: string): Result {
  return ok({ ...state, beneficiaries: state.beneficiaries.map((b) => (b.id === id ? { ...b, favorite: !b.favorite } : b)) });
}

/* ------------------------------------------------------------------ */
/* Money requests                                                       */
/* ------------------------------------------------------------------ */

export function createRequest(state: BankState, p: { accountId: string; from: string; amount: Cents; note?: string }, now = new Date()): Result {
  const err = validateAmount(p.amount);
  if (err) return fail(err);
  if (!p.from.trim()) return fail('Indiquez à qui vous demandez de l’argent.');
  if (!getAccount(state, p.accountId)) return fail('Compte introuvable.');
  const id = uid('req');
  const req: MoneyRequest = {
    id,
    accountId: p.accountId,
    from: p.from.trim().slice(0, 40),
    amount: p.amount,
    note: p.note?.trim() || undefined,
    createdAt: now.toISOString(),
    status: 'open',
    link: `velora.demo/r/${id.slice(-8)}`,
  };
  let next: BankState = { ...state, requests: [req, ...state.requests] };
  next = notify(next, { kind: 'request', title: 'Demande d’argent créée', body: `${formatMoney(p.amount)} demandés à ${req.from}.`, link: '/virements' }, now);
  return ok(next, { requestId: id });
}

export function settleRequest(state: BankState, id: string, now = new Date()): Result {
  const req = state.requests.find((r) => r.id === id);
  if (!req) return fail('Demande introuvable.');
  if (req.status !== 'open') return fail('Cette demande n’est plus en attente.');
  const acc = getAccount(state, req.accountId) ?? getAccount(state, state.primaryAccountId);
  if (!acc) return fail('Compte introuvable.');
  const tx = makeTx({ accountId: acc.id, type: 'transfer_in', amount: req.amount, description: `Demande payée par ${req.from}`, counterparty: req.from, category: 'income', note: req.note }, now);
  let next: BankState = {
    ...state,
    transactions: [...state.transactions, tx],
    requests: state.requests.map((r) => (r.id === id ? { ...r, status: 'paid' as const } : r)),
  };
  next = notify(next, { kind: 'request', title: 'Demande réglée', body: `${req.from} vous a envoyé ${formatMoney(req.amount)}.`, link: `/historique?tx=${tx.id}` }, now);
  return ok(next, { txId: tx.id });
}

export function cancelRequest(state: BankState, id: string): Result {
  const req = state.requests.find((r) => r.id === id);
  if (!req || req.status !== 'open') return fail('Cette demande ne peut pas être annulée.');
  return ok({ ...state, requests: state.requests.map((r) => (r.id === id ? { ...r, status: 'cancelled' as const } : r)) });
}

/* ------------------------------------------------------------------ */
/* Budget & goals                                                       */
/* ------------------------------------------------------------------ */

export function setBudget(state: BankState, budget: Budget, now = new Date()): Result {
  if (budget.monthly < 0) return fail('Budget invalide.');
  // Changing limits resets this month's alert keys so a lowered budget can alert again.
  const key = monthKey(now);
  const next: BankState = { ...state, budget, alertsSent: state.alertsSent.filter((k) => !k.startsWith(key)) };
  return ok(checkBudgets(next, now));
}

export function saveGoal(state: BankState, p: { id?: string; name: string; target: Cents; accountId: string; deadline?: string }, now = new Date()): Result {
  if (!p.name.trim()) return fail('Donnez un nom à l’objectif.');
  if (!Number.isSafeInteger(p.target) || p.target <= 0) return fail('L’objectif doit être supérieur à 0 €.');
  if (!getAccount(state, p.accountId)) return fail('Compte introuvable.');
  if (p.id) {
    return ok({ ...state, goals: state.goals.map((g) => (g.id === p.id ? { ...g, name: p.name.trim(), target: p.target, accountId: p.accountId, deadline: p.deadline || undefined } : g)) });
  }
  const goal: SavingsGoal = { id: uid('goal'), name: p.name.trim(), target: p.target, accountId: p.accountId, deadline: p.deadline || undefined, createdAt: now.toISOString() };
  return ok({ ...state, goals: [...state.goals, goal] });
}

export function deleteGoal(state: BankState, id: string): Result {
  return ok({ ...state, goals: state.goals.filter((g) => g.id !== id) });
}

/* ------------------------------------------------------------------ */
/* Virements reçus automatiques                                        */
/* ------------------------------------------------------------------ */

export function setAutoTransfers(state: BankState, enabled: boolean, now = new Date()): Result {
  const current = state.autoTransfers;
  if (enabled && current?.enabled) return ok(state);
  return ok({ ...state, autoTransfers: { enabled, lastSlot: slotOf(now.getTime()), accountId: current?.accountId } });
}

/** Crédite chaque créneau de 30 min écoulé depuis le dernier passage (même montant que la notification). */
export function applyAutoTransfers(state: BankState, now = new Date()): BankState {
  const at = state.autoTransfers;
  if (!at?.enabled) return state;
  const target = slotOf(now.getTime());
  if (target <= at.lastSlot) return state;
  const acc = (at.accountId && getAccount(state, at.accountId)) || getAccount(state, state.primaryAccountId);
  if (!acc) return state;
  const from = Math.max(at.lastSlot + 1, target - 2000); // au plus ~6 semaines de rattrapage
  let next: BankState = state;
  const txs: Transaction[] = [];
  for (let slot = from; slot <= target; slot++) {
    const t = autoTransferFor(slot);
    const date = new Date(t.date);
    const tx = makeTx({ accountId: acc.id, type: 'transfer_in', amount: t.amount, description: `Virement de ${t.sender}`, counterparty: t.sender, category: 'income' }, date);
    txs.push(tx);
    if (target - slot < 10) next = notify(next, { kind: 'transfer', title: 'Virement reçu', body: `${formatMoney(t.amount)} de ${t.sender}.`, link: `/historique?tx=${tx.id}` }, date);
  }
  return { ...next, transactions: [...next.transactions, ...txs], autoTransfers: { ...at, lastSlot: target } };
}

/**
 * Initial demonstration data. Generated deterministically from a fixed seed,
 * relative to the first launch date, so charts always cover the last 12 months.
 * Opening balances are computed so that the final total is exactly 4 850,75 €.
 */
import { MERCHANT_MAP } from './catalog';
import { checkBudgets } from './engine';
import { demoAccountNumber, demoIban } from './ids';
import type { Account, AppNotification, BankState, Beneficiary, Card, Category, Cents, Transaction, TxType } from './types';


export const STATE_VERSION = 3;

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED_TARGETS = {
  main: 3_120_45,
  savings: 1_500_00,
  travel: 230_30,
} as const; // total 4 850,75 €

/** Opening balance targeted for the main account, 12 months ago. */
const MAIN_OPENING_TARGET = 950_00;

export function createInitialState(now = new Date()): BankState {
  // Two deterministic passes: the second calibrates the salary so the history starts at a realistic balance
  // whatever the day of first launch, while the final balance stays exactly on target.
  const first = buildState(now, 0);
  const open = first.state.transactions.find((t) => t.id === 'tx_seed_open_acc_main')!.amount;
  const delta = Math.round((open - MAIN_OPENING_TARGET) / Math.max(1, first.salaries));
  // Budget alerts reflect the seeded month from the very first launch.
  return checkBudgets(buildState(now, delta).state, now);
}

function buildState(now: Date, salaryDelta: Cents): { state: BankState; salaries: number } {
  let salaries = 0;
  const rnd = mulberry32(48_507_5);
  const between = (min: number, max: number) => Math.round((min + rnd() * (max - min)) * 100);
  let n = 0;
  const txs: Transaction[] = [];
  const ref = () => `SIM-${(1_000_000 + n).toString(36).toUpperCase()}`;

  const accounts: Account[] = [
    { id: 'acc_main', name: 'Compte courant', kind: 'current', color: '#5B4BFF', createdAt: '', iban: demoIban(rnd), number: demoAccountNumber(rnd) },
    { id: 'acc_savings', name: 'Coussin de sécurité', kind: 'savings', color: '#0E9F8E', createdAt: '', iban: demoIban(rnd), number: demoAccountNumber(rnd) },
    { id: 'acc_travel', name: 'Voyage à Lisbonne', kind: 'vault', color: '#E0803A', createdAt: '', iban: demoIban(rnd), number: demoAccountNumber(rnd) },
  ];

  const start = new Date(now.getFullYear(), now.getMonth() - 12, 1, 9, 0, 0);
  accounts.forEach((a) => (a.createdAt = start.toISOString()));

  const add = (
    accountId: string,
    date: Date,
    amount: Cents,
    type: TxType,
    category: Category,
    counterparty: string,
    description: string,
    extra: Partial<Transaction> = {},
  ) => {
    if (date.getTime() > now.getTime()) return;
    n++;
    txs.push({
      id: `tx_seed_${n}`,
      accountId,
      type,
      amount,
      date: date.toISOString(),
      description,
      counterparty,
      category,
      status: 'completed',
      reference: ref(),
      origin: 'seed',
      ...extra,
    });
  };

  const atDay = (y: number, m: number, d: number, h = 10, min = 0) => {
    const dim = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(d, dim), h, min);
  };
  const merchantTx = (key: string, date: Date, amount: Cents, cardId?: string) => {
    const m = MERCHANT_MAP[key];
    add('acc_main', date, -amount, cardId ? 'card' : 'debit', m.category, m.name, cardId ? 'Paiement carte' : 'Prélèvement', { merchant: key, cardId });
  };

  const beneficiaries: Beneficiary[] = [
    { id: 'ben_lea', name: 'Léa Marchand', bank: 'Banque fictive Horizon', iban: demoIban(rnd), email: 'lea.marchand@exemple.demo', color: '#C2499B', createdAt: start.toISOString(), favorite: true },
    { id: 'ben_hugo', name: 'Hugo Bernard', bank: 'Banque fictive Azur', iban: demoIban(rnd), color: '#3A7BE0', createdAt: start.toISOString(), favorite: true },
    { id: 'ben_ines', name: 'Inès Lambert', bank: 'Velora (simulation)', iban: demoIban(rnd), email: 'ines.l@exemple.demo', color: '#0E9F8E', createdAt: start.toISOString() },
    { id: 'ben_coloc', name: 'Colocation Rue Verte', bank: 'Banque fictive Nord', iban: demoIban(rnd), color: '#E0803A', createdAt: start.toISOString() },
    { id: 'ben_sam', name: 'Samuel Okafor', bank: 'Banque fictive Delta', iban: demoIban(rnd), color: '#6B5BD2', createdAt: start.toISOString() },
  ];

  const cards: Card[] = [
    { id: 'card_main', accountId: 'acc_main', label: 'Carte Signature', holder: 'CAMILLE ROSIER', design: 'obsidian', color: '#0B0B12', last4: '4821', expiry: '09/29', active: true, frozen: false, monthlyLimit: 2_500_00, createdAt: start.toISOString(), virtual: false },
    { id: 'card_online', accountId: 'acc_main', label: 'Achats en ligne', holder: 'CAMILLE ROSIER', design: 'aurora', color: '#5B4BFF', last4: '0317', expiry: '03/28', active: true, frozen: false, monthlyLimit: 400_00, createdAt: start.toISOString(), virtual: true },
  ];

  // 13 months of activity (12 full months + current month up to "now").
  for (let i = 0; i <= 12; i++) {
    const y = start.getFullYear();
    const m = start.getMonth() + i;
    const isCurrent = i === 12;

    const salaryDate = atDay(y, m, 1, 7, 30);
    if (salaryDate <= now) salaries++;
    add('acc_main', salaryDate, between(2010, 2060) + salaryDelta, 'income', 'income', 'Studio Halden', 'Salaire', { merchant: 'halden' });
    merchantTx('tilleuls', atDay(y, m, 3, 8), 890_00);
    merchantTx('voltaire', atDay(y, m, 5, 8), between(46, 72));
    merchantTx('onde', atDay(y, m, 6, 8), 29_99);
    merchantTx('streamly', atDay(y, m, 8, 6), 13_49, 'card_online');
    merchantTx('pulse', atDay(y, m, 12, 6), 10_99, 'card_online');
    merchantTx('fitlab', atDay(y, m, 15, 6), 29_90);
    merchantTx('pass', atDay(y, m, 2, 9), 86_40, 'card_main');

    const groceries = 4 + Math.floor(rnd() * 3);
    for (let g = 0; g < groceries; g++) merchantTx('nuvo', atDay(y, m, 3 + Math.floor(rnd() * 26), 18, Math.floor(rnd() * 59)), between(22, 88), 'card_main');
    const restos = 3 + Math.floor(rnd() * 4);
    for (let r = 0; r < restos; r++) {
      const k = ['orbite', 'ardoise', 'sakura'][Math.floor(rnd() * 3)];
      merchantTx(k, atDay(y, m, 2 + Math.floor(rnd() * 27), 12 + Math.floor(rnd() * 9), Math.floor(rnd() * 59)), k === 'orbite' ? between(4, 14) : between(16, 58), 'card_main');
    }
    const shopping = 1 + Math.floor(rnd() * 3);
    for (let s = 0; s < shopping; s++) {
      const k = ['atelier', 'lumen', 'pixel'][Math.floor(rnd() * 3)];
      merchantTx(k, atDay(y, m, 4 + Math.floor(rnd() * 24), 15, Math.floor(rnd() * 59)), between(19, 160), k === 'pixel' ? 'card_online' : 'card_main');
    }
    const leisure = 1 + Math.floor(rnd() * 2);
    for (let l = 0; l < leisure; l++) {
      const k = ['lumiere', 'galerie', 'livres'][Math.floor(rnd() * 3)];
      merchantTx(k, atDay(y, m, 6 + Math.floor(rnd() * 22), 20, Math.floor(rnd() * 59)), between(9, 42), 'card_main');
    }
    if (rnd() < 0.6) merchantTx(rnd() < 0.5 ? 'lune' : 'velib', atDay(y, m, 9 + Math.floor(rnd() * 18), 23, 10), between(6, 32), 'card_main');

    // Internal savings plan.
    const sDate = atDay(y, m, 2, 9, 15);
    add('acc_main', sDate, -150_00, 'transfer_out', 'transfers', 'Coussin de sécurité', 'Virement vers Coussin de sécurité', { groupId: `grp_s_${i}` });
    add('acc_savings', sDate, 150_00, 'transfer_in', 'transfers', 'Compte courant', 'Virement depuis Compte courant', { groupId: `grp_s_${i}` });
    const tDate = atDay(y, m, 2, 9, 20);
    add('acc_main', tDate, -25_00, 'transfer_out', 'transfers', 'Voyage à Lisbonne', 'Virement vers Voyage à Lisbonne', { groupId: `grp_t_${i}` });
    add('acc_travel', tDate, 25_00, 'transfer_in', 'transfers', 'Compte courant', 'Virement depuis Compte courant', { groupId: `grp_t_${i}` });

    if (m % 3 === 2) add('acc_savings', atDay(y, m, 28, 2), between(4, 9), 'income', 'income', 'Velora', 'Intérêts simulés');
    if (rnd() < 0.45) {
      const b = beneficiaries[Math.floor(rnd() * beneficiaries.length)];
      add('acc_main', atDay(y, m, 10 + Math.floor(rnd() * 15), 19), -between(15, 120), 'transfer_out', 'transfers', b.name, `Virement à ${b.name}`, { beneficiaryId: b.id });
    }
    if (!isCurrent && m % 4 === 1) add('acc_main', atDay(y, m, 20, 14), between(30, 140), 'income', 'income', 'Atelier Nord', 'Remboursement', { merchant: 'atelier' });
    // Vault spending: occasional travel bookings.
    if (i === 5) add('acc_travel', atDay(y, m, 14, 11), -180_00, 'card', 'leisure', 'Galerie Sable', 'Paiement carte', { merchant: 'galerie' });
    // Savings withdrawal once (unexpected expense).
    if (i === 7) {
      const d = atDay(y, m, 18, 10);
      add('acc_savings', d, -600_00, 'transfer_out', 'transfers', 'Compte courant', 'Virement vers Compte courant', { groupId: 'grp_x' });
      add('acc_main', d, 600_00, 'transfer_in', 'transfers', 'Coussin de sécurité', 'Virement depuis Coussin de sécurité', { groupId: 'grp_x' });
    }
  }

  // Two very recent pending card payments.
  const recent = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600_000);
  add('acc_main', recent(3), -23_80, 'card', 'restaurants', 'Komorebi Ramen', 'Paiement carte', { merchant: 'sakura', cardId: 'card_main', status: 'pending' });
  add('acc_main', recent(20), -64_90, 'card', 'shopping', 'Pixel & Co', 'Paiement carte', { merchant: 'pixel', cardId: 'card_online', status: 'pending' });

  // Opening balances, so that final balances match the targets exactly.
  const targets: Record<string, Cents> = { acc_main: SEED_TARGETS.main, acc_savings: SEED_TARGETS.savings, acc_travel: SEED_TARGETS.travel };
  for (const acc of accounts) {
    const sum = txs.filter((t) => t.accountId === acc.id).reduce((s, t) => s + t.amount, 0);
    n++;
    txs.push({
      id: `tx_seed_open_${acc.id}`,
      accountId: acc.id,
      type: 'adjustment',
      amount: targets[acc.id] - sum,
      date: new Date(start.getTime() - 86_400_000).toISOString(),
      description: 'Solde d’ouverture',
      counterparty: 'Velora',
      category: 'other',
      status: 'completed',
      reference: ref(),
      origin: 'seed',
    });
  }

  txs.sort((a, b) => a.date.localeCompare(b.date));

  const notifications: AppNotification[] = [
    { id: 'ntf_welcome', kind: 'system', title: 'Bienvenue sur Velora', body: 'Cette application est une simulation : tout l’argent affiché est fictif. Explorez librement.', date: now.toISOString(), read: false },
    { id: 'ntf_pending', kind: 'spending', title: 'Nouvelle transaction', body: '23,80 € chez Komorebi Ramen — en attente de validation.', date: recent(3).toISOString(), read: false, link: '/historique' },
    { id: 'ntf_salary', kind: 'deposit', title: 'Salaire reçu', body: 'Votre salaire fictif de Studio Halden a été crédité.', date: atDay(now.getFullYear(), now.getMonth(), 1, 7, 30).toISOString(), read: true, link: '/historique' },
  ];

  const state: BankState = {
    version: STATE_VERSION,
    profile: {
      firstName: 'Camille',
      lastName: 'Rosier',
      email: 'camille.rosier@exemple.demo',
      birthDate: '1994-04-17',
      phone: '+33 6 00 00 00 00',
      city: 'Lyon',
      memberSince: start.toISOString(),
    },
    settings: {
      theme: 'light',
      language: 'fr',
      currency: 'EUR',
      hideBalances: false,
      allowOverdraft: false,
      overdraftLimit: 300_00,
      notifications: { deposit: true, transfer: true, spending: true, budget: true, card: true },
      reduceMotion: false,
    },
    accounts,
    primaryAccountId: 'acc_main',
    cards,
    beneficiaries,
    transactions: txs,
    requests: [],
    goals: [
      { id: 'goal_lisbon', name: 'Voyage à Lisbonne', target: 1_200_00, accountId: 'acc_travel', createdAt: start.toISOString() },
      { id: 'goal_safety', name: 'Trois mois de dépenses', target: 6_000_00, accountId: 'acc_savings', createdAt: start.toISOString() },
    ],
    budget: { monthly: 1_900_00, categories: { restaurants: 220_00, shopping: 300_00, leisure: 120_00 } },
    notifications,
    alertsSent: [],
  };
  return { state, salaries };
}

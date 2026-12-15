/**
 * Domain model of the Velora simulation.
 * All amounts are stored as integer cents (EUR) to avoid floating-point drift.
 */

export type Cents = number;

export type CurrencyCode = 'EUR' | 'USD' | 'GBP' | 'CHF';

export type Category =
  | 'shopping'
  | 'restaurants'
  | 'transport'
  | 'subscriptions'
  | 'housing'
  | 'leisure'
  | 'income'
  | 'transfers'
  | 'other';

export type TxType =
  | 'deposit' // fictitious top-up
  | 'withdrawal' // fictitious cash-out
  | 'transfer_out'
  | 'transfer_in'
  | 'card' // card payment
  | 'income' // salary, refunds...
  | 'debit' // direct debit (rent, utilities)
  | 'adjustment'; // manual balance edit / opening balance

export type TxStatus = 'completed' | 'pending' | 'cancelled';

export interface Transaction {
  id: string;
  accountId: string;
  type: TxType;
  /** Signed amount in cents: negative = money leaving the account. */
  amount: Cents;
  date: string; // ISO
  description: string;
  counterparty: string;
  merchant?: string; // key into merchant catalogue
  category: Category;
  status: TxStatus;
  reference: string;
  note?: string;
  cardId?: string;
  beneficiaryId?: string;
  /** Shared by the two legs of an internal transfer. */
  groupId?: string;
  /** 'seed' = demo history (locked), 'user' = created during the simulation. */
  origin: 'seed' | 'user';
}

export type AccountKind = 'current' | 'savings' | 'vault';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  color: string; // accent hex
  createdAt: string;
  iban: string; // demonstration value, intentionally invalid
  number: string; // fictitious account identifier
  archived?: boolean;
}

export type CardDesign = 'obsidian' | 'aurora' | 'pearl' | 'graphite' | 'solid';

export interface Card {
  id: string;
  accountId: string;
  label: string; // e.g. "Carte principale"
  holder: string; // name printed on the card
  design: CardDesign;
  color: string; // used by the 'solid' design and as tint
  last4: string;
  expiry: string; // MM/YY
  active: boolean;
  frozen: boolean;
  monthlyLimit: Cents;
  createdAt: string;
  virtual: boolean;
}

export interface Beneficiary {
  id: string;
  name: string;
  iban: string; // demonstration
  bank: string;
  email?: string;
  color: string;
  createdAt: string;
  favorite?: boolean;
}

export interface MoneyRequest {
  id: string;
  accountId: string;
  from: string;
  amount: Cents;
  note?: string;
  createdAt: string;
  status: 'open' | 'paid' | 'cancelled';
  link: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  target: Cents;
  accountId: string;
  deadline?: string;
  createdAt: string;
}

export type NotificationKind = 'deposit' | 'withdrawal' | 'transfer' | 'spending' | 'budget' | 'card' | 'request' | 'system';

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  date: string;
  read: boolean;
  link?: string;
}

export interface Profile {
  firstName: string;
  lastName: string;
  email: string;
  birthDate: string;
  phone: string;
  city: string;
  avatar?: string; // data URL
  memberSince: string;
}

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  language: 'fr' | 'en';
  currency: CurrencyCode;
  hideBalances: boolean;
  allowOverdraft: boolean;
  overdraftLimit: Cents;
  notifications: Record<'deposit' | 'transfer' | 'spending' | 'budget' | 'card', boolean>;
  reduceMotion: boolean;
}

export interface Budget {
  monthly: Cents; // 0 = not set
  categories: Partial<Record<Category, Cents>>;
}

export interface BankState {
  version: number;
  profile: Profile;
  settings: Settings;
  accounts: Account[];
  primaryAccountId: string;
  cards: Card[];
  beneficiaries: Beneficiary[];
  transactions: Transaction[];
  requests: MoneyRequest[];
  goals: SavingsGoal[];
  budget: Budget;
  notifications: AppNotification[];
  /** Keys of budget alerts already sent ("2026-12:global:80"). */
  alertsSent: string[];
  /** Virements reçus automatiques (toutes les 30 min). */
  autoTransfers?: { enabled: boolean; lastSlot: number; accountId?: string };
}

export type Result<T = BankState> = { ok: true; state: T; info?: Record<string, unknown> } | { ok: false; error: string };

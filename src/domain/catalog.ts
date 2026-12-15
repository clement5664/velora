import type { Category } from './types';

export interface CategoryMeta {
  key: Category;
  label: string;
  color: string;
}

/** Category palette: muted, distinguishable, works on light & dark surfaces. */
export const CATEGORIES: CategoryMeta[] = [
  // Fixed order = validated categorical slot order (colour follows the category, never its rank).
  { key: 'housing', label: 'Logement', color: '#257de0' },
  { key: 'restaurants', label: 'Restaurants', color: '#f47230' },
  { key: 'transport', label: 'Transport', color: '#00b894' },
  { key: 'leisure', label: 'Loisirs', color: '#f2a600' },
  { key: 'subscriptions', label: 'Abonnements', color: '#ee7fac' },
  { key: 'income', label: 'Revenus', color: '#008a17' },
  { key: 'shopping', label: 'Shopping', color: '#6a4ce2' },
  { key: 'transfers', label: 'Transferts', color: '#7a7f8e' },
  { key: 'other', label: 'Autres', color: '#a3a09a' },
];

export const CATEGORY_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<Category, CategoryMeta>;

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.key !== 'income');

export interface Merchant {
  key: string;
  name: string;
  category: Category;
  color: string;
  /** Icon key, resolved in the UI layer (see components/MerchantIcon). */
  icon: string;
}

/** Entirely fictitious merchants. */
export const MERCHANTS: Merchant[] = [
  { key: 'nuvo', name: 'Nuvo Marché', category: 'shopping', color: '#2EA36B', icon: 'basket' },
  { key: 'atelier', name: 'Atelier Nord', category: 'shopping', color: '#1C1C24', icon: 'shirt' },
  { key: 'lumen', name: 'Maison Lumen', category: 'shopping', color: '#C9A227', icon: 'lamp' },
  { key: 'pixel', name: 'Pixel & Co', category: 'shopping', color: '#5B4BFF', icon: 'laptop' },
  { key: 'orbite', name: 'Café Orbite', category: 'restaurants', color: '#8A5A3B', icon: 'coffee' },
  { key: 'ardoise', name: 'Bistrot Ardoise', category: 'restaurants', color: '#E0803A', icon: 'utensils' },
  { key: 'sakura', name: 'Komorebi Ramen', category: 'restaurants', color: '#D9465F', icon: 'soup' },
  { key: 'pass', name: 'Pass Mobilité', category: 'transport', color: '#1F9BB4', icon: 'train' },
  { key: 'lune', name: 'Taxi Lune', category: 'transport', color: '#22232B', icon: 'car' },
  { key: 'velib', name: 'Roue Libre', category: 'transport', color: '#3FA34D', icon: 'bike' },
  { key: 'streamly', name: 'Streamly', category: 'subscriptions', color: '#D23C3C', icon: 'tv' },
  { key: 'pulse', name: 'Pulse Musique', category: 'subscriptions', color: '#1DB97A', icon: 'music' },
  { key: 'fitlab', name: 'FitLab', category: 'subscriptions', color: '#F25C2A', icon: 'dumbbell' },
  { key: 'cloudy', name: 'Nimbus Cloud', category: 'subscriptions', color: '#3A7BE0', icon: 'cloud' },
  { key: 'tilleuls', name: 'SCI Les Tilleuls', category: 'housing', color: '#3A7BE0', icon: 'home' },
  { key: 'voltaire', name: 'Voltaire Énergie', category: 'housing', color: '#E6B422', icon: 'zap' },
  { key: 'onde', name: 'Onde Télécom', category: 'housing', color: '#6B5BD2', icon: 'wifi' },
  { key: 'lumiere', name: 'Ciné Prisme', category: 'leisure', color: '#B83280', icon: 'film' },
  { key: 'galerie', name: 'Galerie Sable', category: 'leisure', color: '#B08968', icon: 'ticket' },
  { key: 'livres', name: 'Librairie Plume', category: 'leisure', color: '#2F6F5E', icon: 'book' },
  { key: 'halden', name: 'Studio Halden', category: 'income', color: '#18A058', icon: 'briefcase' },
];

export const MERCHANT_MAP = Object.fromEntries(MERCHANTS.map((m) => [m.key, m])) as Record<string, Merchant>;

export const ACCOUNT_COLORS = ['#5B4BFF', '#0E9F8E', '#E0803A', '#C2499B', '#3A7BE0', '#1C1C24'];

export const CARD_COLORS = ['#5B4BFF', '#0B0B12', '#0E9F8E', '#B4553A', '#3A7BE0', '#8E6CF0', '#C2499B', '#6B7280'];

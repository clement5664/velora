/**
 * Virements reçus automatiques : un virement toutes les 30 minutes, entre 15 € et 300 €.
 * Le montant et l'émetteur de chaque créneau sont dérivés du numéro de créneau, si bien que
 * l'appli (qui crédite le compte) et le script de notification (GitHub Actions) tombent
 * toujours sur les mêmes valeurs sans se parler. Module autonome : aucun import.
 */

export const SLOT_MS = 30 * 60 * 1000;
export const MIN_AMOUNT = 1500; // centimes
export const MAX_AMOUNT = 30000;

/** Clé publique VAPID (la clé privée n'existe que dans les secrets GitHub). */
export const VAPID_PUBLIC_KEY = 'BHqRGZYevJmrZxMvwd5j6OMXbEurM8-TX5EXbD9e_D38w7mzipEuwEgaZ4Qx9sc09pcbgp8annsFvt0erAoyHNo';

export const SENDERS = [
  'Lucas Bernard',
  'Emma Petit',
  'Hugo Lefèvre',
  'Chloé Moreau',
  'Nathan Girard',
  'Léa Fontaine',
  'Théo Mercier',
  'Manon Chevalier',
  'Studio Lumen',
  'Atelier Brume',
  'Maison Calade',
  'Agence Pivot',
];

export function slotOf(time: number): number {
  return Math.floor(time / SLOT_MS);
}

function rand(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface AutoTransfer {
  slot: number;
  amount: number; // centimes
  sender: string;
  date: number; // ms
}

export function autoTransferFor(slot: number): AutoTransfer {
  const r = rand(slot);
  const amount = MIN_AMOUNT + Math.floor(r() * (MAX_AMOUNT - MIN_AMOUNT + 1));
  const sender = SENDERS[Math.floor(r() * SENDERS.length)];
  return { slot, amount, sender, date: slot * SLOT_MS };
}

export function formatEuros(cents: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

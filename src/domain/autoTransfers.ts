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
];

/** Marques inventées pour les paiements de collaboration. */
export const COLLAB_BRANDS = ['Studio Lumen', 'Atelier Brume', 'Maison Calade', 'Agence Pivot', 'Maison Orée', 'Lunéo Studio'];

/** Part des créneaux qui sont des paiements de collaboration. */
const COLLAB_SHARE = 1 / 3;

export function slotOf(time: number): number {
  return Math.floor(time / SLOT_MS);
}

function rand(seed: number): () => number {
  // Mélange du numéro de créneau (finaliseur murmur3) : créneaux voisins → tirages indépendants.
  let a = seed >>> 0;
  a = Math.imul(a ^ (a >>> 16), 0x85ebca6b);
  a = Math.imul(a ^ (a >>> 13), 0xc2b2ae35);
  a = (a ^ (a >>> 16)) >>> 0;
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
  kind: 'transfer' | 'collab';
  amount: number; // centimes
  sender: string;
  date: number; // ms
}

export function autoTransferFor(slot: number): AutoTransfer {
  const r = rand(slot);
  const amount = MIN_AMOUNT + Math.floor(r() * (MAX_AMOUNT - MIN_AMOUNT + 1));
  const personIndex = r();
  const kind = r() < COLLAB_SHARE ? 'collab' : 'transfer';
  const sender = kind === 'collab' ? COLLAB_BRANDS[Math.floor(r() * COLLAB_BRANDS.length)] : SENDERS[Math.floor(personIndex * SENDERS.length)];
  return { slot, kind, amount, sender, date: slot * SLOT_MS };
}

/** Texte commun à la notification du téléphone et à celle de l'appli. */
export function describe(t: AutoTransfer) {
  return t.kind === 'collab'
    ? { title: 'Paiement de collaboration', body: `+${formatEuros(t.amount)} de ${t.sender}`, label: `Collaboration ${t.sender}` }
    : { title: 'Virement reçu', body: `+${formatEuros(t.amount)} de ${t.sender}`, label: `Virement de ${t.sender}` };
}

export function formatEuros(cents: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

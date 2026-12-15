let counter = 0;

export function uid(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}${rand}`;
}

export function reference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `SIM-${s}`;
}

function digits(n: number, rnd: () => number = Math.random) {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(rnd() * 10);
  return s;
}

/**
 * Demonstration IBAN. Deliberately invalid:
 *  - check digits "00" are never valid (ISO 13616 allows 02–98),
 *  - letters "VELO" where the French bank code must be numeric,
 *  - "DEMO" marker inside the BBAN.
 */
export function demoIban(rnd: () => number = Math.random): string {
  return `FR00 VELO DEMO ${digits(4, rnd)} ${digits(4, rnd)} ${digits(4, rnd)} 000`;
}

/** Demonstration BIC: "XX" is not an ISO country code. */
export const DEMO_BIC = 'VELOXX00DEMO';
export const BANK_NAME = 'Velora';
export const BANK_LEGAL = 'Velora — banque de simulation (fictive)';

export function demoAccountNumber(rnd: () => number = Math.random): string {
  return `VLR-DEMO-${digits(4, rnd)}-${digits(2, rnd)}`;
}

export function demoLast4(rnd: () => number = Math.random): string {
  return digits(4, rnd);
}

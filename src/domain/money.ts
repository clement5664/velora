import type { Cents, CurrencyCode } from './types';

/** Fixed, fictitious display rates (1 EUR = x). Not market data. */
export const RATES: Record<CurrencyCode, number> = {
  EUR: 1,
  USD: 1.08,
  GBP: 0.85,
  CHF: 0.94,
};

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'USD', label: 'Dollar US', symbol: '$' },
  { code: 'GBP', label: 'Livre sterling', symbol: '£' },
  { code: 'CHF', label: 'Franc suisse', symbol: 'CHF' },
];

export function convert(cents: Cents, currency: CurrencyCode): number {
  return (cents / 100) * RATES[currency];
}

const formatters = new Map<string, Intl.NumberFormat>();
function fmt(currency: CurrencyCode, opts: { decimals?: boolean; sign?: boolean; compact?: boolean }) {
  const key = `${currency}-${opts.decimals}-${opts.sign}-${opts.compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency,
      minimumFractionDigits: opts.compact ? 0 : opts.decimals === false ? 0 : 2,
      maximumFractionDigits: opts.compact ? 1 : opts.decimals === false ? 0 : 2,
      signDisplay: opts.sign ? 'exceptZero' : 'auto',
      notation: opts.compact ? 'compact' : 'standard',
    });
    formatters.set(key, f);
  }
  return f;
}

/** Format EUR cents in the requested display currency. */
export function formatMoney(
  cents: Cents,
  currency: CurrencyCode = 'EUR',
  opts: { decimals?: boolean; sign?: boolean; compact?: boolean } = {},
): string {
  // Intl uses narrow no-break spaces; normalise to regular no-break space for consistent rendering.
  return fmt(currency, opts).format(convert(cents, currency)).replace(/ /g, ' ');
}

/** Splits a formatted amount into integer / decimal / symbol parts for typographic display. */
export function moneyParts(cents: Cents, currency: CurrencyCode = 'EUR') {
  const parts = fmt(currency, {}).formatToParts(convert(cents, currency));
  let integer = '';
  let fraction = '';
  let symbol = '';
  let minus = '';
  for (const p of parts) {
    if (p.type === 'integer' || p.type === 'group') integer += p.type === 'group' ? ' ' : p.value;
    else if (p.type === 'fraction') fraction = p.value;
    else if (p.type === 'currency') symbol = p.value;
    else if (p.type === 'minusSign') minus = '−';
  }
  return { minus, integer, fraction, symbol };
}

/**
 * Parses a user-typed amount ("1 234,5", "1234.50", "12") into cents.
 * Returns null for anything invalid. Rounds to the cent, never more than 2 decimals accepted.
 */
export function parseAmount(input: string): Cents | null {
  const cleaned = input.replace(/[\s  €]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [int, dec = ''] = cleaned.split('.');
  const cents = Number(int) * 100 + Number((dec + '00').slice(0, 2));
  if (!Number.isFinite(cents) || !Number.isSafeInteger(cents)) return null;
  return cents;
}

/** Converts a display-currency amount typed by the user back into EUR cents. */
export function toEurCents(displayCents: Cents, currency: CurrencyCode): Cents {
  return Math.round(displayCents / RATES[currency]);
}

export const MAX_OPERATION: Cents = 1_000_000_00; // 1 000 000 € per simulated operation

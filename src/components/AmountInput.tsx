import { motion } from 'framer-motion';
import { formatMoney, parseAmount } from '../domain/money';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';

/** Sanitises keystrokes into a French-formatted decimal string ("1234,5"). */
export function sanitizeAmount(raw: string) {
  let v = raw.replace(/\./g, ',').replace(/[^\d,]/g, '');
  const i = v.indexOf(',');
  if (i !== -1) v = v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, '').slice(0, 2);
  v = v.replace(/^0+(?=\d)/, '');
  if (v.startsWith(',')) v = '0' + v;
  return v.slice(0, 10);
}

export function AmountInput({
  value,
  onChange,
  error,
  quick,
  autoFocus = true,
  label = 'Montant',
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  quick?: number[];
  autoFocus?: boolean;
  label?: string;
}) {
  const currency = useBank((s) => s.settings.currency);
  const cents = parseAmount(value);
  const len = value.length;
  const size = len > 8 ? 'text-[38px]' : len > 6 ? 'text-[46px]' : 'text-[54px]';
  return (
    <div>
      <label className="block text-center text-[13px] font-medium text-ink-3" htmlFor="amount-input">
        {label}
      </label>
      <motion.div animate={error ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }} className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          id="amount-input"
          data-autofocus={autoFocus || undefined}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(sanitizeAmount(e.target.value))}
          className={cn('tnum w-full min-w-0 bg-transparent text-center font-semibold tracking-[-0.04em] outline-none placeholder:text-ink-3/50', size, error ? 'text-negative' : 'text-ink')}
          style={{ maxWidth: `${Math.max(1, len || 1) * 0.62 + 0.2}em` }}
          aria-invalid={!!error}
        />
        <span className={cn('font-semibold tracking-[-0.03em] text-ink-3', size === 'text-[54px]' ? 'text-[34px]' : 'text-[28px]')}>€</span>
      </motion.div>
      <div className="mt-1 min-h-[20px] text-center text-[12.5px]">
        {error ? <span className="text-negative">{error}</span> : currency !== 'EUR' && cents ? <span className="text-ink-3">≈ {formatMoney(cents, currency)} (taux indicatif)</span> : null}
      </div>
      {quick && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {quick.map((q) => {
            const active = cents === q * 100;
            return (
              <motion.button
                key={q}
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => onChange(String(q))}
                className={cn('tnum h-9 rounded-full border px-3.5 text-[13.5px] font-medium transition-colors', active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line-strong text-ink-2 hover:bg-surface-2 hover:text-ink')}
              >
                {q.toLocaleString('fr-FR')} €
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}

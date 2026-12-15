import { animate, motion, useMotionValue, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { forwardRef, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { formatMoney, moneyParts } from '../../domain/money';
import type { Cents } from '../../domain/types';
import { cn, haptic } from '../../lib/format';
import { useBank } from '../../store/bank';

/* ------------------------------------------------------------------ */
/* Button                                                               */
/* ------------------------------------------------------------------ */

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'outline';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-ink text-bg hover:opacity-90 shadow-xs',
  accent: 'bg-accent text-white hover:bg-accent-ink shadow-[0_6px_20px_-8px_var(--accent)]',
  secondary: 'bg-surface-2 text-ink hover:bg-surface-3',
  outline: 'bg-surface text-ink border border-line-strong hover:bg-surface-2',
  ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2',
  danger: 'bg-negative-soft text-negative hover:bg-negative hover:text-white',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] rounded-[10px] gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-5 text-[15px] rounded-2xl gap-2',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  full?: boolean;
  children?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, full, className, children, disabled, onClick, type = 'button', ...rest },
  ref,
) {
  return (
    <motion.button
      ref={ref}
      type={type}
      whileTap={disabled || loading ? undefined : { scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 600, damping: 30 }}
      disabled={disabled || loading}
      onClick={(e) => {
        haptic();
        onClick?.(e);
      }}
      className={cn(
        'relative inline-flex select-none items-center justify-center font-medium tracking-[-0.01em] whitespace-nowrap transition-[background-color,color,opacity,box-shadow] duration-200 disabled:opacity-45',
        variants[variant],
        sizes[size],
        full && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </motion.button>
  );
});

export function IconButton({ label, className, children, onClick, badge, ...rest }: Omit<HTMLMotionProps<'button'>, 'children'> & { label: string; children: ReactNode; badge?: number }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.92 }}
      onClick={(e) => {
        haptic();
        onClick?.(e);
      }}
      className={cn('relative grid size-10 place-items-center rounded-xl text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink', className)}
      {...rest}
    >
      {children}
      {!!badge && (
        <span className="absolute top-1.5 right-1.5 grid min-w-4 h-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold text-white ring-2 ring-bg tnum">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Surfaces                                                             */
/* ------------------------------------------------------------------ */

export function Card({ className, children, ...rest }: HTMLMotionProps<'div'>) {
  return (
    <motion.div className={cn('rounded-[22px] border border-line bg-surface shadow-card', className)} {...rest}>
      {children}
    </motion.div>
  );
}

export function SectionTitle({ title, action, subtitle, className }: { title: string; subtitle?: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-3 flex items-end justify-between gap-3', className)}>
      <div>
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[13px] text-ink-3">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function TextLink({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className="text-[13px] font-medium text-accent-ink transition-opacity hover:opacity-70">
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Money                                                                */
/* ------------------------------------------------------------------ */

const MASK = '••••';

/** Formatted amount that respects the display currency and privacy mode. */
export function Money({ cents, sign, className, compact, forceShow }: { cents: Cents; sign?: boolean; className?: string; compact?: boolean; forceShow?: boolean }) {
  const currency = useBank((s) => s.settings.currency);
  const hidden = useBank((s) => s.settings.hideBalances) && !forceShow;
  return <span className={cn('tnum', className)}>{hidden ? `${MASK} ${currency === 'EUR' ? '€' : currency}` : formatMoney(cents, currency, { sign, compact })}</span>;
}

/** Large animated balance with typographic split between units and cents. */
export function BigMoney({ cents, className, decimalsClass }: { cents: Cents; className?: string; decimalsClass?: string }) {
  const currency = useBank((s) => s.settings.currency);
  const hidden = useBank((s) => s.settings.hideBalances);
  const reduce = useReducedMotion();
  const mv = useMotionValue(cents);
  const [shown, setShown] = useState(cents);
  const first = useRef(true);

  useEffect(() => {
    if (first.current || reduce) {
      first.current = false;
      mv.set(cents);
      setShown(cents);
      return;
    }
    const controls = animate(mv, cents, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [cents, mv, reduce]);

  const p = moneyParts(shown, currency);
  const symbolFirst = currency !== 'EUR' && currency !== 'CHF';
  if (hidden)
    return (
      <span className={cn('tnum inline-flex items-baseline', className)} aria-label="Solde masqué">
        <span className="tracking-[0.08em]">••••••</span>
        <span className={cn('ml-2', decimalsClass)}>{p.symbol}</span>
      </span>
    );
  return (
    <span className={cn('tnum inline-flex items-baseline whitespace-nowrap', className)} aria-label={formatMoney(cents, currency)}>
      {p.minus}
      {symbolFirst && <span className={cn('mr-1', decimalsClass)}>{p.symbol}</span>}
      {p.integer}
      <span className={decimalsClass}>,{p.fraction}</span>
      {!symbolFirst && <span className={cn('ml-1.5', decimalsClass)}>{p.symbol}</span>}
    </span>
  );
}

export function Delta({ cents, pct, className }: { cents: Cents; pct?: number; className?: string }) {
  const up = cents >= 0;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tnum', up ? 'bg-positive-soft text-positive' : 'bg-negative-soft text-negative', className)}>
      <svg viewBox="0 0 10 10" className={cn('size-2.5', !up && 'rotate-180')}>
        <path d="M5 1.5 9 7.5H1z" fill="currentColor" />
      </svg>
      <Money cents={Math.abs(cents)} />
      {pct !== undefined && Number.isFinite(pct) && <span className="opacity-70">· {Math.abs(pct).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %</span>}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                        */
/* ------------------------------------------------------------------ */

export function Field({ label, hint, error, children, htmlFor, className }: { label?: string; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={htmlFor} className="block text-[13px] font-medium text-ink-2">
          {label}
        </label>
      )}
      {children}
      {error ? <p className="text-[12.5px] text-negative">{error}</p> : hint ? <p className="text-[12.5px] text-ink-3">{hint}</p> : null}
    </div>
  );
}

const inputBase =
  'w-full rounded-xl border border-line-strong bg-surface px-3.5 text-base sm:text-[15px] text-ink placeholder:text-ink-3 transition-[border-color,box-shadow] outline-none focus:border-accent focus:shadow-[0_0_0_4px_var(--accent-soft)]';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { leading?: ReactNode; trailing?: ReactNode }>(function Input(
  { className, leading, trailing, ...rest },
  ref,
) {
  if (leading || trailing)
    return (
      <div className="relative">
        {leading && <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3">{leading}</span>}
        <input ref={ref} className={cn(inputBase, 'h-11', leading && 'pl-10', trailing && 'pr-10', className)} {...rest} />
        {trailing && <span className="absolute top-1/2 right-2 -translate-y-1/2">{trailing}</span>}
      </div>
    );
  return <input ref={ref} className={cn(inputBase, 'h-11', className)} {...rest} />;
});

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputBase, 'min-h-[84px] resize-none py-2.5', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cn(inputBase, 'h-11 appearance-none pr-9', className)} {...rest}>
        {children}
      </select>
      <svg className="pointer-events-none absolute top-1/2 right-3.5 size-3 -translate-y-1/2 text-ink-3" viewBox="0 0 12 12" fill="none">
        <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptic();
        onChange(!checked);
      }}
      className={cn('relative h-[26px] w-[44px] shrink-0 rounded-full transition-colors duration-300 disabled:opacity-40', checked ? 'bg-accent' : 'bg-surface-3')}
    >
      <motion.span
        layout
        transition={{ type: 'spring', stiffness: 700, damping: 35 }}
        className={cn('absolute top-[3px] size-5 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.25)]', checked ? 'right-[3px]' : 'left-[3px]')}
      />
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md', className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; size?: 'sm' | 'md'; className?: string }) {
  const id = useId();
  return (
    <div role="tablist" className={cn('inline-flex rounded-xl bg-surface-2 p-1', className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative z-0 flex-1 rounded-[9px] font-medium whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-[13px]',
              active ? 'text-ink' : 'text-ink-3 hover:text-ink-2',
            )}
          >
            {active && <motion.span layoutId={`seg-${id}`} className="absolute inset-0 -z-10 rounded-[9px] bg-surface shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:bg-surface-3" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ active, onClick, children, color }: { active?: boolean; onClick?: () => void; children: ReactNode; color?: string }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium whitespace-nowrap transition-colors',
        active ? 'border-ink bg-ink text-bg' : 'border-line-strong bg-surface text-ink-2 hover:text-ink',
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      {children}
    </motion.button>
  );
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'positive' | 'negative' | 'warning' | 'accent'; children: ReactNode; className?: string }) {
  const tones = {
    neutral: 'bg-surface-2 text-ink-2',
    positive: 'bg-positive-soft text-positive',
    negative: 'bg-negative-soft text-negative',
    warning: 'bg-warning-soft text-warning',
    accent: 'bg-accent-soft text-accent-ink',
  };
  return <span className={cn('inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-[11.5px] font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>;
}

export function Progress({ value, color, className, warn = true }: { value: number; color?: string; className?: string; warn?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  const c = warn && value >= 1 ? 'var(--negative)' : warn && value >= 0.8 ? 'var(--warning)' : color ?? 'var(--accent)';
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-surface-2', className)}>
      <motion.div className="h-full rounded-full" style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${v * 100}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-surface-2 text-ink-3">{icon}</div>
      <p className="text-[15px] font-semibold">{title}</p>
      {body && <p className="mt-1 max-w-xs text-[13.5px] text-ink-3">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn('relative overflow-hidden rounded-lg bg-surface-2', className)}>
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/40 to-transparent dark:via-white/5" />
    </div>
  );
}

export function SimBadge({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-warning/25 bg-warning-soft px-2.5 py-1 text-[10px] font-semibold tracking-[0.04em] text-warning uppercase', className)}>
      <span className="size-1.5 rounded-full bg-warning" />
      Simulation — argent fictif
    </span>
  );
}

/** Animated success check, drawn stroke by stroke. */
export function SuccessMark({ tone = 'positive' }: { tone?: 'positive' | 'accent' }) {
  const color = tone === 'positive' ? 'var(--positive)' : 'var(--accent)';
  return (
    <div className="relative grid size-20 place-items-center">
      <motion.span className="absolute inset-0 rounded-full" style={{ background: color, opacity: 0.12 }} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.25, 1], opacity: [0, 0.2, 0.12] }} transition={{ duration: 0.7 }} />
      <motion.svg viewBox="0 0 52 52" className="size-16" initial="hidden" animate="visible">
        <motion.circle cx="26" cy="26" r="24" fill="none" stroke={color} strokeWidth="2.5" variants={{ hidden: { pathLength: 0 }, visible: { pathLength: 1, transition: { duration: 0.5, ease: 'easeOut' } } }} />
        <motion.path
          d="M15 27l7 7 15-16"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          variants={{ hidden: { pathLength: 0 }, visible: { pathLength: 1, transition: { delay: 0.35, duration: 0.35, ease: 'easeOut' } } }}
        />
      </motion.svg>
    </div>
  );
}

export function Row({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-3 text-[14px]', className)}>
      <span className="shrink-0 text-ink-3">{label}</span>
      <span className="min-w-0 text-right font-medium break-words">{children}</span>
    </div>
  );
}

/** Discreet marker that the app is a demonstration product. */
export function DemoTag({ className }: { className?: string }) {
  return <span className={cn('inline-flex h-[18px] items-center rounded-full border border-line-strong px-1.5 text-[10px] font-medium tracking-normal text-ink-3 normal-case align-middle', className)}>Démo</span>;
}

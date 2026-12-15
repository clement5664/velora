import { motion } from 'framer-motion';
import { Power, Snowflake } from 'lucide-react';
import type { Card, CardDesign } from '../domain/types';
import { cn } from '../lib/format';

export const CARD_DESIGNS: { key: CardDesign; label: string }[] = [
  { key: 'obsidian', label: 'Obsidienne' },
  { key: 'aurora', label: 'Aurore' },
  { key: 'pearl', label: 'Nacre' },
  { key: 'graphite', label: 'Graphite' },
  { key: 'solid', label: 'Couleur' },
];

export function cardBackground(design: CardDesign, color: string): React.CSSProperties {
  switch (design) {
    case 'obsidian':
      return {
        background: `radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, ${color} 38%, transparent) 0%, transparent 55%), radial-gradient(90% 80% at 0% 100%, rgba(255,255,255,0.06), transparent 60%), linear-gradient(145deg, #17171f 0%, #0a0a0f 100%)`,
      };
    case 'aurora':
      return {
        background: `radial-gradient(80% 120% at 0% 0%, color-mix(in srgb, ${color} 90%, white) 0%, transparent 60%), radial-gradient(90% 110% at 100% 100%, #1d1a5c 0%, transparent 70%), linear-gradient(135deg, ${color} 0%, #2a1f8f 100%)`,
      };
    case 'pearl':
      return {
        background: `radial-gradient(90% 120% at 100% 0%, color-mix(in srgb, ${color} 18%, white) 0%, transparent 60%), radial-gradient(70% 90% at 0% 100%, #f1e9df 0%, transparent 70%), linear-gradient(135deg, #fbfaf7 0%, #e9e7e1 100%)`,
      };
    case 'graphite':
      return {
        background: `repeating-linear-gradient(115deg, rgba(255,255,255,0.025) 0 2px, transparent 2px 6px), linear-gradient(160deg, #4a4b52 0%, #26272c 60%, #1b1c20 100%)`,
      };
    case 'solid':
      return {
        background: `radial-gradient(120% 100% at 100% 0%, rgba(255,255,255,0.22), transparent 55%), linear-gradient(145deg, ${color} 0%, color-mix(in srgb, ${color} 70%, black) 100%)`,
      };
  }
}

interface Props {
  card: Pick<Card, 'label' | 'holder' | 'design' | 'color' | 'last4' | 'expiry' | 'virtual' | 'active' | 'frozen'>;
  revealed?: boolean;
  className?: string;
  interactive?: boolean;
}

/** Realistic-looking card visual. Never displays a usable PAN or CVV. */
export function BankCard({ card, revealed, className, interactive }: Props) {
  const light = card.design === 'pearl';
  const fg = light ? 'text-[#14141c]' : 'text-white';
  const sub = light ? 'text-[#14141c]/55' : 'text-white/60';
  return (
    <motion.div
      whileHover={interactive ? { y: -4, rotateX: 4, rotateY: -4 } : undefined}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      style={{ ...cardBackground(card.design, card.color), transformPerspective: 900 }}
      className={cn(
        'relative aspect-[1.586] w-full overflow-hidden rounded-[18px] p-[6.5%] select-none',
        'shadow-[0_1px_1px_rgba(0,0,0,0.08),0_18px_40px_-18px_rgba(10,10,30,0.55)]',
        light && 'ring-1 ring-black/5',
        !card.active && 'grayscale-[0.9]',
        className,
      )}
    >
      {/* Sheen */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,rgba(255,255,255,0.12)_48%,transparent_60%)]" />
      <div className={cn('relative flex h-full flex-col justify-between', fg)}>
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-1.5">
            <svg viewBox="0 0 32 32" className="size-[1.35em]" aria-hidden>
              <path d="M8 9.5 16 23.5l8-14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="24.5" cy="9.5" r="2.6" fill={light ? card.color : 'white'} opacity={light ? 1 : 0.85} />
            </svg>
            <span className="text-[clamp(13px,4.6cqw,17px)] font-semibold tracking-[-0.04em]">velora</span>
          </div>
          <div className="text-right">
            <div className={cn('text-[clamp(8px,2.4cqw,10px)] font-semibold tracking-[0.14em] uppercase', sub)}>{card.virtual ? 'Virtuelle' : 'Physique'}</div>
            <div className={cn('mt-0.5 text-[clamp(7px,2cqw,9px)] font-medium tracking-[0.12em] uppercase', sub)}>Simulation</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!card.virtual && (
            <svg viewBox="0 0 40 30" className="h-auto w-[13%] shrink-0" aria-hidden>
              <rect x="0.5" y="0.5" width="39" height="29" rx="6" fill={light ? '#d8c9a3' : '#e6d3a4'} stroke="rgba(0,0,0,0.15)" />
              <path d="M0 10h13M0 20h13M27 10h13M27 20h13M13 0v30M27 0v30M13 15h14" stroke="rgba(0,0,0,0.22)" strokeWidth="1" fill="none" />
            </svg>
          )}
          <span className={cn('text-[clamp(8px,2.4cqw,10px)] font-medium tracking-[0.1em] uppercase', sub)}>{card.label}</span>
        </div>

        <div>
          <div className="tnum font-mono text-[clamp(13px,5cqw,19px)] tracking-[0.14em]">
            {revealed ? `DEMO 0000 0000 ${card.last4}` : `•••• •••• •••• ${card.last4}`}
          </div>
          <div className="mt-[3%] flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className={cn('text-[clamp(7px,2cqw,9px)] tracking-[0.14em] uppercase', sub)}>Titulaire</div>
              <div className="truncate text-[clamp(10px,3.2cqw,13px)] font-medium tracking-[0.06em]">{card.holder || 'NOM PRÉNOM'}</div>
            </div>
            <div className="shrink-0">
              <div className={cn('text-[clamp(7px,2cqw,9px)] tracking-[0.14em] uppercase', sub)}>Expire</div>
              <div className="tnum text-[clamp(10px,3.2cqw,13px)] font-medium">{card.expiry}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className={cn('rounded-md border px-1.5 py-0.5 text-[clamp(8px,2.4cqw,10px)] font-bold tracking-[0.16em]', light ? 'border-black/20' : 'border-white/35')}>DEMO</div>
            </div>
          </div>
        </div>
      </div>

      {(card.frozen || !card.active) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute inset-0 grid place-items-center bg-white/25 backdrop-blur-[6px] dark:bg-black/25"
        >
          <div className="flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-1.5 text-[13px] font-medium text-white backdrop-blur">
            {card.frozen ? <Snowflake className="size-4" /> : <Power className="size-4" />}
            {card.frozen ? 'Carte gelée' : 'Carte désactivée'}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

/** Wrapper that enables container-query font sizing (cqw units). */
export function CardFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('[container-type:inline-size]', className)}>{children}</div>;
}

import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  Bike,
  BookOpen,
  Briefcase,
  Car,
  Cloud,
  Coffee,
  CreditCard,
  Dumbbell,
  Film,
  Home,
  Lamp,
  Laptop,
  Music,
  Shirt,
  ShoppingBasket,
  SlidersHorizontal,
  Soup,
  Ticket,
  Train,
  Tv,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { CATEGORY_MAP, MERCHANT_MAP } from '../domain/catalog';
import type { Category, Transaction } from '../domain/types';
import { cn, initials } from '../lib/format';

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" className="fill-ink" />
        <path d="M9.2 10.2 16 22.6l6.8-12.4" fill="none" className="stroke-bg" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="22.8" cy="10.2" r="2.3" fill="var(--accent)" />
      </svg>
      {!compact && <span className="text-[19px] font-semibold tracking-[-0.04em]">velora</span>}
    </div>
  );
}

const MERCHANT_ICONS: Record<string, LucideIcon> = {
  basket: ShoppingBasket,
  shirt: Shirt,
  lamp: Lamp,
  laptop: Laptop,
  coffee: Coffee,
  utensils: Utensils,
  soup: Soup,
  train: Train,
  car: Car,
  bike: Bike,
  tv: Tv,
  music: Music,
  dumbbell: Dumbbell,
  cloud: Cloud,
  home: Home,
  zap: Zap,
  wifi: Wifi,
  film: Film,
  ticket: Ticket,
  book: BookOpen,
  briefcase: Briefcase,
};

export const CATEGORY_ICONS: Record<Category, LucideIcon> = {
  shopping: ShoppingBasket,
  restaurants: Utensils,
  transport: Train,
  subscriptions: Tv,
  housing: Home,
  leisure: Ticket,
  income: Briefcase,
  transfers: ArrowLeftRight,
  other: CreditCard,
};

export function MerchantIcon({ merchantKey, size = 40, className }: { merchantKey: string; size?: number; className?: string }) {
  const m = MERCHANT_MAP[merchantKey];
  const Icon = MERCHANT_ICONS[m?.icon ?? ''] ?? CreditCard;
  return (
    <div className={cn('grid shrink-0 place-items-center rounded-[13px] text-white', className)} style={{ width: size, height: size, background: m?.color ?? '#888' }}>
      <Icon style={{ width: size * 0.45, height: size * 0.45 }} strokeWidth={1.9} />
    </div>
  );
}

export function Avatar({ name, color, size = 40, src, className }: { name: string; color?: string; size?: number; src?: string; className?: string }) {
  if (src) return <img src={src} alt="" className={cn('shrink-0 rounded-full object-cover', className)} style={{ width: size, height: size }} />;
  return (
    <div
      className={cn('grid shrink-0 place-items-center rounded-full font-semibold', className)}
      style={{ width: size, height: size, fontSize: size * 0.36, background: `color-mix(in srgb, ${color ?? 'var(--accent)'} 14%, transparent)`, color: color ?? 'var(--accent)' }}
    >
      {initials(name)}
    </div>
  );
}

/** Visual for any transaction: merchant logo, counterpart avatar or operation glyph. */
export function TxIcon({ tx, size = 40 }: { tx: Transaction; size?: number }) {
  if (tx.merchant) return <MerchantIcon merchantKey={tx.merchant} size={size} />;
  let Icon: LucideIcon = CATEGORY_ICONS[tx.category];
  let tone = CATEGORY_MAP[tx.category].color;
  if (tx.type === 'deposit') (Icon = ArrowDownLeft), (tone = '#109a52');
  else if (tx.type === 'withdrawal') (Icon = Banknote), (tone = '#7a7f8e');
  else if (tx.type === 'adjustment') (Icon = SlidersHorizontal), (tone = '#7a7f8e');
  else if (tx.type === 'transfer_out' && !tx.groupId) return <Avatar name={tx.counterparty} size={size} color="#5B4BFF" />;
  else if (tx.type === 'transfer_in' && !tx.groupId) return <Avatar name={tx.counterparty} size={size} color="#109a52" />;
  else if (tx.type === 'transfer_out') Icon = ArrowUpRight;
  else if (tx.type === 'transfer_in') Icon = ArrowDownLeft;
  return (
    <div className="grid shrink-0 place-items-center rounded-[13px]" style={{ width: size, height: size, background: `color-mix(in srgb, ${tone} 13%, transparent)`, color: tone }}>
      <Icon style={{ width: size * 0.45, height: size * 0.45 }} strokeWidth={1.9} />
    </div>
  );
}

export function CategoryDot({ category, size = 8 }: { category: Category; size?: number }) {
  return <span className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: CATEGORY_MAP[category].color }} />;
}

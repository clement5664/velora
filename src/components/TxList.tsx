import { motion } from 'framer-motion';
import { Clock, Undo2 } from 'lucide-react';
import { CATEGORY_MAP } from '../domain/catalog';
import type { Transaction } from '../domain/types';
import { cn, dayLabel, shortDate, time } from '../lib/format';
import { useBank } from '../store/bank';
import { useUI } from '../store/ui';
import { TxIcon } from './brand';
import { Money } from './ui/primitives';

export function StatusTag({ tx }: { tx: Transaction }) {
  if (tx.status === 'pending')
    return (
      <span className="inline-flex items-center gap-1 text-warning">
        <Clock className="size-3" /> En attente
      </span>
    );
  if (tx.status === 'cancelled')
    return (
      <span className="inline-flex items-center gap-1 text-ink-3">
        <Undo2 className="size-3" /> Annulée
      </span>
    );
  return null;
}

export function TxRow({ tx, showDate = true, showAccount }: { tx: Transaction; showDate?: boolean; showAccount?: boolean }) {
  const open = useUI((s) => s.open);
  const account = useBank((s) => s.accounts.find((a) => a.id === tx.accountId));
  const positive = tx.amount > 0;
  const cancelled = tx.status === 'cancelled';
  return (
    <motion.button
      type="button"
      layout="position"
      onClick={() => open({ type: 'tx', id: tx.id })}
      whileTap={{ scale: 0.99 }}
      className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-surface-2"
    >
      <TxIcon tx={tx} />
      <div className="min-w-0 flex-1">
        <div className={cn('truncate text-[14.5px] font-medium tracking-[-0.01em]', cancelled && 'text-ink-3 line-through')}>{tx.counterparty}</div>
        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-ink-3">
          <span>{CATEGORY_MAP[tx.category].label}</span>
          <span className="opacity-50">·</span>
          <span>{showDate ? shortDate(tx.date) : time(tx.date)}</span>
          {showAccount && account && (
            <span className="hidden min-w-0 items-center gap-1.5 sm:flex">
              <span className="opacity-50">·</span>
              <span className="truncate">{account.name}</span>
            </span>
          )}
          {tx.status !== 'completed' && (
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="opacity-50">·</span>
              <StatusTag tx={tx} />
            </span>
          )}
        </div>
      </div>
      <Money cents={tx.amount} sign={positive} className={cn('shrink-0 text-[14.5px] font-medium', positive && !cancelled && 'text-positive', cancelled && 'text-ink-3 line-through')} />
    </motion.button>
  );
}

/** Transactions grouped by day, with the net total of each day. */
export function GroupedTxList({ txs, showAccount }: { txs: Transaction[]; showAccount?: boolean }) {
  const groups: { key: string; label: string; items: Transaction[]; net: number }[] = [];
  for (const t of txs) {
    const d = new Date(t.date);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) {
      g = { key, label: dayLabel(t.date), items: [], net: 0 };
      groups.push(g);
    }
    g.items.push(t);
    if (t.status !== 'cancelled') g.net += t.amount;
  }
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <section key={g.key}>
          <div className="mb-1 flex items-center justify-between px-0.5 text-[12.5px] font-medium text-ink-3">
            <span>{g.label}</span>
            <Money cents={g.net} sign className="text-ink-3" />
          </div>
          <div>
            {g.items.map((t) => (
              <TxRow key={t.id} tx={t} showDate={false} showAccount={showAccount} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

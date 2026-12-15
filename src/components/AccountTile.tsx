import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { balanceSeries } from '../domain/analytics';
import { balanceOf } from '../domain/engine';
import type { Account } from '../domain/types';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';
import { AccountGlyph } from '../flows/MoneyFlow';
import { Sparkline } from './Charts';
import { Money } from './ui/primitives';

export const KIND_LABEL: Record<Account['kind'], string> = {
  current: 'Compte courant',
  savings: 'Épargne',
  vault: 'Coffre-projet',
};

export function AccountTile({ account, className }: { account: Account; className?: string }) {
  const navigate = useNavigate();
  const transactions = useBank((s) => s.transactions);
  const primary = useBank((s) => s.primaryAccountId === account.id);
  const holder = useBank((s) => `${s.profile.firstName} ${s.profile.lastName}`);
  const balance = balanceOf({ transactions }, account.id);
  const series = useMemo(() => balanceSeries({ transactions, accounts: [account] } as never, 30, [account.id]), [transactions, account]);
  return (
    <motion.button
      type="button"
      onClick={() => navigate(`/comptes/${account.id}`)}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
      className={cn('group relative flex flex-col overflow-hidden rounded-[22px] border border-line bg-surface p-4 text-left shadow-card', className)}
    >
      <div className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-[0.10] blur-2xl transition-opacity group-hover:opacity-20" style={{ background: account.color }} />
      <div className="flex items-start justify-between gap-2">
        <AccountGlyph account={account} size={34} />
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-2">{primary ? 'Principal' : KIND_LABEL[account.kind]}</span>
      </div>
      <div className="mt-4 truncate text-[13.5px] font-medium text-ink-2">{account.name}</div>
      <Money cents={balance} className="mt-0.5 text-[21px] font-semibold tracking-[-0.025em]" />
      <div className="-mx-1 mt-2">
        <Sparkline data={series} color={account.color} height={34} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-ink-3">
        <span className="truncate">{holder}</span>
        <span className="shrink-0 font-mono">{account.number}</span>
      </div>
    </motion.button>
  );
}

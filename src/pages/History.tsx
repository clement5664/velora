import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, Search, SearchX, SlidersHorizontal } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CATEGORIES } from '../domain/catalog';
import type { Category, Transaction } from '../domain/types';
import { useBank } from '../store/bank';
import { useUI } from '../store/ui';
import { PageHeader } from '../components/Layout';
import { GroupedTxList, TxRow } from '../components/TxList';
import { Button, Card, Chip, EmptyState, Field, Input, Money, Segmented, Select } from '../components/ui/primitives';

type Direction = 'all' | 'in' | 'out';
type PeriodFilter = 'all' | '7' | '30' | 'month' | 'lastMonth' | '90' | 'custom';
type TypeFilter = 'all' | 'card' | 'transfer' | 'cash' | 'debit' | 'income' | 'adjustment';
type Sort = 'recent' | 'oldest' | 'amountDesc' | 'amountAsc';

const TYPE_MATCH: Record<Exclude<TypeFilter, 'all'>, (t: Transaction) => boolean> = {
  card: (t) => t.type === 'card',
  transfer: (t) => t.type === 'transfer_in' || t.type === 'transfer_out',
  cash: (t) => t.type === 'deposit' || t.type === 'withdrawal',
  debit: (t) => t.type === 'debit',
  income: (t) => t.type === 'income',
  adjustment: (t) => t.type === 'adjustment',
};

function periodRange(p: PeriodFilter, from: string, to: string, now = new Date()): [number, number] {
  const day = 86_400_000;
  const end = now.getTime() + day;
  switch (p) {
    case '7':
      return [now.getTime() - 7 * day, end];
    case '30':
      return [now.getTime() - 30 * day, end];
    case '90':
      return [now.getTime() - 90 * day, end];
    case 'month':
      return [new Date(now.getFullYear(), now.getMonth(), 1).getTime(), end];
    case 'lastMonth':
      return [new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), new Date(now.getFullYear(), now.getMonth(), 1).getTime()];
    case 'custom':
      return [from ? new Date(from + 'T00:00:00').getTime() : 0, to ? new Date(to + 'T23:59:59.999').getTime() : Infinity];
    default:
      return [0, Infinity];
  }
}

export function HistoryPage() {
  const state = useBank();
  const open = useUI((s) => s.open);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [direction, setDirection] = useState<Direction>('all');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [cats, setCats] = useState<Category[]>([]);
  const [type, setType] = useState<TypeFilter>('all');
  const [account, setAccount] = useState(params.get('account') ?? 'all');
  const [status, setStatus] = useState<'all' | 'completed' | 'pending' | 'cancelled'>('all');
  const [sort, setSort] = useState<Sort>('recent');
  const [showFilters, setShowFilters] = useState(!!params.get('account'));
  const [limit, setLimit] = useState(50);

  // Deep link: /historique?tx=<id> opens the transaction detail.
  useEffect(() => {
    const tx = params.get('tx');
    if (tx) {
      open({ type: 'tx', id: tx });
      params.delete('tx');
      setParams(params, { replace: true });
    }
  }, [params, setParams, open]);

  const filtered = useMemo(() => {
    const [start, end] = periodRange(period, from, to);
    const q = query.trim().toLowerCase();
    const list = state.transactions.filter((t) => {
      const time = new Date(t.date).getTime();
      if (time < start || time >= end) return false;
      if (direction === 'in' && t.amount <= 0) return false;
      if (direction === 'out' && t.amount >= 0) return false;
      if (cats.length && !cats.includes(t.category)) return false;
      if (type !== 'all' && !TYPE_MATCH[type](t)) return false;
      if (account !== 'all' && t.accountId !== account) return false;
      if (status !== 'all' && t.status !== status) return false;
      if (q) {
        const hay = `${t.counterparty} ${t.description} ${t.note ?? ''} ${t.reference} ${(Math.abs(t.amount) / 100).toFixed(2).replace('.', ',')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const cmp: Record<Sort, (a: Transaction, b: Transaction) => number> = {
      recent: (a, b) => b.date.localeCompare(a.date),
      oldest: (a, b) => a.date.localeCompare(b.date),
      amountDesc: (a, b) => Math.abs(b.amount) - Math.abs(a.amount),
      amountAsc: (a, b) => Math.abs(a.amount) - Math.abs(b.amount),
    };
    return list.sort(cmp[sort]);
  }, [state.transactions, query, direction, period, from, to, cats, type, account, status, sort]);

  useEffect(() => setLimit(50), [query, direction, period, from, to, cats, type, account, status, sort]);

  const totals = useMemo(() => {
    let inn = 0;
    let out = 0;
    for (const t of filtered) {
      if (t.status === 'cancelled') continue;
      if (t.amount > 0) inn += t.amount;
      else out += -t.amount;
    }
    return { inn, out };
  }, [filtered]);

  const activeFilters = (period !== 'all' ? 1 : 0) + cats.length + (type !== 'all' ? 1 : 0) + (account !== 'all' ? 1 : 0) + (status !== 'all' ? 1 : 0);
  const reset = () => {
    setQuery('');
    setDirection('all');
    setPeriod('all');
    setFrom('');
    setTo('');
    setCats([]);
    setType('all');
    setAccount('all');
    setStatus('all');
    setSort('recent');
  };

  const shown = filtered.slice(0, limit);
  const accounts = state.accounts;

  return (
    <div>
      <PageHeader title="Historique" subtitle={`${state.transactions.length} opérations simulées`} />

      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="flex-1">
            <Input leading={<Search className="size-4" />} placeholder="Rechercher un commerçant, un montant, une référence…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Rechercher" />
          </div>
          <div className="flex items-center gap-2">
            <Segmented<Direction>
              value={direction}
              onChange={setDirection}
              options={[
                { value: 'all', label: 'Tout' },
                { value: 'in', label: 'Entrées' },
                { value: 'out', label: 'Sorties' },
              ]}
            />
            <Button variant={showFilters || activeFilters ? 'primary' : 'secondary'} icon={<SlidersHorizontal className="size-4" />} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
              <span className="hidden sm:inline">Filtres</span>
              {activeFilters > 0 && <span className="tnum grid size-5 place-items-center rounded-full bg-accent text-[11px] text-white">{activeFilters}</span>}
            </Button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showFilters && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
              <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Période" htmlFor="f-period">
                  <Select id="f-period" value={period} onChange={(e) => setPeriod(e.target.value as PeriodFilter)}>
                    <option value="all">Toutes les dates</option>
                    <option value="7">7 derniers jours</option>
                    <option value="30">30 derniers jours</option>
                    <option value="month">Ce mois-ci</option>
                    <option value="lastMonth">Mois dernier</option>
                    <option value="90">3 derniers mois</option>
                    <option value="custom">Personnalisée…</option>
                  </Select>
                </Field>
                <Field label="Type d’opération" htmlFor="f-type">
                  <Select id="f-type" value={type} onChange={(e) => setType(e.target.value as TypeFilter)}>
                    <option value="all">Tous les types</option>
                    <option value="card">Paiements carte</option>
                    <option value="transfer">Virements</option>
                    <option value="cash">Dépôts et retraits</option>
                    <option value="debit">Prélèvements</option>
                    <option value="income">Revenus</option>
                    <option value="adjustment">Ajustements</option>
                  </Select>
                </Field>
                <Field label="Compte" htmlFor="f-acc">
                  <Select id="f-acc" value={account} onChange={(e) => setAccount(e.target.value)}>
                    <option value="all">Tous les comptes</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.archived ? ' (clôturé)' : ''}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Statut / tri" htmlFor="f-status">
                  <div className="flex gap-2">
                    <Select id="f-status" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
                      <option value="all">Tous</option>
                      <option value="completed">Effectuées</option>
                      <option value="pending">En attente</option>
                      <option value="cancelled">Annulées</option>
                    </Select>
                    <Select aria-label="Tri" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                      <option value="recent">Récentes</option>
                      <option value="oldest">Anciennes</option>
                      <option value="amountDesc">Montant ↓</option>
                      <option value="amountAsc">Montant ↑</option>
                    </Select>
                  </div>
                </Field>
                {period === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 sm:col-span-2">
                    <Field label="Du" htmlFor="f-from">
                      <Input id="f-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
                    </Field>
                    <Field label="Au" htmlFor="f-to">
                      <Input id="f-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
                    </Field>
                  </div>
                )}
                <div className="sm:col-span-2 lg:col-span-4">
                  <div className="mb-2 text-[13px] font-medium text-ink-2">Catégories</div>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((c) => (
                      <Chip key={c.key} color={c.color} active={cats.includes(c.key)} onClick={() => setCats((cs) => (cs.includes(c.key) ? cs.filter((x) => x !== c.key) : [...cs, c.key]))}>
                        {c.label}
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-medium">
              {filtered.length} opération{filtered.length > 1 ? 's' : ''}
            </span>
            <span className="text-ink-3">
              Entrées <Money cents={totals.inn} sign className="font-medium text-positive" />
            </span>
            <span className="text-ink-3">
              Sorties <Money cents={-totals.out} className="font-medium text-ink-2" />
            </span>
          </div>
          {(activeFilters > 0 || query || direction !== 'all' || sort !== 'recent') && (
            <button type="button" onClick={reset} className="flex items-center gap-1.5 font-medium text-accent-ink">
              <RotateCcw className="size-3.5" /> Réinitialiser
            </button>
          )}
        </div>
      </Card>

      <Card className="mt-6 p-4 sm:p-5">
        {filtered.length === 0 ? (
          <EmptyState icon={<SearchX className="size-6" />} title="Aucune opération trouvée" body="Essayez d’élargir la période ou de retirer des filtres." action={<Button variant="secondary" onClick={reset}>Réinitialiser les filtres</Button>} />
        ) : sort === 'recent' || sort === 'oldest' ? (
          <GroupedTxList txs={shown} showAccount={account === 'all'} />
        ) : (
          shown.map((t) => <TxRow key={t.id} tx={t} showAccount={account === 'all'} />)
        )}
        {filtered.length > limit && (
          <div className="mt-5 text-center">
            <Button variant="secondary" onClick={() => setLimit((l) => l + 50)}>
              Afficher plus ({filtered.length - limit} restantes)
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}

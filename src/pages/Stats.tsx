import { motion } from 'framer-motion';
import { ChartColumn, ChevronLeft, ChevronRight, Pencil, Plus, Table2, Target, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { balanceSeries, monthLabel, monthlyStats } from '../domain/analytics';
import { CATEGORY_MAP, EXPENSE_CATEGORIES } from '../domain/catalog';
import * as E from '../domain/engine';
import { balanceOf } from '../domain/engine';
import { formatMoney, parseAmount } from '../domain/money';
import type { Category, Cents, SavingsGoal } from '../domain/types';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';
import { toast, useUI } from '../store/ui';
import { sanitizeAmount } from '../components/AmountInput';
import { CategoryDot } from '../components/brand';
import { BalanceChart, CategoryDonut, EXPENSE_COLOR, INCOME_COLOR, IncomeExpenseChart } from '../components/Charts';
import { PageHeader } from '../components/Layout';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { Button, Card, EmptyState, Field, Input, Money, Progress, SectionTitle, Select } from '../components/ui/primitives';
import { fadeUp } from './Home';

function pctChange(cur: number, prev: number) {
  if (!prev) return null;
  return ((cur - prev) / Math.abs(prev)) * 100;
}

function Kpi({ label, value, prev, invert, suffix, isPercent }: { label: string; value: number; prev?: number; invert?: boolean; suffix?: string; isPercent?: boolean }) {
  const change = prev !== undefined ? (isPercent ? value - prev : pctChange(value, prev)) : null;
  const good = change === null ? null : invert ? change <= 0 : change >= 0;
  return (
    <Card className="p-4">
      <div className="text-[12.5px] font-medium text-ink-3">{label}</div>
      <div className="mt-1.5 text-[21px] font-semibold tracking-[-0.025em] sm:text-[23px]">{isPercent ? <span className="tnum">{value.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} %</span> : <Money cents={value} />}</div>
      {change !== null && Number.isFinite(change) && (
        <div className={cn('tnum mt-1 text-[12px] font-medium', good ? 'text-positive' : 'text-negative')}>
          {change >= 0 ? '+' : '−'}
          {Math.abs(change).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}
          {isPercent ? ' pts' : ' %'} <span className="font-normal text-ink-3">{suffix ?? 'vs mois préc.'}</span>
        </div>
      )}
    </Card>
  );
}

function BudgetEditor({ onClose }: { onClose: () => void }) {
  const budget = useBank((s) => s.budget);
  const run = useBank((s) => s.run);
  const toStr = (c?: Cents) => (c ? String(c / 100).replace('.', ',') : '');
  const [monthly, setMonthly] = useState(toStr(budget.monthly));
  const [cats, setCats] = useState<Record<string, string>>(Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.key, toStr(budget.categories[c.key])])));
  const save = () => {
    const m = monthly ? parseAmount(monthly) : 0;
    if (m === null) return toast({ tone: 'error', title: 'Budget mensuel invalide' });
    const categories: Partial<Record<Category, Cents>> = {};
    for (const [k, v] of Object.entries(cats)) {
      if (!v) continue;
      const c = parseAmount(v);
      if (c === null) return toast({ tone: 'error', title: `Plafond « ${CATEGORY_MAP[k as Category].label} » invalide` });
      if (c > 0) categories[k as Category] = c;
    }
    run((s) => E.setBudget(s, { monthly: m, categories }));
    toast({ tone: 'success', title: 'Budget enregistré', body: 'Vous serez alerté à 80 % et 100 % de chaque plafond.' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Budget et plafonds" subtitle="Laissez vide pour ne pas définir de plafond." footer={<Button full size="lg" onClick={save}>Enregistrer</Button>}>
      <div className="space-y-5">
        <Field label="Budget mensuel global" htmlFor="bm">
          <Input id="bm" data-autofocus inputMode="decimal" value={monthly} onChange={(e) => setMonthly(sanitizeAmount(e.target.value))} placeholder="Aucun" trailing={<span className="pr-2 text-ink-3">€</span>} />
        </Field>
        <div>
          <div className="mb-2 text-[13px] font-medium text-ink-2">Plafonds par catégorie</div>
          <div className="space-y-2">
            {EXPENSE_CATEGORIES.map((c) => (
              <div key={c.key} className="flex items-center gap-3">
                <span className="flex flex-1 items-center gap-2 text-[14px]">
                  <CategoryDot category={c.key} /> {c.label}
                </span>
                <div className="w-36">
                  <Input aria-label={`Plafond ${c.label}`} inputMode="decimal" value={cats[c.key]} onChange={(e) => setCats({ ...cats, [c.key]: sanitizeAmount(e.target.value) })} placeholder="—" className="h-10 text-right" trailing={<span className="pr-2 text-ink-3">€</span>} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function GoalEditor({ goal, onClose }: { goal?: SavingsGoal; onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const accounts = state.accounts.filter((a) => !a.archived);
  const [name, setName] = useState(goal?.name ?? '');
  const [target, setTarget] = useState(goal ? String(goal.target / 100).replace('.', ',') : '');
  const [accountId, setAccountId] = useState(goal?.accountId ?? accounts.find((a) => a.kind !== 'current')?.id ?? state.primaryAccountId);
  const [deadline, setDeadline] = useState(goal?.deadline ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = () => {
    const t = parseAmount(target);
    if (!t) return setError('Montant cible invalide.');
    const r = run((s) => E.saveGoal(s, { id: goal?.id, name, target: t, accountId, deadline }));
    if (!r.ok) return setError(r.error);
    toast({ tone: 'success', title: goal ? 'Objectif modifié' : 'Objectif créé' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={goal ? 'Modifier l’objectif' : 'Nouvel objectif d’épargne'} subtitle="La progression suit le solde du compte associé." footer={<Button full size="lg" onClick={save} disabled={!name.trim() || !target}>Enregistrer</Button>}>
      <div className="space-y-4">
        <Field label="Nom" htmlFor="gn" error={error}>
          <Input id="gn" data-autofocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Ex. Nouvel ordinateur" />
        </Field>
        <Field label="Montant cible" htmlFor="gt">
          <Input id="gt" inputMode="decimal" value={target} onChange={(e) => setTarget(sanitizeAmount(e.target.value))} trailing={<span className="pr-2 text-ink-3">€</span>} />
        </Field>
        <Field label="Compte associé" htmlFor="ga">
          <Select id="ga" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Échéance (facultatif)" htmlFor="gd">
          <Input id="gd" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

export function StatsPage() {
  const state = useBank();
  const run = useBank((s) => s.run);
  const open = useUI((s) => s.open);
  const location = useLocation();
  const [range, setRange] = useState<6 | 12>(12);
  const [tableView, setTableView] = useState(false);
  const months = useMemo(() => monthlyStats(state, 13), [state.transactions, state.accounts]); // eslint-disable-line
  const [selected, setSelected] = useState(months[months.length - 1].key);
  const [modal, setModal] = useState<{ type: 'budget' } | { type: 'goal'; goal?: SavingsGoal } | { type: 'deleteGoal'; goal: SavingsGoal } | null>(null);

  useEffect(() => {
    if (location.hash === '#objectifs') setTimeout(() => document.getElementById('objectifs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [location.hash]);

  const idx = Math.max(0, months.findIndex((m) => m.key === selected));
  const cur = months[idx];
  const prev = months[idx - 1];
  const chartData = months.slice(-range);
  const worth = useMemo(() => balanceSeries(state, 365), [state.transactions, state.accounts]); // eslint-disable-line
  const worthDiff = worth[worth.length - 1].balance - worth[0].balance;

  const catRows = EXPENSE_CATEGORIES.map((c) => ({ key: c.key, label: c.label, color: c.color, amount: cur.byCategory[c.key], prev: prev?.byCategory[c.key] ?? 0, limit: state.budget.categories[c.key] }))
    .filter((c) => c.amount > 0 || c.prev > 0 || c.limit)
    .sort((a, b) => b.amount - a.amount);
  const donutData = catRows.filter((c) => c.amount > 0);
  const savingsRate = cur.income > 0 ? (cur.net / cur.income) * 100 : 0;
  const prevRate = prev && prev.income > 0 ? (prev.net / prev.income) * 100 : undefined;
  const isCurrentMonth = idx === months.length - 1;

  return (
    <div>
      <PageHeader title="Statistiques" subtitle="Calculées à partir de vos opérations simulées" />
      <motion.div initial="initial" animate="animate" variants={{ animate: { transition: { staggerChildren: 0.05 } } }} className="space-y-6">
        {/* Month navigator + KPIs */}
        <motion.div variants={fadeUp} className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Mois précédent" disabled={idx === 0} onClick={() => setSelected(months[idx - 1].key)} className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-surface-2 disabled:opacity-30">
              <ChevronLeft className="size-[18px]" />
            </button>
            <div className="min-w-[150px] text-center text-[16px] font-semibold tracking-[-0.015em] capitalize">{monthLabel(cur.key, true)}</div>
            <button type="button" aria-label="Mois suivant" disabled={isCurrentMonth} onClick={() => setSelected(months[idx + 1].key)} className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-surface-2 disabled:opacity-30">
              <ChevronRight className="size-[18px]" />
            </button>
          </div>
          {isCurrentMonth && <span className="text-[12.5px] text-ink-3">Mois en cours</span>}
        </motion.div>

        <motion.div variants={fadeUp} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="Revenus" value={cur.income} prev={prev?.income} />
          <Kpi label="Dépenses" value={cur.expenses} prev={prev?.expenses} invert />
          <Kpi label="Solde net" value={cur.net} prev={prev?.net} />
          <Kpi label="Taux d’épargne" value={savingsRate} prev={prevRate} isPercent />
        </motion.div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="min-w-0 space-y-6">
            <motion.div variants={fadeUp}>
              <Card className="p-4 sm:p-5">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold">Revenus et dépenses</h2>
                    <div className="mt-1.5 flex items-center gap-4 text-[12.5px] text-ink-2">
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px]" style={{ background: INCOME_COLOR }} /> Revenus
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="size-2.5 rounded-[3px]" style={{ background: EXPENSE_COLOR }} /> Dépenses
                      </span>
                      <span className="hidden text-ink-3 sm:inline">Cliquez sur un mois pour le détailler</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Select aria-label="Période" value={range} onChange={(e) => setRange(Number(e.target.value) as 6 | 12)} className="h-9 text-[13px]">
                      <option value={6}>6 mois</option>
                      <option value={12}>12 mois</option>
                    </Select>
                    <button type="button" aria-label={tableView ? 'Afficher le graphique' : 'Afficher le tableau'} onClick={() => setTableView((t) => !t)} className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-surface-2">
                      {tableView ? <ChartColumn className="size-4" /> : <Table2 className="size-4" />}
                    </button>
                  </div>
                </div>
                {tableView ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[13px]">
                      <thead>
                        <tr className="text-left text-ink-3">
                          <th className="py-2 font-medium">Mois</th>
                          <th className="py-2 text-right font-medium">Revenus</th>
                          <th className="py-2 text-right font-medium">Dépenses</th>
                          <th className="py-2 text-right font-medium">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {chartData.map((m) => (
                          <tr key={m.key} className={cn('cursor-pointer hover:bg-surface-2', m.key === selected && 'font-semibold')} onClick={() => setSelected(m.key)}>
                            <td className="py-2 capitalize">{monthLabel(m.key, true)}</td>
                            <td className="py-2 text-right"><Money cents={m.income} /></td>
                            <td className="py-2 text-right"><Money cents={m.expenses} /></td>
                            <td className={cn('py-2 text-right', m.net >= 0 ? 'text-positive' : 'text-negative')}><Money cents={m.net} sign /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <IncomeExpenseChart data={chartData} selected={selected} onSelect={(k) => k && setSelected(k)} />
                )}
              </Card>
            </motion.div>

            <motion.div variants={fadeUp}>
              <Card className="p-4 sm:p-5">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-semibold">Évolution du patrimoine fictif</h2>
                    <p className="mt-0.5 text-[13px] text-ink-3">Tous comptes, sur 12 mois</p>
                  </div>
                  <Money cents={worthDiff} sign className={cn('text-[14px] font-semibold', worthDiff >= 0 ? 'text-positive' : 'text-negative')} />
                </div>
                <BalanceChart data={worth} days={365} height={200} />
              </Card>
            </motion.div>

            <motion.div variants={fadeUp} id="objectifs" className="scroll-mt-6">
              <Card className="p-4 sm:p-5">
                <SectionTitle title="Objectifs d’épargne" subtitle="Progression basée sur le solde du compte associé" action={<Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setModal({ type: 'goal' })}>Nouvel objectif</Button>} />
                {state.goals.length === 0 ? (
                  <EmptyState icon={<Target className="size-6" />} title="Aucun objectif" body="Fixez un montant cible et suivez votre progression." />
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {state.goals.map((g) => {
                      const acc = state.accounts.find((a) => a.id === g.accountId);
                      const bal = balanceOf(state, g.accountId);
                      const ratio = bal / g.target;
                      const left = Math.max(0, g.target - bal);
                      const monthsLeft = g.deadline ? Math.max(1, Math.ceil((new Date(g.deadline).getTime() - Date.now()) / (30.4 * 86_400_000))) : null;
                      return (
                        <div key={g.id} className="rounded-2xl border border-line p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-[14.5px] font-semibold">{g.name}</div>
                              <div className="truncate text-[12.5px] text-ink-3">{acc?.name}</div>
                            </div>
                            <div className="flex shrink-0">
                              <button type="button" aria-label="Modifier l’objectif" onClick={() => setModal({ type: 'goal', goal: g })} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink">
                                <Pencil className="size-3.5" />
                              </button>
                              <button type="button" aria-label="Supprimer l’objectif" onClick={() => setModal({ type: 'deleteGoal', goal: g })} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-negative">
                                <Trash2 className="size-3.5" />
                              </button>
                            </div>
                          </div>
                          <div className="mt-3 flex items-baseline gap-1.5">
                            <Money cents={bal} className="text-[20px] font-semibold tracking-[-0.025em]" />
                            <span className="text-[12.5px] text-ink-3">
                              / <Money cents={g.target} />
                            </span>
                          </div>
                          <Progress className="mt-2" value={ratio} color={acc?.color} warn={false} />
                          <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-ink-3">
                            <span>
                              {ratio >= 1 ? 'Objectif atteint' : monthsLeft ? `≈ ${formatMoney(Math.ceil(left / monthsLeft))} / mois jusqu’à l’échéance` : `Reste ${formatMoney(left)}`}
                            </span>
                            <button type="button" className="font-medium text-accent-ink" onClick={() => open({ type: 'transfer', to: { kind: 'account', id: g.accountId } })}>
                              Alimenter
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </motion.div>
          </div>

          <div className="space-y-6">
            <motion.div variants={fadeUp}>
              <Card className="p-4 sm:p-5">
                <SectionTitle title="Répartition des dépenses" subtitle={monthLabel(cur.key, true)} />
                {donutData.length === 0 ? (
                  <EmptyState icon={<ChartColumn className="size-6" />} title="Aucune dépense" body="Aucune dépense enregistrée sur ce mois." />
                ) : (
                  <>
                    <CategoryDonut data={donutData} total={cur.expenses} />
                    <div className="mt-5 space-y-1">
                      {catRows.map((c, i) => {
                        const delta = c.amount - c.prev;
                        return (
                          <div key={c.key} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5 text-[13.5px]">
                            <span className="tnum w-4 text-[11.5px] text-ink-3">{i + 1}</span>
                            <CategoryDot category={c.key} size={9} />
                            <span className="flex-1 truncate">{c.label}</span>
                            {prev && c.prev + c.amount > 0 && (
                              <span className={cn('tnum text-[11.5px]', Math.abs(delta) < 100 ? 'text-ink-3' : delta > 0 ? 'text-negative' : 'text-positive')} title="Écart avec le mois précédent">
                                {Math.abs(delta) < 100 ? '=' : `${delta > 0 ? '+' : '−'}${formatMoney(Math.abs(delta), state.settings.currency, { decimals: false })}`}
                              </span>
                            )}
                            <Money cents={c.amount} className="w-24 text-right font-medium" />
                          </div>
                        );
                      })}
                    </div>
                    {prev && <p className="mt-2 text-[11.5px] text-ink-3">Écarts par rapport à {monthLabel(prev.key, true)}.</p>}
                  </>
                )}
              </Card>
            </motion.div>

            <motion.div variants={fadeUp}>
              <Card className="p-4 sm:p-5">
                <SectionTitle title="Budget" subtitle={monthLabel(cur.key, true)} action={<Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => setModal({ type: 'budget' })}>Modifier</Button>} />
                {state.budget.monthly > 0 ? (
                  <div className="mb-5">
                    <div className="mb-1.5 flex items-baseline justify-between text-[13.5px]">
                      <span className="font-medium">Budget mensuel</span>
                      <span className="tnum text-ink-3">
                        <Money cents={cur.expenses} className="font-medium text-ink" /> / <Money cents={state.budget.monthly} />
                      </span>
                    </div>
                    <Progress value={cur.expenses / state.budget.monthly} />
                  </div>
                ) : (
                  <p className="mb-4 text-[13px] text-ink-3">Aucun budget global défini.</p>
                )}
                <div className="space-y-3.5">
                  {EXPENSE_CATEGORIES.filter((c) => state.budget.categories[c.key]).map((c) => {
                    const limit = state.budget.categories[c.key]!;
                    const spent = cur.byCategory[c.key];
                    return (
                      <div key={c.key}>
                        <div className="mb-1.5 flex items-center justify-between text-[13px]">
                          <span className="flex items-center gap-2">
                            <CategoryDot category={c.key} /> {c.label}
                          </span>
                          <span className="tnum text-ink-3">
                            <Money cents={spent} className="text-ink-2" /> / <Money cents={limit} />
                          </span>
                        </div>
                        <Progress value={spent / limit} color={c.color} />
                      </div>
                    );
                  })}
                  {Object.keys(state.budget.categories).length === 0 && <p className="text-[13px] text-ink-3">Aucun plafond par catégorie.</p>}
                </div>
              </Card>
            </motion.div>
          </div>
        </div>
      </motion.div>

      {modal?.type === 'budget' && <BudgetEditor onClose={() => setModal(null)} />}
      {modal?.type === 'goal' && <GoalEditor goal={modal.goal} onClose={() => setModal(null)} />}
      <ConfirmDialog
        open={modal?.type === 'deleteGoal'}
        onClose={() => setModal(null)}
        danger
        title="Supprimer l’objectif ?"
        confirmLabel="Supprimer"
        body="L’objectif sera supprimé. Le compte associé et son solde ne sont pas modifiés."
        onConfirm={() => {
          if (modal?.type === 'deleteGoal') run((s) => E.deleteGoal(s, modal.goal.id));
          toast({ tone: 'success', title: 'Objectif supprimé' });
        }}
      />
    </div>
  );
}

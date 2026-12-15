import { motion } from 'framer-motion';
import { ArrowDownToLine, Eye, EyeOff, ArrowUpFromLine, ChevronRight, HandCoins, Landmark, Plus, Send, Snowflake, Target } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { balanceSeries, monthlyStats, monthVariation, PERIODS, sortByDateDesc, topCategories, type Period } from '../domain/analytics';
import { balanceOf, cardSpentThisMonth, totalBalance } from '../domain/engine';
import { greeting } from '../lib/format';
import { useBank } from '../store/bank';
import { useUI } from '../store/ui';
import { AccountTile } from '../components/AccountTile';
import { InstallBanner } from '../components/InstallApp';
import { BankCard, CardFrame } from '../components/BankCard';
import { CategoryDot } from '../components/brand';
import { BalanceChart } from '../components/Charts';
import { PageHeader } from '../components/Layout';
import { TxRow } from '../components/TxList';
import { BigMoney, Button, Card, DemoTag, Delta, EmptyState, Money, Progress, SectionTitle, Segmented, TextLink } from '../components/ui/primitives';

const container = { animate: { transition: { staggerChildren: 0.05 } } };
export const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } },
};

function QuickAction({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={onClick} className="group flex flex-col items-center gap-2 rounded-2xl py-1 sm:flex-row sm:gap-3 sm:rounded-[18px] sm:border sm:border-line sm:bg-surface sm:p-3 sm:pr-4 sm:shadow-card sm:hover:bg-surface-2">
      <span className="grid size-12 place-items-center rounded-full bg-surface text-ink shadow-card ring-1 ring-line transition-colors group-hover:bg-accent group-hover:text-white sm:size-10 sm:rounded-xl sm:bg-accent-soft sm:text-accent sm:shadow-none sm:ring-0">{icon}</span>
      <span className="text-center text-[12px] leading-tight font-medium text-ink-2 sm:text-left sm:text-[13.5px] sm:text-ink">{label}</span>
    </motion.button>
  );
}

export function HomePage() {
  const state = useBank();
  const open = useUI((s) => s.open);
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>('30j');
  const days = PERIODS.find((p) => p.key === period)!.days;

  const total = totalBalance(state);
  const variation = useMemo(() => monthVariation(state), [state.transactions, state.accounts]);
  const series = useMemo(() => balanceSeries(state, days), [state.transactions, state.accounts, days]);
  const periodDiff = series.length ? series[series.length - 1].balance - series[0].balance : 0;
  const month = useMemo(() => monthlyStats(state, 1)[0], [state.transactions, state.accounts]);
  const recent = useMemo(() => sortByDateDesc(state.transactions).slice(0, 7), [state.transactions]);
  const accounts = state.accounts.filter((a) => !a.archived);
  const card = state.cards[0];

  return (
    <motion.div variants={container} initial="initial" animate="animate">
      <PageHeader title={`${greeting()}, ${state.profile.firstName}`} subtitle={
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">{new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
            <DemoTag className="shrink-0 lg:hidden" />
          </span>
        } />

      <InstallBanner />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          {/* Balance hero */}
          <motion.div variants={fadeUp}>
            <Card className="relative overflow-hidden p-5 sm:p-7">
              <div className="pointer-events-none absolute -top-40 -right-32 size-[420px] rounded-full bg-[radial-gradient(closest-side,var(--accent),transparent)] opacity-[0.09] dark:opacity-[0.16]" />
              <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-[13.5px] font-medium text-ink-3">
                    Solde total · {accounts.length} comptes
                    <button
                      type="button"
                      onClick={() => state.updateSettings({ hideBalances: !state.settings.hideBalances })}
                      aria-label={state.settings.hideBalances ? 'Afficher le solde' : 'Masquer le solde'}
                      className="grid size-7 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      {state.settings.hideBalances ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  <BigMoney cents={total} className="mt-2 text-[44px] leading-none font-semibold tracking-[-0.045em] sm:text-[56px]" decimalsClass="text-[0.5em] font-medium text-ink-3 tracking-[-0.02em]" />
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
                    <Delta cents={variation.diff} pct={variation.pct} />
                    <span>vs fin du mois dernier</span>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="accent" size="lg" icon={<Plus className="size-[18px]" />} onClick={() => open({ type: 'money', mode: 'deposit' })}>
                    Ajouter
                  </Button>
                  <Button variant="outline" size="lg" icon={<ArrowUpFromLine className="size-[17px]" />} onClick={() => open({ type: 'money', mode: 'withdraw' })}>
                    Retirer
                  </Button>
                </div>
              </div>

              <div className="relative mt-7 border-t border-line pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2 text-[13px]">
                    <span className="font-medium">Évolution du solde</span>
                    <Money cents={periodDiff} sign className={periodDiff >= 0 ? 'text-positive' : 'text-negative'} />
                  </div>
                  <Segmented size="sm" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.key, label: p.label }))} />
                </div>
                <BalanceChart data={series} days={days} height={200} />
              </div>
            </Card>
          </motion.div>

          {/* Shortcuts */}
          <motion.div variants={fadeUp} className="grid grid-cols-4 gap-2 sm:gap-3">
            <QuickAction icon={<ArrowDownToLine className="size-5" />} label="Ajouter de l’argent" onClick={() => open({ type: 'money', mode: 'deposit' })} />
            <QuickAction icon={<Send className="size-5" />} label="Virement" onClick={() => open({ type: 'transfer' })} />
            <QuickAction icon={<HandCoins className="size-5" />} label="Demander" onClick={() => open({ type: 'request' })} />
            <QuickAction icon={<Landmark className="size-5" />} label="Coordonnées" onClick={() => open({ type: 'details' })} />
          </motion.div>

          {/* Accounts */}
          <motion.section variants={fadeUp}>
            <SectionTitle title="Mes comptes" action={<TextLink onClick={() => navigate('/comptes')}>Gérer</TextLink>} />
            <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 md:grid-cols-3">
              {accounts.map((a) => (
                <AccountTile key={a.id} account={a} className="w-[70%] shrink-0 snap-start sm:w-auto" />
              ))}
            </div>
          </motion.section>

          {/* Recent transactions */}
          <motion.section variants={fadeUp}>
            <Card className="p-4 sm:p-5">
              <SectionTitle title="Dernières opérations" action={<TextLink onClick={() => navigate('/historique')}>Tout voir</TextLink>} />
              {recent.length ? recent.map((t) => <TxRow key={t.id} tx={t} showAccount />) : <EmptyState icon={<Landmark className="size-6" />} title="Aucune opération" body="Ajoutez de l’argent pour commencer." />}
            </Card>
          </motion.section>
        </div>

        {/* Side column */}
        <div className="space-y-6">
          {card && (
            <motion.div variants={fadeUp}>
              <Card className="p-4 sm:p-5">
                <SectionTitle title="Ma carte" action={<TextLink onClick={() => navigate('/cartes')}>Gérer</TextLink>} />
                <button type="button" className="block w-full text-left" onClick={() => navigate(`/cartes?card=${card.id}`)}>
                  <CardFrame>
                    <BankCard card={card} interactive />
                  </CardFrame>
                </button>
                <div className="mt-4">
                  <div className="mb-1.5 flex justify-between text-[12.5px]">
                    <span className="text-ink-3">Dépensé ce mois-ci</span>
                    <span className="tnum font-medium">
                      <Money cents={cardSpentThisMonth(state, card.id)} /> <span className="text-ink-3">/ </span>
                      <Money cents={card.monthlyLimit} className="text-ink-3" />
                    </span>
                  </div>
                  <Progress value={cardSpentThisMonth(state, card.id) / card.monthlyLimit} />
                </div>
                {card.frozen && (
                  <div className="mt-3 flex items-center gap-2 text-[12.5px] text-accent-ink">
                    <Snowflake className="size-3.5" /> Carte gelée — les paiements sont bloqués.
                  </div>
                )}
              </Card>
            </motion.div>
          )}

          <motion.div variants={fadeUp}>
            <Card className="p-4 sm:p-5">
              <SectionTitle title="Budget du mois" action={<TextLink onClick={() => navigate('/statistiques')}>Détails</TextLink>} />
              {state.budget.monthly > 0 ? (
                <>
                  <div className="flex items-baseline justify-between">
                    <Money cents={month.expenses} className="text-[24px] font-semibold tracking-[-0.03em]" />
                    <span className="text-[12.5px] text-ink-3">
                      sur <Money cents={state.budget.monthly} />
                    </span>
                  </div>
                  <Progress className="mt-3" value={month.expenses / state.budget.monthly} />
                  <p className="mt-2 text-[12.5px] text-ink-3">
                    {month.expenses <= state.budget.monthly ? (
                      <>
                        Reste <Money cents={state.budget.monthly - month.expenses} className="font-medium text-ink-2" /> à dépenser ce mois-ci.
                      </>
                    ) : (
                      <>
                        Budget dépassé de <Money cents={month.expenses - state.budget.monthly} className="font-medium text-negative" />.
                      </>
                    )}
                  </p>
                </>
              ) : (
                <div className="text-[13.5px] text-ink-3">
                  <Money cents={month.expenses} className="text-[22px] font-semibold text-ink" />
                  <p className="mt-1">dépensés ce mois-ci. Définissez un budget dans Statistiques.</p>
                </div>
              )}
              <div className="mt-4 space-y-2.5">
                {topCategories(month, 3).map((c) => (
                  <div key={c.key} className="flex items-center gap-2.5 text-[13px]">
                    <CategoryDot category={c.key} />
                    <span className="flex-1 text-ink-2">{c.label}</span>
                    <Money cents={c.amount} className="font-medium" />
                  </div>
                ))}
              </div>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp}>
            <Card className="p-4 sm:p-5">
              <SectionTitle title="Objectifs d’épargne" action={<TextLink onClick={() => navigate('/statistiques#objectifs')}>Gérer</TextLink>} />
              {state.goals.length === 0 ? (
                <EmptyState icon={<Target className="size-6" />} title="Aucun objectif" body="Créez un objectif dans Statistiques." />
              ) : (
                <div className="space-y-4">
                  {state.goals.map((g) => {
                    const acc = state.accounts.find((a) => a.id === g.accountId);
                    const bal = balanceOf(state, g.accountId);
                    return (
                      <button key={g.id} type="button" onClick={() => open({ type: 'transfer', to: { kind: 'account', id: g.accountId } })} className="group block w-full text-left">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[13.5px]">
                          <span className="truncate font-medium">{g.name}</span>
                          <span className="flex items-center gap-1 text-[12px] text-ink-3">
                            {Math.min(100, Math.round((bal / g.target) * 100))} %
                            <ChevronRight className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
                          </span>
                        </div>
                        <Progress value={bal / g.target} color={acc?.color} warn={false} />
                        <div className="mt-1 text-[12px] text-ink-3">
                          <Money cents={bal} /> sur <Money cents={g.target} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </Card>
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}

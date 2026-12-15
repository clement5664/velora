import { motion } from 'framer-motion';
import { ArrowLeft, ArrowUpFromLine, Landmark, Pencil, Plus, Send, SlidersHorizontal, Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { balanceSeries, PERIODS, sortByDateDesc, type Period } from '../domain/analytics';
import { ACCOUNT_COLORS } from '../domain/catalog';
import * as E from '../domain/engine';
import { balanceOf, totalBalance } from '../domain/engine';
import { BANK_LEGAL, DEMO_BIC } from '../domain/ids';
import { CURRENCIES, parseAmount } from '../domain/money';
import type { AccountKind, CurrencyCode } from '../domain/types';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';
import { toast, useUI } from '../store/ui';
import { AccountTile, KIND_LABEL } from '../components/AccountTile';
import { sanitizeAmount } from '../components/AmountInput';
import { BalanceChart } from '../components/Charts';
import { PageHeader } from '../components/Layout';
import { GroupedTxList } from '../components/TxList';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { BigMoney, Button, Card, EmptyState, Field, Input, Money, Row, SectionTitle, Segmented, Select, TextLink } from '../components/ui/primitives';
import { AccountGlyph } from '../flows/MoneyFlow';
import { fadeUp } from './Home';

function ColorPicker({ value, onChange, colors = ACCOUNT_COLORS }: { value: string; onChange: (c: string) => void; colors?: string[] }) {
  return (
    <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Couleur">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={`Couleur ${c}`}
          onClick={() => onChange(c)}
          className={cn('size-8 rounded-full ring-offset-2 ring-offset-surface transition-shadow', value === c ? 'ring-2 ring-ink' : 'hover:ring-2 hover:ring-line-strong')}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}
export { ColorPicker };

function AccountForm({ mode, accountId, onClose }: { mode: 'create' | 'edit'; accountId?: string; onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const navigate = useNavigate();
  const acc = state.accounts.find((a) => a.id === accountId);
  const [name, setName] = useState(acc?.name ?? '');
  const [kind, setKind] = useState<AccountKind>(acc?.kind ?? 'vault');
  const [color, setColor] = useState(acc?.color ?? ACCOUNT_COLORS[state.accounts.length % ACCOUNT_COLORS.length]);
  const [initial, setInitial] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (mode === 'create') {
      const amount = initial ? parseAmount(initial) : 0;
      if (amount === null) return setError('Montant initial invalide.');
      const r = run((s) => E.createAccount(s, { name, kind, color, initial: amount }));
      if (!r.ok) return setError(r.error);
      toast({ tone: 'success', title: 'Compte créé', body: `« ${name.trim()} » a été ajouté à vos comptes.` });
      onClose();
      navigate(`/comptes/${r.info!.accountId}`);
    } else {
      const r = run((s) => E.updateAccount(s, accountId!, { name, kind, color }));
      if (!r.ok) return setError(r.error);
      toast({ tone: 'success', title: 'Compte mis à jour' });
      onClose();
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'create' ? 'Nouveau compte virtuel' : 'Modifier le compte'}
      footer={
        <Button full size="lg" onClick={submit} disabled={!name.trim()}>
          {mode === 'create' ? 'Créer le compte' : 'Enregistrer'}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
          <AccountGlyph account={{ name: name || 'N', color, kind }} size={42} />
          <div>
            <div className="text-[14.5px] font-medium">{name || 'Nom du compte'}</div>
            <div className="text-[12.5px] text-ink-3">{KIND_LABEL[kind]}</div>
          </div>
        </div>
        <Field label="Nom" htmlFor="acc-name" error={error}>
          <Input
            id="acc-name"
            data-autofocus
            value={name}
            maxLength={32}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Ex. Projet appartement"
          />
        </Field>
        <Field label="Type">
          <Segmented<AccountKind>
            className="w-full"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'current', label: 'Courant' },
              { value: 'savings', label: 'Épargne' },
              { value: 'vault', label: 'Projet' },
            ]}
          />
        </Field>
        <Field label="Couleur">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        {mode === 'create' && (
          <Field label="Dépôt initial fictif (facultatif)" htmlFor="acc-init">
            <Input id="acc-init" inputMode="decimal" value={initial} onChange={(e) => setInitial(sanitizeAmount(e.target.value))} placeholder="0" trailing={<span className="pr-2 text-ink-3">€</span>} />
          </Field>
        )}
      </div>
    </Modal>
  );
}

export function AccountsPage() {
  const state = useBank();
  const update = useBank((s) => s.updateSettings);
  const [creating, setCreating] = useState(false);
  const accounts = state.accounts.filter((a) => !a.archived);
  const total = totalBalance(state);

  return (
    <div>
      <PageHeader
        title="Comptes"
        subtitle="Vos comptes virtuels"
        actions={
          <span className="hidden sm:block">
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)} >
            Nouveau compte
          </Button>
          </span>
        }
      />
      <motion.div initial="initial" animate="animate" variants={{ animate: { transition: { staggerChildren: 0.05 } } }} className="space-y-6">
        <motion.div variants={fadeUp}>
          <Card className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <div className="text-[13.5px] font-medium text-ink-3">Patrimoine total fictif</div>
              <BigMoney cents={total} className="mt-1.5 text-[38px] leading-none font-semibold tracking-[-0.04em]" decimalsClass="text-[0.55em] text-ink-3 font-medium" />
            </div>
            <div className="flex items-end gap-3">
              <Field label="Devise d’affichage" htmlFor="cur" hint="Taux de conversion fictifs et fixes.">
                <Select id="cur" value={state.settings.currency} onChange={(e) => update({ currency: e.target.value as CurrencyCode })} className="min-w-[180px]">
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Card>
        </motion.div>

        <motion.div variants={fadeUp} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a) => (
            <AccountTile key={a.id} account={a} />
          ))}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.985 }}
            onClick={() => setCreating(true)}
            className="flex min-h-[188px] flex-col items-center justify-center gap-3 rounded-[22px] border border-dashed border-line-strong text-ink-2 transition-colors hover:bg-surface hover:text-ink"
          >
            <span className="grid size-11 place-items-center rounded-full bg-accent-soft text-accent">
              <Plus className="size-5" />
            </span>
            <span className="text-[14px] font-medium">Créer un compte virtuel</span>
            <span className="-mt-2 text-[12.5px] text-ink-3">{accounts.length}/8 comptes</span>
          </motion.button>
        </motion.div>

        <motion.div variants={fadeUp}>
          <Card className="p-4 sm:p-5">
            <SectionTitle title="Répartition" subtitle="Part de chaque compte dans le total" />
            <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              {accounts.map((a) => {
                const b = Math.max(0, balanceOf(state, a.id));
                return <motion.div key={a.id} initial={{ flexGrow: 0 }} animate={{ flexGrow: b }} transition={{ duration: 0.8 }} style={{ background: a.color, flexBasis: 0 }} title={a.name} />;
              })}
            </div>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
              {accounts.map((a) => {
                const b = balanceOf(state, a.id);
                return (
                  <div key={a.id} className="flex items-center gap-2 text-[13px]">
                    <span className="size-2.5 rounded-full" style={{ background: a.color }} />
                    <span className="flex-1 truncate text-ink-2">{a.name}</span>
                    <span className="tnum text-ink-3">{total > 0 ? Math.round((Math.max(0, b) / total) * 100) : 0} %</span>
                  </div>
                );
              })}
            </div>
          </Card>
        </motion.div>
      </motion.div>
      {creating && <AccountForm mode="create" onClose={() => setCreating(false)} />}
    </div>
  );
}

function SetBalanceModal({ accountId, onClose }: { accountId: string; onClose: () => void }) {
  const run = useBank((s) => s.run);
  const current = useBank((s) => balanceOf(s, accountId));
  const allowOverdraft = useBank((s) => s.settings.allowOverdraft);
  const [value, setValue] = useState((current / 100).toFixed(2).replace('.', ','));
  const [negative, setNegative] = useState(current < 0);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const v = parseAmount(value.replace('-', ''));
    if (v === null) return setError('Montant invalide.');
    const r = run((s) => E.setBalance(s, accountId, negative ? -v : v));
    if (!r.ok) return setError(r.error);
    toast({ tone: 'success', title: 'Solde modifié', body: 'Un ajustement a été enregistré dans l’historique.' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Modifier le solde fictif" subtitle="La différence est enregistrée comme un ajustement, pour garder un historique cohérent." footer={<Button full size="lg" onClick={submit}>Appliquer</Button>}>
      <Field label="Nouveau solde" htmlFor="nb" error={error}>
        <Input
          id="nb"
          data-autofocus
          inputMode="decimal"
          value={value}
          onChange={(e) => {
            setValue(sanitizeAmount(e.target.value));
            setError(null);
          }}
          leading={negative ? '−' : undefined}
          trailing={<span className="pr-2 text-ink-3">€</span>}
          className="text-[18px] font-semibold"
        />
      </Field>
      {allowOverdraft && (
        <label className="mt-3 flex items-center gap-2 text-[13.5px] text-ink-2">
          <input type="checkbox" checked={negative} onChange={(e) => setNegative(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          Solde négatif (découvert simulé)
        </label>
      )}
    </Modal>
  );
}

export function AccountDetailPage() {
  const { id } = useParams();
  const state = useBank();
  const run = useBank((s) => s.run);
  const open = useUI((s) => s.open);
  const navigate = useNavigate();
  const [period, setPeriod] = useState<Period>('3m');
  const [modal, setModal] = useState<'edit' | 'balance' | 'close' | null>(null);
  const [limit, setLimit] = useState(30);
  const acc = state.accounts.find((a) => a.id === id && !a.archived);
  const days = PERIODS.find((p) => p.key === period)!.days;
  const series = useMemo(() => (acc ? balanceSeries(state, days, [acc.id]) : []), [state.transactions, acc, days]); // eslint-disable-line
  const txs = useMemo(() => (acc ? sortByDateDesc(state.transactions.filter((t) => t.accountId === acc.id)) : []), [state.transactions, acc]);

  if (!acc) return <Navigate to="/comptes" replace />;
  const balance = balanceOf(state, acc.id);
  const isPrimary = state.primaryAccountId === acc.id;
  const holder = `${state.profile.firstName} ${state.profile.lastName}`;
  const monthIn = txs.filter((t) => t.status !== 'cancelled' && t.amount > 0 && new Date(t.date).getMonth() === new Date().getMonth() && new Date(t.date).getFullYear() === new Date().getFullYear()).reduce((s, t) => s + t.amount, 0);
  const monthOut = txs.filter((t) => t.status !== 'cancelled' && t.amount < 0 && new Date(t.date).getMonth() === new Date().getMonth() && new Date(t.date).getFullYear() === new Date().getFullYear()).reduce((s, t) => s - t.amount, 0);

  return (
    <div>
      <button type="button" onClick={() => navigate('/comptes')} className="mb-4 flex items-center gap-1.5 text-[13.5px] font-medium text-ink-2 hover:text-ink">
        <ArrowLeft className="size-4" /> Comptes
      </button>
      <PageHeader title={acc.name} subtitle={`${KIND_LABEL[acc.kind]}${isPrimary ? ' · compte principal' : ''}`} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <Card className="relative overflow-hidden p-5 sm:p-6">
            <div className="pointer-events-none absolute -top-32 -right-24 size-[340px] rounded-full opacity-[0.10] blur-3xl" style={{ background: acc.color }} />
            <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  <AccountGlyph account={acc} size={30} />
                  <span className="text-[13.5px] font-medium text-ink-3">Solde disponible</span>
                </div>
                <BigMoney cents={balance} className="mt-3 text-[42px] leading-none font-semibold tracking-[-0.045em]" decimalsClass="text-[0.5em] text-ink-3 font-medium" />
                <div className="mt-3 flex gap-4 text-[12.5px] text-ink-3">
                  <span>
                    Entrées du mois <Money cents={monthIn} className="font-medium text-positive" />
                  </span>
                  <span>
                    Sorties <Money cents={monthOut} className="font-medium text-ink-2" />
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:flex">
                <Button variant="accent" icon={<Plus className="size-4" />} onClick={() => open({ type: 'money', mode: 'deposit', accountId: acc.id })}>
                  Ajouter
                </Button>
                <Button variant="outline" icon={<ArrowUpFromLine className="size-4" />} onClick={() => open({ type: 'money', mode: 'withdraw', accountId: acc.id })}>
                  Retirer
                </Button>
                <Button variant="outline" icon={<Send className="size-4" />} onClick={() => open({ type: 'transfer', fromId: acc.id })}>
                  Virer
                </Button>
              </div>
            </div>
            <div className="relative mt-6 border-t border-line pt-4">
              <div className="mb-2 flex justify-end">
                <Segmented size="sm" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.key, label: p.label }))} />
              </div>
              <BalanceChart data={series} days={days} height={180} />
            </div>
          </Card>

          <Card className="p-4 sm:p-5">
            <SectionTitle title="Historique du compte" subtitle={`${txs.length} opérations`} action={<TextLink onClick={() => navigate(`/historique?account=${acc.id}`)}>Filtrer</TextLink>} />
            {txs.length === 0 ? (
              <EmptyState icon={<Landmark className="size-6" />} title="Aucune opération" body="Ajoutez de l’argent fictif ou effectuez un virement vers ce compte." />
            ) : (
              <>
                <GroupedTxList txs={txs.slice(0, limit)} />
                {txs.length > limit && (
                  <div className="mt-4 text-center">
                    <Button variant="secondary" onClick={() => setLimit((l) => l + 40)}>
                      Afficher plus
                    </Button>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-4 sm:p-5">
            <SectionTitle title="Coordonnées de démonstration" subtitle="Volontairement invalides" />
            <div className="divide-y divide-line">
              <Row label="Titulaire">{holder}</Row>
              <Row label="Banque">{BANK_LEGAL}</Row>
              <Row label="IBAN">
                <span className="font-mono text-[12.5px]">{acc.iban}</span>
              </Row>
              <Row label="BIC">
                <span className="font-mono text-[12.5px]">{DEMO_BIC}</span>
              </Row>
              <Row label="Identifiant">
                <span className="font-mono text-[12.5px]">{acc.number}</span>
              </Row>
              <Row label="Ouvert le">{new Date(acc.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</Row>
            </div>
            <Button variant="secondary" full className="mt-3" onClick={() => open({ type: 'details', accountId: acc.id })}>
              Copier les coordonnées
            </Button>
          </Card>

          <Card className="p-2">
            {[
              { icon: Pencil, label: 'Renommer et personnaliser', onClick: () => setModal('edit') },
              { icon: SlidersHorizontal, label: 'Modifier le solde fictif', onClick: () => setModal('balance') },
              {
                icon: Star,
                label: isPrimary ? 'Compte principal' : 'Définir comme compte principal',
                disabled: isPrimary,
                onClick: () => {
                  run((s) => E.setPrimary(s, acc.id));
                  toast({ tone: 'success', title: 'Compte principal modifié', body: `« ${acc.name} » est désormais utilisé par défaut.` });
                },
              },
              { icon: Trash2, label: 'Clôturer le compte', danger: true, disabled: isPrimary, onClick: () => setModal('close') },
            ].map((a) => (
              <button
                key={a.label}
                type="button"
                disabled={a.disabled}
                onClick={a.onClick}
                className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[14px] font-medium transition-colors hover:bg-surface-2 disabled:opacity-45 disabled:hover:bg-transparent', a.danger && 'text-negative')}
              >
                <a.icon className="size-[18px]" />
                {a.label}
              </button>
            ))}
          </Card>
        </div>
      </div>

      {modal === 'edit' && <AccountForm mode="edit" accountId={acc.id} onClose={() => setModal(null)} />}
      {modal === 'balance' && <SetBalanceModal accountId={acc.id} onClose={() => setModal(null)} />}
      <ConfirmDialog
        open={modal === 'close'}
        onClose={() => setModal(null)}
        danger
        title="Clôturer ce compte ?"
        confirmLabel="Clôturer"
        body={balance !== 0 ? 'Le solde doit être à 0 € : transférez d’abord les fonds vers un autre compte.' : `« ${acc.name} » sera retiré de vos comptes. Son historique reste consultable.`}
        onConfirm={() => {
          const r = run((s) => E.closeAccount(s, acc.id));
          if (r.ok) {
            toast({ tone: 'success', title: 'Compte clôturé' });
            navigate('/comptes');
          } else toast({ tone: 'error', title: 'Clôture impossible', body: r.error });
        }}
      />
    </div>
  );
}

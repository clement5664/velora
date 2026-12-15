import { AnimatePresence, motion } from 'framer-motion';
import { CreditCard, Eye, Lock, Pencil, Plus, Power, ShoppingBag, Snowflake, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { sortByDateDesc } from '../domain/analytics';
import { CARD_COLORS, MERCHANTS } from '../domain/catalog';
import * as E from '../domain/engine';
import { cardSpentThisMonth } from '../domain/engine';
import { formatMoney, parseAmount } from '../domain/money';
import type { Card as CardT, CardDesign } from '../domain/types';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { AmountInput, sanitizeAmount } from '../components/AmountInput';
import { BankCard, CARD_DESIGNS, CardFrame, cardBackground } from '../components/BankCard';
import { MerchantIcon } from '../components/brand';
import { PageHeader } from '../components/Layout';
import { TxRow } from '../components/TxList';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { Badge, Button, Card, EmptyState, Field, Input, Money, Progress, Row, SectionTitle, Select, Toggle } from '../components/ui/primitives';
import { ColorPicker } from './Accounts';

function CardEditor({ card, onClose, onCreated }: { card?: CardT; onClose: () => void; onCreated?: (id: string) => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const accounts = state.accounts.filter((a) => !a.archived);
  const [label, setLabel] = useState(card?.label ?? 'Carte virtuelle');
  const [holder, setHolder] = useState(card?.holder ?? `${state.profile.firstName} ${state.profile.lastName}`.toUpperCase());
  const [design, setDesign] = useState<CardDesign>(card?.design ?? 'aurora');
  const [color, setColor] = useState(card?.color ?? CARD_COLORS[0]);
  const [accountId, setAccountId] = useState(card?.accountId ?? state.primaryAccountId);
  const [limit, setLimit] = useState(card ? String(card.monthlyLimit / 100) : '500');
  const [error, setError] = useState<string | null>(null);

  const preview = { label, holder: holder.toUpperCase(), design, color, last4: card?.last4 ?? '0000', expiry: card?.expiry ?? 'MM/AA', virtual: card?.virtual ?? true, active: true, frozen: false };

  const submit = () => {
    const monthlyLimit = parseAmount(limit);
    if (!monthlyLimit) return setError('Plafond invalide.');
    const r = card ? run((s) => E.updateCard(s, card.id, { label, holder, design, color, accountId, monthlyLimit })) : run((s) => E.createCard(s, { label, holder, design, color, accountId, monthlyLimit }));
    if (!r.ok) return setError(r.error);
    toast({ tone: 'success', title: card ? 'Carte mise à jour' : 'Carte virtuelle créée', body: card ? undefined : 'Numéro de démonstration, non utilisable pour un paiement réel.' });
    if (!card) onCreated?.(r.info!.cardId as string);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={card ? 'Personnaliser la carte' : 'Nouvelle carte virtuelle'}
      footer={
        <Button full size="lg" onClick={submit}>
          {card ? 'Enregistrer' : 'Créer la carte'}
        </Button>
      }
    >
      <div className="grid gap-6 sm:grid-cols-[1fr_1fr]">
        <div className="sm:sticky sm:top-0 sm:self-start">
          <CardFrame>
            <motion.div key={design} initial={{ rotateY: -14, opacity: 0.6 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 20 }} style={{ transformPerspective: 800 }}>
              <BankCard card={preview} />
            </motion.div>
          </CardFrame>
          <div className="mt-4 grid grid-cols-5 gap-2">
            {CARD_DESIGNS.map((d) => (
              <button key={d.key} type="button" onClick={() => setDesign(d.key)} className="group text-center" aria-pressed={design === d.key}>
                <div
                  className={cn('aspect-[1.586] rounded-[7px] ring-offset-2 ring-offset-surface transition-shadow', d.key === 'pearl' && 'ring-1 ring-black/10', design === d.key ? '!ring-2 !ring-ink' : 'group-hover:ring-2 group-hover:ring-line-strong')}
                  style={cardBackground(d.key, color)}
                />
                <span className="mt-1 block text-[11px] text-ink-3">{d.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-4">
          <Field label="Nom de la carte" htmlFor="cl">
            <Input id="cl" value={label} maxLength={24} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label="Nom affiché" htmlFor="ch">
            <Input id="ch" value={holder} maxLength={26} onChange={(e) => setHolder(e.target.value.toUpperCase())} />
          </Field>
          <Field label="Couleur">
            <ColorPicker value={color} onChange={setColor} colors={CARD_COLORS} />
          </Field>
          <Field label="Compte débité" htmlFor="ca">
            <Select id="ca" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Plafond mensuel simulé" htmlFor="cm" error={error}>
            <Input id="cm" inputMode="decimal" value={limit} onChange={(e) => setLimit(sanitizeAmount(e.target.value))} trailing={<span className="pr-2 text-ink-3">€</span>} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function PaymentSimulator({ card, onClose }: { card: CardT; onClose: () => void }) {
  const run = useBank((s) => s.run);
  const [merchant, setMerchant] = useState('nuvo');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const cents = parseAmount(value);
  const pay = () => {
    setProcessing(true);
    setTimeout(() => {
      const r = run((s) => E.cardPayment(s, { cardId: card.id, merchant, amount: cents ?? 0 }));
      setProcessing(false);
      if (!r.ok) {
        setError(r.error);
        toast({ tone: 'error', title: 'Paiement refusé', body: r.error });
        return;
      }
      toast({ tone: 'success', title: 'Paiement accepté', body: `${formatMoney(cents!)} chez ${MERCHANTS.find((m) => m.key === merchant)!.name}.` });
      onClose();
    }, 700);
  };
  return (
    <Modal
      open
      onClose={onClose}
      locked={processing}
      title="Simuler un paiement"
      subtitle={`Avec « ${card.label} » · commerçants fictifs`}
      footer={
        <Button full size="lg" variant="accent" loading={processing} disabled={!cents} onClick={pay}>
          Payer {cents ? formatMoney(cents) : ''}
        </Button>
      }
    >
      <div className="space-y-5">
        <AmountInput
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(null);
          }}
          error={error}
          quick={[12, 35, 80, 150]}
        />
        <div>
          <div className="mb-2 text-[13px] font-medium text-ink-2">Commerçant</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {MERCHANTS.filter((m) => m.category !== 'income' && m.category !== 'housing').map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setMerchant(m.key)}
                aria-pressed={merchant === m.key}
                className={cn('flex items-center gap-2 rounded-xl border p-2 text-left text-[12.5px] font-medium transition-colors', merchant === m.key ? 'border-accent bg-accent-soft/60' : 'border-line hover:bg-surface-2')}
              >
                <MerchantIcon merchantKey={m.key} size={28} className="!rounded-[9px]" />
                <span className="truncate">{m.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

function RevealModal({ card, onClose }: { card: CardT; onClose: () => void }) {
  return (
    <Modal open onClose={onClose} title="Détails de la carte" subtitle="Données de démonstration, non exploitables.">
      <CardFrame>
        <BankCard card={card} revealed />
      </CardFrame>
      <div className="mt-4 divide-y divide-line rounded-2xl border border-line px-4">
        <Row label="Numéro">
          <span className="font-mono text-[13px]">DEMO 0000 0000 {card.last4}</span>
        </Row>
        <Row label="Expiration">{card.expiry}</Row>
        <Row label="Cryptogramme">
          <span className="text-ink-3">Non attribué (simulation)</span>
        </Row>
        <Row label="Réseau">Aucun — carte fictive</Row>
      </div>
      <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-relaxed text-ink-3">
        <Lock className="mt-0.5 size-3.5 shrink-0" /> Velora ne génère jamais de numéro de carte valide ni de cryptogramme : ces données ne permettent aucun paiement.
      </p>
    </Modal>
  );
}

export function CardsPage() {
  const state = useBank();
  const run = useBank((s) => s.run);
  const [params, setParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(params.get('card') ?? state.cards[0]?.id);
  const [modal, setModal] = useState<'create' | 'edit' | 'pay' | 'reveal' | 'delete' | 'limit' | null>(null);
  const [limitValue, setLimitValue] = useState('');

  useEffect(() => {
    const c = params.get('card');
    if (c && state.cards.some((x) => x.id === c)) setSelectedId(c);
  }, [params, state.cards]);

  const card = state.cards.find((c) => c.id === selectedId) ?? state.cards[0];
  const txs = useMemo(() => (card ? sortByDateDesc(state.transactions.filter((t) => t.cardId === card.id)).slice(0, 12) : []), [state.transactions, card]);

  const select = (id: string) => {
    setSelectedId(id);
    setParams({ card: id }, { replace: true });
  };

  if (!card)
    return (
      <div>
        <PageHeader title="Cartes" subtitle="Cartes virtuelles fictives" />
        <Card>
          <EmptyState
            icon={<CreditCard className="size-6" />}
            title="Aucune carte"
            body="Créez une carte virtuelle fictive pour simuler des paiements."
            action={<Button icon={<Plus className="size-4" />} onClick={() => setModal('create')}>Créer une carte</Button>}
          />
        </Card>
        {modal === 'create' && <CardEditor onClose={() => setModal(null)} onCreated={select} />}
      </div>
    );

  const spent = cardSpentThisMonth(state, card.id);
  const account = state.accounts.find((a) => a.id === card.accountId);
  const update = (patch: Partial<CardT>, msg: string) => {
    const r = run((s) => E.updateCard(s, card.id, patch));
    toast(r.ok ? { tone: 'success', title: msg } : { tone: 'error', title: 'Action impossible', body: r.error });
  };

  return (
    <div>
      <PageHeader
        title="Cartes"
        subtitle={`${state.cards.length} carte${state.cards.length > 1 ? 's' : ''} fictive${state.cards.length > 1 ? 's' : ''}`}
        actions={
          <span className="hidden sm:block">
          <Button icon={<Plus className="size-4" />} onClick={() => setModal('create')} >
            Nouvelle carte
          </Button>
          </span>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          {/* Card selector */}
          <div className="no-scrollbar -mx-4 -mt-3 -mb-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pt-5 pb-9 sm:-mx-3 sm:px-3">
            {state.cards.map((c) => (
              <button key={c.id} type="button" onClick={() => select(c.id)} className="w-[78%] shrink-0 snap-center text-left sm:w-[320px]" aria-pressed={c.id === card.id}>
                <CardFrame>
                  <motion.div animate={{ scale: c.id === card.id ? 1 : 0.94, opacity: c.id === card.id ? 1 : 0.6 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
                    <BankCard card={c} interactive={c.id === card.id} />
                  </motion.div>
                </CardFrame>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setModal('create')}
              className="flex aspect-[1.586] w-[60%] shrink-0 snap-center flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-line-strong text-[13.5px] font-medium text-ink-2 hover:bg-surface sm:w-[200px]"
            >
              <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent">
                <Plus className="size-5" />
              </span>
              Nouvelle carte
            </button>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-4 gap-2 sm:gap-3">
            {[
              { icon: Snowflake, label: card.frozen ? 'Dégeler' : 'Geler', onClick: () => update({ frozen: !card.frozen }, card.frozen ? 'Carte dégelée' : 'Carte gelée'), active: card.frozen },
              { icon: Eye, label: 'Détails', onClick: () => setModal('reveal') },
              { icon: Pencil, label: 'Personnaliser', onClick: () => setModal('edit') },
              { icon: ShoppingBag, label: 'Simuler un achat', onClick: () => setModal('pay') },
            ].map((a) => (
              <motion.button
                key={a.label}
                type="button"
                whileTap={{ scale: 0.95 }}
                onClick={a.onClick}
                className={cn('flex flex-col items-center gap-2 rounded-[18px] border border-line bg-surface p-3 text-[12px] font-medium shadow-card transition-colors hover:bg-surface-2 sm:text-[13px]', a.active && 'border-accent bg-accent-soft text-accent-ink')}
              >
                <a.icon className={cn('size-5', a.active ? 'text-accent' : 'text-ink-2')} />
                <span className="text-center leading-tight">{a.label}</span>
              </motion.button>
            ))}
          </div>

          <Card className="p-4 sm:p-5">
            <SectionTitle title="Transactions de la carte" subtitle={`${card.label} · •••• ${card.last4}`} />
            <AnimatePresence initial={false}>
              {txs.length ? txs.map((t) => <TxRow key={t.id} tx={t} />) : <EmptyState icon={<CreditCard className="size-6" />} title="Aucune transaction" body="Simulez un achat pour voir apparaître une dépense." />}
            </AnimatePresence>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[15px] font-semibold">{card.label}</div>
                <div className="mt-0.5 flex items-center gap-2 text-[12.5px] text-ink-3">
                  {card.virtual ? 'Carte virtuelle' : 'Carte physique'} ·
                  {card.frozen ? <Badge tone="accent">Gelée</Badge> : card.active ? <Badge tone="positive">Active</Badge> : <Badge>Désactivée</Badge>}
                </div>
              </div>
            </div>
            <div className="mt-5">
              <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                <span className="text-ink-3">Plafond mensuel</span>
                <button
                  type="button"
                  className="text-[13px] font-medium text-accent-ink"
                  onClick={() => {
                    setLimitValue(String(card.monthlyLimit / 100).replace('.', ','));
                    setModal('limit');
                  }}
                >
                  Modifier
                </button>
              </div>
              <div className="flex items-baseline gap-1.5">
                <Money cents={spent} className="text-[22px] font-semibold tracking-[-0.025em]" />
                <span className="text-[13px] text-ink-3">
                  / <Money cents={card.monthlyLimit} />
                </span>
              </div>
              <Progress className="mt-2.5" value={spent / card.monthlyLimit} />
              <div className="mt-1.5 text-[12px] text-ink-3">
                Reste <Money cents={Math.max(0, card.monthlyLimit - spent)} /> ce mois-ci
              </div>
            </div>
            <div className="mt-5 divide-y divide-line border-t border-line">
              <div className="flex items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="text-[14px] font-medium">Carte active</div>
                  <div className="text-[12.5px] text-ink-3">Désactivée, elle refuse tout paiement.</div>
                </div>
                <Toggle label="Carte active" checked={card.active} onChange={(v) => update({ active: v }, v ? 'Carte activée' : 'Carte désactivée')} />
              </div>
              <div className="flex items-center justify-between gap-3 py-3.5">
                <div>
                  <div className="text-[14px] font-medium">Geler temporairement</div>
                  <div className="text-[12.5px] text-ink-3">Réversible à tout moment.</div>
                </div>
                <Toggle label="Geler la carte" checked={card.frozen} onChange={(v) => update({ frozen: v }, v ? 'Carte gelée' : 'Carte dégelée')} />
              </div>
              <Row label="Compte débité">{account?.name ?? '—'}</Row>
              <Row label="Titulaire affiché">{card.holder}</Row>
              <Row label="Expiration">{card.expiry}</Row>
            </div>
            <Button variant="danger" full className="mt-3" icon={<Trash2 className="size-4" />} onClick={() => setModal('delete')}>
              Supprimer la carte
            </Button>
          </Card>
          <p className="flex items-start gap-2 px-1 text-[12px] leading-relaxed text-ink-3">
            <Power className="mt-0.5 size-3.5 shrink-0" /> Les cartes Velora sont des visuels de simulation. Elles n’ont ni numéro valide, ni cryptogramme, ni réseau de paiement.
          </p>
        </div>
      </div>

      {modal === 'create' && <CardEditor onClose={() => setModal(null)} onCreated={select} />}
      {modal === 'edit' && <CardEditor card={card} onClose={() => setModal(null)} />}
      {modal === 'pay' && <PaymentSimulator card={card} onClose={() => setModal(null)} />}
      {modal === 'reveal' && <RevealModal card={card} onClose={() => setModal(null)} />}
      {modal === 'limit' && (
        <Modal
          open
          onClose={() => setModal(null)}
          title="Plafond mensuel"
          size="sm"
          footer={
            <Button
              full
              size="lg"
              onClick={() => {
                const v = parseAmount(limitValue);
                if (!v) return toast({ tone: 'error', title: 'Plafond invalide' });
                update({ monthlyLimit: v }, 'Plafond mis à jour');
                setModal(null);
              }}
            >
              Enregistrer
            </Button>
          }
        >
          <AmountInput value={limitValue} onChange={setLimitValue} quick={[200, 500, 1000, 2500]} label="Plafond de dépenses par mois" />
          <p className="mt-4 text-center text-[12.5px] text-ink-3">
            Déjà dépensé ce mois-ci : <Money cents={spent} className="font-medium text-ink-2" />
          </p>
        </Modal>
      )}
      <ConfirmDialog
        open={modal === 'delete'}
        onClose={() => setModal(null)}
        danger
        title="Supprimer cette carte ?"
        confirmLabel="Supprimer"
        body={`« ${card.label} » sera supprimée. Ses transactions restent dans l’historique.`}
        onConfirm={() => {
          run((s) => E.deleteCard(s, card.id));
          const next = state.cards.find((c) => c.id !== card.id);
          if (next) select(next.id);
          toast({ tone: 'success', title: 'Carte supprimée' });
        }}
      />
    </div>
  );
}

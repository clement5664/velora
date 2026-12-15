import { motion } from 'framer-motion';
import { ArrowLeftRight, ChevronRight, HandCoins, Pencil, Plus, Search, Send, Star, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { sortByDateDesc } from '../domain/analytics';
import { ACCOUNT_COLORS } from '../domain/catalog';
import * as E from '../domain/engine';
import { formatMoney } from '../domain/money';
import type { Beneficiary } from '../domain/types';
import { cn, relativeTime } from '../lib/format';
import { useBank } from '../store/bank';
import { toast, useUI } from '../store/ui';
import { Avatar } from '../components/brand';
import { PageHeader } from '../components/Layout';
import { TxRow } from '../components/TxList';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { Badge, Button, Card, EmptyState, Field, Input, Money, Row, SectionTitle } from '../components/ui/primitives';
import { ColorPicker } from './Accounts';
import { fadeUp } from './Home';

function BeneficiaryForm({ ben, onClose }: { ben?: Beneficiary; onClose: () => void }) {
  const run = useBank((s) => s.run);
  const count = useBank((s) => s.beneficiaries.length);
  const [name, setName] = useState(ben?.name ?? '');
  const [bank, setBank] = useState(ben?.bank ?? '');
  const [email, setEmail] = useState(ben?.email ?? '');
  const [color, setColor] = useState(ben?.color ?? ACCOUNT_COLORS[count % ACCOUNT_COLORS.length]);
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const r = run((s) => E.saveBeneficiary(s, { id: ben?.id, name, bank, email, color }));
    if (!r.ok) return setError(r.error);
    toast({ tone: 'success', title: ben ? 'Bénéficiaire modifié' : 'Bénéficiaire ajouté' });
    onClose();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={ben ? 'Modifier le bénéficiaire' : 'Nouveau bénéficiaire'}
      subtitle="Contact fictif — aucun virement réel ne peut lui être envoyé."
      footer={
        <Button full size="lg" onClick={submit} disabled={name.trim().length < 2}>
          Enregistrer
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex justify-center py-1">
          <Avatar name={name || '?'} color={color} size={60} />
        </div>
        <Field label="Nom complet" htmlFor="bn2" error={error}>
          <Input
            id="bn2"
            data-autofocus
            value={name}
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <Field label="Banque (fictive)" htmlFor="bb2">
          <Input id="bb2" value={bank} maxLength={40} onChange={(e) => setBank(e.target.value)} placeholder="Banque fictive" />
        </Field>
        <Field label="Email (facultatif)" htmlFor="be2">
          <Input id="be2" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.demo" />
        </Field>
        <Field label="Couleur">
          <ColorPicker value={color} onChange={setColor} />
        </Field>
        {ben && (
          <div className="rounded-xl bg-surface-2 p-3 text-[12.5px] text-ink-3">
            IBAN de démonstration : <span className="font-mono">{ben.iban}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

function BeneficiaryDetail({ ben, onClose, onEdit }: { ben: Beneficiary; onClose: () => void; onEdit: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const open = useUI((s) => s.open);
  const [confirm, setConfirm] = useState(false);
  const txs = sortByDateDesc(state.transactions.filter((t) => t.beneficiaryId === ben.id || (t.type === 'transfer_out' && !t.groupId && !t.beneficiaryId && t.counterparty === ben.name)));
  const total = txs.filter((t) => t.status !== 'cancelled').reduce((s, t) => s - t.amount, 0);
  return (
    <Modal open onClose={onClose} title=" ">
      <div className="-mt-6 flex flex-col items-center text-center">
        <Avatar name={ben.name} color={ben.color} size={64} />
        <div className="mt-3 flex items-center gap-1.5 text-[18px] font-semibold tracking-[-0.02em]">
          {ben.name}
          {ben.favorite && <Star className="size-4 fill-warning text-warning" />}
        </div>
        <div className="text-[13px] text-ink-3">{ben.bank}</div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-2">
        <Button
          variant="accent"
          icon={<Send className="size-4" />}
          onClick={() => {
            onClose();
            open({ type: 'transfer', to: { kind: 'beneficiary', id: ben.id } });
          }}
        >
          Envoyer
        </Button>
        <Button
          variant="secondary"
          icon={<Star className={cn('size-4', ben.favorite && 'fill-current')} />}
          onClick={() => run((s) => E.toggleFavorite(s, ben.id))}
        >
          {ben.favorite ? 'Retirer' : 'Favori'}
        </Button>
        <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={onEdit}>
          Modifier
        </Button>
      </div>
      <div className="mt-5 divide-y divide-line rounded-2xl border border-line px-4">
        <Row label="IBAN (démo)">
          <span className="font-mono text-[12px]">{ben.iban}</span>
        </Row>
        {ben.email && <Row label="Email">{ben.email}</Row>}
        <Row label="Total envoyé">
          <Money cents={total} />
        </Row>
      </div>
      <SectionTitle className="mt-6" title="Anciens virements" subtitle={`${txs.length} virement${txs.length > 1 ? 's' : ''}`} />
      {txs.length ? txs.slice(0, 12).map((t) => <TxRow key={t.id} tx={t} />) : <p className="py-6 text-center text-[13.5px] text-ink-3">Aucun virement pour le moment.</p>}
      <Button variant="danger" full className="mt-4" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>
        Supprimer le bénéficiaire
      </Button>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        danger
        title={`Supprimer ${ben.name} ?`}
        confirmLabel="Supprimer"
        body="Le bénéficiaire sera retiré de votre liste. Les virements passés restent dans l’historique."
        onConfirm={() => {
          run((s) => E.deleteBeneficiary(s, ben.id));
          toast({ tone: 'success', title: 'Bénéficiaire supprimé' });
          onClose();
        }}
      />
    </Modal>
  );
}

export function TransfersPage() {
  const state = useBank();
  const run = useBank((s) => s.run);
  const open = useUI((s) => s.open);
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState<{ type: 'new' } | { type: 'edit'; id: string } | { type: 'detail'; id: string } | null>(null);

  const favorites = state.beneficiaries.filter((b) => b.favorite);
  const q = query.trim().toLowerCase();
  const bens = [...state.beneficiaries].filter((b) => !q || b.name.toLowerCase().includes(q) || b.bank.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  const transfers = useMemo(() => sortByDateDesc(state.transactions.filter((t) => t.type === 'transfer_out' || (t.type === 'transfer_in' && !t.groupId))).slice(0, 8), [state.transactions]);
  const openReqs = state.requests.filter((r) => r.status === 'open');
  const pastReqs = state.requests.filter((r) => r.status !== 'open').slice(0, 5);
  const lastSent = (id: string) => sortByDateDesc(state.transactions.filter((t) => t.beneficiaryId === id))[0];

  const detailBen = modal && modal.type !== 'new' ? state.beneficiaries.find((b) => b.id === modal.id) : undefined;

  return (
    <div>
      <PageHeader title="Virements" subtitle="Simulés, instantanés et gratuits" />
      <motion.div initial="initial" animate="animate" variants={{ animate: { transition: { staggerChildren: 0.05 } } }} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <motion.div variants={fadeUp}>
            <Card className="relative overflow-hidden p-5 sm:p-6">
              <div className="pointer-events-none absolute -bottom-40 -left-20 size-[360px] rounded-full bg-[radial-gradient(closest-side,var(--accent),transparent)] opacity-[0.08]" />
              <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-[19px] font-semibold tracking-[-0.02em]">Envoyer de l’argent fictif</h2>
                  <p className="mt-1 max-w-md text-[13.5px] text-ink-3">Entre vos comptes ou vers un bénéficiaire fictif. Aucun virement réel n’est émis.</p>
                </div>
                <div className="flex gap-2">
                  <Button variant="accent" size="lg" icon={<Send className="size-[17px]" />} onClick={() => open({ type: 'transfer' })}>
                    Nouveau virement
                  </Button>
                </div>
              </div>
              <div className="relative mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <button type="button" onClick={() => open({ type: 'transfer', to: { kind: 'account', id: state.accounts.find((a) => !a.archived && a.id !== state.primaryAccountId)?.id ?? state.primaryAccountId } })} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-left text-[13.5px] font-medium hover:bg-surface-3">
                  <ArrowLeftRight className="size-[18px] text-accent" /> Entre mes comptes
                </button>
                <button type="button" onClick={() => open({ type: 'request' })} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-left text-[13.5px] font-medium hover:bg-surface-3">
                  <HandCoins className="size-[18px] text-accent" /> Demander
                </button>
                <button type="button" onClick={() => setModal({ type: 'new' })} className="col-span-2 flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-left text-[13.5px] font-medium hover:bg-surface-3 sm:col-span-1">
                  <Plus className="size-[18px] text-accent" /> Bénéficiaire
                </button>
              </div>
              {favorites.length > 0 && (
                <div className="relative mt-6">
                  <div className="mb-3 text-[12px] font-medium tracking-wide text-ink-3 uppercase">Favoris</div>
                  <div className="no-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1">
                    {favorites.map((b) => (
                      <motion.button key={b.id} whileTap={{ scale: 0.94 }} type="button" onClick={() => open({ type: 'transfer', to: { kind: 'beneficiary', id: b.id } })} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
                        <Avatar name={b.name} color={b.color} size={52} />
                        <span className="w-full truncate text-center text-[12px] text-ink-2">{b.name.split(' ')[0]}</span>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          </motion.div>

          <motion.div variants={fadeUp}>
            <Card className="p-4 sm:p-5">
              <SectionTitle
                title="Bénéficiaires"
                subtitle={`${state.beneficiaries.length} contact${state.beneficiaries.length > 1 ? 's' : ''} fictif${state.beneficiaries.length > 1 ? 's' : ''}`}
                action={
                  <Button size="sm" variant="secondary" icon={<Plus className="size-3.5" />} onClick={() => setModal({ type: 'new' })}>
                    Ajouter
                  </Button>
                }
              />
              {state.beneficiaries.length > 3 && <Input className="mb-2" leading={<Search className="size-4" />} placeholder="Rechercher" value={query} onChange={(e) => setQuery(e.target.value)} />}
              {state.beneficiaries.length === 0 ? (
                <EmptyState icon={<Users className="size-6" />} title="Aucun bénéficiaire" body="Ajoutez un contact fictif pour lui envoyer des virements simulés." />
              ) : bens.length === 0 ? (
                <p className="py-8 text-center text-[13.5px] text-ink-3">Aucun résultat.</p>
              ) : (
                <div>
                  {bens.map((b) => {
                    const last = lastSent(b.id);
                    return (
                      <button key={b.id} type="button" onClick={() => setModal({ type: 'detail', id: b.id })} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-2xl px-2 py-2.5 text-left hover:bg-surface-2">
                        <Avatar name={b.name} color={b.color} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 truncate text-[14.5px] font-medium">
                            {b.name}
                            {b.favorite && <Star className="size-3 fill-warning text-warning" />}
                          </div>
                          <div className="truncate text-[12.5px] text-ink-3">{last ? `Dernier virement · ${formatMoney(-last.amount)} · ${relativeTime(last.date)}` : b.bank}</div>
                        </div>
                        <ChevronRight className="size-4 text-ink-3" />
                      </button>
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
              <SectionTitle title="Demandes d’argent" subtitle="Simulées : personne n’est réellement sollicité" action={<Button size="sm" variant="secondary" onClick={() => open({ type: 'request' })}>Nouvelle</Button>} />
              {openReqs.length === 0 && pastReqs.length === 0 && <EmptyState icon={<HandCoins className="size-6" />} title="Aucune demande" body="Demandez de l’argent fictif à un proche, puis simulez son règlement." />}
              <div className="space-y-2">
                {openReqs.map((r) => (
                  <div key={r.id} className="rounded-2xl border border-line p-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={r.from} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium">{r.from}</div>
                        <div className="truncate text-[12px] text-ink-3">{r.note || relativeTime(r.createdAt)}</div>
                      </div>
                      <Money cents={r.amount} className="font-semibold" />
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => {
                          const res = run((s) => E.settleRequest(s, r.id));
                          toast(res.ok ? { tone: 'success', title: 'Demande réglée', body: `${formatMoney(r.amount)} reçus de ${r.from} (simulation).` } : { tone: 'error', title: 'Erreur', body: res.error });
                        }}
                      >
                        Simuler le paiement
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => run((s) => E.cancelRequest(s, r.id))}>
                        Annuler
                      </Button>
                    </div>
                  </div>
                ))}
                {pastReqs.map((r) => (
                  <div key={r.id} className="flex items-center gap-3 px-1 py-1.5 text-[13px]">
                    <span className="flex-1 truncate text-ink-2">{r.from}</span>
                    <Money cents={r.amount} className="text-ink-3" />
                    <Badge tone={r.status === 'paid' ? 'positive' : 'neutral'}>{r.status === 'paid' ? 'Payée' : 'Annulée'}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </motion.div>

          <motion.div variants={fadeUp}>
            <Card className="p-4 sm:p-5">
              <SectionTitle title="Virements récents" />
              {transfers.length ? transfers.map((t) => <TxRow key={t.id} tx={t} />) : <EmptyState icon={<Send className="size-6" />} title="Aucun virement" />}
            </Card>
          </motion.div>
        </div>
      </motion.div>

      {modal?.type === 'new' && <BeneficiaryForm onClose={() => setModal(null)} />}
      {modal?.type === 'edit' && detailBen && <BeneficiaryForm ben={detailBen} onClose={() => setModal({ type: 'detail', id: detailBen.id })} />}
      {modal?.type === 'detail' && detailBen && <BeneficiaryDetail ben={detailBen} onClose={() => setModal(null)} onEdit={() => setModal({ type: 'edit', id: detailBen.id })} />}
    </div>
  );
}

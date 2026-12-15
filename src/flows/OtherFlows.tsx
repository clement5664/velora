import { AnimatePresence, motion } from 'framer-motion';
import { Ban, Check, Copy, Link2, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CATEGORIES, CATEGORY_MAP } from '../domain/catalog';
import * as E from '../domain/engine';
import { BANK_LEGAL, DEMO_BIC } from '../domain/ids';
import { formatMoney, parseAmount } from '../domain/money';
import type { Category } from '../domain/types';
import { cn, copyText, fullDate } from '../lib/format';
import { useBank } from '../store/bank';
import { toast, useUI, type ModalSpec } from '../store/ui';
import { AmountInput } from '../components/AmountInput';
import { CategoryDot, TxIcon } from '../components/brand';
import { StatusTag } from '../components/TxList';
import { ConfirmDialog, Modal, ModalOpenContext } from '../components/ui/Modal';
import { Badge, Button, Field, Input, Money, Row, Select, SuccessMark, Textarea } from '../components/ui/primitives';
import { AccountPicker, stepMotion } from './MoneyFlow';

/* ------------------------------------------------------------------ */
/* Request money                                                        */
/* ------------------------------------------------------------------ */

export function RequestFlow({ onClose }: { onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const [step, setStep] = useState<'form' | 'done'>('form');
  const [value, setValue] = useState('');
  const [from, setFrom] = useState('');
  const [note, setNote] = useState('');
  const [account, setAccount] = useState(state.primaryAccountId);
  const [error, setError] = useState<string | null>(null);
  const [reqId, setReqId] = useState<string | null>(null);
  const cents = parseAmount(value);
  const req = state.requests.find((r) => r.id === reqId);

  const submit = () => {
    const r = run((s) => E.createRequest(s, { accountId: account, from, amount: cents ?? 0, note }));
    if (!r.ok) return setError(r.error);
    setReqId(r.info!.requestId as string);
    setStep('done');
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={step === 'form' ? 'Demander de l’argent' : undefined}
      subtitle="Simulation : la demande n’est envoyée à personne."
      bare={step === 'done'}
      footer={
        step === 'form' ? (
          <Button full size="lg" onClick={submit} disabled={!cents || !from.trim()}>
            Créer la demande
          </Button>
        ) : (
          <Button full size="lg" onClick={onClose}>
            Terminé
          </Button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {step === 'form' ? (
          <motion.div key="f" {...stepMotion} className="space-y-5 pt-2">
            <AmountInput
              value={value}
              onChange={(v) => {
                setValue(v);
                setError(null);
              }}
              error={error}
              quick={[10, 20, 50, 100]}
            />
            <Field label="À qui ?" htmlFor="rq-from">
              <Input id="rq-from" list="rq-bens" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Nom de la personne" maxLength={40} />
              <datalist id="rq-bens">
                {state.beneficiaries.map((b) => (
                  <option key={b.id} value={b.name} />
                ))}
              </datalist>
            </Field>
            <Field label="Message (facultatif)" htmlFor="rq-note">
              <Input id="rq-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. Part du week-end" maxLength={80} />
            </Field>
            <AccountPicker label="Recevoir sur" value={account} onChange={setAccount} />
          </motion.div>
        ) : (
          req && (
            <motion.div key="d" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center pt-10 text-center">
              <SuccessMark tone="accent" />
              <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">Demande créée</h3>
              <p className="mt-1.5 max-w-xs text-[14px] text-ink-2">
                {formatMoney(req.amount)} demandés à {req.from}.
              </p>
              <div className="mt-5 flex w-full items-center gap-2 rounded-2xl border border-dashed border-line-strong p-2 pl-3.5">
                <Link2 className="size-4 shrink-0 text-ink-3" />
                <span className="min-w-0 flex-1 truncate text-left font-mono text-[13px]">{req.link}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Copy className="size-3.5" />}
                  onClick={async () => {
                    await copyText(`${req.link} (lien de démonstration, non fonctionnel)`);
                    toast({ tone: 'info', title: 'Lien de démonstration copié', body: 'Ce lien est fictif et ne mène nulle part.' });
                  }}
                >
                  Copier
                </Button>
              </div>
              <p className="mt-4 text-[12.5px] leading-relaxed text-ink-3">
                Retrouvez la demande dans <strong className="font-medium text-ink-2">Virements</strong> : vous pourrez y simuler son règlement.
              </p>
            </motion.div>
          )
        )}
      </AnimatePresence>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Bank details                                                         */
/* ------------------------------------------------------------------ */

function CopyRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-[12px] text-ink-3">{label}</div>
        <div className={cn('mt-0.5 text-[14.5px] font-medium break-all', mono && 'font-mono text-[13.5px] tracking-wide')}>{value}</div>
      </div>
      <button
        type="button"
        aria-label={`Copier ${label}`}
        onClick={async () => {
          await copyText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="grid size-9 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-surface-2 hover:text-ink"
      >
        {copied ? <Check className="size-4 text-positive" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}

export function DetailsSheet({ accountId, onClose }: { accountId?: string; onClose: () => void }) {
  const state = useBank();
  const [id, setId] = useState(accountId ?? state.primaryAccountId);
  const acc = state.accounts.find((a) => a.id === id && !a.archived) ?? state.accounts.find((a) => !a.archived)!;
  const holder = `${state.profile.firstName} ${state.profile.lastName}`;
  return (
    <Modal open onClose={onClose} title="Coordonnées bancaires" subtitle="Données de démonstration, volontairement invalides.">
      <div className="space-y-4">
        <Select value={acc.id} onChange={(e) => setId(e.target.value)} aria-label="Compte">
          {state.accounts
            .filter((a) => !a.archived)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
        </Select>
        <div className="flex gap-3 rounded-2xl border border-warning/25 bg-warning-soft p-3.5 text-[12.5px] leading-relaxed text-warning">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>Ces coordonnées n’existent pas et ne peuvent recevoir aucun paiement réel. Clé de contrôle « 00 » et code banque non numérique : tout système bancaire les rejettera.</span>
        </div>
        <div className="divide-y divide-line rounded-2xl border border-line px-4">
          <CopyRow label="Titulaire" value={holder} />
          <CopyRow label="Banque" value={BANK_LEGAL} />
          <CopyRow label="IBAN de démonstration (invalide)" value={acc.iban} mono />
          <CopyRow label="BIC de démonstration (invalide)" value={DEMO_BIC} mono />
          <CopyRow label="Identifiant de compte fictif" value={acc.number} mono />
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Transaction detail                                                   */
/* ------------------------------------------------------------------ */

const TYPE_LABEL: Record<string, string> = {
  deposit: 'Dépôt fictif',
  withdrawal: 'Retrait fictif',
  transfer_out: 'Virement émis',
  transfer_in: 'Virement reçu',
  card: 'Paiement par carte',
  income: 'Revenu',
  debit: 'Prélèvement',
  adjustment: 'Ajustement',
};

export function TxDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const open = useUI((s) => s.open);
  const navigate = useNavigate();
  const tx = state.transactions.find((t) => t.id === id);
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null);
  const [editingNote, setEditingNote] = useState(false);
  const [note, setNote] = useState(tx?.note ?? '');

  if (!tx)
    return (
      <Modal open onClose={onClose} title="Opération introuvable">
        <p className="text-[14px] text-ink-2">Cette opération a été supprimée de l’historique.</p>
      </Modal>
    );

  const acc = state.accounts.find((a) => a.id === tx.accountId);
  const card = tx.cardId ? state.cards.find((c) => c.id === tx.cardId) : undefined;
  const cancel = E.canCancel(state, tx);
  const positive = tx.amount > 0;
  const ben = tx.beneficiaryId ? state.beneficiaries.find((b) => b.id === tx.beneficiaryId) : undefined;

  return (
    <Modal open onClose={onClose} title=" " size="md">
      <div className="-mt-6 flex flex-col items-center text-center">
        <TxIcon tx={tx} size={56} />
        <div className="mt-3 text-[15px] font-medium">{tx.counterparty}</div>
        <div className={cn('tnum mt-1 text-[34px] font-semibold tracking-[-0.03em]', positive && 'text-positive', tx.status === 'cancelled' && 'text-ink-3 line-through')}>
          <Money cents={tx.amount} sign={positive} />
        </div>
        <div className="mt-2 flex items-center gap-2">
          {tx.status === 'completed' && <Badge tone="positive">Effectuée</Badge>}
          {tx.status === 'pending' && <Badge tone="warning">En attente</Badge>}
          {tx.status === 'cancelled' && <Badge>Annulée</Badge>}
          <Badge tone="accent">Simulation</Badge>
        </div>
      </div>

      <div className="mt-6 divide-y divide-line rounded-2xl border border-line px-4">
        <Row label="Type">{TYPE_LABEL[tx.type]}</Row>
        <Row label="Description">{tx.description}</Row>
        <Row label="Date">{fullDate(tx.date)}</Row>
        <Row label="Compte">{acc?.name ?? '—'}</Row>
        {card && <Row label="Carte">{`${card.label} · •••• ${card.last4}`}</Row>}
        {ben && <Row label="Bénéficiaire">{ben.name}</Row>}
        <div className="flex items-center justify-between gap-4 py-2.5 text-[14px]">
          <span className="text-ink-3">Catégorie</span>
          <div className="flex items-center gap-2">
            <CategoryDot category={tx.category} />
            <select
              aria-label="Catégorie"
              value={tx.category}
              onChange={(e) => {
                run((s) => E.updateTransaction(s, tx.id, { category: e.target.value as Category }));
                toast({ tone: 'success', title: 'Catégorie mise à jour', body: `Classée en « ${CATEGORY_MAP[e.target.value as Category].label} ». Les statistiques sont recalculées.` });
              }}
              className="cursor-pointer appearance-none rounded-lg bg-transparent py-1 pr-1 text-right font-medium outline-none hover:bg-surface-2"
            >
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="py-3 text-[14px]">
          <div className="flex items-center justify-between">
            <span className="text-ink-3">Note</span>
            {!editingNote && (
              <button type="button" onClick={() => setEditingNote(true)} className="text-[13px] font-medium text-accent-ink">
                {tx.note ? 'Modifier' : 'Ajouter'}
              </button>
            )}
          </div>
          {editingNote ? (
            <div className="mt-2 space-y-2">
              <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} data-autofocus />
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setEditingNote(false)}>
                  Annuler
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    run((s) => E.updateTransaction(s, tx.id, { note: note.trim() || undefined }));
                    setEditingNote(false);
                  }}
                >
                  Enregistrer
                </Button>
              </div>
            </div>
          ) : (
            tx.note && <p className="mt-1 text-ink-2">{tx.note}</p>
          )}
        </div>
        <Row label="Référence">
          <span className="font-mono text-[12.5px]">{tx.reference}</span>
        </Row>
        <Row label="Identifiant">
          <span className="font-mono text-[11.5px] text-ink-3">{tx.id}</span>
        </Row>
        {tx.status !== 'completed' && (
          <Row label="Statut">
            <StatusTag tx={tx} />
          </Row>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {ben && tx.status !== 'cancelled' && (
          <Button variant="secondary" className="flex-1" onClick={() => open({ type: 'transfer', to: { kind: 'beneficiary', id: ben.id }, fromId: tx.accountId, amount: -tx.amount })}>
            Renvoyer
          </Button>
        )}
        {tx.status !== 'cancelled' && cancel.ok && (
          <Button variant="danger" className="flex-1" icon={<Ban className="size-4" />} onClick={() => setConfirm('cancel')}>
            Annuler l’opération
          </Button>
        )}
        {tx.status === 'cancelled' && (
          <Button variant="danger" className="flex-1" icon={<Trash2 className="size-4" />} onClick={() => setConfirm('delete')}>
            Supprimer de l’historique
          </Button>
        )}
        {acc && (
          <Button
            variant="ghost"
            className="flex-1"
            onClick={() => {
              onClose();
              navigate(`/comptes/${acc.id}`);
            }}
          >
            Voir le compte
          </Button>
        )}
      </div>
      {!cancel.ok && tx.status !== 'cancelled' && <p className="mt-3 text-center text-[12px] text-ink-3">{cancel.reason}</p>}
      <p className="mt-3 text-center text-[11.5px] text-ink-3">Opération simulée — ce détail ne constitue pas un justificatif bancaire.</p>

      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        danger
        title="Annuler cette opération ?"
        confirmLabel="Annuler l’opération"
        body={
          <>
            {formatMoney(Math.abs(tx.amount))} {positive ? 'seront retirés de' : 'seront recrédités sur'} « {acc?.name} »{tx.groupId ? ', et l’autre compte du virement interne sera ajusté' : ''}. L’opération restera visible comme annulée.
          </>
        }
        onConfirm={() => {
          const r = run((s) => E.cancelTransaction(s, tx.id));
          toast(r.ok ? { tone: 'success', title: 'Opération annulée', body: 'Les soldes ont été recalculés.' } : { tone: 'error', title: 'Annulation impossible', body: r.error });
        }}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        danger
        title="Supprimer de l’historique ?"
        confirmLabel="Supprimer"
        body="Cette opération annulée sera définitivement retirée de l’historique. Les soldes ne changent pas."
        onConfirm={() => {
          const r = run((s) => E.deleteTransaction(s, tx.id));
          if (r.ok) {
            onClose();
            toast({ tone: 'success', title: 'Opération supprimée' });
          } else toast({ tone: 'error', title: 'Suppression impossible', body: r.error });
        }}
      />
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Modal host                                                           */
/* ------------------------------------------------------------------ */

import { MoneyFlow } from './MoneyFlow';
import { TransferFlow } from './TransferFlow';

export function ModalHost() {
  const current = useUI((s) => s.modal);
  const [last, setLast] = useState(current);
  useEffect(() => {
    if (current) setLast(current);
    else {
      const t = setTimeout(() => setLast(null), 380);
      return () => clearTimeout(t);
    }
  }, [current]);
  const modal = current ?? last;
  if (!modal) return null;
  return <ModalOpenContext.Provider value={!!current}>{renderModal(modal)}</ModalOpenContext.Provider>;
}

function renderModal(modal: ModalSpec) {
  const close = useUI.getState().close;
  switch (modal.type) {
    case 'money':
      return <MoneyFlow key="money" mode={modal.mode} accountId={modal.accountId} onClose={close} />;
    case 'transfer':
      return <TransferFlow key={JSON.stringify(modal)} fromId={modal.fromId} to={modal.to} amount={modal.amount} onClose={close} />;
    case 'request':
      return <RequestFlow onClose={close} />;
    case 'details':
      return <DetailsSheet accountId={modal.accountId} onClose={close} />;
    case 'tx':
      return <TxDetail key={modal.id} id={modal.id} onClose={close} />;
    default:
      return null;
  }
}

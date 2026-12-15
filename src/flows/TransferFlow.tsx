import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ChevronRight, Plus, Search, Star, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ACCOUNT_COLORS } from '../domain/catalog';
import * as E from '../domain/engine';
import { availableOf, balanceOf, type TransferTarget } from '../domain/engine';
import { formatMoney, parseAmount } from '../domain/money';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { AmountInput } from '../components/AmountInput';
import { Avatar } from '../components/brand';
import { Modal } from '../components/ui/Modal';
import { Button, Field, Input, Money, Row, SuccessMark, Textarea } from '../components/ui/primitives';
import { AccountGlyph, AccountPicker, stepMotion } from './MoneyFlow';

type Step = 'recipient' | 'newBen' | 'amount' | 'note' | 'review' | 'processing' | 'done';
const ORDER: Step[] = ['recipient', 'amount', 'note', 'review'];

export function TransferFlow({ fromId, to, amount, onClose }: { fromId?: string; to?: TransferTarget; amount?: number; onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(to ? 'amount' : 'recipient');
  const [target, setTarget] = useState<TransferTarget | undefined>(to);
  const [from, setFrom] = useState(() => {
    const f = fromId ?? state.primaryAccountId;
    return to?.kind === 'account' && to.id === f ? state.accounts.find((a) => !a.archived && a.id !== f)?.id ?? f : f;
  });
  const [value, setValue] = useState(amount ? String(amount / 100).replace('.', ',') : '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [newBen, setNewBen] = useState({ name: '', bank: '', email: '' });
  const [benError, setBenError] = useState<string | null>(null);
  const [result, setResult] = useState<{ txId: string; reference: string } | null>(null);

  const cents = parseAmount(value);
  const accounts = state.accounts.filter((a) => !a.archived);
  const fromAcc = accounts.find((a) => a.id === from);
  const recipient = useMemo(() => {
    if (!target) return null;
    if (target.kind === 'account') {
      const a = accounts.find((x) => x.id === target.id);
      return a ? { name: a.name, sub: 'Mon compte Velora · crédit immédiat', internal: true, color: a.color, account: a } : null;
    }
    const b = state.beneficiaries.find((x) => x.id === target.id);
    return b ? { name: b.name, sub: b.bank, internal: false, color: b.color, account: null } : null;
  }, [target, accounts, state.beneficiaries]);

  const available = availableOf(state, from);
  const amountError = (() => {
    if (!value) return null;
    if (cents === null || cents <= 0) return 'Montant invalide.';
    if (cents > available) return `Solde insuffisant : ${formatMoney(Math.max(0, available))} disponibles.`;
    return null;
  })();

  const q = query.trim().toLowerCase();
  const bens = [...state.beneficiaries].filter((b) => !q || b.name.toLowerCase().includes(q)).sort((a, b) => Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name));
  const ownAccounts = accounts.filter((a) => !q || a.name.toLowerCase().includes(q));

  const pick = (t: TransferTarget) => {
    setTarget(t);
    if (t.kind === 'account' && t.id === from) {
      const alt = accounts.find((a) => a.id !== t.id);
      if (alt) setFrom(alt.id);
    }
    setStep('amount');
  };

  const saveBen = () => {
    const r = run((s) => E.saveBeneficiary(s, { ...newBen, color: ACCOUNT_COLORS[s.beneficiaries.length % ACCOUNT_COLORS.length] }));
    if (!r.ok) return setBenError(r.error);
    toast({ tone: 'success', title: 'Bénéficiaire ajouté', body: `${newBen.name.trim()} a été ajouté à vos bénéficiaires fictifs.` });
    pick({ kind: 'beneficiary', id: r.info!.beneficiaryId as string });
  };

  const confirm = () => {
    if (!target || !cents) return;
    setStep('processing');
    setTimeout(() => {
      const r = run((s) => E.transfer(s, { fromId: from, to: target, amount: cents, note }));
      if (r.ok) {
        setResult({ txId: r.info!.txId as string, reference: r.info!.reference as string });
        setStep('done');
      } else {
        setError(r.error);
        setStep('amount');
        toast({ tone: 'error', title: 'Virement refusé', body: r.error });
      }
    }, 1100);
  };

  const idx = ORDER.indexOf(step === 'newBen' ? 'recipient' : step);
  const back: Partial<Record<Step, Step>> = { newBen: 'recipient', amount: 'recipient', note: 'amount', review: 'note' };
  const titles: Partial<Record<Step, string>> = { recipient: 'À qui envoyer ?', newBen: 'Nouveau bénéficiaire', amount: 'Montant', note: 'Motif', review: 'Récapitulatif' };

  const footer = (() => {
    switch (step) {
      case 'newBen':
        return (
          <Button full size="lg" onClick={saveBen} disabled={newBen.name.trim().length < 2}>
            Enregistrer et continuer
          </Button>
        );
      case 'amount':
        return (
          <Button full size="lg" disabled={!cents || !!amountError || !fromAcc} onClick={() => setStep('note')}>
            Continuer
          </Button>
        );
      case 'note':
        return (
          <Button full size="lg" onClick={() => setStep('review')}>
            {note.trim() ? 'Continuer' : 'Passer cette étape'}
          </Button>
        );
      case 'review':
        return (
          <Button full size="lg" variant="accent" onClick={confirm}>
            Confirmer le virement simulé
          </Button>
        );
      case 'done':
        return (
          <div className="flex gap-2.5">
            <Button
              size="lg"
              variant="secondary"
              className="flex-1"
              onClick={() => {
                onClose();
                navigate(`/historique?tx=${result?.txId}`);
              }}
            >
              Voir l’opération
            </Button>
            <Button size="lg" className="flex-1" onClick={onClose}>
              Terminé
            </Button>
          </div>
        );
      default:
        return undefined;
    }
  })();

  return (
    <Modal
      open
      onClose={onClose}
      locked={step === 'processing'}
      bare={step === 'processing' || step === 'done'}
      title={titles[step]}
      subtitle={idx >= 0 ? `Étape ${idx + 1} sur 4 · virement simulé` : undefined}
      onBack={back[step] && !(step === 'amount' && to && !target) ? () => setStep(back[step]!) : undefined}
      footer={footer}
    >
      {idx >= 0 && (
        <div className="mb-4 flex gap-1.5" aria-hidden>
          {ORDER.map((s, i) => (
            <div key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
              <motion.div className="h-full rounded-full bg-accent" initial={false} animate={{ width: i <= idx ? '100%' : '0%' }} transition={{ duration: 0.35 }} />
            </div>
          ))}
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        {step === 'recipient' && (
          <motion.div key="recipient" {...stepMotion}>
            <Input data-autofocus leading={<Search className="size-4" />} placeholder="Rechercher un bénéficiaire ou un compte" value={query} onChange={(e) => setQuery(e.target.value)} />
            <button type="button" onClick={() => setStep('newBen')} className="mt-3 flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
              <span className="grid size-10 place-items-center rounded-full bg-accent-soft text-accent">
                <UserPlus className="size-[18px]" />
              </span>
              <span className="flex-1 text-[14px] font-medium">Nouveau bénéficiaire</span>
              <ChevronRight className="size-4 text-ink-3" />
            </button>
            {ownAccounts.length > 1 && (
              <>
                <div className="mt-4 mb-1 px-1 text-[12px] font-medium tracking-wide text-ink-3 uppercase">Mes comptes</div>
                {ownAccounts.map((a) => (
                  <button key={a.id} type="button" onClick={() => pick({ kind: 'account', id: a.id })} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
                    <AccountGlyph account={a} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium">{a.name}</span>
                      <span className="block text-[12.5px] text-ink-3">
                        <Money cents={balanceOf(state, a.id)} />
                      </span>
                    </span>
                    <ChevronRight className="size-4 text-ink-3" />
                  </button>
                ))}
              </>
            )}
            <div className="mt-4 mb-1 px-1 text-[12px] font-medium tracking-wide text-ink-3 uppercase">Bénéficiaires</div>
            {bens.length === 0 && <p className="px-2 py-6 text-center text-[13.5px] text-ink-3">Aucun résultat pour « {query} ».</p>}
            {bens.map((b) => (
              <button key={b.id} type="button" onClick={() => pick({ kind: 'beneficiary', id: b.id })} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
                <Avatar name={b.name} color={b.color} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 truncate text-[14px] font-medium">
                    {b.name}
                    {b.favorite && <Star className="size-3 fill-warning text-warning" />}
                  </span>
                  <span className="block truncate text-[12.5px] text-ink-3">{b.bank}</span>
                </span>
                <ChevronRight className="size-4 text-ink-3" />
              </button>
            ))}
          </motion.div>
        )}

        {step === 'newBen' && (
          <motion.div key="newBen" {...stepMotion} className="space-y-4">
            <Field label="Nom complet" htmlFor="bn" error={benError}>
              <Input
                id="bn"
                data-autofocus
                value={newBen.name}
                maxLength={40}
                onChange={(e) => {
                  setNewBen({ ...newBen, name: e.target.value });
                  setBenError(null);
                }}
                placeholder="Ex. Jeanne Morel"
              />
            </Field>
            <Field label="Banque (fictive)" htmlFor="bb">
              <Input id="bb" value={newBen.bank} onChange={(e) => setNewBen({ ...newBen, bank: e.target.value })} placeholder="Banque fictive" maxLength={40} />
            </Field>
            <Field label="Email (facultatif)" htmlFor="be">
              <Input id="be" type="email" value={newBen.email} onChange={(e) => setNewBen({ ...newBen, email: e.target.value })} placeholder="nom@exemple.demo" />
            </Field>
            <p className="rounded-xl bg-surface-2 p-3 text-[12.5px] leading-relaxed text-ink-3">
              Un IBAN de démonstration, volontairement invalide, sera généré automatiquement. Aucun virement réel ne peut être émis.
            </p>
          </motion.div>
        )}

        {step === 'amount' && recipient && (
          <motion.div key="amount" {...stepMotion} className="space-y-5">
            <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
              {recipient.account ? <AccountGlyph account={recipient.account} size={38} /> : <Avatar name={recipient.name} color={recipient.color} size={38} />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-medium">{recipient.name}</div>
                <div className="truncate text-[12.5px] text-ink-3">{recipient.sub}</div>
              </div>
              <button type="button" onClick={() => setStep('recipient')} className="text-[13px] font-medium text-accent-ink">
                Modifier
              </button>
            </div>
            <AmountInput
              value={value}
              onChange={(v) => {
                setValue(v);
                setError(null);
              }}
              error={error ?? amountError}
              quick={[20, 50, 100, 250]}
            />
            <AccountPicker label="Depuis le compte" value={from} onChange={setFrom} exclude={target?.kind === 'account' ? target.id : undefined} />
          </motion.div>
        )}

        {step === 'note' && (
          <motion.div key="note" {...stepMotion} className="space-y-4">
            <Field label="Motif (facultatif)" hint={`${note.length}/140 caractères`} htmlFor="note">
              <Textarea id="note" data-autofocus maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex. Remboursement du dîner" />
            </Field>
            <div className="flex flex-wrap gap-2">
              {['Remboursement', 'Loyer', 'Cadeau', 'Restaurant', 'Courses', 'Épargne'].map((s) => (
                <button key={s} type="button" onClick={() => setNote(s)} className="h-8 rounded-full border border-line-strong px-3 text-[13px] text-ink-2 hover:bg-surface-2 hover:text-ink">
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {step === 'review' && recipient && fromAcc && cents && (
          <motion.div key="review" {...stepMotion}>
            <div className="flex flex-col items-center pt-1 pb-5 text-center">
              <div className="text-[13px] text-ink-3">Vous envoyez</div>
              <div className="tnum mt-1 text-[38px] font-semibold tracking-[-0.035em]">{formatMoney(cents)}</div>
            </div>
            <div className="relative rounded-2xl border border-line">
              <div className="flex items-center gap-3 p-3.5">
                <AccountGlyph account={fromAcc} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-ink-3">De</div>
                  <div className="truncate text-[14px] font-medium">{fromAcc.name}</div>
                </div>
                <Money cents={balanceOf(state, from) - cents} className="text-[12.5px] text-ink-3" />
              </div>
              <div className="absolute top-1/2 left-[30px] z-10 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink-3">
                <ArrowDown className="size-3.5" />
              </div>
              <div className="h-px bg-line" />
              <div className="flex items-center gap-3 p-3.5">
                {recipient.account ? <AccountGlyph account={recipient.account} size={38} /> : <Avatar name={recipient.name} color={recipient.color} size={38} />}
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-ink-3">À</div>
                  <div className="truncate text-[14px] font-medium">{recipient.name}</div>
                </div>
              </div>
            </div>
            <div className="mt-3 divide-y divide-line rounded-2xl border border-line px-4">
              <Row label="Motif">{note.trim() || <span className="text-ink-3">—</span>}</Row>
              <Row label="Type">{recipient.internal ? 'Virement interne' : 'Virement externe simulé'}</Row>
              <Row label="Délai">Instantané (simulation)</Row>
              <Row label="Frais">0,00 €</Row>
            </div>
            <p className="mt-4 text-center text-[12.5px] leading-relaxed text-ink-3">
              {recipient.internal ? 'Le compte destinataire sera crédité immédiatement.' : 'Aucun argent réel ne sera envoyé : seul votre solde fictif est débité.'}
            </p>
          </motion.div>
        )}

        {step === 'processing' && (
          <motion.div key="proc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-16">
            <div className="size-12 animate-spin rounded-full border-[3px] border-surface-3 border-t-accent" />
            <p className="mt-5 text-[14px] font-medium">Envoi du virement simulé…</p>
            <p className="mt-1 text-[12.5px] text-ink-3">Vérification du solde et enregistrement</p>
          </motion.div>
        )}

        {step === 'done' && recipient && cents && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center pt-10 pb-2 text-center">
            <SuccessMark />
            <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">Virement envoyé</h3>
            <p className="mt-1.5 max-w-xs text-[14px] text-ink-2">
              {formatMoney(cents)} vers {recipient.name}.
            </p>
            <div className="mt-5 w-full divide-y divide-line rounded-2xl border border-line px-4 text-left">
              <Row label="Référence">
                <span className="font-mono text-[13px]">{result?.reference}</span>
              </Row>
              <Row label="Nouveau solde">
                <Money cents={balanceOf(state, from)} />
              </Row>
            </div>
            <p className="mt-3 text-[11.5px] text-ink-3">Confirmation de simulation — sans valeur bancaire.</p>
          </motion.div>
        )}
      </AnimatePresence>
      {step === 'recipient' && state.beneficiaries.length === 0 && accounts.length < 2 && (
        <div className="mt-2 text-center">
          <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setStep('newBen')}>
            Ajouter un bénéficiaire
          </Button>
        </div>
      )}
    </Modal>
  );
}

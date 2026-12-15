import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react';
import { useState } from 'react';
import { availableOf, balanceOf } from '../domain/engine';
import * as E from '../domain/engine';
import { formatMoney, parseAmount } from '../domain/money';
import type { Account } from '../domain/types';
import { cn } from '../lib/format';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { AmountInput } from '../components/AmountInput';
import { Modal } from '../components/ui/Modal';
import { Button, Money, Row, SuccessMark } from '../components/ui/primitives';

export const stepMotion = {
  initial: { opacity: 0, x: 24 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -24 },
  transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const },
};

export function AccountGlyph({ account, size = 36 }: { account: Pick<Account, 'color' | 'kind' | 'name'>; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-xl font-semibold text-white" style={{ width: size, height: size, background: account.color, fontSize: size * 0.4 }}>
      {account.name.charAt(0).toUpperCase()}
    </span>
  );
}

export function AccountPicker({ value, onChange, exclude, label }: { value: string; onChange: (id: string) => void; exclude?: string; label?: string }) {
  const state = useBank();
  const accounts = state.accounts.filter((a) => !a.archived && a.id !== exclude);
  return (
    <div>
      {label && <div className="mb-2 text-[13px] font-medium text-ink-2">{label}</div>}
      <div className="space-y-1.5" role="radiogroup">
        {accounts.map((a) => {
          const active = a.id === value;
          return (
            <button
              key={a.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(a.id)}
              className={cn('flex w-full items-center gap-3 rounded-2xl border p-2.5 pr-3.5 text-left transition-colors', active ? 'border-accent bg-accent-soft/60' : 'border-line hover:bg-surface-2')}
            >
              <AccountGlyph account={a} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{a.name}</span>
                <span className="block text-[12.5px] text-ink-3">
                  Solde <Money cents={balanceOf(state, a.id)} />
                </span>
              </span>
              <span className={cn('grid size-5 place-items-center rounded-full border transition-colors', active ? 'border-accent bg-accent text-white' : 'border-line-strong')}>{active && <Check className="size-3" strokeWidth={3} />}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

type Step = 'form' | 'confirm' | 'processing' | 'done';

export function MoneyFlow({ mode, accountId, onClose }: { mode: 'deposit' | 'withdraw'; accountId?: string; onClose: () => void }) {
  const state = useBank();
  const run = useBank((s) => s.run);
  const [step, setStep] = useState<Step>('form');
  const [account, setAccount] = useState(accountId ?? state.primaryAccountId);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const cents = parseAmount(value);
  const deposit = mode === 'deposit';
  const acc = state.accounts.find((a) => a.id === account);
  const available = availableOf(state, account);

  const validate = (): string | null => {
    if (!value) return 'Saisissez un montant.';
    if (cents === null || cents <= 0) return 'Montant invalide.';
    if (cents > 1_000_000_00) return 'Maximum 1 000 000 € par opération simulée.';
    if (!deposit && cents > available) return `Solde insuffisant : ${formatMoney(Math.max(0, available))} disponibles.`;
    return null;
  };
  const liveError = touched ? validate() : !deposit && cents && cents > available ? `Solde insuffisant : ${formatMoney(Math.max(0, available))} disponibles.` : null;

  const next = () => {
    setTouched(true);
    const err = validate();
    setError(err);
    if (!err) setStep('confirm');
  };

  const confirm = () => {
    setStep('processing');
    setTimeout(() => {
      const r = run((s) => (deposit ? E.deposit(s, { accountId: account, amount: cents! }) : E.withdraw(s, { accountId: account, amount: cents! })));
      if (r.ok) setStep('done');
      else {
        setError(r.error);
        setStep('form');
        toast({ tone: 'error', title: 'Opération refusée', body: r.error });
      }
    }, 850);
  };

  const title = deposit ? 'Ajouter de l’argent' : 'Retirer de l’argent';
  return (
    <Modal
      open
      onClose={onClose}
      locked={step === 'processing'}
      title={step === 'done' || step === 'processing' ? undefined : step === 'confirm' ? 'Confirmer l’opération' : title}
      subtitle={step === 'form' ? 'Opération simulée — aucun mouvement d’argent réel.' : undefined}
      onBack={step === 'confirm' ? () => setStep('form') : undefined}
      bare={step === 'done' || step === 'processing'}
      footer={
        step === 'form' ? (
          <Button full size="lg" onClick={next} disabled={!value}>
            Continuer
          </Button>
        ) : step === 'confirm' ? (
          <Button full size="lg" variant="accent" onClick={confirm}>
            {deposit ? 'Confirmer le dépôt' : 'Confirmer le retrait'}
          </Button>
        ) : step === 'done' ? (
          <Button full size="lg" onClick={onClose}>
            Terminé
          </Button>
        ) : undefined
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {step === 'form' && (
          <motion.div key="form" {...stepMotion} className="space-y-6 pt-3">
            <AmountInput
              value={value}
              onChange={(v) => {
                setValue(v);
                setError(null);
              }}
              error={error ?? liveError}
              quick={[50, 100, 250, 500, 1000]}
            />
            {!deposit && (
              <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3.5 py-2.5 text-[13px]">
                <span className="text-ink-3">Disponible{state.settings.allowOverdraft ? ' (découvert inclus)' : ''}</span>
                <Money cents={Math.max(0, available)} className="font-medium" />
              </div>
            )}
            <AccountPicker value={account} onChange={setAccount} label={deposit ? 'Créditer le compte' : 'Débiter le compte'} />
          </motion.div>
        )}
        {step === 'confirm' && acc && cents && (
          <motion.div key="confirm" {...stepMotion} className="pt-2">
            <div className="flex flex-col items-center py-4">
              <span className={cn('grid size-12 place-items-center rounded-2xl', deposit ? 'bg-positive-soft text-positive' : 'bg-surface-2 text-ink')}>
                {deposit ? <ArrowDownLeft className="size-6" /> : <ArrowUpRight className="size-6" />}
              </span>
              <div className="tnum mt-3 text-[34px] font-semibold tracking-[-0.03em]">
                {deposit ? '+' : '−'}
                {formatMoney(cents)}
              </div>
            </div>
            <div className="divide-y divide-line rounded-2xl border border-line px-4">
              <Row label="Opération">{deposit ? 'Dépôt fictif' : 'Retrait fictif'}</Row>
              <Row label="Compte">{acc.name}</Row>
              <Row label="Solde actuel">
                <Money cents={balanceOf(state, account)} />
              </Row>
              <Row label="Solde après">
                <Money cents={balanceOf(state, account) + (deposit ? cents : -cents)} />
              </Row>
            </div>
            <p className="mt-4 text-center text-[12.5px] text-ink-3">Cette opération est simulée : aucun argent réel n’est déplacé.</p>
          </motion.div>
        )}
        {step === 'processing' && (
          <motion.div key="proc" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-16">
            <div className="size-12 animate-spin rounded-full border-[3px] border-surface-3 border-t-accent" />
            <p className="mt-5 text-[14px] font-medium">Traitement de l’opération simulée…</p>
          </motion.div>
        )}
        {step === 'done' && acc && cents && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center pt-10 pb-4 text-center">
            <SuccessMark />
            <h3 className="mt-5 text-[20px] font-semibold tracking-[-0.02em]">{deposit ? 'Argent ajouté' : 'Retrait effectué'}</h3>
            <p className="mt-1.5 max-w-xs text-[14px] text-ink-2">
              {formatMoney(cents)} {deposit ? 'ont été crédités sur' : 'ont été débités de'} « {acc.name} ».
            </p>
            <div className="mt-5 rounded-full bg-surface-2 px-4 py-2 text-[13px]">
              Nouveau solde : <Money cents={balanceOf(state, account)} className="font-semibold" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

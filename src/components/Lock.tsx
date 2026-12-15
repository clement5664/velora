import { motion, useAnimationControls } from 'framer-motion';
import { Delete, Fingerprint, KeyRound, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn, haptic } from '../lib/format';
import { bioAvailable, blockedFor, checkPin, disableBio, enableBio, PIN_LENGTH, removeLock, setPin, unlockWithBio, useLock } from '../lib/lock';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { Logo } from './brand';
import { ConfirmDialog, Modal } from './ui/Modal';
import { Button, Toggle } from './ui/primitives';

/* ------------------------------------------------------------------ */
/* Pavé numérique                                                      */
/* ------------------------------------------------------------------ */

function PinPad({ title, hint, error, onComplete, extra, disabled }: { title: string; hint?: ReactNode; error?: string; onComplete: (pin: string) => Promise<boolean | void> | boolean | void; extra?: ReactNode; disabled?: boolean }) {
  const [pin, setPinValue] = useState('');
  const [busy, setBusy] = useState(false);
  const shake = useAnimationControls();
  const pinRef = useRef('');

  const press = async (d: string) => {
    if (busy || disabled || pinRef.current.length >= PIN_LENGTH) return;
    haptic(6);
    const next = pinRef.current + d;
    pinRef.current = next;
    setPinValue(next);
    if (next.length === PIN_LENGTH) {
      setBusy(true);
      const res = await onComplete(next);
      setBusy(false);
      if (res === false) {
        haptic(60);
        void shake.start({ x: [0, -12, 12, -8, 8, -4, 0], transition: { duration: 0.4 } });
      }
      pinRef.current = '';
      setPinValue('');
    }
  };
  const back = () => {
    pinRef.current = pinRef.current.slice(0, -1);
    setPinValue(pinRef.current);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) void press(e.key);
      else if (e.key === 'Backspace') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  const keyCls = 'grid size-[72px] place-items-center rounded-full text-[26px] font-medium tracking-[-0.02em] transition-colors active:bg-surface-3 hover:bg-surface-2 disabled:opacity-40';

  return (
    <div className="flex flex-col items-center">
      <div className="text-[18px] font-semibold tracking-[-0.02em]">{title}</div>
      <div className="mt-1.5 min-h-5 text-center text-[13.5px] text-ink-3">{error ? <span className="text-negative">{error}</span> : hint}</div>
      <motion.div animate={shake} className="my-7 flex gap-4" aria-label={`${pin.length} chiffres saisis sur ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => (
          <span key={i} className={cn('size-3.5 rounded-full border-2 transition-colors', i < pin.length ? 'border-ink bg-ink' : 'border-line-strong')} />
        ))}
      </motion.div>
      <div className="grid grid-cols-3 gap-x-6 gap-y-3">
        {keys.map((k) => (
          <button key={k} type="button" className={keyCls} onClick={() => void press(k)} disabled={disabled}>
            {k}
          </button>
        ))}
        <div className="grid size-[72px] place-items-center">{extra}</div>
        <button type="button" className={keyCls} onClick={() => void press('0')} disabled={disabled}>
          0
        </button>
        <button type="button" aria-label="Effacer" className={cn(keyCls, 'text-ink-2')} onClick={back}>
          <Delete className="size-6" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Écran de verrouillage                                               */
/* ------------------------------------------------------------------ */

export function LockGate({ children }: { children: ReactNode }) {
  const { locked } = useLock();
  return locked ? <LockScreen /> : <>{children}</>;
}

function LockScreen() {
  const { hasBio } = useLock();
  const firstName = useBank((s) => s.profile.firstName);
  const reset = useBank((s) => s.reset);
  const [error, setError] = useState<string>();
  const [wait, setWait] = useState(blockedFor());
  const [forgot, setForgot] = useState(false);
  const tried = useRef(false);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setInterval(() => setWait(blockedFor()), 500);
    return () => window.clearInterval(id);
  }, [wait]);

  // Propose l'empreinte dès l'ouverture.
  useEffect(() => {
    if (hasBio && !tried.current) {
      tried.current = true;
      void unlockWithBio();
    }
  }, [hasBio]);

  const onPin = async (pin: string) => {
    if (blockedFor() > 0) return false;
    const good = await checkPin(pin);
    if (!good) {
      const w = blockedFor();
      setWait(w);
      setError(w > 0 ? undefined : 'Code incorrect');
    }
    return good;
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-between bg-bg px-6 pt-[calc(env(safe-area-inset-top)+3rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <Logo />
      <PinPad
        title={firstName ? `Bonjour ${firstName}` : 'Bonjour'}
        hint={wait > 0 ? `Trop d’essais. Réessayez dans ${Math.ceil(wait / 1000)} s.` : 'Saisissez votre code'}
        error={wait > 0 ? undefined : error}
        disabled={wait > 0}
        onComplete={onPin}
        extra={
          hasBio ? (
            <button type="button" aria-label="Déverrouiller avec l’empreinte" onClick={() => void unlockWithBio()} className="grid size-[72px] place-items-center rounded-full text-accent hover:bg-surface-2">
              <Fingerprint className="size-8" />
            </button>
          ) : null
        }
      />
      <button type="button" onClick={() => setForgot(true)} className="text-[13.5px] font-medium text-ink-3 hover:text-ink">
        Code oublié ?
      </button>
      <ConfirmDialog
        open={forgot}
        onClose={() => setForgot(false)}
        danger
        title="Code oublié"
        confirmLabel="Réinitialiser"
        body="Le code ne peut pas être récupéré. Vous pouvez réinitialiser l’appli : le verrouillage et toutes les données de cet appareil seront effacés."
        onConfirm={() => {
          reset();
          removeLock();
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Réglages (Profil)                                                   */
/* ------------------------------------------------------------------ */

function PinSetup({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (open) {
      setFirst(null);
      setError(undefined);
    }
  }, [open]);
  return (
    <Modal open={open} onClose={onClose} title="Code de déverrouillage" size="sm">
      <div className="py-2">
        <PinPad
          key={first ? 'confirm' : 'new'}
          title={first ? 'Confirmez le code' : `Choisissez un code à ${PIN_LENGTH} chiffres`}
          hint={first ? 'Saisissez-le une seconde fois' : 'Il sera demandé à chaque ouverture'}
          error={error}
          onComplete={async (pin) => {
            if (!first) {
              setFirst(pin);
              setError(undefined);
              return;
            }
            if (pin !== first) {
              setFirst(null);
              setError('Les deux codes ne correspondent pas. Recommencez.');
              return false;
            }
            await setPin(pin);
            toast({ tone: 'success', title: 'Code enregistré', body: 'Il sera demandé à l’ouverture de l’appli.' });
            onClose();
          }}
        />
      </div>
    </Modal>
  );
}

export function SecuritySettings({ Row }: { Row: (p: { title: string; description?: ReactNode; children: ReactNode }) => ReactNode }) {
  const { hasPin, hasBio } = useLock();
  const profile = useBank((s) => s.profile);
  const [setup, setSetup] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [bioOk, setBioOk] = useState(false);
  useEffect(() => {
    void bioAvailable().then(setBioOk);
  }, []);

  const toggleBio = async (v: boolean) => {
    if (!v) return disableBio();
    try {
      const ok = await enableBio(`${profile.firstName} ${profile.lastName}`.trim());
      if (ok) toast({ tone: 'success', title: 'Empreinte activée' });
    } catch {
      toast({ tone: 'error', title: 'Empreinte non activée', body: 'L’enregistrement a été annulé ou n’est pas possible sur cet appareil.' });
    }
  };

  return (
    <>
      <Row title="Code PIN" description={hasPin ? 'Demandé à chaque ouverture de l’appli' : 'Protégez l’accès à l’appli par un code'}>
        <Button size="sm" variant="secondary" onClick={() => setSetup(true)}>
          <KeyRound className="size-4" />
          {hasPin ? 'Modifier' : 'Créer'}
        </Button>
      </Row>
      <Row
        title="Empreinte digitale"
        description={!bioOk ? 'Non disponible sur cet appareil ou ce navigateur' : !hasPin ? 'Créez d’abord un code PIN' : 'Déverrouiller avec le capteur du téléphone'}
      >
        <Toggle label="Empreinte digitale" checked={hasBio} disabled={!bioOk || !hasPin} onChange={(v) => void toggleBio(v)} />
      </Row>
      {hasPin && (
        <Row title="Désactiver le verrouillage" description="L’appli s’ouvrira sans code">
          <Button size="sm" variant="danger" onClick={() => setConfirmOff(true)}>
            <ShieldCheck className="size-4" />
            Désactiver
          </Button>
        </Row>
      )}
      <PinSetup open={setup} onClose={() => setSetup(false)} />
      <ConfirmDialog open={confirmOff} onClose={() => setConfirmOff(false)} danger title="Désactiver le verrouillage ?" confirmLabel="Désactiver" body="Le code et l’empreinte ne seront plus demandés à l’ouverture." onConfirm={removeLock} />
    </>
  );
}

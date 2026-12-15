import { motion } from 'framer-motion';
import { Check, EllipsisVertical, Share, SquarePlus, Smartphone, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useInstall } from '../lib/pwa';
import { toast } from '../store/ui';
import { Modal } from './ui/Modal';
import { Button } from './ui/primitives';

function Step({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent-ink">{n}</span>
      <span className="pt-0.5 text-[14px] leading-relaxed text-ink-2">{children}</span>
    </li>
  );
}

const Kbd = ({ children }: { children: ReactNode }) => <span className="mx-0.5 inline-flex items-center gap-1 rounded-md bg-surface-2 px-1.5 py-0.5 align-middle text-[13px] font-medium text-ink">{children}</span>;

export function InstallSheet({ onClose }: { onClose: () => void }) {
  const { platform, inFrame } = useInstall();
  const [tab, setTab] = useState<'ios' | 'android'>(platform === 'android' ? 'android' : 'ios');
  return (
    <Modal open onClose={onClose} title="Installer Velora" subtitle="Ajoutez l’application à l’écran d’accueil de votre téléphone.">
      {inFrame && (
        <p className="mb-4 rounded-xl bg-warning-soft p-3 text-[12.5px] leading-relaxed text-warning">
          Vous consultez un aperçu intégré. Ouvrez d’abord l’adresse publique de Velora directement dans Safari ou Chrome sur votre téléphone.
        </p>
      )}
      <div className="mb-5 inline-flex w-full rounded-xl bg-surface-2 p-1">
        {(['ios', 'android'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`h-8 flex-1 rounded-[9px] text-[13px] font-medium ${tab === t ? 'bg-surface text-ink shadow-xs' : 'text-ink-3'}`}>
            {t === 'ios' ? 'iPhone' : 'Android'}
          </button>
        ))}
      </div>
      {tab === 'ios' ? (
        <ol className="space-y-4">
          <Step n={1}>Ouvrez Velora dans <strong className="font-medium text-ink">Safari</strong>.</Step>
          <Step n={2}>
            Touchez <Kbd><Share className="size-3.5" /> Partager</Kbd> en bas de l’écran.
          </Step>
          <Step n={3}>
            Choisissez <Kbd><SquarePlus className="size-3.5" /> Sur l’écran d’accueil</Kbd>, puis <Kbd>Ajouter</Kbd>.
          </Step>
          <Step n={4}>Lancez Velora depuis son icône : elle s’ouvre en plein écran, comme une application.</Step>
        </ol>
      ) : (
        <ol className="space-y-4">
          <Step n={1}>Ouvrez Velora dans <strong className="font-medium text-ink">Chrome</strong>.</Step>
          <Step n={2}>
            Touchez <Kbd><EllipsisVertical className="size-3.5" /></Kbd> en haut à droite.
          </Step>
          <Step n={3}>
            Choisissez <Kbd>Installer l’application</Kbd> (ou <Kbd>Ajouter à l’écran d’accueil</Kbd>).
          </Step>
          <Step n={4}>Velora apparaît avec vos autres applications et fonctionne même hors connexion.</Step>
        </ol>
      )}
      <p className="mt-6 text-[12px] leading-relaxed text-ink-3">Vos données fictives restent sur l’appareil. Chaque téléphone a sa propre simulation.</p>
    </Modal>
  );
}

/** Install entry point: native prompt on Android/desktop Chrome, guided steps elsewhere. */
export function useInstallAction() {
  const install = useInstall();
  const [sheet, setSheet] = useState(false);
  const run = async () => {
    if (install.canPrompt) {
      const ok = await install.prompt();
      if (ok) toast({ tone: 'success', title: 'Velora installée', body: 'Retrouvez-la sur votre écran d’accueil.' });
    } else setSheet(true);
  };
  return { ...install, run, sheet: sheet ? <InstallSheet onClose={() => setSheet(false)} /> : null };
}

const DISMISS_KEY = 'velora-install-dismissed';

/** Discreet banner on phones that are not yet running the installed app. */
export function InstallBanner() {
  const { installed, platform, run, sheet } = useInstallAction();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  if (installed || hidden || platform === 'desktop') return null;
  const dismiss = () => {
    setHidden(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* ignore */
    }
  };
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-3 rounded-[20px] border border-line bg-surface p-3 shadow-card">
      <img src="./icons/icon-192.png" alt="" className="size-11 rounded-[12px]" />
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold">Velora sur votre écran d’accueil</div>
        <div className="text-[12.5px] text-ink-3">Plein écran, hors connexion.</div>
      </div>
      <Button size="sm" variant="accent" onClick={run}>
        Installer
      </Button>
      <button type="button" aria-label="Masquer" onClick={dismiss} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2">
        <X className="size-4" />
      </button>
      {sheet}
    </motion.div>
  );
}

/** Settings row content for the Profile page. */
export function InstallSetting() {
  const { installed, run, sheet } = useInstallAction();
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <Smartphone className="size-5 shrink-0 text-ink-3" />
        <div>
          <div className="text-[14px] font-medium">Application mobile</div>
          <div className="mt-0.5 text-[12.5px] text-ink-3">{installed ? 'Velora est installée sur cet appareil.' : 'Installez Velora sur l’écran d’accueil (iPhone et Android).'}</div>
        </div>
      </div>
      {installed ? (
        <span className="flex items-center gap-1 text-[13px] font-medium text-positive">
          <Check className="size-4" /> Installée
        </span>
      ) : (
        <Button size="sm" variant="secondary" onClick={run}>
          Installer
        </Button>
      )}
      {sheet}
    </div>
  );
}

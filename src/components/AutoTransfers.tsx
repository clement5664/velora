import { BellRing, Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { VAPID_PUBLIC_KEY } from '../domain/autoTransfers';
import * as E from '../domain/engine';
import { copyText } from '../lib/format';
import { isStandalone, platform } from '../lib/pwa';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { Modal } from './ui/Modal';
import { Button, Toggle } from './ui/primitives';

const SUB_KEY = 'velora-push-subscription';

function urlB64ToUint8Array(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subscribe(): Promise<{ ok: true; json: string } | { ok: false; error: string }> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return platform() === 'ios' && !isStandalone()
      ? { ok: false, error: 'Sur iPhone, installe d’abord Velora sur l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre l’appli depuis son icône.' }
      : { ok: false, error: 'Ce navigateur ne prend pas en charge les notifications.' };
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return { ok: false, error: 'Notifications refusées. Autorise-les dans les réglages du téléphone pour Velora.' };
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC_KEY) });
  const json = JSON.stringify(sub.toJSON());
  localStorage.setItem(SUB_KEY, json);
  return { ok: true, json };
}

export function AutoTransferSetting() {
  const enabled = useBank((s) => !!s.autoTransfers?.enabled);
  const run = useBank((s) => s.run);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const onPush = async () => {
    setBusy(true);
    try {
      const r = await subscribe();
      if (r.ok) setCode(r.json);
      else toast({ tone: 'error', title: 'Notifications indisponibles', body: r.error });
    } catch {
      toast({ tone: 'error', title: 'Activation impossible', body: 'Réessaie depuis l’appli installée sur le téléphone.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between gap-4 py-3.5">
        <div className="min-w-0">
          <div className="text-[14px] font-medium">Virements automatiques</div>
          <div className="mt-0.5 text-[12.5px] text-ink-3">Un virement de 15 à 300 € reçu toutes les 30 minutes</div>
        </div>
        <Toggle label="Virements automatiques" checked={enabled} onChange={(v) => run((s) => E.setAutoTransfers(s, v))} />
      </div>
      {enabled && (
        <div className="flex items-center justify-between gap-4 py-3.5">
          <div className="min-w-0">
            <div className="text-[14px] font-medium">Notifications sur le téléphone</div>
            <div className="mt-0.5 text-[12.5px] text-ink-3">À faire une fois, depuis l’appli installée</div>
          </div>
          <Button size="sm" variant="secondary" onClick={onPush} disabled={busy}>
            <BellRing className="size-4" />
            Activer
          </Button>
        </div>
      )}
      <Modal open={!!code} onClose={() => setCode(null)} title="Dernière étape">
        <ol className="list-decimal space-y-2 pl-5 text-[14px] text-ink-2">
          <li>Appuie sur « Copier le code » ci-dessous.</li>
          <li>Sur GitHub, dans Settings → Secrets and variables → Actions, crée un secret nommé <span className="font-mono text-[12.5px]">PUSH_SUBSCRIPTION</span> et colle le code.</li>
          <li>Les notifications arrivent ensuite toutes les 30 minutes, même appli fermée.</li>
        </ol>
        <div className="mt-4 max-h-28 overflow-auto rounded-xl bg-surface-2 p-3 font-mono text-[11px] break-all text-ink-3">{code}</div>
        <Button
          className="mt-4 w-full"
          onClick={() => void copyText(code ?? '').then((ok) => { setCopied(ok); if (!ok) toast({ tone: 'error', title: 'Copie impossible' }); })}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? 'Code copié' : 'Copier le code'}
        </Button>
      </Modal>
    </>
  );
}

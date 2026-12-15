// Envoie la notification du créneau en cours. Lancé toutes les 30 min par .github/workflows/push.yml.
import webpush from 'web-push';
import { autoTransferFor, formatEuros, slotOf, VAPID_PUBLIC_KEY } from '../src/domain/autoTransfers.ts';

const priv = process.env.VAPID_PRIVATE_KEY?.trim();
const subRaw = process.env.PUSH_SUBSCRIPTION?.trim();
if (!priv || !subRaw) {
  console.log('Secrets VAPID_PRIVATE_KEY / PUSH_SUBSCRIPTION absents : rien à envoyer.');
  process.exit(0);
}

webpush.setVapidDetails('https://github.com/clement5664/velora', VAPID_PUBLIC_KEY, priv);
const t = autoTransferFor(slotOf(Date.now()));
const payload = JSON.stringify({ title: 'Virement reçu', body: `+${formatEuros(t.amount)} de ${t.sender}`, slot: t.slot });

try {
  const res = await webpush.sendNotification(JSON.parse(subRaw), payload, { TTL: 1800, urgency: 'high' });
  console.log('Envoyé', res.statusCode, payload);
} catch (e) {
  const err = e as { statusCode?: number; body?: string };
  console.error('Échec', err.statusCode, err.body ?? e);
  process.exit(1);
}

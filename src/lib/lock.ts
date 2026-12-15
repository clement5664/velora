/**
 * Verrouillage de l'appli : code PIN (jamais stocké en clair, seulement un hachage PBKDF2 salé)
 * et empreinte digitale / reconnaissance faciale via WebAuthn (capteur du téléphone).
 */
import { useSyncExternalStore } from 'react';

const KEY = 'velora-lock';
export const PIN_LENGTH = 4;
const MAX_TRIES = 5;
const LOCKOUT_MS = 30_000;
const RELOCK_AFTER_MS = 60_000;

interface LockConfig {
  salt: string;
  hash: string;
  bioId?: string;
  fails?: number;
  blockedUntil?: number;
}

const b64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function read(): LockConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as LockConfig) : null;
  } catch {
    return null;
  }
}
function write(c: LockConfig | null) {
  if (c) localStorage.setItem(KEY, JSON.stringify(c));
  else localStorage.removeItem(KEY);
  emit();
}

async function hashPin(pin: string, salt: Uint8Array<ArrayBuffer>) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 150_000 }, key, 256);
  return b64(bits);
}

/* ---- état « verrouillé » partagé ---- */
let locked = !!read();
let hiddenAt = 0;
const subs = new Set<() => void>();
function emit() {
  subs.forEach((f) => f());
}
function setLocked(v: boolean) {
  locked = v;
  emit();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > RELOCK_AFTER_MS && read()) setLocked(true);
  });
}

export function useLock() {
  const snap = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => `${locked}|${localStorage.getItem(KEY) ?? ''}`,
  );
  const cfg = read();
  return { locked: snap.startsWith('true'), hasPin: !!cfg, hasBio: !!cfg?.bioId };
}

export function lockNow() {
  if (read()) setLocked(true);
}

/* ---- code PIN ---- */
export async function setPin(pin: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prev = read();
  write({ salt: b64(salt), hash: await hashPin(pin, salt), bioId: prev?.bioId });
}

export function blockedFor(): number {
  const c = read();
  return c?.blockedUntil ? Math.max(0, c.blockedUntil - Date.now()) : 0;
}

/** Renvoie true si le code est bon. Après 5 erreurs, bloque 30 secondes. */
export async function checkPin(pin: string): Promise<boolean> {
  const c = read();
  if (!c) return true;
  if (blockedFor() > 0) return false;
  const good = (await hashPin(pin, unb64(c.salt))) === c.hash;
  if (good) {
    write({ ...c, fails: 0, blockedUntil: undefined });
    setLocked(false);
    return true;
  }
  const fails = (c.fails ?? 0) + 1;
  write({ ...c, fails: fails >= MAX_TRIES ? 0 : fails, blockedUntil: fails >= MAX_TRIES ? Date.now() + LOCKOUT_MS : undefined });
  return false;
}

export function removeLock() {
  write(null);
  setLocked(false);
}

/* ---- empreinte (WebAuthn, authentificateur intégré au téléphone) ---- */
export async function bioAvailable(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && window.self === window.top && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

export async function enableBio(userName: string): Promise<boolean> {
  const c = read();
  if (!c) return false;
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Velora' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: userName || 'velora', displayName: userName || 'Velora' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;
  if (!cred) return false;
  write({ ...c, bioId: b64(cred.rawId) });
  return true;
}

export function disableBio() {
  const c = read();
  if (c) write({ ...c, bioId: undefined });
}

export async function unlockWithBio(): Promise<boolean> {
  const c = read();
  if (!c?.bioId) return false;
  try {
    const res = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: unb64(c.bioId), transports: ['internal'] }],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (res) {
      write({ ...c, fails: 0, blockedUntil: undefined });
      setLocked(false);
      return true;
    }
  } catch {
    /* annulé ou échoué : on reste sur le code */
  }
  return false;
}

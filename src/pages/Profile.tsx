import { Bell, Camera, Copy, Smartphone, ChevronRight, Database, Download, Globe, Lock, Palette, RotateCcw, ShieldCheck, Trash2, UserRound, Wallet } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { CURRENCIES, formatMoney, parseAmount } from '../domain/money';
import type { CurrencyCode, Profile, Settings } from '../domain/types';
import { cn, copyText } from '../lib/format';
import { useBank } from '../store/bank';
import { toast } from '../store/ui';
import { sanitizeAmount } from '../components/AmountInput';
import { Avatar } from '../components/brand';
import { InstallSetting } from '../components/InstallApp';
import { PageHeader } from '../components/Layout';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { Badge, Button, Card, Field, Input, Row, Segmented, Select, SimBadge, Toggle } from '../components/ui/primitives';

function SettingRow({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-[14px] font-medium">{title}</div>
        {description && <div className="mt-0.5 text-[12.5px] text-ink-3">{description}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Section({ icon: Icon, title, children }: { icon: typeof Bell; title: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-1 flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-lg bg-surface-2 text-ink-2">
          <Icon className="size-4" />
        </span>
        <h2 className="text-[15px] font-semibold">{title}</h2>
      </div>
      <div className="divide-y divide-line">{children}</div>
    </Card>
  );
}

/** Resizes an uploaded picture to a 256 px square JPEG data URL to keep local storage light. */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Format non pris en charge.'));
    if (file.size > 8 * 1024 * 1024) return reject(new Error('Image trop lourde (8 Mo maximum).'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => reject(new Error('Image illisible.'));
    img.src = url;
  });
}

function ProfileEditor({ onClose }: { onClose: () => void }) {
  const profile = useBank((s) => s.profile);
  const update = useBank((s) => s.updateProfile);
  const [form, setForm] = useState<Profile>(profile);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  const save = () => {
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('Le prénom et le nom sont requis.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return setError('Adresse email invalide.');
    update({ ...form, firstName: form.firstName.trim(), lastName: form.lastName.trim(), email: form.email.trim() });
    toast({ tone: 'success', title: 'Profil mis à jour' });
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Informations personnelles" subtitle="Données fictives, stockées uniquement dans ce navigateur." footer={<Button full size="lg" onClick={save}>Enregistrer</Button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Prénom" htmlFor="pf">
            <Input id="pf" data-autofocus value={form.firstName} maxLength={30} onChange={set('firstName')} />
          </Field>
          <Field label="Nom" htmlFor="pl">
            <Input id="pl" value={form.lastName} maxLength={30} onChange={set('lastName')} />
          </Field>
        </div>
        <Field label="Email fictif" htmlFor="pe" error={error}>
          <Input id="pe" type="email" value={form.email} onChange={set('email')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date de naissance" htmlFor="pb">
            <Input id="pb" type="date" value={form.birthDate} max="2010-12-31" onChange={set('birthDate')} />
          </Field>
          <Field label="Ville" htmlFor="pc">
            <Input id="pc" value={form.city} maxLength={40} onChange={set('city')} />
          </Field>
        </div>
        <Field label="Téléphone fictif" htmlFor="pp">
          <Input id="pp" value={form.phone} maxLength={20} onChange={set('phone')} />
        </Field>
      </div>
    </Modal>
  );
}

export function ProfilePage() {
  const state = useBank();
  const updateSettings = useBank((s) => s.updateSettings);
  const updateProfile = useBank((s) => s.updateProfile);
  const reset = useBank((s) => s.reset);
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [modal, setModal] = useState<'profile' | 'reset' | null>(null);
  const [overdraft, setOverdraft] = useState(String(state.settings.overdraftLimit / 100));
  const { profile, settings } = state;
  const fullName = `${profile.firstName} ${profile.lastName}`;
  const setS = (patch: Partial<Settings>) => updateSettings(patch);
  const setNotif = (k: keyof Settings['notifications'], v: boolean) => setS({ notifications: { ...settings.notifications, [k]: v } });

  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      updateProfile({ avatar: await resizeImage(file) });
      toast({ tone: 'success', title: 'Photo de profil mise à jour' });
    } catch (err) {
      toast({ tone: 'error', title: 'Impossible d’utiliser cette image', body: (err as Error).message });
    }
  };

  const exportData = (mode: 'file' | 'copy') => {
    const { run: _r, updateProfile: _u, updateSettings: _s, markNotificationRead: _m, markAllRead: _a, clearNotifications: _c, reset: _x, ...data } = useBank.getState();
    const json = JSON.stringify({ notice: 'Export de simulation Velora — données fictives, sans valeur bancaire.', ...data }, null, 2);
    if (mode === 'copy') {
      void copyText(json).then((ok) => toast(ok ? { tone: 'success', title: 'Données copiées', body: 'Le JSON de la simulation est dans le presse-papiers.' } : { tone: 'error', title: 'Copie impossible' }));
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'velora-simulation.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div>
      <PageHeader title="Profil" subtitle="Compte et paramètres" />
      <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <div className="h-24 bg-[radial-gradient(120%_140%_at_0%_0%,color-mix(in_srgb,var(--accent)_55%,transparent),transparent_60%),linear-gradient(135deg,#17171f,#0b0b12)]" />
            <div className="-mt-11 px-5 pb-5">
              <div className="relative w-fit">
                <Avatar name={fullName} src={profile.avatar} size={84} className="ring-4 ring-surface" />
                <button type="button" aria-label="Changer la photo" onClick={() => fileRef.current?.click()} className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-ink text-bg ring-[3px] ring-surface transition-transform hover:scale-105">
                  <Camera className="size-3.5" />
                </button>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onAvatar} />
              </div>
              <div className="mt-3 text-[20px] font-semibold tracking-[-0.025em]">{fullName}</div>
              <div className="text-[13.5px] text-ink-3">{profile.email}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Badge tone="accent">Velora Premium · démo</Badge>
                <SimBadge />
              </div>
              <div className="mt-4 divide-y divide-line border-t border-line">
                <Row label="Date de naissance">{profile.birthDate ? new Date(profile.birthDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</Row>
                <Row label="Ville">{profile.city || '—'}</Row>
                <Row label="Téléphone">{profile.phone || '—'}</Row>
                <Row label="Membre depuis">{new Date(profile.memberSince).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</Row>
                <Row label="Comptes actifs">{state.accounts.filter((a) => !a.archived).length}</Row>
                <Row label="Cartes">{state.cards.length}</Row>
              </div>
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" className="flex-1" icon={<UserRound className="size-4" />} onClick={() => setModal('profile')}>
                  Modifier
                </Button>
                {profile.avatar && (
                  <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => updateProfile({ avatar: undefined })}>
                    Photo
                  </Button>
                )}
              </div>
            </div>
          </Card>
          <Card className="p-4 text-[12.5px] leading-relaxed text-ink-3">
            <div className="mb-1.5 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
              <ShieldCheck className="size-4 text-positive" /> À propos de cette simulation
            </div>
            Velora est une banque fictive de démonstration. Aucun argent réel n’est envoyé ou reçu, aucun compte réel n’est créé, et les IBAN, BIC et numéros de carte affichés sont volontairement invalides. Les données restent stockées localement dans votre navigateur.
          </Card>
        </div>

        <div className="space-y-6">
          <Section icon={Smartphone} title="Application">
            <InstallSetting />
          </Section>

          <Section icon={Palette} title="Apparence">
            <SettingRow title="Thème" description="Clair, sombre ou selon le système">
              <Segmented<Settings['theme']>
                size="sm"
                value={settings.theme}
                onChange={(v) => setS({ theme: v })}
                options={[
                  { value: 'light', label: 'Clair' },
                  { value: 'dark', label: 'Sombre' },
                  { value: 'system', label: 'Auto' },
                ]}
              />
            </SettingRow>
            <SettingRow title="Réduire les animations" description="Transitions instantanées">
              <Toggle label="Réduire les animations" checked={settings.reduceMotion} onChange={(v) => setS({ reduceMotion: v })} />
            </SettingRow>
          </Section>

          <Section icon={Globe} title="Langue et devise">
            <SettingRow title="Langue" description="L’anglais sera proposé dans une prochaine version">
              <Select aria-label="Langue" value={settings.language} onChange={(e) => setS({ language: e.target.value as Settings['language'] })} className="h-9 w-[170px] text-[13.5px]">
                <option value="fr">Français</option>
                <option value="en" disabled>
                  English (bientôt)
                </option>
              </Select>
            </SettingRow>
            <SettingRow title="Devise d’affichage" description="Conversion à taux fictifs et fixes">
              <Select aria-label="Devise" value={settings.currency} onChange={(e) => setS({ currency: e.target.value as CurrencyCode })} className="h-9 w-[170px] text-[13.5px]">
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.label}
                  </option>
                ))}
              </Select>
            </SettingRow>
          </Section>

          <Section icon={Bell} title="Notifications">
            {(
              [
                ['deposit', 'Dépôts et retraits', 'Confirmation des opérations fictives'],
                ['transfer', 'Virements et demandes', 'Virements envoyés, reçus et demandes'],
                ['spending', 'Dépenses par carte', 'Chaque paiement simulé'],
                ['budget', 'Alertes de budget', 'À 80 % et 100 % des plafonds'],
                ['card', 'Sécurité des cartes', 'Gel, activation, création'],
              ] as const
            ).map(([k, t, d]) => (
              <SettingRow key={k} title={t} description={d}>
                <Toggle label={t} checked={settings.notifications[k]} onChange={(v) => setNotif(k, v)} />
              </SettingRow>
            ))}
          </Section>

          <Section icon={Lock} title="Confidentialité">
            <SettingRow title="Masquer les montants" description="Les soldes sont remplacés par « •••• »">
              <Toggle label="Masquer les montants" checked={settings.hideBalances} onChange={(v) => setS({ hideBalances: v })} />
            </SettingRow>
            <SettingRow title="Stockage" description="Toutes les données restent dans ce navigateur (localStorage). Rien n’est envoyé à un serveur.">
              <Badge tone="positive">Local</Badge>
            </SettingRow>
          </Section>

          <Section icon={Wallet} title="Comptes et règles de simulation">
            <button type="button" onClick={() => navigate('/comptes')} className="flex w-full items-center justify-between py-3.5 text-left">
              <div>
                <div className="text-[14px] font-medium">Gérer les comptes</div>
                <div className="mt-0.5 text-[12.5px] text-ink-3">Créer, renommer, clôturer, compte principal</div>
              </div>
              <ChevronRight className="size-4 text-ink-3" />
            </button>
            <SettingRow title="Autoriser le découvert simulé" description="Sinon, aucune opération ne peut rendre un solde négatif">
              <Toggle label="Autoriser le découvert" checked={settings.allowOverdraft} onChange={(v) => setS({ allowOverdraft: v })} />
            </SettingRow>
            <div className={cn('flex items-center justify-between gap-4 py-3.5 transition-opacity', !settings.allowOverdraft && 'pointer-events-none opacity-40')}>
              <div>
                <div className="text-[14px] font-medium">Découvert maximum</div>
                <div className="mt-0.5 text-[12.5px] text-ink-3">Actuellement {formatMoney(settings.overdraftLimit)}</div>
              </div>
              <div className="flex items-center gap-2">
                <Input aria-label="Découvert maximum" inputMode="decimal" value={overdraft} onChange={(e) => setOverdraft(sanitizeAmount(e.target.value))} className="h-9 w-28 text-right" trailing={<span className="pr-1.5 text-[13px] text-ink-3">€</span>} disabled={!settings.allowOverdraft} />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!settings.allowOverdraft}
                  onClick={() => {
                    const v = parseAmount(overdraft || '0');
                    if (v === null || v > 10_000_00) return toast({ tone: 'error', title: 'Montant invalide', body: 'Entre 0 € et 10 000 €.' });
                    setS({ overdraftLimit: v });
                    toast({ tone: 'success', title: 'Découvert mis à jour', body: `Jusqu’à ${formatMoney(v)} autorisés.` });
                  }}
                >
                  OK
                </Button>
              </div>
            </div>
          </Section>

          <Section icon={Database} title="Données de la simulation">
            <SettingRow title="Exporter la simulation" description="Fichier JSON de vos données fictives">
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" icon={<Download className="size-3.5" />} onClick={() => exportData('file')}>
                  Fichier
                </Button>
                <Button size="sm" variant="secondary" icon={<Copy className="size-3.5" />} onClick={() => exportData('copy')}>
                  Copier
                </Button>
              </div>
            </SettingRow>
            <SettingRow title="Restaurer les données initiales" description="Remet le compte de démonstration à 4 850,75 € et efface vos modifications">
              <Button size="sm" variant="danger" icon={<RotateCcw className="size-3.5" />} onClick={() => setModal('reset')}>
                Réinitialiser
              </Button>
            </SettingRow>
          </Section>
        </div>
      </div>

      {modal === 'profile' && <ProfileEditor onClose={() => setModal(null)} />}
      <ConfirmDialog
        open={modal === 'reset'}
        onClose={() => setModal(null)}
        danger
        title="Réinitialiser la simulation ?"
        confirmLabel="Tout réinitialiser"
        body="Comptes, cartes, bénéficiaires, opérations, budget et profil seront remplacés par les données de démonstration d’origine. Cette action est irréversible."
        onConfirm={() => {
          reset();
          setOverdraft('300');
          toast({ tone: 'success', title: 'Simulation réinitialisée', body: 'Les données initiales ont été restaurées.' });
          navigate('/');
        }}
      />
    </div>
  );
}

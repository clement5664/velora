import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CheckCheck,
  CircleAlert,
  CircleCheck,
  CreditCard,
  Eye,
  EyeOff,
  History,
  House,
  Info,
  LayoutGrid,
  Moon,
  Sun,
  Trash2,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import type { AppNotification } from '../domain/types';
import { cn, haptic, relativeTime } from '../lib/format';
import { useBank } from '../store/bank';
import { useUI } from '../store/ui';
import { Avatar, Logo } from './brand';
import { Modal, useMediaQuery } from './ui/Modal';
import { EmptyState, IconButton, SimBadge } from './ui/primitives';

export const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Accueil', icon: House },
  { to: '/comptes', label: 'Comptes', icon: Wallet },
  { to: '/cartes', label: 'Cartes', icon: CreditCard },
  { to: '/virements', label: 'Virements', icon: ArrowLeftRight },
  { to: '/historique', label: 'Historique', icon: History },
  { to: '/statistiques', label: 'Statistiques', icon: BarChart3 },
  { to: '/profil', label: 'Profil', icon: UserRound },
];

function isActive(path: string, to: string) {
  return to === '/' ? path === '/' : path.startsWith(to);
}

export function useResolvedTheme() {
  const theme = useBank((s) => s.settings.theme);
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  return theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
}

function Sidebar() {
  const { pathname } = useLocation();
  const profile = useBank((s) => s.profile);
  const navigate = useNavigate();
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-bg px-4 py-6 lg:flex">
      <button type="button" onClick={() => navigate('/')} className="mb-8 self-start px-2" aria-label="Accueil Velora">
        <Logo />
      </button>
      <nav className="flex flex-col gap-0.5" aria-label="Navigation principale">
        {NAV.map((item) => {
          const active = isActive(pathname, item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={cn('relative flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors', active ? 'text-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink')}
            >
              {active && <motion.span layoutId="side-active" className="absolute inset-0 -z-0 rounded-xl border border-line bg-surface shadow-xs" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <item.icon className={cn('relative size-[18px]', active && 'text-accent')} strokeWidth={active ? 2.1 : 1.8} />
              <span className="relative">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-auto space-y-3">
        <div className="rounded-2xl border border-line bg-surface p-3.5">
          <SimBadge />
          <p className="mt-2.5 text-[12px] leading-relaxed text-ink-3">Application de démonstration. Aucun argent réel, aucun compte bancaire réel, coordonnées invalides.</p>
        </div>
        <button type="button" onClick={() => navigate('/profil')} className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-surface-2">
          <Avatar name={`${profile.firstName} ${profile.lastName}`} src={profile.avatar} size={34} />
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-medium">
              {profile.firstName} {profile.lastName}
            </div>
            <div className="truncate text-[12px] text-ink-3">Velora Premium · démo</div>
          </div>
        </button>
      </div>
    </aside>
  );
}

const MOBILE_NAV = [NAV[0], NAV[2], NAV[3], NAV[4]];

function BottomNav({ onMore }: { onMore: () => void }) {
  const { pathname } = useLocation();
  const moreActive = ['/comptes', '/statistiques', '/profil'].some((p) => pathname.startsWith(p));
  const Item = ({ icon: Icon, label, active, onClick, to }: { icon: LucideIcon; label: string; active: boolean; onClick?: () => void; to?: string }) => {
    const content = (
      <>
        <span className="relative grid h-8 w-14 place-items-center">
          {active && <motion.span layoutId="bottom-active" className="absolute inset-0 rounded-full bg-accent-soft" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <Icon className={cn('relative size-[21px]', active ? 'text-accent' : 'text-ink-3')} strokeWidth={active ? 2.1 : 1.8} />
        </span>
        <span className={cn('text-[10.5px] font-medium', active ? 'text-ink' : 'text-ink-3')}>{label}</span>
      </>
    );
    const cls = 'flex flex-1 flex-col items-center gap-0.5 pt-2 pb-1.5';
    return to ? (
      <NavLink to={to} className={cls} onClick={() => haptic()}>
        {content}
      </NavLink>
    ) : (
      <button type="button" className={cls} onClick={onClick}>
        {content}
      </button>
    );
  };
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 pb-safe backdrop-blur-xl lg:hidden" aria-label="Navigation principale">
      <div className="mx-auto flex max-w-lg">
        {MOBILE_NAV.map((n) => (
          <Item key={n.to} icon={n.icon} label={n.label} to={n.to} active={isActive(pathname, n.to)} />
        ))}
        <Item icon={LayoutGrid} label="Plus" active={moreActive} onClick={onMore} />
      </div>
    </nav>
  );
}

function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const items = [NAV[1], NAV[5], NAV[6]];
  return (
    <Modal open={open} onClose={onClose} title="Plus">
      <div className="grid grid-cols-3 gap-2.5">
        {items.map((i) => (
          <button
            key={i.to}
            type="button"
            onClick={() => {
              onClose();
              navigate(i.to);
            }}
            className="flex flex-col items-center gap-2 rounded-2xl bg-surface-2 py-4 text-[13px] font-medium active:scale-[0.97]"
          >
            <i.icon className="size-5 text-accent" />
            {i.label}
          </button>
        ))}
      </div>
      <div className="mt-4 flex justify-center">
        <SimBadge />
      </div>
    </Modal>
  );
}

function NotificationItem({ n, onOpen }: { n: AppNotification; onOpen: (n: AppNotification) => void }) {
  const tone = n.kind === 'budget' ? 'text-warning bg-warning-soft' : n.kind === 'deposit' || n.kind === 'request' ? 'text-positive bg-positive-soft' : 'text-accent bg-accent-soft';
  const Icon = n.kind === 'budget' ? CircleAlert : n.kind === 'system' ? Info : n.kind === 'card' ? CreditCard : n.kind === 'transfer' ? ArrowLeftRight : n.kind === 'spending' ? Wallet : CircleCheck;
  return (
    <button type="button" onClick={() => onOpen(n)} className="flex w-full gap-3 rounded-2xl p-3 text-left transition-colors hover:bg-surface-2">
      <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', tone)}>
        <Icon className="size-[17px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-[13.5px] font-semibold">{n.title}</span>
          {!n.read && <span className="size-1.5 shrink-0 rounded-full bg-accent" />}
        </span>
        <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-2">{n.body}</span>
        <span className="mt-1 block text-[11.5px] text-ink-3">{relativeTime(n.date)}</span>
      </span>
    </button>
  );
}

function NotificationsContent({ onClose }: { onClose: () => void }) {
  const notifications = useBank((s) => s.notifications);
  const markRead = useBank((s) => s.markNotificationRead);
  const markAll = useBank((s) => s.markAllRead);
  const clear = useBank((s) => s.clearNotifications);
  const navigate = useNavigate();
  const open = (n: AppNotification) => {
    markRead(n.id);
    if (n.link) {
      onClose();
      navigate(n.link);
    }
  };
  return (
    <div>
      {notifications.length > 0 && (
        <div className="mb-2 flex justify-end gap-1">
          <button type="button" onClick={markAll} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2">
            <CheckCheck className="size-3.5" /> Tout marquer comme lu
          </button>
          <button type="button" onClick={clear} className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-surface-2">
            <Trash2 className="size-3.5" /> Effacer
          </button>
        </div>
      )}
      {notifications.length === 0 ? (
        <EmptyState icon={<Bell className="size-6" />} title="Aucune notification" body="Vos dépôts, virements et alertes de budget simulés apparaîtront ici." />
      ) : (
        <div className="-mx-1 space-y-0.5">
          {notifications.map((n) => (
            <NotificationItem key={n.id} n={n} onOpen={open} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Popover on desktop, sheet on mobile. */
function NotificationsButton() {
  const unread = useBank((s) => s.notifications.filter((n) => !n.read).length);
  const desktop = useMediaQuery('(min-width: 640px)');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const modal = useUI((s) => s.modal);
  const closeModal = useUI((s) => s.close);

  // Open from elsewhere via the UI store.
  useEffect(() => {
    if (modal?.type === 'notifications') {
      setOpen(true);
      closeModal();
    }
  }, [modal, closeModal]);

  useEffect(() => {
    if (!open || !desktop) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, desktop]);

  return (
    <div className="relative" ref={ref}>
      <IconButton label="Notifications" badge={unread} onClick={() => setOpen((o) => !o)}>
        <Bell className="size-[19px]" />
      </IconButton>
      {desktop ? (
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ duration: 0.16 }}
              className="absolute top-12 right-0 z-50 w-[380px] origin-top-right rounded-[22px] border border-line bg-surface p-3 shadow-pop"
            >
              <div className="flex items-center justify-between px-2 pt-1 pb-2">
                <h3 className="text-[15px] font-semibold">Notifications</h3>
                <button type="button" aria-label="Fermer" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-surface-2 hover:text-ink">
                  <X className="size-4" />
                </button>
              </div>
              <div className="max-h-[60vh] overflow-y-auto px-1">
                <NotificationsContent onClose={() => setOpen(false)} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <Modal open={open} onClose={() => setOpen(false)} title="Notifications">
          <NotificationsContent onClose={() => setOpen(false)} />
        </Modal>
      )}
    </div>
  );
}

export function HeaderActions() {
  const hide = useBank((s) => s.settings.hideBalances);
  const update = useBank((s) => s.updateSettings);
  const resolved = useResolvedTheme();
  return (
    <div className="flex items-center gap-0.5">
      <IconButton label={hide ? 'Afficher les montants' : 'Masquer les montants'} onClick={() => update({ hideBalances: !hide })}>
        {hide ? <EyeOff className="size-[19px]" /> : <Eye className="size-[19px]" />}
      </IconButton>
      <IconButton label={resolved === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'} onClick={() => update({ theme: resolved === 'dark' ? 'light' : 'dark' })}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={resolved} initial={{ rotate: -60, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 60, opacity: 0 }} transition={{ duration: 0.2 }}>
            {resolved === 'dark' ? <Sun className="size-[19px]" /> : <Moon className="size-[19px]" />}
          </motion.span>
        </AnimatePresence>
      </IconButton>
      <NotificationsButton />
    </div>
  );
}

/** Top bar of every page: title on the left, global actions on the right. */
export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  const profile = useBank((s) => s.profile);
  const navigate = useNavigate();
  return (
    <header className="mb-6 flex items-center justify-between gap-4 sm:mb-8">
      <div className="flex min-w-0 items-center gap-3">
        <button type="button" onClick={() => navigate('/profil')} className="shrink-0 lg:hidden" aria-label="Profil">
          <Avatar name={`${profile.firstName} ${profile.lastName}`} src={profile.avatar} size={38} />
        </button>
        <div className="min-w-0">
          {subtitle && <div className="truncate text-[13px] text-ink-3">{subtitle}</div>}
          <h1 className="truncate text-[22px] leading-tight font-semibold tracking-[-0.03em] sm:text-[26px]">{title}</h1>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        <HeaderActions />
      </div>
    </header>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [more, setMore] = useState(false);
  return (
    <div className="min-h-dvh">
      <Sidebar />
      <div className="sticky top-0 z-30 flex items-end justify-center border-b border-warning/15 bg-warning-soft pt-[env(safe-area-inset-top)] text-[10.5px] font-semibold tracking-[0.08em] text-warning uppercase backdrop-blur-xl lg:hidden">
        <span className="flex h-7 items-center">
        Simulation — argent fictif</span>
      </div>
      <main className="lg:pl-[248px]">
        <div className="mx-auto w-full max-w-[1240px] px-4 pt-5 pb-28 sm:px-6 sm:pt-7 lg:px-10 lg:pt-9 lg:pb-16">{children}</div>
      </main>
      <BottomNav onMore={() => setMore(true)} />
      <MoreSheet open={more} onClose={() => setMore(false)} />
    </div>
  );
}

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+2.5rem)] z-[80] flex flex-col items-center gap-2 px-4 sm:top-auto sm:right-6 sm:bottom-6 sm:left-auto sm:items-end lg:top-auto" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.15 } }}
            transition={{ type: 'spring', stiffness: 500, damping: 34 }}
            className="pointer-events-auto flex w-full max-w-[380px] items-start gap-3 rounded-2xl border border-line bg-surface p-3.5 pr-2.5 shadow-pop"
            role={t.tone === 'error' ? 'alert' : 'status'}
          >
            <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', t.tone === 'success' ? 'bg-positive-soft text-positive' : t.tone === 'error' ? 'bg-negative-soft text-negative' : 'bg-accent-soft text-accent')}>
              {t.tone === 'success' ? <CircleCheck className="size-4" /> : t.tone === 'error' ? <CircleAlert className="size-4" /> : <Info className="size-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold">{t.title}</div>
              {t.body && <div className="mt-0.5 text-[12.5px] leading-snug text-ink-2">{t.body}</div>}
            </div>
            <button type="button" aria-label="Fermer" onClick={() => dismiss(t.id)} className="grid size-7 shrink-0 place-items-center rounded-lg text-ink-3 hover:bg-surface-2">
              <X className="size-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

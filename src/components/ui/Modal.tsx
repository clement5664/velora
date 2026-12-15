import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { ArrowLeft, X } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

/** Lets a host keep a modal mounted while it plays its exit animation. */
export const ModalOpenContext = createContext(true);
import { createPortal } from 'react-dom';
import { cn } from '../../lib/format';

export function useMediaQuery(q: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [q]);
  return match;
}

export const useIsMobile = () => useMediaQuery('(max-width: 639px)');

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Prevents dismissal (e.g. while an operation is processing). */
  locked?: boolean;
  bare?: boolean;
}

/** Centered dialog on desktop, draggable bottom sheet on mobile. */
export function Modal({ open: openProp, onClose, title, subtitle, onBack, children, footer, size = 'md', locked, bare }: ModalProps) {
  const hostOpen = useContext(ModalOpenContext);
  const open = openProp && hostOpen;
  const mobile = useIsMobile();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const prevFocus = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const el = panel.current?.querySelector<HTMLElement>('[data-autofocus]') ?? panel.current;
      el?.focus({ preventScroll: true });
    }, 60);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(t);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [open, locked, onClose]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (!locked && (info.offset.y > 120 || info.velocity.y > 600)) onClose();
  };

  const widths = { sm: 'sm:max-w-[400px]', md: 'sm:max-w-[460px]', lg: 'sm:max-w-[620px]' };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true">
          <motion.div
            className="absolute inset-0 bg-[rgba(8,8,14,0.42)] backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => !locked && onClose()}
          />
          <motion.div
            ref={panel}
            tabIndex={-1}
            className={cn(
              'relative flex max-h-[calc(100dvh-env(safe-area-inset-top)-12px)] sm:max-h-[92dvh] w-full flex-col overflow-hidden bg-surface shadow-pop outline-none',
              'rounded-t-[28px] sm:rounded-[26px] sm:border sm:border-line',
              widths[size],
            )}
            initial={mobile ? { y: '100%' } : { opacity: 0, scale: 0.96, y: 12 }}
            animate={mobile ? { y: 0 } : { opacity: 1, scale: 1, y: 0 }}
            exit={mobile ? { y: '100%' } : { opacity: 0, scale: 0.97, y: 8 }}
            transition={mobile ? { type: 'spring', stiffness: 420, damping: 40 } : { type: 'spring', stiffness: 500, damping: 36 }}
            drag={mobile && !locked ? 'y' : false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            {mobile && <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-line-strong" />}
            {!bare && (title || onBack) && (
              <div className="flex shrink-0 items-start gap-3 px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
                {onBack && (
                  <button type="button" onClick={onBack} aria-label="Retour" className="-ml-1.5 grid size-9 shrink-0 place-items-center rounded-xl text-ink-2 hover:bg-surface-2 hover:text-ink">
                    <ArrowLeft className="size-[18px]" />
                  </button>
                )}
                <div className="min-w-0 flex-1 pt-1.5">
                  <h3 className="text-[17px] leading-tight font-semibold tracking-[-0.015em]">{title}</h3>
                  {subtitle && <p className="mt-1 text-[13px] text-ink-3">{subtitle}</p>}
                </div>
                {!locked && (
                  <button type="button" onClick={onClose} aria-label="Fermer" className="-mr-1.5 grid size-9 shrink-0 place-items-center rounded-xl text-ink-3 hover:bg-surface-2 hover:text-ink">
                    <X className="size-[18px]" />
                  </button>
                )}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6 sm:pb-6" onPointerDownCapture={(e) => mobile && e.stopPropagation()}>
              {children}
            </div>
            {footer && <div className="shrink-0 border-t border-line bg-surface px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = 'Confirmer',
  danger,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="text-[14px] leading-relaxed text-ink-2">{body}</div>
      <div className="mt-6 flex gap-2.5">
        <button type="button" onClick={onClose} className="h-11 flex-1 rounded-xl bg-surface-2 text-sm font-medium hover:bg-surface-3">
          Annuler
        </button>
        <button
          type="button"
          data-autofocus
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={cn('h-11 flex-1 rounded-xl text-sm font-medium text-white', danger ? 'bg-negative hover:opacity-90' : 'bg-ink text-bg hover:opacity-90')}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

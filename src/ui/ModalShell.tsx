import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useGameStore } from '../store/useGameStore';
import { CloseIcon } from './Icons';

export interface ModalShellProps {
  onClose: () => void;
  title: ReactNode;
  eyebrow?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  showCloseFooter?: boolean;
  closeLabel?: string;
  maxWidthClass?: string;
  fullHeight?: boolean;
  noBodyScroll?: boolean;
  bodyClassName?: string;
  zIndexClass?: string;
  dismissOnBackdrop?: boolean;
  hideCloseButton?: boolean;
}

/**
 * Coquille modale racine (H5.1-bis / BUG-42) :
 * - Rendue dans document.body via createPortal (hors transform/clip-path/pointer-events-none du HUD)
 * - 4 safe areas iOS complètes, bouton × tactile 44×44 px, corps scrollable isolé, footer FERMER
 * - Touche Escape et tap backdrop fermables par défaut
 */
export function ModalShell({
  onClose,
  title,
  eyebrow,
  subtitle,
  headerRight,
  children,
  footer,
  showCloseFooter = true,
  closeLabel = 'FERMER',
  maxWidthClass = 'max-w-3xl',
  fullHeight = false,
  noBodyScroll = false,
  bodyClassName = 'px-4 py-3 space-y-3',
  zIndexClass = 'z-[100]',
  dismissOnBackdrop = true,
  hideCloseButton = false,
}: ModalShellProps) {
  const activeTheme = useGameStore((s) => s.activeTheme);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissOnBackdrop) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, dismissOnBackdrop]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-theme={activeTheme}
      onClick={dismissOnBackdrop ? onClose : undefined}
      className={`fixed inset-0 ${zIndexClass} pointer-events-auto flex items-center justify-center bg-[#0B162C]/72 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex flex-col w-full ${maxWidthClass} ${
          fullHeight ? 'h-full max-h-full' : 'max-h-full'
        } bg-[var(--hg-bg)] border border-[var(--hg-line)] rounded-2xl shadow-2xl overflow-hidden text-[var(--hg-ivory)]`}
      >
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--hg-line)] bg-[var(--hg-panel)]">
          <div className="min-w-0 flex-1">
            {eyebrow && (
              <div className="text-[9px] font-telemetry uppercase tracking-[0.2em] text-[var(--hg-amber)]">
                {eyebrow}
              </div>
            )}
            <div className="text-sm font-bold tracking-wider uppercase text-[var(--hg-ivory)] flex items-center gap-1.5">
              {title}
            </div>
            {subtitle && (
              <div className="text-[10px] font-telemetry text-[var(--hg-muted)]">{subtitle}</div>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
          {!hideCloseButton && (
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 min-w-[44px] min-h-[44px] aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] flex items-center justify-center text-[var(--hg-ivory)] hover:border-[var(--hg-amber)]"
              aria-label="Fermer"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          className={`flex-1 min-h-0 ${
            noBodyScroll ? 'relative overflow-hidden' : `overflow-y-auto overscroll-contain ${bodyClassName}`
          }`}
          style={
            noBodyScroll
              ? undefined
              : {
                  touchAction: 'pan-y',
                  WebkitOverflowScrolling: 'touch',
                }
          }
        >
          {children}
        </div>

        {(footer || showCloseFooter) && (
          <div className="shrink-0 px-4 py-2.5 border-t border-[var(--hg-line)] bg-[var(--hg-panel)] flex items-center justify-end gap-2">
            {footer}
            {showCloseFooter && (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-5 aero-btn bg-[var(--hg-bg)] border border-[var(--hg-line)] text-[var(--hg-ivory)] font-telemetry uppercase tracking-[0.16em] text-[11px] font-bold hover:border-[var(--hg-amber)]"
              >
                {closeLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

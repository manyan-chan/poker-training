import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X } from 'lucide-react';
import { GLOSSARY, GlossaryKey, useLocale } from '../i18n';

interface TermTooltipProps {
  termKey: GlossaryKey;
  children: React.ReactNode;
  className?: string;
  showIcon?: boolean;
  /** Render a plain subtle dotted underline instead of wrapping button styling */
  subtle?: boolean;
}

/**
 * Mobile-first tap/click tooltip popover for poker jargon.
 * Renders via portal into document.body so it never clips inside overflow/table rails.
 */
export const TermTooltip: React.FC<TermTooltipProps> = ({
  termKey,
  children,
  className = '',
  showIcon = false,
  subtle = true,
}) => {
  const { locale } = useLocale();
  const entry = GLOSSARY[locale][termKey];
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; isMobile: boolean }>({
    top: 0,
    left: 0,
    isMobile: false,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipId = useId();

  const computePosition = () => {
    if (typeof window === 'undefined' || !triggerRef.current) return;
    const isMobile = window.innerWidth < 640;
    if (isMobile) {
      setCoords({ top: 0, left: 0, isMobile: true });
      return;
    }
    const rect = triggerRef.current.getBoundingClientRect();
    const cardW = 300;
    const estH = 155;
    let left = rect.left + rect.width / 2 - cardW / 2;
    left = Math.max(12, Math.min(window.innerWidth - cardW - 12, left));
    const preferBelow = rect.bottom + estH + 12 < window.innerHeight;
    const top = preferBelow ? rect.bottom + 8 : Math.max(12, rect.top - estH - 8);
    setCoords({ top, left, isMobile: false });
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResizeOrScroll = () => computePosition();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [open]);

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (!open) computePosition();
    setOpen((prev) => !prev);
  };

  const popover =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div className="fixed inset-0 z-[80]" onClick={() => setOpen(false)}>
            {/* Subtle dimmed backdrop on mobile so the card stands out clearly */}
            <div className="absolute inset-0 bg-black/50 sm:bg-transparent" />
            <div
              id={tooltipId}
              role="tooltip"
              onClick={(e) => e.stopPropagation()}
              style={
                coords.isMobile
                  ? undefined
                  : { top: coords.top, left: coords.left, width: 300 }
              }
              className={
                coords.isMobile
                  ? 'fixed inset-x-3 bottom-[76px] rounded-2xl border border-amber-400/45 bg-[#081d16]/98 p-4 text-left shadow-2xl backdrop-blur-lg animate-badge-pop'
                  : 'fixed rounded-xl border border-amber-400/45 bg-[#081d16]/98 p-3.5 text-left shadow-2xl backdrop-blur-lg animate-badge-pop'
              }
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <HelpCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{entry.term}</span>
                </div>
                <button
                  type="button"
                  aria-label="Close tooltip"
                  onClick={() => setOpen(false)}
                  className="-m-1 rounded-md p-1 text-emerald-200/60 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-emerald-50/90 normal-case tracking-normal font-normal">
                {entry.body}
              </p>
              {entry.example && (
                <p className="mt-2 rounded-lg border border-emerald-300/15 bg-black/35 px-2.5 py-1.5 text-[11px] leading-relaxed text-emerald-200/80 whitespace-pre-line normal-case tracking-normal font-normal">
                  {entry.example}
                </p>
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? tooltipId : undefined}
        onClick={handleToggle}
        className={`inline-flex items-center gap-0.5 text-left align-baseline transition-colors cursor-pointer ${
          subtle
            ? 'border-b border-dotted border-amber-300/45 hover:border-amber-300 hover:text-amber-200'
            : ''
        } ${className}`}
      >
        <span>{children}</span>
        {showIcon && <HelpCircle className="h-3 w-3 shrink-0 opacity-75" />}
      </button>
      {popover}
    </>
  );
};

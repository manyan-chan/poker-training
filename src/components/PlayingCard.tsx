import React from 'react';
import { Card, RANK_TO_CHAR, SUIT_SYMBOLS, Suit } from '../engine/cards';
import { UI_STRINGS, useLocale } from '../i18n';

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'table' | 'hero';

interface PlayingCardProps {
  card?: Card | null;
  faceDown?: boolean;
  fourColor?: boolean;
  size?: CardSize;
  highlighted?: boolean;
  dimmed?: boolean;
  animate?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<CardSize, { box: string; rank: string; pip: string; center: string }> = {
  xs: {
    box: 'w-8 h-11 rounded-[5px]',
    rank: 'text-[10px] leading-none',
    pip: 'text-[9px] leading-none',
    center: 'text-sm',
  },
  sm: {
    box: 'w-10 h-14 rounded-md',
    rank: 'text-xs leading-none',
    pip: 'text-[10px] leading-none',
    center: 'text-lg',
  },
  md: {
    box: 'w-12 h-[68px] sm:w-14 sm:h-[78px] rounded-lg',
    rank: 'text-sm sm:text-base leading-none',
    pip: 'text-xs leading-none',
    center: 'text-xl sm:text-2xl',
  },
  lg: {
    box: 'w-16 h-[92px] sm:w-[74px] sm:h-[104px] rounded-xl',
    rank: 'text-base sm:text-lg leading-none',
    pip: 'text-sm leading-none',
    center: 'text-3xl',
  },
  table: {
    box: 'card-table-size rounded-lg',
    rank: 'text-xs sm:text-sm leading-none',
    pip: 'text-[10px] sm:text-xs leading-none',
    center: 'text-lg sm:text-2xl',
  },
  hero: {
    box: 'card-hero-size rounded-xl',
    rank: 'text-sm sm:text-base leading-none',
    pip: 'text-xs sm:text-sm leading-none',
    center: 'text-2xl sm:text-3xl',
  },
};

function getSuitStyle(suit: Suit, fourColor: boolean): { text: string; bgTint: string } {
  if (fourColor) {
    switch (suit) {
      case 's':
        return { text: 'text-slate-900', bgTint: 'from-white to-slate-100' };
      case 'h':
        return { text: 'text-rose-600', bgTint: 'from-white to-rose-50/70' };
      case 'd':
        return { text: 'text-blue-600', bgTint: 'from-white to-sky-50/80' };
      case 'c':
        return { text: 'text-emerald-700', bgTint: 'from-white to-emerald-50/70' };
    }
  }
  switch (suit) {
    case 's':
    case 'c':
      return { text: 'text-slate-900', bgTint: 'from-white to-stone-100' };
    case 'h':
    case 'd':
      return { text: 'text-red-600', bgTint: 'from-white to-rose-50/60' };
  }
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  fourColor = true,
  size = 'md',
  highlighted = false,
  dimmed = false,
  animate = false,
  onClick,
  className = '',
}) => {
  const { locale } = useLocale();
  const sz = SIZE_CLASSES[size];
  const interactive = onClick ? 'cursor-pointer hover:-translate-y-0.5 active:scale-95 transition-transform' : '';
  const anim = animate ? 'animate-card-deal' : '';
  const dim = dimmed ? 'opacity-45 grayscale-[30%]' : '';
  const ring = highlighted
    ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(245,185,66,0.55)]'
    : 'shadow-[0_4px_12px_rgba(0,0,0,0.45)]';

  if (faceDown || !card) {
    return (
      <div
        onClick={onClick}
        aria-label={UI_STRINGS[locale].card.faceDownAria}
        className={`relative select-none overflow-hidden border border-amber-300/40 bg-[#0a2d21] ${sz.box} ${ring} ${dim} ${interactive} ${anim} ${className}`}
      >
        <div
          className="absolute inset-[3px] rounded-[4px] border border-amber-400/45"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(245,185,66,0.14) 0px, rgba(245,185,66,0.14) 2px, transparent 2px, transparent 6px), repeating-linear-gradient(-45deg, rgba(16,185,129,0.14) 0px, rgba(16,185,129,0.14) 2px, transparent 2px, transparent 6px)',
          }}
        />
        <div className="relative flex h-full w-full items-center justify-center">
          <div className="h-3.5 w-3.5 rotate-45 rounded-[2px] border border-amber-300/60 bg-amber-400/20" />
        </div>
      </div>
    );
  }

  const rankChar = RANK_TO_CHAR[card.rank];
  const suitSym = SUIT_SYMBOLS[card.suit];
  const suitStyle = getSuitStyle(card.suit, fourColor);

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      aria-label={`${rankChar}${card.suit}`}
      className={`relative select-none overflow-hidden border border-stone-300/90 bg-gradient-to-br ${suitStyle.bgTint} ${sz.box} ${ring} ${dim} ${interactive} ${anim} ${className}`}
    >
      {/* Top-left rank & suit index */}
      <div
        className={`absolute left-1 top-1 flex flex-col items-center font-bold tracking-tight ${suitStyle.text}`}
      >
        <span className={`font-mono-num ${sz.rank}`}>{rankChar === 'T' ? '10' : rankChar}</span>
        <span className={sz.pip}>{suitSym}</span>
      </div>

      {/* Center crisp suit pip */}
      <div className={`flex h-full w-full items-center justify-center pt-1.5 ${suitStyle.text}`}>
        <span className={`select-none drop-shadow-[0_1px_0_rgba(0,0,0,0.06)] ${sz.center}`}>
          {suitSym}
        </span>
      </div>

      {/* Bottom-right subtle inverted corner index for larger cards */}
      {(size === 'md' || size === 'lg' || size === 'hero') && (
        <div
          className={`absolute bottom-1.5 right-1.5 flex rotate-180 flex-col items-center font-bold opacity-80 ${suitStyle.text}`}
        >
          <span className={`font-mono-num ${sz.rank}`}>{rankChar === 'T' ? '10' : rankChar}</span>
        </div>
      )}
    </div>
  );
};

export const EmptyCardSlot: React.FC<{ size?: CardSize; label?: string }> = ({
  size = 'table',
  label,
}) => {
  const sz = SIZE_CLASSES[size];
  return (
    <div
      className={`flex items-center justify-center border border-dashed border-emerald-200/20 bg-emerald-950/30 text-[10px] font-medium text-emerald-200/35 ${sz.box}`}
    >
      {label ?? ''}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  FastForward,
  History,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  CoachActionOption,
  GameActionKind,
  evaluateSpot,
} from '../engine/coach';
import {
  TableState,
  applyPlayerAction,
  buildCoachSpotInputFromTable,
  decideBotAction,
  fastForwardBots,
  getLegalActions,
} from '../engine/game';
import { BOT_PROFILES, computeHUD } from '../engine/ranges';
import {
  UI_STRINGS,
  localizeActionBadge,
  localizeActionLabel,
  localizeArchetype,
  localizeArchetypeShort,
  localizeHandLabel,
  localizePlayerName,
  localizeStreet,
  localizeStreetShort,
  useLocale,
} from '../i18n';
import { CoachPanel } from './CoachPanel';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';
import { TermTooltip } from './TermTooltip';
import { useHybridCoach } from './useHybridCoach';

interface TableViewProps {
  tableState: TableState;
  onUpdateTable: (next: TableState) => void;
  onNextHand: () => void;
  onResetTable: () => void;
  onOpenReplay: () => void;
  onToggleAutoNextHand?: () => void;
}

interface SeatCoord {
  left: string;
  top: string;
}

function getSeatCoordinates(tableSize: 2 | 6 | 9, isPortraitMobile: boolean): SeatCoord[] {
  // Index 0 is always Hero at bottom center
  if (tableSize === 2) {
    return [
      { left: '50%', top: isPortraitMobile ? '87%' : '86%' },
      { left: '50%', top: isPortraitMobile ? '11%' : '12%' },
    ];
  }
  if (tableSize === 6) {
    if (isPortraitMobile) {
      // Vertical stadium geometry: seats cleanly above (23%) & below (69%) the center board (46%)
      return [
        { left: '50%', top: '87%' }, // 0 Hero
        { left: '19%', top: '69%' }, // 1 bottom-left
        { left: '19%', top: '24%' }, // 2 top-left
        { left: '50%', top: '11%' }, // 3 top-center (inside top rail!)
        { left: '81%', top: '24%' }, // 4 top-right
        { left: '81%', top: '69%' }, // 5 bottom-right
      ];
    }
    return [
      { left: '50%', top: '87%' }, // 0 Hero (bottom)
      { left: '11%', top: '66%' }, // 1 bottom-left
      { left: '14%', top: '22%' }, // 2 top-left
      { left: '50%', top: '11%' }, // 3 top-center
      { left: '86%', top: '22%' }, // 4 top-right
      { left: '89%', top: '66%' }, // 5 bottom-right
    ];
  }
  if (isPortraitMobile) {
    return [
      { left: '50%', top: '89%' }, // 0 Hero
      { left: '17%', top: '77%' }, // 1
      { left: '12%', top: '57%' }, // 2
      { left: '14%', top: '31%' }, // 3
      { left: '34%', top: '12%' }, // 4
      { left: '66%', top: '12%' }, // 5
      { left: '86%', top: '31%' }, // 6
      { left: '88%', top: '57%' }, // 7
      { left: '83%', top: '77%' }, // 8
    ];
  }
  return [
    { left: '50%', top: '88%' }, // 0 Hero
    { left: '18%', top: '79%' }, // 1
    { left: '7%', top: '52%' }, // 2
    { left: '16%', top: '22%' }, // 3
    { left: '38%', top: '10%' }, // 4
    { left: '62%', top: '10%' }, // 5
    { left: '84%', top: '22%' }, // 6
    { left: '93%', top: '52%' }, // 7
    { left: '82%', top: '79%' }, // 8
  ];
}

function badgeColor(kind: string | null): string {
  switch (kind) {
    case 'fold':
      return 'bg-stone-800/90 text-stone-400 border-stone-600/50';
    case 'check':
      return 'bg-sky-900/90 text-sky-200 border-sky-400/40';
    case 'call':
      return 'bg-emerald-900/90 text-emerald-200 border-emerald-400/45';
    case 'bet':
    case 'raise':
      return 'bg-amber-600/90 text-amber-50 border-amber-300/60';
    case 'all_in':
      return 'bg-rose-600/95 text-white border-rose-300/70';
    default:
      return 'bg-black/75 text-emerald-200/80 border-emerald-400/25';
  }
}

export const TableView: React.FC<TableViewProps> = ({
  tableState,
  onUpdateTable,
  onNextHand,
  onResetTable,
  onOpenReplay,
  onToggleAutoNextHand,
}) => {
  const { locale } = useLocale();
  const t = UI_STRINGS[locale].table;
  const [blindMode, setBlindMode] = useState(false);
  const [sliderAmount, setSliderAmount] = useState<number>(0);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [autoNextCountdown, setAutoNextCountdown] = useState<number | null>(null);
  const onNextHandRef = useRef(onNextHand);
  onNextHandRef.current = onNextHand;

  useEffect(() => {
    const onResize = () => setIsPortraitMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Auto-deal next hand 3s after hand ends when enabled
  useEffect(() => {
    if (!tableState.handOver || !tableState.config.autoNextHand) {
      setAutoNextCountdown(null);
      return;
    }
    const delaySec = 3;
    setAutoNextCountdown(delaySec);
    let remaining = delaySec;
    const interval = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(interval);
        setAutoNextCountdown(null);
        onNextHandRef.current();
      } else {
        setAutoNextCountdown(remaining);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [tableState.handOver, tableState.handNumber, tableState.config.autoNextHand]);

  const hero = tableState.players[0];
  const isHeroTurn =
    !tableState.handOver && tableState.activeSeatIndex === hero.seatIndex;
  const legal = useMemo(
    () => getLegalActions(tableState, hero.seatIndex),
    [tableState, hero.seatIndex]
  );
  const bb = tableState.config.bigBlind;
  const fourColor = tableState.config.fourColorDeck;

  const [solveMode, setSolveMode] = useState<'gto' | 'exploit'>('gto');

  // Live coach spot & instant evaluation when it's Hero's turn
  const liveSpot = useMemo(() => {
    if (!isHeroTurn) return null;
    const raw = buildCoachSpotInputFromTable(tableState);
    return raw ? { ...raw, solveMode } : null;
  }, [isHeroTurn, tableState, solveMode]);

  const baseLiveEval = useMemo(() => {
    if (!liveSpot) return null;
    return evaluateSpot(liveSpot);
  }, [liveSpot]);

  const {
    evaluation: liveEval,
    cfrLoading,
    cfrElapsedMs,
    cfrIneligibleReason,
    cfrError,
    canRunTurnCfr,
    canRunFlopCfr,
    runTurnCfr,
    runFlopCfr,
    cancelCfr,
  } = useHybridCoach(liveSpot, baseLiveEval, !blindMode);

  // Sync bet slider ONCE per Hero decision spot (never overwrite while dragging when async CFR arrives)
  const turnSpotKey = isHeroTurn
    ? `${tableState.handNumber}-${tableState.street}-${tableState.actionLog.length}`
    : '';
  useEffect(() => {
    if (isHeroTurn && (legal.canBet || legal.canRaise)) {
      const suggested = baseLiveEval?.bestAction?.amountChips;
      const defaultBet =
        suggested &&
        suggested >= legal.minBetOrRaiseTo &&
        suggested <= legal.maxBetOrRaiseTo
          ? suggested
          : legal.minBetOrRaiseTo;
      setSliderAmount(Number(defaultBet.toFixed(1)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnSpotKey]);

  // Automated bot stepping (fast-paced when Hero is folded or all-in)
  useEffect(() => {
    if (tableState.handOver || tableState.activeSeatIndex === null) return;
    const activePlayer = tableState.players[tableState.activeSeatIndex];
    if (!activePlayer || activePlayer.isHero) return;

    const delayMs = hero.folded ? 40 : hero.allIn ? 140 : 460;
    const timer = window.setTimeout(() => {
      if (hero.folded) {
        onUpdateTable(fastForwardBots(tableState));
      } else {
        const move = decideBotAction(tableState, activePlayer.seatIndex);
        const next = applyPlayerAction(tableState, move.action, move.amount);
        onUpdateTable(next);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [tableState, hero.folded, hero.allIn, onUpdateTable]);

  const handleHeroAction = (kind: GameActionKind, amount?: number) => {
    if (!isHeroTurn) return;
    // Always pass synchronous heuristic baseLiveEval so grades never depend on CFR timing or Blind Mode
    const next = applyPlayerAction(tableState, kind, amount, baseLiveEval);
    if (kind === 'fold' && !next.handOver) {
      onUpdateTable(fastForwardBots(next));
      return;
    }
    onUpdateTable(next);
  };

  const handleCoachQuickAction = (opt: CoachActionOption) => {
    if (!isHeroTurn) return;
    handleHeroAction(opt.gameAction, opt.amountChips);
  };

  const seats = getSeatCoordinates(tableState.config.tableSize, isPortraitMobile);
  const potBB = tableState.pot / bb;

  // Quick sizing presets
  const quickSizings = useMemo(() => {
    if (!isHeroTurn || (!legal.canBet && !legal.canRaise)) return [];
    const basePot = Math.max(bb * 2, tableState.pot);
    const candidates = [
      { label: '1/3', target: hero.currentBet + legal.callAmount + basePot * 0.33 },
      { label: '1/2', target: hero.currentBet + legal.callAmount + basePot * 0.5 },
      { label: '2/3', target: hero.currentBet + legal.callAmount + basePot * 0.66 },
      { label: t.potSizingPreset, target: hero.currentBet + legal.callAmount + basePot * 1.0 },
    ];
    return candidates
      .map((c) => ({
        label: c.label,
        value: Number(
          Math.max(legal.minBetOrRaiseTo, Math.min(legal.maxBetOrRaiseTo, c.target)).toFixed(1)
        ),
      }))
      .filter((c, i, arr) => i === 0 || Math.abs(c.value - arr[i - 1].value) >= bb * 0.25);
  }, [isHeroTurn, legal, tableState.pot, hero.currentBet, bb, t.potSizingPreset]);

  const optimalGameAction = !blindMode ? liveEval?.bestAction?.gameAction : null;
  const heroNetHandChips = tableState.handOver
    ? Number((hero.stack - hero.startingHandStack).toFixed(2))
    : 0;
  const heroWonShowdown = tableState.payouts.some((p) => p.seatIndex === hero.seatIndex);

  const primaryBtnCount =
    (legal.canFold ? 1 : 0) +
    (legal.canCheck ? 1 : 0) +
    (legal.canCall ? 1 : 0) +
    (legal.canBet || legal.canRaise ? 1 : 0);

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-2.5 px-2 pb-4 pt-1.5 sm:px-4 sm:gap-3">
      {/* Compact Table Control Header (hidden in ultra-short phone landscape so table+controls stay above fold) */}
      <div className="landscape-compact-hide flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/10 bg-[#0a1c16]/90 px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-mono-num rounded-md bg-emerald-900/70 px-2 py-0.5 font-bold text-emerald-200 border border-emerald-400/25">
            #{tableState.handNumber}
          </span>
          <span className="rounded-md bg-black/35 px-2 py-0.5 font-medium text-stone-300">
            {t.tableSizeMax(tableState.config.tableSize)}
          </span>
          <span className="font-mono-num text-emerald-200/70">
            {tableState.config.smallBlind}/{tableState.config.bigBlind}
            {tableState.config.ante > 0 ? ` (${tableState.config.ante})` : ''}
          </span>
          <span className="hidden sm:inline-block rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">
            {localizeStreet(tableState.street, locale)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <TermTooltip
            termKey="tableBasics"
            showIcon
            subtle={false}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-emerald-300/25 bg-black/35 px-2.5 py-1.5 text-xs font-semibold text-emerald-100/85 hover:border-amber-400/50 hover:text-amber-200"
          >
            {t.termsBtn}
          </TermTooltip>

          {onToggleAutoNextHand && (
            <button
              id="toggle-auto-next"
              type="button"
              aria-pressed={tableState.config.autoNextHand}
              title={t.autoNextTitle}
              onClick={onToggleAutoNextHand}
              className={`inline-flex min-h-[38px] items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                tableState.config.autoNextHand
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-stone-700/80 bg-stone-900/70 text-stone-400 hover:border-stone-500 hover:text-white'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.autoNext}</span>
            </button>
          )}

          <button
            id="toggle-blind-mode"
            type="button"
            aria-pressed={blindMode}
            onClick={() => setBlindMode((b) => !b)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              blindMode
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
          >
            {blindMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{blindMode ? t.blindMode : t.coachHudMode}</span>
          </button>

          <button
            id="reset-table-btn"
            type="button"
            aria-label={t.resetTitle}
            onClick={onResetTable}
            title={t.resetTitle}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900/70 px-2.5 py-1.5 text-xs font-medium text-stone-300 hover:border-stone-500 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.resetShort}</span>
          </button>
        </div>
      </div>

      {/* Main Layout: Table + Optional Live Coach HUD */}
      <div
        className={`grid gap-3 ${
          blindMode ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_395px]'
        }`}
      >
        {/* Left: Casino Felt Table + Action Controls */}
        <div className="flex flex-col gap-2.5 min-w-0">
          {/* Oval Table Stage (Vertical Stadium on Portrait iPhone, Horizontal Oval on Landscape/Desktop) */}
          <div className="table-cq relative mx-auto w-full max-w-[940px] px-0.5 py-0.5 sm:px-2 sm:py-1">
            <div
              className={`wood-rail relative mx-auto w-full landscape-compact-table ${
                isPortraitMobile
                  ? 'min-h-[412px] aspect-[10/10.9] rounded-[108px] p-2.5'
                  : 'aspect-[16/9.2] min-h-[350px] max-h-[435px] rounded-[170px] p-3.5'
              }`}
            >
              <div
                className={`felt-surface felt-inner-ring relative h-full w-full ${
                  isPortraitMobile ? 'rounded-[96px]' : 'rounded-[152px]'
                }`}
              >
                {/* Subtle Felt Watermark */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center opacity-15 select-none">
                  <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.35em] text-amber-200">
                    {t.feltBrand}
                  </span>
                  <span className="text-[8px] sm:text-[9px] uppercase tracking-[0.25em] text-emerald-100">
                    {t.feltSubtitle}
                  </span>
                </div>

                {/* Center Pot & Community Cards */}
                <div className="landscape-board-center absolute left-1/2 top-[46%] z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5">
                  {/* Crisp Single-Line Pot Chip Pill */}
                  <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-amber-400/40 bg-black/70 px-3 py-1 shadow-lg backdrop-blur-sm">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-gradient-to-tr from-amber-500 to-yellow-200 ring-2 ring-amber-400/30" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-200/80">
                      {t.pot}
                    </span>
                    <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-300">
                      {potBB.toFixed(1)} BB
                    </span>
                    {tableState.config.showPotOddsInline &&
                      isHeroTurn &&
                      legal.callAmount > 0 &&
                      !isPortraitMobile && (
                        <span className="font-mono-num border-l border-amber-300/25 pl-2 text-[10px] text-emerald-200/85">
                          {t.call} {(legal.callAmount / bb).toFixed(1)} BB
                        </span>
                      )}
                  </div>

                  {/* 5 Community Card Slots */}
                  <div className="flex items-center gap-1 sm:gap-1.5">
                    {[0, 1, 2, 3, 4].map((slot) => {
                      const card = tableState.board[slot];
                      return card ? (
                        <PlayingCard
                          key={card.id}
                          card={card}
                          fourColor={fourColor}
                          size="table"
                          animate
                        />
                      ) : (
                        <EmptyCardSlot key={slot} size="table" />
                      );
                    })}
                  </div>
                </div>

                {/* Player Seats */}
                {tableState.players.map((p, idx) => {
                  const coord = seats[idx] ?? { left: '50%', top: '50%' };
                  const isActive = tableState.activeSeatIndex === p.seatIndex && !tableState.handOver;
                  const isDealer = tableState.dealerIndex === p.seatIndex;
                  const hud = computeHUD(
                    p.hud,
                    p.archetype !== 'Hero' ? BOT_PROFILES[p.archetype] : undefined
                  );
                  const shortArch = localizeArchetypeShort(p.archetype, locale);
                  const showBotCards =
                    !p.isHero &&
                    tableState.handOver &&
                    !p.folded &&
                    tableState.players.filter((pl) => !pl.folded).length > 1;

                  return (
                    <div
                      key={p.id}
                      style={{ left: coord.left, top: coord.top }}
                      className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                    >
                      <div
                        className={`relative flex flex-col items-center ${
                          p.isHero ? 'landscape-hero-stack' : ''
                        }`}
                      >
                        {/* Cards positioned cleanly above seat plate (or inline in short-landscape for Hero) */}
                        {p.holeCards && !p.folded && (
                          <div
                            className={`mb-0.5 flex items-center ${
                              p.isHero
                                ? 'landscape-hero-cards gap-1.5 -mt-4 sm:-mt-6'
                                : isPortraitMobile
                                ? '-space-x-2.5 scale-90 origin-bottom'
                                : '-space-x-2 landscape-compact-hide'
                            }`}
                          >
                            <PlayingCard
                              card={p.holeCards[0]}
                              faceDown={!p.isHero && !showBotCards}
                              fourColor={fourColor}
                              size={p.isHero ? 'hero' : 'xs'}
                              highlighted={tableState.payouts.some(
                                (pay) => pay.seatIndex === p.seatIndex
                              )}
                              animate
                            />
                            <PlayingCard
                              card={p.holeCards[1]}
                              faceDown={!p.isHero && !showBotCards}
                              fourColor={fourColor}
                              size={p.isHero ? 'hero' : 'xs'}
                              highlighted={tableState.payouts.some(
                                (pay) => pay.seatIndex === p.seatIndex
                              )}
                              animate
                            />
                          </div>
                        )}

                        {/* Seat Nameplate & Stack */}
                        <div
                          title={!p.isHero ? `${p.name} · ${localizeArchetype(p.archetype, locale)}` : undefined}
                          className={`relative rounded-xl border text-center backdrop-blur-md transition-all ${
                            isPortraitMobile
                              ? 'min-w-[82px] px-1.5 py-1'
                              : 'min-w-[104px] sm:min-w-[116px] px-2.5 py-1.5'
                          } ${
                            p.folded
                              ? 'border-stone-700/50 bg-stone-950/65 opacity-50'
                              : isActive
                              ? 'active-seat-glow border-amber-400 bg-[#102b21]/95'
                              : p.isHero
                              ? 'border-emerald-400/45 bg-[#0c271e]/95'
                              : 'border-emerald-200/18 bg-[#071913]/90'
                          }`}
                        >
                          {/* Dealer Button */}
                          {isDealer && (
                            <span
                              title={t.dealerButton}
                              className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full border border-amber-200 bg-gradient-to-br from-amber-300 to-amber-500 text-[10px] font-black text-stone-950 shadow-md"
                            >
                              D
                            </span>
                          )}

                          <div className="flex items-center justify-center gap-1">
                            <span className="rounded bg-black/50 px-1 text-[9px] font-bold uppercase text-amber-300">
                              {p.position}
                            </span>
                            <span className="truncate max-w-[56px] sm:max-w-[72px] text-[10px] sm:text-[11px] font-semibold text-stone-100">
                              {p.isHero ? t.hero : p.name}
                            </span>
                          </div>

                          <div className="font-mono-num mt-0.5 text-[11px] sm:text-xs font-bold text-emerald-300">
                            {(p.stack / bb).toFixed(1)} BB
                          </div>

                          {/* Opponent Archetype & Live HUD stats */}
                          {!p.isHero && (
                            <div className="mt-0.5 flex items-center justify-center gap-1 text-[8px] sm:text-[9px] text-emerald-200/65 landscape-compact-hide">
                              <span className="font-semibold text-amber-200/85">
                                {shortArch}
                              </span>
                              <span className="font-mono-num">
                                {hud.vpip}/{hud.pfr}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Animated Action Callout Badge */}
                        {p.lastActionLabel && (
                          <div
                            className={`animate-badge-pop font-mono-num mt-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.2 text-[9px] sm:text-[10px] font-bold tracking-wide shadow-md ${badgeColor(
                              p.lastActionKind
                            )}`}
                          >
                            {localizeActionBadge(p.lastActionLabel, locale)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Showdown / Hand Settlement Overlay */}
                {tableState.handOver && (
                  <div className="absolute inset-x-3 bottom-3 sm:inset-x-auto sm:left-1/2 sm:bottom-5 sm:-translate-x-1/2 z-30 w-auto sm:min-w-[360px] rounded-2xl border border-amber-400/45 bg-[#071812]/96 p-3.5 shadow-2xl backdrop-blur-md animate-badge-pop">
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Trophy
                          className={`h-5 w-5 shrink-0 ${
                            heroWonShowdown ? 'text-amber-400' : 'text-emerald-300/70'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-stone-100">
                            {tableState.payouts[0]
                              ? t.winsPot(
                                  localizePlayerName(tableState.payouts[0].playerName, locale),
                                  (tableState.payouts[0].amountWon / bb).toFixed(1)
                                )
                              : t.handComplete}
                          </div>
                          <div className="truncate text-xs text-emerald-200/75">
                            {tableState.payouts[0]?.handLabel
                              ? localizeHandLabel(tableState.payouts[0].handLabel, locale)
                              : ''}
                            {tableState.rakeCollected > 0
                              ? ` · ${t.rakeLabel((tableState.rakeCollected / bb).toFixed(2))}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono-num shrink-0 rounded-lg px-2 py-1 text-xs font-bold ${
                          heroNetHandChips >= 0
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {heroNetHandChips >= 0 ? '+' : ''}
                        {(heroNetHandChips / bb).toFixed(1)} BB
                      </span>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        id="next-hand-btn"
                        type="button"
                        onClick={onNextHand}
                        className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-3.5 py-2 text-xs font-bold text-stone-950 shadow-md hover:brightness-105 active:scale-[0.98] cursor-pointer"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {autoNextCountdown !== null
                          ? t.nextHandIn(autoNextCountdown)
                          : t.nextHand}
                      </button>
                      <button
                        id="review-replay-btn"
                        type="button"
                        onClick={onOpenReplay}
                        className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-900/60 px-3.5 py-2 text-xs font-semibold text-emerald-100 hover:bg-emerald-800/70 cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                        {t.replay}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Floating Hero Action Bar (Compact in short-landscape so Fold/Call/Raise sit 100% above 390px fold!) */}
          <div className="panel-jade mx-auto w-full max-w-[940px] rounded-2xl p-2.5 sm:p-3 landscape-compact-pad">
            {isHeroTurn ? (
              <div className="flex flex-col gap-2">
                {/* Inline Coach Recommendation Strip when HUD mode is active */}
                {!blindMode && liveEval && (
                  <div className="landscape-compact-hide flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/60 px-2.5 py-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span className="text-emerald-200/80">{t.coachLabel}</span>
                      <span className="font-bold text-amber-300">
                        {localizeActionLabel(liveEval.bestAction.label, locale)}
                      </span>
                      <span className="font-mono-num text-emerald-300">
                        ({liveEval.bestAction.evBB >= 0 ? '+' : ''}
                        {liveEval.bestAction.evBB.toFixed(2)} BB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCoachQuickAction(liveEval.bestAction)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-400/20 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-400/30 cursor-pointer"
                    >
                      <Zap className="h-3 w-3" />
                      {t.followCoach}
                    </button>
                  </div>
                )}

                {/* Sizing Presets & Slider (when Bet/Raise is legal) */}
                {(legal.canBet || legal.canRaise) && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {quickSizings.map((sz) => (
                        <button
                          key={sz.label}
                          type="button"
                          onClick={() => setSliderAmount(sz.value)}
                          className={`min-h-[36px] rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            Math.abs(sliderAmount - sz.value) < bb * 0.2
                              ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                              : 'border-emerald-200/15 bg-black/35 text-emerald-100/80 hover:border-amber-400/40'
                          }`}
                        >
                          {sz.label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSliderAmount(legal.maxBetOrRaiseTo)}
                        className="min-h-[36px] rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                      >
                        {t.allInPreset}
                      </button>
                    </div>

                    <div className="flex flex-1 items-center gap-2.5 py-0.5">
                      <input
                        type="range"
                        aria-label={t.betSliderAria}
                        className="poker-slider flex-1"
                        min={legal.minBetOrRaiseTo}
                        max={legal.maxBetOrRaiseTo}
                        step={Math.max(0.5, bb * 0.5)}
                        value={Math.max(
                          legal.minBetOrRaiseTo,
                          Math.min(legal.maxBetOrRaiseTo, sliderAmount)
                        )}
                        onChange={(e) => setSliderAmount(Number(e.target.value))}
                      />
                      <span className="font-mono-num min-w-[68px] rounded-lg border border-amber-400/30 bg-black/45 px-2 py-1 text-right text-xs font-bold text-amber-300">
                        {(sliderAmount / bb).toFixed(1)} BB
                      </span>
                    </div>
                  </div>
                )}

                {/* Primary Action Buttons (Always 1 clean row of 2 or 3 large 44px+ buttons!) */}
                <div
                  className={`grid gap-2 ${
                    primaryBtnCount >= 3 ? 'grid-cols-3' : 'grid-cols-2'
                  }`}
                >
                  {legal.canFold && (
                    <button
                      id="action-fold"
                      type="button"
                      onClick={() => handleHeroAction('fold')}
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] cursor-pointer ${
                        optimalGameAction === 'fold'
                          ? 'border-amber-400 bg-rose-900/70 text-white ring-2 ring-amber-400/50'
                          : 'border-rose-500/35 bg-rose-950/50 text-rose-200 hover:bg-rose-900/60'
                      }`}
                    >
                      {t.fold}
                    </button>
                  )}

                  {legal.canCheck && (
                    <button
                      id="action-check"
                      type="button"
                      onClick={() => handleHeroAction('check')}
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] cursor-pointer ${
                        optimalGameAction === 'check'
                          ? 'border-amber-400 bg-sky-700/80 text-white ring-2 ring-amber-400/50'
                          : 'border-sky-400/35 bg-sky-950/55 text-sky-100 hover:bg-sky-900/70'
                      }`}
                    >
                      {t.check}
                    </button>
                  )}

                  {legal.canCall && (
                    <button
                      id="action-call"
                      type="button"
                      onClick={() => handleHeroAction('call')}
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] cursor-pointer ${
                        optimalGameAction === 'call'
                          ? 'border-amber-400 bg-emerald-600/85 text-white ring-2 ring-amber-400/50'
                          : 'border-emerald-400/40 bg-emerald-800/60 text-emerald-100 hover:bg-emerald-700/75'
                      }`}
                    >
                      {t.callBtn}{' '}
                      <span className="font-mono-num">
                        {(legal.callAmount / bb).toFixed(1)}
                      </span>
                    </button>
                  )}

                  {(legal.canBet || legal.canRaise) && (
                    <button
                      id="action-bet-raise"
                      type="button"
                      onClick={() =>
                        handleHeroAction(
                          sliderAmount >= legal.maxBetOrRaiseTo - 0.01
                            ? 'all_in'
                            : legal.canBet
                            ? 'bet'
                            : 'raise',
                          sliderAmount
                        )
                      }
                      className={`min-h-[44px] rounded-xl border px-2.5 py-2.5 text-xs sm:text-sm font-bold transition-all active:scale-[0.98] cursor-pointer ${
                        optimalGameAction === 'bet' ||
                        optimalGameAction === 'raise' ||
                        optimalGameAction === 'all_in'
                          ? 'border-amber-200 bg-gradient-to-r from-amber-500 to-amber-400 text-stone-950 ring-2 ring-amber-300/60'
                          : 'border-amber-400/50 bg-amber-500/85 text-stone-950 hover:bg-amber-400'
                      }`}
                    >
                      {sliderAmount >= legal.maxBetOrRaiseTo - 0.01
                        ? `${t.allInBtn} `
                        : legal.canBet
                        ? `${t.betBtn} `
                        : `${t.raiseBtn} `}
                      <span className="font-mono-num">{(sliderAmount / bb).toFixed(1)}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-emerald-200/70">
                <span>
                  {tableState.handOver
                    ? t.handSettled
                    : t.actionOn(
                        tableState.activeSeatIndex !== null
                          ? localizePlayerName(
                              tableState.players[tableState.activeSeatIndex]?.name ?? '...',
                              locale
                            )
                          : '...',
                        tableState.activeSeatIndex !== null
                          ? tableState.players[tableState.activeSeatIndex]?.position ?? ''
                          : ''
                      )}
                </span>
                {tableState.handOver && (
                  <button
                    type="button"
                    onClick={onNextHand}
                    className="min-h-[40px] shrink-0 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-300 cursor-pointer"
                  >
                    {autoNextCountdown !== null
                      ? t.nextHandIn(autoNextCountdown)
                      : t.nextHand}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Live AI Coach HUD (hidden in Blind Test Mode) */}
        {!blindMode && (
          <div className="flex flex-col gap-3">
            <CoachPanel
              evaluation={liveEval}
              title={t.coachTitle}
              onSelectAction={isHeroTurn ? handleCoachQuickAction : undefined}
              cfrLoading={cfrLoading}
              cfrElapsedMs={cfrElapsedMs}
              cfrIneligibleReason={cfrIneligibleReason}
              cfrError={cfrError}
              canRunTurnCfr={canRunTurnCfr}
              onRunTurnCfr={runTurnCfr}
              canRunFlopCfr={canRunFlopCfr}
              onRunFlopCfr={runFlopCfr}
              onCancelCfr={cancelCfr}
              solveMode={solveMode}
              onChangeSolveMode={setSolveMode}
            />

            {/* Compact Live Action Feed */}
            <div className="panel-jade rounded-2xl p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-emerald-200/70">
                <span>{t.actionFeedTitle}</span>
                <span className="font-mono-num text-emerald-300/70">
                  {t.actionFeedCount(tableState.actionLog.length)}
                </span>
              </div>
              <div
                aria-label={t.actionFeedAria}
                className="max-h-40 space-y-1 overflow-y-auto pr-1 text-xs"
              >
                {(() => {
                  const feedStart = Math.max(0, tableState.actionLog.length - 10);
                  return tableState.actionLog.slice(feedStart).map((entry, idx) => (
                    <div
                      key={`${tableState.handNumber}-${feedStart + idx}`}
                      className="flex items-center justify-between rounded-lg bg-black/25 px-2 py-1"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="text-[10px] uppercase text-emerald-300/60">
                          {localizeStreetShort(entry.street, locale)}
                        </span>
                        <span className="font-semibold text-stone-200">
                          {localizePlayerName(entry.playerName, locale)}
                        </span>
                        <span className="text-[10px] text-amber-300/80">
                          ({entry.position})
                        </span>
                      </div>
                      <span className="font-mono-num text-[11px] font-semibold text-emerald-200">
                        {localizeActionBadge(entry.label, locale)}
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

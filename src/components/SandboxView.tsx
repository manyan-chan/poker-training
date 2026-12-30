import React, { useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Eraser,
  FlaskConical,
  Grid,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Card,
  DECK_52,
  MATRIX_RANKS,
  SUITS,
  SUIT_SYMBOLS,
  matrixCellHandClass,
  parseCards,
  parseRangeString,
  rangeMatrixToString,
  tryParseCards,
} from '../engine/cards';
import { CoachSpotInput, Street, evaluateSpot } from '../engine/coach';
import {
  BOT_PROFILES,
  BotArchetype,
  Position,
  RangeMatrix,
  SANDBOX_RANGE_PRESETS,
  getRangeStats,
} from '../engine/ranges';
import {
  UI_STRINGS,
  localizeArchetype,
  localizeBotProfile,
  localizeCardParseError,
  localizeRangeLabel,
  localizeRangePresetName,
  useLocale,
} from '../i18n';
import { CoachPanel } from './CoachPanel';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';
import { TermTooltip } from './TermTooltip';
import { useHybridCoach } from './useHybridCoach';

interface SandboxViewProps {
  fourColorDeck: boolean;
}

interface SpotPreset {
  id: string;
  label: string;
  labelZh: string;
  heroStr: string;
  boardStr: string;
  rangePresetId: string;
  heroPos: Position;
  villainPos: Position;
  archetype: BotArchetype;
  potBB: number;
  toCallBB: number;
  effStackBB: number;
}

const SPOT_PRESETS: readonly SpotPreset[] = [
  {
    id: 'tp_vs_fd',
    label: 'Top Pair vs Flush Draw',
    labelZh: '頂對 vs 同花聽牌',
    heroStr: 'Ah Kd',
    boardStr: 'Kh Jh 4c',
    rangePresetId: 'capped_call',
    heroPos: 'BTN',
    villainPos: 'BB',
    archetype: 'TAG',
    potBB: 8.5,
    toCallBB: 0,
    effStackBB: 92,
  },
  {
    id: 'set_wet',
    label: 'Top Set on Wet Board',
    labelZh: '濕潤牌面頂暗三條',
    heroStr: 'Jh Jc',
    boardStr: 'Js Ts 8d',
    rangePresetId: 'capped_call',
    heroPos: 'CO',
    villainPos: 'BTN',
    archetype: 'Calling Station',
    potBB: 7.5,
    toCallBB: 0,
    effStackBB: 95,
  },
  {
    id: 'river_blocker',
    label: 'River Bluff-Catcher (A♥ Blocker)',
    labelZh: '河牌抓詐（A♥ 阻擋牌）',
    heroStr: 'Ah 9c',
    boardStr: 'Ad Jh 7h 3c 2h',
    rangePresetId: 'btn_open',
    heroPos: 'BB',
    villainPos: 'BTN',
    archetype: 'LAG',
    potBB: 30,
    toCallBB: 12,
    effStackBB: 64,
  },
  {
    id: 'combo_draw',
    label: 'Combo Draw Facing Flop Bet',
    labelZh: '複合聽牌面對翻牌下注',
    heroStr: 'Qd Jd',
    boardStr: 'Kd 9d 4c',
    rangePresetId: 'co_open',
    heroPos: 'BTN',
    villainPos: 'CO',
    archetype: 'GTO-Balanced',
    potBB: 14,
    toCallBB: 5.5,
    effStackBB: 85,
  },
];

const POSITIONS: Position[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const ARCHETYPES: BotArchetype[] = ['GTO-Balanced', 'TAG', 'LAG', 'Nit', 'Calling Station'];

export const SandboxView: React.FC<SandboxViewProps> = ({ fourColorDeck }) => {
  const { locale, isZh } = useLocale();
  const t = UI_STRINGS[locale].sandbox;

  const [heroCards, setHeroCards] = useState<Card[]>(() => parseCards('Ah Kd'));
  const [boardCards, setBoardCards] = useState<Card[]>(() => parseCards('Kh Jh 4c'));
  const [heroText, setHeroText] = useState('Ah Kd');
  const [boardText, setBoardText] = useState('Kh Jh 4c');
  const [parseError, setParseError] = useState<
    | { kind: 'hero'; msg: string }
    | { kind: 'board'; msg: string }
    | { kind: 'need_two' }
    | { kind: 'board_count' }
    | { kind: 'duplicate' }
    | null
  >(null);
  const [pickerTarget, setPickerTarget] = useState<'hero' | 'board'>('board');

  const [villainRange, setVillainRange] = useState<RangeMatrix>(() =>
    parseRangeString(
      SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString
    )
  );
  const [rangeLabel, setRangeLabel] = useState('Capped Calling Range');
  const [heroPos, setHeroPos] = useState<Position>('BTN');
  const [villainPos, setVillainPos] = useState<Position>('BB');
  const [archetype, setArchetype] = useState<BotArchetype>('TAG');
  const [applyArchetypeToRange, setApplyArchetypeToRange] = useState<boolean>(false);
  const [solveMode, setSolveMode] = useState<'gto' | 'exploit'>('gto');
  const [useCustomFoldLock, setUseCustomFoldLock] = useState<boolean>(false);
  const [customFoldLockPct, setCustomFoldLockPct] = useState<number>(65);
  const [potBB, setPotBB] = useState<number>(8.5);
  const [toCallBB, setToCallBB] = useState<number>(0);
  const [effStackBB, setEffStackBB] = useState<number>(92);

  // Drag paint state for 13x13 matrix
  const paintModeRef = useRef<number | null>(null);

  const usedIds = useMemo(() => {
    const s = new Set<number>();
    heroCards.forEach((c) => s.add(c.id));
    boardCards.forEach((c) => s.add(c.id));
    return s;
  }, [heroCards, boardCards]);

  const applyPreset = (preset: SpotPreset) => {
    const h = parseCards(preset.heroStr);
    const b = parseCards(preset.boardStr);
    const rp = SANDBOX_RANGE_PRESETS.find((p) => p.id === preset.rangePresetId);
    setHeroCards(h);
    setBoardCards(b);
    setHeroText(preset.heroStr);
    setBoardText(preset.boardStr);
    setParseError(null);
    if (rp) {
      setVillainRange(parseRangeString(rp.rangeString));
      setRangeLabel(rp.name);
    }
    setHeroPos(preset.heroPos);
    setVillainPos(preset.villainPos);
    setArchetype(preset.archetype);
    setPotBB(preset.potBB);
    setToCallBB(preset.toCallBB);
    setEffStackBB(preset.effStackBB);
  };

  const handleImportText = (nextHero: string, nextBoard: string) => {
    setHeroText(nextHero);
    setBoardText(nextBoard);
    const hRes = tryParseCards(nextHero);
    const bRes = tryParseCards(nextBoard);
    if (hRes.error) {
      setParseError({ kind: 'hero', msg: hRes.error });
      return;
    }
    if (bRes.error) {
      setParseError({ kind: 'board', msg: bRes.error });
      return;
    }
    if (hRes.cards.length !== 2) {
      setParseError({ kind: 'need_two' });
      return;
    }
    if (![0, 3, 4, 5].includes(bRes.cards.length)) {
      setParseError({ kind: 'board_count' });
      return;
    }
    const allIds = new Set([...hRes.cards.map((c) => c.id), ...bRes.cards.map((c) => c.id)]);
    if (allIds.size !== hRes.cards.length + bRes.cards.length) {
      setParseError({ kind: 'duplicate' });
      return;
    }
    setParseError(null);
    setHeroCards(hRes.cards);
    setBoardCards(bRes.cards);
  };

  const renderedError = useMemo(() => {
    if (!parseError) return null;
    switch (parseError.kind) {
      case 'hero':
        return t.errHeroCards(localizeCardParseError(parseError.msg, locale));
      case 'board':
        return t.errBoardCards(localizeCardParseError(parseError.msg, locale));
      case 'need_two':
        return t.errHeroNeedTwo;
      case 'board_count':
        return t.errBoardCount;
      case 'duplicate':
        return t.errDuplicateCard;
    }
  }, [parseError, locale, t]);

  const handlePickCard = (card: Card) => {
    // Clicking an already placed card removes it
    if (heroCards.some((c) => c.id === card.id)) {
      const next = heroCards.filter((c) => c.id !== card.id);
      setHeroCards(next);
      setHeroText(next.map((c) => c.code).join(' '));
      return;
    }
    if (boardCards.some((c) => c.id === card.id)) {
      const next = boardCards.filter((c) => c.id !== card.id);
      setBoardCards(next);
      setBoardText(next.map((c) => c.code).join(' '));
      return;
    }

    if (pickerTarget === 'hero') {
      const next = heroCards.length >= 2 ? [heroCards[1], card] : [...heroCards, card];
      setHeroCards(next);
      setHeroText(next.map((c) => c.code).join(' '));
      setParseError(null);
    } else {
      if (boardCards.length >= 5) return;
      const next = [...boardCards, card];
      setBoardCards(next);
      setBoardText(next.map((c) => c.code).join(' '));
      setParseError(null);
    }
  };

  const toggleMatrixCell = (handClass: string, forceValue?: number) => {
    setVillainRange((prev) => {
      const next = { ...prev };
      const targetVal =
        forceValue !== undefined ? forceValue : (prev[handClass] ?? 0) > 0 ? 0 : 1;
      if (targetVal <= 0) delete next[handClass];
      else next[handClass] = targetVal;
      return next;
    });
    setRangeLabel('Custom Matrix');
  };

  const rangeStats = useMemo(() => getRangeStats(villainRange), [villainRange]);

  const sandboxSpot: CoachSpotInput | null = useMemo(() => {
    if (heroCards.length !== 2) return null;
    if (![0, 3, 4, 5].includes(boardCards.length)) return null;
    const street: Street =
      boardCards.length === 0
        ? 'preflop'
        : boardCards.length === 3
        ? 'flop'
        : boardCards.length === 4
        ? 'turn'
        : 'river';

    return {
      street,
      heroCards: [heroCards[0], heroCards[1]],
      board: boardCards,
      heroPosition: heroPos,
      villainPosition: villainPos,
      villainArchetype: archetype,
      villainRange,
      villainRangeLabel: rangeLabel,
      applyArchetypeToCustomRange: applyArchetypeToRange,
      solveMode,
      exploitOverride:
        solveMode === 'exploit' && useCustomFoldLock
          ? { lockFoldPct: customFoldLockPct }
          : undefined,
      pot: Math.max(1, potBB),
      toCall: Math.max(0, toCallBB),
      heroStack: Math.max(1, effStackBB),
      villainStack: Math.max(1, effStackBB),
      bigBlind: 1,
      facingBetCount: toCallBB > 0 ? 1 : 0,
      isInPosition: heroPos === 'BTN' || (heroPos === 'CO' && villainPos !== 'BTN'),
      isPreflopAggressor: toCallBB === 0,
    };
  }, [
    heroCards,
    boardCards,
    heroPos,
    villainPos,
    archetype,
    applyArchetypeToRange,
    solveMode,
    useCustomFoldLock,
    customFoldLockPct,
    villainRange,
    rangeLabel,
    potBB,
    toCallBB,
    effStackBB,
  ]);

  const baseEvaluation = useMemo(
    () => (sandboxSpot ? evaluateSpot(sandboxSpot) : null),
    [sandboxSpot]
  );

  const {
    evaluation,
    cfrLoading,
    cfrElapsedMs,
    cfrIneligibleReason,
    cfrError,
    canRunTurnCfr,
    canRunFlopCfr,
    runTurnCfr,
    runFlopCfr,
    cancelCfr,
  } = useHybridCoach(sandboxSpot, baseEvaluation, true, true);

  return (
    <div
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-3 px-2 pb-8 pt-2.5 sm:gap-4 sm:px-5"
      onPointerUp={() => {
        paintModeRef.current = null;
      }}
    >
      {/* Classic Spot Presets Strip */}
      <div className="panel-jade flex flex-wrap items-center justify-between gap-2 rounded-2xl p-2.5 sm:p-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-amber-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
            {t.classicPresets}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SPOT_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p)}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-emerald-300/25 bg-black/35 px-2.5 py-1 text-xs font-semibold text-emerald-100 hover:border-amber-400/60 hover:text-amber-200 cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-amber-400" />
              {isZh ? p.labelZh : p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 3-Column Sandbox Grid */}
      <div className="grid gap-3 sm:gap-4 xl:grid-cols-[360px_minmax(0,1fr)_390px]">
        {/* Column 1: Cards, Shorthand Import & Spot Parameters */}
        <div className="flex flex-col gap-3">
          <div className="panel-jade flex flex-col gap-3 rounded-2xl p-2.5 sm:p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-100">
                <Calculator className="h-4 w-4 text-amber-400" />
                {t.heroHandAndBoard}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setBoardCards([]);
                  setBoardText('');
                  setParseError(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                {t.clearBoard}
              </button>
            </div>

            {/* Visual Selected Cards */}
            <div className="felt-surface flex flex-col gap-3 rounded-xl p-3 border border-emerald-400/20">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-200/70">
                    {t.hero} ({heroPos})
                  </div>
                  <div className="mt-1 flex gap-1.5">
                    {[0, 1].map((i) =>
                      heroCards[i] ? (
                        <PlayingCard
                          key={heroCards[i].id}
                          card={heroCards[i]}
                          fourColor={fourColorDeck}
                          size="sm"
                          highlighted={pickerTarget === 'hero'}
                          onClick={() => handlePickCard(heroCards[i])}
                        />
                      ) : (
                        <EmptyCardSlot key={i} size="sm" label="H" />
                      )
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-emerald-200/70">
                    {t.boardCount(boardCards.length)}
                  </div>
                  <div className="mt-1 flex gap-1">
                    {[0, 1, 2, 3, 4].map((i) =>
                      boardCards[i] ? (
                        <PlayingCard
                          key={boardCards[i].id}
                          card={boardCards[i]}
                          fourColor={fourColorDeck}
                          size="xs"
                          highlighted={pickerTarget === 'board'}
                          onClick={() => handlePickCard(boardCards[i])}
                        />
                      ) : (
                        <EmptyCardSlot key={i} size="xs" />
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Shorthand Text Import */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                  {t.heroShorthand}
                </label>
                <input
                  id="sandbox-hero-input"
                  type="text"
                  value={heroText}
                  onChange={(e) => handleImportText(e.target.value, boardText)}
                  placeholder="Ah Kd"
                  className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                  {t.boardShorthand}
                </label>
                <input
                  id="sandbox-board-input"
                  type="text"
                  value={boardText}
                  onChange={(e) => handleImportText(heroText, e.target.value)}
                  placeholder="Kh Jh 4c"
                  className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            </div>
            {renderedError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] text-rose-200"
              >
                {renderedError}
              </div>
            )}

            {/* Target Selector + 52-Card Interactive Picker */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-[10px] font-bold uppercase text-emerald-200/60">
                {t.quickCardPicker}
              </span>
              <div className="flex rounded-lg bg-black/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPickerTarget('hero')}
                  className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                    pickerTarget === 'hero'
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-emerald-200/70'
                  }`}
                >
                  {t.pickHero}
                </button>
                <button
                  type="button"
                  onClick={() => setPickerTarget('board')}
                  className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                    pickerTarget === 'board'
                      ? 'bg-amber-400 text-stone-950'
                      : 'text-emerald-200/70'
                  }`}
                >
                  {t.pickBoard}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              {SUITS.map((suit) => {
                const suitColor = fourColorDeck
                  ? suit === 'h'
                    ? 'text-rose-400'
                    : suit === 'd'
                    ? 'text-sky-400'
                    : suit === 'c'
                    ? 'text-emerald-400'
                    : 'text-stone-200'
                  : suit === 'h' || suit === 'd'
                  ? 'text-rose-400'
                  : 'text-stone-200';

                return (
                  <div key={suit} className="grid grid-cols-13 gap-0.5">
                    {MATRIX_RANKS.map((rChar) => {
                      const card = DECK_52.find(
                        (c) => c.code === `${rChar}${suit}`
                      )!;
                      const isUsed = usedIds.has(card.id);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => handlePickCard(card)}
                          title={card.code}
                          className={`font-mono-num flex flex-col items-center justify-center rounded border py-1 text-[10px] font-bold transition-colors cursor-pointer ${
                            isUsed
                              ? 'border-amber-400 bg-amber-400/25 text-amber-200'
                              : `border-emerald-200/10 bg-black/35 hover:border-emerald-300/45 ${suitColor}`
                          }`}
                        >
                          <span>{rChar}</span>
                          <span className="text-[9px] leading-none">
                            {SUIT_SYMBOLS[suit]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Pot, Stack, Position & Facing Bet Controls */}
          <div className="panel-jade grid grid-cols-2 gap-2.5 rounded-2xl p-4">
            <div>
              <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                {t.potSizeBB}
              </label>
              <input
                type="number"
                min={1}
                step={0.5}
                value={potBB}
                onChange={(e) => setPotBB(Math.max(1, Number(e.target.value)))}
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                {t.facingBetBB}
              </label>
              <input
                type="number"
                min={0}
                step={0.5}
                value={toCallBB}
                onChange={(e) => setToCallBB(Math.max(0, Number(e.target.value)))}
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                {t.effStackBB}
              </label>
              <input
                type="number"
                min={1}
                step={1}
                value={effStackBB}
                onChange={(e) => setEffStackBB(Math.max(1, Number(e.target.value)))}
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                {t.heroPosition}
              </label>
              <select
                value={heroPos}
                onChange={(e) => setHeroPos(e.target.value as Position)}
                className="mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              >
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="text-[10px] font-semibold uppercase text-emerald-200/65">
                {t.villainArchetype}
              </label>
              <select
                value={archetype}
                onChange={(e) => setArchetype(e.target.value as BotArchetype)}
                className="mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
              >
                {ARCHETYPES.map((a) => {
                  const prof = localizeBotProfile(
                    a,
                    BOT_PROFILES[a].tagline,
                    BOT_PROFILES[a].description,
                    locale
                  );
                  return (
                    <option key={a} value={a}>
                      {localizeArchetype(a, locale)} — {prof.tagline}
                    </option>
                  );
                })}
              </select>
              <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[10px] text-emerald-200/70">
                <input
                  type="checkbox"
                  checked={applyArchetypeToRange}
                  onChange={(e) => setApplyArchetypeToRange(e.target.checked)}
                  className="h-3 w-3 rounded border-emerald-300/30 bg-black/50 accent-amber-400"
                />
                <span>
                  {locale === 'zh-Hant'
                    ? '依對手風格調整右側自訂範圍（未勾選時僅套用棄牌偏差）'
                    : 'Scale custom range by archetype (unchecked: range used as-is)'}
                </span>
              </label>
              {solveMode === 'exploit' && (
                <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/10 p-2">
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[10px] font-semibold text-amber-200">
                    <span className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={useCustomFoldLock}
                        onChange={(e) => setUseCustomFoldLock(e.target.checked)}
                        className="h-3 w-3 rounded border-amber-300/40 bg-black/50 accent-amber-400"
                      />
                      {locale === 'zh-Hant'
                        ? '節點鎖定：對手面對下注棄牌率'
                        : 'Node-Lock: Villain Fold% vs Bet'}
                    </span>
                    <span className="font-mono-num">
                      {useCustomFoldLock
                        ? `${customFoldLockPct}%`
                        : locale === 'zh-Hant'
                        ? '依風格自動'
                        : 'Auto'}
                    </span>
                  </label>
                  {useCustomFoldLock && (
                    <input
                      type="range"
                      min={5}
                      max={95}
                      step={5}
                      value={customFoldLockPct}
                      onChange={(e) => setCustomFoldLockPct(Number(e.target.value))}
                      className="mt-1.5 h-1.5 w-full cursor-pointer accent-amber-400"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Column 2: Interactive 13x13 Villain Range Matrix */}
        <div className="panel-jade flex flex-col gap-3 rounded-2xl p-2.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-100">
                <Grid className="h-4 w-4 text-amber-400" />
                {t.matrixTitle}
              </h2>
              <p className="text-[11px] text-emerald-200/65">{t.matrixSubtitle}</p>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono-num rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
                {t.combosTag(rangeStats.pct, rangeStats.combos)}
              </span>
              <button
                type="button"
                aria-label={t.clearMatrixAria}
                title={t.clearMatrixAria}
                onClick={() => {
                  setVillainRange({});
                  setRangeLabel('Empty Range');
                }}
                className="rounded-lg border border-stone-700 bg-black/40 p-1.5 text-stone-400 hover:text-rose-300 cursor-pointer"
              >
                <Eraser className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Preset Range Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {SANDBOX_RANGE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setVillainRange(parseRangeString(preset.rangeString));
                  setRangeLabel(preset.name);
                }}
                className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  rangeLabel === preset.name
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-emerald-200/15 bg-black/35 text-emerald-100/75 hover:border-emerald-300/40'
                }`}
              >
                {localizeRangePresetName(preset.id, preset.name, locale)}
              </button>
            ))}
          </div>

          {/* 13x13 Interactive Grid */}
          <div
            className="grid select-none grid-cols-13 gap-[2px] rounded-xl border border-emerald-200/15 bg-black/45 p-1.5"
            style={{ touchAction: 'none' }}
          >
            {Array.from({ length: 13 }).map((_, row) =>
              Array.from({ length: 13 }).map((__, col) => {
                const hc = matrixCellHandClass(row, col);
                const w = villainRange[hc] ?? 0;
                const isPair = row === col;
                const isSuited = row < col;

                let cellStyle = 'bg-stone-900/75 text-stone-500 border-stone-800/70';
                if (w > 0) {
                  if (isPair) {
                    cellStyle =
                      'bg-amber-500/80 text-stone-950 border-amber-300/80 font-extrabold';
                  } else if (isSuited) {
                    cellStyle =
                      'bg-emerald-500/75 text-stone-950 border-emerald-300/70 font-bold';
                  } else {
                    cellStyle =
                      'bg-teal-600/70 text-white border-teal-300/50 font-semibold';
                  }
                }

                return (
                  <button
                    key={hc}
                    type="button"
                    aria-pressed={w > 0}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const nextVal = w > 0 ? 0 : 1;
                      paintModeRef.current = nextVal;
                      toggleMatrixCell(hc, nextVal);
                    }}
                    onPointerEnter={() => {
                      if (paintModeRef.current !== null) {
                        toggleMatrixCell(hc, paintModeRef.current);
                      }
                    }}
                    className={`font-mono-num aspect-square flex items-center justify-center rounded-[4px] border text-[9px] sm:text-[10px] leading-none transition-colors cursor-pointer ${cellStyle}`}
                    style={w > 0 && w < 1 ? { opacity: 0.45 + w * 0.55 } : undefined}
                  >
                    {hc}
                  </button>
                );
              })
            )}
          </div>

          {/* Range String Readout */}
          <div className="rounded-xl border border-emerald-200/10 bg-black/35 p-2.5 text-[11px]">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-emerald-200/55">
              <span>{t.rangeNotation(localizeRangeLabel(rangeLabel, locale))}</span>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-amber-400" />
                  <TermTooltip termKey="pairs">{t.pairs}</TermTooltip>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-emerald-400" />
                  <TermTooltip termKey="suited">{t.suited}</TermTooltip>
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-xs bg-teal-500" />
                  <TermTooltip termKey="offsuit">{t.offsuit}</TermTooltip>
                </span>
              </div>
            </div>
            <div className="font-mono-num mt-1 max-h-14 overflow-y-auto text-emerald-100/80 break-words">
              {rangeMatrixToString(villainRange) || t.emptyNotation}
            </div>
          </div>
        </div>

        {/* Column 3: Live Equity & Spot EV Coach Panel */}
        <div className="flex flex-col gap-3">
          <CoachPanel
            evaluation={evaluation}
            title={t.labTitle}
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

          {evaluation?.engineSource === 'cfr-wasm' &&
            evaluation.rangeStrategy &&
            evaluation.rangeStrategy.length > 0 && (
              <div className="panel-jade rounded-2xl p-3">
                <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-200/80">
                  <span>
                    {locale === 'zh-Hant'
                      ? 'Hero 全範圍 CFR 策略 (13×13)'
                      : 'Hero Range Strategy (13×13 CFR)'}
                  </span>
                  <span className="font-mono-num text-[9px] text-emerald-200/60">
                    {locale === 'zh-Hant'
                      ? '綠=加/下 · 藍=過/跟 · 紅=棄'
                      : 'G=Bet/R · B=Chk/C · R=Fold'}
                  </span>
                </div>
                <div className="grid grid-cols-13 gap-[2px]">
                  {(() => {
                    const stratMap = new Map(
                      evaluation.rangeStrategy!.map((s) => [s.handClass, s])
                    );
                    const ranks = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'];
                    return ranks.flatMap((r1, ri) =>
                      ranks.map((r2, ci) => {
                        const hc =
                          ri === ci
                            ? `${r1}${r2}`
                            : ri < ci
                            ? `${r1}${r2}s`
                            : `${r2}${r1}o`;
                        const cell = stratMap.get(hc);
                        if (!cell) {
                          return (
                            <div
                              key={hc}
                              title={`${hc}: not in range`}
                              className="flex aspect-square items-center justify-center rounded-[2px] bg-black/30 text-[7px] text-stone-600"
                            >
                              {hc}
                            </div>
                          );
                        }
                        const agg = Math.min(100, cell.betPct + cell.raisePct + cell.allInPct);
                        const pass = Math.min(100, cell.checkPct + cell.callPct);
                        const fold = Math.min(100, cell.foldPct);
                        const bg = `linear-gradient(90deg, rgba(16,185,129,0.72) 0% ${agg}%, rgba(56,189,248,0.6) ${agg}% ${
                          agg + pass
                        }%, rgba(244,63,94,0.62) ${agg + pass}% 100%)`;
                        return (
                          <div
                            key={hc}
                            title={`${hc} (${cell.combos.toFixed(1)}c, EV ${cell.evBb >= 0 ? '+' : ''}${cell.evBb.toFixed(2)} BB) | B/R ${agg.toFixed(0)}% · Chk/C ${pass.toFixed(0)}% · F ${fold.toFixed(0)}%`}
                            style={{ background: bg }}
                            className="flex aspect-square items-center justify-center rounded-[2px] text-[7px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]"
                          >
                            {hc.length === 2 ? hc : hc.slice(0, 2)}
                          </div>
                        );
                      })
                    );
                  })()}
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
};

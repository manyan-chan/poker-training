import {
  ALL_169_HANDS,
  Card,
  RANK_NAMES,
  SUIT_SYMBOLS,
  expandHandClassToCombos,
  handClassFromCards,
  parseRangeString,
} from './cards';
import {
  BoardTexture,
  calculateEquityVsRange,
  calculateMDF,
  calculatePotOdds,
  calculateSPR,
  classifyBoardTexture,
} from './equity';
import {
  DrawAnalysis,
  HandCategory,
  analyzeDraws,
  evaluateHand,
} from './handEvaluator';
import {
  BOT_PROFILES,
  BotArchetype,
  BotProfile,
  Position,
  RangeContext,
  RangeMatrix,
  SANDBOX_RANGE_PRESETS,
  SessionHUDStats,
  adjustRangeForArchetype,
  deriveProfileFromHUD,
  getFacingOpenRanges,
  getFacingThreeBetRanges,
  getRFIRange,
  normalizePositionBucket,
} from './ranges';

export type Street = 'preflop' | 'flop' | 'turn' | 'river';

export type CoachActionId =
  | 'fold'
  | 'check'
  | 'call'
  | 'bet_33'
  | 'bet_66'
  | 'bet_100'
  | 'raise'
  | 'all_in';

export type GameActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'all_in';

export type TacticalStance =
  | 'Value Push'
  | 'Balanced Play'
  | 'Cautious / Pot Control'
  | 'Disciplined Fold';

export type DecisionGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export type SkillCategory = 'preflop' | 'value_sizing' | 'aggression' | 'defense';

export const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  preflop: 'Preflop Ranges & 3-Betting',
  value_sizing: 'Value Betting & Bet Sizing',
  aggression: 'C-Betting, Semi-Bluffs & Bluffs',
  defense: 'Pot Odds, MDF & Bluff-Catching',
};

export type SolveMode = 'gto' | 'exploit';

export interface StreetActionLineItem {
  kind: 'check' | 'bet' | 'raise' | 'all_in' | 'call';
  /** Incremental bet size (for 'bet') or total street bet (for 'raise'/'all_in'), in 0.1 BB units */
  amountTenths?: number;
}

export interface ExploitOverride {
  /** Optional explicit target fold % (0..100) for Villain facing Hero bets/raises */
  lockFoldPct?: number;
  /** Optional multiplier on Villain's bluff/semi-bluff betting frequency */
  bluffFreqScale?: number;
  /** Optional multiplier on Villain's overall opening bet frequency */
  aggressionScale?: number;
}

export interface RangeClassStrategy {
  handClass: string;
  combos: number;
  evBb: number;
  foldPct: number;
  checkPct: number;
  callPct: number;
  betPct: number;
  raisePct: number;
  allInPct: number;
}

export interface CoachSpotInput {
  street: Street;
  heroCards: readonly [Card, Card];
  board: readonly Card[];
  heroPosition: Position;
  villainPosition?: Position;
  villainArchetype?: BotArchetype;
  /** Observed session HUD stats for live play; prevents coaching from peeking at hidden bot archetype labels */
  villainHUD?: SessionHUDStats;
  villainRange?: RangeMatrix;
  villainRangeLabel?: string;
  /** When true, also scales an explicit custom villainRange by the resolved archetype/HUD tightness */
  applyArchetypeToCustomRange?: boolean;
  /** 'gto' = pure baseline Nash equilibrium; 'exploit' = node-locked / profile-adjusted counter-strategy */
  solveMode?: SolveMode;
  exploitOverride?: ExploitOverride;
  pot: number;
  toCall: number;
  heroStack: number;
  villainStack: number;
  bigBlind: number;
  minRaiseTo?: number;
  heroCurrentBet?: number;
  /** Preflop: 0=unopened, 1=facing open, 2=facing 3-bet, 3+=4-bet+. Postflop: 0=checked to, 1=facing bet, 2+=facing raise */
  facingBetCount?: number;
  /** Number of preflop raises (0=limped, 1=SRP, 2=3-bet pot, 3+=4-bet+ pot) */
  preflopRaiseCount?: number;
  /** Number of postflop bets/raises made by Villain on prior streets */
  priorStreetAggression?: number;
  /** Exact current-street postflop action history for HU CFR game-tree replay */
  streetActionLine?: StreetActionLineItem[];
  isPreflopAggressor?: boolean;
  isInPosition?: boolean;
  playersInPot?: number;
  isHeadsUp?: boolean;
  /** Cash-game rake percentage (e.g. 5 for 5%) and cap in BB (e.g. 3) */
  rakePct?: number;
  rakeCapBB?: number;
  customOverrides?: Record<string, string>;
  seed?: number;
}

export interface CoachActionOption {
  id: CoachActionId;
  label: string;
  shortLabel: string;
  gameAction: GameActionKind;
  /** Total chips to put into pot on this street (for bet/raise/all_in), or incremental chips to call */
  amountChips: number;
  amountBB: number;
  evBB: number;
  evLossBB: number;
  isOptimal: boolean;
  /** Exact mixed strategy frequency (0..100%) when solved by postflop-solver CFR-WASM */
  gtoFreqPct?: number;
  /** Baseline GTO frequency (0..100%) shown alongside when running in Exploit mode */
  gtoBaselineFreqPct?: number;
  /** Exact card-removal-aware Villain response frequencies from CFR-WASM */
  villainFoldPct?: number;
  villainCallPct?: number;
  villainRaisePct?: number;
  foldEquityPct: number;
  equityWhenCalledPct: number;
  rationale: string;
}

export interface CoachEvaluation {
  engineSource: 'heuristic-ts' | 'cfr-wasm';
  solveMode?: SolveMode;
  exploitabilityPct?: number;
  solveTimeMs?: number;
  heroEqr?: number;
  lockedNodeCount?: number;
  baselineGtoEvBB?: number;
  exploitGainBB?: number;
  gtoBestKind?: string;
  rangeStrategy?: RangeClassStrategy[];
  stance: TacticalStance;
  skillCategory: SkillCategory;
  equityPct: number;
  equityMethod: 'exact' | 'monte-carlo' | 'cfr';
  potOddsPct: number;
  requiredEquityPct: number;
  spr: number;
  mdfPct: number;
  handLabel: string;
  handCategory: HandCategory | null;
  boardTexture: BoardTexture;
  draws: DrawAnalysis;
  blockerNotes: string[];
  villainRangeLabel: string;
  villainCombos: number;
  options: CoachActionOption[];
  bestAction: CoachActionOption;
  summary: string;
}

export interface DecisionGradeResult {
  grade: DecisionGrade;
  evLossBB: number;
  chosenEVBB: number;
  optimalEVBB: number;
  matchedOption: CoachActionOption;
  skillCategory: SkillCategory;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/**
 * Resolves the effective villain profile from observed HUD stats when available
 * (avoiding hidden-label leaks in live play), or from the explicit archetype preset.
 */
export function resolveVillainProfile(spot: CoachSpotInput): {
  profile: BotProfile;
  sourceLabel: string;
  isObserved: boolean;
} {
  if (spot.solveMode === 'gto' && !spot.exploitOverride?.lockFoldPct) {
    return {
      profile: BOT_PROFILES['GTO-Balanced'],
      sourceLabel: 'GTO-Balanced',
      isObserved: false,
    };
  }
  if (spot.villainHUD) {
    const derived = deriveProfileFromHUD(spot.villainHUD);
    return {
      profile: derived.profile,
      sourceLabel: derived.isObserved ? derived.label : 'GTO-Balanced',
      isObserved: derived.isObserved,
    };
  }
  const arch = spot.villainArchetype ?? 'GTO-Balanced';
  return {
    profile: BOT_PROFILES[arch],
    sourceLabel: arch,
    isObserved: false,
  };
}

/**
 * Narrows an inferred postflop villain range based on street progression, betting
 * aggression, and villain bluff frequency so equity vs a multi-street range isn't overstated.
 * Evaluates every unblocked combo in each hand class to avoid suit-ordering bias.
 */
function narrowRangeForPostflopAction(
  baseRange: RangeMatrix,
  board: readonly Card[],
  heroCards: readonly [Card, Card],
  street: Street,
  aggressionCount: number,
  facingRaise: boolean,
  profile: BotProfile
): RangeMatrix {
  if (board.length < 3 || aggressionCount <= 0) return baseRange;

  const deadIds = new Set<number>([heroCards[0].id, heroCards[1].id, ...board.map((c) => c.id)]);
  const topBoardRank = Math.max(...board.map((c) => c.rank));
  const isRiver = street === 'river';
  const isTurn = street === 'turn';

  // Higher intensity = tighter continuation/betting distribution
  const intensity = Math.min(3, aggressionCount + (facingRaise ? 1 : 0));
  // Scale polarized bluff tail by opponent bluff tendency (Nit ~0.36x, GTO 1.0x, LAG ~1.36x)
  const bluffScale = clamp(profile.bluffFreq / 0.28, 0.3, 1.5);

  const narrowed: RangeMatrix = {};
  let keptClasses = 0;

  for (const hc of ALL_169_HANDS) {
    const baseW = baseRange[hc] ?? 0;
    if (baseW <= 0) continue;

    const combos = expandHandClassToCombos(hc, deadIds);
    if (combos.length === 0) continue;

    let multSum = 0;
    for (const combo of combos) {
      const handEv = evaluateHand([combo[0], combo[1], ...board]);
      const draws = !isRiver ? analyzeDraws(combo, board) : null;

      let mult = 1.0;
      if (handEv.category >= HandCategory.TWO_PAIR) {
        // Strong value always continues / barrels / raises
        mult = 1.0;
      } else if (handEv.category === HandCategory.ONE_PAIR) {
        const pairRank = handEv.kickers[0];
        if (pairRank >= topBoardRank) {
          // Overpair or Top Pair
          mult = facingRaise ? 0.85 : 1.0;
        } else {
          // Middle/bottom pair thins out on heavy multi-street aggression
          mult = intensity >= 3 ? 0.25 : intensity === 2 ? 0.45 : 0.7;
        }
      } else if (draws && (draws.hasFlushDraw || draws.hasOESD)) {
        // Strong draws continue/semi-bluff aggressively on flop/turn
        const drawBase = isTurn ? 0.8 : 0.9;
        mult = clamp(drawBase * (0.65 + 0.35 * bluffScale), 0.35, 1.0);
      } else if (draws && draws.hasGutshot) {
        const gsBase = intensity >= 2 ? 0.4 : 0.65;
        mult = clamp(gsBase * (0.55 + 0.45 * bluffScale), 0.15, 0.95);
      } else {
        // Pure air: polarized bluff tail scaled by opponent bluff frequency
        const airBase = isRiver
          ? facingRaise
            ? 0.16
            : intensity >= 2
            ? 0.22
            : 0.3
          : intensity >= 2
          ? 0.3
          : 0.45;
        mult = clamp(airBase * bluffScale, 0.05, 0.75);
      }
      multSum += mult;
    }

    const avgMult = multSum / combos.length;
    const nextW = Number((baseW * avgMult).toFixed(2));
    if (nextW >= 0.08) {
      narrowed[hc] = Math.min(1, nextW);
      keptClasses++;
    }
  }

  // Guard against over-narrowing on extreme textures
  return keptClasses >= 6 ? narrowed : baseRange;
}

export interface InferredVillainRange {
  range: RangeMatrix;
  label: string;
  context: RangeContext;
  isCustomRange: boolean;
  rangeTightenedByProfile: boolean;
}

export function inferVillainRange(spot: CoachSpotInput): InferredVillainRange {
  const { profile, sourceLabel, isObserved } = resolveVillainProfile(spot);
  const rangeTightenedByProfile = profile.rangeTightness < 0.98;
  const facing = spot.facingBetCount ?? (spot.toCall > 0 ? 1 : 0);

  if (spot.villainRange && Object.keys(spot.villainRange).length > 0) {
    const context: RangeContext =
      spot.street === 'preflop'
        ? facing === 0
          ? 'call'
          : facing === 1
          ? 'open'
          : facing === 2
          ? 'threeBet'
          : 'fourBet'
        : facing >= 2
        ? 'postflopRaise'
        : spot.toCall > 0
        ? 'postflopBet'
        : 'postflopCall';
    const baseLabel = spot.villainRangeLabel ?? 'Custom Range';
    if (spot.applyArchetypeToCustomRange && sourceLabel !== 'GTO-Balanced') {
      return {
        range: adjustRangeForArchetype(spot.villainRange, profile, context),
        label: `${baseLabel} (${sourceLabel})`,
        context,
        isCustomRange: true,
        rangeTightenedByProfile,
      };
    }
    return {
      range: spot.villainRange,
      label: baseLabel,
      context,
      isCustomRange: true,
      rangeTightenedByProfile: false,
    };
  }

  const vPos = spot.villainPosition ?? (spot.heroPosition === 'BTN' ? 'BB' : 'BTN');
  const pfRaises = spot.preflopRaiseCount ?? 1;
  const isHU = Boolean(spot.isHeadsUp);

  let base: RangeMatrix;
  let label: string;
  let context: RangeContext;

  if (spot.street === 'preflop') {
    if (facing === 0) {
      base = parseRangeString(
        SANDBOX_RANGE_PRESETS.find((p) => p.id === 'bb_defend')!.rangeString
      );
      label = `${vPos} Defense Range`;
      context = 'call';
    } else if (facing === 1) {
      base = getRFIRange(
        vPos,
        spot.villainStack / Math.max(0.01, spot.bigBlind),
        spot.customOverrides,
        isHU
      );
      label = `${vPos} Open Range`;
      context = 'open';
    } else if (facing === 2) {
      base = getFacingOpenRanges(vPos, spot.customOverrides).threeBet;
      label = `${vPos} 3-Bet Range`;
      context = 'threeBet';
    } else {
      base = getFacingThreeBetRanges(spot.customOverrides).fourBet;
      label = `${vPos} 4-Bet+ Range`;
      context = 'fourBet';
    }
    // Adjust preflop range once using action context
    base = adjustRangeForArchetype(base, profile, context);
  } else {
    // Postflop: adjust Villain's PREFLOP entry range first, THEN narrow by postflop aggression.
    // This ensures e.g. a Calling Station's wide preflop call range isn't re-widened after a river raise.
    let entryContext: RangeContext;
    if (pfRaises >= 2) {
      if (spot.isPreflopAggressor === false) {
        base = getFacingOpenRanges(vPos, spot.customOverrides).threeBet;
        label = `${vPos} 3-Bet Pot Range`;
        entryContext = 'threeBet';
      } else {
        base = getFacingThreeBetRanges(spot.customOverrides).call;
        label = `${vPos} 3-Bet Call Range`;
        entryContext = 'call';
      }
    } else if (spot.toCall > 0) {
      if (facing >= 2) {
        base = parseRangeString(
          SANDBOX_RANGE_PRESETS.find((p) => p.id === 'three_bet_polar')!.rangeString
        );
        label = `${vPos} Polarized Raise Range`;
        entryContext = 'postflopRaise';
      } else if (spot.isPreflopAggressor === false) {
        base = getRFIRange(vPos, 100, spot.customOverrides, isHU);
        label = `${vPos} Aggressor Range`;
        entryContext = 'open';
      } else {
        base = parseRangeString(
          SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString
        );
        label = `${vPos} Betting Range`;
        entryContext = 'call';
      }
    } else {
      base = parseRangeString(
        SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString
      );
      label = `${vPos} Continuing Range`;
      entryContext = 'call';
    }

    context =
      facing >= 2 ? 'postflopRaise' : spot.toCall > 0 ? 'postflopBet' : 'postflopCall';

    // 1. Apply archetype/HUD adjustment to the preflop entry range
    base = adjustRangeForArchetype(base, profile, entryContext);

    // 2. Narrow range based on prior-street and current-street postflop aggression + bluff frequency
    const postflopAgg = (spot.priorStreetAggression ?? 0) + (spot.toCall > 0 ? 1 : 0);
    if (postflopAgg > 0) {
      base = narrowRangeForPostflopAction(
        base,
        spot.board,
        spot.heroCards,
        spot.street,
        postflopAgg,
        facing >= 2,
        profile
      );
      if (postflopAgg >= 2 && !label.includes('Narrowed')) {
        label = `${label} (Narrowed)`;
      }
    }
  }

  const tag = isObserved || sourceLabel !== 'GTO-Balanced' ? ` (${sourceLabel})` : '';
  return {
    range: base,
    label: `${label}${tag}`,
    context,
    isCustomRange: false,
    rangeTightenedByProfile,
  };
}

function detectBlockers(
  heroCards: readonly [Card, Card],
  board: readonly Card[],
  texture: BoardTexture
): { notes: string[]; bluffBonus: number; callBonus: number } {
  const notes: string[] = [];
  let bluffBonus = 0;
  let callBonus = 0;

  if (board.length === 0) {
    const hasAce = heroCards.some((c) => c.rank === 14);
    const hasKing = heroCards.some((c) => c.rank === 13);
    if (hasAce) {
      notes.push('Ace blocker removes 50% of Villain AA and 25% of AK combos.');
      bluffBonus += 0.04;
    } else if (hasKing) {
      notes.push('King blocker reduces Villain KK and AK combinations.');
      bluffBonus += 0.025;
    }
    return { notes, bluffBonus, callBonus };
  }

  // Check flush blockers on 3+ suit boards
  const suitCounts: Record<string, number> = { s: 0, h: 0, d: 0, c: 0 };
  for (const c of board) suitCounts[c.suit]++;
  for (const s of ['s', 'h', 'd', 'c']) {
    if (suitCounts[s] >= 3) {
      const heroInSuit = heroCards.filter((c) => c.suit === s);
      if (heroInSuit.length === 1) {
        const blocker = heroInSuit[0];
        if (blocker.rank === 14) {
          notes.push(
            `Nut flush blocker (A${SUIT_SYMBOLS[blocker.suit]}) removes Villain's strongest flush combos.`
          );
          bluffBonus += 0.08;
          callBonus += 0.035;
        } else if (blocker.rank === 13) {
          notes.push(
            `King-high flush blocker (K${SUIT_SYMBOLS[blocker.suit]}) blocks second-nut flushes.`
          );
          bluffBonus += 0.05;
          callBonus += 0.02;
        }
      }
    }
  }

  // Check top board card blocker
  const boardRanks = board.map((c) => c.rank);
  const topBoardRank = Math.max(...boardRanks);
  const heroHasTopBoardRank = heroCards.some((c) => c.rank === topBoardRank);
  if (heroHasTopBoardRank && !texture.isPaired) {
    notes.push(
      `Blocks top sets & top-pair combos containing ${RANK_NAMES[topBoardRank as keyof typeof RANK_NAMES]}.`
    );
    callBonus += 0.02;
  }

  // Check paired board full-house blocker
  if (texture.isPaired) {
    const counts = new Map<number, number>();
    for (const r of boardRanks) counts.set(r, (counts.get(r) ?? 0) + 1);
    for (const [r, cnt] of counts.entries()) {
      if (cnt >= 2 && heroCards.some((c) => c.rank === r)) {
        notes.push(
          `Blocks trips/full-house combos on the paired ${RANK_NAMES[r as keyof typeof RANK_NAMES]} board.`
        );
        callBonus += 0.03;
      }
    }
  }

  if (notes.length === 0) {
    notes.push('Neutral card removal — no major nut-combo blockers on this texture.');
  }

  return { notes, bluffBonus, callBonus };
}

function classifySkillCategory(
  spot: CoachSpotInput,
  equity: number,
  draws: DrawAnalysis
): SkillCategory {
  if (spot.street === 'preflop') return 'preflop';
  if (spot.toCall > 0) return 'defense';
  if (equity >= 0.56) return 'value_sizing';
  if (draws.cleanOutCount >= 4 || equity < 0.48) return 'aggression';
  return 'value_sizing';
}

function pickTacticalStance(
  best: CoachActionOption,
  equity: number,
  draws: DrawAnalysis
): TacticalStance {
  if (best.id === 'fold') return 'Disciplined Fold';
  if (best.id === 'check' || best.id === 'call') {
    if (equity >= 0.58 && best.id === 'call') return 'Balanced Play';
    return 'Cautious / Pot Control';
  }
  if (equity >= 0.62) return 'Value Push';
  if (draws.cleanOutCount >= 8 || equity >= 0.46) return 'Balanced Play';
  return 'Balanced Play';
}

function formatBB(bb: number): string {
  return Math.abs(bb) >= 10 ? bb.toFixed(1) : bb.toFixed(1);
}

function deriveDeterministicSeed(spot: CoachSpotInput): number {
  let h = (spot.heroCards[0].id * 131 + spot.heroCards[1].id * 37 + 17) | 0;
  for (const c of spot.board) {
    h = Math.imul(h, 31) + c.id;
  }
  h = Math.imul(h, 31) + Math.round(spot.pot * 10);
  h = Math.imul(h, 31) + Math.round(spot.toCall * 10);
  return h >>> 0;
}

/**
 * Scales foldToBetBias proportionally with the base GTO fold equity (bet size) and
 * attenuates positive fold bias when the opponent's range was already tightened to
 * avoid double-counting tightness (especially on small bets).
 */
function computeAdjustedFoldBias(
  profile: BotProfile,
  baseFoldEq: number,
  rangeTightenedByProfile: boolean,
  lockFoldPct?: number
): number {
  if (lockFoldPct !== undefined) {
    return clamp(lockFoldPct / 100, 0, 0.99) - baseFoldEq;
  }
  const sizeScale = clamp(baseFoldEq / 0.45, 0.45, 1.15);
  const tightnessDamp =
    rangeTightenedByProfile && profile.foldToBetBias > 0 ? 0.55 : 1.0;
  return profile.foldToBetBias * sizeScale * tightnessDamp;
}

function adjustEquityMultiway(eq: number, extraPlayers: number): number {
  if (extraPlayers <= 0) return eq;
  return clamp(Math.pow(clamp(eq, 0.01, 0.995), 1 + 0.36 * extraPlayers), 0.02, 0.995);
}

/**
 * Evaluates every legal Hero action at a poker decision point and returns
 * a solver-inspired EV breakdown in Big Blinds (BB), tactical stance,
 * blocker notes, and coaching explanations.
 */
export function evaluateSpot(spot: CoachSpotInput): CoachEvaluation {
  const bb = Math.max(0.01, spot.bigBlind);
  const pot = Math.max(0.01, spot.pot);
  const toCall = Math.max(0, Math.min(spot.toCall, spot.heroStack));
  const effStack = Math.max(0, Math.min(spot.heroStack, spot.villainStack + toCall));
  const potBB = pot / bb;
  const toCallBB = toCall / bb;
  const heroStackBB = spot.heroStack / bb;
  const effStackBB = effStack / bb;
  const heroCurrentBet = spot.heroCurrentBet ?? 0;
  const minRaiseTo = spot.minRaiseTo ?? Math.max(heroCurrentBet + toCall + bb, heroCurrentBet + toCall * 2);

  const texture = classifyBoardTexture(spot.board);
  const potOdds = calculatePotOdds(toCall, pot);
  const spr = calculateSPR(effStack, pot);
  const potBeforeBet = toCall > 0 ? Math.max(0.01, pot - toCall) : pot;
  const mdfPct = toCall > 0 ? calculateMDF(toCall, potBeforeBet) : 100;

  const {
    range: villainRange,
    label: villainRangeLabel,
    rangeTightenedByProfile,
  } = inferVillainRange(spot);
  const eqRes = calculateEquityVsRange(spot.heroCards, spot.board, villainRange, {
    maxIterations: spot.street === 'preflop' ? 3200 : 4000,
    timeBudgetMs: 70,
    seed: spot.seed ?? deriveDeterministicSeed(spot),
  });

  const equity = eqRes.equity;
  const draws = analyzeDraws(spot.heroCards, spot.board);
  const evalHand =
    spot.board.length >= 3 ? evaluateHand([...spot.heroCards, ...spot.board]) : null;
  const handClass = handClassFromCards(spot.heroCards[0], spot.heroCards[1]);
  const handLabel = evalHand ? evalHand.label : `${handClass} (Preflop)`;

  const { notes: blockerNotes, bluffBonus, callBonus } = detectBlockers(
    spot.heroCards,
    spot.board,
    texture
  );

  const { profile } = resolveVillainProfile(spot);
  const isIP =
    spot.isInPosition ??
    (['BTN', 'CO'].includes(spot.heroPosition) && spot.villainPosition !== 'BTN');
  const extraPlayers = Math.max(0, (spot.playersInPot ?? 2) - 2);
  const multiwayFoldScale = Math.pow(0.76, extraPlayers);
  const skillCategory = classifySkillCategory(spot, equity, draws);

  const options: CoachActionOption[] = [];

  if (spot.street === 'preflop') {
    buildPreflopOptions({
      spot,
      options,
      handClass,
      equity,
      potBB,
      toCallBB,
      heroStackBB,
      effStackBB,
      heroCurrentBet,
      minRaiseTo,
      bb,
      isIP,
      profile,
      rangeTightenedByProfile,
      bluffBonus,
      extraPlayers,
      multiwayFoldScale,
    });
  } else {
    buildPostflopOptions({
      spot,
      options,
      equity,
      pot,
      potBB,
      toCall,
      toCallBB,
      heroStackBB,
      effStackBB,
      heroCurrentBet,
      minRaiseTo,
      bb,
      isIP,
      spr,
      mdfPct,
      texture,
      draws,
      evalHandCategory: evalHand?.category ?? HandCategory.HIGH_CARD,
      profile,
      rangeTightenedByProfile,
      bluffBonus,
      callBonus,
      extraPlayers,
      multiwayFoldScale,
    });
  }

  // Sort options by EV descending & compute EV loss relative to optimal
  options.sort((a, b) => b.evBB - a.evBB);
  const bestEV = options[0].evBB;
  for (let i = 0; i < options.length; i++) {
    const loss = Math.max(0, bestEV - options[i].evBB);
    options[i].evLossBB = round2(loss);
    options[i].isOptimal = i === 0 || loss <= 0.05;
  }

  const bestAction = options[0];
  const stance = pickTacticalStance(bestAction, equity, draws);
  const summary = `${bestAction.label} leads at ${bestAction.evBB >= 0 ? '+' : ''}${bestAction.evBB.toFixed(2)} BB EV (${(equity * 100).toFixed(1)}% equity vs ${villainRangeLabel}). ${bestAction.rationale}`;

  return {
    engineSource: 'heuristic-ts',
    solveMode: spot.solveMode ?? (spot.exploitOverride?.lockFoldPct !== undefined ? 'exploit' : undefined),
    stance,
    skillCategory,
    equityPct: Number((equity * 100).toFixed(1)),
    equityMethod: eqRes.method,
    potOddsPct: potOdds.potOddsPct,
    requiredEquityPct: potOdds.requiredEquityPct,
    spr,
    mdfPct,
    handLabel,
    handCategory: evalHand?.category ?? null,
    boardTexture: texture,
    draws,
    blockerNotes,
    villainRangeLabel,
    villainCombos: eqRes.villainCombos,
    options,
    bestAction,
    summary,
  };
}

interface PreflopBuildCtx {
  spot: CoachSpotInput;
  options: CoachActionOption[];
  handClass: string;
  equity: number;
  potBB: number;
  toCallBB: number;
  heroStackBB: number;
  effStackBB: number;
  heroCurrentBet: number;
  minRaiseTo: number;
  bb: number;
  isIP: boolean;
  profile: BotProfile;
  rangeTightenedByProfile: boolean;
  bluffBonus: number;
  extraPlayers: number;
  multiwayFoldScale: number;
}

function buildPreflopOptions(ctx: PreflopBuildCtx) {
  const {
    spot,
    options,
    handClass,
    equity,
    potBB,
    toCallBB,
    heroStackBB,
    effStackBB,
    heroCurrentBet,
    minRaiseTo,
    bb,
    isIP,
    profile,
    rangeTightenedByProfile,
    bluffBonus,
    extraPlayers,
    multiwayFoldScale,
  } = ctx;

  const facing = spot.facingBetCount ?? (toCallBB > 0 ? 1 : 0);
  const pos = spot.heroPosition;
  const bucket = normalizePositionBucket(pos);
  const rfiRange = getRFIRange(pos, effStackBB, spot.customOverrides, Boolean(spot.isHeadsUp));
  const facingOpen = getFacingOpenRanges(pos, spot.customOverrides);
  const facing3Bet = getFacingThreeBetRanges(spot.customOverrides);

  const inRFI = rfiRange[handClass] ?? 0;
  const in3Bet = facingOpen.threeBet[handClass] ?? 0;
  const inCallOpen = facingOpen.call[handClass] ?? 0;
  const in4Bet = facing3Bet.fourBet[handClass] ?? 0;
  const inCall3Bet = facing3Bet.call[handClass] ?? 0;

  // Attenuate static GTO chart nudges when the villain profile deviates from GTO so
  // exploitative EV math (equity vs adjusted range & fold equity) can move marginal hands.
  const gtoDeviation = clamp(
    Math.abs(profile.rangeTightness - 1) * 1.1 + Math.abs(profile.foldToBetBias) * 1.6,
    0,
    1
  );
  const chartWeight = 1 - 0.55 * gtoDeviation;

function computePreflopRealization(
  heroCards: readonly [Card, Card],
  isIP: boolean,
  effStackBB: number
): number {
  const c1 = heroCards[0];
  const c2 = heroCards[1];
  const isPair = c1.rank === c2.rank;
  const isSuited = c1.suit === c2.suit;
  const gap = Math.abs(c1.rank - c2.rank);
  const hi = Math.max(c1.rank, c2.rank);

  // Base positional realization
  let eqr = isIP ? 1.04 : 0.91;
  // Suited hands retain flush equity and playability much better postflop
  if (isSuited) eqr += isIP ? 0.05 : 0.03;
  // Connected hands (gap 1-2) realize straight equity smoothly
  if (!isPair && gap <= 2 && hi <= 12) eqr += gap === 1 ? 0.03 : 0.015;
  // Low/mid pocket pairs get set-mining implied odds when stacks are deep
  if (isPair && effStackBB >= 25 && hi <= 10) eqr += Math.min(0.06, (effStackBB - 20) * 0.0012);
  // Disconnected low offsuit hands suffer domination/under-realization OOP
  if (!isPair && !isSuited && gap >= 4 && !isIP) eqr -= 0.03;

  // At short stacks (<= 22 BB), realization converges toward 1.0 because stacks commit early
  const stackBlend = clamp((effStackBB - 12) / 30, 0, 1);
  const finalEqr = 1.0 + (eqr - 1.0) * stackBlend;
  return clamp(finalEqr, 0.84, 1.14);
}
  const realization = computePreflopRealization(spot.heroCards, isIP, effStackBB);
  const effectiveEq = clamp(adjustEquityMultiway(equity, extraPlayers) * realization, 0.05, 0.95);
  void multiwayFoldScale;

  if (toCallBB > 0) {
    // Fold option
    options.push({
      id: 'fold',
      label: 'Fold',
      shortLabel: 'Fold',
      gameAction: 'fold',
      amountChips: 0,
      amountBB: 0,
      evBB: 0,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: 0,
      equityWhenCalledPct: 0,
      rationale: 'Preserves stack against a range that dominates this hand.',
    });

    // Call option
    const rawCallEV = effectiveEq * (potBB + toCallBB) - toCallBB;
    let chartCallAdj = 0;
    if (facing === 1) {
      if (inCallOpen > 0) chartCallAdj += 0.55 * inCallOpen;
      else if (in3Bet > 0) chartCallAdj += 0.25 * in3Bet;
      else chartCallAdj -= 0.75;
    } else if (facing >= 2) {
      if (inCall3Bet > 0) chartCallAdj += 0.65 * inCall3Bet;
      else if (in4Bet > 0) chartCallAdj += 0.35 * in4Bet;
      else chartCallAdj -= 1.35;
    }
    const callEV = round2(rawCallEV + chartCallAdj * chartWeight);
    const callChips = Math.min(spot.toCall, spot.heroStack);

    options.push({
      id: 'call',
      label: `Call ${formatBB(callChips / bb)} BB`,
      shortLabel: 'Call',
      gameAction: 'call',
      amountChips: callChips,
      amountBB: round2(callChips / bb),
      evBB: callEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: 0,
      equityWhenCalledPct: Math.round(equity * 100),
      rationale:
        inCallOpen > 0 || inCall3Bet > 0
          ? `${handClass} sits cleanly in the ${bucket} defending range with strong playability.`
          : callEV < 0
          ? `Calling ${toCallBB.toFixed(1)} BB with ${handClass} loses EV due to reverse implied odds and range disadvantage.`
          : `Getting sufficient pot odds to realize equity against Villain's range.`,
    });
  } else {
    // Check (BB option when limped to)
    const checkEV = round2(effectiveEq * potBB);
    options.push({
      id: 'check',
      label: 'Check',
      shortLabel: 'Check',
      gameAction: 'check',
      amountChips: 0,
      amountBB: 0,
      evBB: checkEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: 0,
      equityWhenCalledPct: Math.round(equity * 100),
      rationale: 'Realize equity for free from the Big Blind without bloating the pot.',
    });
  }

  // Raise / Open / 3-Bet / 4-Bet sizing
  const canRaise = heroStackBB > toCallBB + 0.5;
  if (canRaise) {
    let targetRaiseBB: number;
    let actionLabelPrefix: string;
    let foldEq: number;
    let chartBonus = 0;

    if (facing === 0) {
      targetRaiseBB = bucket === 'SB' ? 3.0 : bucket === 'BTN' ? 2.5 : 2.5;
      actionLabelPrefix = 'Open Raise';
      const baseFold = 0.46;
      foldEq = clamp(
        baseFold + computeAdjustedFoldBias(profile, baseFold, rangeTightenedByProfile) + bluffBonus,
        0.25,
        0.72
      );
      chartBonus = inRFI > 0 ? 0.85 * inRFI : -0.95;
    } else if (facing === 1) {
      const currentBetBB = (heroCurrentBet + spot.toCall) / bb;
      targetRaiseBB = Math.max(minRaiseTo / bb, currentBetBB * (isIP ? 3.0 : 3.6));
      actionLabelPrefix = '3-Bet';
      const baseFold = 0.48;
      foldEq = clamp(
        baseFold + computeAdjustedFoldBias(profile, baseFold, rangeTightenedByProfile) + bluffBonus,
        0.22,
        0.68
      );
      chartBonus = in3Bet > 0 ? 1.35 * in3Bet : inCallOpen > 0 ? -0.45 : -1.65;
    } else {
      const currentBetBB = (heroCurrentBet + spot.toCall) / bb;
      targetRaiseBB = Math.max(minRaiseTo / bb, currentBetBB * 2.35);
      actionLabelPrefix = '4-Bet';
      const baseFold = 0.44;
      foldEq = clamp(
        baseFold + computeAdjustedFoldBias(profile, baseFold, rangeTightenedByProfile) + bluffBonus,
        0.2,
        0.65
      );
      chartBonus = in4Bet > 0 ? 2.1 * in4Bet : -2.6;
    }

    const maxTotalBB = heroCurrentBet / bb + heroStackBB;
    const clampedRaiseBB = Math.min(maxTotalBB, Math.max(minRaiseTo / bb, targetRaiseBB));
    const addedBB = Math.max(0.1, clampedRaiseBB - heroCurrentBet / bb);
    const isAllInRaise = clampedRaiseBB >= maxTotalBB - 0.5;

    // When called, Villain's continuing range is tighter than their pre-action range
    const tightenedEq = clamp(equity - (1 - equity) * foldEq * 0.28, 0.14, 0.88);
    const calledPotBB = potBB + addedBB + Math.max(0, clampedRaiseBB - (heroCurrentBet / bb + toCallBB));
    const raiseEV = round2(
      foldEq * potBB +
        (1 - foldEq) * (tightenedEq * calledPotBB - addedBB) +
        chartBonus * chartWeight
    );

    if (!isAllInRaise) {
      options.push({
        id: 'raise',
        label: `${actionLabelPrefix} to ${formatBB(clampedRaiseBB)} BB`,
        shortLabel: actionLabelPrefix,
        gameAction: toCallBB > 0 ? 'raise' : 'bet',
        amountChips: round2(clampedRaiseBB * bb),
        amountBB: round2(clampedRaiseBB),
        evBB: raiseEV,
        evLossBB: 0,
        isOptimal: false,
        foldEquityPct: Math.round(foldEq * 100),
        equityWhenCalledPct: Math.round(tightenedEq * 100),
        rationale:
          chartBonus > 0
            ? `${handClass} is a standard ${bucket} ${actionLabelPrefix.toLowerCase()} — applies fold equity and builds the pot with strong equity/blockers.`
            : `${handClass} is outside the profitable ${bucket} ${actionLabelPrefix.toLowerCase()} range and risks getting 3-bet/4-bet off its equity.`,
      });
    }

    // All-In option (especially relevant <= 25BB push/fold or facing 3-bet+)
    const shoveTotalBB = maxTotalBB;
    const shoveAddedBB = heroStackBB;
    const shoveBaseFold = facing >= 2 ? 0.36 : effStackBB <= 22 ? 0.54 : 0.62;
    const shoveFoldEq = clamp(
      shoveBaseFold +
        computeAdjustedFoldBias(profile, shoveBaseFold, rangeTightenedByProfile) +
        bluffBonus,
      0.16,
      0.74
    );
    const shoveCalledEq = clamp(
      equity - (1 - equity) * shoveFoldEq * (effStackBB <= 22 ? 0.22 : 0.45),
      0.12,
      0.86
    );
    const effAddedBB = Math.min(shoveAddedBB, effStackBB);
    const shoveCalledPot = potBB + effAddedBB * 2 - toCallBB;
    let shoveAdj = 0;
    if (effStackBB <= 22 && (inRFI > 0 || in3Bet > 0 || in4Bet > 0)) {
      shoveAdj = 0.75 * chartWeight;
    } else if (effStackBB > 45 && facing <= 1) {
      // Deep-stack open-shoving 100BB is severely suboptimal vs normal sizing
      shoveAdj = -2.4;
    } else if (facing >= 2 && in4Bet > 0) {
      shoveAdj = 1.65 * chartWeight;
    }
    const shoveEV = round2(
      shoveFoldEq * potBB +
        (1 - shoveFoldEq) * (shoveCalledEq * shoveCalledPot - effAddedBB) +
        shoveAdj
    );

    options.push({
      id: 'all_in',
      label: `All-In (${formatBB(shoveTotalBB)} BB)`,
      shortLabel: 'All-In',
      gameAction: 'all_in',
      amountChips: round2(shoveTotalBB * bb),
      amountBB: round2(shoveTotalBB),
      evBB: shoveEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: Math.round(shoveFoldEq * 100),
      equityWhenCalledPct: Math.round(shoveCalledEq * 100),
      rationale:
        effStackBB <= 22
          ? `At ${effStackBB.toFixed(0)} BB effective, jamming denies equity and maximizes fold equity cleanly.`
          : facing >= 2 && in4Bet > 0
          ? `Premium 4-bet/5-bet jam candidate with strong blockers and equity vs calling range.`
          : `Over-shoving ${effStackBB.toFixed(0)} BB deep folds out worse hands and isolates against the top of Villain's range.`,
    });
  }
}

interface PostflopBuildCtx {
  spot: CoachSpotInput;
  options: CoachActionOption[];
  equity: number;
  pot: number;
  potBB: number;
  toCall: number;
  toCallBB: number;
  heroStackBB: number;
  effStackBB: number;
  heroCurrentBet: number;
  minRaiseTo: number;
  bb: number;
  isIP: boolean;
  spr: number;
  mdfPct: number;
  texture: BoardTexture;
  draws: DrawAnalysis;
  evalHandCategory: HandCategory;
  profile: BotProfile;
  rangeTightenedByProfile: boolean;
  bluffBonus: number;
  callBonus: number;
  extraPlayers: number;
  multiwayFoldScale: number;
}

function buildPostflopOptions(ctx: PostflopBuildCtx) {
  const {
    spot,
    options,
    equity,
    pot,
    potBB,
    toCall,
    toCallBB,
    heroStackBB,
    effStackBB,
    heroCurrentBet,
    minRaiseTo,
    bb,
    isIP,
    spr,
    texture,
    draws,
    evalHandCategory,
    profile,
    rangeTightenedByProfile,
    bluffBonus,
    callBonus,
    extraPlayers,
    multiwayFoldScale,
  } = ctx;

  const isRiver = spot.street === 'river';
  const isTurn = spot.street === 'turn';
  const streetsLeft = isRiver ? 0 : isTurn ? 1 : 2;
  const realization = isRiver
    ? 1.0
    : isIP
    ? draws.cleanOutCount >= 8
      ? 1.04
      : 1.02
    : draws.cleanOutCount >= 8
    ? 0.96
    : 0.93;

  // Benchmark Fix #1 (R3): When facing a postflop bet, Villain's betting range is stronger/more
  // polarized than an unfiltered preflop range — adjust raw unfiltered equity accordingly
  // (nut hands >= 92% retain near-full equity; bluff-catchers face stronger betting combos).
  const potBeforeFacingBet = Math.max(0.5, potBB - toCallBB);
  const facingBetRatio = toCallBB > 0 ? toCallBB / potBeforeFacingBet : 0;
  const betRangeDiscount =
    toCallBB > 0 && equity < 0.92 && equity > 0.12
      ? clamp(facingBetRatio * (isRiver ? 0.18 : 0.11), 0.04, 0.2) * (1 - Math.max(0, equity - 0.72) * 1.4)
      : 0;
  const adjustedEquity = clamp(equity - betRangeDiscount, 0.01, 0.995);
  const effEq = clamp(adjustEquityMultiway(adjustedEquity, extraPlayers) * realization, 0.01, 0.995);

  if (toCallBB > 0) {
    // 1. Fold
    options.push({
      id: 'fold',
      label: 'Fold',
      shortLabel: 'Fold',
      gameAction: 'fold',
      amountChips: 0,
      amountBB: 0,
      evBB: 0,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: 0,
      equityWhenCalledPct: 0,
      rationale:
        'Folds at 0.00 BB EV when equity and implied odds fail to meet the price required to continue.',
    });

    // 2. Call
    // Implied odds boost on flop/turn for strong draws; river is pure pot odds + blocker adjustment
    const impliedBonusBB =
      !isRiver && draws.cleanOutCount >= 8
        ? Math.min(effStackBB * 0.14, potBB * 0.18 * (draws.hasNutFlushDraw ? 1.25 : 1.0))
        : 0;
    const riverBlockerAdjBB = isRiver ? callBonus * potBB * 0.55 : 0;
    const callEV = round2(effEq * (potBB + toCallBB) - toCallBB + impliedBonusBB + riverBlockerAdjBB);

    const potOddsPct = (toCallBB / (potBB + toCallBB)) * 100;
    const callChips = Math.min(toCall, spot.heroStack);

    options.push({
      id: 'call',
      label: `Call ${formatBB(callChips / bb)} BB`,
      shortLabel: 'Call',
      gameAction: 'call',
      amountChips: callChips,
      amountBB: round2(callChips / bb),
      evBB: callEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: 0,
      equityWhenCalledPct: Math.round(adjustedEquity * 100),
      rationale:
        callEV > 0
          ? `Hand holds ${(adjustedEquity * 100).toFixed(1)}% vs Villain's betting range against ${potOddsPct.toFixed(1)}% pot odds${
              impliedBonusBB > 0.2 ? ' plus strong implied odds on drawing outs' : ''
            }.`
          : `Only ${(adjustedEquity * 100).toFixed(1)}% vs Villain's betting range against ${potOddsPct.toFixed(1)}% required — calling bleeds EV.`,
    });

    // 3. Raise & All-In when facing a bet
    const maxTotalBB = heroCurrentBet / bb + heroStackBB;
    const minRaiseTotalBB = Math.max(minRaiseTo / bb, (heroCurrentBet + toCall) / bb + Math.max(1, toCallBB));
    const stdRaiseTotalBB = Math.min(
      maxTotalBB,
      Math.max(minRaiseTotalBB, (heroCurrentBet + toCall) / bb + Math.max(toCallBB * 1.5, potBB * 0.65))
    );

    const isMediumOrWeakerOnRiver = isRiver && evalHandCategory <= HandCategory.ONE_PAIR;

    if (heroStackBB > toCallBB + 0.5 && stdRaiseTotalBB < maxTotalBB - 0.5) {
      const addedBB = stdRaiseTotalBB - heroCurrentBet / bb;
      const villainToCallBB = Math.max(0.1, stdRaiseTotalBB - (heroCurrentBet + toCall) / bb);
      // Facing a river bet means Villain is already polarized/value-heavy; low-bluff profiles rarely fold to raises
      const baseRaiseFold =
        (isRiver ? 0.24 : 0.38) + Math.min(0.16, (villainToCallBB / Math.max(1, potBB)) * 0.1);
      const riverBias = isRiver
        ? profile.bluffFreq < 0.14
          ? -0.08
          : computeAdjustedFoldBias(profile, baseRaiseFold, rangeTightenedByProfile) * 0.35
        : computeAdjustedFoldBias(profile, baseRaiseFold, rangeTightenedByProfile) * 0.7;
      const foldEq = clamp(
        baseRaiseFold + riverBias + bluffBonus - (texture.wetness === 'wet' && !isRiver ? 0.04 : 0),
        0.08,
        isRiver ? 0.52 : 0.64
      );
      // When Villain calls a raise, their range tightens dramatically; 1-pair hands get crushed when called on river
      const nutProtection =
        adjustedEquity >= 0.9
          ? 0.12
          : isMediumOrWeakerOnRiver
          ? 0.85
          : adjustedEquity >= 0.74
          ? 0.34
          : 0.68;
      const eqWhenCalled = clamp(
        adjustedEquity - (1 - adjustedEquity * 0.85) * foldEq * nutProtection - (isMediumOrWeakerOnRiver ? 0.26 : 0),
        0.01,
        0.98
      );
      const calledPotBB = potBB + addedBB + villainToCallBB;
      const semiBluffBoost = !isRiver && draws.cleanOutCount >= 8 ? 0.4 : 0;
      const raiseEV = round2(
        foldEq * potBB +
          (1 - foldEq) * (eqWhenCalled * calledPotBB - addedBB) +
          semiBluffBoost
      );

      options.push({
        id: 'raise',
        label: `Raise to ${formatBB(stdRaiseTotalBB)} BB`,
        shortLabel: 'Raise',
        gameAction: 'raise',
        amountChips: round2(stdRaiseTotalBB * bb),
        amountBB: round2(stdRaiseTotalBB),
        evBB: raiseEV,
        evLossBB: 0,
        isOptimal: false,
        foldEquityPct: Math.round(foldEq * 100),
        equityWhenCalledPct: Math.round(eqWhenCalled * 100),
        rationale:
          adjustedEquity >= 0.76 && !isMediumOrWeakerOnRiver
            ? `Strong value raise charging worse made hands and draws on a ${texture.wetness} board.`
            : !isRiver && draws.cleanOutCount >= 8
            ? `High-equity semi-bluff raise combining ~${Math.round(foldEq * 100)}% fold equity with ${draws.cleanOutCount} clean outs.`
            : `Polarized raise relies heavily on fold equity (~${Math.round(foldEq * 100)}%) and nut blockers; calling is safer with bluff-catchers.`,
      });
    }

    if (heroStackBB > toCallBB + 0.25) {
      const addedBB = Math.min(heroStackBB, effStackBB);
      const villainToCallBB = Math.max(0.1, addedBB - toCallBB);
      // Large overbet jams generate higher fold frequency against non-nut hands (GTO MDF = pot / (pot + bet))
      const mdfFoldTarget = villainToCallBB / (potBB + villainToCallBB);
      const baseJamFold = isRiver
        ? Math.max(0.28, mdfFoldTarget * 0.85)
        : 0.42 + Math.min(0.22, mdfFoldTarget * 0.35);
      const riverBias = isRiver
        ? profile.bluffFreq < 0.14
          ? -0.08
          : computeAdjustedFoldBias(profile, baseJamFold, rangeTightenedByProfile) * 0.35
        : computeAdjustedFoldBias(profile, baseJamFold, rangeTightenedByProfile) * 0.7;
      const foldEq = clamp(
        baseJamFold + riverBias + bluffBonus,
        0.12,
        isRiver ? 0.76 : 0.72
      );
      // Against an All-In jam, Villain calls ONLY with the top of their range — 1-pair hands have tiny equity when called
      const nutProtection =
        adjustedEquity >= 0.92
          ? 0.08
          : isMediumOrWeakerOnRiver
          ? 0.94
          : adjustedEquity >= 0.78
          ? 0.38
          : 0.78;
      const eqWhenCalled = clamp(
        adjustedEquity - (1 - adjustedEquity * 0.8) * foldEq * nutProtection - (isMediumOrWeakerOnRiver ? 0.38 : 0),
        0.01,
        0.98
      );
      const calledPotBB = potBB + addedBB + villainToCallBB;
      // Penalize non-nut over-shoves with bluff-catchers
      const overbetPenalty =
        villainToCallBB > potBB * 1.6 && (adjustedEquity < 0.88 || isMediumOrWeakerOnRiver)
          ? -Math.min(6.0, (villainToCallBB / potBB) * 1.2)
          : 0;
      const allInEV = round2(
        foldEq * potBB +
          (1 - foldEq) * (eqWhenCalled * calledPotBB - addedBB) +
          overbetPenalty
      );

      options.push({
        id: 'all_in',
        label: `All-In (${formatBB(maxTotalBB)} BB)`,
        shortLabel: 'All-In',
        gameAction: 'all_in',
        amountChips: round2(maxTotalBB * bb),
        amountBB: round2(maxTotalBB),
        evBB: allInEV,
        evLossBB: 0,
        isOptimal: false,
        foldEquityPct: Math.round(foldEq * 100),
        equityWhenCalledPct: Math.round(eqWhenCalled * 100),
        rationale:
          spr <= 2.2 && adjustedEquity >= 0.68
            ? `Low SPR (${spr.toFixed(1)}) makes committing the remaining stack straightforward for value.`
            : adjustedEquity >= 0.88 && !isMediumOrWeakerOnRiver
            ? `Maximum value jam extracting full stack from Villain's strong continuing range.`
            : `Over-jamming isolates against the very top of Villain's calling range; calling preserves far more EV with bluff-catchers.`,
      });
    }
    return;
  }

  // =========================================================================
  // Checked to Hero (toCall === 0): Check, Bet 33%, Bet 66%, Bet 100%, All-In
  // =========================================================================
  const checkRealization = isRiver ? 1.0 : isIP ? 0.98 : 0.91;
  // Marginal showdown hands (one pair, king-high on dry ace-high boards) retain solid check-back EV
  const potControlBonus =
    evalHandCategory === HandCategory.ONE_PAIR && equity >= 0.44 && equity <= 0.78
      ? potBB * 0.045
      : !isRiver && evalHandCategory === HandCategory.HIGH_CARD && equity >= 0.34 && equity <= 0.45 && draws.cleanOutCount < 6
      ? potBB * 0.06
      : 0;
  const checkEV = round2(effEq * checkRealization * potBB + potControlBonus);

  options.push({
    id: 'check',
    label: 'Check',
    shortLabel: 'Check',
    gameAction: 'check',
    amountChips: 0,
    amountBB: 0,
    evBB: checkEV,
    evLossBB: 0,
    isOptimal: false,
    foldEquityPct: 0,
    equityWhenCalledPct: Math.round(equity * 100),
    rationale:
      equity >= 0.42 && equity <= 0.68
        ? 'Protects medium showdown value, controls pot size, and keeps Villain bluffs in.'
        : equity < 0.38
        ? 'Realizes free equity without risking chips into a calling range.'
        : 'Traps/checks back selectively, though betting generally builds higher EV with strong hands.',
  });

  const betSizes: Array<{
    id: 'bet_33' | 'bet_66' | 'bet_100';
    frac: number;
    title: string;
    short: string;
  }> = [
    { id: 'bet_33', frac: 0.33, title: 'Bet 33% Pot', short: 'Bet 33%' },
    { id: 'bet_66', frac: 0.66, title: 'Bet 66% Pot', short: 'Bet 66%' },
    { id: 'bet_100', frac: 1.0, title: 'Bet 100% Pot', short: 'Bet Pot' },
  ];

  const maxBetBB = Math.min(heroStackBB, effStackBB);
  const addedAnyBet = { count: 0 };

  for (const sz of betSizes) {
    const targetChips = Math.max(bb, round2(pot * sz.frac));
    const targetBB = targetChips / bb;
    if (targetBB >= maxBetBB - 0.35 || heroStackBB < 0.5) continue;
    addedAnyBet.count++;

    // Base fold equity scales with bet size relative to pot (anchored to 1 - MDF)
    const gtoFoldEq = targetBB / (potBB + targetBB);
    const textureFoldAdj =
      texture.wetness === 'dry' ? 0.03 : texture.wetness === 'wet' ? -0.04 : 0;
    const streetFoldAdj = isRiver ? -0.02 : 0.02;
    const baseBetFold = gtoFoldEq * 0.94 + textureFoldAdj + streetFoldAdj;
    const foldEq = clamp(
      (baseBetFold +
        computeAdjustedFoldBias(
          profile,
          gtoFoldEq,
          rangeTightenedByProfile,
          spot.exploitOverride?.lockFoldPct
        ) +
        bluffBonus) *
        multiwayFoldScale,
      0.04,
      0.95
    );

    // Benchmark Fix #2 (R2): Medium 1-pair hands on the river lose equity rapidly as bet size scales up
    // (Villain folds worse pairs and only calls 100% pot with top pair+ / two pair+).
    const isThinOnePairRiver =
      isRiver && evalHandCategory === HandCategory.ONE_PAIR && equity < 0.84;
    const sizePolarizationPenalty = isThinOnePairRiver
      ? Math.max(0, (sz.frac - 0.33) * 0.34)
      : 0;

    const rangeElasticity =
      equity >= 0.9
        ? 0.08
        : isThinOnePairRiver
        ? 0.52 + sz.frac * 0.32
        : equity >= 0.72
        ? 0.3
        : equity >= 0.48
        ? 0.54
        : 0.7;
    const eqWhenCalled = clamp(
      equity - (1 - equity) * foldEq * rangeElasticity - sizePolarizationPenalty,
      0.03,
      0.99
    );

    // Board texture sizing preferences
    let sizingSynergyBB = 0;
    if (!isRiver && texture.wetness === 'dry' && sz.id === 'bet_33' && equity >= 0.46) {
      sizingSynergyBB += potBB * 0.03;
    }
    if (!isRiver && texture.wetness === 'wet' && (sz.id === 'bet_66' || sz.id === 'bet_100')) {
      if (equity >= 0.62 || draws.cleanOutCount >= 8) sizingSynergyBB += potBB * 0.045;
    }
    if (isRiver && equity >= 0.86 && sz.id === 'bet_100') {
      sizingSynergyBB += potBB * 0.04;
    }
    if (isThinOnePairRiver && sz.id === 'bet_33') {
      sizingSynergyBB += potBB * 0.045;
    }
    if (isThinOnePairRiver && sz.id === 'bet_100') {
      sizingSynergyBB -= potBB * 0.05;
    }

    // Benchmark Fix #3 (T1): Monster combo draws (12+ clean outs) on flop/turn gain huge multi-street
    // implied payoff when building the pot as a 66%-100% semi-bluff!
    const comboSemiBluffImpliedBB =
      !isRiver && draws.cleanOutCount >= 11
        ? (draws.cleanOutCount / 46) * targetBB * (sz.id === 'bet_100' ? 0.95 : 0.78) +
          potBB * 0.08
        : !isRiver && draws.cleanOutCount >= 8
        ? (draws.cleanOutCount / 46) * targetBB * 0.45
        : 0;

    // Slight equity denial bonus on flop/turn when betting medium-strong made hands
    const denialBonusBB =
      streetsLeft > 0 && equity >= 0.55 ? foldEq * potBB * 0.055 * streetsLeft : 0;

    const betEV = round2(
      foldEq * potBB +
        (1 - foldEq) * (eqWhenCalled * (potBB + 2 * targetBB) - targetBB) +
        sizingSynergyBB +
        comboSemiBluffImpliedBB +
        denialBonusBB
    );

    let rationale: string;
    if (equity >= 0.68) {
      rationale =
        sz.id === 'bet_33'
          ? `Small sizing extracts thin value from wide range on a ${texture.wetness} texture.`
          : sz.id === 'bet_66'
          ? `Standard value sizing balancing thick value extraction and protection (${Math.round(eqWhenCalled * 100)}% equity when called).`
          : `Polarized pot-sized value bet maximizing payout from strong one-pair and draw combos.`;
    } else if (!isRiver && draws.cleanOutCount >= 8) {
      rationale = `Semi-bluff combining ${Math.round(foldEq * 100)}% fold equity with ${draws.cleanOutCount} clean outs and strong river implied odds.`;
    } else if (equity < 0.38) {
      rationale = `Bluff requires >${Math.round((targetBB / (potBB + targetBB)) * 100)}% folds; estimated fold equity is ~${Math.round(foldEq * 100)}%.`;
    } else {
      rationale = `Merges value & protection, though betting larger risks isolating against better hands.`;
    }

    options.push({
      id: sz.id,
      label: `${sz.title} (${formatBB(targetBB)} BB)`,
      shortLabel: sz.short,
      gameAction: 'bet',
      amountChips: round2(heroCurrentBet + targetChips),
      amountBB: round2(targetBB),
      evBB: betEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: Math.round(foldEq * 100),
      equityWhenCalledPct: Math.round(eqWhenCalled * 100),
      rationale,
    });
  }

  // All-In bet when checked to (relevant at low SPR or polarized nut river overbet)
  if (heroStackBB > 0.25 && (spr <= 2.5 || addedAnyBet.count === 0 || equity >= 0.85)) {
    const jamBB = maxBetBB;
    // GTO MDF for large overbet: Villain folds ~(jam / (pot + jam)) of range (up to ~86% for 3-4x pot river jams)
    const gtoFoldEq = jamBB / (potBB + jamBB);
    const foldEq = clamp(
      gtoFoldEq * (isRiver && jamBB > potBB * 1.5 ? 1.05 : 0.92) +
        computeAdjustedFoldBias(
          profile,
          gtoFoldEq,
          rangeTightenedByProfile,
          spot.exploitOverride?.lockFoldPct
        ) +
        bluffBonus,
      0.04,
      0.95
    );
    const rangeElasticity = equity >= 0.95 ? 0.04 : equity >= 0.86 ? 0.16 : 0.78;
    const eqWhenCalled = clamp(equity - (1 - equity) * foldEq * rangeElasticity, 0.02, 0.99);
    const overjamPenalty = jamBB > potBB * 2.0 && equity < 0.88 ? -2.2 : 0;
    const jamEV = round2(
      foldEq * potBB +
        (1 - foldEq) * (eqWhenCalled * (potBB + 2 * jamBB) - jamBB) +
        overjamPenalty
    );

    options.push({
      id: 'all_in',
      label: `All-In (${formatBB(heroCurrentBet / bb + heroStackBB)} BB)`,
      shortLabel: 'All-In',
      gameAction: 'all_in',
      amountChips: round2(heroCurrentBet + spot.heroStack),
      amountBB: round2(heroStackBB),
      evBB: jamEV,
      evLossBB: 0,
      isOptimal: false,
      foldEquityPct: Math.round(foldEq * 100),
      equityWhenCalledPct: Math.round(eqWhenCalled * 100),
      rationale:
        spr <= 1.8 && equity >= 0.65
          ? `Geometric stack-off at ${spr.toFixed(1)} SPR maximizes value.`
          : equity >= 0.92
          ? `Polarized nut overbet jam maximizes EV against Villain's bluff-catchers.`
          : `Overbet jam polarizes range heavily; optimal primarily with nutted value or key nut blockers.`,
    });
  }
}

export function evLossToGrade(evLossBB: number): DecisionGrade {
  if (evLossBB <= 0.12) return 'S';
  if (evLossBB <= 0.45) return 'A';
  if (evLossBB <= 1.1) return 'B';
  if (evLossBB <= 2.4) return 'C';
  return 'D';
}

/**
 * Grades a human player's chosen action against a precomputed CoachEvaluation.
 */
export function gradeDecision(
  evaluation: CoachEvaluation,
  chosenGameAction: GameActionKind,
  chosenAmountChips = 0,
  chosenOptionId?: CoachActionId
): DecisionGradeResult {
  let matched: CoachActionOption | undefined;

  if (chosenOptionId) {
    matched = evaluation.options.find((o) => o.id === chosenOptionId);
  }

  if (!matched) {
    const sameKind = evaluation.options.filter((o) => o.gameAction === chosenGameAction);
    if (sameKind.length === 1) {
      matched = sameKind[0];
    } else if (sameKind.length > 1) {
      // Pick closest bet sizing
      matched = sameKind.reduce((best, curr) =>
        Math.abs(curr.amountChips - chosenAmountChips) <
        Math.abs(best.amountChips - chosenAmountChips)
          ? curr
          : best
      );
    } else if (
      chosenGameAction === 'bet' ||
      chosenGameAction === 'raise' ||
      chosenGameAction === 'all_in'
    ) {
      // Fallback to any aggressive action closest in chips (or largest for all_in)
      const aggressive = evaluation.options.filter(
        (o) => o.gameAction === 'bet' || o.gameAction === 'raise' || o.gameAction === 'all_in'
      );
      if (aggressive.length > 0) {
        if (chosenGameAction === 'all_in' && chosenAmountChips <= 0) {
          matched = aggressive.reduce((best, curr) =>
            curr.amountChips > best.amountChips ? curr : best
          );
        } else {
          matched = aggressive.reduce((best, curr) =>
            Math.abs(curr.amountChips - chosenAmountChips) <
            Math.abs(best.amountChips - chosenAmountChips)
              ? curr
              : best
          );
        }
      } else if (chosenGameAction === 'all_in') {
        // Short-stack all-in call when facing a bet
        matched = evaluation.options.find((o) => o.gameAction === 'call');
      }
    } else if (chosenGameAction === 'check') {
      matched = evaluation.options.find((o) => o.gameAction === 'call');
    } else if (chosenGameAction === 'call') {
      matched = evaluation.options.find((o) => o.gameAction === 'check');
    }
  }

  if (!matched) {
    // Do not unfairly penalize with the absolute worst option when an action kind is absent
    const midIdx = Math.floor(evaluation.options.length / 2);
    matched = evaluation.options[midIdx] ?? evaluation.bestAction;
  }

  const evLossBB = round2(Math.max(0, evaluation.bestAction.evBB - matched.evBB));
  const grade = evLossToGrade(evLossBB);

  return {
    grade,
    evLossBB,
    chosenEVBB: matched.evBB,
    optimalEVBB: evaluation.bestAction.evBB,
    matchedOption: matched,
    skillCategory: evaluation.skillCategory,
  };
}

/**
 * Computes an intuitive 0-100 session/hand accuracy score from a list of decisions.
 */
export function computeAccuracyScore(
  decisions: readonly { grade: DecisionGrade; evLossBB: number }[]
): number {
  if (decisions.length === 0) return 100;
  const gradePoints: Record<DecisionGrade, number> = {
    S: 100,
    A: 88,
    B: 72,
    C: 48,
    D: 20,
  };
  const avgGradeScore =
    decisions.reduce((sum, d) => sum + gradePoints[d.grade], 0) / decisions.length;
  const avgLoss =
    decisions.reduce((sum, d) => sum + d.evLossBB, 0) / decisions.length;
  const lossPenalty = Math.min(25, avgLoss * 4.5);
  return Math.round(clamp(avgGradeScore - lossPenalty * 0.25, 0, 100));
}

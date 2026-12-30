import { parseRangeString, combosCountForHandClass, ALL_169_HANDS } from './cards';

export type Position =
  | 'UTG'
  | 'UTG+1'
  | 'MP'
  | 'LJ'
  | 'HJ'
  | 'CO'
  | 'BTN'
  | 'SB'
  | 'BB';

export type RangeMatrix = Record<string, number>;

export type StackBucket = '20BB' | '50BB' | '100BB' | '200BB';

export type BotArchetype =
  | 'TAG'
  | 'LAG'
  | 'Nit'
  | 'Calling Station'
  | 'GTO-Balanced';

export interface BotProfile {
  archetype: BotArchetype;
  tagline: string;
  description: string;
  vpipTarget: number;
  pfrTarget: number;
  threeBetFreq: number;
  cbetFreq: number;
  aggressionFactor: number;
  bluffFreq: number;
  foldToBetBias: number; // > 0 folds more than GTO, < 0 calls wider
  rangeTightness: number; // multiplier on baseline range frequencies (0.6 = tight, 1.35 = loose)
}

export interface SessionHUDStats {
  handsPlayed: number;
  vpipHands: number;
  pfrHands: number;
  threeBetOpps: number;
  threeBetHands: number;
  postflopBetsRaises: number;
  postflopCalls: number;
}

export interface ComputedHUD {
  hands: number;
  vpip: number;
  pfr: number;
  threeBetPct: number;
  af: number;
}

export function createEmptyHUD(): SessionHUDStats {
  return {
    handsPlayed: 0,
    vpipHands: 0,
    pfrHands: 0,
    threeBetOpps: 0,
    threeBetHands: 0,
    postflopBetsRaises: 0,
    postflopCalls: 0,
  };
}

export function computeHUD(stats: SessionHUDStats, fallback?: BotProfile): ComputedHUD {
  if (stats.handsPlayed < 3 && fallback) {
    return {
      hands: stats.handsPlayed,
      vpip: Math.round(fallback.vpipTarget * 100),
      pfr: Math.round(fallback.pfrTarget * 100),
      threeBetPct: Math.round(fallback.threeBetFreq * 100),
      af: Number(fallback.aggressionFactor.toFixed(1)),
    };
  }
  const h = Math.max(1, stats.handsPlayed);
  const af =
    stats.postflopCalls === 0
      ? stats.postflopBetsRaises > 0
        ? Math.min(9.9, stats.postflopBetsRaises)
        : fallback?.aggressionFactor ?? 2.0
      : stats.postflopBetsRaises / stats.postflopCalls;

  return {
    hands: stats.handsPlayed,
    vpip: Math.round((stats.vpipHands / h) * 100),
    pfr: Math.round((stats.pfrHands / h) * 100),
    threeBetPct:
      stats.threeBetOpps > 0
        ? Math.round((stats.threeBetHands / stats.threeBetOpps) * 100)
        : Math.round((fallback?.threeBetFreq ?? 0.08) * 100),
    af: Number(af.toFixed(1)),
  };
}

export const BOT_PROFILES: Record<BotArchetype, BotProfile> = {
  TAG: {
    archetype: 'TAG',
    tagline: 'Tight-Aggressive',
    description: 'Selective preflop ranges, disciplined value betting, balanced c-bets.',
    vpipTarget: 0.22,
    pfrTarget: 0.18,
    threeBetFreq: 0.08,
    cbetFreq: 0.65,
    aggressionFactor: 2.8,
    bluffFreq: 0.24,
    foldToBetBias: 0.04,
    rangeTightness: 0.92,
  },
  LAG: {
    archetype: 'LAG',
    tagline: 'Loose-Aggressive',
    description: 'Wide opens, frequent 3-bets and multi-street barrels, high bluff frequency.',
    vpipTarget: 0.34,
    pfrTarget: 0.27,
    threeBetFreq: 0.13,
    cbetFreq: 0.76,
    aggressionFactor: 3.8,
    bluffFreq: 0.38,
    foldToBetBias: -0.06,
    rangeTightness: 1.32,
  },
  Nit: {
    archetype: 'Nit',
    tagline: 'Ultra-Tight',
    description: 'Plays mostly premiums, rarely bluffs, over-folds to heavy pressure.',
    vpipTarget: 0.13,
    pfrTarget: 0.1,
    threeBetFreq: 0.04,
    cbetFreq: 0.52,
    aggressionFactor: 1.7,
    bluffFreq: 0.1,
    foldToBetBias: 0.16,
    rangeTightness: 0.62,
  },
  'Calling Station': {
    archetype: 'Calling Station',
    tagline: 'Loose-Passive',
    description: 'Calls very wide preflop and postflop, rarely folds top/middle pair, low bluff frequency.',
    vpipTarget: 0.44,
    pfrTarget: 0.11,
    threeBetFreq: 0.03,
    cbetFreq: 0.4,
    aggressionFactor: 0.9,
    bluffFreq: 0.12,
    foldToBetBias: -0.22,
    rangeTightness: 1.55,
  },
  'GTO-Balanced': {
    archetype: 'GTO-Balanced',
    tagline: 'Solver Baseline',
    description: 'Approximates GTO frequencies, defends near MDF, mixes value and blockers.',
    vpipTarget: 0.25,
    pfrTarget: 0.21,
    threeBetFreq: 0.1,
    cbetFreq: 0.62,
    aggressionFactor: 2.6,
    bluffFreq: 0.28,
    foldToBetBias: 0.0,
    rangeTightness: 1.0,
  },
};

export function getPositionsForTableSize(tableSize: 2 | 6 | 9): Position[] {
  if (tableSize === 2) return ['BTN', 'BB'];
  if (tableSize === 6) return ['BTN', 'SB', 'BB', 'UTG', 'HJ', 'CO'];
  return ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO'];
}

/** Maps 9-max early positions into the 6 core GTO buckets. */
export function normalizePositionBucket(pos: Position): 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB' {
  switch (pos) {
    case 'UTG':
    case 'UTG+1':
      return 'UTG';
    case 'MP':
    case 'LJ':
    case 'HJ':
      return 'HJ';
    case 'CO':
      return 'CO';
    case 'BTN':
      return 'BTN';
    case 'SB':
      return 'SB';
    case 'BB':
      return 'BB';
  }
}

export function getStackBucket(effectiveStackBB: number): StackBucket {
  if (effectiveStackBB <= 28) return '20BB';
  if (effectiveStackBB <= 70) return '50BB';
  if (effectiveStackBB <= 140) return '100BB';
  return '200BB';
}

// ============================================================================
// GTO-Inspired Baseline Preflop Range Strings (100BB 6-Max Cash Baseline)
// ============================================================================

export const DEFAULT_RFI_STRINGS: Record<'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB', string> = {
  UTG: '55+, A9s+, A5s-A4s, KTs+, QTs+, JTs, T9s, 98s, 87s, AJo+, KQo',
  HJ: '44+, A2s+, K9s+, Q9s+, J9s+, T8s+, 98s, 87s, 76s, ATo+, KJo+, QJo',
  CO: '22+, A2s+, K7s+, Q8s+, J8s+, T8s+, 97s+, 86s+, 76s, 65s, 54s, A9o+, KTo+, QTo+, JTo',
  BTN: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 53s+, 43s, A4o+, K8o+, Q9o+, J9o+, T9o, 98o',
  SB: '22+, A2s+, K4s+, Q6s+, J7s+, T7s+, 96s+, 86s+, 75s+, 65s, 54s, A7o+, K9o+, QTo+, JTo, T9o',
};

export const DEFAULT_FACING_OPEN_3BET: Record<'HJ' | 'CO' | 'BTN' | 'SB' | 'BB', string> = {
  HJ: 'TT+, AQs+, A5s-A4s, KQs, AKo, AQo:0.5',
  CO: '99+, AJs+, A5s-A4s, KQs, QJs:0.5, AKo, AQo',
  BTN: '99+, ATs+, A5s-A3s, KJs+, QJs, JTs:0.5, T9s:0.5, AKo, AQo, KQo:0.5',
  SB: '88+, ATs+, A5s-A3s, KTs+, QTs+, JTs, T9s:0.5, AJo+, KQo',
  BB: 'TT+, AJs+, A5s-A3s, KQs, KJs:0.5, QJs:0.5, 76s:0.5, 65s:0.5, AKo, AQo',
};

export const DEFAULT_FACING_OPEN_CALL: Record<'HJ' | 'CO' | 'BTN' | 'SB' | 'BB', string> = {
  HJ: '66-99, AJs-ATs, KJs-KTs, QJs-QTs, JTs, T9s, AQo:0.5',
  CO: '55-88, AJs-ATs, KJs-KTs, QJs-QTs, JTs, T9s, 98s, AQo:0.5, KQo',
  BTN: '22-88, A9s-A6s, A2s, KTs-K9s, QTs-Q9s, J9s+, T8s+, 98s, 87s, 76s, 65s, AJo-ATo, KQo:0.5, KJo',
  SB: '66-77, A9s, KJs:0.5, QJs:0.5, JTs:0.5',
  BB: '22-99, ATs-A6s, A2s, KJs-K4s, QJs-Q6s, JTs-J7s, T9s-T7s, 98s-96s, 87s-85s, 75s+, 64s+, 54s, 43s, AJo-A8o, KQo-K9o, QJo-Q9o, JTo-J9o, T9o',
};

export const DEFAULT_FACING_3BET_4BET = 'QQ+, AKs, A5s-A4s, AKo, KQs:0.35';
export const DEFAULT_FACING_3BET_CALL = '77-JJ, AQs-ATs, KQs-KJs, QJs, JTs, T9s, AQo';

export const SHORT_STACK_SHOVE_20BB: Record<'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB', string> = {
  UTG: '66+, ATs+, KJs+, QJs, AJo+, KQo',
  HJ: '55+, A9s+, A5s, KTs+, QTs+, JTs, ATo+, KJo+',
  CO: '44+, A2s+, K9s+, Q9s+, J9s+, T9s, A9o+, KTo+, QJo',
  BTN: '22+, A2s+, K6s+, Q8s+, J8s+, T8s+, 98s, 87s, A5o+, K9o+, QTo+, JTo',
  SB: '22+, A2s+, K2s+, Q5s+, J7s+, T7s+, 97s+, 87s, A2o+, K7o+, Q9o+, J9o+, T9o',
};

export interface RangePreset {
  id: string;
  name: string;
  category: 'open' | '3bet' | 'defense' | 'postflop';
  rangeString: string;
  description: string;
}

export const SANDBOX_RANGE_PRESETS: readonly RangePreset[] = [
  {
    id: 'utg_open',
    name: 'UTG Open (~17%)',
    category: 'open',
    rangeString: DEFAULT_RFI_STRINGS.UTG,
    description: 'Tight early-position opening range: pairs 55+, strong broadways, suited aces & connectors.',
  },
  {
    id: 'hj_open',
    name: 'HJ Open (~23%)',
    category: 'open',
    rangeString: DEFAULT_RFI_STRINGS.HJ,
    description: 'Hijack opening range adding suited aces, medium pairs, and suited connectors.',
  },
  {
    id: 'co_open',
    name: 'CO Open (~29%)',
    category: 'open',
    rangeString: DEFAULT_RFI_STRINGS.CO,
    description: 'Cutoff range with all pocket pairs, suited kings, and playable offsuit broadways.',
  },
  {
    id: 'btn_open',
    name: 'BTN Open (~45%)',
    category: 'open',
    rangeString: DEFAULT_RFI_STRINGS.BTN,
    description: 'Wide button steal range taking advantage of position postflop.',
  },
  {
    id: 'three_bet_polar',
    name: '3-Bet Range (~10%)',
    category: '3bet',
    rangeString: DEFAULT_FACING_OPEN_3BET.BTN,
    description: 'Polarized value + wheel-ace/suited-broadway blocker 3-bet range.',
  },
  {
    id: 'bb_defend',
    name: 'BB Defend vs BTN (~52%)',
    category: 'defense',
    rangeString: `${DEFAULT_FACING_OPEN_CALL.BB}, ${DEFAULT_FACING_OPEN_3BET.BB}`,
    description: 'Big blind defense range facing a standard button open.',
  },
  {
    id: 'capped_call',
    name: 'Capped Calling Range',
    category: 'postflop',
    rangeString: '22-TT, AJs-A8s, KQs-K9s, QJs-Q9s, JTs-J9s, T9s, 98s, 87s, 76s, AJo-ATo, KQo-KJo',
    description: 'Typical flat-caller range missing AA/KK/QQ/AK (which would have 3-bet preflop).',
  },
  {
    id: 'station_wide',
    name: 'Calling Station (~48%)',
    category: 'postflop',
    rangeString: '22+, A2s+, K2s+, Q4s+, J6s+, T6s+, 96s+, 85s+, 75s+, 64s+, 54s, A2o+, K7o+, Q8o+, J8o+, T8o+, 98o',
    description: 'Loose passive player calling wide preflop and continuing with marginal pairs & draws.',
  },
  {
    id: 'premium_top10',
    name: 'Top 10% Premium',
    category: '3bet',
    rangeString: '88+, ATs+, KJs+, QJs, AJo+, KQo',
    description: 'Strong condensed value range.',
  },
];

export function getRangeStats(range: RangeMatrix): { combos: number; pct: number } {
  let combos = 0;
  for (const h of ALL_169_HANDS) {
    const w = range[h] ?? 0;
    if (w > 0) {
      combos += combosCountForHandClass(h) * w;
    }
  }
  return {
    combos: Number(combos.toFixed(1)),
    pct: Number(((combos / 1326) * 100).toFixed(1)),
  };
}

export const DEFAULT_HU_BTN_RFI =
  '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 94s+, 84s+, 74s+, 63s+, 52s+, 43s, A2o+, K2o+, Q5o+, J7o+, T7o+, 97o+, 86o+, 76o, 65o';

function nonEmptyOverride(
  customOverrides: Record<string, string> | undefined,
  key: string
): string | null {
  const raw = customOverrides?.[key];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw : null;
}

/**
 * Returns the baseline RFI range for a position and stack depth, optionally merged
 * with user-configured range string overrides.
 */
export function getRFIRange(
  position: Position,
  effectiveStackBB = 100,
  customOverrides?: Record<string, string>,
  isHeadsUp = false
): RangeMatrix {
  const bucket = normalizePositionBucket(position);
  if (bucket === 'BB') {
    return parseRangeString(isHeadsUp ? DEFAULT_HU_BTN_RFI : DEFAULT_RFI_STRINGS.BTN);
  }
  const overrideKey = `rfi_${bucket}`;
  const override = nonEmptyOverride(customOverrides, overrideKey);
  if (override) {
    return parseRangeString(override);
  }
  if (isHeadsUp && (bucket === 'BTN' || bucket === 'SB')) {
    return parseRangeString(DEFAULT_HU_BTN_RFI);
  }
  if (effectiveStackBB <= 25) {
    return parseRangeString(SHORT_STACK_SHOVE_20BB[bucket]);
  }
  return parseRangeString(DEFAULT_RFI_STRINGS[bucket]);
}

export function getFacingOpenRanges(
  position: Position,
  customOverrides?: Record<string, string>
): { threeBet: RangeMatrix; call: RangeMatrix } {
  const bucket = normalizePositionBucket(position);
  const key = bucket === 'UTG' ? 'HJ' : bucket;
  const threeBetStr =
    nonEmptyOverride(customOverrides, `threeBet_${key}`) ?? DEFAULT_FACING_OPEN_3BET[key];
  const callStr =
    nonEmptyOverride(customOverrides, `call_${key}`) ?? DEFAULT_FACING_OPEN_CALL[key];
  return {
    threeBet: parseRangeString(threeBetStr),
    call: parseRangeString(callStr),
  };
}

export function getFacingThreeBetRanges(
  customOverrides?: Record<string, string>
): { fourBet: RangeMatrix; call: RangeMatrix } {
  return {
    fourBet: parseRangeString(
      nonEmptyOverride(customOverrides, 'fourBet') ?? DEFAULT_FACING_3BET_4BET
    ),
    call: parseRangeString(
      nonEmptyOverride(customOverrides, 'callThreeBet') ?? DEFAULT_FACING_3BET_CALL
    ),
  };
}

/**
 * Scales a baseline range by a bot archetype's tightness/looseness to model realistic opponent ranges.
 */
export function adjustRangeForArchetype(
  baseRange: RangeMatrix,
  archetype: BotArchetype
): RangeMatrix {
  const profile = BOT_PROFILES[archetype];
  if (archetype === 'GTO-Balanced') return { ...baseRange };

  const adjusted: RangeMatrix = {};
  const widePool = parseRangeString(SANDBOX_RANGE_PRESETS.find((p) => p.id === 'station_wide')!.rangeString);
  const tightPool = parseRangeString(SANDBOX_RANGE_PRESETS.find((p) => p.id === 'premium_top10')!.rangeString);

  for (const h of ALL_169_HANDS) {
    const baseW = baseRange[h] ?? 0;
    if (profile.rangeTightness < 1) {
      // Tighten: keep premiums at full weight, discount fringe hands
      const isPrem = (tightPool[h] ?? 0) > 0;
      const w = isPrem ? baseW : baseW * Math.max(0.15, profile.rangeTightness - 0.25);
      if (w >= 0.15) adjusted[h] = Math.min(1, Number(w.toFixed(2)));
    } else {
      // Loosen: keep base hands and add weight from wide pool
      const extra = (widePool[h] ?? 0) * (profile.rangeTightness - 1) * 0.7;
      const w = Math.min(1, baseW + extra);
      if (w >= 0.15) adjusted[h] = Number(w.toFixed(2));
    }
  }
  return adjusted;
}

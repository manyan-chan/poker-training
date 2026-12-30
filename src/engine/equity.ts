import {
  ALL_169_HANDS,
  Card,
  DECK_52,
  Rank,
  SeededRNG,
  expandHandClassToCombos,
} from './cards';
import { evaluateCardIdsFast } from './handEvaluator';
import { RangeMatrix } from './ranges';

export interface BoardTexture {
  wetness: 'dry' | 'medium' | 'wet';
  isMonotone: boolean;
  isTwoTone: boolean;
  isRainbow: boolean;
  isPaired: boolean;
  isTrips: boolean;
  isConnected: boolean;
  highCard: Rank;
  tags: string[];
  description: string;
}

export interface PotOddsResult {
  toCall: number;
  potBeforeCall: number;
  totalPotAfterCall: number;
  potOddsPct: number;
  requiredEquityPct: number;
  ratioLabel: string;
}

export interface EquityResult {
  /** Hero total equity in [0, 1] (win + 0.5 * tie) */
  equity: number;
  winPct: number;
  tiePct: number;
  losePct: number;
  method: 'exact' | 'monte-carlo';
  samples: number;
  villainCombos: number;
  elapsedMs: number;
}

export function classifyBoardTexture(board: readonly Card[]): BoardTexture {
  if (board.length === 0) {
    return {
      wetness: 'dry',
      isMonotone: false,
      isTwoTone: false,
      isRainbow: false,
      isPaired: false,
      isTrips: false,
      isConnected: false,
      highCard: 14,
      tags: ['Preflop'],
      description: 'Preflop — no community cards dealt yet.',
    };
  }

  const suitCounts: Record<string, number> = { s: 0, h: 0, d: 0, c: 0 };
  const rankCounts = new Map<Rank, number>();
  for (const c of board) {
    suitCounts[c.suit]++;
    rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
  }

  const maxSuit = Math.max(...Object.values(suitCounts));
  const maxRankCount = Math.max(...rankCounts.values());
  const isMonotone = maxSuit >= 3 && board.length === 3 ? true : maxSuit >= 4;
  const isThreeFlush = maxSuit === 3 && board.length >= 4;
  const isTwoTone = !isMonotone && !isThreeFlush && maxSuit === 2;
  const isRainbow = maxSuit === 1 || (board.length >= 4 && maxSuit === 2 && Object.values(suitCounts).filter((v) => v > 0).length >= 3 && !isTwoTone);
  const isPaired = maxRankCount >= 2;
  const isTrips = maxRankCount >= 3;

  const uniqueRanks = [...rankCounts.keys()].sort((a, b) => a - b);
  const highCard = uniqueRanks[uniqueRanks.length - 1];

  // Check connectivity: count pairs of board cards within a 4-rank straight window
  let connectedPairs = 0;
  for (let i = 0; i < uniqueRanks.length; i++) {
    for (let j = i + 1; j < uniqueRanks.length; j++) {
      const gap = uniqueRanks[j] - uniqueRanks[i];
      if (gap <= 2) connectedPairs++;
      else if (gap === 3) connectedPairs += 0.5;
    }
  }
  // Ace-low connectivity
  if (uniqueRanks.includes(14)) {
    for (const r of uniqueRanks) {
      if (r <= 5) connectedPairs += 0.75;
    }
  }

  const isConnected = connectedPairs >= 1.5;

  let wetnessScore = 0;
  if (isMonotone) wetnessScore += 3;
  else if (isThreeFlush) wetnessScore += 2;
  else if (isTwoTone) wetnessScore += 1;
  if (isConnected) wetnessScore += 2;
  if (connectedPairs >= 2.5) wetnessScore += 1;
  if (isPaired) wetnessScore -= 1;

  const wetness: 'dry' | 'medium' | 'wet' =
    wetnessScore >= 3 ? 'wet' : wetnessScore >= 1 ? 'medium' : 'dry';

  const tags: string[] = [];
  if (isMonotone) tags.push('Monotone');
  else if (isThreeFlush) tags.push('3-Flush');
  else if (isTwoTone) tags.push('Two-Tone');
  else tags.push('Rainbow');

  if (isTrips) tags.push('Trips Board');
  else if (isPaired) tags.push('Paired');

  if (isConnected) tags.push('Connected');
  if (highCard >= 13) tags.push(highCard === 14 ? 'Ace-High' : 'King-High');
  else if (highCard <= 9) tags.push('Low Board');

  tags.push(wetness === 'wet' ? 'Dynamic / Wet' : wetness === 'medium' ? 'Semi-Coordinated' : 'Dry / Static');

  const description = `${tags.join(' · ')}`;

  return {
    wetness,
    isMonotone,
    isTwoTone,
    isRainbow,
    isPaired,
    isTrips,
    isConnected,
    highCard,
    tags,
    description,
  };
}

export function calculatePotOdds(toCall: number, potBeforeCall: number): PotOddsResult {
  if (toCall <= 0) {
    return {
      toCall: 0,
      potBeforeCall,
      totalPotAfterCall: potBeforeCall,
      potOddsPct: 0,
      requiredEquityPct: 0,
      ratioLabel: 'Free (Check)',
    };
  }
  const totalPot = potBeforeCall + toCall;
  const pct = (toCall / totalPot) * 100;
  const ratio = potBeforeCall / toCall;
  return {
    toCall,
    potBeforeCall,
    totalPotAfterCall: totalPot,
    potOddsPct: Number(pct.toFixed(1)),
    requiredEquityPct: Number(pct.toFixed(1)),
    ratioLabel: `${ratio.toFixed(1)} : 1`,
  };
}

export function calculateSPR(effectiveStack: number, pot: number): number {
  if (pot <= 0) return 99;
  return Number((Math.max(0, effectiveStack) / pot).toFixed(2));
}

/**
 * Minimum Defense Frequency: MDF = Pot / (Pot + Bet)
 * Returns percentage in [0, 100].
 */
export function calculateMDF(betSize: number, potBeforeBet: number): number {
  if (betSize <= 0) return 100;
  const pot = Math.max(0.01, potBeforeBet);
  return Number(((pot / (pot + betSize)) * 100).toFixed(1));
}

interface WeightedCombo {
  id1: number;
  id2: number;
  weight: number;
}

function buildVillainCombos(
  villainRange: RangeMatrix,
  deadIds: Set<number>
): WeightedCombo[] {
  const combos: WeightedCombo[] = [];
  for (const h of ALL_169_HANDS) {
    const w = villainRange[h] ?? 0;
    if (w <= 0) continue;
    const expanded = expandHandClassToCombos(h, deadIds);
    for (const [c1, c2] of expanded) {
      combos.push({ id1: c1.id, id2: c2.id, weight: w });
    }
  }
  return combos;
}

/**
 * Calculates Hero's equity against a villain's weighted 13x13 range.
 * - River (5 board cards): exact enumeration across all villain combos.
 * - Turn (4 board cards): exact enumeration across all combos × remaining river cards
 *   when total evaluations <= 32,000; otherwise fast weighted Monte Carlo.
 * - Preflop / Flop: fast time-bounded Monte Carlo using zero-alloc evaluateCardIdsFast.
 */
export function calculateEquityVsRange(
  hole: readonly [Card, Card],
  board: readonly Card[],
  villainRange: RangeMatrix,
  options?: {
    maxIterations?: number;
    timeBudgetMs?: number;
    seed?: number;
  }
): EquityResult {
  const start = performance.now();
  const deadIds = new Set<number>([hole[0].id, hole[1].id, ...board.map((c) => c.id)]);
  let combos = buildVillainCombos(villainRange, deadIds);

  // Fallback to random hand if villain range is completely empty after card removal
  if (combos.length === 0) {
    const fallbackRange: RangeMatrix = {};
    for (const h of ALL_169_HANDS) fallbackRange[h] = 1;
    combos = buildVillainCombos(fallbackRange, deadIds);
  }

  const remainingDeckIds: number[] = [];
  for (let id = 0; id < 52; id++) {
    if (!deadIds.has(id)) remainingDeckIds.push(id);
  }

  const heroBuf = new Int32Array(7);
  const vilBuf = new Int32Array(7);
  heroBuf[0] = hole[0].id;
  heroBuf[1] = hole[1].id;
  for (let i = 0; i < board.length; i++) {
    heroBuf[2 + i] = board[i].id;
    vilBuf[2 + i] = board[i].id;
  }

  // Case 1: River (5 board cards) — ALWAYS Exact Enumeration
  if (board.length === 5) {
    const heroScore = evaluateCardIdsFast(heroBuf as unknown as number[], 7);
    let winW = 0;
    let tieW = 0;
    let totalW = 0;

    for (let i = 0; i < combos.length; i++) {
      const c = combos[i];
      vilBuf[0] = c.id1;
      vilBuf[1] = c.id2;
      const vScore = evaluateCardIdsFast(vilBuf as unknown as number[], 7);
      totalW += c.weight;
      if (heroScore > vScore) winW += c.weight;
      else if (heroScore === vScore) tieW += c.weight;
    }

    const eq = totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0.5;
    const winPct = totalW > 0 ? (winW / totalW) * 100 : 50;
    const tiePct = totalW > 0 ? (tieW / totalW) * 100 : 0;
    return {
      equity: eq,
      winPct: Number(winPct.toFixed(1)),
      tiePct: Number(tiePct.toFixed(1)),
      losePct: Number(Math.max(0, 100 - winPct - tiePct).toFixed(1)),
      method: 'exact',
      samples: combos.length,
      villainCombos: combos.length,
      elapsedMs: Number((performance.now() - start).toFixed(1)),
    };
  }

  // Case 2: Turn (4 board cards) — Exact Enumeration if within budget
  if (board.length === 4 && combos.length * (remainingDeckIds.length - 2) <= 45000) {
    let winW = 0;
    let tieW = 0;
    let totalW = 0;
    let samples = 0;

    for (let i = 0; i < combos.length; i++) {
      const c = combos[i];
      vilBuf[0] = c.id1;
      vilBuf[1] = c.id2;
      for (let r = 0; r < remainingDeckIds.length; r++) {
        const riv = remainingDeckIds[r];
        if (riv === c.id1 || riv === c.id2) continue;
        heroBuf[6] = riv;
        vilBuf[6] = riv;
        const hScore = evaluateCardIdsFast(heroBuf as unknown as number[], 7);
        const vScore = evaluateCardIdsFast(vilBuf as unknown as number[], 7);
        totalW += c.weight;
        samples++;
        if (hScore > vScore) winW += c.weight;
        else if (hScore === vScore) tieW += c.weight;
      }
    }

    const eq = totalW > 0 ? (winW + 0.5 * tieW) / totalW : 0.5;
    const winPct = totalW > 0 ? (winW / totalW) * 100 : 50;
    const tiePct = totalW > 0 ? (tieW / totalW) * 100 : 0;
    return {
      equity: eq,
      winPct: Number(winPct.toFixed(1)),
      tiePct: Number(tiePct.toFixed(1)),
      losePct: Number(Math.max(0, 100 - winPct - tiePct).toFixed(1)),
      method: 'exact',
      samples,
      villainCombos: combos.length,
      elapsedMs: Number((performance.now() - start).toFixed(1)),
    };
  }

  // Case 3: Preflop / Flop / Large Turn — Fast Weighted Monte Carlo
  const maxIterations = options?.maxIterations ?? (board.length === 0 ? 3600 : 4400);
  const timeBudgetMs = options?.timeBudgetMs ?? 80;
  const seed =
    options?.seed ??
    ((hole[0].id * 131 + hole[1].id * 37 + board.reduce((a, b) => a * 17 + b.id, 7)) >>> 0);
  const rng = new SeededRNG(seed);

  // Build cumulative weight distribution for O(log N) weighted combo sampling
  const cumWeights = new Float64Array(combos.length);
  let totalComboWeight = 0;
  for (let i = 0; i < combos.length; i++) {
    totalComboWeight += combos[i].weight;
    cumWeights[i] = totalComboWeight;
  }

  const cardsNeeded = 5 - board.length;
  const deckLen = remainingDeckIds.length;
  const drawn = new Int32Array(cardsNeeded);

  let wins = 0;
  let ties = 0;
  let samples = 0;

  for (let iter = 0; iter < maxIterations; iter++) {
    if ((iter & 127) === 127 && performance.now() - start > timeBudgetMs) {
      break;
    }

    // Binary search weighted villain combo
    const target = rng.next() * totalComboWeight;
    let lo = 0;
    let hi = combos.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cumWeights[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const c = combos[lo];
    vilBuf[0] = c.id1;
    vilBuf[1] = c.id2;

    // Sample `cardsNeeded` distinct board cards excluding c.id1 and c.id2
    let dCount = 0;
    while (dCount < cardsNeeded) {
      const candidate = remainingDeckIds[rng.nextInt(deckLen)];
      if (candidate === c.id1 || candidate === c.id2) continue;
      let dup = false;
      for (let k = 0; k < dCount; k++) {
        if (drawn[k] === candidate) {
          dup = true;
          break;
        }
      }
      if (!dup) {
        drawn[dCount] = candidate;
        heroBuf[2 + board.length + dCount] = candidate;
        vilBuf[2 + board.length + dCount] = candidate;
        dCount++;
      }
    }

    const hScore = evaluateCardIdsFast(heroBuf as unknown as number[], 7);
    const vScore = evaluateCardIdsFast(vilBuf as unknown as number[], 7);
    samples++;
    if (hScore > vScore) wins++;
    else if (hScore === vScore) ties++;
  }

  const eq = samples > 0 ? (wins + 0.5 * ties) / samples : 0.5;
  const winPct = samples > 0 ? (wins / samples) * 100 : 50;
  const tiePct = samples > 0 ? (ties / samples) * 100 : 0;

  return {
    equity: eq,
    winPct: Number(winPct.toFixed(1)),
    tiePct: Number(tiePct.toFixed(1)),
    losePct: Number(Math.max(0, 100 - winPct - tiePct).toFixed(1)),
    method: 'monte-carlo',
    samples,
    villainCombos: combos.length,
    elapsedMs: Number((performance.now() - start).toFixed(1)),
  };
}

/**
 * Exact or Monte Carlo head-to-head equity between two concrete hands.
 */
export function calculateHandVsHandEquity(
  hero: readonly [Card, Card],
  villain: readonly [Card, Card],
  board: readonly Card[] = [],
  options?: { iterations?: number; seed?: number }
): EquityResult {
  const start = performance.now();
  const dead = new Set([hero[0].id, hero[1].id, villain[0].id, villain[1].id, ...board.map((c) => c.id)]);
  const remaining = DECK_52.filter((c) => !dead.has(c.id)).map((c) => c.id);

  const heroBuf = [hero[0].id, hero[1].id, ...board.map((c) => c.id)];
  const vilBuf = [villain[0].id, villain[1].id, ...board.map((c) => c.id)];

  let wins = 0;
  let ties = 0;
  let samples = 0;

  if (board.length === 5) {
    const h = evaluateCardIdsFast(heroBuf, 7);
    const v = evaluateCardIdsFast(vilBuf, 7);
    samples = 1;
    if (h > v) wins = 1;
    else if (h === v) ties = 1;
    return {
      equity: wins + 0.5 * ties,
      winPct: wins * 100,
      tiePct: ties * 100,
      losePct: (1 - wins - ties) * 100,
      method: 'exact',
      samples: 1,
      villainCombos: 1,
      elapsedMs: Number((performance.now() - start).toFixed(1)),
    };
  }

  if (board.length === 4) {
    for (const r of remaining) {
      const h = evaluateCardIdsFast([...heroBuf, r], 7);
      const v = evaluateCardIdsFast([...vilBuf, r], 7);
      samples++;
      if (h > v) wins++;
      else if (h === v) ties++;
    }
    const eq = (wins + 0.5 * ties) / samples;
    return {
      equity: eq,
      winPct: Number(((wins / samples) * 100).toFixed(1)),
      tiePct: Number(((ties / samples) * 100).toFixed(1)),
      losePct: Number((((samples - wins - ties) / samples) * 100).toFixed(1)),
      method: 'exact',
      samples,
      villainCombos: 1,
      elapsedMs: Number((performance.now() - start).toFixed(1)),
    };
  }

  if (board.length === 3) {
    for (let i = 0; i < remaining.length; i++) {
      for (let j = i + 1; j < remaining.length; j++) {
        const h = evaluateCardIdsFast([...heroBuf, remaining[i], remaining[j]], 7);
        const v = evaluateCardIdsFast([...vilBuf, remaining[i], remaining[j]], 7);
        samples++;
        if (h > v) wins++;
        else if (h === v) ties++;
      }
    }
    const eq = (wins + 0.5 * ties) / samples;
    return {
      equity: eq,
      winPct: Number(((wins / samples) * 100).toFixed(1)),
      tiePct: Number(((ties / samples) * 100).toFixed(1)),
      losePct: Number((((samples - wins - ties) / samples) * 100).toFixed(1)),
      method: 'exact',
      samples,
      villainCombos: 1,
      elapsedMs: Number((performance.now() - start).toFixed(1)),
    };
  }

  const iterations = options?.iterations ?? 5000;
  const rng = new SeededRNG(options?.seed ?? 1337);
  const need = 5 - board.length;
  const hArr = new Int32Array(7);
  const vArr = new Int32Array(7);
  hArr[0] = hero[0].id;
  hArr[1] = hero[1].id;
  vArr[0] = villain[0].id;
  vArr[1] = villain[1].id;
  for (let i = 0; i < board.length; i++) {
    hArr[2 + i] = board[i].id;
    vArr[2 + i] = board[i].id;
  }

  const picked = new Int32Array(need);
  for (let iter = 0; iter < iterations; iter++) {
    let c = 0;
    while (c < need) {
      const cardId = remaining[rng.nextInt(remaining.length)];
      let dup = false;
      for (let k = 0; k < c; k++) {
        if (picked[k] === cardId) {
          dup = true;
          break;
        }
      }
      if (!dup) {
        picked[c] = cardId;
        hArr[2 + board.length + c] = cardId;
        vArr[2 + board.length + c] = cardId;
        c++;
      }
    }
    const h = evaluateCardIdsFast(hArr as unknown as number[], 7);
    const v = evaluateCardIdsFast(vArr as unknown as number[], 7);
    samples++;
    if (h > v) wins++;
    else if (h === v) ties++;
  }

  const eq = (wins + 0.5 * ties) / samples;
  return {
    equity: eq,
    winPct: Number(((wins / samples) * 100).toFixed(1)),
    tiePct: Number(((ties / samples) * 100).toFixed(1)),
    losePct: Number((((samples - wins - ties) / samples) * 100).toFixed(1)),
    method: 'monte-carlo',
    samples,
    villainCombos: 1,
    elapsedMs: Number((performance.now() - start).toFixed(1)),
  };
}

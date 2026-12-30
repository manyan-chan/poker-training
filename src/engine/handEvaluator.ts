import {
  Card,
  DECK_52,
  RANK_NAMES,
  RANK_PLURAL_NAMES,
  RANK_TO_CHAR,
  Rank,
} from './cards';

export enum HandCategory {
  HIGH_CARD = 0,
  ONE_PAIR = 1,
  TWO_PAIR = 2,
  THREE_OF_A_KIND = 3,
  STRAIGHT = 4,
  FLUSH = 5,
  FULL_HOUSE = 6,
  FOUR_OF_A_KIND = 7,
  STRAIGHT_FLUSH = 8,
  ROYAL_FLUSH = 9,
}

export const HAND_CATEGORY_NAMES: Record<HandCategory, string> = {
  [HandCategory.HIGH_CARD]: 'High Card',
  [HandCategory.ONE_PAIR]: 'One Pair',
  [HandCategory.TWO_PAIR]: 'Two Pair',
  [HandCategory.THREE_OF_A_KIND]: 'Three of a Kind',
  [HandCategory.STRAIGHT]: 'Straight',
  [HandCategory.FLUSH]: 'Flush',
  [HandCategory.FULL_HOUSE]: 'Full House',
  [HandCategory.FOUR_OF_A_KIND]: 'Four of a Kind',
  [HandCategory.STRAIGHT_FLUSH]: 'Straight Flush',
  [HandCategory.ROYAL_FLUSH]: 'Royal Flush',
};

export interface EvaluatedHand {
  /** Monotonic comparable integer; higher always wins, equal is an exact split pot. */
  score: number;
  category: HandCategory;
  categoryName: string;
  /** Human-readable description e.g. "Two Pair, Aces and Kings" */
  label: string;
  /** Primary & kicker ranks in comparison priority order */
  kickers: Rank[];
  /** Exact 5 cards forming the best hand */
  bestFive: Card[];
}

export interface DrawInfo {
  type:
    | 'nut_flush_draw'
    | 'flush_draw'
    | 'oesd'
    | 'double_gutter'
    | 'gutshot'
    | 'backdoor_flush'
    | 'backdoor_straight'
    | 'overcards'
    | 'combo_draw';
  label: string;
  outs: number;
}

export interface DrawAnalysis {
  draws: DrawInfo[];
  cleanOuts: Card[];
  cleanOutCount: number;
  hasFlushDraw: boolean;
  hasNutFlushDraw: boolean;
  hasStraightDraw: boolean;
  hasOESD: boolean;
  hasGutshot: boolean;
  hasComboDraw: boolean;
  overcardCount: number;
  summary: string;
}

// Lookup table for highest straight rank from a 13-bit rank mask (bit 0 = 2 ... bit 12 = A)
const STRAIGHT_HIGH_TABLE = new Uint8Array(1 << 13);
(() => {
  for (let mask = 0; mask < 1 << 13; mask++) {
    // Check A-high down to 6-high
    let found = 0;
    for (let highBit = 12; highBit >= 4; highBit--) {
      const pattern = 0x1f << (highBit - 4);
      if ((mask & pattern) === pattern) {
        found = highBit + 2; // rank 6..14
        break;
      }
    }
    // Check Wheel (A-2-3-4-5): bits 12, 0, 1, 2, 3 -> 0x100f
    if (found === 0 && (mask & 0x100f) === 0x100f) {
      found = 5;
    }
    STRAIGHT_HIGH_TABLE[mask] = found;
  }
})();

// Helper to pack score: category (0..9) + up to 5 ranks (2..14)
function packScore(
  cat: HandCategory,
  k1: number,
  k2 = 0,
  k3 = 0,
  k4 = 0,
  k5 = 0
): number {
  return (cat << 20) | (k1 << 16) | (k2 << 12) | (k3 << 8) | (k4 << 4) | k5;
}

/**
 * High-speed numeric evaluator for 5, 6, or 7 card IDs (0..51).
 * Zero heap allocations in the hot path — used by Monte Carlo & exact enumeration.
 * Guaranteed mathematically identical ordering to evaluateHand().
 */
const _rankCounts = new Uint8Array(15);
const _suitCounts = new Uint8Array(4);
const _suitMasks = new Uint16Array(4);

export function evaluateCardIdsFast(ids: readonly number[], len = ids.length): number {
  _rankCounts.fill(0);
  _suitCounts[0] = 0;
  _suitCounts[1] = 0;
  _suitCounts[2] = 0;
  _suitCounts[3] = 0;
  _suitMasks[0] = 0;
  _suitMasks[1] = 0;
  _suitMasks[2] = 0;
  _suitMasks[3] = 0;

  let allRankMask = 0;
  for (let i = 0; i < len; i++) {
    const id = ids[i];
    const rank = (id >> 2) + 2;
    const suit = id & 3;
    _rankCounts[rank]++;
    _suitCounts[suit]++;
    const bit = 1 << (rank - 2);
    _suitMasks[suit] |= bit;
    allRankMask |= bit;
  }

  // 1. Check Flush & Straight Flush / Royal Flush
  let flushSuit = -1;
  if (_suitCounts[0] >= 5) flushSuit = 0;
  else if (_suitCounts[1] >= 5) flushSuit = 1;
  else if (_suitCounts[2] >= 5) flushSuit = 2;
  else if (_suitCounts[3] >= 5) flushSuit = 3;

  if (flushSuit !== -1) {
    const fMask = _suitMasks[flushSuit];
    const sfHigh = STRAIGHT_HIGH_TABLE[fMask];
    if (sfHigh > 0) {
      return sfHigh === 14
        ? packScore(HandCategory.ROYAL_FLUSH, 14)
        : packScore(HandCategory.STRAIGHT_FLUSH, sfHigh);
    }
  }

  // 2. Gather quads, trips, pairs, singles from Ace down to 2
  let quad = 0;
  let trip1 = 0;
  let trip2 = 0;
  let pair1 = 0;
  let pair2 = 0;

  for (let r = 14; r >= 2; r--) {
    const c = _rankCounts[r];
    if (c === 4) {
      quad = r;
    } else if (c === 3) {
      if (trip1 === 0) trip1 = r;
      else if (trip2 === 0) trip2 = r;
    } else if (c === 2) {
      if (pair1 === 0) pair1 = r;
      else if (pair2 === 0) pair2 = r;
    }
  }

  // 3. Four of a Kind
  if (quad > 0) {
    let kicker = 0;
    for (let r = 14; r >= 2; r--) {
      if (r !== quad && _rankCounts[r] > 0) {
        kicker = r;
        break;
      }
    }
    return packScore(HandCategory.FOUR_OF_A_KIND, quad, kicker);
  }

  // 4. Full House
  if (trip1 > 0 && (trip2 > 0 || pair1 > 0)) {
    const housePair = trip2 > pair1 ? trip2 : pair1;
    return packScore(HandCategory.FULL_HOUSE, trip1, housePair);
  }

  // 5. Flush
  if (flushSuit !== -1) {
    const fMask = _suitMasks[flushSuit];
    let k1 = 0,
      k2 = 0,
      k3 = 0,
      k4 = 0,
      k5 = 0;
    let found = 0;
    for (let r = 14; r >= 2; r--) {
      if (fMask & (1 << (r - 2))) {
        found++;
        if (found === 1) k1 = r;
        else if (found === 2) k2 = r;
        else if (found === 3) k3 = r;
        else if (found === 4) k4 = r;
        else {
          k5 = r;
          break;
        }
      }
    }
    return packScore(HandCategory.FLUSH, k1, k2, k3, k4, k5);
  }

  // 6. Straight
  const stHigh = STRAIGHT_HIGH_TABLE[allRankMask];
  if (stHigh > 0) {
    return packScore(HandCategory.STRAIGHT, stHigh);
  }

  // 7. Three of a Kind
  if (trip1 > 0) {
    let k1 = 0,
      k2 = 0;
    for (let r = 14; r >= 2; r--) {
      if (r !== trip1 && _rankCounts[r] > 0) {
        if (k1 === 0) k1 = r;
        else {
          k2 = r;
          break;
        }
      }
    }
    return packScore(HandCategory.THREE_OF_A_KIND, trip1, k1, k2);
  }

  // 8. Two Pair
  if (pair1 > 0 && pair2 > 0) {
    let kicker = 0;
    for (let r = 14; r >= 2; r--) {
      if (r !== pair1 && r !== pair2 && _rankCounts[r] > 0) {
        kicker = r;
        break;
      }
    }
    return packScore(HandCategory.TWO_PAIR, pair1, pair2, kicker);
  }

  // 9. One Pair
  if (pair1 > 0) {
    let k1 = 0,
      k2 = 0,
      k3 = 0;
    for (let r = 14; r >= 2; r--) {
      if (r !== pair1 && _rankCounts[r] > 0) {
        if (k1 === 0) k1 = r;
        else if (k2 === 0) k2 = r;
        else {
          k3 = r;
          break;
        }
      }
    }
    return packScore(HandCategory.ONE_PAIR, pair1, k1, k2, k3);
  }

  // 10. High Card
  let k1 = 0,
    k2 = 0,
    k3 = 0,
    k4 = 0,
    k5 = 0;
  let found = 0;
  for (let r = 14; r >= 2; r--) {
    if (_rankCounts[r] > 0) {
      found++;
      if (found === 1) k1 = r;
      else if (found === 2) k2 = r;
      else if (found === 3) k3 = r;
      else if (found === 4) k4 = r;
      else {
        k5 = r;
        break;
      }
    }
  }
  return packScore(HandCategory.HIGH_CARD, k1, k2, k3, k4, k5);
}

/**
 * Full 5-, 6-, or 7-card hand evaluation returning exact score, category,
 * kickers, descriptive label, and the exact best 5 cards.
 */
export function evaluateHand(cards: readonly Card[]): EvaluatedHand {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`evaluateHand requires 5 to 7 cards, received ${cards.length}`);
  }

  const ids = cards.map((c) => c.id);
  const score = evaluateCardIdsFast(ids, ids.length);
  const category = ((score >>> 20) & 0xf) as HandCategory;
  const k1 = ((score >>> 16) & 0xf) as Rank;
  const k2 = ((score >>> 12) & 0xf) as Rank;
  const k3 = ((score >>> 8) & 0xf) as Rank;
  const k4 = ((score >>> 4) & 0xf) as Rank;
  const k5 = (score & 0xf) as Rank;

  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const kickers: Rank[] = [];
  let bestFive: Card[] = [];
  let label = HAND_CATEGORY_NAMES[category];

  const pickStraightCards = (pool: Card[], highRank: Rank): Card[] => {
    const needed: Rank[] =
      highRank === 5
        ? [5, 4, 3, 2, 14]
        : [
            highRank,
            (highRank - 1) as Rank,
            (highRank - 2) as Rank,
            (highRank - 3) as Rank,
            (highRank - 4) as Rank,
          ];
    return needed.map((r) => pool.find((c) => c.rank === r)!);
  };

  const findFlushPool = (): Card[] => {
    const bySuit: Record<string, Card[]> = { s: [], h: [], d: [], c: [] };
    for (const c of sorted) bySuit[c.suit].push(c);
    for (const s of ['s', 'h', 'd', 'c']) {
      if (bySuit[s].length >= 5) return bySuit[s];
    }
    return [];
  };

  switch (category) {
    case HandCategory.ROYAL_FLUSH: {
      kickers.push(14);
      bestFive = pickStraightCards(findFlushPool(), 14);
      label = 'Royal Flush';
      break;
    }
    case HandCategory.STRAIGHT_FLUSH: {
      kickers.push(k1);
      bestFive = pickStraightCards(findFlushPool(), k1);
      label = `Straight Flush, ${RANK_NAMES[k1]}-High`;
      break;
    }
    case HandCategory.FOUR_OF_A_KIND: {
      kickers.push(k1, k2);
      const quads = sorted.filter((c) => c.rank === k1).slice(0, 4);
      const kicker = sorted.find((c) => c.rank === k2)!;
      bestFive = [...quads, kicker];
      label = `Four of a Kind, ${RANK_PLURAL_NAMES[k1]}`;
      break;
    }
    case HandCategory.FULL_HOUSE: {
      kickers.push(k1, k2);
      const trips = sorted.filter((c) => c.rank === k1).slice(0, 3);
      const pair = sorted.filter((c) => c.rank === k2).slice(0, 2);
      bestFive = [...trips, ...pair];
      label = `Full House, ${RANK_PLURAL_NAMES[k1]} full of ${RANK_PLURAL_NAMES[k2]}`;
      break;
    }
    case HandCategory.FLUSH: {
      kickers.push(k1, k2, k3, k4, k5);
      bestFive = findFlushPool().slice(0, 5);
      label = `Flush, ${RANK_NAMES[k1]}-High`;
      break;
    }
    case HandCategory.STRAIGHT: {
      kickers.push(k1);
      bestFive = pickStraightCards(sorted, k1);
      label = k1 === 5 ? 'Straight, Five-High (Wheel)' : `Straight, ${RANK_NAMES[k1]}-High`;
      break;
    }
    case HandCategory.THREE_OF_A_KIND: {
      kickers.push(k1, k2, k3);
      const trips = sorted.filter((c) => c.rank === k1).slice(0, 3);
      const kCards = [
        sorted.find((c) => c.rank === k2)!,
        sorted.find((c) => c.rank === k3)!,
      ];
      bestFive = [...trips, ...kCards];
      label = `Three of a Kind, ${RANK_PLURAL_NAMES[k1]}`;
      break;
    }
    case HandCategory.TWO_PAIR: {
      kickers.push(k1, k2, k3);
      const p1 = sorted.filter((c) => c.rank === k1).slice(0, 2);
      const p2 = sorted.filter((c) => c.rank === k2).slice(0, 2);
      const kCard = sorted.find((c) => c.rank === k3)!;
      bestFive = [...p1, ...p2, kCard];
      label = `Two Pair, ${RANK_PLURAL_NAMES[k1]} and ${RANK_PLURAL_NAMES[k2]}`;
      break;
    }
    case HandCategory.ONE_PAIR: {
      kickers.push(k1, k2, k3, k4);
      const p1 = sorted.filter((c) => c.rank === k1).slice(0, 2);
      const kCards = [k2, k3, k4].map((r) => sorted.find((c) => c.rank === r)!);
      bestFive = [...p1, ...kCards];
      label = `Pair of ${RANK_PLURAL_NAMES[k1]}`;
      break;
    }
    case HandCategory.HIGH_CARD: {
      kickers.push(k1, k2, k3, k4, k5);
      bestFive = [k1, k2, k3, k4, k5].map((r) => sorted.find((c) => c.rank === r)!);
      label = `${RANK_NAMES[k1]}-High`;
      break;
    }
  }

  return {
    score,
    category,
    categoryName: HAND_CATEGORY_NAMES[category],
    label,
    kickers,
    bestFive,
  };
}

/**
 * Analyzes flush draws, straight draws (OESD / double gutter / gutshot),
 * combo draws, backdoors, overcards, and exact non-overlapping clean outs
 * on the Flop (3 board cards) or Turn (4 board cards).
 */
export function analyzeDraws(hole: readonly [Card, Card], board: readonly Card[]): DrawAnalysis {
  if (board.length < 3 || board.length >= 5) {
    return {
      draws: [],
      cleanOuts: [],
      cleanOutCount: 0,
      hasFlushDraw: false,
      hasNutFlushDraw: false,
      hasStraightDraw: false,
      hasOESD: false,
      hasGutshot: false,
      hasComboDraw: false,
      overcardCount: 0,
      summary: board.length === 5 ? 'River complete (no cards to come)' : 'Preflop',
    };
  }

  const allCards = [...hole, ...board];
  const deadIds = new Set(allCards.map((c) => c.id));
  const currentEval = evaluateHand(allCards);

  const draws: DrawInfo[] = [];
  const cleanOutIds = new Set<number>();

  // 1. Flush draw detection
  let hasFlushDraw = false;
  let hasNutFlushDraw = false;
  let flushDrawSuit: string | null = null;
  if (currentEval.category < HandCategory.FLUSH) {
    const suitCounts: Record<string, Card[]> = { s: [], h: [], d: [], c: [] };
    for (const c of allCards) suitCounts[c.suit].push(c);

    for (const s of ['s', 'h', 'd', 'c']) {
      const heroHasSuit = hole.some((c) => c.suit === s);
      if (suitCounts[s].length === 4 && heroHasSuit) {
        hasFlushDraw = true;
        flushDrawSuit = s;
        // Check if Hero holds the highest remaining card of that suit (Nut Flush Draw)
        const boardSuitedRanks = new Set(board.filter((c) => c.suit === s).map((c) => c.rank));
        let topAvailable: Rank = 14;
        while (boardSuitedRanks.has(topAvailable) && topAvailable > 2) {
          topAvailable = (topAvailable - 1) as Rank;
        }
        hasNutFlushDraw = hole.some((c) => c.suit === s && c.rank === topAvailable);
        draws.push({
          type: hasNutFlushDraw ? 'nut_flush_draw' : 'flush_draw',
          label: hasNutFlushDraw ? 'Nut Flush Draw (9 outs)' : 'Flush Draw (9 outs)',
          outs: 9,
        });
        for (const c of DECK_52) {
          if (!deadIds.has(c.id) && c.suit === s) {
            cleanOutIds.add(c.id);
          }
        }
      } else if (board.length === 3 && suitCounts[s].length === 3 && heroHasSuit) {
        draws.push({
          type: 'backdoor_flush',
          label: 'Backdoor Flush Draw',
          outs: 1,
        });
      }
    }
  }

  // 2. Straight draw detection (exact single-card completion check, requiring Hero hole card participation)
  let hasOESD = false;
  let hasGutshot = false;
  let hasStraightDraw = false;
  const straightOutRanks = new Set<Rank>();

  if (currentEval.category < HandCategory.STRAIGHT) {
    let allRankMask = 0;
    let boardRankMask = 0;
    for (const c of allCards) allRankMask |= 1 << (c.rank - 2);
    for (const c of board) boardRankMask |= 1 << (c.rank - 2);

    for (let r = 2; r <= 14; r++) {
      const bit = 1 << (r - 2);
      if (allRankMask & bit) continue;
      const testAll = allRankMask | bit;
      const testBoard = boardRankMask | bit;
      const newStraightHigh = STRAIGHT_HIGH_TABLE[testAll];
      const boardOnlyStraightHigh = STRAIGHT_HIGH_TABLE[testBoard];
      // Must actually make a straight that improves over a board-only straight
      if (newStraightHigh > 0 && newStraightHigh > boardOnlyStraightHigh) {
        straightOutRanks.add(r as Rank);
      }
    }

    const straightOutRankList = [...straightOutRanks].sort((a, b) => a - b);
    const straightOutCardCount = straightOutRankList.length * 4;
    if (straightOutRankList.length >= 2) {
      hasStraightDraw = true;
      // Distinguish OESD (2 ranks separated by 5, e.g. 5 & T for 6-7-8-9) vs Double Gutter
      const diff = straightOutRankList[straightOutRankList.length - 1] - straightOutRankList[0];
      if (straightOutRankList.length === 2 && diff === 5) {
        hasOESD = true;
        draws.push({
          type: 'oesd',
          label: `Open-Ended Straight Draw (${straightOutCardCount} outs)`,
          outs: straightOutCardCount,
        });
      } else {
        hasOESD = true;
        draws.push({
          type: 'double_gutter',
          label: `Double Gutshot Straight Draw (${straightOutCardCount} outs)`,
          outs: straightOutCardCount,
        });
      }
    } else if (straightOutRankList.length === 1) {
      hasStraightDraw = true;
      hasGutshot = true;
      draws.push({
        type: 'gutshot',
        label: 'Gutshot Straight Draw (4 outs)',
        outs: 4,
      });
    }

    for (const r of straightOutRankList) {
      for (const c of DECK_52) {
        if (!deadIds.has(c.id) && c.rank === r) {
          cleanOutIds.add(c.id);
        }
      }
    }
  }

  // 3. Combo draw tag
  const hasComboDraw = hasFlushDraw && hasStraightDraw;
  if (hasComboDraw) {
    draws.unshift({
      type: 'combo_draw',
      label: `Combo Draw (${cleanOutIds.size} clean outs)`,
      outs: cleanOutIds.size,
    });
  }

  // 4. Overcards (only counted when Hero holds High Card or an underpair/weak hand below top board card)
  const highestBoardRank = Math.max(...board.map((c) => c.rank)) as Rank;
  let overcardCount = 0;
  if (currentEval.category === HandCategory.HIGH_CARD) {
    const uniqueOverRanks = new Set<Rank>();
    for (const c of hole) {
      if (c.rank > highestBoardRank) {
        uniqueOverRanks.add(c.rank);
      }
    }
    overcardCount = uniqueOverRanks.size;
    if (overcardCount > 0) {
      const overOuts = overcardCount * 3;
      const rankLabels = [...uniqueOverRanks]
        .sort((a, b) => b - a)
        .map((r) => RANK_TO_CHAR[r])
        .join('/');
      draws.push({
        type: 'overcards',
        label: `${overcardCount === 2 ? 'Two Overcards' : 'One Overcard'} (${rankLabels})`,
        outs: overOuts,
      });
      // Add non-flush-completing overcard outs if Hero has no flush draw on a dangerous suit
      for (const r of uniqueOverRanks) {
        for (const c of DECK_52) {
          if (!deadIds.has(c.id) && c.rank === r) {
            if (!flushDrawSuit || c.suit !== flushDrawSuit) {
              cleanOutIds.add(c.id);
            }
          }
        }
      }
    }
  }

  const cleanOuts = [...cleanOutIds]
    .sort((a, b) => b - a)
    .map((id) => DECK_52[id]);

  const summary =
    draws.length === 0
      ? 'No significant draws'
      : draws
          .filter((d) => d.type !== 'combo_draw')
          .map((d) => d.label)
          .join(' + ');

  return {
    draws,
    cleanOuts,
    cleanOutCount: cleanOuts.length,
    hasFlushDraw,
    hasNutFlushDraw,
    hasStraightDraw,
    hasOESD,
    hasGutshot,
    hasComboDraw,
    overcardCount,
    summary,
  };
}

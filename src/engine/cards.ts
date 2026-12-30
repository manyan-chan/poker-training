export type Suit = 's' | 'h' | 'd' | 'c';

export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  /** Unique integer 0..51: (rank - 2) * 4 + suitIndex */
  id: number;
  rank: Rank;
  suit: Suit;
  /** Standard two-character shorthand, e.g. "As", "Td", "2c" */
  code: string;
}

export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'] as const;
export const SUIT_SYMBOLS: Record<Suit, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

export const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14] as const;
export const MATRIX_RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;
export type RankChar = (typeof MATRIX_RANKS)[number];

export const RANK_TO_CHAR: Record<Rank, RankChar> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: 'T',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export const CHAR_TO_RANK: Record<string, Rank> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export const RANK_NAMES: Record<Rank, string> = {
  2: 'Deuce',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

export const RANK_PLURAL_NAMES: Record<Rank, string> = {
  2: 'Deuces',
  3: 'Threes',
  4: 'Fours',
  5: 'Fives',
  6: 'Sixes',
  7: 'Sevens',
  8: 'Eights',
  9: 'Nines',
  10: 'Tens',
  11: 'Jacks',
  12: 'Queens',
  13: 'Kings',
  14: 'Aces',
};

export const SUIT_INDEX: Record<Suit, number> = { s: 0, h: 1, d: 2, c: 3 };

/** Immutable 52-card lookup table indexed by card.id (0..51) */
export const DECK_52: readonly Card[] = (() => {
  const deck: Card[] = [];
  for (const rank of RANKS) {
    for (let sIdx = 0; sIdx < SUITS.length; sIdx++) {
      const suit = SUITS[sIdx];
      const id = (rank - 2) * 4 + sIdx;
      deck.push({
        id,
        rank,
        suit,
        code: `${RANK_TO_CHAR[rank]}${suit}`,
      });
    }
  }
  return Object.freeze(deck);
})();

const CODE_TO_CARD: Map<string, Card> = new Map(
  DECK_52.map((c) => [c.code.toLowerCase(), c])
);

export function createDeck(): Card[] {
  return [...DECK_52];
}

export function cardFromId(id: number): Card {
  const card = DECK_52[id];
  if (!card) {
    throw new Error(`Invalid card id: ${id}`);
  }
  return card;
}

export function cardFromCode(code: string): Card {
  const cleaned = code.trim();
  const normalized =
    cleaned.length === 3 && cleaned.startsWith('10')
      ? `t${cleaned[2].toLowerCase()}`
      : cleaned.toLowerCase();
  const card = CODE_TO_CARD.get(normalized);
  if (!card) {
    throw new Error(`Invalid card code: "${code}"`);
  }
  return card;
}

export function cardToCode(card: Card): string {
  return card.code;
}

export function formatCardPretty(card: Card): string {
  return `${RANK_TO_CHAR[card.rank]}${SUIT_SYMBOLS[card.suit]}`;
}

export function formatCardsPretty(cards: readonly Card[]): string {
  return cards.map(formatCardPretty).join(' ');
}

/**
 * Parses shorthand poker notation like "Ah Kd", "JsTs2c", "As, Kh, 10d".
 * Throws on invalid tokens or duplicate cards.
 */
export function parseCards(input: string): Card[] {
  const trimmed = input.trim();
  if (!trimmed) return [];

  // Normalize "10" to "T" and Unicode suit symbols to letters
  const normalized = trimmed
    .replace(/10/g, 'T')
    .replace(/♠/g, 's')
    .replace(/♥/g, 'h')
    .replace(/♦/g, 'd')
    .replace(/♣/g, 'c');

  const compact = normalized.replace(/[\s,;|/-]+/g, '');
  if (compact.length % 2 !== 0) {
    throw new Error(`Incomplete card notation: "${input}"`);
  }

  const cards: Card[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < compact.length; i += 2) {
    const token = compact.slice(i, i + 2);
    const card = cardFromCode(token);
    if (seen.has(card.id)) {
      throw new Error(`Duplicate card: ${card.code}`);
    }
    seen.add(card.id);
    cards.push(card);
  }
  return cards;
}

export function tryParseCards(input: string): { cards: Card[]; error: string | null } {
  try {
    return { cards: parseCards(input), error: null };
  } catch (err) {
    return { cards: [], error: err instanceof Error ? err.message : 'Invalid card input' };
  }
}

/** Returns canonical 169-grid hand label: "AA", "AKs", "AKo". */
export function handClassFromCards(c1: Card, c2: Card): string {
  const high = c1.rank >= c2.rank ? c1 : c2;
  const low = c1.rank >= c2.rank ? c2 : c1;
  const r1 = RANK_TO_CHAR[high.rank];
  const r2 = RANK_TO_CHAR[low.rank];
  if (high.rank === low.rank) return `${r1}${r2}`;
  return `${r1}${r2}${high.suit === low.suit ? 's' : 'o'}`;
}

/** Matrix cell label at (row, col) where row 0..12 = A..2, col 0..12 = A..2. */
export function matrixCellHandClass(row: number, col: number): string {
  if (row === col) return `${MATRIX_RANKS[row]}${MATRIX_RANKS[col]}`;
  if (row < col) return `${MATRIX_RANKS[row]}${MATRIX_RANKS[col]}s`;
  return `${MATRIX_RANKS[col]}${MATRIX_RANKS[row]}o`;
}

export const ALL_169_HANDS: readonly string[] = (() => {
  const hands: string[] = [];
  for (let r = 0; r < 13; r++) {
    for (let c = 0; c < 13; c++) {
      hands.push(matrixCellHandClass(r, c));
    }
  }
  return Object.freeze(hands);
})();

export function combosCountForHandClass(handClass: string): number {
  if (handClass.length === 2) return 6;
  if (handClass.endsWith('s')) return 4;
  return 12;
}

/**
 * Expands a canonical hand class ("AA", "AKs", "QJo") into all concrete 2-card combos
 * excluding dead card IDs.
 */
export function expandHandClassToCombos(
  handClass: string,
  deadIds: ReadonlySet<number> = new Set()
): [Card, Card][] {
  const r1 = CHAR_TO_RANK[handClass[0].toUpperCase()];
  const r2 = CHAR_TO_RANK[handClass[1].toUpperCase()];
  if (!r1 || !r2) return [];

  const combos: [Card, Card][] = [];
  if (r1 === r2) {
    for (let i = 0; i < 4; i++) {
      const id1 = (r1 - 2) * 4 + i;
      if (deadIds.has(id1)) continue;
      for (let j = i + 1; j < 4; j++) {
        const id2 = (r2 - 2) * 4 + j;
        if (deadIds.has(id2)) continue;
        combos.push([DECK_52[id1], DECK_52[id2]]);
      }
    }
    return combos;
  }

  const suited = handClass[2] === 's';
  if (suited) {
    for (let s = 0; s < 4; s++) {
      const id1 = (r1 - 2) * 4 + s;
      const id2 = (r2 - 2) * 4 + s;
      if (!deadIds.has(id1) && !deadIds.has(id2)) {
        combos.push([DECK_52[id1], DECK_52[id2]]);
      }
    }
  } else {
    for (let s1 = 0; s1 < 4; s1++) {
      const id1 = (r1 - 2) * 4 + s1;
      if (deadIds.has(id1)) continue;
      for (let s2 = 0; s2 < 4; s2++) {
        if (s1 === s2) continue;
        const id2 = (r2 - 2) * 4 + s2;
        if (deadIds.has(id2)) continue;
        combos.push([DECK_52[id1], DECK_52[id2]]);
      }
    }
  }
  return combos;
}

/**
 * Parses standard poker range strings into a 169-hand weight map (0..1).
 * Supports:
 *  - Pairs & pair ranges: "QQ+", "77-TT", "22"
 *  - Suited/offsuit pluses: "ATs+", "KJo+"
 *  - Connector/kicker dashes: "T9s-76s", "A5s-A2s", "KQs-KTs"
 *  - Unspecified suitedness: "AK" (adds both AKs and AKo), "AJ+" (AJs+ & AJo+)
 *  - Optional frequency suffix: "A5s:0.5" or "JJ:75%"
 */
export function parseRangeString(rangeStr: string): Record<string, number> {
  const weights: Record<string, number> = {};
  if (!rangeStr.trim()) return weights;

  const setWeight = (hand: string, w: number) => {
    const clamped = Math.max(0, Math.min(1, w));
    if (clamped <= 0) {
      delete weights[hand];
    } else {
      weights[hand] = Math.max(weights[hand] ?? 0, clamped);
    }
  };

  const normalizePair = (c1: string, c2: string, suffix?: string): string[] => {
    const r1 = CHAR_TO_RANK[c1];
    const r2 = CHAR_TO_RANK[c2];
    if (!r1 || !r2) return [];
    const hi = r1 >= r2 ? RANK_TO_CHAR[r1] : RANK_TO_CHAR[r2];
    const lo = r1 >= r2 ? RANK_TO_CHAR[r2] : RANK_TO_CHAR[r1];
    if (r1 === r2) return [`${hi}${lo}`];
    if (suffix === 's' || suffix === 'o') return [`${hi}${lo}${suffix}`];
    return [`${hi}${lo}s`, `${hi}${lo}o`];
  };

  const tokens = rangeStr
    .split(/[,\n;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  for (const rawToken of tokens) {
    let token = rawToken;
    let weight = 1;

    if (token.includes(':')) {
      const [expr, wStr] = token.split(':');
      token = expr.trim();
      const cleanedW = wStr.trim();
      if (cleanedW.endsWith('%')) {
        weight = Number(cleanedW.slice(0, -1)) / 100;
      } else {
        weight = Number(cleanedW);
        if (weight > 1 && weight <= 100) weight = weight / 100;
      }
      if (!Number.isFinite(weight)) weight = 1;
    }

    // Dash range: e.g., "TT-77", "77-TT", "T9s-76s", "A5s-A2s", "KQo-KTo"
    if (token.includes('-')) {
      const [startRaw, endRaw] = token.split('-').map((s) => s.trim());
      if (!startRaw || !endRaw || startRaw.length < 2 || endRaw.length < 2) continue;

      const s1 = CHAR_TO_RANK[startRaw[0].toUpperCase()];
      const s2 = CHAR_TO_RANK[startRaw[1].toUpperCase()];
      const e1 = CHAR_TO_RANK[endRaw[0].toUpperCase()];
      const e2 = CHAR_TO_RANK[endRaw[1].toUpperCase()];
      if (!s1 || !s2 || !e1 || !e2) continue;

      const sufStart = startRaw[2]?.toLowerCase();
      const sufEnd = endRaw[2]?.toLowerCase();
      const suf = sufStart === 's' || sufStart === 'o' ? sufStart : sufEnd === 's' || sufEnd === 'o' ? sufEnd : undefined;

      if (s1 === s2 && e1 === e2) {
        // Pocket pair range
        const lo = Math.min(s1, e1);
        const hi = Math.max(s1, e1);
        for (let r = lo; r <= hi; r++) {
          const ch = RANK_TO_CHAR[r as Rank];
          setWeight(`${ch}${ch}`, weight);
        }
      } else if (s1 === e1) {
        // Same high card, varying kicker: e.g. A5s-A2s
        const lo = Math.min(s2, e2);
        const hi = Math.max(s2, e2);
        for (let r = lo; r <= hi; r++) {
          if (r === s1) continue;
          for (const h of normalizePair(RANK_TO_CHAR[s1], RANK_TO_CHAR[r as Rank], suf)) {
            setWeight(h, weight);
          }
        }
      } else if (s1 - s2 === e1 - e2) {
        // Constant gap connectors/gappers: e.g. T9s-76s, J9s-86s
        const gap = s1 - s2;
        const lo = Math.min(s1, e1);
        const hi = Math.max(s1, e1);
        for (let r = lo; r <= hi; r++) {
          const lowR = r - gap;
          if (lowR < 2 || lowR > 14 || lowR === r) continue;
          for (const h of normalizePair(RANK_TO_CHAR[r as Rank], RANK_TO_CHAR[lowR as Rank], suf)) {
            setWeight(h, weight);
          }
        }
      }
      continue;
    }

    // Plus range: e.g. "QQ+", "ATs+", "AJo+", "KT+"
    if (token.endsWith('+')) {
      const base = token.slice(0, -1);
      if (base.length < 2) continue;
      const r1 = CHAR_TO_RANK[base[0].toUpperCase()];
      const r2 = CHAR_TO_RANK[base[1].toUpperCase()];
      if (!r1 || !r2) continue;
      const suf = base[2]?.toLowerCase();

      if (r1 === r2) {
        for (let r = r1; r <= 14; r++) {
          const ch = RANK_TO_CHAR[r as Rank];
          setWeight(`${ch}${ch}`, weight);
        }
      } else {
        const hi = Math.max(r1, r2) as Rank;
        const lo = Math.min(r1, r2);
        for (let r = lo; r < hi; r++) {
          for (const h of normalizePair(RANK_TO_CHAR[hi], RANK_TO_CHAR[r as Rank], suf)) {
            setWeight(h, weight);
          }
        }
      }
      continue;
    }

    // Single hand token: "AKs", "QJo", "77", "AK"
    if (token.length >= 2) {
      const c1 = token[0].toUpperCase();
      const c2 = token[1].toUpperCase();
      const suf = token[2]?.toLowerCase();
      for (const h of normalizePair(c1, c2, suf)) {
        setWeight(h, weight);
      }
    }
  }

  return weights;
}

/** Formats a 169-hand weight map back into a concise human-readable range string. */
export function rangeMatrixToString(range: Record<string, number>): string {
  const active = ALL_169_HANDS.filter((h) => (range[h] ?? 0) > 0);
  if (active.length === 0) return '';
  if (active.length === 169) return '22+, A2s+, K2s+, Q2s+, J2s+, T2s+, 92s+, 82s+, 72s+, 62s+, 52s+, 42s+, 32s, A2o+, K2o+, Q2o+, J2o+, T2o+, 92o+, 82o+, 72o+, 62o+, 52o+, 42o+, 32o';

  const parts: string[] = [];
  // Compress pocket pairs
  const pairs: Rank[] = [];
  for (let r = 14; r >= 2; r--) {
    const ch = RANK_TO_CHAR[r as Rank];
    const h = `${ch}${ch}`;
    if ((range[h] ?? 0) >= 0.99) pairs.push(r as Rank);
    else if ((range[h] ?? 0) > 0) parts.push(`${h}:${range[h].toFixed(2)}`);
  }
  if (pairs.length > 0) {
    let runStart = pairs[0];
    let prev = pairs[0];
    const flushPairRun = (hi: Rank, lo: Rank) => {
      const hiC = RANK_TO_CHAR[hi];
      const loC = RANK_TO_CHAR[lo];
      if (hi === 14 && hi !== lo) parts.push(`${loC}${loC}+`);
      else if (hi === lo) parts.push(`${hiC}${hiC}`);
      else parts.push(`${hiC}${hiC}-${loC}${loC}`);
    };
    for (let i = 1; i < pairs.length; i++) {
      if (pairs[i] === prev - 1) {
        prev = pairs[i];
      } else {
        flushPairRun(runStart, prev);
        runStart = pairs[i];
        prev = pairs[i];
      }
    }
    flushPairRun(runStart, prev);
  }

  // Compress suited & offsuit by high card
  for (const suffix of ['s', 'o'] as const) {
    for (let hi = 14; hi >= 3; hi--) {
      const kickers: Rank[] = [];
      for (let lo = hi - 1; lo >= 2; lo--) {
        const h = `${RANK_TO_CHAR[hi as Rank]}${RANK_TO_CHAR[lo as Rank]}${suffix}`;
        const w = range[h] ?? 0;
        if (w >= 0.99) kickers.push(lo as Rank);
        else if (w > 0) parts.push(`${h}:${w.toFixed(2)}`);
      }
      if (kickers.length === 0) continue;
      let runStart = kickers[0];
      let prev = kickers[0];
      const flushKickerRun = (start: Rank, end: Rank) => {
        const hiC = RANK_TO_CHAR[hi as Rank];
        const sC = RANK_TO_CHAR[start];
        const eC = RANK_TO_CHAR[end];
        if (start === hi - 1 && start !== end) parts.push(`${hiC}${eC}${suffix}+`);
        else if (start === end) parts.push(`${hiC}${sC}${suffix}`);
        else parts.push(`${hiC}${sC}${suffix}-${hiC}${eC}${suffix}`);
      };
      for (let i = 1; i < kickers.length; i++) {
        if (kickers[i] === prev - 1) {
          prev = kickers[i];
        } else {
          flushKickerRun(runStart, prev);
          runStart = kickers[i];
          prev = kickers[i];
        }
      }
      flushKickerRun(runStart, prev);
    }
  }

  return parts.join(', ');
}

/**
 * Deterministic Mulberry32 PRNG for reproducible shuffles, Monte Carlo runs, and procedural drills.
 */
export class SeededRNG {
  private state: number;

  constructor(seed: number = Date.now()) {
    this.state = seed >>> 0;
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  /** Returns a float in [0, 1). */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [0, max). */
  nextInt(max: number): number {
    if (max <= 0) return 0;
    return Math.floor(this.next() * max);
  }

  /** Returns a shuffled copy of an array using Fisher-Yates. */
  shuffle<T>(items: readonly T[]): T[] {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.nextInt(i + 1);
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  pick<T>(items: readonly T[]): T {
    return items[this.nextInt(items.length)];
  }
}

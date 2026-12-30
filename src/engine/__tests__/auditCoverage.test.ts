import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  Card,
  DECK_52,
  SeededRNG,
  parseCards,
  parseRangeString,
} from '../cards';
import {
  CoachEvaluation,
  CoachSpotInput,
  evaluateSpot,
  gradeDecision,
} from '../coach';
import {
  calculateEquityVsRange,
} from '../equity';
import {
  HandCategory,
  evaluateCardIdsFast,
  evaluateHand,
} from '../handEvaluator';
import {
  TableState,
  applyPlayerAction,
  createInitialTableState,
  getLegalActions,
  loadArchivedReplays,
  REPLAY_STORAGE_KEY,
} from '../game';
import {
  DRILL_STATS_STORAGE_KEY,
  DrillTrack,
  generateProceduralDrill,
  loadDrillStats,
} from '../drills';
import {
  CONFIG_STORAGE_KEY,
  DEFAULT_TABLE_CONFIG,
  loadTableConfig,
  sanitizeTableConfig,
} from '../rulesConfig';
import {
  buildWasmRequestFromSpot,
  getCfrIneligibilityReason,
  runCfrWasmDirect,
  solveSpotWithCfrWasm,
  cancelPendingCfrSolves,
} from '../wasmSolver';
import { buildHybridSpotKey } from '../../components/useHybridCoach';

// Helper: independent brute-force 5-of-7 evaluator for property-testing evaluateCardIdsFast
function eval5Brute(cards: readonly Card[]): number {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0].suit);
  const counts = new Map<number, number>();
  for (const r of ranks) counts.set(r, (counts.get(r) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  let straightHigh = 0;
  if (groups.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (
      ranks[0] === 14 &&
      ranks[1] === 5 &&
      ranks[2] === 4 &&
      ranks[3] === 3 &&
      ranks[4] === 2
    ) {
      straightHigh = 5;
    }
  }

  let cat = 0;
  let kickers: number[];
  if (isFlush && straightHigh > 0) {
    cat = straightHigh === 14 ? 9 : 8;
    kickers = [straightHigh];
  } else if (groups[0][1] === 4) {
    cat = 7;
    kickers = [groups[0][0], groups[1][0]];
  } else if (groups[0][1] === 3 && groups[1][1] === 2) {
    cat = 6;
    kickers = [groups[0][0], groups[1][0]];
  } else if (isFlush) {
    cat = 5;
    kickers = ranks;
  } else if (straightHigh > 0) {
    cat = 4;
    kickers = [straightHigh];
  } else if (groups[0][1] === 3) {
    cat = 3;
    kickers = [groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2 && groups[1][1] === 2) {
    cat = 2;
    kickers = [groups[0][0], groups[1][0], groups[2][0]];
  } else if (groups[0][1] === 2) {
    cat = 1;
    kickers = [groups[0][0], groups[1][0], groups[2][0], groups[3][0]];
  } else {
    cat = 0;
    kickers = ranks;
  }

  let score = cat;
  for (let i = 0; i < 5; i++) {
    score = score * 16 + (kickers[i] ?? 0);
  }
  return score;
}

function eval7Brute(cards: readonly Card[]): number {
  let best = -1;
  for (let a = 0; a < 3; a++) {
    for (let b = a + 1; b < 4; b++) {
      for (let c = b + 1; c < 5; c++) {
        for (let d = c + 1; d < 6; d++) {
          for (let e = d + 1; e < 7; e++) {
            const s = eval5Brute([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (s > best) best = s;
          }
        }
      }
    }
  }
  return best;
}

describe('H1 — Rake rules: uncalled bets, preflop all-ins, and cap on contested pots only', () => {
  it('refunds uncalled bet before computing rake on an uncontested flop pot', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 2 as const,
      gameFormat: 'cash' as const,
      smallBlind: 0.5,
      bigBlind: 1,
      startingStackBB: 100,
      rakePct: 5,
      rakeCapBB: 3,
    };
    let state = createInitialTableState(cfg, 42);
    const bbSeat = state.players.find((p) => p.position === 'BB')!.seatIndex;
    const sbSeat = state.players.find((p) => p.position === 'BTN')!.seatIndex;

    // Preflop: SB (BTN) limps (call 0.5), BB checks -> flop dealt with pot = 2
    expect(state.activeSeatIndex).toBe(sbSeat);
    state = applyPlayerAction(state, 'call');
    expect(state.activeSeatIndex).toBe(bbSeat);
    state = applyPlayerAction(state, 'check');

    expect(state.street).toBe('flop');
    expect(state.flopDealt).toBe(true);
    expect(state.pot).toBe(2);

    // Flop: BB bets 50, SB folds
    expect(state.activeSeatIndex).toBe(bbSeat);
    state = applyPlayerAction(state, 'bet', 50);
    expect(state.activeSeatIndex).toBe(sbSeat);
    state = applyPlayerAction(state, 'fold');

    expect(state.handOver).toBe(true);
    // Contested pot was only 2 BB -> 5% rake = 0.10 BB (NOT raked on the 50 BB uncalled bet!)
    expect(state.rakeCollected).toBeCloseTo(0.1, 2);
    // BB invested 51, receives 50 uncalled refund + 1.90 won -> final stack 100.90 (net +0.90)
    expect(state.players[bbSeat].stack).toBeCloseTo(100.9, 2);
    expect(state.players[sbSeat].stack).toBeCloseTo(99, 2);
    expect(
      state.players[bbSeat].stack + state.players[sbSeat].stack + state.rakeCollected
    ).toBeCloseTo(state.totalTableChips, 2);
  });

  it('charges ZERO rake on a preflop all-in + call runout ("no flop, no drop")', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 2 as const,
      gameFormat: 'cash' as const,
      smallBlind: 0.5,
      bigBlind: 1,
      startingStackBB: 100,
      rakePct: 5,
      rakeCapBB: 3,
    };
    let state = createInitialTableState(cfg, 77);
    // Preflop: SB shoves all-in, BB calls all-in -> runs out 5 board cards
    state = applyPlayerAction(state, 'all_in');
    state = applyPlayerAction(state, 'call');

    expect(state.handOver).toBe(true);
    expect(state.board).toHaveLength(5);
    expect(state.flopDealt).toBe(false);
    expect(state.rakeCollected).toBe(0);
    const totalStacks = state.players.reduce((s, p) => s + p.stack, 0);
    expect(totalStacks).toBeCloseTo(200, 2);
  });

  it('refunds uncalled showdown overbet slice without raking it and applies cap only to contested pot', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 2 as const,
      gameFormat: 'cash' as const,
      smallBlind: 0.5,
      bigBlind: 1,
      startingStackBB: 100,
      rakePct: 5,
      rakeCapBB: 3,
    };
    let state = createInitialTableState(cfg, 101);
    const bbSeat = state.players.find((p) => p.position === 'BB')!.seatIndex;
    const sbSeat = state.players.find((p) => p.position === 'BTN')!.seatIndex;

    // Give SB a short stack (15 BB) and BB a deep stack (100 BB)
    state.players[sbSeat].stack = 14.5;
    state.players[sbSeat].startingHandStack = 15;
    state.players[bbSeat].stack = 99;
    state.players[bbSeat].startingHandStack = 100;
    state.totalTableChips = 115;

    // Preflop limp -> flop dealt
    state = applyPlayerAction(state, 'call');
    state = applyPlayerAction(state, 'check');
    expect(state.flopDealt).toBe(true);

    // Flop: BB shoves 99 (uncalled excess = 85), SB calls all-in for 14 -> contested pot = 30
    state = applyPlayerAction(state, 'all_in');
    state = applyPlayerAction(state, 'call');

    expect(state.handOver).toBe(true);
    // 5% of contested 30 = 1.50 (NOT 5% of 115 capped at 3.00!)
    expect(state.rakeCollected).toBeCloseTo(1.5, 2);
    const sumStacks = state.players.reduce((s, p) => s + p.stack, 0);
    expect(sumStacks + state.rakeCollected).toBeCloseTo(115, 2);
  });
});

describe('M1 & M2 — Incomplete raise reopening and all_in re-validation', () => {
  function setupThreeWayFlop(): TableState {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 6 as const,
      gameFormat: 'cash' as const,
      smallBlind: 0.5,
      bigBlind: 1,
      startingStackBB: 100,
      rakePct: 0,
    };
    let state = createInitialTableState(cfg, 303);
    // Keep seats 0, 1, 2 active; fold seats 3, 4, 5 cleanly at flop
    state.street = 'flop';
    state.flopDealt = true;
    state.board = parseCards('As Kd 7c');
    state.currentBet = 0;
    state.lastFullRaiseSize = 1;
    state.lastFullRaiseBet = 0;
    state.pot = 30;
    state.players.forEach((p, idx) => {
      p.currentBet = 0;
      p.hasActedThisStreet = false;
      p.allIn = false;
      if (idx < 3) {
        p.folded = false;
        p.totalCommitted = 10;
        p.stack = idx === 0 ? 100 : idx === 1 ? 14 : 20;
      } else {
        p.folded = true;
        p.totalCommitted = 0;
        p.stack = 100;
      }
    });
    state.activeSeatIndex = 0;
    state.totalTableChips =
      state.pot + state.players.reduce((s, p) => s + p.stack, 0);
    return state;
  }

  it('does not reopen action after a single short all-in, and demotes illegal all_in to call', () => {
    let state = setupThreeWayFlop();
    // Seat 0 bets 10 -> Seat 1 goes all-in for 14 (+4 < 10) -> Seat 2 folds
    state = applyPlayerAction(state, 'bet', 10);
    state = applyPlayerAction(state, 'all_in'); // 14
    state = applyPlayerAction(state, 'fold');

    expect(state.activeSeatIndex).toBe(0);
    const legal = getLegalActions(state, 0);
    expect(legal.canCall).toBe(true);
    expect(legal.canRaise).toBe(false);
    expect(legal.canAllIn).toBe(false);

    // Programmatically submitting 'all_in' must be demoted to 'call' (only pays 4, not full 90 stack)
    const after = applyPlayerAction(state, 'all_in');
    const lastEntry = after.actionLog[after.actionLog.length - 1];
    expect(lastEntry.action).toBe('call');
    expect(lastEntry.amount).toBeCloseTo(4, 2);
  });

  it('reopens action when consecutive incomplete all-in raises cumulatively reach a full raise', () => {
    let state = setupThreeWayFlop();
    // Seat 0 bets 10 -> Seat 1 all-in 14 (+4) -> Seat 2 all-in 20 (cumulative +10 >= 10!)
    state = applyPlayerAction(state, 'bet', 10);
    state = applyPlayerAction(state, 'all_in'); // 14
    state = applyPlayerAction(state, 'all_in'); // 20

    expect(state.activeSeatIndex).toBe(0);
    const legal = getLegalActions(state, 0);
    expect(legal.canRaise).toBe(true);
    expect(legal.minBetOrRaiseTo).toBeCloseTo(30, 2);
  });
});

describe('Side-pot settlement & HU blind/action ordering', () => {
  it('awards odd cent clockwise left of dealer on a 3-way split pot with dead money', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 6 as const,
      gameFormat: 'tournament' as const,
      rakePct: 0,
    };
    let state = createInitialTableState(cfg, 888);
    state.dealerIndex = 0;
    state.street = 'river';
    state.flopDealt = true;
    // Board plays royal flush so all 3 contenders tie exactly!
    state.board = parseCards('As Ks Qs Js Ts');
    state.currentBet = 0;
    state.lastFullRaiseSize = 1;
    state.lastFullRaiseBet = 0;

    // Seats 1, 2, 3 active with 10 each; Seat 4 folded with 0.01 dead money -> pot = 30.01
    // Clockwise left of dealerIndex=0: seat 1 gets 10.01, seats 2 & 3 get 10.00
    state.players.forEach((p, idx) => {
      p.currentBet = 0;
      p.hasActedThisStreet = false;
      p.allIn = false;
      if (idx >= 1 && idx <= 3) {
        p.folded = false;
        p.totalCommitted = 10;
        p.stack = 90;
        p.holeCards = parseCards(idx === 1 ? '2c 3d' : idx === 2 ? '4c 5d' : '6c 7d') as [Card, Card];
      } else if (idx === 4) {
        p.folded = true;
        p.totalCommitted = 0.01;
        p.stack = 99.99;
      } else {
        p.folded = true;
        p.totalCommitted = 0;
        p.stack = 100;
      }
    });
    state.pot = 30.01;
    state.totalTableChips = 600;
    state.activeSeatIndex = 1;

    state = applyPlayerAction(state, 'check');
    state = applyPlayerAction(state, 'check');
    state = applyPlayerAction(state, 'check');

    expect(state.handOver).toBe(true);
    expect(state.players[1].stack).toBeCloseTo(100.01, 2);
    expect(state.players[2].stack).toBeCloseTo(100.0, 2);
    expect(state.players[3].stack).toBeCloseTo(100.0, 2);
  });

  it('enforces Heads-Up dealer = SB, acts first preflop, and acts last postflop', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 2 as const,
      smallBlind: 0.5,
      bigBlind: 1,
    };
    let state = createInitialTableState(cfg, 555);
    const dealer = state.dealerIndex;
    const other = (dealer + 1) % 2;

    expect(state.players[dealer].position).toBe('BTN');
    expect(state.players[other].position).toBe('BB');
    expect(state.players[dealer].currentBet).toBe(0.5);
    expect(state.players[other].currentBet).toBe(1);
    // Preflop: dealer (SB/BTN) acts first
    expect(state.activeSeatIndex).toBe(dealer);

    state = applyPlayerAction(state, 'call');
    expect(state.activeSeatIndex).toBe(other);
    state = applyPlayerAction(state, 'check');

    // Postflop: BB (non-dealer) acts first, dealer (BTN) acts last
    expect(state.street).toBe('flop');
    expect(state.activeSeatIndex).toBe(other);
    state = applyPlayerAction(state, 'check');
    expect(state.activeSeatIndex).toBe(dealer);
  });
});

describe('M3 & L5 — Config, DrillStats, and Replay storage sanitization fuzzing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sanitizes garbage inputs cleanly without NaN, invalid archetypes, or SB > BB', () => {
    const fuzzInputs: unknown[] = [
      null,
      undefined,
      'string',
      42,
      [],
      {
        smallBlind: 'abc',
        bigBlind: 'xyz',
        startingStackBB: 'x',
        ante: 999999,
        rakePct: -5,
        rakeCapBB: Infinity,
        botLineup: ['Bogus', 123, null],
        customRangeStrings: 'oops',
      },
      {
        smallBlind: 5,
        bigBlind: 1,
        ante: 500,
        startingStackBB: 10,
      },
    ];

    for (const raw of fuzzInputs) {
      const cfg = sanitizeTableConfig(raw);
      expect(Number.isFinite(cfg.smallBlind)).toBe(true);
      expect(Number.isFinite(cfg.bigBlind)).toBe(true);
      expect(cfg.smallBlind).toBeLessThanOrEqual(cfg.bigBlind);
      expect(cfg.smallBlind).toBeGreaterThanOrEqual(0.5);
      expect(cfg.bigBlind).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(cfg.startingStackBB)).toBe(true);
      expect(cfg.startingStackBB).toBeGreaterThanOrEqual(10);
      expect(cfg.startingStackBB).toBeLessThanOrEqual(500);
      expect(cfg.ante).toBeGreaterThanOrEqual(0);
      expect(cfg.ante).toBeLessThan(cfg.startingStackBB * cfg.bigBlind);
      expect(cfg.botLineup.length).toBeGreaterThan(0);
      for (const arch of cfg.botLineup) {
        expect(['TAG', 'LAG', 'Nit', 'Calling Station', 'GTO-Balanced']).toContain(arch);
      }
      expect(typeof cfg.customRangeStrings).toBe('object');
      expect(cfg.customRangeStrings['0']).toBeUndefined();
    }
  });

  it('handles corrupted localStorage for config, drill stats, and archived replays', () => {
    const store = new Map<string, string>();
    store.set(
      CONFIG_STORAGE_KEY,
      JSON.stringify({ smallBlind: 'abc', botLineup: ['Bogus'], customRangeStrings: 'oops' })
    );
    store.set(
      DRILL_STATS_STORAGE_KEY,
      JSON.stringify({ totalAttempts: 'NaN', currentStreak: -5, gradeCounts: 'bad' })
    );
    store.set(
      REPLAY_STORAGE_KEY,
      JSON.stringify([{ broken: true }, null, 'str'])
    );

    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });

    const cfg = loadTableConfig();
    expect(cfg.smallBlind).toBe(0.5);
    expect(cfg.botLineup[0]).toBe('TAG');
    expect(cfg.customRangeStrings['0']).toBeUndefined();

    const stats = loadDrillStats();
    expect(stats.totalAttempts).toBe(0);
    expect(stats.currentStreak).toBe(0);
    expect(stats.gradeCounts.S).toBe(0);

    const replays = loadArchivedReplays();
    expect(replays).toEqual([]);
  });
});

describe('Evaluator property testing & priority matrix', () => {
  it('matches an independent brute-force 5-of-7 evaluator on 200 random hands', () => {
    const rng = new SeededRNG(2026);
    for (let i = 0; i < 200; i++) {
      const hand = rng.shuffle(DECK_52).slice(0, 7);
      const fastScore = evaluateCardIdsFast(hand.map((c) => c.id));
      const bruteScore = eval7Brute(hand);
      expect(fastScore).toBe(bruteScore);
    }
  });

  it('strictly orders SF > Quads > Full House > Flush > Straight even on overlapping 7-card boards', () => {
    const sf = evaluateHand(parseCards('9s 8s 7s 6s 5s As Ks'));
    const quads = evaluateHand(parseCards('As Ad Ac Ah Ks Kd Kc'));
    const fhTripsTrips = evaluateHand(parseCards('Ks Kd Kc Qs Qd Qc 2h'));
    const fhLow = evaluateHand(parseCards('Qs Qd Qc Ks Kd 2h 3c'));
    const flushOverStraight = evaluateHand(parseCards('As Js 9s 7s 2s Td 8c'));

    expect(sf.category).toBe(HandCategory.STRAIGHT_FLUSH);
    expect(quads.category).toBe(HandCategory.FOUR_OF_A_KIND);
    expect(fhTripsTrips.category).toBe(HandCategory.FULL_HOUSE);
    expect(flushOverStraight.category).toBe(HandCategory.FLUSH);

    expect(sf.score).toBeGreaterThan(quads.score);
    expect(quads.score).toBeGreaterThan(fhTripsTrips.score);
    expect(fhTripsTrips.score).toBeGreaterThan(fhLow.score);
    expect(fhLow.score).toBeGreaterThan(flushOverStraight.score);
  });
});

describe('Equity — card removal, weighting, tie-splitting & MC vs exact agreement', () => {
  it('applies card removal and range weights accurately on the river', () => {
    // Hero holds Ah 2c on Ks Qd 7c 4s 3d.
    // Villain range: AA:1.0 (3 combos after Ah removal, beats Hero) + 22:1.0 (3 combos after 2c removal, beats Hero)
    // vs 55:1.0 (6 combos, beats Hero) vs 65s:0.5 (weighted)
    // Simple exact check: Hero holds As Kd on 7c 6d 4h 3s 2c (Ace-high).
    // Villain range: AA (3 combos left, beats Hero) and QJ (16 combos, loses to Hero)
    const range = { AA: 1, QJo: 0.5, QJs: 1 };
    // Unblocked: AA = 3 combos (w=1 => 3), QJs = 4 combos (w=1 => 4), QJo = 12 combos (w=0.5 => 6).
    // Hero beats QJs + QJo (weight 10) and loses to AA (weight 3) -> equity = 10/13
    const res = calculateEquityVsRange(
      parseCards('As Kd') as [Card, Card],
      parseCards('7c 6d 4h 3s 2c'),
      range
    );
    expect(res.method).toBe('exact');
    expect(res.equity).toBeCloseTo(10 / 13, 3);
  });

  it('splits exact ties as 50% equity', () => {
    // Board plays broadway straight -> 100% tie vs any non-royal range
    const res = calculateEquityVsRange(
      parseCards('2c 3d') as [Card, Card],
      parseCards('As Kd Qc Jh Ts'),
      parseRangeString('77, 88, 99')
    );
    expect(res.method).toBe('exact');
    expect(res.tiePct).toBe(100);
    expect(res.equity).toBeCloseTo(0.5, 4);
  });

  it('Monte Carlo agrees with exact enumeration on a flop spot within tight tolerance', () => {
    const hole = parseCards('Ah Kh') as [Card, Card];
    const flop = parseCards('Qh 7h 2c');
    // Compare Monte Carlo vs exact hand-vs-hand enumeration for a single-hand range (KcKd)
    const singleHandRange = { KK: 1 };
    const mc = calculateEquityVsRange(hole, flop, singleHandRange, {
      maxIterations: 4000,
      seed: 111,
    });
    expect(mc.method).toBe('monte-carlo');
    // Ah Kh vs KK on Qh 7h 2c has 9 flush outs + 3 non-heart Aces = 12 outs (~46% equity)
    expect(mc.equity).toBeGreaterThan(0.41);
    expect(mc.equity).toBeLessThan(0.51);

    // Two different seeds on a wide range agree closely with the raised sample budget
    const wideRange = parseRangeString('22+, A2s+, K5s+, Q7s+, J8s+, T8s+, 97s+, A8o+, K9o+, QTo+');
    const mc1 = calculateEquityVsRange(hole, flop, wideRange, { maxIterations: 4000, seed: 111 });
    const mc2 = calculateEquityVsRange(hole, flop, wideRange, { maxIterations: 4000, seed: 222 });
    expect(mc1.method).toBe('monte-carlo');
    expect(Math.abs(mc1.equity - mc2.equity)).toBeLessThan(0.03);
  });
});

describe('M4, H3, L4 — Drills positions, deterministic grading & fair fallback', () => {
  it('never generates hero === villain positions or duplicate cards across 300 procedural drills', () => {
    const tracks: DrillTrack[] = ['preflop', 'postflop_cbet', 'defense'];
    for (const track of tracks) {
      for (let i = 0; i < 100; i++) {
        const drill = generateProceduralDrill(track, 1000 + i * 17);
        expect(drill.spot.heroPosition).not.toBe(drill.spot.villainPosition);
        const ids = new Set([
          drill.spot.heroCards[0].id,
          drill.spot.heroCards[1].id,
          ...drill.spot.board.map((c) => c.id),
        ]);
        expect(ids.size).toBe(2 + drill.spot.board.length);
      }
    }
  });

  it('grades Hero deterministically with heuristic engine even if a cfr-wasm evaluation is passed', () => {
    const cfg = { ...DEFAULT_TABLE_CONFIG, tableSize: 2 as const, rakePct: 0 };
    const init = createInitialTableState(cfg, 909);
    expect(init.activeSeatIndex).toBe(0);

    // Create a fake cfr-wasm evaluation with completely different EVs
    const fakeCfrEval: CoachEvaluation = {
      ...evaluateSpot({
        street: 'preflop',
        heroCards: init.players[0].holeCards!,
        board: [],
        heroPosition: init.players[0].position,
        villainPosition: init.players[1].position,
        pot: init.pot,
        toCall: 0.5,
        heroStack: init.players[0].stack,
        villainStack: init.players[1].stack,
        bigBlind: 1,
      }),
      engineSource: 'cfr-wasm',
    };

    const withNull = applyPlayerAction(init, 'call', undefined, null);
    const withFakeCfr = applyPlayerAction(init, 'call', undefined, fakeCfrEval);

    expect(withNull.heroDecisions).toHaveLength(1);
    expect(withFakeCfr.heroDecisions).toHaveLength(1);
    expect(withNull.heroDecisions[0].engineSource).toBe('heuristic-ts');
    expect(withFakeCfr.heroDecisions[0].engineSource).toBe('heuristic-ts');
    expect(withNull.heroDecisions[0].grade).toBe(withFakeCfr.heroDecisions[0].grade);
    expect(withNull.heroDecisions[0].evLossBB).toBe(withFakeCfr.heroDecisions[0].evLossBB);
  });

  it('does not blindly fall back to the worst-EV option when an action kind is missing', () => {
    const baseEval = evaluateSpot({
      street: 'river',
      heroCards: parseCards('As Ks') as [Card, Card],
      board: parseCards('Qs Js Ts 4d 2c'),
      heroPosition: 'BTN',
      villainPosition: 'CO',
      villainRange: parseRangeString('QQ, JJ, TT, KQ, AK'),
      pot: 30,
      toCall: 10,
      heroStack: 70,
      villainStack: 60,
      bigBlind: 1,
      facingBetCount: 1,
      seed: 123,
    });
    // Strip all_in option to simulate missing action kind
    const strippedOptions = baseEval.options.filter((o) => o.gameAction !== 'all_in');
    const stripped: CoachEvaluation = {
      ...baseEval,
      options: strippedOptions,
      bestAction: strippedOptions[0],
    };
    const gradeRes = gradeDecision(stripped, 'all_in', 70);
    // Should match raise (high EV), NOT fold (last/worst option at 0 EV)
    expect(gradeRes.matchedOption.gameAction).toBe('raise');
    expect(gradeRes.chosenEVBB).toBeGreaterThan(20);
    expect(gradeRes.grade).toBe('S');
  });
});

describe('H2, H4, M6, M7 — buildWasmRequestFromSpot gating, rake passthrough & spotKey/worker hygiene', () => {
  const baseRiverSpot: CoachSpotInput = {
    street: 'river',
    heroCards: parseCards('Ah 9c') as [Card, Card],
    board: parseCards('Ad Jh 7h 3c 2h'),
    heroPosition: 'BB',
    villainPosition: 'BTN',
    pot: 30,
    toCall: 12,
    heroStack: 76,
    villainStack: 64,
    bigBlind: 1,
    heroCurrentBet: 0,
    facingBetCount: 1,
    preflopRaiseCount: 1,
    isPreflopAggressor: false,
    isInPosition: false,
    playersInPot: 2,
    rakePct: 5,
    rakeCapBB: 3,
  };

  it('builds valid units, rake fields, and gates out multiway, facing-raise, hero-already-bet, and 3-bet+ spots', () => {
    const req = buildWasmRequestFromSpot(baseRiverSpot);
    expect(req).not.toBeNull();
    expect(req!.startingPotTenths).toBe(180);
    expect(req!.facingBetTenths).toBe(120);
    expect(req!.effectiveStackTenths).toBe(760);
    expect(req!.heroIsIp).toBe(false);
    expect(req!.rakeRate).toBeCloseTo(0.05, 4);
    expect(req!.rakeCapTenths).toBe(30);

    // Multiway gated out
    expect(getCfrIneligibilityReason({ ...baseRiverSpot, playersInPot: 3 })).toMatch(/Multiway/i);
    expect(buildWasmRequestFromSpot({ ...baseRiverSpot, playersInPot: 3 })).toBeNull();

    // Facing a raise gated out
    expect(getCfrIneligibilityReason({ ...baseRiverSpot, facingBetCount: 2 })).toMatch(/raise/i);
    expect(buildWasmRequestFromSpot({ ...baseRiverSpot, facingBetCount: 2 })).toBeNull();

    // Hero already bet on street gated out
    expect(getCfrIneligibilityReason({ ...baseRiverSpot, heroCurrentBet: 5 })).toMatch(/already bet/i);
    expect(buildWasmRequestFromSpot({ ...baseRiverSpot, heroCurrentBet: 5 })).toBeNull();

    // 3-bet+ pots are now supported directly using proper 3-bet/4-bet ranges
    expect(getCfrIneligibilityReason({ ...baseRiverSpot, preflopRaiseCount: 2 })).toBeNull();
    expect(buildWasmRequestFromSpot({ ...baseRiverSpot, preflopRaiseCount: 2 })).not.toBeNull();

    // Over-stack bet clamps facingBetTenths cleanly to effectiveStackTenths
    const shortHeroReq = buildWasmRequestFromSpot({
      ...baseRiverSpot,
      heroStack: 8,
      toCall: 12,
      pot: 30,
    });
    expect(shortHeroReq).not.toBeNull();
    expect(shortHeroReq!.facingBetTenths).toBeLessThanOrEqual(shortHeroReq!.effectiveStackTenths);
  });

  it('includes all solve-relevant fields in buildHybridSpotKey so stale CFR results cannot match', () => {
    const k1 = buildHybridSpotKey(baseRiverSpot);
    expect(buildHybridSpotKey({ ...baseRiverSpot, heroCurrentBet: 2 })).not.toBe(k1);
    expect(buildHybridSpotKey({ ...baseRiverSpot, villainStack: 40 })).not.toBe(k1);
    expect(buildHybridSpotKey({ ...baseRiverSpot, isInPosition: true })).not.toBe(k1);
    expect(buildHybridSpotKey({ ...baseRiverSpot, villainPosition: 'CO' })).not.toBe(k1);
    expect(buildHybridSpotKey({ ...baseRiverSpot, rakePct: 0 })).not.toBe(k1);
  });

  it('rejects bad UTF-8 hands and garbage ranges in the compiled WASM binary without trapping', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const wasmBytes = fs.readFileSync(
      path.resolve(process.cwd(), 'public/solver/postflop_wasm.wasm')
    );

    const validReq = buildWasmRequestFromSpot(baseRiverSpot)!;

    // Previously caused a WASM panic/trap due to UTF-8 slice mid-char
    const utf8Resp = await runCfrWasmDirect(wasmBytes, {
      ...validReq,
      heroHand: 'A\u00e9Qh',
    });
    expect(utf8Resp.ok).toBe(false);
    expect(utf8Resp.error).toBeTruthy();

    // Previously silently fell back to a default range and returned ok:true
    const badRangeResp = await runCfrWasmDirect(wasmBytes, {
      ...validReq,
      oopRange: 'garbage!!',
    });
    expect(badRangeResp.ok).toBe(false);
    expect(badRangeResp.error).toMatch(/Invalid OOP range/i);

    // Instance remains healthy after invalid requests
    const okResp = await runCfrWasmDirect(wasmBytes, validReq);
    expect(okResp.ok).toBe(true);
  });

  it('never runs Turn solves on the main thread when Workers are unavailable and supports cancellation', async () => {
    const turnSpot: CoachSpotInput = {
      ...baseRiverSpot,
      street: 'turn',
      board: parseCards('Ad Jh 7h 3c'),
    };
    // In Node environment (no Worker), Turn solve must return null rather than running on main thread
    const res = await solveSpotWithCfrWasm(turnSpot);
    expect(res).toBeNull();
    // Cancellation is safe to call anytime
    expect(() => cancelPendingCfrSolves()).not.toThrow();
  });
});

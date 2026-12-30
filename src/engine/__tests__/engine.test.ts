import { describe, expect, it } from 'vitest';
import {
  Card,
  DECK_52,
  SeededRNG,
  handClassFromCards,
  parseCards,
  parseRangeString,
} from '../cards';
import {
  HandCategory,
  analyzeDraws,
  evaluateCardIdsFast,
  evaluateHand,
} from '../handEvaluator';
import {
  calculateEquityVsRange,
  calculateHandVsHandEquity,
  calculateMDF,
  calculatePotOdds,
  calculateSPR,
  classifyBoardTexture,
} from '../equity';
import { evaluateSpot, gradeDecision } from '../coach';
import {
  TableState,
  applyPlayerAction,
  calculateSidePots,
  createInitialTableState,
  decideBotAction,
  getLegalActions,
  startNewHand,
} from '../game';
import {
  DrillTrack,
  generateProceduralDrill,
  getCuratedDrills,
} from '../drills';
import { DEFAULT_TABLE_CONFIG } from '../rulesConfig';

describe('cards & notation parser', () => {
  it('builds a unique 52-card deck and parses shorthand notation', () => {
    expect(DECK_52).toHaveLength(52);
    const ids = new Set(DECK_52.map((c) => c.id));
    expect(ids.size).toBe(52);

    const parsed = parseCards('As Kh Td 9d 2c');
    expect(parsed.map((c) => c.code)).toEqual(['As', 'Kh', 'Td', '9d', '2c']);

    const compact = parseCards('JsTs2c');
    expect(compact.map((c) => c.code)).toEqual(['Js', 'Ts', '2c']);
  });

  it('rejects duplicate or invalid cards', () => {
    expect(() => parseCards('As As')).toThrow();
    expect(() => parseCards('Zz')).toThrow();
  });

  it('parses standard poker range strings accurately', () => {
    const r = parseRangeString('QQ+, AKs, AQo, T9s-76s');
    expect(r['AA']).toBe(1);
    expect(r['KK']).toBe(1);
    expect(r['QQ']).toBe(1);
    expect(r['JJ']).toBeUndefined();
    expect(r['AKs']).toBe(1);
    expect(r['AQo']).toBe(1);
    expect(r['T9s']).toBe(1);
    expect(r['98s']).toBe(1);
    expect(r['87s']).toBe(1);
    expect(r['76s']).toBe(1);
    expect(r['65s']).toBeUndefined();
  });

  it('maps concrete cards to canonical 169 hand classes', () => {
    const [a, b] = parseCards('Kh As');
    expect(handClassFromCards(a, b)).toBe('AKo');
    const [c, d] = parseCards('9d Td');
    expect(handClassFromCards(c, d)).toBe('T9s');
    const [e, f] = parseCards('7c 7s');
    expect(handClassFromCards(e, f)).toBe('77');
  });
});

describe('handEvaluator — all 10 categories, wheel straights, kickers & split pots', () => {
  it('accurately ranks all 10 hand categories in strictly increasing order', () => {
    const samples: Array<[HandCategory, string]> = [
      [HandCategory.HIGH_CARD, 'As Qd 9c 7h 3s 2d 4c'],
      [HandCategory.ONE_PAIR, 'As Ad Kc 9h 4s 2d 7c'],
      [HandCategory.TWO_PAIR, 'As Ad Kc Kh 9s 3d 2c'],
      [HandCategory.THREE_OF_A_KIND, 'Qs Qd Qc Ah 9s 4d 2c'],
      [HandCategory.STRAIGHT, '9s 8d 7c 6h 5s 2d Kc'],
      [HandCategory.FLUSH, 'As Js 9s 6s 2s Kd Qh'],
      [HandCategory.FULL_HOUSE, 'Ks Kd Kc Qs Qh 4d 2c'],
      [HandCategory.FOUR_OF_A_KIND, 'Ts Td Tc Th As 7d 2c'],
      [HandCategory.STRAIGHT_FLUSH, '9h 8h 7h 6h 5h As Kd'],
      [HandCategory.ROYAL_FLUSH, 'As Ks Qs Js Ts 4d 2c'],
    ];

    const evals = samples.map(([expectedCat, str]) => {
      const ev = evaluateHand(parseCards(str));
      expect(ev.category).toBe(expectedCat);
      expect(ev.bestFive).toHaveLength(5);
      return ev;
    });

    for (let i = 1; i < evals.length; i++) {
      expect(evals[i].score).toBeGreaterThan(evals[i - 1].score);
    }
  });

  it('detects wheel straight (A-2-3-4-5) and ranks it below 6-high straight', () => {
    const wheel = evaluateHand(parseCards('As 2d 3c 4h 5s Kd 9c'));
    const sixHigh = evaluateHand(parseCards('6s 5d 4c 3h 2s Kd 9c'));
    expect(wheel.category).toBe(HandCategory.STRAIGHT);
    expect(wheel.kickers[0]).toBe(5);
    expect(sixHigh.category).toBe(HandCategory.STRAIGHT);
    expect(sixHigh.score).toBeGreaterThan(wheel.score);
  });

  it('resolves kickers and identical split pots accurately', () => {
    const board = parseCards('As Kd 7c 4h 2s');
    const aq = evaluateHand([...parseCards('Ac Qh'), ...board]);
    const aj = evaluateHand([...parseCards('Ad Jh'), ...board]);
    expect(aq.score).toBeGreaterThan(aj.score);

    // Both players play the board straight -> exact split pot
    const straightBoard = parseCards('Ts 9d 8c 7h 6s');
    const p1 = evaluateHand([...parseCards('Ac 2d'), ...straightBoard]);
    const p2 = evaluateHand([...parseCards('Kh 3c'), ...straightBoard]);
    expect(p1.score).toBe(p2.score);
  });

  it('fast ID evaluator matches full evaluateHand on random 7-card hands', () => {
    const rng = new SeededRNG(42);
    for (let i = 0; i < 100; i++) {
      const shuffled = rng.shuffle(DECK_52).slice(0, 7);
      const full = evaluateHand(shuffled);
      const fast = evaluateCardIdsFast(shuffled.map((c) => c.id));
      expect(fast).toBe(full.score);
    }
  });

  it('detects flush draw (9 outs), OESD (8 outs), gutshot (4 outs), and combo draw (15 clean outs)', () => {
    // Nut Flush Draw + Ace overcard on K-high flop (9 flush outs + 3 non-heart Aces = 12 clean outs)
    const nfd = analyzeDraws(
      parseCards('Ah 5h') as [Card, Card],
      parseCards('Kh 9h 2c')
    );
    expect(nfd.hasFlushDraw).toBe(true);
    expect(nfd.hasNutFlushDraw).toBe(true);
    expect(nfd.draws.some((d) => d.type === 'nut_flush_draw' && d.outs === 9)).toBe(true);
    expect(nfd.cleanOutCount).toBe(12);

    // Pure Flush Draw with no overcards (9 clean outs)
    const pureFd = analyzeDraws(
      parseCards('Jh 5h') as [Card, Card],
      parseCards('Kh 9h 2c')
    );
    expect(pureFd.hasFlushDraw).toBe(true);
    expect(pureFd.cleanOutCount).toBe(9);

    // Pure OESD on flop (no flush draw)
    const oesd = analyzeDraws(
      parseCards('Jd Ts') as [Card, Card],
      parseCards('9c 8h 2d')
    );
    expect(oesd.hasOESD).toBe(true);
    expect(oesd.cleanOutCount).toBeGreaterThanOrEqual(8);

    // Pure Gutshot (inside straight draw, e.g., JT on Q-8-2 rainbow)
    const gs = analyzeDraws(
      parseCards('Jc Td') as [Card, Card],
      parseCards('Qs 8h 3c')
    );
    expect(gs.hasGutshot).toBe(true);
    expect(gs.draws.some((d) => d.type === 'gutshot' && d.outs === 4)).toBe(true);

    // Combo draw: Flush draw (9) + OESD (8) - 2 overlap = 15 clean outs (no overcards on K-high flop)
    const combo = analyzeDraws(
      parseCards('9h 8h') as [Card, Card],
      parseCards('Kh 7h 6c')
    );
    expect(combo.hasComboDraw).toBe(true);
    expect(combo.cleanOutCount).toBe(15);
  });
});

describe('equity, pot odds, SPR, MDF & board texture', () => {
  it('computes preflop AA vs KK equity near 82%', () => {
    const res = calculateHandVsHandEquity(
      parseCards('As Ah') as [Card, Card],
      parseCards('Ks Kh') as [Card, Card],
      [],
      { iterations: 6000, seed: 2025 }
    );
    expect(res.equity).toBeGreaterThan(0.79);
    expect(res.equity).toBeLessThan(0.85);
  });

  it('computes exact turn equity for a pure 9-out flush draw (9/44 = 20.45%)', () => {
    // Hero Th 6h vs Villain Kd Kc on Qs 9h 2h 4d -> exactly 9 heart outs out of 44 unseen cards
    const res = calculateHandVsHandEquity(
      parseCards('Th 6h') as [Card, Card],
      parseCards('Kd Kc') as [Card, Card],
      parseCards('Qs 9h 2h 4d')
    );
    expect(res.method).toBe('exact');
    expect(res.equity).toBeCloseTo(9 / 44, 3);
  });

  it('runs exact river equity vs a 13x13 range', () => {
    const range = parseRangeString('QQ+, AKs, AKo');
    const res = calculateEquityVsRange(
      parseCards('As Ks') as [Card, Card],
      parseCards('Qs Js Ts 3d 2c'), // Hero has Royal Flush!
      range
    );
    expect(res.method).toBe('exact');
    expect(res.equity).toBe(1);
  });

  it('calculates pot odds, SPR, MDF, and board textures accurately', () => {
    const po = calculatePotOdds(5, 10);
    expect(po.potOddsPct).toBeCloseTo(33.3, 1);

    expect(calculateSPR(100, 10)).toBe(10);
    expect(calculateMDF(10, 10)).toBeCloseTo(50.0, 1);

    const wet = classifyBoardTexture(parseCards('Js Ts 8s'));
    expect(wet.isMonotone).toBe(true);
    expect(wet.isConnected).toBe(true);
    expect(wet.wetness).toBe('wet');

    const dry = classifyBoardTexture(parseCards('As 7d 2c'));
    expect(dry.isRainbow).toBe(true);
    expect(dry.wetness).toBe('dry');
  });
});

describe('side pots & multi-player NLHE game state machine', () => {
  it('calculates multi-way all-in side pots accurately at distinct stack depths', () => {
    // Player 0: committed 20 (all-in), Player 1: committed 50 (all-in), Player 2: committed 100, Player 3: folded after 10
    const pots = calculateSidePots([
      { seatIndex: 0, totalCommitted: 20, folded: false },
      { seatIndex: 1, totalCommitted: 50, folded: false },
      { seatIndex: 2, totalCommitted: 100, folded: false },
      { seatIndex: 3, totalCommitted: 10, folded: true },
    ]);

    // Slice 1 (0..10): 4 * 10 = 40 (eligible: 0, 1, 2)
    // Slice 2 (10..20): 3 * 10 = 30 (eligible: 0, 1, 2) -> merged with Slice 1 = 70
    // Slice 3 (20..50): 2 * 30 = 60 (eligible: 1, 2)
    // Slice 4 (50..100): 1 * 50 = 50 (eligible: 2)
    expect(pots).toHaveLength(3);
    expect(pots[0]).toEqual({ amount: 70, eligibleSeatIndices: [0, 1, 2] });
    expect(pots[1]).toEqual({ amount: 60, eligibleSeatIndices: [1, 2] });
    expect(pots[2]).toEqual({ amount: 50, eligibleSeatIndices: [2] });
    expect(pots.reduce((s, p) => s + p.amount, 0)).toBe(180);
  });

  it('runs 25 automated full 6-Max hands without crashes or chip-conservation leaks', () => {
    const cfg = { ...DEFAULT_TABLE_CONFIG, tableSize: 6 as const, rakePct: 5, rakeCapBB: 3 };
    let state: TableState = createInitialTableState(cfg, 9001);

    for (let h = 0; h < 25; h++) {
      if (h > 0) {
        state = startNewHand(state, 9001 + h * 77);
      }

      const expectedChips = state.totalTableChips;
      let guard = 0;

      while (!state.handOver && state.activeSeatIndex !== null && guard < 200) {
        guard++;
        const seatIdx = state.activeSeatIndex;
        const legal = getLegalActions(state, seatIdx);
        expect(legal.canFold || legal.canCheck || legal.canCall || legal.canBet || legal.canRaise).toBe(true);

        const move = decideBotAction(state, seatIdx);
        state = applyPlayerAction(state, move.action, move.amount);

        // Verify strict chip conservation on every single action
        const sumStacks = state.players.reduce((s, p) => s + p.stack, 0);
        const totalNow = Math.round((sumStacks + state.pot + state.rakeCollected) * 100) / 100;
        expect(totalNow).toBeCloseTo(expectedChips, 1);
      }

      expect(state.handOver).toBe(true);
      expect(state.pot).toBe(0);
      expect(state.payouts.length).toBeGreaterThanOrEqual(1);

      const finalStacks = state.players.reduce((s, p) => s + p.stack, 0);
      expect(finalStacks + state.rakeCollected).toBeCloseTo(expectedChips, 1);
    }
  });

  it('runs Heads-Up and 9-Max tournament (ante) tables cleanly with zero chip leaks', () => {
    for (const tableSize of [2, 9] as const) {
      const cfg = {
        ...DEFAULT_TABLE_CONFIG,
        tableSize,
        gameFormat: 'tournament' as const,
        ante: 0.2,
        rakePct: 0,
      };
      let state = createInitialTableState(cfg, 1234 + tableSize);
      for (let h = 0; h < 8; h++) {
        if (h > 0) state = startNewHand(state, 1234 + tableSize + h * 19);
        const expected = state.totalTableChips;
        let guard = 0;
        while (!state.handOver && state.activeSeatIndex !== null && guard < 250) {
          guard++;
          const move = decideBotAction(state, state.activeSeatIndex);
          state = applyPlayerAction(state, move.action, move.amount);
        }
        expect(state.handOver).toBe(true);
        const sum = state.players.reduce((s, p) => s + p.stack, 0);
        expect(sum).toBeCloseTo(expected, 1);
      }
    }
  });
});

describe('coach EV consistency & live drill generator', () => {
  it('recommends folding weak negative-EV river bluff-catchers against heavy value ranges', () => {
    const evalRes = evaluateSpot({
      street: 'river',
      heroCards: parseCards('7c 6d') as [Card, Card],
      board: parseCards('As Ks Qh 9d 3s'),
      heroPosition: 'BB',
      villainPosition: 'UTG',
      villainArchetype: 'Nit',
      villainRange: parseRangeString('AA, KK, QQ, AK, AQ, KQ, JTs'),
      pot: 40,
      toCall: 20,
      heroStack: 60,
      villainStack: 40,
      bigBlind: 1,
      facingBetCount: 1,
      seed: 101,
    });

    expect(evalRes.bestAction.id).toBe('fold');
    expect(evalRes.stance).toBe('Disciplined Fold');

    const foldGrade = gradeDecision(evalRes, 'fold', 0, 'fold');
    const callGrade = gradeDecision(evalRes, 'call', 20, 'call');
    expect(foldGrade.grade).toBe('S');
    expect(foldGrade.evLossBB).toBe(0);
    expect(['C', 'D']).toContain(callGrade.grade);
    expect(callGrade.evLossBB).toBeGreaterThan(2);
  });

  it('recommends raising/value-pushing the river nuts when facing a bet', () => {
    const evalRes = evaluateSpot({
      street: 'river',
      heroCards: parseCards('As Ks') as [Card, Card],
      board: parseCards('Qs Js Ts 4d 2c'),
      heroPosition: 'BTN',
      villainPosition: 'CO',
      villainArchetype: 'TAG',
      villainRange: parseRangeString('QQ, JJ, TT, KQ, AK, AQ, AJ'),
      pot: 30,
      toCall: 10,
      heroStack: 70,
      villainStack: 60,
      bigBlind: 1,
      facingBetCount: 1,
      seed: 202,
    });

    expect(evalRes.equityPct).toBe(100);
    expect(['raise', 'all_in']).toContain(evalRes.bestAction.id);
    expect(evalRes.bestAction.evBB).toBeGreaterThan(20);
    expect(evalRes.stance).toBe('Value Push');
  });

  it('hydrates all curated drills and generates valid procedural drills across all 3 tracks', () => {
    const curated = getCuratedDrills();
    expect(curated.length).toBeGreaterThanOrEqual(12);
    for (const d of curated) {
      expect(d.evaluation.options.length).toBeGreaterThanOrEqual(2);
      expect(d.evaluation.bestAction.isOptimal).toBe(true);
    }

    const tracks: DrillTrack[] = ['preflop', 'postflop_cbet', 'defense'];
    for (const track of tracks) {
      for (let i = 0; i < 4; i++) {
        const drill = generateProceduralDrill(track, 5000 + i * 37);
        expect(drill.track).toBe(track);
        expect(drill.spot.heroCards).toHaveLength(2);
        const allIds = new Set([
          ...drill.spot.heroCards.map((c) => c.id),
          ...drill.spot.board.map((c) => c.id),
        ]);
        expect(allIds.size).toBe(2 + drill.spot.board.length);
        expect(drill.evaluation.options.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('passes recalibrated postflop benchmark regressions (thin river value, river bluff-catcher call, turn combo draw semi-bluff)', () => {
    const bbDefend = parseRangeString(
      'TT-22,AQs-A2s,KQs-K4s,QJs-Q6s,JTs-J7s,T9s-T7s,98s-96s,87s-85s,76s-75s,65s-64s,54s,AQo-A8o,KQo-K9o,QJo-Q9o,JTo-J9o,T9o'
    );
    const btnOpen = parseRangeString(
      'AA-22,AKs-A2s,KQs-K5s,QJs-Q7s,JTs-J8s,T9s-T8s,98s-97s,87s-86s,76s,65s,54s,AKo-A8o,KQo-K9o,QJo-QTo,JTo'
    );
    const cappedCall = parseRangeString(
      'TT-22,AJs-A8s,KQs-K9s,QJs-Q9s,JTs-J9s,T9s,98s,87s,76s,AJo-ATo,KQo-KJo'
    );

    // R2: Medium 1-pair on river chooses thin 33% or Check, NOT pot-sized over-bet
    const r2 = evaluateSpot({
      street: 'river',
      heroCards: parseCards('Tc 9c') as [Card, Card],
      board: parseCards('Qs 9d 5c 2h 4s'),
      heroPosition: 'BTN',
      villainPosition: 'BB',
      villainRange: bbDefend,
      pot: 14,
      toCall: 0,
      heroStack: 70,
      villainStack: 70,
      bigBlind: 1,
      isInPosition: true,
    });
    expect(['bet_33', 'check']).toContain(r2.bestAction.id);

    // R3: River bluff-catcher with nut flush blocker calls instead of jamming 4x pot
    const r3 = evaluateSpot({
      street: 'river',
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7h 3c 2h'),
      heroPosition: 'BB',
      villainPosition: 'BTN',
      villainRange: btnOpen,
      pot: 29.9,
      toCall: 11.9,
      heroStack: 76,
      villainStack: 64.1,
      bigBlind: 1,
      facingBetCount: 1,
      isInPosition: false,
    });
    expect(r3.bestAction.id).toBe('call');

    // T1: Turn 15-out combo draw bets for semi-bluff rather than checking
    const t1 = evaluateSpot({
      street: 'turn',
      heroCards: parseCards('Qd Jd') as [Card, Card],
      board: parseCards('Kd 9d 4c 8s'),
      heroPosition: 'CO',
      villainPosition: 'BB',
      villainRange: cappedCall,
      pot: 18,
      toCall: 0,
      heroStack: 75,
      villainStack: 75,
      bigBlind: 1,
      isInPosition: true,
    });
    expect(['bet_66', 'bet_100', 'bet_33']).toContain(t1.bestAction.id);
  });
});

describe('b-inary/postflop-solver WebAssembly Discounted-CFR integration', () => {
  it('loads public/solver/postflop_wasm.wasm and solves River Nash Equilibrium accurately', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const {
      buildWasmRequestFromSpot,
      mergeCfrIntoEvaluation,
      runCfrWasmDirect,
    } = await import('../wasmSolver');

    const wasmPath = path.resolve(process.cwd(), 'public/solver/postflop_wasm.wasm');
    expect(fs.existsSync(wasmPath)).toBe(true);
    const wasmBytes = fs.readFileSync(wasmPath);

    const btnOpen = parseRangeString(
      'AA-22,AKs-A2s,KQs-K5s,QJs-Q7s,JTs-J8s,T9s-T8s,98s-97s,87s-86s,76s,65s,54s,AKo-A8o,KQo-K9o,QJo-QTo,JTo'
    );

    // Spot A: River bluff-catcher Ah 9c facing 66% pot bet on Ad Jh 7h 3c 2h
    const spotA = {
      street: 'river' as const,
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7h 3c 2h'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      villainRange: btnOpen,
      pot: 29.9,
      toCall: 11.9,
      heroStack: 76,
      villainStack: 64.1,
      bigBlind: 1,
      facingBetCount: 1,
      isInPosition: false,
    };

    const reqA = buildWasmRequestFromSpot(spotA)!;
    expect(reqA).not.toBeNull();
    const respA = await runCfrWasmDirect(wasmBytes, reqA);
    expect(respA.ok).toBe(true);
    expect(respA.exploitabilityPct).toBeLessThan(0.5);
    const totalFreq = respA.actions.reduce((s, a) => s + a.probPct, 0);
    expect(totalFreq).toBeCloseTo(100, 0);

    const mergedA = mergeCfrIntoEvaluation(evaluateSpot(spotA), respA, spotA);
    expect(mergedA.engineSource).toBe('cfr-wasm');
    expect(mergedA.equityMethod).toBe('cfr');
    expect(['call', 'raise']).toContain(mergedA.bestAction.id);

    // Spot B: River missed 7h 6h air facing 66% pot bet on As Ks Qh 9d 3s -> 100% Fold
    const spotB = {
      street: 'river' as const,
      heroCards: parseCards('7h 6h') as [Card, Card],
      board: parseCards('As Ks Qh 9d 3s'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      villainRange: btnOpen,
      pot: 33.2,
      toCall: 13.2,
      heroStack: 60,
      villainStack: 46.8,
      bigBlind: 1,
      facingBetCount: 1,
      isInPosition: false,
    };
    const respB = await runCfrWasmDirect(wasmBytes, buildWasmRequestFromSpot(spotB)!);
    expect(respB.ok).toBe(true);
    const mergedB = mergeCfrIntoEvaluation(evaluateSpot(spotB), respB, spotB);
    expect(mergedB.bestAction.id).toBe('fold');
    expect(mergedB.bestAction.gtoFreqPct).toBe(100);
  });
});

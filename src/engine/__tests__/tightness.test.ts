import { describe, expect, it } from 'vitest';
import { Card, parseCards, parseRangeString, rangeMatrixToString } from '../cards';
import {
  evaluateSpot,
  inferVillainRange,
  resolveVillainProfile,
} from '../coach';
import {
  buildCoachSpotInputFromTable,
  createInitialTableState,
  decideBotAction,
} from '../game';
import {
  DEFAULT_FACING_OPEN_3BET,
  DEFAULT_FACING_OPEN_CALL,
  DEFAULT_FACING_3BET_4BET,
  DEFAULT_RFI_STRINGS,
  adjustRangeForArchetype,
  deriveProfileFromHUD,
  getRangeStats,
} from '../ranges';
import { DEFAULT_TABLE_CONFIG } from '../rulesConfig';
import {
  buildWasmRequestFromSpot,
  mergeCfrIntoEvaluation,
} from '../wasmSolver';
import { buildHybridSpotKey } from '../../components/useHybridCoach';
import { localizeRangeLabel, localizeSummary } from '../../i18n';

describe('archetype range scaling (context-aware & smooth)', () => {
  it('removes the -0.25 cliff for TAG and protects premiums for Nit', () => {
    const btnRfi = parseRangeString(DEFAULT_RFI_STRINGS.BTN);
    const tagRfi = adjustRangeForArchetype(btnRfi, 'TAG', 'open');
    const nitRfi = adjustRangeForArchetype(btnRfi, 'Nit', 'open');

    // TAG scales non-premiums smoothly (~0.92), NOT down to 0.67
    expect(tagRfi['54s']).toBeCloseTo(0.92, 2);
    expect(tagRfi['AA']).toBe(1);
    expect(tagRfi['KK']).toBe(1);

    // Nit retains all core premiums at full weight while tightening total combos
    for (const h of ['AA', 'KK', 'QQ', 'JJ', 'TT', 'AKs', 'AQs', 'AKo']) {
      expect(nitRfi[h]).toBe(1);
    }
    expect(getRangeStats(nitRfi).combos).toBeLessThan(getRangeStats(tagRfi).combos);
    expect(getRangeStats(tagRfi).combos).toBeLessThan(getRangeStats(btnRfi).combos);
  });

  it('widens Calling Station calling ranges without injecting trash into 3-bet/4-bet ranges', () => {
    const bbCall = parseRangeString(DEFAULT_FACING_OPEN_CALL.BB);
    const bb3Bet = parseRangeString(DEFAULT_FACING_OPEN_3BET.BB);
    const f4Bet = parseRangeString(DEFAULT_FACING_3BET_4BET);

    const stCall = adjustRangeForArchetype(bbCall, 'Calling Station', 'call');
    const st3Bet = adjustRangeForArchetype(bb3Bet, 'Calling Station', 'threeBet');
    const st4Bet = adjustRangeForArchetype(f4Bet, 'Calling Station', 'fourBet');

    expect(getRangeStats(stCall).combos).toBeGreaterThan(getRangeStats(bbCall).combos);
    expect(getRangeStats(st3Bet).combos).toBeLessThanOrEqual(getRangeStats(bb3Bet).combos);
    expect(getRangeStats(st4Bet).combos).toBeLessThanOrEqual(getRangeStats(f4Bet).combos);
    expect(st3Bet['J6s']).toBeUndefined();
    expect(st3Bet['K7o']).toBeUndefined();
    expect(st4Bet['Q4s']).toBeUndefined();
    expect(st4Bet['AA']).toBe(1);
  });

  it('does not flood LAG 4-bet ranges with low suited trash', () => {
    const f4Bet = parseRangeString(DEFAULT_FACING_3BET_4BET);
    const lag4Bet = adjustRangeForArchetype(f4Bet, 'LAG', 'fourBet');
    const baseCombos = getRangeStats(f4Bet).combos;
    const lagCombos = getRangeStats(lag4Bet).combos;

    expect(lagCombos).toBeGreaterThan(baseCombos);
    // Modest widening only (far smaller than adding the full station_wide pool)
    expect(lagCombos - baseCombos).toBeLessThan(60);
    expect(lag4Bet['AA']).toBe(1);
  });
});

describe('preflop bot AI premium-hand protection & range fidelity', () => {
  it('never folds AA or KK across all archetypes (unopened, facing open, facing 3-bet)', () => {
    const archetypes = ['Nit', 'TAG', 'GTO-Balanced', 'LAG', 'Calling Station'] as const;

    for (const arch of archetypes) {
      const cfg = {
        ...DEFAULT_TABLE_CONFIG,
        tableSize: 6 as const,
        botLineup: [arch, arch, arch, arch, arch],
      };

      for (const handStr of ['As Ah', 'Ks Kh']) {
        const cards = parseCards(handStr) as [Card, Card];
        for (let seed = 1; seed <= 40; seed++) {
          const state = createInitialTableState(cfg, seed * 101);
          const seatIdx = 1;
          state.players[seatIdx].holeCards = cards;
          state.players[seatIdx].archetype = arch;

          // Unopened (preflopRaiseCount = 0)
          state.preflopRaiseCount = 0;
          state.currentBet = state.config.bigBlind;
          state.players[seatIdx].currentBet = 0;
          state.activeSeatIndex = seatIdx;
          const actOpen = decideBotAction(state, seatIdx);
          expect(actOpen.action).not.toBe('fold');
          expect(actOpen.action).not.toBe('check');

          // Facing open (preflopRaiseCount = 1)
          state.preflopRaiseCount = 1;
          state.currentBet = 2.5 * state.config.bigBlind;
          const actVsOpen = decideBotAction(state, seatIdx);
          expect(actVsOpen.action).not.toBe('fold');

          // Facing 3-bet (preflopRaiseCount = 2)
          state.preflopRaiseCount = 2;
          state.currentBet = 9 * state.config.bigBlind;
          const actVs3Bet = decideBotAction(state, seatIdx);
          expect(actVs3Bet.action).not.toBe('fold');
        }
      }
    }
  });

  it('does not make Calling Station open-raise 72o from early position', () => {
    const cfg = {
      ...DEFAULT_TABLE_CONFIG,
      tableSize: 6 as const,
      botLineup: ['Calling Station' as const],
    };
    let raises = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const state = createInitialTableState(cfg, seed * 313);
      state.players[1].holeCards = parseCards('7c 2d') as [Card, Card];
      state.players[1].position = 'UTG';
      state.preflopRaiseCount = 0;
      state.currentBet = state.config.bigBlind;
      state.activeSeatIndex = 1;
      const act = decideBotAction(state, 1);
      if (act.action === 'raise' || act.action === 'bet') raises++;
    }
    expect(raises).toBe(0);
  });
});

describe('coach tightening, postflop narrowing & foldToBetBias calibration', () => {
  it('scales foldToBetBias smoothly on small bets instead of flat +0.16 jump for Nit', () => {
    const baseSpot = {
      street: 'flop' as const,
      heroCards: parseCards('As Kd') as [Card, Card],
      board: parseCards('Ah 7d 2c'),
      heroPosition: 'BTN' as const,
      villainPosition: 'BB' as const,
      pot: 10,
      toCall: 0,
      heroStack: 90,
      villainStack: 90,
      bigBlind: 1,
      isInPosition: true,
      isPreflopAggressor: true,
      seed: 77,
    };

    const gtoEval = evaluateSpot({ ...baseSpot, villainArchetype: 'GTO-Balanced' });
    const nitEval = evaluateSpot({ ...baseSpot, villainArchetype: 'Nit' });
    const gto33 = gtoEval.options.find((o) => o.id === 'bet_33')!;
    const nit33 = nitEval.options.find((o) => o.id === 'bet_33')!;
    const foldDelta = nit33.foldEquityPct - gto33.foldEquityPct;

    expect(foldDelta).toBeGreaterThanOrEqual(0);
    // Damped & scaled with bet size — strictly less than the old flat +16% spike
    expect(foldDelta).toBeLessThan(10);
  });

  it('gives Nit a tighter multi-street postflop bluff tail than LAG', () => {
    const baseSpot = {
      street: 'river' as const,
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7s 3c 2d'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      pot: 30,
      toCall: 12,
      heroStack: 70,
      villainStack: 58,
      bigBlind: 1,
      facingBetCount: 1,
      priorStreetAggression: 2,
      isPreflopAggressor: false,
      isInPosition: false,
    };

    const nitRange = inferVillainRange({ ...baseSpot, villainArchetype: 'Nit' });
    const lagRange = inferVillainRange({ ...baseSpot, villainArchetype: 'LAG' });

    expect(getRangeStats(nitRange.range).combos).toBeLessThan(
      getRangeStats(lagRange.range).combos
    );
    // Missed air combo (K4s) should have much lower weight for Nit than LAG
    expect(nitRange.range['K4s'] ?? 0).toBeLessThan(lagRange.range['K4s'] ?? 0);
  });

  it('keeps explicit custom villainRange untouched unless applyArchetypeToCustomRange is true', () => {
    const custom = parseRangeString('QQ, 99, 55, AKs, AQs, KQs, JTs');
    const spot = {
      street: 'river' as const,
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7s 3c 2d'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      villainArchetype: 'Calling Station' as const,
      villainRange: custom,
      villainRangeLabel: 'Custom Test Range',
      pot: 30,
      toCall: 12,
      heroStack: 70,
      villainStack: 58,
      bigBlind: 1,
      facingBetCount: 1,
    };

    const verbatim = inferVillainRange(spot);
    expect(getRangeStats(verbatim.range).combos).toBe(getRangeStats(custom).combos);
    expect(verbatim.label).toBe('Custom Test Range');

    const scaled = inferVillainRange({ ...spot, applyArchetypeToCustomRange: true });
    expect(scaled.label).toContain('Calling Station');
    expect(getRangeStats(scaled.range).combos).not.toBe(getRangeStats(custom).combos);
  });

  it('evaluates all unblocked combos when narrowing (no suit-ordering bias)', () => {
    const baseSpot = {
      street: 'turn' as const,
      heroCards: parseCards('2s 2c') as [Card, Card],
      board: parseCards('Ah Kh 8d 3c'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      villainArchetype: 'GTO-Balanced' as const,
      pot: 20,
      toCall: 10,
      heroStack: 80,
      villainStack: 70,
      bigBlind: 1,
      facingBetCount: 1,
      priorStreetAggression: 1,
      isPreflopAggressor: false,
      isInPosition: false,
    };

    // QJs has 1 nut-ish flush-draw combo (QhJh) and 3 air combos on Ah Kh 8d 3c.
    // Its weight should be strictly above pure-air (0.30) and strictly below pure-draw (0.80).
    const inferred = inferVillainRange(baseSpot);
    expect(inferred.range['QJs']).toBeGreaterThan(0.3);
    expect(inferred.range['QJs']).toBeLessThan(0.8);
  });
});

describe('live HUD profile derivation & CFR parity', () => {
  it('derives tightness from observed HUD without leaking hidden bot archetype labels', () => {
    const emptyHud = {
      handsPlayed: 0,
      vpipHands: 0,
      pfrHands: 0,
      threeBetOpps: 0,
      threeBetHands: 0,
      postflopBetsRaises: 0,
      postflopCalls: 0,
    };
    const atStart = resolveVillainProfile({
      street: 'preflop',
      heroCards: parseCards('As Kd') as [Card, Card],
      board: [],
      heroPosition: 'BTN',
      villainArchetype: 'Nit',
      villainHUD: emptyHud,
      pot: 3,
      toCall: 2,
      heroStack: 99,
      villainStack: 98,
      bigBlind: 1,
    });
    expect(atStart.isObserved).toBe(false);
    expect(atStart.profile.archetype).toBe('GTO-Balanced');

    const nitHud = deriveProfileFromHUD({
      handsPlayed: 30,
      vpipHands: 3,
      pfrHands: 2,
      threeBetOpps: 10,
      threeBetHands: 0,
      postflopBetsRaises: 4,
      postflopCalls: 3,
    });
    expect(nitHud.profile.archetype).toBe('Nit');
    expect(nitHud.profile.rangeTightness).toBeLessThan(0.78);
    expect(nitHud.profile.foldToBetBias).toBeGreaterThan(0.08);
    expect(nitHud.label).toBe('HUD 10/7, 30h');

    const stationHud = deriveProfileFromHUD({
      handsPlayed: 30,
      vpipHands: 18,
      pfrHands: 2,
      threeBetOpps: 10,
      threeBetHands: 0,
      postflopBetsRaises: 2,
      postflopCalls: 16,
    });
    expect(stationHud.profile.archetype).toBe('Calling Station');
    expect(stationHud.profile.rangeTightness).toBeGreaterThan(1.3);
    expect(stationHud.profile.foldToBetBias).toBeLessThan(-0.12);

    // buildCoachSpotInputFromTable attaches villainHUD
    const tableState = createInitialTableState(DEFAULT_TABLE_CONFIG, 42);
    const spot = buildCoachSpotInputFromTable(tableState);
    if (spot) {
      expect(spot.villainHUD).toBeDefined();
    }
  });

  it('aligns WASM CFR villain ranges and labels with coach inferVillainRange', () => {
    const baseSpot = {
      street: 'river' as const,
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7s 3c 2d'),
      heroPosition: 'BB' as const,
      villainPosition: 'BTN' as const,
      pot: 30,
      toCall: 12,
      heroStack: 70,
      villainStack: 58,
      bigBlind: 1,
      facingBetCount: 1,
      preflopRaiseCount: 1,
      priorStreetAggression: 1,
      isPreflopAggressor: false,
      isInPosition: false,
    };

    const nitSpot = { ...baseSpot, villainArchetype: 'Nit' as const };
    const lagSpot = { ...baseSpot, villainArchetype: 'LAG' as const };
    const nitReq = buildWasmRequestFromSpot(nitSpot)!;
    const lagReq = buildWasmRequestFromSpot(lagSpot)!;

    expect(nitReq.ipRange).not.toBe(lagReq.ipRange);
    expect(nitReq.ipRange.length).toBeLessThan(lagReq.ipRange.length);

    // Explicit check that coach range matches CFR range
    const coachNitRange = rangeMatrixToString(inferVillainRange(nitSpot).range).replace(/\s+/g, '');
    expect(nitReq.ipRange).toBe(coachNitRange);

    // Merged evaluation keeps matching label and clarifies non-node-locked Nash assumption
    const baseEval = evaluateSpot(nitSpot);
    const merged = mergeCfrIntoEvaluation(
      baseEval,
      {
        ok: true,
        street: 'river',
        exploitabilityPct: 0.2,
        memMb: 1.1,
        heroEquityPct: 42.5,
        villainCombos: 80,
        actions: [
          { action: 'Fold', kind: 'fold', amountBb: 0, probPct: 100, evBb: 0 },
          { action: 'Call', kind: 'call', amountBb: 12, probPct: 0, evBb: -1.5 },
        ],
      },
      nitSpot
    );
    expect(merged.villainRangeLabel).toBe(inferVillainRange(nitSpot).label);
    expect(merged.summary).toContain('no fold-bias node-lock');
    expect(merged.summary).toContain(merged.villainRangeLabel);

    // Cache key distinguishes HUD stats and priorStreetAggression
    const k1 = buildHybridSpotKey(nitSpot);
    const k2 = buildHybridSpotKey({ ...nitSpot, priorStreetAggression: 2 });
    const k3 = buildHybridSpotKey({
      ...nitSpot,
      villainHUD: {
        handsPlayed: 10,
        vpipHands: 2,
        pfrHands: 1,
        threeBetOpps: 4,
        threeBetHands: 0,
        postflopBetsRaises: 1,
        postflopCalls: 2,
      },
    });
    expect(k1).not.toBe(k2);
    expect(k1).not.toBe(k3);

    // zh-Hant localization supports HUD labels and updated CFR summary
    expect(localizeRangeLabel('BTN Open Range (HUD 18/14, 25h)', 'zh-Hant')).toBe(
      'BTN 開池範圍（實測 18/14・25 手）'
    );
    expect(localizeSummary(merged.summary, 'zh-Hant')).toMatch(/未鎖定棄牌偏差/);
  });
});

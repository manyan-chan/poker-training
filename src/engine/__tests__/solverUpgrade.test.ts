import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Card, parseCards, parseRangeString } from '../cards';
import { evaluateSpot, resolveVillainProfile } from '../coach';
import {
  buildWasmRequestFromSpot,
  getCfrIneligibilityReason,
  mergeCfrIntoEvaluation,
  runCfrWasmDirect,
} from '../wasmSolver';
import { buildHybridSpotKey } from '../../components/useHybridCoach';
import { localizeRationale, localizeSummary } from '../../i18n';

const wasmPath = path.resolve(process.cwd(), 'public/solver/postflop_wasm.wasm');

describe('upgraded WASM CFR solver (node-locking, action-line replay, 3-bet pots, Villain F/C/R%, range summary)', () => {
  it('supports flop, turn, river, 3-bet+ pots, facing raises and hero-already-bet in eligibility check', () => {
    const base = {
      street: 'flop' as const,
      heroCards: parseCards('Ah Qc') as [Card, Card],
      board: parseCards('As Kd 7c'),
      heroPosition: 'BTN' as const,
      villainPosition: 'BB' as const,
      pot: 10,
      toCall: 0,
      heroStack: 90,
      villainStack: 90,
      bigBlind: 1,
      preflopRaiseCount: 2, // 3-bet pot!
    };
    expect(getCfrIneligibilityReason(base)).toBeNull();

    // Facing a raise WITH streetActionLine is eligible
    expect(
      getCfrIneligibilityReason({
        ...base,
        facingBetCount: 2,
        heroCurrentBet: 6,
        toCall: 12,
        streetActionLine: [
          { kind: 'check' },
          { kind: 'bet', amountTenths: 60 },
          { kind: 'raise', amountTenths: 180 },
        ],
      })
    ).toBeNull();

    // Facing a raise WITHOUT streetActionLine falls back cleanly to heuristic
    expect(
      getCfrIneligibilityReason({
        ...base,
        facingBetCount: 2,
        heroCurrentBet: 6,
        toCall: 12,
      })
    ).toBe('Facing a raise (heuristic)');

    // Multiway still falls back cleanly to heuristic
    expect(getCfrIneligibilityReason({ ...base, playersInPot: 3 })).toBe(
      'Multiway pot (heuristic)'
    );
  });

  it('runs real two-pass node-locked Exploit mode via public/solver/postflop_wasm.wasm', async () => {
    expect(fs.existsSync(wasmPath)).toBe(true);
    const wasmBytes = fs.readFileSync(wasmPath);

    const oopRange = parseRangeString('TT-22,AQs-A2s,KQs-K9s,QJs-Q9s,JTs,T9s,AQo-A9o,KQo');
    const spotBase = {
      street: 'river' as const,
      heroCards: parseCards('6c 5d') as [Card, Card],
      board: parseCards('As Ks Qh 9d 3s'),
      heroPosition: 'BTN' as const,
      villainPosition: 'BB' as const,
      villainArchetype: 'Nit' as const,
      villainRange: oopRange,
      pot: 18,
      toCall: 0,
      heroStack: 60,
      villainStack: 60,
      bigBlind: 1,
      isInPosition: true,
      isPreflopAggressor: true,
      rakePct: 0,
      rakeCapBB: 0,
    };

    const gtoSpot = { ...spotBase, solveMode: 'gto' as const };
    const expSpot = {
      ...spotBase,
      solveMode: 'exploit' as const,
      exploitOverride: { lockFoldPct: 85 },
    };

    // Profile resolution honors explicit solveMode: 'gto'
    expect(resolveVillainProfile(gtoSpot).profile.archetype).toBe('GTO-Balanced');
    expect(resolveVillainProfile(expSpot).profile.archetype).toBe('Nit');

    const gtoReq = buildWasmRequestFromSpot(gtoSpot, {
      maxIterations: 160,
      includeRangeSummary: true,
    })!;
    const expReq = buildWasmRequestFromSpot(expSpot, {
      maxIterations: 160,
      includeRangeSummary: true,
    })!;

    const gtoResp = await runCfrWasmDirect(wasmBytes, gtoReq);
    const expResp = await runCfrWasmDirect(wasmBytes, expReq);

    expect(gtoResp.ok).toBe(true);
    expect(expResp.ok).toBe(true);
    expect(expResp.solveMode).toBe('exploit');
    expect(expResp.lockedNodeCount ?? 0).toBeGreaterThanOrEqual(1);
    expect(gtoResp.rangeSummary?.length ?? 0).toBeGreaterThanOrEqual(10);

    // Villain fold% on bets is exact card-removal-aware solver math (~100% total)
    const gtoBet = gtoResp.actions.find((a) => a.kind === 'bet')!;
    expect(gtoBet.villainFoldPct).toBeDefined();
    expect(
      (gtoBet.villainFoldPct ?? 0) +
        (gtoBet.villainCallPct ?? 0) +
        (gtoBet.villainRaisePct ?? 0)
    ).toBeCloseTo(100, 0);

    const expBestBet = expResp.actions
      .filter((a) => a.kind === 'bet' || a.kind === 'all_in')
      .reduce((best, curr) => (curr.evBb > best.evBb ? curr : best));
    expect(expBestBet.villainFoldPct ?? 0).toBeGreaterThan(60);
    expect(expBestBet.evBb).toBeGreaterThan(5);

    const mergedExp = mergeCfrIntoEvaluation(evaluateSpot(expSpot), expResp, expSpot);
    expect(mergedExp.solveMode).toBe('exploit');
    expect(mergedExp.lockedNodeCount ?? 0).toBeGreaterThanOrEqual(1);
    expect(mergedExp.rangeStrategy?.length ?? 0).toBeGreaterThanOrEqual(10);
    expect(mergedExp.heroEqr ?? 0).toBeGreaterThanOrEqual(0);
    expect(mergedExp.bestAction.foldEquityPct).toBeGreaterThan(60);

    // Summary & rationale localize cleanly in Traditional Chinese
    expect(localizeSummary(mergedExp.summary, 'zh-Hant')).toMatch(/剝削最佳回應/);
    expect(localizeRationale(mergedExp.bestAction.rationale, 'zh-Hant')).toMatch(/對手棄牌/);
  });

  it('replays facing-raise actionLine and solves 3-bet pots directly inside WASM binary', async () => {
    const wasmBytes = fs.readFileSync(wasmPath);

    // 3-bet pot, OOP checks, IP bets 12 BB into 18 BB, OOP raises to 30 BB, IP faces raise
    const raiseSpot = {
      street: 'river' as const,
      heroCards: parseCards('Ah 9c') as [Card, Card],
      board: parseCards('Ad Jh 7h 3c 2h'),
      heroPosition: 'BTN' as const,
      villainPosition: 'BB' as const,
      pot: 60, // 18 start + 12 IP bet + 30 OOP raise
      toCall: 18, // IP must call 18 more to match 30
      heroCurrentBet: 12,
      heroStack: 48, // 60 start - 12 committed
      villainStack: 30, // 60 start - 30 committed
      bigBlind: 1,
      facingBetCount: 2,
      preflopRaiseCount: 2,
      isInPosition: true,
      isPreflopAggressor: true,
      streetActionLine: [
        { kind: 'check' as const },
        { kind: 'bet' as const, amountTenths: 120 },
        { kind: 'raise' as const, amountTenths: 300 },
      ],
    };

    const req = buildWasmRequestFromSpot(raiseSpot, { maxIterations: 120 })!;
    expect(req).not.toBeNull();
    // Reconstructed start-of-street pot should be 60 - 12 - 30 = 18 BB = 180 tenths
    expect(req.startingPotTenths).toBe(180);
    // Reconstructed start-of-street eff stack should be min(48+12, 30+30) = 60 BB = 600 tenths
    expect(req.effectiveStackTenths).toBe(600);

    const resp = await runCfrWasmDirect(wasmBytes, req);
    expect(resp.ok).toBe(true);
    expect(resp.actions.some((a) => a.kind === 'fold')).toBe(true);
    expect(resp.actions.some((a) => a.kind === 'call')).toBe(true);
  });

  it('distinguishes solveMode, exploitOverride, and streetActionLine in hybrid cache key', () => {
    const base = {
      street: 'river' as const,
      heroCards: parseCards('As Kd') as [Card, Card],
      board: parseCards('Ah 7d 2c 9s 3h'),
      heroPosition: 'BTN' as const,
      villainPosition: 'BB' as const,
      pot: 20,
      toCall: 0,
      heroStack: 80,
      villainStack: 80,
      bigBlind: 1,
    };
    const kGto = buildHybridSpotKey({ ...base, solveMode: 'gto' });
    const kExp = buildHybridSpotKey({ ...base, solveMode: 'exploit' });
    const kLock = buildHybridSpotKey({
      ...base,
      solveMode: 'exploit',
      exploitOverride: { lockFoldPct: 75 },
    });
    const kLine = buildHybridSpotKey({
      ...base,
      solveMode: 'gto',
      streetActionLine: [{ kind: 'check' }],
    });
    expect(new Set([kGto, kExp, kLock, kLine]).size).toBe(4);
  });
});

describe('preflop equity realization upgrade (suitedness, connectedness, stack depth)', () => {
  it('gives suited connectors IP higher call EV than disconnected offsuit trash OOP', () => {
    const common = {
      street: 'preflop' as const,
      board: [],
      villainPosition: 'CO' as const,
      pot: 4,
      toCall: 2.5,
      heroStack: 100,
      villainStack: 100,
      bigBlind: 1,
      facingBetCount: 1,
      seed: 42,
    };

    const ipSuited = evaluateSpot({
      ...common,
      heroCards: parseCards('8s 7s') as [Card, Card],
      heroPosition: 'BTN',
      isInPosition: true,
    });
    const oopOffsuit = evaluateSpot({
      ...common,
      heroCards: parseCards('8s 3d') as [Card, Card],
      heroPosition: 'BB',
      isInPosition: false,
    });

    const ipCall = ipSuited.options.find((o) => o.id === 'call')!.evBB;
    const oopCall = oopOffsuit.options.find((o) => o.id === 'call')!.evBB;
    expect(ipCall).toBeGreaterThan(oopCall);
  });
});

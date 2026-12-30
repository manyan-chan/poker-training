import { parseRangeString, rangeMatrixToString } from './cards';
import {
  CoachActionId,
  CoachActionOption,
  CoachEvaluation,
  CoachSpotInput,
  GameActionKind,
  RangeClassStrategy,
  SolveMode,
  StreetActionLineItem,
  TacticalStance,
  evaluateSpot,
  inferVillainRange,
  resolveVillainProfile,
} from './coach';
import {
  DEFAULT_RFI_STRINGS,
  SANDBOX_RANGE_PRESETS,
  getFacingOpenRanges,
  getFacingThreeBetRanges,
  getRFIRange,
} from './ranges';

export interface WasmExploitParams {
  foldBias?: number;
  bluffFreqScale?: number;
  aggressionScale?: number;
  lockFoldPct?: number;
}

export interface WasmSolveRequest {
  street: 'river' | 'turn' | 'flop';
  oopRange: string;
  ipRange: string;
  flop: string;
  turn: string | null;
  river: string | null;
  startingPotTenths: number;
  effectiveStackTenths: number;
  heroIsIp: boolean;
  heroHand: string;
  facingBetTenths: number;
  actionLine?: StreetActionLineItem[];
  rakeRate?: number;
  rakeCapTenths?: number;
  maxIterations?: number;
  targetExploitabilityPct?: number;
  solveMode?: SolveMode;
  exploitParams?: WasmExploitParams;
  includeRangeSummary?: boolean;
}

export interface WasmSolverAction {
  action: string;
  kind: GameActionKind;
  amountBb: number;
  probPct: number;
  evBb: number;
  gtoProbPct?: number;
  villainFoldPct?: number;
  villainCallPct?: number;
  villainRaisePct?: number;
}

export interface WasmSolveResponse {
  ok: boolean;
  error?: string | null;
  street: string;
  solveMode?: SolveMode;
  exploitabilityPct: number;
  memMb: number;
  heroEquityPct: number;
  heroEqr?: number;
  villainCombos: number;
  lockedNodeCount?: number;
  baselineGtoEvBb?: number;
  exploitGainBb?: number;
  gtoBestKind?: string;
  gtoBestAmountBb?: number;
  actions: WasmSolverAction[];
  rangeSummary?: RangeClassStrategy[];
  elapsedMs?: number;
}

interface RawWasmExports {
  memory: WebAssembly.Memory;
  alloc(len: number): number;
  dealloc(ptr: number, len: number): void;
  solve_spot(ptr: number, len: number): number;
  get_result_ptr(): number;
  get_result_len(): number;
}

function sanitizeRangeForPostflopSolver(raw: string): string {
  // postflop-solver requires descending ranges (e.g. "99-22", not "22-99") and no duplicate hands.
  // Round-tripping through parseRangeString -> rangeMatrixToString guarantees canonical descending syntax.
  const matrix = parseRangeString(raw);
  const canonical = rangeMatrixToString(matrix);
  return canonical.replace(/\s+/g, '').replace(/;+/g, ',');
}

const DEFAULT_OOP_RANGE = sanitizeRangeForPostflopSolver(
  SANDBOX_RANGE_PRESETS.find((p) => p.id === 'bb_defend')?.rangeString ??
    'TT-22,AQs-A2s,KQs-K4s,QJs-Q6s,JTs-J7s,T9s-T7s,98s-96s,87s-85s,76s,65s,54s,AQo-A8o,KQo-K9o,QJo-QTo,JTo'
);

const DEFAULT_IP_RANGE = sanitizeRangeForPostflopSolver(DEFAULT_RFI_STRINGS.BTN);
const VALID_CARD_CODE_RE = /^[2-9TJQKA][shdc]$/;

/**
 * Checks whether a spot is supported by the HU postflop WASM CFR solver
 * (River, Turn, and Flop; SRP and 3-bet+ pots; facing bets and raises via actionLine replay).
 */
export function getCfrIneligibilityReason(spot: CoachSpotInput): string | null {
  if (spot.street === 'preflop') {
    return 'Preflop spot (heuristic)';
  }
  if (spot.street === 'flop' && spot.board.length !== 3) {
    return 'Incomplete flop board';
  }
  if (spot.street === 'turn' && spot.board.length !== 4) {
    return 'Incomplete turn board';
  }
  if (spot.street === 'river' && spot.board.length !== 5) {
    return 'Incomplete river board';
  }
  if ((spot.playersInPot ?? 2) > 2) {
    return 'Multiway pot (heuristic)';
  }
  const hasActionLine = Boolean(spot.streetActionLine && spot.streetActionLine.length > 0);
  const facing = spot.facingBetCount ?? (spot.toCall > 0 ? 1 : 0);
  if (facing > 1 && !hasActionLine) {
    return 'Facing a raise (heuristic)';
  }
  if ((spot.heroCurrentBet ?? 0) > 0.001 && !hasActionLine) {
    return 'Hero already bet this street (heuristic)';
  }
  if (spot.heroStack <= 0.01 || spot.villainStack + spot.toCall <= 0.01) {
    return 'No effective stack remaining';
  }

  const allCodes = [
    spot.heroCards[0]?.code,
    spot.heroCards[1]?.code,
    ...spot.board.map((c) => c?.code),
  ];
  if (allCodes.some((code) => !code || !VALID_CARD_CODE_RE.test(code))) {
    return 'Invalid card notation';
  }
  if (new Set(allCodes).size !== allCodes.length) {
    return 'Duplicate card detected';
  }

  return null;
}

export function buildWasmRequestFromSpot(
  spot: CoachSpotInput,
  options?: {
    maxIterations?: number;
    targetExploitabilityPct?: number;
    includeRangeSummary?: boolean;
  }
): WasmSolveRequest | null {
  if (getCfrIneligibilityReason(spot) !== null) {
    return null;
  }

  const bb = Math.max(0.01, spot.bigBlind);
  const heroCurrentBB = Math.max(0, (spot.heroCurrentBet ?? 0) / bb);
  const rawFacingBB = Math.max(0, spot.toCall / bb);
  const totalPotBB = Math.max(1, spot.pot / bb);
  const hasActionLine = Boolean(spot.streetActionLine && spot.streetActionLine.length > 0);

  // Reconstruct true start-of-street pot and effective stack when replaying current-street actions
  const villainCurrentBB = heroCurrentBB + rawFacingBB;
  const startingPotBB = Math.max(
    1,
    hasActionLine
      ? totalPotBB - heroCurrentBB - villainCurrentBB
      : rawFacingBB > 0
      ? totalPotBB - rawFacingBB
      : totalPotBB
  );
  const effStackBB = Math.max(
    1,
    hasActionLine
      ? Math.min(spot.heroStack / bb + heroCurrentBB, spot.villainStack / bb + villainCurrentBB)
      : Math.min(spot.heroStack / bb, spot.villainStack / bb + rawFacingBB)
  );
  const facingBetBB = Math.min(rawFacingBB, effStackBB);

  const heroIsIp =
    spot.isInPosition ??
    (['BTN', 'CO'].includes(spot.heroPosition) && spot.villainPosition !== 'BTN');

  const isHU = Boolean(spot.isHeadsUp);
  const pfRaises = spot.preflopRaiseCount ?? 1;
  const { range: inferredVillainRange } = inferVillainRange(spot);
  const { profile: resolvedProfile } = resolveVillainProfile(spot);

  // Use the exact same inferred, archetype/HUD-adjusted, and postflop-narrowed range as coach.ts
  // (explicit spot.villainRange is preserved verbatim unless applyArchetypeToCustomRange is set).
  const villainRangeStr = sanitizeRangeForPostflopSolver(
    rangeMatrixToString(inferredVillainRange)
  );

  let heroRangeStr: string;
  if (pfRaises >= 2) {
    if (spot.isPreflopAggressor === true) {
      const threeBet = getFacingOpenRanges(spot.heroPosition, spot.customOverrides).threeBet;
      heroRangeStr =
        sanitizeRangeForPostflopSolver(rangeMatrixToString(threeBet)) || DEFAULT_IP_RANGE;
    } else {
      const call3 = getFacingThreeBetRanges(spot.customOverrides).call;
      heroRangeStr =
        sanitizeRangeForPostflopSolver(rangeMatrixToString(call3)) || DEFAULT_OOP_RANGE;
    }
  } else if (spot.isPreflopAggressor === true) {
    heroRangeStr = sanitizeRangeForPostflopSolver(
      rangeMatrixToString(getRFIRange(spot.heroPosition, 100, spot.customOverrides, isHU))
    );
  } else if (spot.isPreflopAggressor === false) {
    const heroCallDefend = getFacingOpenRanges(spot.heroPosition, spot.customOverrides).call;
    heroRangeStr =
      sanitizeRangeForPostflopSolver(rangeMatrixToString(heroCallDefend)) || DEFAULT_OOP_RANGE;
  } else {
    heroRangeStr = sanitizeRangeForPostflopSolver(
      heroIsIp
        ? rangeMatrixToString(getRFIRange(spot.heroPosition, 100, spot.customOverrides, isHU))
        : DEFAULT_OOP_RANGE
    );
  }

  const flop = `${spot.board[0].code}${spot.board[1].code}${spot.board[2].code}`;
  const turn = spot.street === 'flop' ? null : spot.board[3].code;
  const river = spot.street === 'river' ? spot.board[4].code : null;
  const heroHand = `${spot.heroCards[0].code}${spot.heroCards[1].code}`;

  const rakeRate =
    spot.rakePct && Number.isFinite(spot.rakePct) && spot.rakePct > 0
      ? Number(Math.min(0.15, spot.rakePct / 100).toFixed(4))
      : 0;
  const rakeCapTenths =
    rakeRate > 0 && spot.rakeCapBB && Number.isFinite(spot.rakeCapBB) && spot.rakeCapBB > 0
      ? Math.round(spot.rakeCapBB * 10)
      : 0;

  const solveMode: SolveMode =
    spot.solveMode ??
    (spot.exploitOverride?.lockFoldPct !== undefined ? 'exploit' : 'gto');

  let exploitParams: WasmExploitParams | undefined;
  if (solveMode === 'exploit') {
    const dampFold =
      resolvedProfile.rangeTightness < 0.98 && resolvedProfile.foldToBetBias > 0 ? 0.7 : 1.0;
    exploitParams = {
      foldBias: Number((resolvedProfile.foldToBetBias * dampFold).toFixed(3)),
      bluffFreqScale:
        spot.exploitOverride?.bluffFreqScale ??
        Number(Math.max(0.2, Math.min(2.0, resolvedProfile.bluffFreq / 0.28)).toFixed(2)),
      aggressionScale:
        spot.exploitOverride?.aggressionScale ??
        Number(Math.max(0.4, Math.min(1.6, resolvedProfile.cbetFreq / 0.62)).toFixed(2)),
      lockFoldPct: spot.exploitOverride?.lockFoldPct,
    };
  }

  const defaultIters =
    spot.street === 'river' ? 280 : spot.street === 'turn' ? 60 : 22;
  const defaultTarget =
    spot.street === 'river' ? 0.25 : spot.street === 'turn' ? 0.9 : 2.5;

  return {
    street: spot.street as 'river' | 'turn' | 'flop',
    oopRange: heroIsIp ? villainRangeStr || DEFAULT_OOP_RANGE : heroRangeStr || DEFAULT_OOP_RANGE,
    ipRange: heroIsIp ? heroRangeStr || DEFAULT_IP_RANGE : villainRangeStr || DEFAULT_IP_RANGE,
    flop,
    turn,
    river,
    startingPotTenths: Math.max(10, Math.round(startingPotBB * 10)),
    effectiveStackTenths: Math.max(10, Math.round(effStackBB * 10)),
    heroIsIp,
    heroHand,
    facingBetTenths: Math.max(0, Math.round(facingBetBB * 10)),
    actionLine: hasActionLine ? spot.streetActionLine : undefined,
    rakeRate,
    rakeCapTenths,
    maxIterations: options?.maxIterations ?? defaultIters,
    targetExploitabilityPct: options?.targetExploitabilityPct ?? defaultTarget,
    solveMode,
    exploitParams,
    includeRangeSummary: options?.includeRangeSummary ?? false,
  };
}

function mapCfrActionToOption(
  act: WasmSolverAction,
  potBeforeBetBB: number,
  bb: number,
  heroCurrentBet: number,
  betIdx: number,
  isExploitMode: boolean
): CoachActionOption {
  let id: CoachActionId;
  let label: string;
  let shortLabel: string;
  let amountChips = 0;

  switch (act.kind) {
    case 'fold':
      id = 'fold';
      label = 'Fold';
      shortLabel = 'Fold';
      break;
    case 'check':
      id = 'check';
      label = 'Check';
      shortLabel = 'Check';
      break;
    case 'call':
      id = 'call';
      label = `Call ${act.amountBb.toFixed(1)} BB`;
      shortLabel = 'Call';
      amountChips = Number((act.amountBb * bb).toFixed(2));
      break;
    case 'raise':
      id = 'raise';
      label = `Raise to ${act.amountBb.toFixed(1)} BB`;
      shortLabel = 'Raise';
      amountChips = Number((heroCurrentBet + act.amountBb * bb).toFixed(2));
      break;
    case 'all_in':
      id = 'all_in';
      label = `All-In (${act.amountBb.toFixed(1)} BB)`;
      shortLabel = 'All-In';
      amountChips = Number((heroCurrentBet + act.amountBb * bb).toFixed(2));
      break;
    default: {
      const pct = Math.round((act.amountBb / Math.max(0.5, potBeforeBetBB)) * 100);
      id = betIdx === 0 && pct <= 48 ? 'bet_33' : pct <= 82 ? 'bet_66' : 'bet_100';
      label = `Bet ${pct}% Pot (${act.amountBb.toFixed(1)} BB)`;
      shortLabel = `Bet ${pct}%`;
      amountChips = Number((heroCurrentBet + act.amountBb * bb).toFixed(2));
      break;
    }
  }

  const modeTag = isExploitMode ? 'exploitative node-locked CFR' : 'HU CFR';
  const freqNote =
    act.probPct >= 85
      ? `Primary solver line (${act.probPct.toFixed(0)}% in ${modeTag}).`
      : act.probPct >= 15
      ? `Mixed solver line (${act.probPct.toFixed(0)}% — near-indifferent EV).`
      : act.probPct > 0
      ? `Low-frequency solver mix (${act.probPct.toFixed(0)}%).`
      : `0% frequency in ${modeTag} tree.`;

  const respNote =
    act.villainFoldPct !== undefined && act.villainCallPct !== undefined
      ? ` Villain folds ${Math.round(act.villainFoldPct)}%, calls ${Math.round(act.villainCallPct)}%${
          (act.villainRaisePct ?? 0) >= 1 ? `, raises ${Math.round(act.villainRaisePct ?? 0)}%` : ''
        }.`
      : '';

  return {
    id,
    label,
    shortLabel,
    gameAction: act.kind,
    amountChips,
    amountBB: Number(act.amountBb.toFixed(1)),
    evBB: Number(act.evBb.toFixed(2)),
    evLossBB: 0,
    isOptimal: false,
    gtoFreqPct: Number(act.probPct.toFixed(1)),
    gtoBaselineFreqPct: act.gtoProbPct !== undefined ? Number(act.gtoProbPct.toFixed(1)) : undefined,
    villainFoldPct: act.villainFoldPct,
    villainCallPct: act.villainCallPct,
    villainRaisePct: act.villainRaisePct,
    foldEquityPct: act.villainFoldPct !== undefined ? Math.round(act.villainFoldPct) : 0,
    equityWhenCalledPct: 0,
    rationale: `${freqNote}${respNote}`,
  };
}

function pickCfrStance(best: CoachActionOption, equityPct: number): TacticalStance {
  if (best.id === 'fold') return 'Disciplined Fold';
  if (best.id === 'check' || best.id === 'call') {
    return equityPct >= 58 && best.id === 'call' ? 'Balanced Play' : 'Cautious / Pot Control';
  }
  return equityPct >= 62 ? 'Value Push' : 'Balanced Play';
}

/**
 * Merges a Discounted-CFR WASM solve result into our CoachEvaluation structure,
 * preserving board texture, draw outs, blockers, pot odds, SPR, and MDF.
 */
export function mergeCfrIntoEvaluation(
  baseEval: CoachEvaluation,
  cfr: WasmSolveResponse,
  spot: CoachSpotInput
): CoachEvaluation {
  const bb = Math.max(0.01, spot.bigBlind);
  const heroCurrentBet = spot.heroCurrentBet ?? 0;
  const potBeforeBetBB = Math.max(
    1,
    (spot.toCall > 0 ? spot.pot - spot.toCall : spot.pot) / bb
  );
  const isExploitMode = cfr.solveMode === 'exploit' && (cfr.lockedNodeCount ?? 0) > 0;

  let betCounter = 0;
  const mapped: CoachActionOption[] = cfr.actions.map((act) => {
    const opt = mapCfrActionToOption(
      act,
      potBeforeBetBB,
      bb,
      heroCurrentBet,
      betCounter,
      isExploitMode
    );
    if (act.kind === 'bet') betCounter++;
    return opt;
  });

  // Ensure unique IDs if multiple bet sizes map to same bucket
  const seenIds = new Set<string>();
  const fallbackIds: CoachActionId[] = ['bet_33', 'bet_66', 'bet_100', 'raise', 'all_in'];
  for (const opt of mapped) {
    if (seenIds.has(opt.id)) {
      const alt = fallbackIds.find((f) => !seenIds.has(f));
      if (alt) opt.id = alt;
    }
    seenIds.add(opt.id);
  }

  // Sort by highest EV descending (breaking ties by highest solver frequency)
  mapped.sort((a, b) =>
    Math.abs(b.evBB - a.evBB) > 0.02
      ? b.evBB - a.evBB
      : (b.gtoFreqPct ?? 0) - (a.gtoFreqPct ?? 0)
  );

  const bestEV = mapped[0]?.evBB ?? 0;
  for (let i = 0; i < mapped.length; i++) {
    const loss = Math.max(0, bestEV - mapped[i].evBB);
    mapped[i].evLossBB = Number(loss.toFixed(2));
    mapped[i].isOptimal = i === 0 || loss <= 0.05 || (mapped[i].gtoFreqPct ?? 0) >= 35;
  }

  const bestAction = mapped[0] ?? baseEval.bestAction;
  const stance = pickCfrStance(bestAction, cfr.heroEquityPct);
  const mixSummary = mapped
    .filter((o) => (o.gtoFreqPct ?? 0) >= 10)
    .map((o) => `${o.shortLabel} ${Math.round(o.gtoFreqPct ?? 0)}%`)
    .join(' / ');

  const { label: syncedVillainLabel } = inferVillainRange(spot);
  const { profile: resolvedProfile } = resolveVillainProfile(spot);
  const modeNote = isExploitMode
    ? ` — Exploitative Best Response (${cfr.lockedNodeCount} locked nodes${
        (cfr.exploitGainBb ?? 0) > 0.02 ? `, +${cfr.exploitGainBb?.toFixed(2)} BB vs GTO` : ''
      })`
    : Math.abs(resolvedProfile.foldToBetBias) >= 0.04
    ? ' — Nash vs range, no fold-bias node-lock'
    : '';

  return {
    ...baseEval,
    engineSource: 'cfr-wasm',
    solveMode: isExploitMode ? 'exploit' : 'gto',
    exploitabilityPct: cfr.exploitabilityPct,
    solveTimeMs: cfr.elapsedMs,
    heroEqr: cfr.heroEqr,
    lockedNodeCount: cfr.lockedNodeCount,
    baselineGtoEvBB: cfr.baselineGtoEvBb,
    exploitGainBB: cfr.exploitGainBb,
    gtoBestKind: cfr.gtoBestKind,
    rangeStrategy: cfr.rangeSummary,
    stance,
    equityPct: cfr.heroEquityPct,
    equityMethod: 'cfr',
    villainRangeLabel: syncedVillainLabel,
    villainCombos: cfr.villainCombos,
    options: mapped,
    bestAction,
    summary: `Solver-Approximated CFR (${cfr.exploitabilityPct.toFixed(2)}% expl${modeNote}): ${mixSummary || bestAction.label} — leads at ${bestAction.evBB >= 0 ? '+' : ''}${bestAction.evBB.toFixed(2)} BB EV (${cfr.heroEquityPct.toFixed(1)}% equity vs ${syncedVillainLabel}).`,
  };
}

// ============================================================================
// Direct Synchronous WASM Execution (for Node.js / Vitest & River fallback)
// ============================================================================

let nodeWasmExports: RawWasmExports | null = null;

export async function runCfrWasmDirect(
  wasmBytes: Uint8Array | ArrayBuffer,
  req: WasmSolveRequest
): Promise<WasmSolveResponse> {
  if (!nodeWasmExports) {
    const buf =
      wasmBytes instanceof Uint8Array
        ? (wasmBytes.buffer.slice(
            wasmBytes.byteOffset,
            wasmBytes.byteOffset + wasmBytes.byteLength
          ) as ArrayBuffer)
        : wasmBytes;
    const { instance } = await WebAssembly.instantiate(buf);
    nodeWasmExports = instance.exports as unknown as RawWasmExports;
  }

  const exp = nodeWasmExports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const payload = enc.encode(JSON.stringify(req));
  const t0 = performance.now();

  const inPtr = exp.alloc(payload.length);
  let outLen = 0;
  try {
    new Uint8Array(exp.memory.buffer, inPtr, payload.length).set(payload);
    outLen = exp.solve_spot(inPtr, payload.length);
  } catch (err) {
    // On a WASM trap (panic="abort"), discard the instance so leaked allocations do not accumulate
    nodeWasmExports = null;
    throw err;
  } finally {
    if (nodeWasmExports === exp) {
      try {
        exp.dealloc(inPtr, payload.length);
      } catch {
        nodeWasmExports = null;
      }
    }
  }

  const outPtr = exp.get_result_ptr();
  const actualLen = outLen > 0 ? outLen : exp.get_result_len();
  const outBytes = new Uint8Array(exp.memory.buffer, outPtr, actualLen);
  const parsed = JSON.parse(dec.decode(outBytes)) as WasmSolveResponse;
  parsed.elapsedMs = Number((performance.now() - t0).toFixed(1));
  return parsed;
}

// ============================================================================
// Browser Web Worker Client (Inline Blob Worker + Timeout + Cancellation) + LRU Cache
// ============================================================================

interface PendingEntry {
  resolve: (res: WasmSolveResponse) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

let workerInstance: Worker | null = null;
let workerUnsupported = false;
let workerHasWasm = false;
let browserWasmBytesPromise: Promise<ArrayBuffer> | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<number, PendingEntry>();
const solveCache = new Map<string, WasmSolveResponse>();
const MAX_CACHE_ENTRIES = 32;

const INLINE_WORKER_SOURCE = `
let cachedExports = null;
let initPromise = null;
const enc = new TextEncoder();
const dec = new TextDecoder();
self.onmessage = async (ev) => {
  const { id, wasmBytes, payloadJson } = ev.data;
  try {
    if (!cachedExports) {
      if (!initPromise) {
        if (!wasmBytes) throw new Error('WASM bytes not provided');
        initPromise = WebAssembly.instantiate(wasmBytes)
          .then(({ instance }) => {
            cachedExports = instance.exports;
            return cachedExports;
          })
          .catch((err) => {
            initPromise = null;
            throw err;
          });
      }
      await initPromise;
    }
    const exp = cachedExports;
    const t0 = performance.now();
    const input = enc.encode(payloadJson);
    const inPtr = exp.alloc(input.length);
    let outLen = 0;
    try {
      new Uint8Array(exp.memory.buffer, inPtr, input.length).set(input);
      outLen = exp.solve_spot(inPtr, input.length);
    } catch (trapErr) {
      cachedExports = null;
      initPromise = null;
      self.postMessage({
        id,
        ok: false,
        trapped: true,
        error: trapErr && trapErr.message ? trapErr.message : String(trapErr),
      });
      return;
    } finally {
      if (cachedExports === exp) {
        try { exp.dealloc(inPtr, input.length); } catch (_) { cachedExports = null; initPromise = null; }
      }
    }
    const outPtr = exp.get_result_ptr();
    const len = outLen > 0 ? outLen : exp.get_result_len();
    const out = new Uint8Array(exp.memory.buffer, outPtr, len);
    const resultJson = dec.decode(out);
    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    self.postMessage({ id, ok: true, wasmReady: true, resultJson, elapsedMs });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
`;

export function getBrowserWasmUrl(): string {
  const base =
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  if (typeof window !== 'undefined') {
    return new URL(`${normalizedBase}solver/postflop_wasm.wasm`, window.location.href).href;
  }
  return `${normalizedBase}solver/postflop_wasm.wasm`;
}

function fetchBrowserWasmBytes(): Promise<ArrayBuffer> {
  if (!browserWasmBytesPromise) {
    const wasmUrl = getBrowserWasmUrl();
    browserWasmBytesPromise = fetch(wasmUrl)
      .then((r) => {
        if (!r.ok) {
          browserWasmBytesPromise = null;
          throw new Error(`Failed to fetch WASM (${r.status})`);
        }
        return r.arrayBuffer();
      })
      .catch((err) => {
        browserWasmBytesPromise = null;
        throw err;
      });
  }
  return browserWasmBytesPromise;
}

function terminateWorker(reason: string): void {
  if (workerInstance) {
    try {
      workerInstance.terminate();
    } catch {
      // Ignore termination errors
    }
    workerInstance = null;
  }
  workerHasWasm = false;
  for (const [id, entry] of pendingRequests.entries()) {
    clearTimeout(entry.timer);
    entry.reject(new Error(reason));
    pendingRequests.delete(id);
  }
}

/**
 * Cancels any in-flight CFR solve by terminating the Web Worker immediately
 * so stale solves never block the worker queue.
 */
export function cancelPendingCfrSolves(): void {
  if (pendingRequests.size > 0 || workerInstance) {
    terminateWorker('CFR solve cancelled');
  }
}

function getOrCreateWorker(): Worker | null {
  if (workerUnsupported || typeof Worker === 'undefined' || typeof Blob === 'undefined') {
    return null;
  }
  if (workerInstance) return workerInstance;

  try {
    const blob = new Blob([INLINE_WORKER_SOURCE], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    URL.revokeObjectURL(blobUrl);
    workerHasWasm = false;

    worker.onmessage = (
      ev: MessageEvent<{
        id: number;
        ok: boolean;
        wasmReady?: boolean;
        trapped?: boolean;
        resultJson?: string;
        elapsedMs?: number;
        error?: string;
      }>
    ) => {
      const entry = pendingRequests.get(ev.data.id);
      if (ev.data.wasmReady) {
        workerHasWasm = true;
      }
      if (ev.data.trapped) {
        // Recreate worker cleanly after any WASM trap
        terminateWorker(ev.data.error ?? 'WASM solver trapped');
        return;
      }
      if (!entry) return;
      clearTimeout(entry.timer);
      pendingRequests.delete(ev.data.id);

      if (!ev.data.ok || !ev.data.resultJson) {
        entry.reject(new Error(ev.data.error ?? 'WASM worker failed'));
        return;
      }
      try {
        const parsed = JSON.parse(ev.data.resultJson) as WasmSolveResponse;
        parsed.elapsedMs = ev.data.elapsedMs;
        entry.resolve(parsed);
      } catch (e) {
        entry.reject(e instanceof Error ? e : new Error('Failed to parse WASM response'));
      }
    };

    worker.onerror = (err) => {
      console.warn('[CFR-WASM] Worker error, resetting worker:', err.message);
      terminateWorker(err.message || 'WASM worker crashed');
    };

    workerInstance = worker;
    return workerInstance;
  } catch (err) {
    console.warn('[CFR-WASM] Unable to spawn worker:', err);
    workerUnsupported = true;
    return null;
  }
}

async function runBrowserDirectWasm(req: WasmSolveRequest): Promise<WasmSolveResponse> {
  // Never block the browser main thread with a multi-second turn/flop solve
  if (req.street === 'turn' || req.street === 'flop') {
    throw new Error(
      `${req.street} CFR solving requires a Web Worker and will not run on the main thread`
    );
  }
  const bytes = await fetchBrowserWasmBytes();
  // Yield a macrotask so UI loading indicators paint before running synchronous WASM
  await new Promise((r) => setTimeout(r, 16));
  return runCfrWasmDirect(bytes, req);
}

/**
 * Solves an eligible River, Turn, or Flop spot asynchronously using b-inary/postflop-solver WASM
 * inside a non-blocking Web Worker (with cancellation & timeouts), returning a
 * solver-approximated CoachEvaluation (or two-pass node-locked Exploitative Best Response).
 */
export async function solveSpotWithCfrWasm(
  spot: CoachSpotInput,
  baseEvaluation?: CoachEvaluation,
  options?: {
    maxIterations?: number;
    targetExploitabilityPct?: number;
    timeoutMs?: number;
    includeRangeSummary?: boolean;
  }
): Promise<CoachEvaluation | null> {
  const req = buildWasmRequestFromSpot(spot, options);
  if (!req) return null;

  const cacheKey = JSON.stringify(req);
  const cached = solveCache.get(cacheKey);
  const base = baseEvaluation ?? evaluateSpot(spot);
  if (cached && cached.ok) {
    return mergeCfrIntoEvaluation(base, cached, spot);
  }

  // Cancel any stale in-flight solve so it cannot block the worker queue
  if (pendingRequests.size > 0) {
    terminateWorker('Superseded by newer spot');
  }

  let resp: WasmSolveResponse | null = null;
  const worker = getOrCreateWorker();
  const timeoutMs =
    options?.timeoutMs ??
    (req.street === 'river' ? 6000 : req.street === 'turn' ? 14000 : 25000);

  if (worker) {
    try {
      const id = nextRequestId++;
      const payloadJson = JSON.stringify(req);
      let transferBuf: ArrayBuffer | undefined;
      if (!workerHasWasm) {
        const masterBytes = await fetchBrowserWasmBytes();
        transferBuf = masterBytes.slice(0);
      }
      resp = await new Promise<WasmSolveResponse>((resolve, reject) => {
        const timer = setTimeout(() => {
          terminateWorker(`CFR ${req.street} solve timed out after ${timeoutMs}ms`);
        }, timeoutMs);
        pendingRequests.set(id, { resolve, reject, timer });
        if (transferBuf) {
          worker.postMessage({ id, wasmBytes: transferBuf, payloadJson }, [transferBuf]);
        } else {
          worker.postMessage({ id, payloadJson });
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('cancelled') || msg.includes('Superseded')) {
        return null;
      }
      // Never fall back to main-thread solving for Turn spots or timeouts
      if (req.street === 'turn' || msg.includes('timed out')) {
        console.warn('[CFR-WASM] Worker solve did not complete:', msg);
        return null;
      }
      console.warn('[CFR-WASM] Worker river solve failed, trying direct WASM fallback:', msg);
      try {
        resp = await runBrowserDirectWasm(req);
      } catch {
        return null;
      }
    }
  } else if (typeof fetch !== 'undefined' && req.street === 'river') {
    try {
      resp = await runBrowserDirectWasm(req);
    } catch {
      return null;
    }
  }

  if (!resp || !resp.ok || resp.actions.length === 0) {
    if (resp?.error) {
      console.warn('[CFR-WASM] Solver returned error:', resp.error);
    }
    return null;
  }

  // Update LRU cache
  if (solveCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = solveCache.keys().next().value;
    if (firstKey) solveCache.delete(firstKey);
  }
  solveCache.set(cacheKey, resp);

  return mergeCfrIntoEvaluation(base, resp, spot);
}

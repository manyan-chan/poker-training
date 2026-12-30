import { rangeMatrixToString } from './cards';
import {
  CoachActionId,
  CoachActionOption,
  CoachEvaluation,
  CoachSpotInput,
  GameActionKind,
  TacticalStance,
  evaluateSpot,
} from './coach';
import {
  DEFAULT_RFI_STRINGS,
  SANDBOX_RANGE_PRESETS,
  getRFIRange,
} from './ranges';

export interface WasmSolveRequest {
  street: 'river' | 'turn';
  oopRange: string;
  ipRange: string;
  flop: string;
  turn: string;
  river: string | null;
  startingPotTenths: number;
  effectiveStackTenths: number;
  heroIsIp: boolean;
  heroHand: string;
  facingBetTenths: number;
  rakeRate?: number;
  rakeCapTenths?: number;
  maxIterations?: number;
  targetExploitabilityPct?: number;
}

export interface WasmSolverAction {
  action: string;
  kind: GameActionKind;
  amountBb: number;
  probPct: number;
  evBb: number;
}

export interface WasmSolveResponse {
  ok: boolean;
  error?: string | null;
  street: string;
  exploitabilityPct: number;
  memMb: number;
  heroEquityPct: number;
  villainCombos: number;
  actions: WasmSolverAction[];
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

const DEFAULT_OOP_RANGE =
  SANDBOX_RANGE_PRESETS.find((p) => p.id === 'bb_defend')?.rangeString ??
  'TT-22,AQs-A2s,KQs-K4s,QJs-Q6s,JTs-J7s,T9s-T7s,98s-96s,87s-85s,76s,65s,54s,AQo-A8o,KQo-K9o,QJo-QTo,JTo';

const DEFAULT_IP_RANGE = DEFAULT_RFI_STRINGS.BTN;

function sanitizeRangeForPostflopSolver(raw: string): string {
  // postflop-solver accepts comma-separated syntax like "AA-22,AKs-A2s,KQo:0.5"
  return raw.replace(/\s+/g, '').replace(/;+/g, ',');
}

export function buildWasmRequestFromSpot(
  spot: CoachSpotInput,
  options?: { maxIterations?: number; targetExploitabilityPct?: number }
): WasmSolveRequest | null {
  if ((spot.street !== 'river' && spot.street !== 'turn') || spot.board.length < 4) {
    return null;
  }
  if (spot.street === 'river' && spot.board.length < 5) return null;

  const bb = Math.max(0.01, spot.bigBlind);
  const toCallBB = Math.max(0, spot.toCall / bb);
  const totalPotBB = Math.max(1, spot.pot / bb);
  const startingPotBB = Math.max(1, toCallBB > 0 ? totalPotBB - toCallBB : totalPotBB);
  const effStackBB = Math.max(
    1,
    Math.min(spot.heroStack / bb, spot.villainStack / bb + toCallBB)
  );

  const heroIsIp =
    spot.isInPosition ??
    (['BTN', 'CO'].includes(spot.heroPosition) && spot.villainPosition !== 'BTN');

  const villainRangeStr =
    spot.villainRange && Object.keys(spot.villainRange).length > 0
      ? sanitizeRangeForPostflopSolver(rangeMatrixToString(spot.villainRange))
      : sanitizeRangeForPostflopSolver(
          heroIsIp
            ? DEFAULT_OOP_RANGE
            : rangeMatrixToString(getRFIRange(spot.villainPosition ?? 'BTN', 100))
        );

  const heroRangeStr = sanitizeRangeForPostflopSolver(
    heroIsIp
      ? rangeMatrixToString(getRFIRange(spot.heroPosition, 100))
      : DEFAULT_OOP_RANGE
  );

  const flop = `${spot.board[0].code}${spot.board[1].code}${spot.board[2].code}`;
  const turn = spot.board[3].code;
  const river = spot.street === 'river' ? spot.board[4].code : null;
  const heroHand = `${spot.heroCards[0].code}${spot.heroCards[1].code}`;

  return {
    street: spot.street,
    oopRange: heroIsIp ? villainRangeStr || DEFAULT_OOP_RANGE : heroRangeStr || DEFAULT_OOP_RANGE,
    ipRange: heroIsIp ? heroRangeStr || DEFAULT_IP_RANGE : villainRangeStr || DEFAULT_IP_RANGE,
    flop,
    turn,
    river,
    startingPotTenths: Math.max(10, Math.round(startingPotBB * 10)),
    effectiveStackTenths: Math.max(10, Math.round(effStackBB * 10)),
    heroIsIp,
    heroHand,
    facingBetTenths: Math.max(0, Math.round(toCallBB * 10)),
    maxIterations: options?.maxIterations ?? (spot.street === 'river' ? 260 : 100),
    targetExploitabilityPct:
      options?.targetExploitabilityPct ?? (spot.street === 'river' ? 0.3 : 0.6),
  };
}

function mapCfrActionToOption(
  act: WasmSolverAction,
  potBeforeBetBB: number,
  bb: number,
  heroCurrentBet: number,
  betIdx: number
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

  const freqNote =
    act.probPct >= 85
      ? `Pure CFR Nash line (${act.probPct.toFixed(0)}% frequency).`
      : act.probPct >= 15
      ? `Mixed CFR Nash strategy (${act.probPct.toFixed(0)}% frequency — near-indifferent EV).`
      : act.probPct > 0
      ? `Low-frequency CFR mix (${act.probPct.toFixed(0)}%).`
      : `0% frequency in Discounted-CFR Nash equilibrium.`;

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
    foldEquityPct: 0,
    equityWhenCalledPct: 0,
    rationale: freqNote,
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

  let betCounter = 0;
  const mapped: CoachActionOption[] = cfr.actions.map((act) => {
    const opt = mapCfrActionToOption(act, potBeforeBetBB, bb, heroCurrentBet, betCounter);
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

  // Sort by highest EV descending (breaking ties by highest Nash frequency)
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

  return {
    ...baseEval,
    engineSource: 'cfr-wasm',
    exploitabilityPct: cfr.exploitabilityPct,
    solveTimeMs: cfr.elapsedMs,
    stance,
    equityPct: cfr.heroEquityPct,
    equityMethod: 'cfr',
    villainCombos: cfr.villainCombos,
    options: mapped,
    bestAction,
    summary: `Discounted-CFR GTO (${cfr.exploitabilityPct.toFixed(2)}% expl): ${mixSummary || bestAction.label} — leads at ${bestAction.evBB >= 0 ? '+' : ''}${bestAction.evBB.toFixed(2)} BB EV (${cfr.heroEquityPct.toFixed(1)}% equity vs Villain's range at this node).`,
  };
}

// ============================================================================
// Direct Synchronous WASM Execution (for Node.js / Vitest unit testing)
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

  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const payload = enc.encode(JSON.stringify(req));
  const t0 = performance.now();

  const inPtr = nodeWasmExports.alloc(payload.length);
  new Uint8Array(nodeWasmExports.memory.buffer, inPtr, payload.length).set(payload);

  const outLen = nodeWasmExports.solve_spot(inPtr, payload.length);
  nodeWasmExports.dealloc(inPtr, payload.length);

  const outPtr = nodeWasmExports.get_result_ptr();
  const actualLen = outLen > 0 ? outLen : nodeWasmExports.get_result_len();
  const outBytes = new Uint8Array(nodeWasmExports.memory.buffer, outPtr, actualLen);
  const parsed = JSON.parse(dec.decode(outBytes)) as WasmSolveResponse;
  parsed.elapsedMs = Number((performance.now() - t0).toFixed(1));
  return parsed;
}

// ============================================================================
// Browser Web Worker Client (Inline Blob Worker + Direct WASM Fallback) + LRU Cache
// ============================================================================

let workerInstance: Worker | null = null;
let workerDisabled = false;
let browserWasmBytesPromise: Promise<ArrayBuffer> | null = null;
let nextRequestId = 1;
const pendingRequests = new Map<
  number,
  { resolve: (res: WasmSolveResponse) => void; reject: (err: Error) => void }
>();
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
        initPromise = WebAssembly.instantiate(wasmBytes).then(({ instance }) => {
          cachedExports = instance.exports;
          return cachedExports;
        });
      }
      await initPromise;
    }
    const exp = cachedExports;
    const t0 = performance.now();
    const input = enc.encode(payloadJson);
    const inPtr = exp.alloc(input.length);
    new Uint8Array(exp.memory.buffer, inPtr, input.length).set(input);
    const outLen = exp.solve_spot(inPtr, input.length);
    exp.dealloc(inPtr, input.length);
    const outPtr = exp.get_result_ptr();
    const len = outLen > 0 ? outLen : exp.get_result_len();
    const out = new Uint8Array(exp.memory.buffer, outPtr, len);
    const resultJson = dec.decode(out);
    const elapsedMs = Number((performance.now() - t0).toFixed(1));
    self.postMessage({ id, ok: true, resultJson, elapsedMs });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
`;

let workerHasWasm = false;

function getBrowserWasmUrl(): string {
  // Respects Vite base: './' so it works cleanly on GitHub Pages subpaths & custom domains
  if (typeof window !== 'undefined') {
    return new URL('./solver/postflop_wasm.wasm', window.location.href).href;
  }
  return './solver/postflop_wasm.wasm';
}

function fetchBrowserWasmBytes(): Promise<ArrayBuffer> {
  if (!browserWasmBytesPromise) {
    const wasmUrl = getBrowserWasmUrl();
    browserWasmBytesPromise = fetch(wasmUrl).then((r) => {
      if (!r.ok) {
        browserWasmBytesPromise = null;
        throw new Error(`Failed to fetch WASM (${r.status})`);
      }
      return r.arrayBuffer();
    });
  }
  return browserWasmBytesPromise;
}

function getOrCreateWorker(): Worker | null {
  if (workerDisabled || typeof Worker === 'undefined' || typeof Blob === 'undefined') {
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
        resultJson?: string;
        elapsedMs?: number;
        error?: string;
      }>
    ) => {
      const entry = pendingRequests.get(ev.data.id);
      if (!entry) return;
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
      console.warn('[CFR-WASM] Worker error, falling back to direct browser WASM:', err.message);
      workerDisabled = true;
      workerHasWasm = false;
      for (const [id, entry] of pendingRequests.entries()) {
        entry.reject(new Error(err.message || 'WASM worker crashed'));
        pendingRequests.delete(id);
      }
      workerInstance = null;
    };

    workerInstance = worker;
    return workerInstance;
  } catch (err) {
    console.warn('[CFR-WASM] Unable to spawn worker, using direct WASM:', err);
    workerDisabled = true;
    return null;
  }
}

async function runBrowserDirectWasm(req: WasmSolveRequest): Promise<WasmSolveResponse> {
  const bytes = await fetchBrowserWasmBytes();
  // Yield a macrotask so UI loading indicators paint before running synchronous WASM
  await new Promise((r) => setTimeout(r, 16));
  return runCfrWasmDirect(bytes, req);
}

/**
 * Solves a River or Turn spot asynchronously using b-inary/postflop-solver WASM
 * inside a non-blocking Web Worker (with same-origin WASM fetch & automatic fallback),
 * returning an upgraded CoachEvaluation.
 */
export async function solveSpotWithCfrWasm(
  spot: CoachSpotInput,
  baseEvaluation?: CoachEvaluation,
  options?: { maxIterations?: number; targetExploitabilityPct?: number }
): Promise<CoachEvaluation | null> {
  const req = buildWasmRequestFromSpot(spot, options);
  if (!req) return null;

  const cacheKey = JSON.stringify(req);
  const cached = solveCache.get(cacheKey);
  const base = baseEvaluation ?? evaluateSpot(spot);
  if (cached && cached.ok) {
    return mergeCfrIntoEvaluation(base, cached, spot);
  }

  let resp: WasmSolveResponse | null = null;
  const worker = getOrCreateWorker();

  if (worker) {
    try {
      const id = nextRequestId++;
      const payloadJson = JSON.stringify(req);
      let transferBuf: ArrayBuffer | undefined;
      if (!workerHasWasm) {
        const masterBytes = await fetchBrowserWasmBytes();
        transferBuf = masterBytes.slice(0);
        workerHasWasm = true;
      }
      resp = await new Promise<WasmSolveResponse>((resolve, reject) => {
        pendingRequests.set(id, { resolve, reject });
        if (transferBuf) {
          worker.postMessage({ id, wasmBytes: transferBuf, payloadJson }, [transferBuf]);
        } else {
          worker.postMessage({ id, payloadJson });
        }
      });
    } catch (err) {
      console.warn('[CFR-WASM] Worker solve failed, trying direct WASM fallback:', err);
      resp = await runBrowserDirectWasm(req);
    }
  } else if (typeof fetch !== 'undefined') {
    resp = await runBrowserDirectWasm(req);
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

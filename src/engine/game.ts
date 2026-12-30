import {
  Card,
  SeededRNG,
  createDeck,
  handClassFromCards,
  parseRangeString,
} from './cards';
import {
  CoachEvaluation,
  DecisionGrade,
  GameActionKind,
  SkillCategory,
  Street,
  computeAccuracyScore,
  evaluateSpot,
  gradeDecision,
} from './coach';
import {
  calculatePotOdds,
  classifyBoardTexture,
} from './equity';
import {
  HandCategory,
  analyzeDraws,
  evaluateHand,
} from './handEvaluator';
import {
  BOT_PROFILES,
  BotArchetype,
  PREMIUM_CORE_HANDS,
  Position,
  SANDBOX_RANGE_PRESETS,
  SessionHUDStats,
  ULTRA_PREMIUM_HANDS,
  adjustRangeForArchetype,
  createEmptyHUD,
  getFacingOpenRanges,
  getFacingThreeBetRanges,
  getPositionsForTableSize,
  getRFIRange,
} from './ranges';
import { TableConfig } from './rulesConfig';

export interface PlayerSeat {
  seatIndex: number;
  id: string;
  name: string;
  isHero: boolean;
  archetype: BotArchetype | 'Hero';
  position: Position;
  stack: number;
  startingHandStack: number;
  holeCards: [Card, Card] | null;
  currentBet: number;
  totalCommitted: number;
  folded: boolean;
  allIn: boolean;
  hasActedThisStreet: boolean;
  lastActionLabel: string | null;
  lastActionKind: GameActionKind | 'blind' | 'ante' | null;
  hud: SessionHUDStats;
  /** Internal per-hand HUD tracking flags */
  _vpipFlag: boolean;
  _pfrFlag: boolean;
  _threeBetOppFlag: boolean;
  _threeBetFlag: boolean;
}

export interface ActionLogEntry {
  street: Street;
  seatIndex: number;
  playerName: string;
  position: Position;
  action: GameActionKind | 'blind' | 'ante';
  amount: number;
  label: string;
}

export interface SidePot {
  amount: number;
  eligibleSeatIndices: number[];
}

export interface PotPayout {
  seatIndex: number;
  playerName: string;
  position: Position;
  amountWon: number;
  handLabel: string;
  holeCards: [Card, Card] | null;
}

export interface HeroDecisionRecord {
  id: string;
  street: Street;
  heroCards: [Card, Card];
  board: Card[];
  pot: number;
  toCall: number;
  heroStack: number;
  heroPosition: Position;
  villainPosition: Position;
  villainArchetype: BotArchetype;
  actionHistory: ActionLogEntry[];
  heroActionKind: GameActionKind;
  heroActionLabel: string;
  heroAmountBB: number;
  evaluation: CoachEvaluation;
  engineSource: 'heuristic-ts' | 'cfr-wasm';
  evLossBB: number;
  grade: DecisionGrade;
  skillCategory: SkillCategory;
}

export interface HandReplayRecord {
  id: string;
  handNumber: number;
  timestamp: number;
  heroPosition: Position;
  heroCards: [Card, Card];
  finalBoard: Card[];
  bigBlind: number;
  netResultChips: number;
  netResultBB: number;
  potTotal: number;
  accuracyScore: number;
  totalEvLossBB: number;
  decisions: HeroDecisionRecord[];
  payouts: PotPayout[];
  actionLog: ActionLogEntry[];
}

export interface LegalActions {
  canFold: boolean;
  canCheck: boolean;
  canCall: boolean;
  callAmount: number;
  canBet: boolean;
  canRaise: boolean;
  minBetOrRaiseTo: number;
  maxBetOrRaiseTo: number;
  canAllIn: boolean;
}

export interface TableState {
  handNumber: number;
  config: TableConfig;
  dealerIndex: number;
  street: Street | 'showdown';
  /** True only when a real flop street was entered with active postflop play ("no flop, no drop") */
  flopDealt: boolean;
  deck: Card[];
  board: Card[];
  pot: number;
  rakeCollected: number;
  currentBet: number;
  lastFullRaiseSize: number;
  /** Minimum bet level that must be exceeded before an already-acted player is reopened */
  lastFullRaiseBet: number;
  activeSeatIndex: number | null;
  preflopAggressorIndex: number | null;
  preflopRaiseCount: number;
  streetBetCount: number;
  players: PlayerSeat[];
  actionLog: ActionLogEntry[];
  heroDecisions: HeroDecisionRecord[];
  sidePots: SidePot[];
  payouts: PotPayout[];
  handOver: boolean;
  /** Initial chips sum across all players for strict chip conservation verification */
  totalTableChips: number;
  rngSeed: number;
}

export const REPLAY_STORAGE_KEY = 'nlhe_trainer_replays_v1';
export const MAX_ARCHIVED_REPLAYS = 20;

const BOT_NAMES = [
  'Viktor',
  'Elena',
  'Marcus',
  'Sora',
  'Dante',
  'Nadia',
  'Kieran',
  'Chloe',
];

function roundChips(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createInitialTableState(
  config: TableConfig,
  seed: number = Date.now()
): TableState {
  const positions = getPositionsForTableSize(config.tableSize);
  const startChips = roundChips(config.startingStackBB * config.bigBlind);
  const players: PlayerSeat[] = [];

  for (let i = 0; i < config.tableSize; i++) {
    const isHero = i === 0;
    const archetype: BotArchetype | 'Hero' = isHero
      ? 'Hero'
      : config.botLineup[(i - 1) % config.botLineup.length] ?? 'GTO-Balanced';

    players.push({
      seatIndex: i,
      id: isHero ? 'hero' : `bot-${i}`,
      name: isHero ? 'Hero (You)' : BOT_NAMES[(i - 1) % BOT_NAMES.length],
      isHero,
      archetype,
      position: positions[i],
      stack: startChips,
      startingHandStack: startChips,
      holeCards: null,
      currentBet: 0,
      totalCommitted: 0,
      folded: false,
      allIn: false,
      hasActedThisStreet: false,
      lastActionLabel: null,
      lastActionKind: null,
      hud: createEmptyHUD(),
      _vpipFlag: false,
      _pfrFlag: false,
      _threeBetOppFlag: false,
      _threeBetFlag: false,
    });
  }

  return startNewHand(
    {
      handNumber: 0,
      config,
      dealerIndex: config.tableSize - 1, // First hand rotates dealer to seat 0 (Hero BTN) or seat 1
      street: 'preflop',
      flopDealt: false,
      deck: [],
      board: [],
      pot: 0,
      rakeCollected: 0,
      currentBet: 0,
      lastFullRaiseSize: config.bigBlind,
      lastFullRaiseBet: 0,
      activeSeatIndex: null,
      preflopAggressorIndex: null,
      preflopRaiseCount: 0,
      streetBetCount: 0,
      players,
      actionLog: [],
      heroDecisions: [],
      sidePots: [],
      payouts: [],
      handOver: true,
      totalTableChips: roundChips(startChips * config.tableSize),
      rngSeed: seed,
    },
    seed
  );
}

/**
 * Starts a fresh hand: rotates dealer button, tops up busted cash-game stacks,
 * posts antes/blinds, deals hole cards, and sets first-to-act preflop.
 */
export function startNewHand(prev: TableState, seedOverride?: number): TableState {
  const config = prev.config;
  const n = config.tableSize;
  const handNumber = prev.handNumber + 1;
  const dealerIndex = (prev.dealerIndex + 1) % n;
  const positions = getPositionsForTableSize(n);
  const startChips = roundChips(config.startingStackBB * config.bigBlind);

  const nextSeed = seedOverride ?? ((prev.rngSeed * 1664525 + 1013904223) >>> 0);
  const rng = new SeededRNG(nextSeed);
  const deck = rng.shuffle(createDeck());

  // Assign positions clockwise from dealerIndex
  const players: PlayerSeat[] = prev.players.map((p, idx) => {
    const relPos = (idx - dealerIndex + n) % n;
    // Auto-rebuy busted or low stacks (< 5 BB) so training flow never deadlocks
    const toppedStack = p.stack < config.bigBlind * 5 ? startChips : roundChips(p.stack);
    return {
      ...p,
      position: positions[relPos],
      stack: toppedStack,
      startingHandStack: toppedStack,
      holeCards: null,
      currentBet: 0,
      totalCommitted: 0,
      folded: false,
      allIn: false,
      hasActedThisStreet: false,
      lastActionLabel: null,
      lastActionKind: null,
      _vpipFlag: false,
      _pfrFlag: false,
      _threeBetOppFlag: false,
      _threeBetFlag: false,
    };
  });

  const totalTableChips = roundChips(players.reduce((s, p) => s + p.stack, 0));
  const actionLog: ActionLogEntry[] = [];
  let pot = 0;

  const postForced = (seatIdx: number, amount: number, kind: 'ante' | 'blind', labelPrefix: string) => {
    const p = players[seatIdx];
    const paid = roundChips(Math.min(p.stack, amount));
    if (paid <= 0) return;
    p.stack = roundChips(p.stack - paid);
    p.totalCommitted = roundChips(p.totalCommitted + paid);
    if (kind === 'blind') {
      p.currentBet = roundChips(p.currentBet + paid);
    }
    pot = roundChips(pot + paid);
    if (p.stack <= 0) p.allIn = true;
    p.lastActionKind = kind;
    p.lastActionLabel = `${labelPrefix} ${formatChips(paid, config.bigBlind)}`;
    actionLog.push({
      street: 'preflop',
      seatIndex: seatIdx,
      playerName: p.name,
      position: p.position,
      action: kind,
      amount: paid,
      label: p.lastActionLabel,
    });
  };

  // Post antes (if tournament or ante > 0)
  if (config.ante > 0) {
    for (let i = 0; i < n; i++) {
      postForced(i, config.ante, 'ante', 'Ante');
    }
  }

  // Heads-Up: Dealer posts SB, other player posts BB. 3+: dealer+1 is SB, dealer+2 is BB.
  const sbIndex = n === 2 ? dealerIndex : (dealerIndex + 1) % n;
  const bbIndex = n === 2 ? (dealerIndex + 1) % n : (dealerIndex + 2) % n;

  postForced(sbIndex, config.smallBlind, 'blind', 'SB');
  postForced(bbIndex, config.bigBlind, 'blind', 'BB');

  // Deal 2 hole cards to each player
  let deckCursor = 0;
  for (let i = 0; i < n; i++) {
    players[i].holeCards = [deck[deckCursor++], deck[deckCursor++]];
  }
  const remainingDeck = deck.slice(deckCursor);

  const currentBet = Math.max(players[sbIndex].currentBet, players[bbIndex].currentBet);
  const firstToAct = n === 2 ? sbIndex : (bbIndex + 1) % n;

  const state: TableState = {
    handNumber,
    config,
    dealerIndex,
    street: 'preflop',
    flopDealt: false,
    deck: remainingDeck,
    board: [],
    pot,
    rakeCollected: 0,
    currentBet,
    lastFullRaiseSize: config.bigBlind,
    lastFullRaiseBet: currentBet,
    activeSeatIndex: null,
    preflopAggressorIndex: null,
    preflopRaiseCount: 0,
    streetBetCount: 0,
    players,
    actionLog,
    heroDecisions: [],
    sidePots: [],
    payouts: [],
    handOver: false,
    totalTableChips,
    rngSeed: nextSeed,
  };

  const nextAct = findNextActionableSeat(state, firstToAct, true);
  if (nextAct === null) {
    return runOutToShowdown(state);
  }
  state.activeSeatIndex = nextAct;
  return state;
}

function formatChips(amount: number, bb: number): string {
  const inBB = amount / Math.max(0.01, bb);
  return `${inBB % 1 === 0 ? inBB.toFixed(0) : inBB.toFixed(1)} BB`;
}

export function getLegalActions(state: TableState, seatIndex: number): LegalActions {
  const p = state.players[seatIndex];
  if (!p || p.folded || p.allIn || state.handOver) {
    return {
      canFold: false,
      canCheck: false,
      canCall: false,
      callAmount: 0,
      canBet: false,
      canRaise: false,
      minBetOrRaiseTo: 0,
      maxBetOrRaiseTo: 0,
      canAllIn: false,
    };
  }

  const toCall = roundChips(Math.max(0, state.currentBet - p.currentBet));
  const callAmount = roundChips(Math.min(toCall, p.stack));
  const maxBetOrRaiseTo = roundChips(p.currentBet + p.stack);
  const canCheck = toCall <= 0;
  const canFold = toCall > 0;
  const canCall = toCall > 0 && p.stack > 0;

  // Check if raising is reopened (standard NLHE short all-in rule)
  const facingUnreopenedShortAllIn =
    p.hasActedThisStreet && state.currentBet > state.lastFullRaiseBet;

  const minRaiseTarget =
    state.currentBet === 0
      ? state.config.bigBlind
      : roundChips(state.currentBet + state.lastFullRaiseSize);

  const canBet = state.currentBet === 0 && p.stack > 0;
  const canRaise =
    state.currentBet > 0 &&
    !facingUnreopenedShortAllIn &&
    maxBetOrRaiseTo > state.currentBet + 0.001 &&
    p.stack > callAmount + 0.001;

  const minBetOrRaiseTo = roundChips(Math.min(maxBetOrRaiseTo, minRaiseTarget));

  return {
    canFold,
    canCheck,
    canCall,
    callAmount,
    canBet,
    canRaise,
    minBetOrRaiseTo,
    maxBetOrRaiseTo,
    canAllIn: p.stack > 0 && (canBet || canRaise || (canCall && p.stack <= toCall)),
  };
}

function getActiveContenders(players: readonly PlayerSeat[]): PlayerSeat[] {
  return players.filter((p) => !p.folded);
}

function findNextActionableSeat(
  state: TableState,
  startIdx: number,
  inclusive: boolean
): number | null {
  const n = state.players.length;
  for (let offset = inclusive ? 0 : 1; offset <= n; offset++) {
    const idx = (startIdx + offset) % n;
    const p = state.players[idx];
    if (p.folded || p.allIn) continue;
    const needsToCall = p.currentBet < state.currentBet - 0.001;
    if (!p.hasActedThisStreet || needsToCall) {
      return idx;
    }
  }
  return null;
}

/**
 * Builds a raw CoachSpotInput from the current table state for the Hero seat.
 */
export function buildCoachSpotInputFromTable(state: TableState): import('./coach').CoachSpotInput | null {
  if (state.handOver || state.street === 'showdown') return null;
  const hero = state.players.find((p) => p.isHero);
  if (!hero || hero.folded || !hero.holeCards) return null;

  const contenders = state.players.filter((p) => !p.folded && !p.isHero);
  let villain = contenders.find((p) => p.seatIndex === state.preflopAggressorIndex);
  if (!villain) {
    villain = contenders.reduce<PlayerSeat | undefined>(
      (best, curr) =>
        !best || curr.totalCommitted > best.totalCommitted ? curr : best,
      undefined
    );
  }
  if (!villain) return null;

  const legal = getLegalActions(state, hero.seatIndex);
  const heroRel = (hero.seatIndex - state.dealerIndex + state.players.length) % state.players.length;
  const vilRel = (villain.seatIndex - state.dealerIndex + state.players.length) % state.players.length;
  const postflopOrder = (rel: number) => (rel === 0 ? state.players.length : rel);
  const isInPosition = postflopOrder(heroRel) > postflopOrder(vilRel);

  const facingBetCount =
    state.street === 'preflop' ? state.preflopRaiseCount : state.streetBetCount;

  // Count villain postflop bets/raises on prior streets for range narrowing
  const priorStreetAggression = state.actionLog.filter(
    (entry) =>
      entry.seatIndex === villain!.seatIndex &&
      entry.street !== 'preflop' &&
      entry.street !== state.street &&
      (entry.action === 'bet' || entry.action === 'raise' || entry.action === 'all_in')
  ).length;

  // Capture exact current-street postflop action history for HU CFR replay (facing raises & hero already bet)
  const streetActionLine: import('./coach').StreetActionLineItem[] | undefined =
    state.street !== 'preflop' && contenders.length === 1
      ? state.actionLog
          .filter(
            (e) =>
              e.street === state.street &&
              (e.seatIndex === hero.seatIndex || e.seatIndex === villain!.seatIndex) &&
              (e.action === 'check' ||
                e.action === 'bet' ||
                e.action === 'raise' ||
                e.action === 'all_in' ||
                e.action === 'call')
          )
          .map((e) => ({
            kind: e.action as 'check' | 'bet' | 'raise' | 'all_in' | 'call',
            amountTenths:
              e.amount > 0 ? Math.round((e.amount / Math.max(0.01, state.config.bigBlind)) * 10) : undefined,
          }))
      : undefined;

  return {
    street: state.street,
    heroCards: hero.holeCards,
    board: state.board,
    heroPosition: hero.position,
    villainPosition: villain.position,
    villainArchetype: villain.archetype === 'Hero' ? 'GTO-Balanced' : villain.archetype,
    villainHUD: { ...villain.hud },
    pot: state.pot,
    toCall: legal.callAmount,
    heroStack: hero.stack,
    villainStack: villain.stack,
    bigBlind: state.config.bigBlind,
    minRaiseTo: legal.minBetOrRaiseTo,
    heroCurrentBet: hero.currentBet,
    facingBetCount,
    preflopRaiseCount: state.preflopRaiseCount,
    priorStreetAggression,
    streetActionLine,
    isPreflopAggressor: state.preflopAggressorIndex === hero.seatIndex,
    isInPosition,
    playersInPot: contenders.length + 1,
    isHeadsUp: state.config.tableSize === 2,
    rakePct: state.config.gameFormat === 'cash' ? state.config.rakePct : 0,
    rakeCapBB: state.config.gameFormat === 'cash' ? state.config.rakeCapBB : 0,
    customOverrides: state.config.customRangeStrings,
    seed: (state.rngSeed + state.handNumber * 31 + state.actionLog.length * 7) >>> 0,
  };
}

/**
 * Builds a CoachEvaluation from the current table state for the Hero seat.
 */
export function buildCoachSpotFromTable(state: TableState): CoachEvaluation | null {
  const spot = buildCoachSpotInputFromTable(state);
  if (!spot) return null;
  return evaluateSpot(spot);
}

/**
 * Applies a player action (Hero or Bot), validates legal betting bounds,
 * logs Hero decision with deterministic EV coaching grade, and advances streets or settles showdown.
 */
export function applyPlayerAction(
  prevState: TableState,
  action: GameActionKind,
  targetTotalChips?: number,
  precomputedEval?: CoachEvaluation | null
): TableState {
  if (prevState.handOver || prevState.activeSeatIndex === null || prevState.street === 'showdown') {
    return prevState;
  }

  const state: TableState = {
    ...prevState,
    players: prevState.players.map((p) => ({ ...p, hud: { ...p.hud } })),
    board: [...prevState.board],
    deck: [...prevState.deck],
    actionLog: [...prevState.actionLog],
    heroDecisions: [...prevState.heroDecisions],
    sidePots: [...prevState.sidePots],
    payouts: [...prevState.payouts],
  };

  const seatIdx = state.activeSeatIndex!;
  const p = state.players[seatIdx];
  const legal = getLegalActions(state, seatIdx);
  const bb = state.config.bigBlind;

  // Normalize requested action into a strictly legal move
  let finalAction: GameActionKind = action;
  let desiredTotal = targetTotalChips ?? 0;

  if (finalAction === 'check' && !legal.canCheck) {
    finalAction = legal.canCall ? 'call' : 'fold';
  }
  if (finalAction === 'fold' && !legal.canFold) {
    finalAction = 'check';
  }
  if (finalAction === 'call' && !legal.canCall) {
    finalAction = legal.canCheck ? 'check' : 'fold';
  }
  if (finalAction === 'bet' && !legal.canBet) {
    finalAction = legal.canRaise ? 'raise' : legal.canCall ? 'call' : 'check';
  }
  if (finalAction === 'raise' && !legal.canRaise) {
    finalAction = legal.canBet ? 'bet' : legal.canCall ? 'call' : 'check';
  }
  if (finalAction === 'all_in' && !legal.canAllIn) {
    finalAction = legal.canCall ? 'call' : legal.canCheck ? 'check' : 'fold';
  }

  // Record Hero decision with deterministic heuristic Coach evaluation BEFORE mutating pot/bets
  // (never lets async CFR arrival timing or Blind Mode flip decision grades)
  let heroEvalSnapshot: CoachEvaluation | null = null;
  if (p.isHero && p.holeCards) {
    heroEvalSnapshot =
      precomputedEval && precomputedEval.engineSource === 'heuristic-ts'
        ? precomputedEval
        : buildCoachSpotFromTable(prevState);
  }

  let logAmount = 0;
  let actionLabel = '';
  const prevCurrentBet = state.currentBet;

  switch (finalAction) {
    case 'fold': {
      p.folded = true;
      p.hasActedThisStreet = true;
      actionLabel = 'FOLD';
      break;
    }
    case 'check': {
      p.hasActedThisStreet = true;
      actionLabel = 'CHECK';
      break;
    }
    case 'call': {
      const paid = roundChips(Math.min(legal.callAmount, p.stack));
      p.stack = roundChips(p.stack - paid);
      p.currentBet = roundChips(p.currentBet + paid);
      p.totalCommitted = roundChips(p.totalCommitted + paid);
      state.pot = roundChips(state.pot + paid);
      p.hasActedThisStreet = true;
      if (p.stack <= 0.001) {
        p.stack = 0;
        p.allIn = true;
      }
      logAmount = paid;
      actionLabel = p.allIn ? `ALL-IN ${formatChips(p.currentBet, bb)}` : `CALL ${formatChips(paid, bb)}`;
      if (state.street === 'preflop') {
        p._vpipFlag = true;
      } else {
        p.hud.postflopCalls += 1;
      }
      break;
    }
    case 'bet':
    case 'raise':
    case 'all_in': {
      const target =
        finalAction === 'all_in'
          ? legal.maxBetOrRaiseTo
          : roundChips(
              Math.max(
                legal.minBetOrRaiseTo,
                Math.min(legal.maxBetOrRaiseTo, desiredTotal || legal.minBetOrRaiseTo)
              )
            );
      const paid = roundChips(Math.min(p.stack, Math.max(0, target - p.currentBet)));
      p.stack = roundChips(p.stack - paid);
      p.currentBet = roundChips(p.currentBet + paid);
      p.totalCommitted = roundChips(p.totalCommitted + paid);
      state.pot = roundChips(state.pot + paid);
      p.hasActedThisStreet = true;
      if (p.stack <= 0.001) {
        p.stack = 0;
        p.allIn = true;
      }
      logAmount = p.currentBet;

      // Track cumulative increase since lastFullRaiseBet so consecutive short all-ins
      // that sum to at least a full raise properly reopen betting action.
      const cumulativeRaiseDelta = roundChips(p.currentBet - state.lastFullRaiseBet);
      if (p.currentBet > state.currentBet) {
        state.currentBet = p.currentBet;
        if (cumulativeRaiseDelta >= state.lastFullRaiseSize - 0.001) {
          state.lastFullRaiseSize = Math.max(bb, cumulativeRaiseDelta);
          state.lastFullRaiseBet = p.currentBet;
        }
        state.streetBetCount += 1;
        if (state.street === 'preflop') {
          state.preflopRaiseCount += 1;
          state.preflopAggressorIndex = seatIdx;
          p._vpipFlag = true;
          p._pfrFlag = true;
          if (state.preflopRaiseCount === 2) {
            p._threeBetFlag = true;
          }
        } else {
          p.hud.postflopBetsRaises += 1;
        }
      }

      if (p.allIn) {
        actionLabel = `ALL-IN ${formatChips(p.currentBet, bb)}`;
      } else if (state.street === 'preflop' && state.preflopRaiseCount === 2) {
        actionLabel = `3-BET ${formatChips(p.currentBet, bb)}`;
      } else if (state.street === 'preflop' && state.preflopRaiseCount >= 3) {
        actionLabel = `4-BET ${formatChips(p.currentBet, bb)}`;
      } else if (prevCurrentBet === 0) {
        actionLabel = `BET ${formatChips(p.currentBet, bb)}`;
      } else {
        actionLabel = `RAISE ${formatChips(p.currentBet, bb)}`;
      }
      break;
    }
  }

  // Track 3-bet opportunity for HUD
  if (state.street === 'preflop' && prevState.preflopRaiseCount === 1) {
    p._threeBetOppFlag = true;
  }

  p.lastActionKind = finalAction;
  p.lastActionLabel = actionLabel;

  const entry: ActionLogEntry = {
    street: prevState.street,
    seatIndex: seatIdx,
    playerName: p.name,
    position: p.position,
    action: finalAction,
    amount: logAmount,
    label: actionLabel,
  };
  state.actionLog.push(entry);

  // Store Hero decision record if Hero acted
  if (p.isHero && p.holeCards && heroEvalSnapshot) {
    const contenders = prevState.players.filter((pl) => !pl.folded && !pl.isHero);
    const villain =
      contenders.find((pl) => pl.seatIndex === prevState.preflopAggressorIndex) ??
      contenders[0];
    const gradeRes = gradeDecision(heroEvalSnapshot, finalAction, logAmount);
    state.heroDecisions.push({
      id: `h${state.handNumber}-d${state.heroDecisions.length + 1}`,
      street: prevState.street as Street,
      heroCards: [p.holeCards[0], p.holeCards[1]],
      board: [...prevState.board],
      pot: prevState.pot,
      toCall: legal.callAmount,
      heroStack: prevState.players[seatIdx].stack,
      heroPosition: p.position,
      villainPosition: villain?.position ?? 'BB',
      villainArchetype:
        villain && villain.archetype !== 'Hero' ? villain.archetype : 'GTO-Balanced',
      actionHistory: [...prevState.actionLog],
      heroActionKind: finalAction,
      heroActionLabel: actionLabel,
      heroAmountBB: roundChips(logAmount / bb),
      evaluation: heroEvalSnapshot,
      engineSource: heroEvalSnapshot.engineSource,
      evLossBB: gradeRes.evLossBB,
      grade: gradeRes.grade,
      skillCategory: gradeRes.skillCategory,
    });
  }

  // Check if everyone else folded
  const contenders = getActiveContenders(state.players);
  if (contenders.length === 1) {
    return settleUncontestedPot(state, contenders[0].seatIndex);
  }

  // Find next player to act on this street
  const nextIdx = findNextActionableSeat(state, seatIdx, false);
  if (nextIdx !== null) {
    state.activeSeatIndex = nextIdx;
    return state;
  }

  // Street betting is complete -> advance to next street or showdown
  return advanceStreet(state);
}

function advanceStreet(state: TableState): TableState {
  // Reset street bets & action flags
  for (const p of state.players) {
    p.currentBet = 0;
    p.hasActedThisStreet = false;
    if (!p.folded && !p.allIn) {
      p.lastActionLabel = null;
    }
  }
  state.currentBet = 0;
  state.lastFullRaiseSize = state.config.bigBlind;
  state.lastFullRaiseBet = 0;
  state.streetBetCount = 0;

  // If fewer than 2 non-folded players have chips left (e.g. preflop all-in & call),
  // run out remaining board cards directly without marking flopDealt if we never entered flop play.
  const nonAllInContenders = state.players.filter((p) => !p.folded && !p.allIn);
  if (nonAllInContenders.length <= 1) {
    return runOutToShowdown(state);
  }

  // Deal community cards for the next street
  if (state.street === 'preflop') {
    state.board = [...state.board, state.deck[0], state.deck[1], state.deck[2]];
    state.deck = state.deck.slice(3);
    state.street = 'flop';
    state.flopDealt = true;
  } else if (state.street === 'flop') {
    state.board = [...state.board, state.deck[0]];
    state.deck = state.deck.slice(1);
    state.street = 'turn';
  } else if (state.street === 'turn') {
    state.board = [...state.board, state.deck[0]];
    state.deck = state.deck.slice(1);
    state.street = 'river';
  } else {
    return settleShowdown(state);
  }

  // Postflop first-to-act: first active player clockwise from dealer button
  const firstPostflop = (state.dealerIndex + 1) % state.players.length;
  const nextIdx = findNextActionableSeat(state, firstPostflop, true);
  if (nextIdx === null) {
    return runOutToShowdown(state);
  }
  state.activeSeatIndex = nextIdx;
  return state;
}

function runOutToShowdown(state: TableState): TableState {
  while (state.board.length < 5 && state.deck.length > 0) {
    state.board.push(state.deck.shift()!);
  }
  return settleShowdown(state);
}

/**
 * Computes exact main pot and side pots from players' totalCommitted amounts.
 * Exported directly so unit tests can independently verify multi-way all-in side pots.
 */
export function calculateSidePots(
  players: readonly Pick<PlayerSeat, 'seatIndex' | 'totalCommitted' | 'folded'>[]
): SidePot[] {
  const tiers = [
    ...new Set(players.filter((p) => p.totalCommitted > 0).map((p) => p.totalCommitted)),
  ].sort((a, b) => a - b);

  const pots: SidePot[] = [];
  let prevTier = 0;

  for (const tier of tiers) {
    const slice = roundChips(tier - prevTier);
    if (slice <= 0) continue;

    const contributors = players.filter((p) => p.totalCommitted >= tier - 0.0001);
    const sliceTotal = roundChips(slice * contributors.length);
    const eligible = contributors
      .filter((p) => !p.folded)
      .map((p) => p.seatIndex);

    if (sliceTotal > 0) {
      // Merge consecutive slices that have the exact same eligible player set
      const last = pots[pots.length - 1];
      if (
        last &&
        last.eligibleSeatIndices.length === eligible.length &&
        last.eligibleSeatIndices.every((s, i) => s === eligible[i])
      ) {
        last.amount = roundChips(last.amount + sliceTotal);
      } else {
        pots.push({ amount: sliceTotal, eligibleSeatIndices: eligible });
      }
    }
    prevTier = tier;
  }

  return pots;
}

function finalizeHUDCounters(state: TableState) {
  for (const p of state.players) {
    p.hud.handsPlayed += 1;
    if (p._vpipFlag) p.hud.vpipHands += 1;
    if (p._pfrFlag) p.hud.pfrHands += 1;
    if (p._threeBetOppFlag) p.hud.threeBetOpps += 1;
    if (p._threeBetFlag) p.hud.threeBetHands += 1;
  }
}

function settleUncontestedPot(state: TableState, winnerSeatIdx: number): TableState {
  finalizeHUDCounters(state);
  const winner = state.players[winnerSeatIdx];

  // Refund any uncalled bet excess to the winner BEFORE computing rake
  const maxOtherCommitted = state.players.reduce(
    (max, p) => (p.seatIndex === winnerSeatIdx ? max : Math.max(max, p.totalCommitted)),
    0
  );
  const uncalledExcess = roundChips(
    Math.min(state.pot, Math.max(0, winner.totalCommitted - maxOtherCommitted))
  );
  const contestedPot = roundChips(Math.max(0, state.pot - uncalledExcess));

  if (uncalledExcess > 0) {
    winner.stack = roundChips(winner.stack + uncalledExcess);
  }

  // "No flop, no drop" — only rake contested pots when a real flop street was dealt
  const rake =
    state.config.gameFormat === 'cash' &&
    state.flopDealt &&
    state.config.rakePct > 0 &&
    contestedPot > 0
      ? roundChips(
          Math.min(
            contestedPot * (state.config.rakePct / 100),
            state.config.rakeCapBB * state.config.bigBlind
          )
        )
      : 0;
  const award = roundChips(contestedPot - rake);
  winner.stack = roundChips(winner.stack + award);

  state.rakeCollected = rake;
  state.sidePots = [{ amount: contestedPot, eligibleSeatIndices: [winnerSeatIdx] }];
  state.payouts = [
    {
      seatIndex: winnerSeatIdx,
      playerName: winner.name,
      position: winner.position,
      amountWon: award,
      handLabel: 'Opponents Folded',
      holeCards: winner.holeCards,
    },
  ];
  state.pot = 0;
  state.street = 'showdown';
  state.activeSeatIndex = null;
  state.handOver = true;
  return state;
}

function settleShowdown(state: TableState): TableState {
  finalizeHUDCounters(state);
  const sidePots = calculateSidePots(state.players);
  state.sidePots = sidePots;

  // Evaluate every non-folded player's 7-card hand
  const evals = new Map<number, { score: number; label: string }>();
  for (const p of state.players) {
    if (!p.folded && p.holeCards && state.board.length === 5) {
      const ev = evaluateHand([...p.holeCards, ...state.board]);
      evals.set(p.seatIndex, { score: ev.score, label: ev.label });
    }
  }

  // Separate uncalled single-eligible excess slices from contested side pots.
  // Refund uncalled slices directly with zero rake before computing rake on contested pots.
  const contestedPots: SidePot[] = [];
  for (const sp of sidePots) {
    if (sp.eligibleSeatIndices.length === 1) {
      const idx = sp.eligibleSeatIndices[0];
      state.players[idx].stack = roundChips(state.players[idx].stack + sp.amount);
    } else if (sp.eligibleSeatIndices.length >= 2) {
      contestedPots.push(sp);
    }
  }

  // Compute total rake once on contested pots only ("no flop, no drop" via flopDealt flag)
  const contestedTotalPot = roundChips(contestedPots.reduce((s, sp) => s + sp.amount, 0));
  const totalRake =
    state.config.gameFormat === 'cash' &&
    state.flopDealt &&
    state.config.rakePct > 0 &&
    contestedTotalPot > 0
      ? roundChips(
          Math.min(
            contestedTotalPot * (state.config.rakePct / 100),
            state.config.rakeCapBB * state.config.bigBlind
          )
        )
      : 0;

  let remainingRake = totalRake;
  const winningsBySeat = new Map<number, number>();
  const n = state.players.length;

  for (const sp of contestedPots) {
    // Deduct rake from contested pots (starting from main pot)
    const potRake = roundChips(Math.min(remainingRake, sp.amount));
    remainingRake = roundChips(remainingRake - potRake);
    const distributable = roundChips(sp.amount - potRake);
    if (distributable <= 0) continue;

    let bestScore = -1;
    let winners: number[] = [];
    for (const idx of sp.eligibleSeatIndices) {
      const sc = evals.get(idx)?.score ?? -1;
      if (sc > bestScore) {
        bestScore = sc;
        winners = [idx];
      } else if (sc === bestScore) {
        winners.push(idx);
      }
    }

    if (winners.length === 0) continue;

    // Order winners clockwise starting left of dealer for odd-cent/chip assignment
    winners.sort(
      (a, b) =>
        ((a - state.dealerIndex - 1 + n) % n) - ((b - state.dealerIndex - 1 + n) % n)
    );

    // Split in cents (0.01 precision) to guarantee exact chip conservation
    const totalCents = Math.round(distributable * 100);
    const baseShare = Math.floor(totalCents / winners.length);
    let remainder = totalCents - baseShare * winners.length;

    for (const wIdx of winners) {
      const cents = baseShare + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder--;
      winningsBySeat.set(wIdx, roundChips((winningsBySeat.get(wIdx) ?? 0) + cents / 100));
    }
  }

  const payouts: PotPayout[] = [];
  for (const [seatIdx, won] of winningsBySeat.entries()) {
    const pl = state.players[seatIdx];
    pl.stack = roundChips(pl.stack + won);
    payouts.push({
      seatIndex: seatIdx,
      playerName: pl.name,
      position: pl.position,
      amountWon: won,
      handLabel: evals.get(seatIdx)?.label ?? 'Winner',
      holeCards: pl.holeCards,
    });
  }
  payouts.sort((a, b) => b.amountWon - a.amountWon);

  state.rakeCollected = totalRake;
  state.payouts = payouts;
  state.pot = 0;
  state.street = 'showdown';
  state.activeSeatIndex = null;
  state.handOver = true;
  return state;
}

/**
 * Computes an AI bot's action based on its archetype profile, preflop charts,
 * postflop hand strength/draws, pot odds, and seeded RNG.
 */
export function decideBotAction(
  state: TableState,
  seatIndex: number
): { action: GameActionKind; amount?: number } {
  const bot = state.players[seatIndex];
  const legal = getLegalActions(state, seatIndex);
  const arch: BotArchetype = bot.archetype === 'Hero' ? 'GTO-Balanced' : bot.archetype;
  const profile = BOT_PROFILES[arch] ?? BOT_PROFILES['GTO-Balanced'];
  const rng = new SeededRNG(
    (state.rngSeed + state.handNumber * 997 + state.actionLog.length * 53 + seatIndex * 13) >>> 0
  );
  const bb = state.config.bigBlind;
  const roll = rng.next();

  if (!bot.holeCards) {
    return legal.canCheck ? { action: 'check' } : { action: 'fold' };
  }

  // ====================== PREFLOP BOT LOGIC ======================
  if (state.street === 'preflop') {
    const hc = handClassFromCards(bot.holeCards[0], bot.holeCards[1]);
    const effBB = bot.stack / bb;
    const rfi = getRFIRange(
      bot.position,
      effBB,
      state.config.customRangeStrings,
      state.config.tableSize === 2
    );
    const fOpen = getFacingOpenRanges(bot.position, state.config.customRangeStrings);
    const f3Bet = getFacingThreeBetRanges(state.config.customRangeStrings);
    const isCorePremium = PREMIUM_CORE_HANDS.has(hc);
    const isUltraPremium = ULTRA_PREMIUM_HANDS.has(hc);
    const isAAorKK = hc === 'AA' || hc === 'KK';

    if (state.preflopRaiseCount === 0) {
      const adjRfi = adjustRangeForArchetype(rfi, arch, 'open');
      const openProb = isCorePremium ? 1.0 : adjRfi[hc] ?? 0;
      if (roll < openProb && (legal.canRaise || legal.canBet)) {
        const sizeBB = bot.position === 'SB' ? 3 : 2.5;
        return {
          action: legal.canRaise ? 'raise' : 'bet',
          amount: roundChips(
            Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, sizeBB * bb))
          ),
        };
      }
      if (arch === 'Calling Station' && legal.canCall) {
        const stationPool = parseRangeString(
          SANDBOX_RANGE_PRESETS.find((p) => p.id === 'station_wide')!.rangeString
        );
        if ((stationPool[hc] ?? 0) > 0 && roll < Math.min(0.85, openProb + 0.35)) {
          return { action: 'call' };
        }
      }
      return legal.canCheck ? { action: 'check' } : { action: 'fold' };
    }

    if (state.preflopRaiseCount === 1) {
      const adj3b = adjustRangeForArchetype(fOpen.threeBet, arch, 'threeBet');
      const adjCall = adjustRangeForArchetype(fOpen.call, arch, 'call');
      const base3b = adj3b[hc] ?? 0;
      let threeBetProb = isAAorKK
        ? arch === 'Calling Station'
          ? 0.55
          : arch === 'Nit'
          ? 0.85
          : 0.95
        : Math.min(1, base3b * (profile.threeBetFreq / 0.09));
      let callProb = Math.min(
        1,
        (adjCall[hc] ?? 0) + (arch === 'Calling Station' ? 0.2 : 0)
      );
      if (isCorePremium) {
        // Core premiums never fold facing a single open; any non-3-bet frequency becomes a trap/flat call.
        callProb = Math.max(callProb, 1 - threeBetProb);
      } else if (threeBetProb + callProb > 1) {
        callProb = 1 - threeBetProb;
      }

      if (roll < threeBetProb && legal.canRaise) {
        const target = roundChips(
          Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, state.currentBet * 3.1))
        );
        return { action: target >= legal.maxBetOrRaiseTo ? 'all_in' : 'raise', amount: target };
      }
      if (roll < threeBetProb + callProb && legal.canCall) {
        return { action: 'call' };
      }
      return legal.canCheck ? { action: 'check' } : { action: 'fold' };
    }

    // Facing 3-bet or 4-bet+
    const adj4b = adjustRangeForArchetype(f3Bet.fourBet, arch, 'fourBet');
    const adjCall3 = adjustRangeForArchetype(f3Bet.call, arch, 'call');
    let fourBetProb = isAAorKK
      ? arch === 'Calling Station'
        ? 0.45
        : 0.88
      : adj4b[hc] ?? 0;
    let call3Prob = adjCall3[hc] ?? 0;
    if (arch === 'Calling Station' && call3Prob > 0) {
      call3Prob = Math.min(1, call3Prob + 0.2);
    }
    if (isUltraPremium) {
      // AA/KK/QQ/AKs never fold facing a 3-bet.
      call3Prob = Math.max(call3Prob, 1 - fourBetProb);
    } else if (fourBetProb + call3Prob > 1) {
      call3Prob = 1 - fourBetProb;
    }

    if (roll < fourBetProb && legal.canRaise) {
      const target = roundChips(
        Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, state.currentBet * 2.3))
      );
      return { action: target >= legal.maxBetOrRaiseTo * 0.85 ? 'all_in' : 'raise', amount: target };
    }
    if (roll < fourBetProb + call3Prob && legal.canCall) {
      return { action: 'call' };
    }
    return legal.canCheck ? { action: 'check' } : { action: 'fold' };
  }

  // ====================== POSTFLOP BOT LOGIC ======================
  const handEval = evaluateHand([...bot.holeCards, ...state.board]);
  const draws = analyzeDraws(bot.holeCards, state.board);
  const texture = classifyBoardTexture(state.board);
  const potOdds = calculatePotOdds(legal.callAmount, state.pot);

  // Normalized postflop hand strength score in [0, 1]
  let strength = 0.2;
  switch (handEval.category) {
    case HandCategory.HIGH_CARD:
      strength = draws.overcardCount >= 2 ? 0.28 : 0.14;
      break;
    case HandCategory.ONE_PAIR: {
      const topBoard = Math.max(...state.board.map((c) => c.rank));
      const pairRank = handEval.kickers[0];
      if (pairRank > topBoard) strength = 0.78; // Overpair
      else if (pairRank === topBoard) strength = handEval.kickers[1] >= 11 ? 0.7 : 0.6; // Top pair
      else strength = 0.42; // Middle/bottom pair
      break;
    }
    case HandCategory.TWO_PAIR:
      strength = 0.84;
      break;
    case HandCategory.THREE_OF_A_KIND:
      strength = 0.9;
      break;
    case HandCategory.STRAIGHT:
    case HandCategory.FLUSH:
      strength = 0.94;
      break;
    default:
      strength = 0.98;
      break;
  }

  // Boost strength with active draws on flop/turn
  if (state.board.length < 5) {
    if (draws.hasComboDraw) strength = Math.max(strength, 0.72);
    else if (draws.hasFlushDraw || draws.hasOESD) strength = Math.max(strength, 0.56);
    else if (draws.hasGutshot) strength = Math.max(strength, 0.36);
  }

  if (legal.canCheck) {
    const isAggressor = state.preflopAggressorIndex === seatIndex;
    const betTendency = isAggressor ? profile.cbetFreq : profile.aggressionFactor / 6;

    // Strong value bets
    if (strength >= 0.66 && roll < 0.75 + betTendency * 0.2 && legal.canBet) {
      const frac = texture.wetness === 'wet' || strength >= 0.85 ? 0.68 : 0.36;
      const target = roundChips(
        Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, state.pot * frac))
      );
      return { action: target >= legal.maxBetOrRaiseTo ? 'all_in' : 'bet', amount: target };
    }

    // Semi-bluffs & bluffs
    const isBluffCandidate =
      draws.cleanOutCount >= 8 || (strength < 0.3 && roll < profile.bluffFreq);
    if (isBluffCandidate && roll < betTendency && legal.canBet) {
      const frac = state.street === 'river' ? 0.72 : 0.5;
      const target = roundChips(
        Math.min(legal.maxBetOrRaiseTo, Math.max(legal.minBetOrRaiseTo, state.pot * frac))
      );
      return { action: target >= legal.maxBetOrRaiseTo ? 'all_in' : 'bet', amount: target };
    }

    return { action: 'check' };
  }

  // Facing a bet/raise postflop
  const reqEq = potOdds.requiredEquityPct / 100;
  const adjustedStrength = strength - profile.foldToBetBias * 0.55;

  // Raise for value or semi-bluff
  if (
    legal.canRaise &&
    ((strength >= 0.84 && roll < 0.68) ||
      (draws.hasComboDraw && state.board.length < 5 && roll < profile.bluffFreq + 0.15))
  ) {
    const target = roundChips(
      Math.min(
        legal.maxBetOrRaiseTo,
        Math.max(legal.minBetOrRaiseTo, state.currentBet * 2.6)
      )
    );
    return { action: target >= legal.maxBetOrRaiseTo * 0.9 ? 'all_in' : 'raise', amount: target };
  }

  // Call if adjusted hand strength beats pot odds (or Calling Station bias)
  if (legal.canCall && (adjustedStrength >= reqEq - 0.04 || (arch === 'Calling Station' && strength >= 0.35 && roll < 0.75))) {
    return { action: 'call' };
  }

  return { action: 'fold' };
}

/**
 * Rapidly simulates all remaining bot-only actions until the hand concludes
 * (or until Hero is unexpectedly required to act), preserving chip conservation
 * and HUD stat tracking. Used to instantly fast-forward after Hero folds.
 */
export function fastForwardBots(initialState: TableState): TableState {
  let state = initialState;
  let guard = 0;
  while (!state.handOver && state.activeSeatIndex !== null && guard < 200) {
    const active = state.players[state.activeSeatIndex];
    if (!active || active.isHero) break;
    const move = decideBotAction(state, active.seatIndex);
    state = applyPlayerAction(state, move.action, move.amount);
    guard++;
  }
  return state;
}

/**
 * Builds a persistent HandReplayRecord once a hand concludes.
 */
export function buildHandReplayRecord(state: TableState): HandReplayRecord | null {
  const hero = state.players.find((p) => p.isHero);
  if (!hero || !hero.holeCards) return null;

  const netChips = roundChips(hero.stack - hero.startingHandStack);
  const netBB = roundChips(netChips / Math.max(0.01, state.config.bigBlind));
  const totalEvLossBB = roundChips(
    state.heroDecisions.reduce((s, d) => s + d.evLossBB, 0)
  );
  const accuracyScore = computeAccuracyScore(state.heroDecisions);
  const potTotal = roundChips(
    state.players.reduce((s, p) => s + p.totalCommitted, 0)
  );

  return {
    id: `hand-${Date.now()}-${state.handNumber}`,
    handNumber: state.handNumber,
    timestamp: Date.now(),
    heroPosition: hero.position,
    heroCards: [hero.holeCards[0], hero.holeCards[1]],
    finalBoard: [...state.board],
    bigBlind: state.config.bigBlind,
    netResultChips: netChips,
    netResultBB: netBB,
    potTotal,
    accuracyScore,
    totalEvLossBB,
    decisions: state.heroDecisions,
    payouts: state.payouts,
    actionLog: state.actionLog,
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore
  }
  return null;
}

const VALID_GRADES = new Set<DecisionGrade>(['S', 'A', 'B', 'C', 'D']);
const VALID_SKILLS = new Set<SkillCategory>(['preflop', 'value_sizing', 'aggression', 'defense']);

function isValidCardObj(c: unknown): c is Card {
  return (
    typeof c === 'object' &&
    c !== null &&
    typeof (c as Card).id === 'number' &&
    Number.isInteger((c as Card).id) &&
    (c as Card).id >= 0 &&
    (c as Card).id < 52 &&
    typeof (c as Card).code === 'string'
  );
}

function isValidDecisionRecord(d: unknown): d is HeroDecisionRecord {
  if (typeof d !== 'object' || d === null) return false;
  const rec = d as Partial<HeroDecisionRecord>;
  return (
    typeof rec.id === 'string' &&
    typeof rec.street === 'string' &&
    Array.isArray(rec.heroCards) &&
    rec.heroCards.length === 2 &&
    isValidCardObj(rec.heroCards[0]) &&
    isValidCardObj(rec.heroCards[1]) &&
    Array.isArray(rec.board) &&
    rec.board.every(isValidCardObj) &&
    typeof rec.pot === 'number' &&
    Number.isFinite(rec.pot) &&
    typeof rec.toCall === 'number' &&
    Number.isFinite(rec.toCall) &&
    typeof rec.heroStack === 'number' &&
    Number.isFinite(rec.heroStack) &&
    typeof rec.evLossBB === 'number' &&
    Number.isFinite(rec.evLossBB) &&
    typeof rec.grade === 'string' &&
    VALID_GRADES.has(rec.grade as DecisionGrade) &&
    typeof rec.skillCategory === 'string' &&
    VALID_SKILLS.has(rec.skillCategory as SkillCategory) &&
    typeof rec.evaluation === 'object' &&
    rec.evaluation !== null &&
    typeof rec.evaluation.bestAction === 'object' &&
    rec.evaluation.bestAction !== null &&
    Array.isArray(rec.evaluation.options)
  );
}

function isValidReplayRecord(r: unknown): r is HandReplayRecord {
  if (typeof r !== 'object' || r === null) return false;
  const rec = r as Partial<HandReplayRecord>;
  return (
    typeof rec.id === 'string' &&
    typeof rec.handNumber === 'number' &&
    Number.isFinite(rec.handNumber) &&
    typeof rec.timestamp === 'number' &&
    Number.isFinite(rec.timestamp) &&
    typeof rec.bigBlind === 'number' &&
    Number.isFinite(rec.bigBlind) &&
    rec.bigBlind > 0 &&
    typeof rec.accuracyScore === 'number' &&
    Number.isFinite(rec.accuracyScore) &&
    typeof rec.netResultBB === 'number' &&
    Number.isFinite(rec.netResultBB) &&
    Array.isArray(rec.heroCards) &&
    rec.heroCards.length === 2 &&
    isValidCardObj(rec.heroCards[0]) &&
    isValidCardObj(rec.heroCards[1]) &&
    Array.isArray(rec.finalBoard) &&
    rec.finalBoard.every(isValidCardObj) &&
    Array.isArray(rec.decisions) &&
    rec.decisions.every(isValidDecisionRecord)
  );
}

export function loadArchivedReplays(): HandReplayRecord[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(REPLAY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidReplayRecord)
      .slice(0, MAX_ARCHIVED_REPLAYS)
      .map((rec) => ({
        ...rec,
        decisions: rec.decisions.map((d) => ({
          ...d,
          engineSource: d.engineSource ?? d.evaluation.engineSource ?? 'heuristic-ts',
        })),
      }));
  } catch {
    return [];
  }
}

export function saveArchivedReplays(replays: readonly HandReplayRecord[]): void {
  const storage = getSafeStorage();
  if (!storage) return;
  const limits = [MAX_ARCHIVED_REPLAYS, 10, 5, 2, 1];
  for (const limit of limits) {
    try {
      storage.setItem(REPLAY_STORAGE_KEY, JSON.stringify(replays.slice(0, limit)));
      return;
    } catch {
      // Quota exceeded — retry with fewer archived hands to preserve the most recent replays
    }
  }
}

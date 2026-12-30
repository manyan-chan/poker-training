import {
  Card,
  SeededRNG,
  createDeck,
  parseCards,
  parseRangeString,
} from './cards';
import {
  CoachEvaluation,
  CoachSpotInput,
  DecisionGrade,
  Street,
  evaluateSpot,
} from './coach';
import { BotArchetype, Position, SANDBOX_RANGE_PRESETS } from './ranges';

export type DrillTrack = 'preflop' | 'postflop_cbet' | 'defense';
export type DrillDifficulty = 'Intermediate' | 'Advanced' | 'Pro';

export const DRILL_TRACK_INFO: Record<
  DrillTrack,
  { title: string; shortTitle: string; subtitle: string }
> = {
  preflop: {
    title: 'Preflop Ranges & 3-Betting',
    shortTitle: 'Preflop & 3-Bet',
    subtitle: 'RFI thresholds, 3-bet/4-bet construction, and squeeze discipline.',
  },
  postflop_cbet: {
    title: 'Postflop C-Bet & Sizing',
    shortTitle: 'C-Bet & Sizing',
    subtitle: 'Board texture reads, range advantage, value vs semi-bluff sizing.',
  },
  defense: {
    title: 'Defense & Bluff-Catching',
    shortTitle: 'Defense & MDF',
    subtitle: 'Facing turn & river barrels using pot odds, MDF, and nut blockers.',
  },
};

export interface DrillScenario {
  id: string;
  title: string;
  track: DrillTrack;
  difficulty: DrillDifficulty;
  isProcedural: boolean;
  prompt: string;
  villainActionSummary: string;
  keyTakeaway: string;
  spot: CoachSpotInput;
  /** Solved live by coach.ts — guaranteed 100% consistent with the EV engine */
  evaluation: CoachEvaluation;
}

interface CuratedDrillBlueprint {
  id: string;
  title: string;
  track: DrillTrack;
  difficulty: DrillDifficulty;
  prompt: string;
  villainActionSummary: string;
  keyTakeaway: string;
  heroCardsStr: string;
  boardStr: string;
  heroPosition: Position;
  villainPosition: Position;
  villainArchetype: BotArchetype;
  villainRangeStr?: string;
  villainRangeLabel?: string;
  potBB: number;
  toCallBB: number;
  heroStackBB: number;
  villainStackBB: number;
  facingBetCount: number;
  isPreflopAggressor: boolean;
  isInPosition: boolean;
}

const CURATED_BLUEPRINTS: readonly CuratedDrillBlueprint[] = [
  // ================ TRACK 1: PREFLOP RANGES & 3-BETTING ================
  {
    id: 'curated-pf-1',
    title: 'BTN 3-Bet Polarity with A5s',
    track: 'preflop',
    difficulty: 'Intermediate',
    prompt: 'CO (TAG) opens to 2.5 BB at 100 BB effective. You look down at A♠ 5♠ on the Button.',
    villainActionSummary: 'CO opens 2.5 BB',
    keyTakeaway:
      'Suited wheel aces (A5s/A4s) block AA/AK while retaining nut flush and wheel straight playability, making them ideal polarized 3-bet candidates IP.',
    heroCardsStr: 'As 5s',
    boardStr: '',
    heroPosition: 'BTN',
    villainPosition: 'CO',
    villainArchetype: 'TAG',
    potBB: 4.0,
    toCallBB: 2.5,
    heroStackBB: 100,
    villainStackBB: 97.5,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: true,
  },
  {
    id: 'curated-pf-2',
    title: 'Facing UTG Open with KJo in Hijack',
    track: 'preflop',
    difficulty: 'Intermediate',
    prompt: 'UTG (Nit) opens to 2.5 BB in a 6-max cash game. Action is on you in the Hijack with K♦ J♣.',
    villainActionSummary: 'UTG opens 2.5 BB',
    keyTakeaway:
      'Offsuit broadways like KJo suffer severe reverse implied odds against a tight UTG range packed with AK, AQ, AJ, KQ, and JJ+. Disciplined folding saves massive EV.',
    heroCardsStr: 'Kd Jc',
    boardStr: '',
    heroPosition: 'HJ',
    villainPosition: 'UTG',
    villainArchetype: 'Nit',
    potBB: 4.0,
    toCallBB: 2.5,
    heroStackBB: 100,
    villainStackBB: 97.5,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: true,
  },
  {
    id: 'curated-pf-3',
    title: '4-Betting Premiums OOP vs BTN 3-Bet',
    track: 'preflop',
    difficulty: 'Advanced',
    prompt: 'You opened CO to 2.5 BB with A♥ K♥ and BTN (LAG) 3-bets to 8.5 BB. Blinds fold.',
    villainActionSummary: 'BTN 3-bets to 8.5 BB',
    keyTakeaway:
      'AKs blocks Villain AA/KK and plays powerfully both as a 4-bet for value/fold equity and when getting stacks in against a wide LAG 3-betting range.',
    heroCardsStr: 'Ah Kh',
    boardStr: '',
    heroPosition: 'CO',
    villainPosition: 'BTN',
    villainArchetype: 'LAG',
    potBB: 12.5,
    toCallBB: 6.0,
    heroStackBB: 97.5,
    villainStackBB: 91.5,
    facingBetCount: 2,
    isPreflopAggressor: true,
    isInPosition: false,
  },
  {
    id: 'curated-pf-4',
    title: '20 BB Short-Stack BTN Jam Spot',
    track: 'preflop',
    difficulty: 'Advanced',
    prompt: 'Tournament 20 BB effective with antes. Folded to you on the Button holding A♣ 9♦.',
    villainActionSummary: 'Folded to BTN (20 BB)',
    keyTakeaway:
      'At 20 BB effective, strong Ace-high hands dominate blind calling ranges and pick up dead blinds/antes effortlessly when opening or jamming.',
    heroCardsStr: 'Ac 9d',
    boardStr: '',
    heroPosition: 'BTN',
    villainPosition: 'BB',
    villainArchetype: 'GTO-Balanced',
    potBB: 2.2,
    toCallBB: 0,
    heroStackBB: 20,
    villainStackBB: 19,
    facingBetCount: 0,
    isPreflopAggressor: false,
    isInPosition: true,
  },

  // ================ TRACK 2: POSTFLOP C-BET & SIZING ================
  {
    id: 'curated-cb-1',
    title: 'Dry Ace-High Board Range C-Bet',
    track: 'postflop_cbet',
    difficulty: 'Intermediate',
    prompt: 'You opened BTN and BB called. Flop is A♠ 7♦ 2♣ rainbow. BB checks to you holding K♥ Q♥.',
    villainActionSummary: 'BB checks flop',
    keyTakeaway:
      'On dry, static A-high textures where the preflop aggressor holds a massive nut & range advantage, small 33% pot c-bets deny equity cheaply and print EV across your whole range.',
    heroCardsStr: 'Kh Qh',
    boardStr: 'As 7d 2c',
    heroPosition: 'BTN',
    villainPosition: 'BB',
    villainArchetype: 'GTO-Balanced',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString,
    villainRangeLabel: 'BB Flatting Range',
    potBB: 6.5,
    toCallBB: 0,
    heroStackBB: 96.5,
    villainStackBB: 96.5,
    facingBetCount: 0,
    isPreflopAggressor: true,
    isInPosition: true,
  },
  {
    id: 'curated-cb-2',
    title: 'Wet Connected Flop — Top Set Value Sizing',
    track: 'postflop_cbet',
    difficulty: 'Intermediate',
    prompt: 'You opened CO and BTN called. Flop comes J♠ T♠ 8♦. You hold J♥ J♣ for Top Set.',
    villainActionSummary: 'Checked to CO on wet board',
    keyTakeaway:
      'On ultra-dynamic, draw-heavy textures (J♠ T♠ 8♦), size up to 66%–100% pot with sets to charge flush draws, OESDs, and two-pair hands maximum price before action-killing runouts arrive.',
    heroCardsStr: 'Jh Jc',
    boardStr: 'Js Ts 8d',
    heroPosition: 'CO',
    villainPosition: 'BTN',
    villainArchetype: 'Calling Station',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString,
    villainRangeLabel: 'BTN Calling Range',
    potBB: 7.0,
    toCallBB: 0,
    heroStackBB: 96.5,
    villainStackBB: 96.5,
    facingBetCount: 0,
    isPreflopAggressor: true,
    isInPosition: false,
  },
  {
    id: 'curated-cb-3',
    title: 'Turn Combo Draw Semi-Bluff Barrel',
    track: 'postflop_cbet',
    difficulty: 'Advanced',
    prompt: '3-Bet pot IP. Board is K♦ 9♦ 4♣ 8♠. Villain checks turn to you holding Q♦ J♦ (Flush + OESD).',
    villainActionSummary: 'Villain checks turn',
    keyTakeaway:
      'Monster combo draws (15 clean outs) benefit hugely from aggressive 66%–100% pot barreling — you fold out better Ace-high/weak pairs while retaining ~30%+ equity even against top pair.',
    heroCardsStr: 'Qd Jd',
    boardStr: 'Kd 9d 4c 8s',
    heroPosition: 'BTN',
    villainPosition: 'CO',
    villainArchetype: 'TAG',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString,
    villainRangeLabel: 'CO Check-Call Range',
    potBB: 18.0,
    toCallBB: 0,
    heroStackBB: 75.0,
    villainStackBB: 75.0,
    facingBetCount: 0,
    isPreflopAggressor: true,
    isInPosition: true,
  },
  {
    id: 'curated-cb-4',
    title: 'Showdown Value Pot Control on Paired Board',
    track: 'postflop_cbet',
    difficulty: 'Pro',
    prompt: 'SRP in position on Q♠ Q♣ 6♦ 3♥. BB checks turn to you holding 9♠ 9♦.',
    villainActionSummary: 'BB checks turn',
    keyTakeaway:
      'Medium pocket pairs on paired high-card boards are classic bluff-catchers: betting folds out worse air and gets called mostly by Qx or better pairs. Checking back realizes equity safely.',
    heroCardsStr: '9s 9d',
    boardStr: 'Qs Qc 6d 3h',
    heroPosition: 'BTN',
    villainPosition: 'BB',
    villainArchetype: 'GTO-Balanced',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString,
    villainRangeLabel: 'BB Continuing Range',
    potBB: 11.0,
    toCallBB: 0,
    heroStackBB: 88.0,
    villainStackBB: 88.0,
    facingBetCount: 0,
    isPreflopAggressor: true,
    isInPosition: true,
  },

  // ================ TRACK 3: DEFENSE & BLUFF-CATCHING ================
  {
    id: 'curated-df-1',
    title: 'Facing Turn Barrel with Nut Flush Draw',
    track: 'defense',
    difficulty: 'Intermediate',
    prompt: 'Board is K♥ 8♥ 4♣ 2♠. Pot is 14 BB and CO (TAG) bets 9 BB (64% pot). You hold A♥ T♥ in BB.',
    villainActionSummary: 'CO bets 9.0 BB (64% pot)',
    keyTakeaway:
      'Compare your equity + implied odds against required pot odds. With the Nut Flush Draw and Ace overcard, calling profitably realizes ~25–30% raw equity plus huge implied payouts on hearts.',
    heroCardsStr: 'Ah Th',
    boardStr: 'Kh 8h 4c 2s',
    heroPosition: 'BB',
    villainPosition: 'CO',
    villainArchetype: 'TAG',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'co_open')!.rangeString,
    villainRangeLabel: 'CO Turn Barrel Range',
    potBB: 23.0,
    toCallBB: 9.0,
    heroStackBB: 84.0,
    villainStackBB: 75.0,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: false,
  },
  {
    id: 'curated-df-2',
    title: 'River Bluff-Catching vs Polarized Jam (Bad Blockers)',
    track: 'defense',
    difficulty: 'Advanced',
    prompt: 'River completes the flush: Q♠ 9♠ 5♦ 2♣ 4♠. Nit villain fires a 100% pot bet (22 BB). You hold Q♣ T♦.',
    villainActionSummary: 'Nit bets 22.0 BB (Pot) on 3-spade river',
    keyTakeaway:
      'Against a tight Nit firing pot on a completed 3-flush river, holding zero spade blockers and unblocking all flushes makes top pair a clear -EV bluff-catcher — make the disciplined fold.',
    heroCardsStr: 'Qc Td',
    boardStr: 'Qs 9s 5d 2c 4s',
    heroPosition: 'BB',
    villainPosition: 'UTG',
    villainArchetype: 'Nit',
    villainRangeStr: 'QQ, 99, 55, AsKs, AsJs, AsTs, KsJs, KsTs, JsTs, AsQs, AQ, KQ',
    villainRangeLabel: 'Nit River Value-Heavy Range',
    potBB: 44.0,
    toCallBB: 22.0,
    heroStackBB: 68.0,
    villainStackBB: 46.0,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: false,
  },
  {
    id: 'curated-df-3',
    title: 'River Hero Call vs LAG with Nut Flush Blocker',
    track: 'defense',
    difficulty: 'Pro',
    prompt: 'Board is A♦ J♥ 7♥ 3♣ 2♥. LAG villain bets 12 BB into 18 BB (66% pot). You hold A♥ 9♣ (Top Pair + A♥ blocker).',
    villainActionSummary: 'LAG bets 12.0 BB (66% pot)',
    keyTakeaway:
      'Holding the A♥ removes Villain’s nut flushes while beating all missed straight draws and lower Ax value/bluffs from a LAG range — an exemplary +EV bluff-catcher.',
    heroCardsStr: 'Ah 9c',
    boardStr: 'Ad Jh 7h 3c 2h',
    heroPosition: 'BB',
    villainPosition: 'BTN',
    villainArchetype: 'LAG',
    villainRangeStr: SANDBOX_RANGE_PRESETS.find((p) => p.id === 'btn_open')!.rangeString,
    villainRangeLabel: 'BTN LAG River Range',
    potBB: 30.0,
    toCallBB: 12.0,
    heroStackBB: 76.0,
    villainStackBB: 64.0,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: false,
  },
  {
    id: 'curated-df-4',
    title: 'River Value Raise with the Nut Straight',
    track: 'defense',
    difficulty: 'Intermediate',
    prompt: 'Board is K♣ Q♦ 9♠ 5♥ 2♣. CO bets 10 BB into 16 BB on the river. You hold J♠ T♠ (Nut Straight).',
    villainActionSummary: 'CO bets 10.0 BB (62% pot)',
    keyTakeaway:
      'Never just flat the effective nuts on a rainbow river against a value-betting range of sets, two pair, and top pair — raise to maximize value extraction.',
    heroCardsStr: 'Js Ts',
    boardStr: 'Kc Qd 9s 5h 2c',
    heroPosition: 'BTN',
    villainPosition: 'CO',
    villainArchetype: 'TAG',
    villainRangeStr: 'KK, QQ, 99, KQ, AK, KJs, QJs, K9s, AQs, JTs',
    villainRangeLabel: 'CO River Value Range',
    potBB: 26.0,
    toCallBB: 10.0,
    heroStackBB: 80.0,
    villainStackBB: 70.0,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: true,
  },
];

function hydrateCuratedDrill(bp: CuratedDrillBlueprint): DrillScenario {
  const heroCards = parseCards(bp.heroCardsStr) as [Card, Card];
  const board = bp.boardStr ? parseCards(bp.boardStr) : [];
  const street: Street =
    board.length === 0 ? 'preflop' : board.length === 3 ? 'flop' : board.length === 4 ? 'turn' : 'river';

  const spot: CoachSpotInput = {
    street,
    heroCards,
    board,
    heroPosition: bp.heroPosition,
    villainPosition: bp.villainPosition,
    villainArchetype: bp.villainArchetype,
    villainRange: bp.villainRangeStr ? parseRangeString(bp.villainRangeStr) : undefined,
    villainRangeLabel: bp.villainRangeLabel,
    pot: bp.potBB,
    toCall: bp.toCallBB,
    heroStack: bp.heroStackBB,
    villainStack: bp.villainStackBB,
    bigBlind: 1,
    facingBetCount: bp.facingBetCount,
    isPreflopAggressor: bp.isPreflopAggressor,
    isInPosition: bp.isInPosition,
    seed: bp.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 17),
  };

  const evaluation = evaluateSpot(spot);

  return {
    id: bp.id,
    title: bp.title,
    track: bp.track,
    difficulty: bp.difficulty,
    isProcedural: false,
    prompt: bp.prompt,
    villainActionSummary: bp.villainActionSummary,
    keyTakeaway: bp.keyTakeaway,
    spot,
    evaluation,
  };
}

let _cachedCurated: DrillScenario[] | null = null;

export function getCuratedDrills(track?: DrillTrack): DrillScenario[] {
  if (!_cachedCurated) {
    _cachedCurated = CURATED_BLUEPRINTS.map(hydrateCuratedDrill);
  }
  return track ? _cachedCurated.filter((d) => d.track === track) : _cachedCurated;
}

const POSTFLOP_POSITION_ORDER: readonly Position[] = [
  'SB',
  'BB',
  'UTG',
  'UTG+1',
  'MP',
  'LJ',
  'HJ',
  'CO',
  'BTN',
];

function isPositionIP(hero: Position, villain: Position): boolean {
  return POSTFLOP_POSITION_ORDER.indexOf(hero) > POSTFLOP_POSITION_ORDER.indexOf(villain);
}

/**
 * Infinite seeded procedural scenario generator.
 * Creates realistic poker spots for any of the 3 tracks and solves them live via coach.ts.
 */
export function generateProceduralDrill(
  track: DrillTrack,
  seed: number = Date.now()
): DrillScenario {
  const rng = new SeededRNG(seed);
  const deck = rng.shuffle(createDeck());
  const heroCards: [Card, Card] = [deck[0], deck[1]];
  const archetypes: BotArchetype[] = ['TAG', 'LAG', 'Nit', 'Calling Station', 'GTO-Balanced'];
  const villainArchetype = rng.pick(archetypes);
  const difficulties: DrillDifficulty[] = ['Intermediate', 'Advanced', 'Pro'];

  if (track === 'preflop') {
    const scenarioKind = rng.nextInt(3); // 0=RFI, 1=Facing Open, 2=Facing 3-Bet
    const stackDepth = rng.pick([20, 50, 100, 100, 200]);

    let heroPosition: Position;
    let villainPosition: Position;
    let potBB: number;
    let toCallBB: number;
    let facingBetCount: number;
    let villainActionSummary: string;
    let prompt: string;
    let difficulty: DrillDifficulty;

    if (scenarioKind === 0) {
      heroPosition = rng.pick(['UTG', 'HJ', 'CO', 'BTN', 'SB'] as Position[]);
      villainPosition = 'BB';
      potBB = 1.5;
      toCallBB = 0;
      facingBetCount = 0;
      villainActionSummary = `Folded to ${heroPosition} (${stackDepth} BB)`;
      prompt = `Action folds to you in ${heroPosition} at ${stackDepth} BB effective. Choose your optimal preflop action.`;
      difficulty = stackDepth === 20 ? 'Advanced' : 'Intermediate';
    } else if (scenarioKind === 1) {
      const pairs: [Position, Position][] = [
        ['CO', 'UTG'],
        ['BTN', 'CO'],
        ['BTN', 'HJ'],
        ['SB', 'BTN'],
        ['BB', 'BTN'],
        ['BB', 'CO'],
      ];
      [heroPosition, villainPosition] = rng.pick(pairs);
      const openSize = rng.pick([2.2, 2.5, 3.0]);
      potBB = Number((1.5 + openSize).toFixed(1));
      toCallBB = heroPosition === 'BB' ? Number((openSize - 1).toFixed(1)) : heroPosition === 'SB' ? Number((openSize - 0.5).toFixed(1)) : openSize;
      facingBetCount = 1;
      villainActionSummary = `${villainPosition} (${villainArchetype}) opens ${openSize} BB`;
      prompt = `${villainPosition} (${villainArchetype}) opens to ${openSize} BB at ${stackDepth} BB effective. You are in ${heroPosition}.`;
      difficulty = 'Intermediate';
    } else {
      const pairs: [Position, Position][] = [
        ['UTG', 'CO'],
        ['CO', 'BTN'],
        ['BTN', 'SB'],
        ['HJ', 'BTN'],
      ];
      [heroPosition, villainPosition] = rng.pick(pairs);
      const threeBetTo = rng.pick([8.0, 9.0, 10.0]);
      potBB = Number((1.5 + 2.5 + threeBetTo).toFixed(1));
      toCallBB = Number((threeBetTo - 2.5).toFixed(1));
      facingBetCount = 2;
      villainActionSummary = `${villainPosition} (${villainArchetype}) 3-bets to ${threeBetTo} BB`;
      prompt = `You opened ${heroPosition} to 2.5 BB and ${villainPosition} (${villainArchetype}) 3-bets to ${threeBetTo} BB at ${stackDepth} BB effective.`;
      difficulty = 'Pro';
    }

    const spot: CoachSpotInput = {
      street: 'preflop',
      heroCards,
      board: [],
      heroPosition,
      villainPosition,
      villainArchetype,
      pot: potBB,
      toCall: toCallBB,
      heroStack: stackDepth,
      villainStack: stackDepth,
      bigBlind: 1,
      facingBetCount,
      isPreflopAggressor: scenarioKind === 2,
      isInPosition: isPositionIP(heroPosition, villainPosition),
      seed,
    };

    const evaluation = evaluateSpot(spot);
    return {
      id: `proc-pf-${seed}`,
      title: `Procedural Preflop — ${heroPosition} ${facingBetCount === 0 ? 'RFI' : facingBetCount === 1 ? `vs ${villainPosition} Open` : `vs ${villainPosition} 3-Bet`}`,
      track: 'preflop',
      difficulty,
      isProcedural: true,
      prompt,
      villainActionSummary,
      keyTakeaway: evaluation.summary,
      spot,
      evaluation,
    };
  }

  if (track === 'postflop_cbet') {
    const isTurn = rng.next() > 0.65;
    const board = deck.slice(2, isTurn ? 6 : 5);
    const heroPosition = rng.pick(['CO', 'BTN', 'HJ'] as Position[]);
    const villainPosition: Position = heroPosition === 'BTN' ? 'BB' : rng.pick(['BB', 'BTN'] as Position[]);
    const potBB = isTurn ? rng.pick([12, 16, 22]) : rng.pick([5.5, 6.5, 8.0, 14.0]);
    const effStack = rng.pick([45, 75, 92]);
    const cappedRange = parseRangeString(
      SANDBOX_RANGE_PRESETS.find((p) => p.id === 'capped_call')!.rangeString
    );

    const spot: CoachSpotInput = {
      street: isTurn ? 'turn' : 'flop',
      heroCards,
      board,
      heroPosition,
      villainPosition,
      villainArchetype,
      villainRange: cappedRange,
      villainRangeLabel: `${villainPosition} Calling Range (${villainArchetype})`,
      pot: potBB,
      toCall: 0,
      heroStack: effStack,
      villainStack: effStack,
      bigBlind: 1,
      facingBetCount: 0,
      isPreflopAggressor: true,
      isInPosition: isPositionIP(heroPosition, villainPosition),
      seed,
    };

    const evaluation = evaluateSpot(spot);
    return {
      id: `proc-cb-${seed}`,
      title: `Procedural ${isTurn ? 'Turn Barrel' : 'Flop C-Bet'} — ${evaluation.boardTexture.wetness.toUpperCase()} Texture`,
      track: 'postflop_cbet',
      difficulty: isTurn ? 'Advanced' : rng.pick(difficulties.slice(0, 2)),
      isProcedural: true,
      prompt: `You are the preflop aggressor in ${heroPosition}. ${villainPosition} (${villainArchetype}) checks to you on the ${isTurn ? 'turn' : 'flop'} in a ${potBB} BB pot.`,
      villainActionSummary: `${villainPosition} checks (${potBB} BB pot)`,
      keyTakeaway: evaluation.summary,
      spot,
      evaluation,
    };
  }

  // Track 3: Defense & Bluff-Catching (Turn or River facing a bet)
  const isRiver = rng.next() > 0.35;
  const board = deck.slice(2, isRiver ? 7 : 6);
  const defenseMatchups: ReadonlyArray<{ hero: Position; villain: Position }> = [
    { hero: 'BB', villain: 'BTN' },
    { hero: 'BB', villain: 'CO' },
    { hero: 'BB', villain: 'HJ' },
    { hero: 'BTN', villain: 'CO' },
    { hero: 'BTN', villain: 'HJ' },
    { hero: 'CO', villain: 'HJ' },
    { hero: 'CO', villain: 'UTG' },
    { hero: 'SB', villain: 'BTN' },
  ];
  const { hero: heroPosition, villain: villainPosition } = rng.pick(defenseMatchups);
  const potBeforeBet = isRiver ? rng.pick([14, 18, 24, 30]) : rng.pick([10, 14, 18]);
  const betFrac = rng.pick([0.33, 0.5, 0.66, 0.85, 1.0]);
  const betSizeBB = Math.max(2, Math.round(potBeforeBet * betFrac * 2) / 2);
  const totalPotBB = Number((potBeforeBet + betSizeBB).toFixed(1));
  const effStack = rng.pick([40, 65, 85]);

  const vPreset = rng.pick(['btn_open', 'co_open', 'three_bet_polar']);
  const vRange = parseRangeString(
    SANDBOX_RANGE_PRESETS.find((p) => p.id === vPreset)!.rangeString
  );

  const spot: CoachSpotInput = {
    street: isRiver ? 'river' : 'turn',
    heroCards,
    board,
    heroPosition,
    villainPosition,
    villainArchetype,
    villainRange: vRange,
    villainRangeLabel: `${villainPosition} ${isRiver ? 'River' : 'Turn'} Betting Range (${villainArchetype})`,
    pot: totalPotBB,
    toCall: betSizeBB,
    heroStack: effStack,
    villainStack: effStack,
    bigBlind: 1,
    facingBetCount: 1,
    isPreflopAggressor: false,
    isInPosition: isPositionIP(heroPosition, villainPosition),
    seed,
  };

  const evaluation = evaluateSpot(spot);
  return {
    id: `proc-df-${seed}`,
    title: `Procedural ${isRiver ? 'River Bluff-Catcher' : 'Turn Defense'} (${Math.round(betFrac * 100)}% Pot Bet)`,
    track: 'defense',
    difficulty: isRiver ? 'Pro' : 'Advanced',
    isProcedural: true,
    prompt: `${villainPosition} (${villainArchetype}) fires ${betSizeBB} BB (${Math.round(betFrac * 100)}% pot) on the ${isRiver ? 'river' : 'turn'}. Pot is now ${totalPotBB} BB. Decide how to defend from ${heroPosition}.`,
    villainActionSummary: `${villainPosition} bets ${betSizeBB} BB (${Math.round(betFrac * 100)}% pot)`,
    keyTakeaway: evaluation.summary,
    spot,
    evaluation,
  };
}

// ============================================================================
// Persistent Drill Stats (localStorage)
// ============================================================================

export interface DrillStats {
  totalAttempts: number;
  currentStreak: number;
  bestStreak: number;
  totalEvLossBB: number;
  gradeCounts: Record<DecisionGrade, number>;
  trackAttempts: Record<DrillTrack, number>;
  trackCorrect: Record<DrillTrack, number>;
}

export const DRILL_STATS_STORAGE_KEY = 'nlhe_trainer_drill_stats_v1';

export function createEmptyDrillStats(): DrillStats {
  return {
    totalAttempts: 0,
    currentStreak: 0,
    bestStreak: 0,
    totalEvLossBB: 0,
    gradeCounts: { S: 0, A: 0, B: 0, C: 0, D: 0 },
    trackAttempts: { preflop: 0, postflop_cbet: 0, defense: 0 },
    trackCorrect: { preflop: 0, postflop_cbet: 0, defense: 0 },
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

function nonNegInt(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : 0;
}

function nonNegFloat(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.round(val * 100) / 100
    : 0;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function loadDrillStats(): DrillStats {
  const storage = getSafeStorage();
  if (!storage) return createEmptyDrillStats();
  try {
    const raw = storage.getItem(DRILL_STATS_STORAGE_KEY);
    if (!raw) return createEmptyDrillStats();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return createEmptyDrillStats();

    const gc = isRecord(parsed.gradeCounts) ? parsed.gradeCounts : {};
    const ta = isRecord(parsed.trackAttempts) ? parsed.trackAttempts : {};
    const tc = isRecord(parsed.trackCorrect) ? parsed.trackCorrect : {};

    return {
      totalAttempts: nonNegInt(parsed.totalAttempts),
      currentStreak: nonNegInt(parsed.currentStreak),
      bestStreak: nonNegInt(parsed.bestStreak),
      totalEvLossBB: nonNegFloat(parsed.totalEvLossBB),
      gradeCounts: {
        S: nonNegInt(gc.S),
        A: nonNegInt(gc.A),
        B: nonNegInt(gc.B),
        C: nonNegInt(gc.C),
        D: nonNegInt(gc.D),
      },
      trackAttempts: {
        preflop: nonNegInt(ta.preflop),
        postflop_cbet: nonNegInt(ta.postflop_cbet),
        defense: nonNegInt(ta.defense),
      },
      trackCorrect: {
        preflop: nonNegInt(tc.preflop),
        postflop_cbet: nonNegInt(tc.postflop_cbet),
        defense: nonNegInt(tc.defense),
      },
    };
  } catch {
    return createEmptyDrillStats();
  }
}

export function saveDrillStats(stats: DrillStats): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(DRILL_STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function recordDrillAttempt(
  prev: DrillStats,
  track: DrillTrack,
  grade: DecisionGrade,
  evLossBB: number
): DrillStats {
  const isSuccess = grade === 'S' || grade === 'A';
  const nextStreak = isSuccess ? prev.currentStreak + 1 : 0;
  const next: DrillStats = {
    totalAttempts: prev.totalAttempts + 1,
    currentStreak: nextStreak,
    bestStreak: Math.max(prev.bestStreak, nextStreak),
    totalEvLossBB: Math.round((prev.totalEvLossBB + evLossBB) * 100) / 100,
    gradeCounts: {
      ...prev.gradeCounts,
      [grade]: prev.gradeCounts[grade] + 1,
    },
    trackAttempts: {
      ...prev.trackAttempts,
      [track]: prev.trackAttempts[track] + 1,
    },
    trackCorrect: {
      ...prev.trackCorrect,
      [track]: prev.trackCorrect[track] + (isSuccess ? 1 : 0),
    },
  };
  saveDrillStats(next);
  return next;
}

export function resetDrillStats(): DrillStats {
  const empty = createEmptyDrillStats();
  saveDrillStats(empty);
  return empty;
}

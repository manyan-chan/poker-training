import { BotArchetype, DEFAULT_FACING_OPEN_3BET, DEFAULT_RFI_STRINGS } from './ranges';

export type TableSize = 2 | 6 | 9;
export type GameFormat = 'cash' | 'tournament';

export interface TableConfig {
  tableSize: TableSize;
  gameFormat: GameFormat;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  startingStackBB: number;
  rakePct: number;
  rakeCapBB: number;
  fourColorDeck: boolean;
  showPotOddsInline: boolean;
  autoNextHand: boolean;
  botLineup: BotArchetype[];
  customRangeStrings: Record<string, string>;
}

export const CONFIG_STORAGE_KEY = 'nlhe_trainer_rules_config_v1';

export const DEFAULT_BOT_LINEUP: BotArchetype[] = [
  'TAG',
  'LAG',
  'GTO-Balanced',
  'Calling Station',
  'Nit',
  'TAG',
  'LAG',
  'GTO-Balanced',
];

export const DEFAULT_TABLE_CONFIG: TableConfig = {
  tableSize: 6,
  gameFormat: 'cash',
  smallBlind: 0.5,
  bigBlind: 1,
  ante: 0,
  startingStackBB: 100,
  rakePct: 5,
  rakeCapBB: 3,
  fourColorDeck: true,
  showPotOddsInline: true,
  autoNextHand: true,
  botLineup: [...DEFAULT_BOT_LINEUP],
  customRangeStrings: {
    rfi_UTG: DEFAULT_RFI_STRINGS.UTG,
    rfi_HJ: DEFAULT_RFI_STRINGS.HJ,
    rfi_CO: DEFAULT_RFI_STRINGS.CO,
    rfi_BTN: DEFAULT_RFI_STRINGS.BTN,
    rfi_SB: DEFAULT_RFI_STRINGS.SB,
    threeBet_BTN: DEFAULT_FACING_OPEN_3BET.BTN,
    threeBet_BB: DEFAULT_FACING_OPEN_3BET.BB,
  },
};

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access errors in private browsing or SSR/Node
  }
  return null;
}

const VALID_ARCHETYPES = new Set<BotArchetype>([
  'TAG',
  'LAG',
  'Nit',
  'Calling Station',
  'GTO-Balanced',
]);

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function finiteClamp(
  val: unknown,
  fallback: number,
  min: number,
  max: number
): number {
  if (typeof val !== 'number' && (typeof val !== 'string' || val.trim() === '')) {
    return fallback;
  }
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeTableConfig(raw: unknown): TableConfig {
  if (!isPlainObject(raw)) {
    return cloneConfig(DEFAULT_TABLE_CONFIG);
  }

  const tableSize: TableSize =
    raw.tableSize === 2 || raw.tableSize === 6 || raw.tableSize === 9
      ? raw.tableSize
      : DEFAULT_TABLE_CONFIG.tableSize;

  const gameFormat: GameFormat =
    raw.gameFormat === 'tournament' ? 'tournament' : 'cash';

  const bigBlind = finiteClamp(
    raw.bigBlind,
    DEFAULT_TABLE_CONFIG.bigBlind,
    1,
    10000
  );
  // Enforce 0.5 <= SB <= BB
  const smallBlind = Math.min(
    bigBlind,
    finiteClamp(raw.smallBlind, Math.min(DEFAULT_TABLE_CONFIG.smallBlind, bigBlind), 0.5, bigBlind)
  );
  const startingStackBB = finiteClamp(
    raw.startingStackBB,
    DEFAULT_TABLE_CONFIG.startingStackBB,
    10,
    500
  );
  // Enforce 0 <= ante < starting stack (capped at 25% of starting stack)
  const maxAnte = Math.max(0, Math.round(startingStackBB * bigBlind * 0.25 * 100) / 100);
  const ante = finiteClamp(raw.ante, DEFAULT_TABLE_CONFIG.ante, 0, maxAnte);
  const rakePct = finiteClamp(raw.rakePct, DEFAULT_TABLE_CONFIG.rakePct, 0, 15);
  const rakeCapBB = finiteClamp(raw.rakeCapBB, DEFAULT_TABLE_CONFIG.rakeCapBB, 0, 20);

  const fourColorDeck =
    typeof raw.fourColorDeck === 'boolean'
      ? raw.fourColorDeck
      : DEFAULT_TABLE_CONFIG.fourColorDeck;
  const showPotOddsInline =
    typeof raw.showPotOddsInline === 'boolean'
      ? raw.showPotOddsInline
      : DEFAULT_TABLE_CONFIG.showPotOddsInline;
  const autoNextHand =
    typeof raw.autoNextHand === 'boolean'
      ? raw.autoNextHand
      : DEFAULT_TABLE_CONFIG.autoNextHand;

  const validatedLineup: BotArchetype[] = Array.isArray(raw.botLineup)
    ? raw.botLineup.filter(
        (item): item is BotArchetype =>
          typeof item === 'string' && VALID_ARCHETYPES.has(item as BotArchetype)
      )
    : [];
  const botLineup =
    validatedLineup.length > 0 ? validatedLineup : [...DEFAULT_BOT_LINEUP];

  const customRangeStrings: Record<string, string> = {
    ...DEFAULT_TABLE_CONFIG.customRangeStrings,
  };
  if (isPlainObject(raw.customRangeStrings)) {
    for (const [k, v] of Object.entries(raw.customRangeStrings)) {
      if (typeof v === 'string') {
        customRangeStrings[k] = v;
      }
    }
  }

  return {
    tableSize,
    gameFormat,
    smallBlind,
    bigBlind,
    ante,
    startingStackBB,
    rakePct,
    rakeCapBB,
    fourColorDeck,
    showPotOddsInline,
    autoNextHand,
    botLineup,
    customRangeStrings,
  };
}

export function loadTableConfig(): TableConfig {
  const storage = getSafeStorage();
  if (!storage) return cloneConfig(DEFAULT_TABLE_CONFIG);

  try {
    const raw = storage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_TABLE_CONFIG);
    const parsed: unknown = JSON.parse(raw);
    return sanitizeTableConfig(parsed);
  } catch {
    return cloneConfig(DEFAULT_TABLE_CONFIG);
  }
}

export function saveTableConfig(config: TableConfig): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore quota errors
  }
}

export function resetTableConfig(): TableConfig {
  const fresh = cloneConfig(DEFAULT_TABLE_CONFIG);
  saveTableConfig(fresh);
  return fresh;
}

export function cloneConfig(cfg: TableConfig): TableConfig {
  return {
    ...cfg,
    botLineup: [...cfg.botLineup],
    customRangeStrings: { ...cfg.customRangeStrings },
  };
}

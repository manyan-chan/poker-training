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

export function loadTableConfig(): TableConfig {
  const storage = getSafeStorage();
  if (!storage) return cloneConfig(DEFAULT_TABLE_CONFIG);

  try {
    const raw = storage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return cloneConfig(DEFAULT_TABLE_CONFIG);
    const parsed = JSON.parse(raw) as Partial<TableConfig>;
    return {
      ...DEFAULT_TABLE_CONFIG,
      ...parsed,
      tableSize: parsed.tableSize === 2 || parsed.tableSize === 6 || parsed.tableSize === 9 ? parsed.tableSize : 6,
      gameFormat: parsed.gameFormat === 'tournament' ? 'tournament' : 'cash',
      smallBlind: Math.max(0.5, Number(parsed.smallBlind ?? DEFAULT_TABLE_CONFIG.smallBlind)),
      bigBlind: Math.max(1, Number(parsed.bigBlind ?? DEFAULT_TABLE_CONFIG.bigBlind)),
      ante: Math.max(0, Number(parsed.ante ?? DEFAULT_TABLE_CONFIG.ante)),
      startingStackBB: Math.max(10, Math.min(500, Number(parsed.startingStackBB ?? DEFAULT_TABLE_CONFIG.startingStackBB))),
      rakePct: Math.max(0, Math.min(15, Number(parsed.rakePct ?? DEFAULT_TABLE_CONFIG.rakePct))),
      rakeCapBB: Math.max(0, Math.min(20, Number(parsed.rakeCapBB ?? DEFAULT_TABLE_CONFIG.rakeCapBB))),
      botLineup:
        Array.isArray(parsed.botLineup) && parsed.botLineup.length >= 1
          ? parsed.botLineup
          : [...DEFAULT_BOT_LINEUP],
      customRangeStrings: {
        ...DEFAULT_TABLE_CONFIG.customRangeStrings,
        ...(parsed.customRangeStrings ?? {}),
      },
    };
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

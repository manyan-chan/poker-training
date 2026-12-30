import { RANK_TO_CHAR, SUIT_SYMBOLS } from '../engine/cards';
import { SkillCategory, Street, TacticalStance } from '../engine/coach';
import { DrillDifficulty, DrillTrack } from '../engine/drills';
import { BotArchetype } from '../engine/ranges';
import { CURATED_DRILLS_ZH, CuratedDrillZh } from './drillsZh';
import { Locale } from './LocaleContext';

const RANK_NAME_ZH: Record<string, string> = {
  Ace: 'A',
  King: 'K',
  Queen: 'Q',
  Jack: 'J',
  Ten: '10',
  Nine: '9',
  Eight: '8',
  Seven: '7',
  Six: '6',
  Five: '5',
  Four: '4',
  Three: '3',
  Two: '2',
};

const RANK_PLURAL_ZH: Record<string, string> = {
  Aces: 'A',
  Kings: 'K',
  Queens: 'Q',
  Jacks: 'J',
  Tens: '10',
  Nines: '9',
  Eights: '8',
  Sevens: '7',
  Sixes: '6',
  Fives: '5',
  Fours: '4',
  Threes: '3',
  Twos: '2',
};

const WETNESS_ZH: Record<string, string> = {
  wet: '濕潤',
  medium: '中等協調',
  dry: '乾燥',
  WET: '濕潤',
  MEDIUM: '中等協調',
  DRY: '乾燥',
};

export function localizeStreet(street: Street | string, locale: Locale): string {
  if (locale !== 'zh-Hant') return street;
  switch (street.toLowerCase()) {
    case 'preflop':
    case 'pre':
      return '翻牌前';
    case 'flop':
    case 'flo':
      return '翻牌';
    case 'turn':
    case 'tur':
      return '轉牌';
    case 'river':
    case 'riv':
      return '河牌';
    default:
      return street;
  }
}

export function localizeStreetShort(street: Street | string, locale: Locale): string {
  if (locale !== 'zh-Hant') return street.slice(0, 3).toUpperCase();
  return localizeStreet(street, locale);
}

export function localizeStance(stance: TacticalStance, locale: Locale): string {
  if (locale !== 'zh-Hant') return stance;
  switch (stance) {
    case 'Value Push':
      return '積極榨取價值';
    case 'Balanced Play':
      return '均衡策略';
    case 'Cautious / Pot Control':
      return '謹慎控池';
    case 'Disciplined Fold':
      return '紀律棄牌';
  }
}

export function localizeSkillCategory(cat: SkillCategory, locale: Locale): string {
  if (locale !== 'zh-Hant') {
    const en: Record<SkillCategory, string> = {
      preflop: 'Preflop Ranges & 3-Betting',
      value_sizing: 'Value Betting & Bet Sizing',
      aggression: 'C-Betting, Semi-Bluffs & Bluffs',
      defense: 'Pot Odds, MDF & Bluff-Catching',
    };
    return en[cat];
  }
  const zh: Record<SkillCategory, string> = {
    preflop: '翻牌前範圍與 3-Bet',
    value_sizing: '價值下注與尺度控制',
    aggression: '持續下注、半詐唬與詐唬',
    defense: '底池賠率、MDF 與抓詐',
  };
  return zh[cat];
}

export function localizeDrillTrack(
  track: DrillTrack,
  locale: Locale
): { title: string; shortTitle: string; subtitle: string } {
  if (locale !== 'zh-Hant') {
    const en: Record<DrillTrack, { title: string; shortTitle: string; subtitle: string }> = {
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
    return en[track];
  }
  const zh: Record<DrillTrack, { title: string; shortTitle: string; subtitle: string }> = {
    preflop: {
      title: '翻牌前範圍與 3-Bet',
      shortTitle: '翻牌前 & 3-Bet',
      subtitle: '率先加注門檻、3-Bet/4-Bet 範圍結構與擠壓紀律。',
    },
    postflop_cbet: {
      title: '翻牌後 C-Bet 與尺度',
      shortTitle: 'C-Bet 與尺度',
      subtitle: '牌面結構判讀、範圍優勢、價值與半詐唬下注尺度。',
    },
    defense: {
      title: '防守與河牌抓詐',
      shortTitle: '防守與 MDF',
      subtitle: '運用底池賠率、MDF 與堅果阻擋牌應對轉牌與河牌重注。',
    },
  };
  return zh[track];
}

export function localizeDifficulty(diff: DrillDifficulty, locale: Locale): string {
  if (locale !== 'zh-Hant') return diff;
  switch (diff) {
    case 'Intermediate':
      return '進階';
    case 'Advanced':
      return '高階';
    case 'Pro':
      return '職業級';
  }
}

export function localizeArchetype(arch: BotArchetype | string, locale: Locale): string {
  if (locale !== 'zh-Hant') return arch;
  switch (arch) {
    case 'TAG':
      return '緊兇 TAG';
    case 'LAG':
      return '鬆兇 LAG';
    case 'Nit':
      return '超緊 Nit';
    case 'Calling Station':
      return '跟注站';
    case 'GTO-Balanced':
      return 'GTO 均衡';
    case 'Hero':
      return 'Hero (你)';
    default:
      return arch;
  }
}

export function localizeArchetypeShort(arch: BotArchetype | string, locale: Locale): string {
  if (locale !== 'zh-Hant') {
    if (arch === 'Calling Station') return 'Station';
    if (arch === 'GTO-Balanced') return 'GTO';
    return arch;
  }
  switch (arch) {
    case 'TAG':
      return '緊兇';
    case 'LAG':
      return '鬆兇';
    case 'Nit':
      return '超緊';
    case 'Calling Station':
      return '跟注站';
    case 'GTO-Balanced':
      return 'GTO';
    default:
      return arch;
  }
}

export function localizeBotProfile(
  arch: BotArchetype,
  fallbackTagline: string,
  fallbackDesc: string,
  locale: Locale
): { tagline: string; description: string } {
  if (locale !== 'zh-Hant') {
    return { tagline: fallbackTagline, description: fallbackDesc };
  }
  const map: Record<BotArchetype, { tagline: string; description: string }> = {
    TAG: {
      tagline: '緊兇型',
      description: '翻牌前選牌嚴謹，價值下注有紀律，持續下注頻率均衡。',
    },
    LAG: {
      tagline: '鬆兇型',
      description: '開池範圍較寬，頻繁 3-Bet 與多街連續開火，詐唬頻率高。',
    },
    Nit: {
      tagline: '超緊岩石型',
      description: '幾乎只玩頂級強牌，極少詐唬，面對重注時容易過度棄牌。',
    },
    'Calling Station': {
      tagline: '鬆弱跟注站',
      description: '翻牌前後跟注極寬，很少棄掉頂對或中對，詐唬頻率低。',
    },
    'GTO-Balanced': {
      tagline: '求解器基準型',
      description: '接近 GTO 理論頻率，防守接近 MDF，混合價值牌與阻擋牌。',
    },
  };
  return map[arch];
}

export function localizeRangePresetName(id: string, fallback: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return fallback;
  const map: Record<string, string> = {
    utg_open: 'UTG 開池 (~17%)',
    hj_open: 'HJ 開池 (~23%)',
    co_open: 'CO 開池 (~29%)',
    btn_open: 'BTN 開池 (~45%)',
    three_bet_polar: '3-Bet 範圍 (~10%)',
    bb_defend: 'BB 防守 vs BTN (~52%)',
    capped_call: '封頂跟注範圍',
    station_wide: '跟注站寬範圍 (~48%)',
    premium_top10: '前 10% 頂級範圍',
  };
  return map[id] ?? fallback;
}

export function localizeEditableRangeLabel(key: string, fallback: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return fallback;
  const map: Record<string, string> = {
    rfi_UTG: 'UTG 率先加注 (RFI)',
    rfi_HJ: 'HJ 率先加注 (RFI)',
    rfi_CO: 'CO 率先加注 (RFI)',
    rfi_BTN: 'BTN 率先加注 (RFI)',
    rfi_SB: 'SB 率先加注 (RFI)',
    threeBet_BTN: 'BTN 面對開池 3-Bet',
    threeBet_BB: 'BB 面對開池 3-Bet',
  };
  return map[key] ?? fallback;
}

export function localizePlayerName(name: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return name;
  if (name === 'Hero (You)' || name === 'Hero') return 'Hero (你)';
  return name;
}

export function localizeActionBadge(label: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return label;
  return label
    .replace(/^FOLD$/, '棄牌')
    .replace(/^CHECK$/, '過牌')
    .replace(/^CALL\b/, '跟注')
    .replace(/^BET\b/, '下注')
    .replace(/^RAISE\b/, '加注')
    .replace(/^ALL-IN\b/, '全下')
    .replace(/^Ante\b/, '前注');
}

export function localizeActionLabel(label: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return label;
  let m: RegExpMatchArray | null;
  if (label === 'Fold') return '棄牌';
  if (label === 'Check') return '過牌';
  if ((m = label.match(/^Call (.+) BB$/))) return `跟注 ${m[1]} BB`;
  if ((m = label.match(/^Open Raise to (.+) BB$/))) return `開池加注至 ${m[1]} BB`;
  if ((m = label.match(/^3-Bet to (.+) BB$/))) return `3-Bet 至 ${m[1]} BB`;
  if ((m = label.match(/^4-Bet to (.+) BB$/))) return `4-Bet 至 ${m[1]} BB`;
  if ((m = label.match(/^Raise to (.+) BB$/))) return `加注至 ${m[1]} BB`;
  if ((m = label.match(/^All-In \((.+) BB\)$/))) return `全下 (${m[1]} BB)`;
  if ((m = label.match(/^Bet (\d+)% Pot \((.+) BB\)$/))) return `下注 ${m[1]}% 底池 (${m[2]} BB)`;
  return label;
}

export function localizeActionShort(label: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return label;
  let m: RegExpMatchArray | null;
  if (label === 'Fold') return '棄牌';
  if (label === 'Check') return '過牌';
  if (label === 'Call') return '跟注';
  if (label === 'Open Raise') return '開池加注';
  if (label === 'Raise') return '加注';
  if (label === 'All-In') return '全下';
  if (label === 'Bet Pot') return '滿池下注';
  if ((m = label.match(/^Bet (\d+)%$/))) return `下注 ${m[1]}%`;
  return label;
}

export function localizeHandLabel(label: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return label;
  let m: RegExpMatchArray | null;

  if (label === 'Opponents Folded') return '對手皆已棄牌';
  if (label === 'Winner') return '勝出';
  if ((m = label.match(/^(.+) \(Preflop\)$/))) return `${m[1]}（翻牌前）`;
  if ((m = label.match(/^Straight Flush, (\w+)-High$/))) {
    return m[1] === 'Ace'
      ? '皇家同花順'
      : `同花順（${RANK_NAME_ZH[m[1]] ?? m[1]} 高）`;
  }
  if ((m = label.match(/^Four of a Kind, (\w+)$/))) {
    return `鐵支（${RANK_PLURAL_ZH[m[1]] ?? m[1]}）`;
  }
  if ((m = label.match(/^Full House, (\w+) full of (\w+)$/))) {
    return `葫蘆（${RANK_PLURAL_ZH[m[1]] ?? m[1]} 帶 ${RANK_PLURAL_ZH[m[2]] ?? m[2]}）`;
  }
  if ((m = label.match(/^Flush, (\w+)-High$/))) {
    return `同花（${RANK_NAME_ZH[m[1]] ?? m[1]} 高）`;
  }
  if (label === 'Straight, Five-High (Wheel)') return '順子（A-5 輪子順）';
  if ((m = label.match(/^Straight, (\w+)-High$/))) {
    return `順子（${RANK_NAME_ZH[m[1]] ?? m[1]} 高）`;
  }
  if ((m = label.match(/^Three of a Kind, (\w+)$/))) {
    return `三條（${RANK_PLURAL_ZH[m[1]] ?? m[1]}）`;
  }
  if ((m = label.match(/^Two Pair, (\w+) and (\w+)$/))) {
    return `兩對（${RANK_PLURAL_ZH[m[1]] ?? m[1]} 與 ${RANK_PLURAL_ZH[m[2]] ?? m[2]}）`;
  }
  if ((m = label.match(/^Pair of (\w+)$/))) {
    return `一對 ${RANK_PLURAL_ZH[m[1]] ?? m[1]}`;
  }
  if ((m = label.match(/^(\w+)-High$/))) {
    return `${RANK_NAME_ZH[m[1]] ?? m[1]} 高牌`;
  }
  return label;
}

export function localizeBoardTag(tag: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return tag;
  const map: Record<string, string> = {
    Preflop: '翻牌前',
    Monotone: '單色面',
    '3-Flush': '三張同花',
    'Two-Tone': '雙色面',
    Rainbow: '彩虹面',
    'Trips Board': '公三條',
    Paired: '公對面',
    Connected: '連張牌面',
    'Ace-High': 'A 高牌面',
    'King-High': 'K 高牌面',
    'Low Board': '低牌面',
    'Dynamic / Wet': '動態／濕潤',
    'Semi-Coordinated': '中等協調',
    'Dry / Static': '乾燥／靜態',
  };
  return map[tag] ?? tag;
}

export function localizeDrawSummary(summary: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return summary;
  if (summary === 'River complete (no cards to come)') return '河牌已發完（無後續公共牌）';
  if (summary === 'Preflop') return '翻牌前';
  if (summary === 'No significant draws') return '無明顯聽牌';

  return summary
    .split(' + ')
    .map((part) => {
      let m: RegExpMatchArray | null;
      if (part === 'Nut Flush Draw (9 outs)') return '堅果同花聽牌（9 張補牌）';
      if (part === 'Flush Draw (9 outs)') return '同花聽牌（9 張補牌）';
      if (part === 'Backdoor Flush Draw') return '後門同花聽牌';
      if ((m = part.match(/^Open-Ended Straight Draw \((\d+) outs\)$/)))
        return `兩頭順子聽牌（${m[1]} 張補牌）`;
      if ((m = part.match(/^Double Gutshot Straight Draw \((\d+) outs\)$/)))
        return `雙卡順聽牌（${m[1]} 張補牌）`;
      if (part === 'Gutshot Straight Draw (4 outs)') return '卡順聽牌（4 張補牌）';
      if ((m = part.match(/^Combo Draw \((\d+) clean outs\)$/)))
        return `複合聽牌（${m[1]} 張乾淨補牌）`;
      if ((m = part.match(/^Two Overcards \((.+)\)$/))) return `兩張超牌（${m[1]}）`;
      if ((m = part.match(/^One Overcard \((.+)\)$/))) return `一張超牌（${m[1]}）`;
      return part;
    })
    .join(' + ');
}

export function localizeRangeLabel(label: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return label;

  // Check curated drill range labels & sandbox preset names first
  const direct: Record<string, string> = {
    'Custom Range': '自訂範圍',
    'Custom Matrix': '自訂矩陣',
    'Empty Range': '空白範圍',
    'Capped Calling Range': '封頂跟注範圍',
    'BB Flatting Range': 'BB 跟注範圍',
    'BTN Calling Range': 'BTN 跟注範圍',
    'CO Check-Call Range': 'CO 過牌跟注範圍',
    'BB Continuing Range': 'BB 持續範圍',
    'CO Turn Barrel Range': 'CO 轉牌持續下注範圍',
    'Nit River Value-Heavy Range': 'Nit 河牌偏價值範圍',
    'BTN LAG River Range': 'BTN LAG 河牌範圍',
    'CO River Value Range': 'CO 河牌價值範圍',
    'UTG Open (~17%)': 'UTG 開池 (~17%)',
    'HJ Open (~23%)': 'HJ 開池 (~23%)',
    'CO Open (~29%)': 'CO 開池 (~29%)',
    'BTN Open (~45%)': 'BTN 開池 (~45%)',
    '3-Bet Range (~10%)': '3-Bet 範圍 (~10%)',
    'BB Defend vs BTN (~52%)': 'BB 防守 vs BTN (~52%)',
    'Calling Station (~48%)': '跟注站寬範圍 (~48%)',
    'Top 10% Premium': '前 10% 頂級範圍',
  };
  if (direct[label]) return direct[label];

  let out = label;
  out = out.replace(/ ?\(Narrowed\)/g, '（已收窄）');
  out = out.replace(/ ?\(Calling Station\)/g, '（跟注站）');
  out = out.replace(/ ?\(HUD (\d+\/\d+), (\d+)h\)/g, '（實測 $1・$2 手）');
  out = out.replace(/ ?\(GTO-Balanced\)/g, '（GTO 均衡）');
  out = out.replace(/ ?\(TAG\)/g, '（緊兇）');
  out = out.replace(/ ?\(LAG\)/g, '（鬆兇）');
  out = out.replace(/ ?\(Nit\)/g, '（超緊）');

  out = out
    .replace(/Defense Range/g, '防守範圍')
    .replace(/Open Range/g, '開池範圍')
    .replace(/3-Bet Pot Range/g, '3-Bet 底池範圍')
    .replace(/3-Bet Call Range/g, '跟注 3-Bet 範圍')
    .replace(/3-Bet Range/g, '3-Bet 範圍')
    .replace(/4-Bet\+ Range/g, '4-Bet+ 範圍')
    .replace(/Polarized Raise Range/g, '極化加注範圍')
    .replace(/Aggressor Range/g, '進攻方範圍')
    .replace(/River Betting Range/g, '河牌下注範圍')
    .replace(/Turn Betting Range/g, '轉牌下注範圍')
    .replace(/Betting Range/g, '下注範圍')
    .replace(/Calling Range/g, '跟注範圍')
    .replace(/Continuing Range/g, '持續範圍');

  return out;
}

export function localizeBlockerNote(note: string | undefined | null, locale: Locale): string {
  if (!note) return '';
  if (locale !== 'zh-Hant') return note;
  let m: RegExpMatchArray | null;
  if (note === 'Ace blocker removes 50% of Villain AA and 25% of AK combos.') {
    return 'A 阻擋牌移除對手 50% 的 AA 與 25% 的 AK 組合。';
  }
  if (note === 'King blocker reduces Villain KK and AK combinations.') {
    return 'K 阻擋牌降低對手持有 KK 與 AK 的組合數。';
  }
  if (
    (m = note.match(
      /^Nut flush blocker \(A([♠♥♦♣])\) removes Villain's strongest flush combos\.$/
    ))
  ) {
    return `堅果同花阻擋牌（A${m[1]}）移除對手最強的同花組合。`;
  }
  if (
    (m = note.match(
      /^King-high flush blocker \(K([♠♥♦♣])\) blocks second-nut flushes\.$/
    ))
  ) {
    return `K 高同花阻擋牌（K${m[1]}）阻擋對手次堅果同花組合。`;
  }
  if ((m = note.match(/^Blocks top sets & top-pair combos containing (\w+)\.$/))) {
    return `阻擋包含 ${RANK_NAME_ZH[m[1]] ?? m[1]} 的頂暗三條與頂對組合。`;
  }
  if ((m = note.match(/^Blocks trips\/full-house combos on the paired (\w+) board\.$/))) {
    return `在公對 ${RANK_NAME_ZH[m[1]] ?? m[1]} 牌面上阻擋三條／葫蘆組合。`;
  }
  if (note === 'Neutral card removal — no major nut-combo blockers on this texture.') {
    return '中性阻擋效應 — 在此牌面上無重大堅果組合阻擋。';
  }
  return note;
}

export function localizeRationale(rationale: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return rationale;
  let m: RegExpMatchArray | null;

  // CFR rationales
  if ((m = rationale.match(/^Primary solver-approximated line \((\d+)% frequency in HU SRP tree\)\.$/))) {
    return `求解器近似主線（單挑 SRP 決策樹中頻率 ${m[1]}%）。`;
  }
  if (
    (m = rationale.match(
      /^Mixed solver-approximated line \((\d+)% frequency — near-indifferent EV\)\.$/
    ))
  ) {
    return `求解器近似混合路線（頻率 ${m[1]}% — EV 接近無差異）。`;
  }
  if ((m = rationale.match(/^Low-frequency solver mix \((\d+)%\)\.$/))) {
    return `求解器低頻混合路線（${m[1]}%）。`;
  }
  if (rationale === '0% frequency in approximated CFR tree.') {
    return '於近似 CFR 決策樹中頻率為 0%。';
  }

  // Preflop rationales
  if (rationale === 'Preserves stack against a range that dominates this hand.') {
    return '面對壓制本手牌的範圍，棄牌可保留籌碼。';
  }
  if ((m = rationale.match(/^(\S+) sits cleanly in the (\S+) defending range with strong playability\.$/))) {
    return `${m[1]} 穩定落於 ${m[2]} 的防守範圍內，翻牌後可玩性佳。`;
  }
  if (
    (m = rationale.match(
      /^Calling ([\d.]+) BB with (\S+) loses EV due to reverse implied odds and range disadvantage\.$/
    ))
  ) {
    return `以 ${m[2]} 跟注 ${m[1]} BB 會因反向隱含賠率與範圍劣勢而損耗 EV。`;
  }
  if (rationale === 'Getting sufficient pot odds to realize equity against Villain\'s range.') {
    return '具備足夠底池賠率，可對抗對手範圍實現勝率。';
  }
  if (rationale === 'Realize equity for free from the Big Blind without bloating the pot.') {
    return '在大盲位免費看牌實現勝率，避免膨脹底池。';
  }
  if (
    (m = rationale.match(
      /^(\S+) is a standard (\S+) (open raise|3-bet|4-bet) — applies fold equity and builds the pot with strong equity\/blockers\.$/
    ))
  ) {
    const act = m[3] === 'open raise' ? '開池加注' : m[3] === '3-bet' ? '3-Bet' : '4-Bet';
    return `${m[1]} 屬於標準的 ${m[2]} ${act} — 憑藉強勝率／阻擋牌施加棄牌率並建立底池。`;
  }
  if (
    (m = rationale.match(
      /^(\S+) is outside the profitable (\S+) (open raise|3-bet|4-bet) range and risks getting 3-bet\/4-bet off its equity\.$/
    ))
  ) {
    const act = m[3] === 'open raise' ? '開池加注' : m[3] === '3-bet' ? '3-Bet' : '4-Bet';
    return `${m[1]} 超出有利可圖的 ${m[2]} ${act} 範圍，有被反加注打掉勝率的風險。`;
  }
  if ((m = rationale.match(/^At (\d+) BB effective, jamming denies equity and maximizes fold equity cleanly\.$/))) {
    return `在 ${m[1]} BB 有效籌碼下，直接全下能有效剝奪對手權益並最大化棄牌率。`;
  }
  if (rationale === 'Premium 4-bet/5-bet jam candidate with strong blockers and equity vs calling range.') {
    return '頂級 4-Bet/5-Bet 全下候選牌，兼備強力阻擋牌與對抗跟注範圍的高勝率。';
  }
  if (
    (m = rationale.match(
      /^Over-shoving (\d+) BB deep folds out worse hands and isolates against the top of Villain's range\.$/
    ))
  ) {
    return `在 ${m[1]} BB 深籌碼時過度全下只會打跑更弱的牌，並被對手範圍頂端隔離。`;
  }

  // Postflop facing bet
  if (
    rationale ===
    'Folds at 0.00 BB EV when equity and implied odds fail to meet the price required to continue.'
  ) {
    return '當勝率與隱含賠率不足以支撐跟注價格時，以 0.00 BB EV 棄牌止損。';
  }
  if (
    (m = rationale.match(
      /^Hand holds ([\d.]+)% vs Villain's betting range against ([\d.]+)% pot odds( plus strong implied odds on drawing outs)?\.$/
    ))
  ) {
    const implied = m[3] ? '，且聽牌補牌具備強勁隱含賠率' : '';
    return `本手牌對抗對手下注範圍擁有 ${m[1]}% 勝率，高於所需的 ${m[2]}% 底池賠率${implied}。`;
  }
  if (
    (m = rationale.match(
      /^Only ([\d.]+)% vs Villain's betting range against ([\d.]+)% required — calling bleeds EV\.$/
    ))
  ) {
    return `對抗對手下注範圍僅有 ${m[1]}% 勝率，低於所需的 ${m[2]}% — 跟注將持續流失 EV。`;
  }
  if (
    (m = rationale.match(
      /^Strong value raise charging worse made hands and draws on a (\w+) board\.$/
    ))
  ) {
    return `在${WETNESS_ZH[m[1]] ?? m[1]}牌面上進行強勢價值加注，向較弱成牌與聽牌收取費用。`;
  }
  if (
    (m = rationale.match(
      /^High-equity semi-bluff raise combining ~(\d+)% fold equity with (\d+) clean outs\.$/
    ))
  ) {
    return `高勝率半詐唬加注，結合約 ${m[1]}% 棄牌率與 ${m[2]} 張乾淨補牌。`;
  }
  if (
    (m = rationale.match(
      /^Polarized raise relies heavily on fold equity \(~(\d+)%\) and nut blockers; calling is safer with bluff-catchers\.$/
    ))
  ) {
    return `極化加注高度依賴棄牌率（約 ${m[1]}%）與堅果阻擋牌；抓詐牌選擇跟注更安全。`;
  }
  if (
    (m = rationale.match(
      /^Low SPR \(([\d.]+)\) makes committing the remaining stack straightforward for value\.$/
    ))
  ) {
    return `低 SPR (${m[1]}) 讓打光剩餘籌碼榨取價值變得相當直觀。`;
  }
  if (rationale === 'Maximum value jam extracting full stack from Villain\'s strong continuing range.') {
    return '最大化價值全下，從對手強力的持續範圍中榨取全部籌碼。';
  }
  if (
    rationale ===
    'Over-jamming isolates against the very top of Villain\'s calling range; calling preserves far more EV with bluff-catchers.'
  ) {
    return '過度全下只會隔離對手範圍最頂端的牌；手持抓詐牌時跟注能保留更多 EV。';
  }

  // Postflop checked to Hero
  if (rationale === 'Protects medium showdown value, controls pot size, and keeps Villain bluffs in.') {
    return '保護中等攤牌價值、控制底池大小，並保留對手的詐唬空間。';
  }
  if (rationale === 'Realizes free equity without risking chips into a calling range.') {
    return '無需冒險投入籌碼即可免費實現勝率。';
  }
  if (
    rationale ===
    'Traps/checks back selectively, though betting generally builds higher EV with strong hands.'
  ) {
    return '可選擇性設陷阱過牌，但持強牌時主動下注通常能創造更高 EV。';
  }
  if ((m = rationale.match(/^Small sizing extracts thin value from wide range on a (\w+) texture\.$/))) {
    return `在${WETNESS_ZH[m[1]] ?? m[1]}牌面上以小尺度從對手寬範圍中榨取薄價值。`;
  }
  if (
    (m = rationale.match(
      /^Standard value sizing balancing thick value extraction and protection \((\d+)% equity when called\)\.$/
    ))
  ) {
    return `標準價值下注尺度，兼顧價值榨取與保護牌力（被跟注時仍有 ${m[1]}% 勝率）。`;
  }
  if (rationale === 'Polarized pot-sized value bet maximizing payout from strong one-pair and draw combos.') {
    return '極化滿池價值下注，從對手強一對與聽牌組合中最大化收益。';
  }
  if (
    (m = rationale.match(
      /^Semi-bluff combining (\d+)% fold equity with (\d+) clean outs and strong river implied odds\.$/
    ))
  ) {
    return `半詐唬下注，結合 ${m[1]}% 棄牌率、${m[2]} 張乾淨補牌與強勁河牌隱含賠率。`;
  }
  if (
    (m = rationale.match(
      /^Bluff requires >(\d+)% folds; estimated fold equity is ~(\d+)%\.$/
    ))
  ) {
    return `此詐唬需對手棄牌率 >${m[1]}%；預估實際棄牌率約為 ${m[2]}%。`;
  }
  if (rationale === 'Merges value & protection, though betting larger risks isolating against better hands.') {
    return '兼顧價值與保護，但下注過大可能只留下更強的對手牌。';
  }
  if ((m = rationale.match(/^Geometric stack-off at ([\d.]+) SPR maximizes value\.$/))) {
    return `在 ${m[1]} SPR 下幾何全下能最大化價值。`;
  }
  if (rationale === 'Polarized nut overbet jam maximizes EV against Villain\'s bluff-catchers.') {
    return '極化堅果超池全下能對抗對手的抓詐牌最大化 EV。';
  }
  if (rationale === 'Overbet jam polarizes range heavily; optimal primarily with nutted value or key nut blockers.') {
    return '超池全下會使範圍高度極化；主要適用於堅果價值牌或關鍵堅果阻擋牌。';
  }

  // New CFR rationales (with optional Villain F/C/R response note)
  const respMatch = rationale.match(
    / Villain folds (\d+)%, calls (\d+)%(?:, raises (\d+)%)?\.$/
  );
  const respZh = respMatch
    ? ` 對手棄牌 ${respMatch[1]}%、跟注 ${respMatch[2]}%${
        respMatch[3] ? `、加注 ${respMatch[3]}%` : ''
      }。`
    : '';
  const coreRat = respMatch ? rationale.slice(0, respMatch.index) : rationale;
  if (
    (m = coreRat.match(
      /^Primary solver line \((\d+)% in (exploitative node-locked CFR|HU CFR)\)\.$/
    ))
  ) {
    const modeZh = m[2] === 'exploitative node-locked CFR' ? '節點鎖定剝削 CFR' : '單挑 CFR';
    return `求解器主力路線（${modeZh} 頻率 ${m[1]}%）。${respZh}`;
  }
  if ((m = coreRat.match(/^Mixed solver line \((\d+)% — near-indifferent EV\)\.$/))) {
    return `求解器混合路線（頻率 ${m[1]}% — EV 接近無差異）。${respZh}`;
  }
  if ((m = coreRat.match(/^Low-frequency solver mix \((\d+)%\)\.$/))) {
    return `低頻求解器混合（${m[1]}%）。${respZh}`;
  }
  if ((m = coreRat.match(/^0% frequency in (exploitative node-locked CFR|HU CFR) tree\.$/))) {
    const modeZh = m[1] === 'exploitative node-locked CFR' ? '節點鎖定剝削 CFR' : '單挑 CFR';
    return `在 ${modeZh} 樹中頻率為 0%。${respZh}`;
  }

  return rationale;
}

export function localizeSummary(summary: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return summary;
  let m: RegExpMatchArray | null;

  // CFR summary (GTO or Exploitative Best Response)
  if (
    (m = summary.match(
      /^Solver-Approximated CFR \(([\d.]+)% expl( — Nash vs range, no fold-bias node-lock| — Exploitative Best Response \(\d+ locked nodes(?:, \+[\d.]+ BB vs GTO)?\))?\): (.+) — leads at ([+-]?[\d.]+) BB EV \(([\d.]+)% equity vs (.+?)\)\.$/
    ))
  ) {
    let modeNote = '';
    if (m[2]?.includes('Nash vs range')) {
      modeNote = '・對此範圍求 Nash 均衡，未鎖定棄牌偏差';
    } else if (m[2]) {
      const lm = m[2].match(/(\d+) locked nodes(?:, \+([\d.]+) BB vs GTO)?/);
      modeNote = lm
        ? `・剝削最佳回應（鎖定 ${lm[1]} 節點${lm[2] ? `，+${lm[2]} BB vs GTO` : ''}）`
        : '・剝削最佳回應';
    }
    const mix = m[3]
      .split(' / ')
      .map((item) => {
        const pair = item.match(/^(.+) (\d+%)$/);
        if (pair) return `${localizeActionShort(pair[1], locale)} ${pair[2]}`;
        return localizeActionLabel(item, locale);
      })
      .join(' / ');
    const targetLabel =
      m[6] === 'assumed range at this node'
        ? '此節點假設範圍'
        : localizeRangeLabel(m[6], locale);
    return `求解器近似 CFR（${m[1]}% 可剝削度${modeNote}）：${mix} — 領先期望值 ${m[4]} BB EV（對抗 ${targetLabel} 勝率 ${m[5]}%）。`;
  }

  // Heuristic summary
  if (
    (m = summary.match(
      /^(.+?) leads at ([+-]?[\d.]+) BB EV \(([\d.]+)% equity vs (.+?)\)\. (.+)$/
    ))
  ) {
    const best = localizeActionLabel(m[1], locale);
    const rangeLbl = localizeRangeLabel(m[4], locale);
    const rat = localizeRationale(m[5], locale);
    return `${best} 以 ${m[2]} BB EV 領先（對抗 ${rangeLbl} 勝率 ${m[3]}%）。${rat}`;
  }

  return summary;
}

export function localizeCfrReason(reason: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return reason;
  const map: Record<string, string> = {
    'Preflop/Flop spot (heuristic)': '翻牌前／翻牌局面（啟發式）',
    'Incomplete turn board': '轉牌公共牌不完整',
    'Incomplete river board': '河牌公共牌不完整',
    'Multiway pot (heuristic)': '多人底池（啟發式）',
    'Facing a raise (heuristic)': '面對加注（啟發式）',
    'Hero already bet this street (heuristic)': 'Hero 本街已下注（啟發式）',
    '3-bet+ pot (heuristic)': '3-Bet 以上底池（啟發式）',
    'No effective stack remaining': '無剩餘有效籌碼',
    'Invalid card notation': '無效的牌面標記',
    'Duplicate card detected': '偵測到重複的牌',
  };
  if (map[reason]) return map[reason];
  if (reason.includes('Turn solve exceeded time budget')) {
    return '轉牌求解逾時 — 已顯示啟發式 EV。';
  }
  if (reason.includes('timed out')) {
    return `CFR 求解逾時，已改用啟發式 EV。`;
  }
  if (reason.includes('requires a Web Worker')) {
    return '轉牌 CFR 求解需要 Web Worker 支援。';
  }
  return reason;
}

export function localizeCardParseError(err: string, locale: Locale): string {
  if (locale !== 'zh-Hant') return err;
  let m: RegExpMatchArray | null;
  if ((m = err.match(/^Incomplete card notation: "(.+)"$/))) {
    return `牌面標記不完整：「${m[1]}」`;
  }
  if ((m = err.match(/^Duplicate card: (.+)$/))) {
    return `重複的牌：${m[1]}`;
  }
  if ((m = err.match(/^Invalid card code: "(.+)"$/))) {
    return `無效的牌面代碼：「${m[1]}」`;
  }
  if (err === 'Invalid card input') return '無效的牌面輸入';
  return err;
}

export function localizeDrillContent(
  drill: {
    id: string;
    title: string;
    prompt: string;
    villainActionSummary: string;
    keyTakeaway: string;
    isProcedural: boolean;
  },
  locale: Locale
): CuratedDrillZh {
  if (locale !== 'zh-Hant') {
    return {
      title: drill.title,
      prompt: drill.prompt,
      villainActionSummary: drill.villainActionSummary,
      keyTakeaway: drill.keyTakeaway,
    };
  }

  const curated = CURATED_DRILLS_ZH[drill.id];
  if (curated) return curated;

  // Procedural drill templates
  let title = drill.title;
  let prompt = drill.prompt;
  let villainActionSummary = drill.villainActionSummary;
  const keyTakeaway = drill.isProcedural
    ? localizeSummary(drill.keyTakeaway, locale)
    : drill.keyTakeaway;

  let m: RegExpMatchArray | null;

  // Preflop procedural
  if ((m = title.match(/^Procedural Preflop — (\S+) (.+)$/))) {
    const pos = m[1];
    const sit = m[2]
      .replace(/^RFI$/, '率先加注 (RFI)')
      .replace(/^vs (\S+) Open$/, '對抗 $1 開池')
      .replace(/^vs (\S+) 3-Bet$/, '對抗 $1 3-Bet');
    title = `隨機翻牌前 — ${pos} ${sit}`;
  }
  if ((m = title.match(/^Procedural (Turn Barrel|Flop C-Bet) — (\w+) Texture$/))) {
    const kind = m[1] === 'Turn Barrel' ? '轉牌持續下注' : '翻牌 C-Bet';
    title = `隨機${kind} — ${WETNESS_ZH[m[2]] ?? m[2]}牌面`;
  }
  if ((m = title.match(/^Procedural (River Bluff-Catcher|Turn Defense) \((\d+)% Pot Bet\)$/))) {
    const kind = m[1] === 'River Bluff-Catcher' ? '河牌抓詐' : '轉牌防守';
    title = `隨機${kind}（${m[2]}% 底池下注）`;
  }

  // Procedural prompts (exact templates from src/engine/drills.ts)
  prompt = prompt
    .replace(
      /^Action folds to you in (\S+) at (\d+) BB effective\. Choose your optimal preflop action\.$/,
      '有效籌碼 $2 BB，前面全部棄牌，輪到你在 $1 行動。請選擇最佳的翻牌前動作。'
    )
    .replace(
      /^(\S+) \((.+?)\) opens to ([\d.]+) BB at (\d+) BB effective\. You are in (\S+)\.$/,
      (_, vPos, arch, openSize, stack, heroPos) =>
        `有效籌碼 ${stack} BB，${vPos}（${localizeArchetype(arch, locale)}）率先加注至 ${openSize} BB，你在 ${heroPos} 行動。`
    )
    .replace(
      /^You opened (\S+) to 2\.5 BB and (\S+) \((.+?)\) 3-bets to ([\d.]+) BB at (\d+) BB effective\.$/,
      (_, heroPos, vPos, arch, tbSize, stack) =>
        `有效籌碼 ${stack} BB，你在 ${heroPos} 開池至 2.5 BB，${vPos}（${localizeArchetype(arch, locale)}）3-Bet 至 ${tbSize} BB。`
    )
    .replace(
      /^You are the preflop aggressor in (\S+)\. (\S+) \((.+?)\) checks to you on the (turn|flop) in a ([\d.]+) BB pot\.$/,
      (_, heroPos, vPos, arch, street, pot) =>
        `你是翻牌前進攻方（${heroPos}）。${vPos}（${localizeArchetype(arch, locale)}）在${street === 'turn' ? '轉牌' : '翻牌'}對你過牌，底池 ${pot} BB。`
    )
    .replace(
      /^(\S+) \((.+?)\) fires ([\d.]+) BB \((\d+)% pot\) on the (river|turn)\. Pot is now ([\d.]+) BB\. Decide how to defend from (\S+)\.$/,
      (_, vPos, arch, bet, pct, street, pot, heroPos) =>
        `${vPos}（${localizeArchetype(arch, locale)}）在${street === 'river' ? '河牌' : '轉牌'}下注 ${bet} BB（${pct}% 底池），目前底池 ${pot} BB。請決定你在 ${heroPos} 如何防守。`
    );

  // Procedural villain action summaries
  villainActionSummary = villainActionSummary
    .replace(/^Folded to (\S+) \((\d+) BB\)$/, '棄牌至 $1（$2 BB）')
    .replace(
      /^(\S+) \((.+?)\) opens ([\d.]+) BB$/,
      (_, vPos, arch, sz) => `${vPos}（${localizeArchetype(arch, locale)}）加注至 ${sz} BB`
    )
    .replace(
      /^(\S+) \((.+?)\) 3-bets to ([\d.]+) BB$/,
      (_, vPos, arch, sz) => `${vPos}（${localizeArchetype(arch, locale)}）3-Bet 至 ${sz} BB`
    )
    .replace(/^(\S+) opens ([\d.]+) BB$/, '$1 加注至 $2 BB')
    .replace(/^(\S+) 3-bets to ([\d.]+) BB$/, '$1 3-Bet 至 $2 BB')
    .replace(/^(\S+) checks \(([\d.]+) BB pot\)$/, '$1 過牌（$2 BB 底池）')
    .replace(/^(\S+) bets ([\d.]+) BB \((\d+)% pot\)$/, '$1 下注 $2 BB（$3% 底池）');

  return { title, prompt, villainActionSummary, keyTakeaway };
}

export function formatOutsCards(cards: ReadonlyArray<{ rank: 2|3|4|5|6|7|8|9|10|11|12|13|14; suit: 's'|'h'|'d'|'c' }>): string {
  return cards.map((c) => `${RANK_TO_CHAR[c.rank]}${SUIT_SYMBOLS[c.suit]}`).join(' ');
}

export interface CuratedDrillZh {
  title: string;
  prompt: string;
  villainActionSummary: string;
  keyTakeaway: string;
  villainRangeLabel?: string;
}

export const CURATED_DRILLS_ZH: Record<string, CuratedDrillZh> = {
  // ================ TRACK 1: PREFLOP RANGES & 3-BETTING ================
  'curated-pf-1': {
    title: 'BTN 位以 A5s 進行極化 3-Bet',
    prompt: '有效籌碼 100 BB，CO（緊兇 TAG）率先加注至 2.5 BB。你在莊家位（BTN）拿到 A♠ 5♠。',
    villainActionSummary: 'CO 加注至 2.5 BB',
    keyTakeaway:
      '同花小 A（A5s/A4s）可阻擋對手 AA/AK，同時保有堅果同花與輪子順子的翻後可玩性，是有位置（IP）時最理想的極化 3-Bet 選擇。',
  },
  'curated-pf-2': {
    title: 'HJ 位以 KJo 面對 UTG 率先加注',
    prompt: '6 人現金桌，UTG（超緊 Nit）率先加注至 2.5 BB。輪到你在 HJ 位拿著 K♦ J♣ 行動。',
    villainActionSummary: 'UTG 加注至 2.5 BB',
    keyTakeaway:
      'KJo 這類雜色高牌在面對充滿 AK、AQ、AJ、KQ 與 JJ+ 的極緊 UTG 範圍時，會承受嚴重的反向隱含賠率。有紀律地棄牌能省下大量 EV。',
  },
  'curated-pf-3': {
    title: '沒位置以頂級牌 4-Bet 對抗 BTN 3-Bet',
    prompt: '你在 CO 加注至 2.5 BB（手牌 A♥ K♥），BTN（鬆兇 LAG）3-Bet 至 8.5 BB，大小盲棄牌。',
    villainActionSummary: 'BTN 3-Bet 至 8.5 BB',
    keyTakeaway:
      'AKs 能阻擋對手 AA/KK，對抗寬鬆的 LAG 3-Bet 範圍時，無論是作為價值/棄牌率兼具的 4-Bet，或是與對手全下打光都非常強勢。',
  },
  'curated-pf-4': {
    title: '20 BB 短籌碼 BTN 位全下推牌點',
    prompt: '錦標賽有前注，有效籌碼 20 BB。前面全部棄牌，輪到你在莊家位（BTN）拿著 A♣ 9♦。',
    villainActionSummary: '棄牌至 BTN（20 BB）',
    keyTakeaway:
      '在 20 BB 有效籌碼下，強 A 高牌能壓制盲注位的跟注範圍；透過開池或直接全下，能高效率地收下盲注與前注死錢。',
  },

  // ================ TRACK 2: POSTFLOP C-BET & SIZING ================
  'curated-cb-1': {
    title: '乾燥 A 高牌面全範圍 C-Bet',
    prompt: '你在 BTN 開池，BB 跟注。翻牌為彩虹面 A♠ 7♦ 2♣。BB 過牌給你，你手持 K♥ Q♥。',
    villainActionSummary: 'BB 翻牌過牌',
    keyTakeaway:
      '在乾燥靜態的 A 高牌面上，翻牌前加注者擁有壓倒性的堅果與範圍優勢。使用 33% 底池的小額持續下注能低成本剝奪對手權益，對全範圍都非常有利。',
    villainRangeLabel: 'BB 跟注範圍',
  },
  'curated-cb-2': {
    title: '濕潤連張翻牌 — 頂暗三條價值尺度',
    prompt: '你在 CO 開池，BTN 跟注。翻牌開出 J♠ T♠ 8♦，你手持 J♥ J♣ 擊中頂暗三條（Top Set）。',
    villainActionSummary: '濕潤牌面輪到 CO 行動',
    keyTakeaway:
      '在極具動態性的聽牌牌面（J♠ T♠ 8♦），擊中暗三條時應加大下注尺度至 66%–100% 底池，在危險轉牌出現前向同花聽牌、兩頭順與兩對收取最高代價。',
    villainRangeLabel: 'BTN 跟注範圍',
  },
  'curated-cb-3': {
    title: '轉牌複合聽牌半詐唬持續開火',
    prompt: '有位置的 3-Bet 底池，牌面 K♦ 9♦ 4♣ 8♠。對手在轉牌過牌，你手持 Q♦ J♦（同花聽牌 + 兩頭順）。',
    villainActionSummary: '對手轉牌過牌',
    keyTakeaway:
      '超級複合聽牌（15 張乾淨補牌）非常適合以 66%–100% 底池積極開火半詐唬 — 既能逼棄較強的 A 高或弱對子，被頂對跟注時仍保有約 30%+ 勝率。',
    villainRangeLabel: 'CO 過牌跟注範圍',
  },
  'curated-cb-4': {
    title: '公對牌面攤牌價值與控池',
    prompt: '有位置的單次加注底池，牌面 Q♠ Q♣ 6♦ 3♥。BB 在轉牌過牌給你，你手持 9♠ 9♦。',
    villainActionSummary: 'BB 轉牌過牌',
    keyTakeaway:
      '在公對高牌面上，中等口袋對是典型的抓詐牌（Bluff-Catcher）：下注容易打跑較差的空氣牌，留下來的多半是 Qx 或更大的對子。過牌控池能安全實現攤牌價值。',
    villainRangeLabel: 'BB 持續範圍',
  },

  // ================ TRACK 3: DEFENSE & BLUFF-CATCHING ================
  'curated-df-1': {
    title: '堅果同花聽牌面對轉牌持續下注',
    prompt: '牌面為 K♥ 8♥ 4♣ 2♠，底池 14 BB，CO（緊兇 TAG）下注 9 BB（64% 底池）。你在 BB 拿著 A♥ T♥。',
    villainActionSummary: 'CO 下注 9.0 BB（64% 底池）',
    keyTakeaway:
      '比較你的勝率加上隱含賠率與所需的底池賠率。手持堅果同花聽牌外加 A 高牌超牌，跟注具備約 25–30% 的原始勝率，且擊中紅心後擁有極高的隱含收益。',
    villainRangeLabel: 'CO 轉牌持續下注範圍',
  },
  'curated-df-2': {
    title: '河牌抓詐面對極化滿池（劣質阻擋牌）',
    prompt: '河牌補齊同花：Q♠ 9♠ 5♦ 2♣ 4♠。超緊（Nit）對手開出滿池下注（22 BB）。你手持 Q♣ T♦。',
    villainActionSummary: 'Nit 在三張黑桃河牌下注 22.0 BB（滿池）',
    keyTakeaway:
      '面對超緊玩家在三張同花河牌打出滿池重注，手上完全沒有黑桃阻擋牌意味著對手同花組合全部未被阻擋，頂對成為明顯的 -EV 抓詐牌 — 應果斷棄牌。',
    villainRangeLabel: 'Nit 河牌偏價值範圍',
  },
  'curated-df-3': {
    title: '持堅果同花阻擋牌對抗 LAG 河牌英雄跟注',
    prompt: '牌面為 A♦ J♥ 7♥ 3♣ 2♥。鬆兇（LAG）對手對 18 BB 底池下注 12 BB（66% 底池）。你手持 A♥ 9♣（頂對 + A♥ 阻擋牌）。',
    villainActionSummary: 'LAG 下注 12.0 BB（66% 底池）',
    keyTakeaway:
      '手持 A♥ 能阻擋對手的堅果同花組合，同時贏過 LAG 範圍中所有錯失的順子聽牌與較小的 Ax 價值/詐唬 — 是教科書等級的 +EV 抓詐跟注。',
    villainRangeLabel: 'BTN LAG 河牌範圍',
  },
  'curated-df-4': {
    title: '河牌堅果順子進行價值加注',
    prompt: '牌面為 K♣ Q♦ 9♠ 5♥ 2♣。CO 在河牌對 16 BB 底池下注 10 BB。你手持 J♠ T♠（堅果順子）。',
    villainActionSummary: 'CO 下注 10.0 BB（62% 底池）',
    keyTakeaway:
      '在彩虹河牌上拿著實際堅果牌面對包含暗三條、兩對與頂對的價值下注範圍時，絕不應只是平跟 — 應該積極加注來最大化價值榨取。',
    villainRangeLabel: 'CO 河牌價值範圍',
  },
};

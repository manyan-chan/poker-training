import { Locale } from './LocaleContext';

export type GlossaryKey =
  | 'equity'
  | 'potOdds'
  | 'spr'
  | 'mdf'
  | 'ev'
  | 'evLoss'
  | 'nashFreq'
  | 'cfr'
  | 'heuristic'
  | 'draws'
  | 'blockers'
  | 'saRate'
  | 'grades'
  | 'ante'
  | 'rake'
  | 'ranges'
  | 'pairs'
  | 'suited'
  | 'offsuit'
  | 'tableBasics';

export interface GlossaryEntry {
  term: string;
  body: string;
  example?: string;
}

export const GLOSSARY: Record<Locale, Record<GlossaryKey, GlossaryEntry>> = {
  'zh-Hant': {
    equity: {
      term: '勝率 (Equity)',
      body: '假設後續不再下注、直接一路發牌到攤牌，你的手牌贏得底池的機率百分比。MC = 蒙地卡羅隨機模擬；Exact = 枚舉全部剩餘牌；CFR = 求解器計算。',
      example: '例：同花聽牌在翻牌對上頂對時約有 35% 勝率。',
    },
    potOdds: {
      term: '底池賠率 (Pot Odds)',
      body: '跟注「回本」所需的最低勝率。公式：跟注額 ÷（底池 + 跟注額）。只要你的勝率高於底池賠率，長期跟注通常有利可圖。',
      example: '例：底池 10 BB、對手下注 5 BB，你需要跟注 5 BB 贏 20 BB → 5 ÷ 20 = 25%。',
    },
    spr: {
      term: 'SPR（籌碼底池比）',
      body: '剩餘有效籌碼 ÷ 目前底池。低 SPR（< 4）時強一對就容易打光全下；高 SPR（> 10）表示籌碼很深，需要兩對、暗三條以上才適合全下。',
      example: '例：剩餘 50 BB、底池 10 BB → SPR = 5.0。',
    },
    mdf: {
      term: 'MDF（最小防守頻率）',
      body: '面對對手下注時，建議至少保留（不棄牌）的範圍比例，防止對手用任何爛牌純詐唬就能穩賺。公式：底池 ÷（底池 + 下注額）。',
      example: '例：對手下注滿池（10 BB 進 10 BB 底池）→ MDF = 50%。',
    },
    ev: {
      term: 'EV（期望值，單位 BB）',
      body: '同一個選擇在長期重複無數次後的平均輸贏（以大盲注 BB 計算）。數字越大越好；棄牌永遠是 0.00 BB。',
      example: '例：+1.50 BB 代表平均每手多賺 1.5 個大盲。',
    },
    evLoss: {
      term: 'EV 損耗（漏洞）',
      body: '你的選擇比教練建議的最佳動作少賺了多少 BB。0.00 BB 表示完美選擇，負越多表示失誤越大。',
    },
    nashFreq: {
      term: 'Nash 頻率（GTO 混合比例）',
      body: '在博弈論最優（GTO）策略下，各動作應使用的比例（例如「過牌 60% / 下注 40%」），避免打法過於固定而被對手針對。',
    },
    cfr: {
      term: '求解器近似 (CFR-WASM)',
      body: '在你的手機／瀏覽器本機運行的折現 CFR（博弈論求解器）演算法。目前針對精簡單挑單次加注底池（HU SRP）與假設範圍計算。可剝削度（% expl）越低越準確。',
    },
    heuristic: {
      term: '啟發式 EV 引擎',
      body: '當局面不適用 CFR（例如翻牌前、多人底池、3-Bet 以上底池）時使用的即時規則與勝率模擬估算器，提供快速的策略建議。',
    },
    draws: {
      term: '聽牌與乾淨補牌 (Outs)',
      body: '還差 1～2 張牌就能組成的強牌（例如同花聽牌 9 張補牌、兩頭順 8 張補牌）。「乾淨補牌」代表發出後不會不小心幫對手湊出更大的牌。',
    },
    blockers: {
      term: '阻擋牌效應 (Blockers)',
      body: '你手上的牌會「佔用」牌組中的張數，降低對手持有某些強牌的機率。',
      example: '例：牌面有三張黑桃時，你拿著 A♠ 就代表對手不可能有堅果同花。',
    },
    saRate: {
      term: 'S/A 正確率與連勝',
      body: '評級 S 代表最佳路線，A 代表極小誤差（幾乎完美）。維持高 S/A 率代表決策非常穩定。',
    },
    grades: {
      term: '決策評級 (S–D)',
      body: 'S = 最佳 EV 路線；A = 極低損耗；B/C = 次優選擇（可檢討）；D = 重大失誤（Blunder）。',
    },
    ante: {
      term: '前注 (Ante)',
      body: '每手牌開始前所有玩家都要強制投入的小額底注（常見於錦標賽），會讓底池變大、更值得積極爭奪。',
    },
    rake: {
      term: '抽水與抽水上限 (Rake)',
      body: '現金桌中賭場／平台會從底池抽取的小比例費用，超過上限（Cap）就不再多抽。錦標賽抽水為 0%。',
    },
    ranges: {
      term: '翻牌前範圍 (RFI / 3-Bet)',
      body: 'RFI = 前面全棄牌時的率先加注範圍；3-Bet = 面對他人加注時的再加注範圍。語法例：22+（所有口袋對）、ATs+（A10 同花以上）。',
    },
    pairs: {
      term: '口袋對 (Pairs)',
      body: '兩張點數相同的起手牌（如 AA、KK、99），位於 13×13 矩陣的對角線上。',
    },
    suited: {
      term: '同花 (Suited, s)',
      body: '兩張花色相同的起手牌（如 A5s），更容易湊成同花，位於矩陣右上半部。',
    },
    offsuit: {
      term: '雜色 (Offsuit, o)',
      body: '兩張花色不同的起手牌（如 KJo），位於矩陣左下半部。',
    },
    tableBasics: {
      term: '牌桌速查：位置、數據與風格',
      body: '位置越靠後（CO/BTN）越有利，可先看別人動作。對手名字下的兩個數字是 VPIP/PFR（主動入池率% / 翻前加注率%）。',
      example:
        'UTG=槍口位(最早) · HJ/CO=中後位 · BTN(D)=莊家(最有利) · SB/BB=小大盲\nTAG=緊兇 · LAG=鬆兇 · Nit=超緊(少詐唬) · 跟注站=愛跟注 · GTO=均衡',
    },
  },
  en: {
    equity: {
      term: 'Equity (Win %)',
      body: 'Your percentage chance of winning the pot if no more bets are made and the remaining cards are dealt out. MC = Monte Carlo simulation; Exact = every card checked; CFR = solver result.',
      example: 'Ex: A flush draw on the flop vs top pair has ~35% equity.',
    },
    potOdds: {
      term: 'Pot Odds',
      body: 'The minimum win % you need to break even on a call: Call ÷ (Pot + Call). If your equity is higher than pot odds, calling is generally profitable.',
      example: 'Ex: Pot is 10 BB, opponent bets 5 BB. Call 5 BB to win 20 BB → 5 ÷ 20 = 25%.',
    },
    spr: {
      term: 'SPR (Stack-to-Pot Ratio)',
      body: 'Remaining effective stack ÷ Pot. Low SPR (< 4): strong one-pair hands can go all-in easily. High SPR (> 10): deep stacks, so be cautious committing everything with one pair.',
      example: 'Ex: 50 BB left and 10 BB pot → SPR = 5.0.',
    },
    mdf: {
      term: 'MDF (Minimum Defense Frequency)',
      body: 'How often you should avoid folding against a bet so opponents cannot profitably bluff you with any two cards. Formula: Pot ÷ (Pot + Bet).',
      example: 'Ex: Against a pot-sized bet (10 into 10) → MDF = 50%.',
    },
    ev: {
      term: 'EV (Expected Value in BB)',
      body: 'Your average long-term profit or loss for a play, measured in big blinds (BB). Higher is always better; folding is always 0.00 BB.',
      example: 'Ex: +1.50 BB means you earn 1.5 BB on average in this spot.',
    },
    evLoss: {
      term: 'EV Loss (Leak)',
      body: 'How many big blinds you gave up compared to the Coach\'s optimal line. 0.00 BB is perfect.',
    },
    nashFreq: {
      term: 'Nash Freq (GTO Mix)',
      body: 'The balanced action mix in Game Theory Optimal (GTO) play (e.g., Check 60% / Bet 40%) so opponents can\'t exploit a predictable pattern.',
    },
    cfr: {
      term: 'Solver-Approximated (CFR-WASM)',
      body: 'A Discounted-CFR game-theory solver running locally in your browser on compact Heads-Up Single-Raised Pot trees with assumed ranges. Lower % expl = more accurate.',
    },
    heuristic: {
      term: 'Heuristic EV Engine',
      body: 'Fast rule-based + simulation EV estimator used when CFR doesn\'t apply (preflop, multiway pots, 3-Bet+ pots, etc.).',
    },
    draws: {
      term: 'Draws & Clean Outs',
      body: 'Incomplete hands that need 1–2 cards to hit a winner (e.g., flush draw = 9 outs, open-ended straight = 8 outs). Clean outs avoid accidentally completing a better hand for Villain.',
    },
    blockers: {
      term: 'Blockers (Card Removal)',
      body: 'Holding a card reduces the chance your opponent holds strong hands needing that card.',
      example: 'Ex: Holding A♠ on a 3-spade board guarantees Villain can\'t have the nut flush.',
    },
    saRate: {
      term: 'S/A Rate & Streak',
      body: 'Grade S is optimal and Grade A has minimal EV loss. Keeping a high S/A rate means consistent, disciplined decisions.',
    },
    grades: {
      term: 'Decision Grades (S–D)',
      body: 'S = optimal EV line; A = minor leak; B/C = suboptimal study spot; D = major blunder.',
    },
    ante: {
      term: 'Ante',
      body: 'A small forced bet paid by every player before each hand (common in tournaments), creating more dead money to fight for.',
    },
    rake: {
      term: 'Rake & Cap',
      body: 'The small percentage fee taken from cash-game pots, up to a max BB cap. Tournaments have 0% rake.',
    },
    ranges: {
      term: 'Preflop Ranges (RFI / 3-Bet)',
      body: 'RFI = Raise First In (when everyone folds to you). 3-Bet = re-raising an open raise. Syntax: 22+ (any pair), ATs+ (AT suited or better).',
    },
    pairs: {
      term: 'Pocket Pairs',
      body: 'Two hole cards of the same rank (AA, KK, 99), shown on the diagonal of the 13×13 grid.',
    },
    suited: {
      term: 'Suited (s)',
      body: 'Two hole cards of the same suit (e.g., A5s), shown in the upper-right triangle of the grid.',
    },
    offsuit: {
      term: 'Offsuit (o)',
      body: 'Two hole cards of different suits (e.g., KJo), shown in the lower-left triangle of the grid.',
    },
    tableBasics: {
      term: 'Table Quick Guide: Positions, HUD & Styles',
      body: 'Acting later (CO/BTN) is a big advantage because you see others act first. Numbers under bot names are VPIP/PFR (% played / % raised preflop).',
      example:
        'UTG=Early(first) · HJ/CO=Late · BTN(D)=Best seat · SB/BB=Blinds\nTAG=Tight-Aggro · LAG=Loose-Aggro · Nit=Very Tight · Station=Calls too much · GTO=Balanced',
    },
  },
};

import { Locale } from './LocaleContext';

export interface UIStrings {
  app: {
    brand: string;
    subtitle: string;
    mobileBadge: string;
    primaryNavAria: string;
    mobileNavAria: string;
    langToggleAria: string;
    langSwitchLabel: string;
    footerLead: string;
    footerSource: string;
    footerLicenses: string;
    tabs: {
      table: { label: string; shortLabel: string };
      drills: { label: string; shortLabel: string };
      replay: { label: string; shortLabel: string };
      sandbox: { label: string; shortLabel: string };
      rules: { label: string; shortLabel: string };
    };
  };
  table: {
    tableSizeMax: (n: number) => string;
    blindMode: string;
    coachHudMode: string;
    resetTitle: string;
    resetShort: string;
    feltBrand: string;
    feltSubtitle: string;
    pot: string;
    call: string;
    dealerButton: string;
    hero: string;
    winsPot: (name: string, bb: string) => string;
    handComplete: string;
    rakeLabel: (bb: string) => string;
    nextHand: string;
    nextHandIn: (sec: number) => string;
    autoNext: string;
    autoNextTitle: string;
    termsBtn: string;
    replay: string;
    coachLabel: string;
    followCoach: string;
    potSizingPreset: string;
    allInPreset: string;
    betSliderAria: string;
    fold: string;
    check: string;
    callBtn: string;
    betBtn: string;
    raiseBtn: string;
    allInBtn: string;
    handSettled: string;
    actionOn: (name: string, pos: string) => string;
    coachTitle: string;
    actionFeedTitle: string;
    actionFeedCount: (n: number) => string;
    actionFeedAria: string;
  };
  coach: {
    defaultTitle: string;
    waitingText: string;
    gradeLabel: (g: string) => string;
    solvingCfr: (elapsed: string) => string;
    cfrBadge: string;
    cfrTooltip: string;
    cfrExpl: (pct: string, ms?: number) => string;
    heuristicEngine: string;
    heuristicPrefix: (reason: string) => string;
    cancel: string;
    runTurnCfr: string;
    equityLabel: (method: 'cfr' | 'exact' | 'monte-carlo') => string;
    potOdds: string;
    free: string;
    spr: string;
    mdf: string;
    vsRange: (label: string, combos: number) => string;
    drawsLabel: (outs: number) => string;
    outsLabel: string;
    actionLineHeaderCfr: string;
    actionLineHeaderHeur: string;
    evHeaderCfr: string;
    evHeaderHeur: string;
    youBadge: string;
    foldEqShort: (pct: number) => string;
    eqCalledShort: (pct: number) => string;
    blockersLabel: string;
    skillFocusLabel: string;
    cfrFailedFallback: string;
    cfrTimeoutFallback: string;
  };
  drills: {
    infiniteRandom: string;
    curatedLibrary: (count: number) => string;
    allTracks: string;
    streak: string;
    saRate: string;
    resetStatsAria: string;
    villainHeader: (pos: string, arch: string) => string;
    effStack: (bb: string) => string;
    pot: string;
    sprLabel: (spr: string) => string;
    heroHeader: (pos: string) => string;
    stackLabel: string;
    selectPlay: string;
    facingBet: (bb: string, potOdds: string) => string;
    optimalLine: string;
    strongPlay: string;
    suboptimalBestWas: (label: string) => string;
    yourEv: string;
    evLoss: string;
    nextSpot: string;
    keyTakeaway: string;
    breakdownTitle: string;
    lockedTitle: string;
    lockedDesc: string;
    accuracyByTrack: string;
  };
  replay: {
    emptyTitle: string;
    emptyDesc: string;
    emptyCta: string;
    scopeLabel: string;
    allHandsOption: (hands: number, decisions: number) => string;
    handOption: (num: number, pos: string, acc: number, netBB: string) => string;
    blundersOnly: string;
    clearArchive: string;
    accuracyAndLeak: string;
    accuracyScore: string;
    totalEvLost: string;
    basedOnDecisions: (n: number) => string;
    gradeDistribution: string;
    gradeDistHint: string;
    fourCategoryTitle: string;
    engineCfrShort: string;
    engineHeurShort: string;
    heroVsVillain: (heroPos: string, vPos: string, arch: string) => string;
    prevDecisionAria: string;
    nextDecisionAria: string;
    potLabel: (v: string) => string;
    toCallLabel: (v: string) => string;
    stackLabel: (v: string) => string;
    heroAction: string;
    evLossLabel: (v: string) => string;
    coachOptimal: string;
    estEvLabel: (v: string) => string;
    breakdownTitle: string;
    noBlunders: string;
  };
  sandbox: {
    classicPresets: string;
    heroHandAndBoard: string;
    clearBoard: string;
    hero: string;
    boardCount: (n: number) => string;
    heroShorthand: string;
    boardShorthand: string;
    quickCardPicker: string;
    pickHero: string;
    pickBoard: string;
    potSizeBB: string;
    facingBetBB: string;
    effStackBB: string;
    heroPosition: string;
    villainArchetype: string;
    matrixTitle: string;
    matrixSubtitle: string;
    combosTag: (pct: number, combos: number) => string;
    clearMatrixAria: string;
    rangeNotation: (label: string) => string;
    pairs: string;
    suited: string;
    offsuit: string;
    emptyNotation: string;
    labTitle: string;
    customMatrixLabel: string;
    emptyRangeLabel: string;
    errHeroCards: (msg: string) => string;
    errBoardCards: (msg: string) => string;
    errHeroNeedTwo: string;
    errBoardCount: string;
    errDuplicateCard: string;
  };
  rules: {
    headerTitle: string;
    headerSubtitle: string;
    saved: string;
    resetDefaults: string;
    applyOpenTable: string;
    formatAndStakes: string;
    tableSize: string;
    sizeHU: string;
    size6Max: string;
    size9Max: string;
    gameStructure: string;
    cashGame: string;
    tournament: string;
    startingStack: string;
    smallBlind: string;
    bigBlind: string;
    ante: string;
    cashRake: string;
    rakeCap: string;
    deckAndDisplay: string;
    fourColorTitle: string;
    fourColorDesc: string;
    inlinePotOddsTitle: string;
    inlinePotOddsDesc: string;
    autoNextTitle: string;
    autoNextDesc: string;
    botLineupTitle: (count: number) => string;
    presetRookies: string;
    presetBalanced: string;
    presetAggro: string;
    seatBot: (seatNum: number) => string;
    rangesTitle: string;
    rangesDescPrefix: string;
    rangesDescSuffix: string;
    combosTag: (pct: number, combos: number) => string;
  };
  card: {
    faceDownAria: string;
  };
}

export const UI_STRINGS: Record<Locale, UIStrings> = {
  'zh-Hant': {
    app: {
      brand: '德撲優勢 Hold\'em Edge',
      subtitle: '無限注德州撲克 AI 策略訓練器 · 本機端 CFR-WASM',
      mobileBadge: 'CFR-WASM · 本機運算',
      primaryNavAria: '主導覽列',
      mobileNavAria: '行動版導覽列',
      langToggleAria: '切換語言為英文',
      langSwitchLabel: 'EN',
      footerLead: '德撲優勢 Hold\'em Edge · AGPL-3.0-or-later · 100% 瀏覽器本機運算',
      footerSource: '原始碼與 WASM 建置說明',
      footerLicenses: '第三方授權聲明',
      tabs: {
        table: { label: '實戰牌桌', shortLabel: '牌桌' },
        drills: { label: '戰術訓練', shortLabel: '訓練' },
        replay: { label: '牌譜覆盤', shortLabel: '覆盤' },
        sandbox: { label: '勝率沙盒', shortLabel: '沙盒' },
        rules: { label: '規則設定', shortLabel: '設定' },
      },
    },
    table: {
      tableSizeMax: (n) => (n === 2 ? '單挑桌 (2人)' : `${n}人桌`),
      blindMode: '盲測模式',
      coachHudMode: 'AI 教練 HUD',
      resetTitle: '重設籌碼並開始新訓練',
      resetShort: '重設',
      feltBrand: 'HOLD\'EM EDGE · 德撲優勢',
      feltSubtitle: '無限注德州撲克',
      pot: '底池',
      call: '跟注',
      dealerButton: '莊家按鈕 (D)',
      hero: 'Hero (你)',
      winsPot: (name, bb) => `${name} 贏得 ${bb} BB`,
      handComplete: '本手結束',
      rakeLabel: (bb) => `抽水 ${bb} BB`,
      nextHand: '下一手',
      nextHandIn: (sec) => `下一手 (${sec}s)`,
      autoNext: '自動下一手',
      autoNextTitle: '每手結束 3 秒後自動發下一手',
      termsBtn: '術語',
      replay: '查看覆盤',
      coachLabel: '教練建議：',
      followCoach: '跟隨建議',
      potSizingPreset: '滿池',
      allInPreset: '全下',
      betSliderAria: '下注或加注尺度',
      fold: '棄牌',
      check: '過牌',
      callBtn: '跟注',
      betBtn: '下注',
      raiseBtn: '加注',
      allInBtn: '全下',
      handSettled: '本手已結算 — 可發下一手或前往覆盤檢視。',
      actionOn: (name, pos) => `輪到 ${name} (${pos}) 行動`,
      coachTitle: '即時 AI 教練 HUD',
      actionFeedTitle: '本手行動紀錄',
      actionFeedCount: (n) => `${n} 次行動`,
      actionFeedAria: '本手行動紀錄',
    },
    coach: {
      defaultTitle: 'AI EV 策略教練',
      waitingText: '等待 Hero 行動時，即時計算勝率、底池賠率與最佳 BB 期望值（EV）路線。',
      gradeLabel: (g) => `評級 ${g}`,
      solvingCfr: (elapsed) => `Worker 背景運算 CFR 中… ${elapsed}`,
      cfrBadge: '求解器近似 (CFR)',
      cfrTooltip: '使用折現 CFR（Discounted-CFR）於精簡單挑單次加注底池決策樹與假設範圍上求解',
      cfrExpl: (pct, ms) => `(${pct}% 可剝削度${ms ? ` · ${Math.round(ms)}ms` : ''})`,
      heuristicEngine: '啟發式 EV 引擎',
      heuristicPrefix: (reason) => `啟發式 EV · ${reason}`,
      cancel: '取消',
      runTurnCfr: '執行轉牌 CFR',
      equityLabel: (method) =>
        `勝率 (${method === 'cfr' ? 'CFR' : method === 'exact' ? '精確' : '蒙地卡羅'})`,
      potOdds: '底池賠率',
      free: '免費',
      spr: 'SPR',
      mdf: 'MDF',
      vsRange: (label, combos) => `對抗 ${label} (${combos} 組合)`,
      drawsLabel: (outs) => `聽牌 (${outs} 張乾淨補牌)：`,
      outsLabel: '補牌：',
      actionLineHeaderCfr: '行動路線與 Nash 頻率',
      actionLineHeaderHeur: '行動路線',
      evHeaderCfr: 'CFR EV (BB)',
      evHeaderHeur: '預估 EV (BB)',
      youBadge: '你的選擇',
      foldEqShort: (pct) => `棄牌率 ${pct}%`,
      eqCalledShort: (pct) => `被跟勝率 ${pct}%`,
      blockersLabel: '阻擋牌效應：',
      skillFocusLabel: '訓練焦點：',
      cfrFailedFallback: 'CFR 求解失敗',
      cfrTimeoutFallback: '轉牌求解逾時 — 已顯示啟發式 EV。',
    },
    drills: {
      infiniteRandom: '無限隨機練習',
      curatedLibrary: (count) => `精選題庫 (${count})`,
      allTracks: '全部主題',
      streak: '連勝紀錄',
      saRate: 'S/A 正確率',
      resetStatsAria: '重設訓練統計',
      villainHeader: (pos, arch) => `對手 (${pos}) · ${arch}`,
      effStack: (bb) => `有效籌碼：${bb} BB`,
      pot: '底池',
      sprLabel: (spr) => `SPR ${spr}`,
      heroHeader: (pos) => `Hero (${pos})`,
      stackLabel: '籌碼',
      selectPlay: '選擇你的最佳打法：',
      facingBet: (bb, potOdds) => `面對下注 ${bb} BB（底池賠率 ${potOdds}%）`,
      optimalLine: '最佳 EV 路線！',
      strongPlay: '好球 — EV 損耗極低',
      suboptimalBestWas: (label) => `次優選擇 — 最佳解為：${label}`,
      yourEv: '你的 EV',
      evLoss: 'EV 損耗',
      nextSpot: '下一題',
      keyTakeaway: '核心重點：',
      breakdownTitle: '題目 EV 深度解析',
      lockedTitle: '教練解析已鎖定',
      lockedDesc:
        '請先在牌桌上選擇你的行動。EV 教練將立即為你的路線評級（S–D），計算精確的 BB EV 損耗，並揭曉勝率、底池賠率、棄牌率與阻擋牌分析。',
      accuracyByTrack: '各主題訓練正確率',
    },
    replay: {
      emptyTitle: '尚未有牌譜覆盤紀錄',
      emptyDesc:
        '在實戰牌桌（HUD 或盲測模式）遊玩幾手牌 — Hero 的每個決策都會自動以 BB EV 評級並存檔於此（本機保留最近 20 手）。',
      emptyCta: '前往實戰牌桌打一手',
      scopeLabel: '檢視範圍：',
      allHandsOption: (hands, decisions) => `全部存檔牌局（${hands} 手 · ${decisions} 個決策）`,
      handOption: (num, pos, acc, netBB) => `第 #${num} 手 (${pos}) · 準確率 ${acc}% · ${netBB} BB`,
      blundersOnly: '僅看失誤 (B/C/D)',
      clearArchive: '清除存檔',
      accuracyAndLeak: '準確率與 EV 漏洞',
      accuracyScore: '準確率分數',
      totalEvLost: '總 EV 損耗',
      basedOnDecisions: (n) => `統計自 ${n} 個 Hero 決策`,
      gradeDistribution: '評級分佈 (S–D)',
      gradeDistHint: 'S/A = 最佳至微幅損耗 · B/C/D = 建議重點檢討',
      fourCategoryTitle: '四大維度漏洞診斷',
      engineCfrShort: '求解器近似 CFR',
      engineHeurShort: '啟發式 EV',
      heroVsVillain: (heroPos, vPos, arch) => `Hero (${heroPos}) 對抗 ${vPos} (${arch})`,
      prevDecisionAria: '上一個決策',
      nextDecisionAria: '下一個決策',
      potLabel: (v) => `底池：${v}`,
      toCallLabel: (v) => `需跟注：${v}`,
      stackLabel: (v) => `籌碼：${v}`,
      heroAction: 'Hero 行動',
      evLossLabel: (v) => `EV 損耗：-${v} BB`,
      coachOptimal: '教練最佳解',
      estEvLabel: (v) => `預估 EV：${v} BB`,
      breakdownTitle: '決策 EV 深度解析',
      noBlunders: '目前範圍內沒有失誤決策 — 紀律表現極佳！取消勾選「僅看失誤」可檢視全部決策。',
    },
    sandbox: {
      classicPresets: '經典局面範本：',
      heroHandAndBoard: 'Hero 手牌與公共牌',
      clearBoard: '清空公共牌',
      hero: 'Hero',
      boardCount: (n) => `公共牌 (${n}/5)`,
      heroShorthand: '手牌速記',
      boardShorthand: '公共牌速記',
      quickCardPicker: '快速選牌器：',
      pickHero: '選 Hero',
      pickBoard: '選公共牌',
      potSizeBB: '底池大小 (BB)',
      facingBetBB: '面對下注 (BB)',
      effStackBB: '有效籌碼 (BB)',
      heroPosition: 'Hero 位置',
      villainArchetype: '對手風格',
      matrixTitle: '對手 13×13 範圍矩陣',
      matrixSubtitle: '點擊或拖曳格子以繪製對手的持續範圍',
      combosTag: (pct, combos) => `${pct}% (${combos} 組合)`,
      clearMatrixAria: '清空範圍矩陣',
      rangeNotation: (label) => `範圍表記（${label}）`,
      pairs: '口袋對',
      suited: '同花',
      offsuit: '雜色',
      emptyNotation: '空白 — 請點擊上方格子或選擇預設範圍。',
      labTitle: '沙盒局面 EV 實驗室',
      customMatrixLabel: '自訂矩陣',
      emptyRangeLabel: '空白範圍',
      errHeroCards: (msg) => `Hero 手牌：${msg}`,
      errBoardCards: (msg) => `公共牌：${msg}`,
      errHeroNeedTwo: 'Hero 手牌必須剛好 2 張。',
      errBoardCount: '公共牌必須為 0（翻牌前）、3（翻牌）、4（轉牌）或 5（河牌）張。',
      errDuplicateCard: 'Hero 手牌與公共牌之間有重複的牌。',
    },
    rules: {
      headerTitle: '牌桌規則、電腦對手陣容與策略預設',
      headerSubtitle: '設定會自動儲存於瀏覽器 localStorage。點擊套用即可用新結構重開牌桌。',
      saved: '已儲存',
      resetDefaults: '恢復預設值',
      applyOpenTable: '套用並開啟牌桌',
      formatAndStakes: '牌桌規格與盲注級別',
      tableSize: '牌桌人數',
      sizeHU: '單挑 (2人)',
      size6Max: '6人桌 (6-Max)',
      size9Max: '9人滿員桌 (9-Max)',
      gameStructure: '賽制結構',
      cashGame: '現金桌（有抽水）',
      tournament: '錦標賽（前注，0% 抽水）',
      startingStack: '初始籌碼深度',
      smallBlind: '小盲注 (SB)',
      bigBlind: '大盲注 (BB)',
      ante: '前注 (Ante)',
      cashRake: '現金桌抽水 (%)',
      rakeCap: '抽水上限 (BB)',
      deckAndDisplay: '牌面與顯示設定',
      fourColorTitle: '四色牌面',
      fourColorDesc: '藍色方塊與綠色梅花，方便快速辨識同花聽牌',
      inlinePotOddsTitle: '底池旁顯示跟注額',
      inlinePotOddsDesc: '輪到 Hero 行動時於底池膠囊旁顯示快速跟注籌碼量',
      autoNextTitle: '自動開始下一手',
      autoNextDesc: '每手結束 3 秒後自動發牌進入下一手（切換至覆盤或關閉開關即可暫停）',
      botLineupTitle: (count) => `AI 對手陣容（${count} 個座位）`,
      presetRookies: '家用娛樂場菜鳥',
      presetBalanced: '均衡常規玩家',
      presetAggro: '高強度激進鯊魚',
      seatBot: (seatNum) => `座位 ${seatNum} 電腦`,
      rangesTitle: '可編輯翻牌前策略範圍預設',
      rangesDescPrefix: '自訂 AI 教練與電腦使用的基礎 RFI 與 3-Bet 範圍（標準語法：',
      rangesDescSuffix: '）。',
      combosTag: (pct, combos) => `${pct}% (${combos} 組合)`,
    },
    card: {
      faceDownAria: '蓋牌',
    },
  },
  en: {
    app: {
      brand: 'Hold\'em Edge',
      subtitle: 'NLHE AI Strategy Trainer · On-Device CFR-WASM',
      mobileBadge: 'CFR-WASM · On-Device',
      primaryNavAria: 'Primary Navigation',
      mobileNavAria: 'Mobile Navigation',
      langToggleAria: 'Switch language to Traditional Chinese',
      langSwitchLabel: '繁中',
      footerLead: 'Hold\'em Edge · AGPL-3.0-or-later · 100% Client-Side',
      footerSource: 'Source & WASM Build Instructions',
      footerLicenses: 'Third-Party Licenses',
      tabs: {
        table: { label: 'Live Table', shortLabel: 'Table' },
        drills: { label: 'Skill Drills', shortLabel: 'Drills' },
        replay: { label: 'Hand Replay', shortLabel: 'Replay' },
        sandbox: { label: 'Equity Sandbox', shortLabel: 'Sandbox' },
        rules: { label: 'Rules & Config', shortLabel: 'Rules' },
      },
    },
    table: {
      tableSizeMax: (n) => `${n}-Max`,
      blindMode: 'Blind Mode',
      coachHudMode: 'AI Coach HUD',
      resetTitle: 'Reset stacks and start fresh session',
      resetShort: 'Reset',
      feltBrand: 'HOLD\'EM EDGE',
      feltSubtitle: 'NO-LIMIT TEXAS HOLD\'EM',
      pot: 'Pot',
      call: 'Call',
      dealerButton: 'Dealer Button',
      hero: 'Hero',
      winsPot: (name, bb) => `${name} wins ${bb} BB`,
      handComplete: 'Hand Complete',
      rakeLabel: (bb) => `Rake ${bb} BB`,
      nextHand: 'Next Hand',
      nextHandIn: (sec) => `Next Hand (${sec}s)`,
      autoNext: 'Auto Next',
      autoNextTitle: 'Automatically deal next hand 3s after showdown',
      termsBtn: 'Terms',
      replay: 'Replay',
      coachLabel: 'Coach:',
      followCoach: 'Follow Coach',
      potSizingPreset: 'Pot',
      allInPreset: 'All-In',
      betSliderAria: 'Bet or Raise sizing',
      fold: 'Fold',
      check: 'Check',
      callBtn: 'Call',
      betBtn: 'Bet',
      raiseBtn: 'Raise',
      allInBtn: 'All-In',
      handSettled: 'Hand settled — deal next hand or review in Replay.',
      actionOn: (name, pos) => `Action on ${name} (${pos})`,
      coachTitle: 'Live AI Coach HUD',
      actionFeedTitle: 'Hand Action Feed',
      actionFeedCount: (n) => `${n} actions`,
      actionFeedAria: 'Hand action history',
    },
    coach: {
      defaultTitle: 'AI EV Strategy Coach',
      waitingText:
        'Waiting for Hero\'s turn to compute live equity, pot odds, and optimal BB EV lines.',
      gradeLabel: (g) => `Grade ${g}`,
      solvingCfr: (elapsed) => `Solving CFR in worker… ${elapsed}`,
      cfrBadge: 'Solver-Approximated (CFR)',
      cfrTooltip: 'Discounted-CFR solved on a compact HU SRP tree with assumed ranges',
      cfrExpl: (pct, ms) => `(${pct}% expl${ms ? ` · ${Math.round(ms)}ms` : ''})`,
      heuristicEngine: 'Heuristic EV Engine',
      heuristicPrefix: (reason) => `Heuristic EV · ${reason}`,
      cancel: 'Cancel',
      runTurnCfr: 'Run Turn CFR',
      equityLabel: (method) =>
        `Equity (${method === 'cfr' ? 'CFR' : method === 'exact' ? 'Exact' : 'MC'})`,
      potOdds: 'Pot Odds',
      free: 'Free',
      spr: 'SPR',
      mdf: 'MDF',
      vsRange: (label, combos) => `vs ${label} (${combos} combos)`,
      drawsLabel: (outs) => `Draws (${outs} clean outs): `,
      outsLabel: 'Outs: ',
      actionLineHeaderCfr: 'Action Line & Nash Freq',
      actionLineHeaderHeur: 'Action Line',
      evHeaderCfr: 'CFR EV (BB)',
      evHeaderHeur: 'Est. EV (BB)',
      youBadge: 'YOU',
      foldEqShort: (pct) => `FE ${pct}%`,
      eqCalledShort: (pct) => `EqCalled ${pct}%`,
      blockersLabel: 'Blockers: ',
      skillFocusLabel: 'Skill Focus: ',
      cfrFailedFallback: 'CFR solve failed',
      cfrTimeoutFallback: 'Turn solve exceeded time budget — showing heuristic EV.',
    },
    drills: {
      infiniteRandom: 'Infinite Random',
      curatedLibrary: (count) => `Curated Library (${count})`,
      allTracks: 'All Tracks',
      streak: 'Streak',
      saRate: 'S/A Rate',
      resetStatsAria: 'Reset drill stats',
      villainHeader: (pos, arch) => `Villain (${pos}) · ${arch}`,
      effStack: (bb) => `Eff. Stack: ${bb} BB`,
      pot: 'Pot',
      sprLabel: (spr) => `SPR ${spr}`,
      heroHeader: (pos) => `Hero (${pos})`,
      stackLabel: 'Stack',
      selectPlay: 'Select your optimal play:',
      facingBet: (bb, potOdds) => `Facing ${bb} BB (Pot Odds ${potOdds}%)`,
      optimalLine: 'Optimal EV Line!',
      strongPlay: 'Strong Play — Minimal EV Leak',
      suboptimalBestWas: (label) => `Suboptimal — Best was ${label}`,
      yourEv: 'Your EV',
      evLoss: 'EV Loss',
      nextSpot: 'Next Spot',
      keyTakeaway: 'Key Takeaway: ',
      breakdownTitle: 'Drill EV Breakdown',
      lockedTitle: 'Coach Analysis Locked',
      lockedDesc:
        'Pick an action on the table first. The EV Coach will immediately grade your line (S–D), compute exact BB EV loss, and reveal equity, pot odds, fold equity, and blocker rationale.',
      accuracyByTrack: 'Your Drill Accuracy by Track',
    },
    replay: {
      emptyTitle: 'No Hand Replays Recorded Yet',
      emptyDesc:
        'Play hands on the Live Table (in HUD or Blind Test mode) — every Hero decision is automatically graded in BB EV and archived here (last 20 hands saved locally).',
      emptyCta: 'Play a Hand on Live Table',
      scopeLabel: 'Scope:',
      allHandsOption: (hands, decisions) =>
        `All Archived Hands (${hands} hands · ${decisions} decisions)`,
      handOption: (num, pos, acc, netBB) =>
        `Hand #${num} (${pos}) · ${acc}% Acc · ${netBB} BB`,
      blundersOnly: 'Blunders Only (B/C/D)',
      clearArchive: 'Clear Archive',
      accuracyAndLeak: 'Accuracy & EV Leak',
      accuracyScore: 'Accuracy Score',
      totalEvLost: 'Total EV Lost',
      basedOnDecisions: (n) => `Based on ${n} Hero decision${n === 1 ? '' : 's'}`,
      gradeDistribution: 'Grade Distribution (S–D)',
      gradeDistHint: 'S/A = optimal to minor leak · B/C/D = actionable study spots',
      fourCategoryTitle: '4-Category Leak Diagnosis',
      engineCfrShort: 'Solver-Approx. CFR',
      engineHeurShort: 'Heuristic EV',
      heroVsVillain: (heroPos, vPos, arch) => `Hero (${heroPos}) vs ${vPos} (${arch})`,
      prevDecisionAria: 'Previous decision',
      nextDecisionAria: 'Next decision',
      potLabel: (v) => `Pot: ${v}`,
      toCallLabel: (v) => `To Call: ${v}`,
      stackLabel: (v) => `Stack: ${v}`,
      heroAction: 'Hero Action',
      evLossLabel: (v) => `EV Loss: -${v} BB`,
      coachOptimal: 'Coach Optimal',
      estEvLabel: (v) => `Est. EV: ${v} BB`,
      breakdownTitle: 'Decision EV Breakdown',
      noBlunders:
        'No blunders found in this scope — great discipline! Disable "Blunders Only" to inspect all decisions.',
    },
    sandbox: {
      classicPresets: 'Classic Spot Presets:',
      heroHandAndBoard: 'Hero Hand & Board',
      clearBoard: 'Clear Board',
      hero: 'Hero',
      boardCount: (n) => `Board (${n}/5)`,
      heroShorthand: 'Hero Shorthand',
      boardShorthand: 'Board Shorthand',
      quickCardPicker: 'Quick Card Picker:',
      pickHero: 'Pick Hero',
      pickBoard: 'Pick Board',
      potSizeBB: 'Pot Size (BB)',
      facingBetBB: 'Facing Bet (BB)',
      effStackBB: 'Eff. Stack (BB)',
      heroPosition: 'Hero Position',
      villainArchetype: 'Villain Archetype',
      matrixTitle: 'Villain 13×13 Range Matrix',
      matrixSubtitle: 'Click or drag across cells to paint Villain\'s continuing range',
      combosTag: (pct, combos) => `${pct}% (${combos} combos)`,
      clearMatrixAria: 'Clear range matrix',
      rangeNotation: (label) => `Range Notation (${label})`,
      pairs: 'Pairs',
      suited: 'Suited',
      offsuit: 'Offsuit',
      emptyNotation: 'Empty — click cells or select a preset above.',
      labTitle: 'Sandbox Spot EV Lab',
      customMatrixLabel: 'Custom Matrix',
      emptyRangeLabel: 'Empty Range',
      errHeroCards: (msg) => `Hero cards: ${msg}`,
      errBoardCards: (msg) => `Board cards: ${msg}`,
      errHeroNeedTwo: 'Hero must have exactly 2 cards.',
      errBoardCount: 'Board must have 0 (Preflop), 3 (Flop), 4 (Turn), or 5 (River) cards.',
      errDuplicateCard: 'Duplicate card detected between Hero hand and Board.',
    },
    rules: {
      headerTitle: 'Table Rules, Bot Lineup & Strategy Presets',
      headerSubtitle:
        'Changes persist automatically in localStorage. Apply to deal a fresh table with your updated structure.',
      saved: 'Saved',
      resetDefaults: 'Reset Defaults',
      applyOpenTable: 'Apply & Open Table',
      formatAndStakes: 'Table Format & Stakes',
      tableSize: 'Table Size',
      sizeHU: 'Heads-Up (2)',
      size6Max: '6-Max',
      size9Max: '9-Max Full Ring',
      gameStructure: 'Game Structure',
      cashGame: 'Cash Game (Rake)',
      tournament: 'Tournament (Antes, 0% Rake)',
      startingStack: 'Starting Stack Depth',
      smallBlind: 'Small Blind',
      bigBlind: 'Big Blind',
      ante: 'Ante',
      cashRake: 'Cash Rake (%)',
      rakeCap: 'Rake Cap (BB)',
      deckAndDisplay: 'Deck & Display',
      fourColorTitle: '4-Color Deck',
      fourColorDesc: 'Blue Diamonds & Green Clubs for instant flush recognition',
      inlinePotOddsTitle: 'Inline Call/Pot Readout',
      inlinePotOddsDesc: 'Show quick call amount next to pot pill on Hero\'s turn',
      autoNextTitle: 'Auto Next Hand',
      autoNextDesc: 'Automatically deal the next hand 3 seconds after showdown (pause via toggle or Replay)',
      botLineupTitle: (count) => `AI Opponent Lineup (${count} Seats)`,
      presetRookies: 'Home Game Rookies',
      presetBalanced: 'Balanced Regs',
      presetAggro: 'Tough Aggro',
      seatBot: (seatNum) => `Seat ${seatNum} Bot`,
      rangesTitle: 'Editable Preflop Strategy Range Presets',
      rangesDescPrefix:
        'Customize the baseline RFI and 3-Bet ranges used by the AI Coach and Bots (standard syntax: ',
      rangesDescSuffix: ').',
      combosTag: (pct, combos) => `${pct}% (${combos} combos)`,
    },
    card: {
      faceDownAria: 'Face-down card',
    },
  },
};

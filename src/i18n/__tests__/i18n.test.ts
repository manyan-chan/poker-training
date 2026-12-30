import { describe, expect, it } from 'vitest';
import { generateProceduralDrill, getCuratedDrills } from '../../engine/drills';
import { DEFAULT_TABLE_CONFIG, sanitizeTableConfig } from '../../engine/rulesConfig';
import {
  DEFAULT_LOCALE,
  GLOSSARY,
  localizeActionBadge,
  localizeActionLabel,
  localizeBlockerNote,
  localizeBoardTag,
  localizeCfrReason,
  localizeDrawSummary,
  localizeDrillContent,
  localizeHandLabel,
  localizeRangeLabel,
  localizeRationale,
  localizeSummary,
} from '../index';

describe('i18n Traditional Chinese (zh-Hant) localization', () => {
  it('defaults to Traditional Chinese (zh-Hant)', () => {
    expect(DEFAULT_LOCALE).toBe('zh-Hant');
  });

  it('translates all curated drills into Traditional Chinese', () => {
    const drills = getCuratedDrills();
    expect(drills.length).toBeGreaterThanOrEqual(12);
    for (const d of drills) {
      const zh = localizeDrillContent(d, 'zh-Hant');
      expect(zh.title).not.toBe(d.title);
      expect(zh.prompt).not.toBe(d.prompt);
      expect(zh.villainActionSummary).not.toBe(d.villainActionSummary);
      expect(zh.keyTakeaway).not.toBe(d.keyTakeaway);
      // Verify CJK characters are present
      expect(zh.title).toMatch(/[\u4e00-\u9fff]/);
      expect(zh.prompt).toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('translates procedural drills across all 3 tracks', () => {
    const tracks = ['preflop', 'postflop_cbet', 'defense'] as const;
    for (const track of tracks) {
      for (const seed of [101, 202, 303]) {
        const d = generateProceduralDrill(track, seed);
        const zh = localizeDrillContent(d, 'zh-Hant');
        expect(zh.title).toMatch(/[\u4e00-\u9fff]/);
        expect(zh.prompt).toMatch(/[\u4e00-\u9fff]/);
        expect(zh.villainActionSummary).toMatch(/[\u4e00-\u9fff]/);
        expect(zh.keyTakeaway).toMatch(/[\u4e00-\u9fff]/);
      }
    }
  });

  it('translates core poker action, hand, texture, draw, blocker, and rationale strings', () => {
    expect(localizeActionLabel('Call 2.5 BB', 'zh-Hant')).toBe('跟注 2.5 BB');
    expect(localizeActionLabel('Open Raise to 2.5 BB', 'zh-Hant')).toBe('開池加注至 2.5 BB');
    expect(localizeActionLabel('Bet 66% Pot (4.6 BB)', 'zh-Hant')).toBe('下注 66% 底池 (4.6 BB)');
    expect(localizeActionBadge('FOLD', 'zh-Hant')).toBe('棄牌');
    expect(localizeActionBadge('ALL-IN 100', 'zh-Hant')).toBe('全下 100');

    expect(localizeHandLabel('Pair of Aces', 'zh-Hant')).toBe('一對 A');
    expect(localizeHandLabel('Two Pair, Kings and Jacks', 'zh-Hant')).toBe('兩對（K 與 J）');
    expect(localizeHandLabel('Straight Flush, Ace-High', 'zh-Hant')).toBe('皇家同花順');
    expect(localizeHandLabel('AKs (Preflop)', 'zh-Hant')).toBe('AKs（翻牌前）');

    expect(localizeBoardTag('Preflop', 'zh-Hant')).toBe('翻牌前');
    expect(localizeBoardTag('Rainbow', 'zh-Hant')).toBe('彩虹面');
    expect(localizeBoardTag('Dynamic / Wet', 'zh-Hant')).toBe('動態／濕潤');

    expect(localizeDrawSummary('Nut Flush Draw (9 outs) + Open-Ended Straight Draw (8 outs)', 'zh-Hant')).toBe(
      '堅果同花聽牌（9 張補牌） + 兩頭順子聽牌（8 張補牌）'
    );

    expect(
      localizeBlockerNote('Ace blocker removes 50% of Villain AA and 25% of AK combos.', 'zh-Hant')
    ).toMatch(/阻擋牌/);

    expect(
      localizeRationale('Preserves stack against a range that dominates this hand.', 'zh-Hant')
    ).toMatch(/棄牌/);

    expect(localizeRangeLabel('BB Open Range (TAG)', 'zh-Hant')).toBe('BB 開池範圍（緊兇）');
    expect(localizeCfrReason('Multiway pot (heuristic)', 'zh-Hant')).toBe('多人底池（啟發式）');

    const summary =
      'Call 2.5 BB leads at +1.25 BB EV (48.0% equity vs CO Open Range (TAG)). Getting sufficient pot odds to realize equity against Villain\'s range.';
    expect(localizeSummary(summary, 'zh-Hant')).toMatch(/以 \+1\.25 BB EV 領先/);
  });

  it('passes English strings through untouched when locale is en', () => {
    expect(localizeActionLabel('Call 2.5 BB', 'en')).toBe('Call 2.5 BB');
    expect(localizeHandLabel('Pair of Aces', 'en')).toBe('Pair of Aces');
    expect(localizeBoardTag('Rainbow', 'en')).toBe('Rainbow');
  });

  it('safely handles undefined or empty blocker notes in zh-Hant and en', () => {
    expect(localizeBlockerNote(undefined, 'zh-Hant')).toBe('');
    expect(localizeBlockerNote(null, 'zh-Hant')).toBe('');
    expect(localizeBlockerNote('', 'zh-Hant')).toBe('');
    expect(localizeBlockerNote(undefined, 'en')).toBe('');
  });

  it('provides matching tooltip glossary entries in zh-Hant and en', () => {
    const zhKeys = Object.keys(GLOSSARY['zh-Hant']).sort();
    const enKeys = Object.keys(GLOSSARY.en).sort();
    expect(zhKeys).toEqual(enKeys);
    for (const k of zhKeys) {
      expect(GLOSSARY['zh-Hant'][k as keyof typeof GLOSSARY.en].term.length).toBeGreaterThan(0);
      expect(GLOSSARY['zh-Hant'][k as keyof typeof GLOSSARY.en].body.length).toBeGreaterThan(0);
      expect(GLOSSARY.en[k as keyof typeof GLOSSARY.en].term.length).toBeGreaterThan(0);
      expect(GLOSSARY.en[k as keyof typeof GLOSSARY.en].body.length).toBeGreaterThan(0);
    }
  });

  it('defaults and sanitizes autoNextHand in TableConfig', () => {
    expect(DEFAULT_TABLE_CONFIG.autoNextHand).toBe(true);
    expect(sanitizeTableConfig({}).autoNextHand).toBe(true);
    expect(sanitizeTableConfig({ autoNextHand: false }).autoNextHand).toBe(false);
    expect(sanitizeTableConfig({ autoNextHand: 'yes' }).autoNextHand).toBe(true);
  });
});

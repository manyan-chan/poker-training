import React, { useState } from 'react';
import {
  Check,
  Palette,
  Play,
  RotateCcw,
  Settings2,
  Sliders,
  Users,
} from 'lucide-react';
import { parseRangeString } from '../engine/cards';
import { BOT_PROFILES, BotArchetype, getRangeStats } from '../engine/ranges';
import {
  TableConfig,
  TableSize,
  resetTableConfig,
  sanitizeTableConfig,
} from '../engine/rulesConfig';
import {
  UI_STRINGS,
  localizeArchetype,
  localizeBotProfile,
  localizeEditableRangeLabel,
  useLocale,
} from '../i18n';
import { TermTooltip } from './TermTooltip';

interface RulesEditorViewProps {
  config: TableConfig;
  onChangeConfig: (next: TableConfig) => void;
  onApplyAndStartTable: () => void;
}

const ARCHETYPES: BotArchetype[] = [
  'TAG',
  'LAG',
  'Nit',
  'Calling Station',
  'GTO-Balanced',
];

const STACK_PRESETS = [20, 50, 100, 200] as const;

const EDITABLE_RANGES: Array<{ key: string; label: string }> = [
  { key: 'rfi_UTG', label: 'UTG Open (RFI)' },
  { key: 'rfi_HJ', label: 'HJ Open (RFI)' },
  { key: 'rfi_CO', label: 'CO Open (RFI)' },
  { key: 'rfi_BTN', label: 'BTN Open (RFI)' },
  { key: 'rfi_SB', label: 'SB Open (RFI)' },
  { key: 'threeBet_BTN', label: 'BTN 3-Bet vs Open' },
  { key: 'threeBet_BB', label: 'BB 3-Bet vs Open' },
];

export const RulesEditorView: React.FC<RulesEditorViewProps> = ({
  config,
  onChangeConfig,
  onApplyAndStartTable,
}) => {
  const { locale } = useLocale();
  const t = UI_STRINGS[locale].rules;
  const [savedFlash, setSavedFlash] = useState(false);

  const patchConfig = (partial: Partial<TableConfig>) => {
    onChangeConfig(sanitizeTableConfig({ ...config, ...partial }));
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1200);
  };

  const handleBotChange = (idx: number, archetype: BotArchetype) => {
    const nextLineup = [...config.botLineup];
    while (nextLineup.length <= idx) nextLineup.push('GTO-Balanced');
    nextLineup[idx] = archetype;
    patchConfig({ botLineup: nextLineup });
  };

  const applyLineupPreset = (preset: 'home_rookies' | 'balanced_regs' | 'aggro_sharks') => {
    if (preset === 'home_rookies') {
      patchConfig({
        botLineup: [
          'Calling Station',
          'Nit',
          'Calling Station',
          'LAG',
          'Nit',
          'Calling Station',
          'TAG',
          'Calling Station',
        ],
      });
    } else if (preset === 'balanced_regs') {
      patchConfig({
        botLineup: [
          'TAG',
          'GTO-Balanced',
          'LAG',
          'TAG',
          'GTO-Balanced',
          'Nit',
          'LAG',
          'GTO-Balanced',
        ],
      });
    } else {
      patchConfig({
        botLineup: [
          'LAG',
          'GTO-Balanced',
          'LAG',
          'TAG',
          'LAG',
          'GTO-Balanced',
          'LAG',
          'TAG',
        ],
      });
    }
  };

  const handleRangeChange = (key: string, value: string) => {
    patchConfig({
      customRangeStrings: {
        ...config.customRangeStrings,
        [key]: value,
      },
    });
  };

  const handleReset = () => {
    const fresh = resetTableConfig();
    onChangeConfig(fresh);
  };

  const botSeatCount = config.tableSize - 1;

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-4 px-3 pb-10 pt-3 sm:px-5">
      {/* Header Actions */}
      <div className="panel-jade flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Settings2 className="h-5 w-5 text-amber-400" />
            {t.headerTitle}
          </h2>
          <p className="mt-0.5 text-xs text-emerald-200/70">{t.headerSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {savedFlash && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-xs font-semibold text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              {t.saved}
            </span>
          )}
          <button
            id="reset-defaults-btn"
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-700 bg-stone-900/80 px-3 py-2 text-xs font-semibold text-stone-300 hover:border-rose-400/50 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {t.resetDefaults}
          </button>
          <button
            id="apply-table-config-btn"
            type="button"
            onClick={onApplyAndStartTable}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-md hover:brightness-105 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {t.applyOpenTable}
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Card 1: Table Format, Blinds, Stack Depth & Rake */}
        <div className="panel-jade flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
            <Sliders className="h-4 w-4" />
            {t.formatAndStakes}
          </h3>

          {/* Table Size */}
          <div>
            <label className="text-xs font-semibold text-emerald-100/80">{t.tableSize}</label>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {([2, 6, 9] as TableSize[]).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => patchConfig({ tableSize: sz })}
                  className={`rounded-xl border py-2 text-xs font-bold transition-colors cursor-pointer ${
                    config.tableSize === sz
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-emerald-200/15 bg-black/35 text-stone-300 hover:border-emerald-300/40'
                  }`}
                >
                  {sz === 2 ? t.sizeHU : sz === 6 ? t.size6Max : t.size9Max}
                </button>
              ))}
            </div>
          </div>

          {/* Game Format */}
          <div>
            <label className="text-xs font-semibold text-emerald-100/80">{t.gameStructure}</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => patchConfig({ gameFormat: 'cash', ante: 0, rakePct: 5 })}
                className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                  config.gameFormat === 'cash'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-emerald-200/15 bg-black/35 text-stone-300'
                }`}
              >
                {t.cashGame}
              </button>
              <button
                type="button"
                onClick={() =>
                  patchConfig({
                    gameFormat: 'tournament',
                    ante: Number((config.bigBlind * 0.125).toFixed(2)),
                    rakePct: 0,
                  })
                }
                className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                  config.gameFormat === 'tournament'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-emerald-200/15 bg-black/35 text-stone-300'
                }`}
              >
                {t.tournament}
              </button>
            </div>
          </div>

          {/* Starting Stack Depth */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-emerald-100/80">
                {t.startingStack}
              </label>
              <span className="font-mono-num text-xs font-bold text-amber-300">
                {config.startingStackBB} BB
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-4 gap-2">
              {STACK_PRESETS.map((bb) => (
                <button
                  key={bb}
                  type="button"
                  onClick={() => patchConfig({ startingStackBB: bb })}
                  className={`font-mono-num rounded-xl border py-1.5 text-xs font-bold cursor-pointer ${
                    config.startingStackBB === bb
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-emerald-200/15 bg-black/35 text-stone-300'
                  }`}
                >
                  {bb} BB
                </button>
              ))}
            </div>
          </div>

          {/* Blinds, Ante, Rake Numeric Inputs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div>
              <label className="text-[11px] text-emerald-200/70">{t.smallBlind}</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={config.smallBlind}
                onChange={(e) =>
                  patchConfig({ smallBlind: Math.max(0.5, Number(e.target.value)) })
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-emerald-200/70">{t.bigBlind}</label>
              <input
                type="number"
                min={1}
                step={1}
                value={config.bigBlind}
                onChange={(e) =>
                  patchConfig({ bigBlind: Math.max(1, Number(e.target.value)) })
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-emerald-200/70">
                <TermTooltip termKey="ante">{t.ante}</TermTooltip>
              </label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={config.ante}
                onChange={(e) =>
                  patchConfig({ ante: Math.max(0, Number(e.target.value)) })
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-emerald-200/70">
                <TermTooltip termKey="rake">{t.cashRake}</TermTooltip>
              </label>
              <input
                type="number"
                min={0}
                max={15}
                step={0.5}
                value={config.rakePct}
                onChange={(e) =>
                  patchConfig({ rakePct: Math.max(0, Math.min(15, Number(e.target.value))) })
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-emerald-200/70">{t.rakeCap}</label>
              <input
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={config.rakeCapBB}
                onChange={(e) =>
                  patchConfig({ rakeCapBB: Math.max(0, Number(e.target.value)) })
                }
                className="font-mono-num mt-1 w-full rounded-lg border border-emerald-300/20 bg-black/45 px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>

          {/* Visual Toggles */}
          <div className="flex flex-col gap-2 border-t border-emerald-200/10 pt-3">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-200/75">
              <Palette className="h-3.5 w-3.5 text-amber-400" />
              {t.deckAndDisplay}
            </h4>
            <label className="flex items-center justify-between rounded-xl border border-emerald-200/10 bg-black/30 px-3 py-2 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-stone-100">{t.fourColorTitle}</div>
                <div className="text-[11px] text-emerald-200/60">{t.fourColorDesc}</div>
              </div>
              <input
                id="toggle-four-color"
                type="checkbox"
                checked={config.fourColorDeck}
                onChange={(e) => patchConfig({ fourColorDeck: e.target.checked })}
                className="h-4 w-4 accent-amber-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-emerald-200/10 bg-black/30 px-3 py-2 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-stone-100">{t.inlinePotOddsTitle}</div>
                <div className="text-[11px] text-emerald-200/60">{t.inlinePotOddsDesc}</div>
              </div>
              <input
                type="checkbox"
                checked={config.showPotOddsInline}
                onChange={(e) => patchConfig({ showPotOddsInline: e.target.checked })}
                className="h-4 w-4 accent-amber-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border border-emerald-200/10 bg-black/30 px-3 py-2 text-xs cursor-pointer">
              <div>
                <div className="font-semibold text-stone-100">{t.autoNextTitle}</div>
                <div className="text-[11px] text-emerald-200/60">{t.autoNextDesc}</div>
              </div>
              <input
                id="toggle-auto-next-hand"
                type="checkbox"
                checked={config.autoNextHand}
                onChange={(e) => patchConfig({ autoNextHand: e.target.checked })}
                className="h-4 w-4 accent-amber-400"
              />
            </label>
          </div>
        </div>

        {/* Card 2: AI Bot Archetype Lineup */}
        <div className="panel-jade flex flex-col gap-3.5 rounded-2xl p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Users className="h-4 w-4" />
              {t.botLineupTitle(botSeatCount)}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyLineupPreset('home_rookies')}
                className="rounded-lg border border-emerald-300/25 bg-emerald-950/60 px-2 py-1 text-[10px] font-semibold text-emerald-200 hover:border-amber-400 cursor-pointer"
              >
                {t.presetRookies}
              </button>
              <button
                type="button"
                onClick={() => applyLineupPreset('balanced_regs')}
                className="rounded-lg border border-emerald-300/25 bg-black/40 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:border-amber-400 cursor-pointer"
              >
                {t.presetBalanced}
              </button>
              <button
                type="button"
                onClick={() => applyLineupPreset('aggro_sharks')}
                className="rounded-lg border border-emerald-300/25 bg-black/40 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:border-amber-400 cursor-pointer"
              >
                {t.presetAggro}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {Array.from({ length: botSeatCount }).map((_, idx) => {
              const currentArch = config.botLineup[idx] ?? 'GTO-Balanced';
              const profile = BOT_PROFILES[currentArch];
              const locProfile = localizeBotProfile(
                currentArch,
                profile.tagline,
                profile.description,
                locale
              );
              return (
                <div
                  key={idx}
                  className="flex flex-col gap-1.5 rounded-xl border border-emerald-200/10 bg-black/30 p-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="text-xs font-bold text-stone-100">
                      {t.seatBot(idx + 2)} ·{' '}
                      <span className="text-amber-300">{locProfile.tagline}</span>
                    </div>
                    <div className="text-[11px] text-emerald-200/60">
                      {locProfile.description}
                    </div>
                  </div>
                  <select
                    value={currentArch}
                    onChange={(e) =>
                      handleBotChange(idx, e.target.value as BotArchetype)
                    }
                    className="rounded-lg border border-emerald-300/25 bg-[#081b15] px-2.5 py-1.5 text-xs font-semibold text-white shrink-0"
                  >
                    {ARCHETYPES.map((a) => (
                      <option key={a} value={a}>
                        {localizeArchetype(a, locale)}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Card 3: Editable Preflop Range Presets */}
      <div className="panel-jade flex flex-col gap-3 rounded-2xl p-4 sm:p-5">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
            <TermTooltip termKey="ranges" showIcon>{t.rangesTitle}</TermTooltip>
          </h3>
          <p className="mt-0.5 text-xs text-emerald-200/65">
            {t.rangesDescPrefix}
            <code className="font-mono-num text-amber-200">QQ+, ATs+, T9s-76s, A5s:0.5</code>
            {t.rangesDescSuffix}
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {EDITABLE_RANGES.map(({ key, label }) => {
            const val = config.customRangeStrings[key] ?? '';
            const stats = getRangeStats(parseRangeString(val));
            return (
              <div
                key={key}
                className="flex flex-col gap-1 rounded-xl border border-emerald-200/10 bg-black/30 p-3"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-100">
                    {localizeEditableRangeLabel(key, label, locale)}
                  </span>
                  <span className="font-mono-num text-[11px] font-semibold text-emerald-300">
                    {t.combosTag(stats.pct, stats.combos)}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={val}
                  onChange={(e) => handleRangeChange(key, e.target.value)}
                  className="font-mono-num w-full resize-none rounded-lg border border-emerald-300/20 bg-black/45 p-2 text-[11px] text-emerald-100 focus:border-amber-400 focus:outline-none"
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

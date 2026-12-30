import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlaskConical,
  History,
  Languages,
  Settings2,
  Spade,
  Swords,
  Target,
} from 'lucide-react';
import {
  HandReplayRecord,
  MAX_ARCHIVED_REPLAYS,
  TableState,
  buildHandReplayRecord,
  createInitialTableState,
  loadArchivedReplays,
  saveArchivedReplays,
  startNewHand,
} from './engine/game';
import {
  TableConfig,
  loadTableConfig,
  saveTableConfig,
} from './engine/rulesConfig';
import { UI_STRINGS, useLocale } from './i18n';
import { DrillsView } from './components/DrillsView';
import { ReplayView } from './components/ReplayView';
import { RulesEditorView } from './components/RulesEditorView';
import { SandboxView } from './components/SandboxView';
import { TableView } from './components/TableView';

type TabId = 'table' | 'drills' | 'replay' | 'sandbox' | 'rules';

const TAB_DEFS: Array<{ id: TabId; icon: React.ReactNode }> = [
  { id: 'table', icon: <Swords className="h-4 w-4" /> },
  { id: 'drills', icon: <Target className="h-4 w-4" /> },
  { id: 'replay', icon: <History className="h-4 w-4" /> },
  { id: 'sandbox', icon: <FlaskConical className="h-4 w-4" /> },
  { id: 'rules', icon: <Settings2 className="h-4 w-4" /> },
];

export default function App() {
  const { locale, toggleLocale } = useLocale();
  const t = UI_STRINGS[locale].app;
  const [activeTab, setActiveTab] = useState<TabId>('table');
  const [config, setConfig] = useState<TableConfig>(() => loadTableConfig());
  const [tableState, setTableState] = useState<TableState>(() =>
    createInitialTableState(loadTableConfig())
  );
  const [archivedReplays, setArchivedReplays] = useState<HandReplayRecord[]>(() =>
    loadArchivedReplays()
  );

  // Track which handNumber was already archived so we don't duplicate on re-renders
  const archivedHandRef = useRef<number>(0);

  useEffect(() => {
    if (
      tableState.handOver &&
      tableState.handNumber !== archivedHandRef.current &&
      tableState.heroDecisions.length > 0
    ) {
      archivedHandRef.current = tableState.handNumber;
      const record = buildHandReplayRecord(tableState);
      if (record) {
        setArchivedReplays((prev) => {
          const next = [record, ...prev].slice(0, MAX_ARCHIVED_REPLAYS);
          saveArchivedReplays(next);
          return next;
        });
      }
    }
  }, [tableState]);

  const currentHandReplay = useMemo(() => {
    if (tableState.heroDecisions.length === 0) return null;
    return buildHandReplayRecord(tableState);
  }, [tableState]);

  const handleUpdateConfig = useCallback((next: TableConfig) => {
    setConfig(next);
    saveTableConfig(next);
    // Live-sync display preferences immediately onto active table
    setTableState((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        fourColorDeck: next.fourColorDeck,
        showPotOddsInline: next.showPotOddsInline,
        autoNextHand: next.autoNextHand,
        customRangeStrings: next.customRangeStrings,
      },
    }));
  }, []);

  const handleApplyAndStartTable = useCallback(() => {
    archivedHandRef.current = 0;
    setTableState(createInitialTableState(config));
    setActiveTab('table');
  }, [config]);

  const handleNextHand = useCallback(() => {
    setTableState((prev) => startNewHand(prev));
  }, []);

  const handleResetTable = useCallback(() => {
    archivedHandRef.current = 0;
    setTableState(createInitialTableState(config));
  }, [config]);

  const handleClearArchive = useCallback(() => {
    setArchivedReplays([]);
    saveArchivedReplays([]);
  }, []);

  const handleToggleAutoNextHand = useCallback(() => {
    handleUpdateConfig({ ...config, autoNextHand: !config.autoNextHand });
  }, [config, handleUpdateConfig]);

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#05110d] text-stone-100">
      {/* Sticky Top Navigation Shell */}
      <header className="safe-top sticky top-0 z-40 border-b border-emerald-200/12 bg-[#061611]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 px-3 py-1.5 sm:px-5 md:py-2 landscape-compact-pad">
          {/* Brand Emblem */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-xl border border-amber-400/45 bg-gradient-to-br from-[#144c38] to-[#08241a] shadow-md">
              <Spade className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300 fill-amber-300/20" />
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-extrabold tracking-tight text-white">
                {t.brand}
              </h1>
              <p className="hidden text-[10px] font-medium text-emerald-200/60 xl:block">
                {t.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 md:hidden">
            {/* Mobile Status Pill */}
            <span className="rounded-full border border-emerald-400/25 bg-emerald-950/70 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-200">
              {t.mobileBadge}
            </span>
            <button
              id="mobile-lang-toggle"
              type="button"
              onClick={toggleLocale}
              aria-label={t.langToggleAria}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 cursor-pointer"
            >
              <Languages className="h-3 w-3" />
              {t.langSwitchLabel}
            </button>
          </div>

          {/* Desktop & Landscape 5-Tab Navigation Bar + Language Toggle */}
          <div className="hidden md:flex items-center gap-1.5">
            <nav
              aria-label={t.primaryNavAria}
              role="tablist"
              className="flex items-center gap-1"
            >
              {TAB_DEFS.map((tab) => {
                const isActive = activeTab === tab.id;
                const tabText = t.tabs[tab.id];
                return (
                  <button
                    key={tab.id}
                    id={`nav-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer lg:px-3.5 ${
                      isActive
                        ? 'bg-gradient-to-r from-amber-500/25 to-emerald-500/20 text-amber-200 border border-amber-400/45 shadow-sm'
                        : 'border border-transparent text-emerald-100/70 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className={isActive ? 'text-amber-300' : 'text-emerald-300/70'}>
                      {tab.icon}
                    </span>
                    <span className="hidden lg:inline">{tabText.label}</span>
                    <span className="lg:hidden">{tabText.shortLabel}</span>
                    {tab.id === 'replay' && archivedReplays.length > 0 && (
                      <span className="font-mono-num ml-0.5 rounded-full bg-emerald-500/25 px-1.5 py-0.2 text-[10px] font-bold text-emerald-200">
                        {archivedReplays.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              id="lang-toggle-btn"
              type="button"
              onClick={toggleLocale}
              aria-label={t.langToggleAria}
              title={t.langToggleAria}
              className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-xl border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-200 transition-colors hover:border-amber-300 hover:bg-amber-500/20 cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" />
              {t.langSwitchLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Active View Content (extra bottom padding on <md for fixed iPhone tab bar) */}
      <main className="flex-1 pb-[74px] md:pb-4">
        {activeTab === 'table' && (
          <TableView
            tableState={tableState}
            onUpdateTable={setTableState}
            onNextHand={handleNextHand}
            onResetTable={handleResetTable}
            onOpenReplay={() => setActiveTab('replay')}
            onToggleAutoNextHand={handleToggleAutoNextHand}
          />
        )}
        {activeTab === 'drills' && (
          <DrillsView fourColorDeck={config.fourColorDeck} />
        )}
        {activeTab === 'replay' && (
          <ReplayView
            currentHandReplay={currentHandReplay}
            archivedReplays={archivedReplays}
            fourColorDeck={config.fourColorDeck}
            onClearArchive={handleClearArchive}
            onGoToTable={() => setActiveTab('table')}
          />
        )}
        {activeTab === 'sandbox' && (
          <SandboxView fourColorDeck={config.fourColorDeck} />
        )}
        {activeTab === 'rules' && (
          <RulesEditorView
            config={config}
            onChangeConfig={handleUpdateConfig}
            onApplyAndStartTable={handleApplyAndStartTable}
          />
        )}
      </main>

      {/* AGPL-3.0 §13 Source & Attribution Footer */}
      <footer className="landscape-compact-hide mb-[62px] border-t border-emerald-200/10 bg-[#040d0a]/90 px-4 py-2.5 text-center text-[11px] text-emerald-200/55 md:mb-0">
        <span>{t.footerLead}</span>
        <span className="mx-1.5 text-emerald-200/30">·</span>
        <a
          href="https://github.com/manyan-chan/poker-training"
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-emerald-300/85 underline decoration-emerald-400/40 underline-offset-2 hover:text-amber-300"
        >
          {t.footerSource}
        </a>
        <span className="mx-1.5 text-emerald-200/30">·</span>
        <a
          href="https://github.com/manyan-chan/poker-training/blob/main/THIRD_PARTY_LICENSES.md"
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-200/75 underline decoration-emerald-400/30 underline-offset-2 hover:text-amber-300"
        >
          {t.footerLicenses}
        </a>
      </footer>

      {/* Native iPhone-Style Fixed Bottom 5-Tab Navigation Bar (< md) */}
      <nav
        aria-label={t.mobileNavAria}
        role="tablist"
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-emerald-200/15 bg-[#061611]/96 backdrop-blur-lg md:hidden"
      >
        {TAB_DEFS.map((tab) => {
          const isActive = activeTab === tab.id;
          const tabText = t.tabs[tab.id];
          return (
            <button
              key={tab.id}
              id={`mobile-nav-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => setActiveTab(tab.id)}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-amber-300' : 'text-emerald-100/65 hover:text-white'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-amber-400" />
              )}
              <span className="relative">
                {tab.icon}
                {tab.id === 'replay' && archivedReplays.length > 0 && (
                  <span className="font-mono-num absolute -right-3 -top-1.5 rounded-full bg-emerald-500 px-1 text-[9px] font-bold text-stone-950">
                    {archivedReplays.length}
                  </span>
                )}
              </span>
              <span>{tabText.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Flame,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Target,
} from 'lucide-react';
import { CoachActionOption, DecisionGradeResult, gradeDecision } from '../engine/coach';
import {
  DrillDifficulty,
  DrillScenario,
  DrillStats,
  DrillTrack,
  generateProceduralDrill,
  getCuratedDrills,
  loadDrillStats,
  recordDrillAttempt,
  resetDrillStats,
} from '../engine/drills';
import {
  UI_STRINGS,
  localizeActionLabel,
  localizeArchetype,
  localizeDifficulty,
  localizeDrillContent,
  localizeDrillTrack,
  localizeStreet,
  useLocale,
} from '../i18n';
import { CoachPanel, GRADE_COLORS } from './CoachPanel';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';
import { TermTooltip } from './TermTooltip';
import { useHybridCoach } from './useHybridCoach';

interface DrillsViewProps {
  fourColorDeck: boolean;
}

const DIFFICULTY_BADGES: Record<DrillDifficulty, string> = {
  Intermediate: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
  Advanced: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
  Pro: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
};

const ALL_TRACKS: DrillTrack[] = ['preflop', 'postflop_cbet', 'defense'];

export const DrillsView: React.FC<DrillsViewProps> = ({ fourColorDeck }) => {
  const { locale } = useLocale();
  const t = UI_STRINGS[locale].drills;
  const [mode, setMode] = useState<'procedural' | 'curated'>('procedural');
  const [selectedTrack, setSelectedTrack] = useState<DrillTrack | 'all'>('all');
  const [curatedIdx, setCuratedIdx] = useState(0);
  const [procSeed, setProcSeed] = useState<number>(() => Math.floor(Math.random() * 1_000_000) + 100);
  const [stats, setStats] = useState<DrillStats>(() => loadDrillStats());
  const [answerResult, setAnswerResult] = useState<{
    option: CoachActionOption;
    gradeRes: DecisionGradeResult;
  } | null>(null);

  const curatedList = useMemo(
    () => getCuratedDrills(selectedTrack === 'all' ? undefined : selectedTrack),
    [selectedTrack]
  );

  const activeDrill: DrillScenario = useMemo(() => {
    if (mode === 'curated') {
      return curatedList[curatedIdx % curatedList.length] ?? getCuratedDrills()[0];
    }
    const trackForProc: DrillTrack =
      selectedTrack === 'all'
        ? ALL_TRACKS[procSeed % ALL_TRACKS.length]
        : selectedTrack;
    return generateProceduralDrill(trackForProc, procSeed);
  }, [mode, curatedList, curatedIdx, selectedTrack, procSeed]);

  const locDrill = useMemo(
    () => localizeDrillContent(activeDrill, locale),
    [activeDrill, locale]
  );

  // Only upgrade with solver-approximated CFR AFTER the user answers so buttons never shift mid-tap
  // and grading stays 100% deterministic against the frozen drill evaluation.
  const {
    evaluation: hybridDrillEval,
    cfrLoading,
    cfrElapsedMs,
    cfrIneligibleReason,
    cfrError,
    canRunTurnCfr,
    canRunFlopCfr,
    runTurnCfr,
    runFlopCfr,
    cancelCfr,
  } = useHybridCoach(activeDrill.spot, activeDrill.evaluation, Boolean(answerResult));

  // Frozen options & grading source for the current drill
  const frozenEval = activeDrill.evaluation;
  const panelEval = answerResult ? (hybridDrillEval ?? frozenEval) : frozenEval;

  // Display options in natural poker action order (Fold -> Check/Call -> Bet/Raise -> All-In) so answer isn't spoiled by EV sort!
  const displayOptions = useMemo(() => {
    const order: Record<string, number> = {
      fold: 0,
      check: 1,
      call: 2,
      bet_33: 3,
      bet_66: 4,
      bet_100: 5,
      raise: 6,
      all_in: 7,
    };
    return [...frozenEval.options].sort(
      (a, b) => (order[a.id] ?? 9) - (order[b.id] ?? 9)
    );
  }, [frozenEval]);

  const handleChooseOption = (opt: CoachActionOption) => {
    if (answerResult) return;
    const gradeRes = gradeDecision(
      frozenEval,
      opt.gameAction,
      opt.amountChips,
      opt.id
    );
    setAnswerResult({ option: opt, gradeRes });
    setStats((prev) =>
      recordDrillAttempt(prev, activeDrill.track, gradeRes.grade, gradeRes.evLossBB)
    );
  };

  const handleNextDrill = () => {
    setAnswerResult(null);
    if (mode === 'curated') {
      setCuratedIdx((i) => (i + 1) % curatedList.length);
    } else {
      setProcSeed((s) => (s * 1664525 + 1013904223) % 999_999 + 1);
    }
  };

  const handleSwitchMode = (nextMode: 'procedural' | 'curated') => {
    setMode(nextMode);
    setAnswerResult(null);
    setCuratedIdx(0);
  };

  const handleSelectTrack = (track: DrillTrack | 'all') => {
    setSelectedTrack(track);
    setAnswerResult(null);
    setCuratedIdx(0);
  };

  const successCount = stats.gradeCounts.S + stats.gradeCounts.A;
  const accuracyPct =
    stats.totalAttempts > 0
      ? Math.round((successCount / stats.totalAttempts) * 100)
      : 0;

  return (
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-4 px-3 pb-8 pt-3 sm:px-5">
      {/* Top Mode & Persistent Stats Bar */}
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="panel-jade flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3">
          <div className="flex items-center gap-1.5 rounded-xl bg-black/35 p-1">
            <button
              id="drill-mode-procedural"
              type="button"
              onClick={() => handleSwitchMode('procedural')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'procedural'
                  ? 'bg-amber-400 text-stone-950'
                  : 'text-emerald-100/75 hover:text-white'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              {t.infiniteRandom}
            </button>
            <button
              id="drill-mode-curated"
              type="button"
              onClick={() => handleSwitchMode('curated')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                mode === 'curated'
                  ? 'bg-amber-400 text-stone-950'
                  : 'text-emerald-100/75 hover:text-white'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              {t.curatedLibrary(curatedList.length)}
            </button>
          </div>

          {/* Track Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectTrack('all')}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                selectedTrack === 'all'
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                  : 'border-emerald-200/15 bg-black/30 text-emerald-100/65 hover:text-white'
              }`}
            >
              {t.allTracks}
            </button>
            {ALL_TRACKS.map((tr) => (
              <button
                key={tr}
                type="button"
                onClick={() => handleSelectTrack(tr)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  selectedTrack === tr
                    ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                    : 'border-emerald-200/15 bg-black/30 text-emerald-100/65 hover:text-white'
                }`}
              >
                {localizeDrillTrack(tr, locale).shortTitle}
              </button>
            ))}
          </div>
        </div>

        {/* Streak & Accuracy Stats */}
        <div className="panel-jade flex items-center gap-4 rounded-2xl px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-amber-400" />
            <div>
              <div className="text-[10px] uppercase text-emerald-200/55">{t.streak}</div>
              <div className="font-mono-num text-sm font-bold text-amber-300">
                {stats.currentStreak}
                <span className="text-[10px] text-emerald-200/50"> / {stats.bestStreak}</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-emerald-400" />
            <div>
              <div className="text-[10px] uppercase text-emerald-200/55">
                <TermTooltip termKey="saRate">{t.saRate}</TermTooltip>
              </div>
              <div className="font-mono-num text-sm font-bold text-emerald-300">
                {accuracyPct}%
                <span className="text-[10px] text-emerald-200/50"> ({stats.totalAttempts})</span>
              </div>
            </div>
          </div>
          {stats.totalAttempts > 0 && (
            <button
              type="button"
              aria-label={t.resetStatsAria}
              title={t.resetStatsAria}
              onClick={() => setStats(resetDrillStats())}
              className="rounded-lg p-1.5 text-stone-400 hover:bg-black/35 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Drill Grid */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Left: Interactive Mini-Table & Action Choices */}
        <div className="flex flex-col gap-4">
          <div className="wood-rail rounded-3xl p-2.5 sm:p-3.5">
            <div className="felt-surface felt-inner-ring flex flex-col gap-4 rounded-[20px] p-4 sm:p-6">
              {/* Scenario Title & Badges */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-black/45 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-400/30">
                      {localizeDrillTrack(activeDrill.track, locale).shortTitle}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        DIFFICULTY_BADGES[activeDrill.difficulty]
                      }`}
                    >
                      {localizeDifficulty(activeDrill.difficulty, locale)}
                    </span>
                    <span className="rounded-md bg-emerald-950/70 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-200/80">
                      {localizeStreet(activeDrill.spot.street, locale)}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-white">
                    {locDrill.title}
                  </h2>
                </div>

                {mode === 'curated' && (
                  <span className="font-mono-num rounded-lg bg-black/40 px-2.5 py-1 text-xs text-emerald-200/75">
                    {(curatedIdx % curatedList.length) + 1} / {curatedList.length}
                  </span>
                )}
              </div>

              <p className="text-sm leading-relaxed text-emerald-50/90">
                {locDrill.prompt}
              </p>

              {/* Mini-Table Visual State */}
              <div className="grid gap-3 rounded-2xl border border-emerald-200/15 bg-black/30 p-3.5 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                {/* Villain Box */}
                <div className="flex flex-col gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                    {t.villainHeader(
                      activeDrill.spot.villainPosition ?? 'BB',
                      localizeArchetype(activeDrill.spot.villainArchetype ?? 'GTO-Balanced', locale)
                    )}
                  </span>
                  <div className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200">
                    {locDrill.villainActionSummary}
                  </div>
                  <span className="font-mono-num text-[11px] text-emerald-200/65">
                    {t.effStack(activeDrill.spot.villainStack.toFixed(1))}
                  </span>
                </div>

                {/* Center Pot & Board */}
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center gap-2 rounded-full border border-amber-400/35 bg-black/55 px-3 py-1 text-xs">
                    <span className="text-amber-200/75">{t.pot}</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {activeDrill.spot.pot.toFixed(1)} BB
                    </span>
                    <span className="text-emerald-200/40">·</span>
                    <span className="font-mono-num text-emerald-200/80">
                      <TermTooltip termKey="spr">
                        {t.sprLabel(activeDrill.evaluation.spr.toFixed(1))}
                      </TermTooltip>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[0, 1, 2, 3, 4].map((idx) => {
                      const c = activeDrill.spot.board[idx];
                      return c ? (
                        <PlayingCard
                          key={c.id}
                          card={c}
                          fourColor={fourColorDeck}
                          size="md"
                          animate
                        />
                      ) : (
                        <EmptyCardSlot key={idx} size="md" />
                      );
                    })}
                  </div>
                </div>

                {/* Hero Box */}
                <div className="flex flex-col items-start sm:items-end gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/60">
                    {t.heroHeader(activeDrill.spot.heroPosition)} · {t.stackLabel}{' '}
                    <span className="font-mono-num text-emerald-200">
                      {activeDrill.spot.heroStack.toFixed(1)} BB
                    </span>
                  </span>
                  <div className="flex items-center gap-2">
                    <PlayingCard
                      card={activeDrill.spot.heroCards[0]}
                      fourColor={fourColorDeck}
                      size="lg"
                      highlighted
                      animate
                    />
                    <PlayingCard
                      card={activeDrill.spot.heroCards[1]}
                      fourColor={fourColorDeck}
                      size="lg"
                      highlighted
                      animate
                    />
                  </div>
                </div>
              </div>

              {/* Action Choice Buttons */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-semibold text-emerald-200/80">
                  <span className="flex items-center gap-1.5">
                    <Target className="h-3.5 w-3.5 text-amber-400" />
                    {t.selectPlay}
                  </span>
                  {activeDrill.spot.toCall > 0 && (
                    <span className="font-mono-num text-[11px] text-amber-300">
                      {t.facingBet(
                        activeDrill.spot.toCall.toFixed(1),
                        frozenEval.potOddsPct.toFixed(1)
                      )}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {displayOptions.map((opt) => {
                    const isPicked = answerResult?.option.id === opt.id;
                    const showOptimal = Boolean(answerResult && opt.isOptimal);

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(answerResult)}
                        onClick={() => handleChooseOption(opt)}
                        className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer disabled:cursor-default ${
                          showOptimal
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 ring-2 ring-emerald-400/40'
                            : isPicked
                            ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                            : answerResult
                            ? 'border-emerald-200/10 bg-black/25 text-stone-400 opacity-65'
                            : 'border-emerald-300/25 bg-[#082219]/90 text-stone-100 hover:border-amber-400/65 hover:bg-[#0e3225]'
                        }`}
                      >
                        <span className="text-xs sm:text-sm font-bold">
                          {localizeActionLabel(opt.label, locale)}
                        </span>
                        {answerResult && (
                          <span className="font-mono-num mt-0.5 text-[11px] font-semibold">
                            EV: {opt.evBB >= 0 ? '+' : ''}
                            {opt.evBB.toFixed(2)} BB
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Immediate Grade & Key Takeaway Reveal */}
              {answerResult && (
                <div
                  aria-live="polite"
                  className="animate-badge-pop flex flex-col gap-3 rounded-2xl border border-amber-400/35 bg-[#061812]/90 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-mono-num flex h-10 w-10 items-center justify-center rounded-xl border text-lg font-black ${
                          GRADE_COLORS[answerResult.gradeRes.grade]
                        }`}
                      >
                        {answerResult.gradeRes.grade}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">
                          {answerResult.gradeRes.grade === 'S'
                            ? t.optimalLine
                            : answerResult.gradeRes.grade === 'A'
                            ? t.strongPlay
                            : t.suboptimalBestWas(
                                localizeActionLabel(frozenEval.bestAction.label, locale)
                              )}
                        </div>
                        <div className="font-mono-num text-xs text-emerald-200/75">
                          {t.yourEv}: {answerResult.gradeRes.chosenEVBB >= 0 ? '+' : ''}
                          {answerResult.gradeRes.chosenEVBB.toFixed(2)} BB · {t.evLoss}:{' '}
                          <span className="text-rose-300">
                            -{answerResult.gradeRes.evLossBB.toFixed(2)} BB
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      id="next-drill-btn"
                      type="button"
                      onClick={handleNextDrill}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-4 py-2 text-xs font-bold text-stone-950 shadow-md hover:brightness-105 cursor-pointer"
                    >
                      {t.nextSpot}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-start gap-2 rounded-xl bg-emerald-950/60 p-3 text-xs leading-relaxed text-emerald-100/90 border border-emerald-400/20">
                    <Lightbulb className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-amber-300">{t.keyTakeaway}</span>
                      {locDrill.keyTakeaway}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Coach Breakdown Reveal or Masked Pre-Answer Panel */}
        <div className="flex flex-col gap-3">
          {answerResult ? (
            <CoachPanel
              evaluation={panelEval}
              title={t.breakdownTitle}
              chosenOptionId={answerResult.option.id}
              gradeBadge={{
                grade: answerResult.gradeRes.grade,
                evLossBB: answerResult.gradeRes.evLossBB,
              }}
              cfrLoading={cfrLoading}
              cfrElapsedMs={cfrElapsedMs}
              cfrIneligibleReason={cfrIneligibleReason}
              cfrError={cfrError}
              canRunTurnCfr={canRunTurnCfr}
              onRunTurnCfr={runTurnCfr}
              canRunFlopCfr={canRunFlopCfr}
              onRunFlopCfr={runFlopCfr}
              onCancelCfr={cancelCfr}
            />
          ) : (
            <div className="panel-jade flex flex-col gap-3 rounded-2xl p-5 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
                <Target className="h-6 w-6" />
              </div>
              <h3 className="text-sm font-bold text-white">{t.lockedTitle}</h3>
              <p className="text-xs leading-relaxed text-emerald-100/65">
                {t.lockedDesc}
              </p>

              {/* Track Progress Mini-Bars */}
              <div className="mt-2 space-y-2 border-t border-emerald-200/10 pt-3 text-left">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/55">
                  {t.accuracyByTrack}
                </div>
                {ALL_TRACKS.map((tr) => {
                  const att = stats.trackAttempts[tr];
                  const cor = stats.trackCorrect[tr];
                  const pct = att > 0 ? Math.round((cor / att) * 100) : 0;
                  return (
                    <div key={tr} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-stone-300">
                          {localizeDrillTrack(tr, locale).shortTitle}
                        </span>
                        <span className="font-mono-num text-emerald-300">
                          {att > 0 ? `${pct}% (${cor}/${att})` : '—'}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

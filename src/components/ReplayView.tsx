import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  History,
  Trash2,
} from 'lucide-react';
import {
  DecisionGrade,
  SKILL_CATEGORY_LABELS,
  SkillCategory,
  computeAccuracyScore,
} from '../engine/coach';
import { HandReplayRecord, HeroDecisionRecord } from '../engine/game';
import { CoachPanel, GRADE_COLORS } from './CoachPanel';
import { EmptyCardSlot, PlayingCard } from './PlayingCard';

interface ReplayViewProps {
  currentHandReplay: HandReplayRecord | null;
  archivedReplays: HandReplayRecord[];
  fourColorDeck: boolean;
  onClearArchive: () => void;
  onGoToTable: () => void;
}

const SKILL_CATS: SkillCategory[] = ['preflop', 'value_sizing', 'aggression', 'defense'];
const GRADES: DecisionGrade[] = ['S', 'A', 'B', 'C', 'D'];

export const ReplayView: React.FC<ReplayViewProps> = ({
  currentHandReplay,
  archivedReplays,
  fourColorDeck,
  onClearArchive,
  onGoToTable,
}) => {
  const allHands = useMemo(() => {
    const list: HandReplayRecord[] = [];
    if (currentHandReplay && currentHandReplay.decisions.length > 0) {
      list.push(currentHandReplay);
    }
    for (const r of archivedReplays) {
      if (!list.some((existing) => existing.id === r.id)) {
        list.push(r);
      }
    }
    return list;
  }, [currentHandReplay, archivedReplays]);

  const [selectedHandId, setSelectedHandId] = useState<string>('all');
  const [blundersOnly, setBlundersOnly] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const selectedHand = useMemo(() => {
    if (selectedHandId === 'all') return null;
    return allHands.find((h) => h.id === selectedHandId) ?? allHands[0] ?? null;
  }, [allHands, selectedHandId]);

  // Decisions in current scope (single hand or full 20-hand session)
  const scopeDecisions: Array<HeroDecisionRecord & { handNumber: number }> = useMemo(() => {
    if (selectedHand) {
      return selectedHand.decisions.map((d) => ({
        ...d,
        handNumber: selectedHand.handNumber,
      }));
    }
    return allHands.flatMap((h) =>
      h.decisions.map((d) => ({ ...d, handNumber: h.handNumber }))
    );
  }, [selectedHand, allHands]);

  const filteredDecisions = useMemo(() => {
    if (!blundersOnly) return scopeDecisions;
    return scopeDecisions.filter((d) => d.grade === 'B' || d.grade === 'C' || d.grade === 'D');
  }, [scopeDecisions, blundersOnly]);

  const safeIdx = Math.min(stepIndex, Math.max(0, filteredDecisions.length - 1));
  const activeDecision = filteredDecisions[safeIdx] ?? null;

  // Aggregate summary metrics across scope
  const summary = useMemo(() => {
    const accuracy = computeAccuracyScore(scopeDecisions);
    const totalEvLoss = scopeDecisions.reduce((s, d) => s + d.evLossBB, 0);
    const gradeCounts: Record<DecisionGrade, number> = { S: 0, A: 0, B: 0, C: 0, D: 0 };
    const categoryStats: Record<
      SkillCategory,
      { count: number; evLoss: number; blunders: number }
    > = {
      preflop: { count: 0, evLoss: 0, blunders: 0 },
      value_sizing: { count: 0, evLoss: 0, blunders: 0 },
      aggression: { count: 0, evLoss: 0, blunders: 0 },
      defense: { count: 0, evLoss: 0, blunders: 0 },
    };

    for (const d of scopeDecisions) {
      gradeCounts[d.grade] += 1;
      const cat = categoryStats[d.skillCategory];
      cat.count += 1;
      cat.evLoss += d.evLossBB;
      if (d.grade === 'B' || d.grade === 'C' || d.grade === 'D') {
        cat.blunders += 1;
      }
    }

    return {
      accuracy,
      totalEvLoss: Number(totalEvLoss.toFixed(2)),
      gradeCounts,
      categoryStats,
    };
  }, [scopeDecisions]);

  if (allHands.length === 0) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
        <div className="panel-jade flex flex-col items-center gap-3 rounded-3xl p-8">
          <History className="h-10 w-10 text-amber-400" />
          <h2 className="text-lg font-bold text-white">No Hand Replays Recorded Yet</h2>
          <p className="text-sm text-emerald-100/70">
            Play hands on the Live Table (in HUD or Blind Test mode) — every Hero decision is
            automatically graded in BB EV and archived here (last 20 hands saved locally).
          </p>
          <button
            type="button"
            onClick={onGoToTable}
            className="mt-2 rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-bold text-stone-950 hover:bg-amber-300 cursor-pointer"
          >
            Play a Hand on Live Table
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4 px-3 pb-8 pt-3 sm:px-5">
      {/* Top Hand Selector & Blunders Filter */}
      <div className="panel-jade flex flex-wrap items-center justify-between gap-2.5 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="replay-hand-select"
            className="text-xs font-semibold text-emerald-200/75"
          >
            Scope:
          </label>
          <select
            id="replay-hand-select"
            value={selectedHandId}
            onChange={(e) => {
              setSelectedHandId(e.target.value);
              setStepIndex(0);
            }}
            className="min-h-[40px] max-w-full rounded-xl border border-emerald-300/25 bg-black/45 px-3 py-1.5 text-xs font-semibold text-stone-100 focus:border-amber-400 focus:outline-none"
          >
            <option value="all">
              All Archived Hands ({allHands.length} hands · {allHands.reduce((s, h) => s + h.decisions.length, 0)} decisions)
            </option>
            {allHands.map((h) => (
              <option key={h.id} value={h.id}>
                Hand #{h.handNumber} ({h.heroPosition}) · {h.accuracyScore}% Acc ·{' '}
                {h.netResultBB >= 0 ? '+' : ''}
                {h.netResultBB.toFixed(1)} BB
              </option>
            ))}
          </select>

          <button
            id="toggle-blunders-only"
            type="button"
            aria-pressed={blundersOnly}
            onClick={() => {
              setBlundersOnly((b) => !b);
              setStepIndex(0);
            }}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              blundersOnly
                ? 'border-rose-400/55 bg-rose-500/20 text-rose-200'
                : 'border-emerald-200/15 bg-black/35 text-emerald-100/75 hover:text-white'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Blunders Only (B/C/D)
          </button>
        </div>

        {archivedReplays.length > 0 && (
          <button
            type="button"
            onClick={onClearArchive}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-700/80 bg-stone-900/70 px-2.5 py-1.5 text-xs text-stone-400 hover:border-rose-400/40 hover:text-rose-300 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Archive
          </button>
        )}
      </div>

      {/* Top Summary Cards: Accuracy, EV Loss, Grade Dist, 4-Category Leak Diagnosis */}
      <div className="grid gap-3 md:grid-cols-3">
        {/* Accuracy & Total EV Loss */}
        <div className="panel-jade flex flex-col justify-between gap-3 rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-200/65">
              Accuracy & EV Leak
            </span>
            <BarChart3 className="h-4 w-4 text-amber-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] text-emerald-200/60">Accuracy Score</div>
              <div className="font-mono-num text-3xl font-extrabold text-emerald-300">
                {summary.accuracy}
                <span className="text-sm font-medium text-emerald-200/60">/100</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-emerald-200/60">Total EV Lost</div>
              <div className="font-mono-num text-3xl font-extrabold text-rose-300">
                -{summary.totalEvLoss.toFixed(2)}
                <span className="text-xs font-semibold text-rose-200/70"> BB</span>
              </div>
            </div>
          </div>
          <div className="text-[11px] text-emerald-200/60">
            Based on {scopeDecisions.length} Hero decision{scopeDecisions.length === 1 ? '' : 's'}
          </div>
        </div>

        {/* Grade Distribution */}
        <div className="panel-jade flex flex-col justify-between gap-2.5 rounded-2xl p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-200/65">
            Grade Distribution (S–D)
          </span>
          <div className="grid grid-cols-5 gap-2">
            {GRADES.map((g) => (
              <div
                key={g}
                className={`flex flex-col items-center rounded-xl border py-2 ${GRADE_COLORS[g]}`}
              >
                <span className="text-sm font-black">{g}</span>
                <span className="font-mono-num text-base font-bold">
                  {summary.gradeCounts[g]}
                </span>
              </div>
            ))}
          </div>
          <div className="text-[11px] text-emerald-200/60">
            S/A = optimal to minor leak · B/C/D = actionable study spots
          </div>
        </div>

        {/* 4-Category Leak Breakdown */}
        <div className="panel-jade flex flex-col gap-2 rounded-2xl p-4">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-200/65">
            4-Category Leak Diagnosis
          </span>
          <div className="space-y-2">
            {SKILL_CATS.map((cat) => {
              const st = summary.categoryStats[cat];
              const barPct =
                summary.totalEvLoss > 0
                  ? Math.min(100, (st.evLoss / summary.totalEvLoss) * 100)
                  : 0;
              return (
                <div key={cat} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate text-stone-200 font-medium">
                      {SKILL_CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono-num text-rose-300 shrink-0 ml-2">
                      -{st.evLoss.toFixed(2)} BB ({st.count})
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Decision Stepper & Visual Snapshot */}
      {activeDecision ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="panel-jade flex flex-col gap-4 rounded-2xl p-4 sm:p-5">
            {/* Stepper Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200/10 pb-3">
              <div className="flex items-center gap-2">
                <span
                  className={`font-mono-num flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-black ${
                    GRADE_COLORS[activeDecision.grade]
                  }`}
                >
                  {activeDecision.grade}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                    <span>
                      Hand #{activeDecision.handNumber} ·{' '}
                      <span className="uppercase text-amber-300">{activeDecision.street}</span>
                    </span>
                    <span className="rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200/80 border border-emerald-300/20">
                      {activeDecision.engineSource === 'cfr-wasm'
                        ? 'Solver-Approx. CFR'
                        : 'Heuristic EV'}
                    </span>
                  </div>
                  <div className="text-xs text-emerald-200/70">
                    Hero ({activeDecision.heroPosition}) vs {activeDecision.villainPosition} (
                    {activeDecision.villainArchetype})
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous decision"
                  disabled={safeIdx <= 0}
                  onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-emerald-200/20 bg-black/40 p-1.5 text-stone-200 hover:border-amber-400 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="font-mono-num px-2 text-xs font-bold text-stone-200">
                  {safeIdx + 1} / {filteredDecisions.length}
                </span>
                <button
                  type="button"
                  aria-label="Next decision"
                  disabled={safeIdx >= filteredDecisions.length - 1}
                  onClick={() =>
                    setStepIndex((i) => Math.min(filteredDecisions.length - 1, i + 1))
                  }
                  className="rounded-lg border border-emerald-200/20 bg-black/40 p-1.5 text-stone-200 hover:border-amber-400 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Visual Felt Snapshot */}
            <div className="felt-surface felt-inner-ring flex flex-col items-center gap-4 rounded-2xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="font-mono-num rounded-full bg-black/55 px-3 py-1 font-bold text-amber-300 border border-amber-400/35">
                  Pot: {activeDecision.pot.toFixed(1)}
                </span>
                {activeDecision.toCall > 0 && (
                  <span className="font-mono-num rounded-full bg-black/55 px-3 py-1 font-semibold text-rose-200 border border-rose-400/30">
                    To Call: {activeDecision.toCall.toFixed(1)}
                  </span>
                )}
                <span className="font-mono-num rounded-full bg-black/55 px-3 py-1 text-emerald-200 border border-emerald-400/25">
                  Stack: {activeDecision.heroStack.toFixed(1)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const c = activeDecision.board[idx];
                  return c ? (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      fourColor={fourColorDeck}
                      size="md"
                    />
                  ) : (
                    <EmptyCardSlot key={idx} size="md" />
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <PlayingCard
                  card={activeDecision.heroCards[0]}
                  fourColor={fourColorDeck}
                  size="lg"
                  highlighted
                />
                <PlayingCard
                  card={activeDecision.heroCards[1]}
                  fourColor={fourColorDeck}
                  size="lg"
                  highlighted
                />
              </div>
            </div>

            {/* Hero Action vs Coach Optimal Comparison */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div
                className={`rounded-xl border p-3.5 ${
                  activeDecision.evLossBB <= 0.12
                    ? 'border-emerald-400/40 bg-emerald-500/12'
                    : 'border-rose-400/40 bg-rose-500/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-300">
                  {activeDecision.evLossBB <= 0.12 ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-rose-400" />
                  )}
                  Hero Action
                </div>
                <div className="mt-1 text-base font-bold text-white">
                  {activeDecision.heroActionLabel}
                </div>
                <div className="font-mono-num mt-0.5 text-xs text-rose-300">
                  EV Loss: -{activeDecision.evLossBB.toFixed(2)} BB
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/12 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  Coach Optimal
                </div>
                <div className="mt-1 text-base font-bold text-emerald-100">
                  {activeDecision.evaluation.bestAction.label}
                </div>
                <div className="font-mono-num mt-0.5 text-xs text-emerald-300">
                  Est. EV: {activeDecision.evaluation.bestAction.evBB >= 0 ? '+' : ''}
                  {activeDecision.evaluation.bestAction.evBB.toFixed(2)} BB
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-200/10 bg-black/30 p-3 text-xs leading-relaxed text-emerald-100/85">
              {activeDecision.evaluation.summary}
            </div>
          </div>

          {/* Full Coach Panel for this decision */}
          <CoachPanel
            evaluation={activeDecision.evaluation}
            title="Decision EV Breakdown"
            gradeBadge={{
              grade: activeDecision.grade,
              evLossBB: activeDecision.evLossBB,
            }}
          />
        </div>
      ) : (
        <div className="panel-jade rounded-2xl p-8 text-center text-sm text-emerald-200/75">
          No blunders found in this scope — great discipline! Disable &ldquo;Blunders Only&rdquo; to
          inspect all decisions.
        </div>
      )}
    </div>
  );
};

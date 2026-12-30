import React from 'react';
import {
  Brain,
  CheckCircle2,
  Cpu,
  Loader2,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  CoachActionOption,
  CoachEvaluation,
  DecisionGrade,
  SKILL_CATEGORY_LABELS,
  TacticalStance,
} from '../engine/coach';
import { formatCardPretty } from '../engine/cards';

interface CoachPanelProps {
  evaluation: CoachEvaluation | null;
  title?: string;
  compact?: boolean;
  chosenOptionId?: string | null;
  gradeBadge?: { grade: DecisionGrade; evLossBB: number } | null;
  onSelectAction?: (option: CoachActionOption) => void;
  cfrLoading?: boolean;
  cfrElapsedMs?: number;
  cfrIneligibleReason?: string | null;
  cfrError?: string | null;
  canRunTurnCfr?: boolean;
  onRunTurnCfr?: () => void;
  onCancelCfr?: () => void;
}

const STANCE_STYLES: Record<TacticalStance, { bg: string; icon: React.ReactNode }> = {
  'Value Push': {
    bg: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    icon: <TrendingUp className="h-3.5 w-3.5" />,
  },
  'Balanced Play': {
    bg: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
    icon: <Sparkles className="h-3.5 w-3.5" />,
  },
  'Cautious / Pot Control': {
    bg: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
    icon: <Target className="h-3.5 w-3.5" />,
  },
  'Disciplined Fold': {
    bg: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
};

export const GRADE_COLORS: Record<DecisionGrade, string> = {
  S: 'bg-emerald-500/25 text-emerald-300 border-emerald-400/50',
  A: 'bg-teal-500/20 text-teal-300 border-teal-400/40',
  B: 'bg-amber-500/20 text-amber-300 border-amber-400/45',
  C: 'bg-orange-500/20 text-orange-300 border-orange-400/45',
  D: 'bg-rose-500/25 text-rose-300 border-rose-400/50',
};

export const CoachPanel: React.FC<CoachPanelProps> = ({
  evaluation,
  title = 'AI EV Strategy Coach',
  compact = false,
  chosenOptionId = null,
  gradeBadge = null,
  onSelectAction,
  cfrLoading = false,
  cfrElapsedMs = 0,
  cfrIneligibleReason = null,
  cfrError = null,
  canRunTurnCfr = false,
  onRunTurnCfr,
  onCancelCfr,
}) => {
  if (!evaluation) {
    return (
      <div className="panel-jade rounded-2xl p-4 text-sm text-emerald-100/60">
        <div className="flex items-center gap-2 font-semibold text-emerald-100">
          <Brain className="h-4 w-4 text-amber-400" />
          <span>{title}</span>
        </div>
        <p className="mt-2 text-xs text-emerald-100/55">
          Waiting for Hero&apos;s turn to compute live equity, pot odds, and optimal BB EV lines.
        </p>
      </div>
    );
  }

  const stanceCfg = STANCE_STYLES[evaluation.stance];
  const isCfr = evaluation.engineSource === 'cfr-wasm';
  const maxAbsEv = Math.max(
    1,
    ...evaluation.options.map((o) => Math.abs(o.evBB))
  );

  return (
    <div className="panel-jade flex flex-col gap-3 rounded-2xl p-3.5 sm:p-4">
      {/* Header & Tactical Stance */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Brain className="h-4 w-4 text-amber-400 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-100/90">
            {title}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {gradeBadge && (
            <span
              className={`font-mono-num inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${GRADE_COLORS[gradeBadge.grade]}`}
            >
              Grade {gradeBadge.grade}
              <span className="opacity-80">(-{gradeBadge.evLossBB.toFixed(2)} BB)</span>
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stanceCfg.bg}`}
          >
            {stanceCfg.icon}
            {evaluation.stance}
          </span>
        </div>
      </div>

      {/* Engine Provenance Banner (Solver-Approximated CFR vs Heuristic EV + Cancellable Turn Trigger) */}
      <div
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/15 bg-black/30 px-2.5 py-1.5 text-[11px]"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {cfrLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400 shrink-0" />
              <span className="font-semibold text-amber-200 truncate">
                Solving CFR in worker…{' '}
                {cfrElapsedMs > 0 ? `${(cfrElapsedMs / 1000).toFixed(1)}s` : ''}
              </span>
            </>
          ) : isCfr ? (
            <>
              <Cpu className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span
                className="font-bold text-emerald-300"
                title="Discounted-CFR solved on a compact HU SRP tree with assumed ranges"
              >
                Solver-Approximated (CFR)
              </span>
              <span className="font-mono-num text-[10px] text-emerald-200/70">
                ({evaluation.exploitabilityPct?.toFixed(2)}% expl
                {evaluation.solveTimeMs ? ` · ${Math.round(evaluation.solveTimeMs)}ms` : ''})
              </span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5 text-amber-400/80 shrink-0" />
              <span className="font-medium text-emerald-100/80 truncate">
                {cfrError
                  ? cfrError
                  : cfrIneligibleReason && !cfrIneligibleReason.startsWith('Preflop/Flop')
                  ? `Heuristic EV · ${cfrIneligibleReason}`
                  : 'Heuristic EV Engine'}
              </span>
            </>
          )}
        </div>

        {cfrLoading && onCancelCfr && (
          <button
            type="button"
            onClick={onCancelCfr}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-400/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
          >
            Cancel
          </button>
        )}

        {canRunTurnCfr && !isCfr && !cfrLoading && onRunTurnCfr && (
          <button
            id="run-turn-cfr-btn"
            type="button"
            onClick={onRunTurnCfr}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 cursor-pointer"
          >
            <Cpu className="h-3 w-3" />
            Run Turn CFR
          </button>
        )}
      </div>

      {/* Core Quantitative Metrics Strip */}
      <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-black/30 p-2 border border-emerald-200/10">
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-emerald-200/55">
            Equity ({evaluation.equityMethod === 'cfr' ? 'CFR' : evaluation.equityMethod === 'exact' ? 'Exact' : 'MC'})
          </span>
          <span className="font-mono-num text-sm font-bold text-emerald-300">
            {evaluation.equityPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-emerald-200/55">
            Pot Odds
          </span>
          <span className="font-mono-num text-sm font-bold text-amber-300">
            {evaluation.potOddsPct > 0 ? `${evaluation.potOddsPct.toFixed(1)}%` : 'Free'}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-emerald-200/55">
            SPR
          </span>
          <span className="font-mono-num text-sm font-bold text-stone-100">
            {evaluation.spr >= 50 ? '50+' : evaluation.spr.toFixed(1)}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-emerald-200/55">
            MDF
          </span>
          <span className="font-mono-num text-sm font-bold text-sky-300">
            {evaluation.potOddsPct > 0 ? `${evaluation.mdfPct.toFixed(0)}%` : '—'}
          </span>
        </div>
      </div>

      {/* Hand Strength, Texture & Draws */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="rounded-md bg-emerald-900/70 px-2 py-0.5 font-semibold text-emerald-100 border border-emerald-500/25">
          {evaluation.handLabel}
        </span>
        <span className="rounded-md bg-stone-900/80 px-2 py-0.5 text-stone-300 border border-stone-700/60">
          vs {evaluation.villainRangeLabel} ({evaluation.villainCombos} combos)
        </span>
        {!compact &&
          evaluation.boardTexture.tags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-md bg-black/35 px-2 py-0.5 text-emerald-200/75 border border-emerald-300/15"
            >
              {tag}
            </span>
          ))}
      </div>

      {evaluation.draws.cleanOutCount > 0 && (
        <div className="rounded-lg bg-emerald-950/60 px-2.5 py-1.5 text-[11px] border border-emerald-400/20">
          <span className="font-semibold text-amber-300">
            Draws ({evaluation.draws.cleanOutCount} clean outs):{' '}
          </span>
          <span className="text-emerald-100/85">{evaluation.draws.summary}</span>
          {!compact && evaluation.draws.cleanOuts.length <= 15 && (
            <div className="font-mono-num mt-1 text-[10px] text-emerald-200/65">
              Outs: {evaluation.draws.cleanOuts.map(formatCardPretty).join(' ')}
            </div>
          )}
        </div>
      )}

      {/* Action EV Rankings */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-emerald-200/55 px-1">
          <span>{isCfr ? 'Action Line & Nash Freq' : 'Action Line'}</span>
          <span>{isCfr ? 'CFR EV (BB)' : 'Est. EV (BB)'}</span>
        </div>
        {evaluation.options.map((opt) => {
          const isBest = opt.isOptimal;
          const isChosen = chosenOptionId === opt.id;
          const barWidth =
            isCfr && opt.gtoFreqPct !== undefined
              ? Math.max(4, Math.min(100, opt.gtoFreqPct))
              : Math.max(8, Math.min(100, (Math.abs(opt.evBB) / maxAbsEv) * 100));
          const evPositive = opt.evBB >= 0;

          return (
            <div
              key={opt.id}
              onClick={onSelectAction ? () => onSelectAction(opt) : undefined}
              className={`group rounded-xl border p-2 transition-colors ${
                onSelectAction ? 'cursor-pointer hover:border-amber-400/55' : ''
              } ${
                isBest
                  ? 'border-emerald-400/45 bg-emerald-500/12'
                  : isChosen
                  ? 'border-amber-400/55 bg-amber-500/10'
                  : 'border-emerald-200/10 bg-black/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  {isBest && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  )}
                  <span
                    className={`truncate text-xs font-semibold ${
                      isBest ? 'text-emerald-200' : 'text-stone-200'
                    }`}
                  >
                    {opt.label}
                  </span>
                  {opt.gtoFreqPct !== undefined && (
                    <span
                      className={`font-mono-num rounded px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                        opt.gtoFreqPct >= 50
                          ? 'bg-emerald-500/25 text-emerald-200'
                          : opt.gtoFreqPct >= 10
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {opt.gtoFreqPct.toFixed(0)}%
                    </span>
                  )}
                  {isChosen && (
                    <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      YOU
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!isBest && opt.evLossBB > 0 && Math.abs(evaluation.bestAction.evBB) > 0.01 && (
                    <span className="font-mono-num text-[10px] text-rose-300/80">
                      -{opt.evLossBB.toFixed(2)}
                    </span>
                  )}
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      evPositive ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {opt.evBB >= 0 ? '+' : ''}
                    {opt.evBB.toFixed(2)} BB
                  </span>
                </div>
              </div>

              {/* Frequency / EV bar */}
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/45">
                <div
                  className={`h-full rounded-full ${
                    isBest
                      ? 'bg-gradient-to-r from-emerald-500 to-amber-400'
                      : evPositive
                      ? 'bg-emerald-500/60'
                      : 'bg-rose-500/65'
                  }`}
                  style={{ width: `${barWidth}%` }}
                />
              </div>

              {/* Micro-metrics & rationale */}
              {!compact && (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-emerald-100/65">
                  <span className="leading-snug">{opt.rationale}</span>
                  {(opt.foldEquityPct > 0 || opt.equityWhenCalledPct > 0) && (
                    <span className="font-mono-num text-[10px] text-emerald-200/55 shrink-0">
                      {opt.foldEquityPct > 0 ? `FE ${opt.foldEquityPct}% · ` : ''}
                      {opt.equityWhenCalledPct > 0 ? `EqCalled ${opt.equityWhenCalledPct}%` : ''}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Blockers & Skill Tag */}
      {!compact && (
        <div className="flex flex-col gap-1 border-t border-emerald-200/10 pt-2 text-[11px] text-emerald-100/70">
          <div>
            <span className="font-semibold text-amber-300/90">Blockers: </span>
            {evaluation.blockerNotes[0]}
          </div>
          <div className="text-[10px] text-emerald-200/50">
            Skill Focus: {SKILL_CATEGORY_LABELS[evaluation.skillCategory]}
          </div>
        </div>
      )}
    </div>
  );
};

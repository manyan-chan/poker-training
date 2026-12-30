import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { rangeMatrixToString } from '../engine/cards';
import { CoachEvaluation, CoachSpotInput } from '../engine/coach';
import {
  cancelPendingCfrSolves,
  getCfrIneligibilityReason,
  solveSpotWithCfrWasm,
} from '../engine/wasmSolver';

export interface HybridCoachResult {
  evaluation: CoachEvaluation | null;
  cfrLoading: boolean;
  cfrElapsedMs: number;
  cfrIneligibleReason: string | null;
  cfrError: string | null;
  canRunTurnCfr: boolean;
  canRunFlopCfr: boolean;
  runTurnCfr: () => void;
  runFlopCfr: () => void;
  cancelCfr: () => void;
}

export function buildHybridSpotKey(spot: CoachSpotInput | null): string {
  if (!spot) return '';
  const rangeSig = spot.villainRange ? rangeMatrixToString(spot.villainRange) : '';
  const hudSig = spot.villainHUD
    ? `${spot.villainHUD.handsPlayed},${spot.villainHUD.vpipHands},${spot.villainHUD.pfrHands},${spot.villainHUD.threeBetHands},${spot.villainHUD.postflopBetsRaises},${spot.villainHUD.postflopCalls}`
    : '';
  const lineSig = spot.streetActionLine
    ? spot.streetActionLine.map((i) => `${i.kind}:${i.amountTenths ?? ''}`).join(',')
    : '';
  const expSig = spot.exploitOverride
    ? `${spot.exploitOverride.lockFoldPct ?? ''},${spot.exploitOverride.bluffFreqScale ?? ''},${spot.exploitOverride.aggressionScale ?? ''}`
    : '';
  return [
    spot.street,
    `${spot.heroCards[0].id},${spot.heroCards[1].id}`,
    spot.board.map((c) => c.id).join(','),
    spot.pot.toFixed(2),
    spot.toCall.toFixed(2),
    spot.heroStack.toFixed(2),
    spot.villainStack.toFixed(2),
    (spot.heroCurrentBet ?? 0).toFixed(2),
    spot.heroPosition,
    spot.villainPosition ?? '',
    String(spot.isInPosition ?? ''),
    String(spot.isPreflopAggressor ?? ''),
    String(spot.facingBetCount ?? ''),
    String(spot.preflopRaiseCount ?? ''),
    String(spot.priorStreetAggression ?? 0),
    lineSig,
    String(spot.playersInPot ?? 2),
    String(Boolean(spot.isHeadsUp)),
    String(spot.rakePct ?? 0),
    String(spot.rakeCapBB ?? 0),
    spot.villainArchetype ?? '',
    spot.solveMode ?? '',
    expSig,
    hudSig,
    String(Boolean(spot.applyArchetypeToCustomRange)),
    spot.villainRangeLabel ?? '',
    rangeSig,
  ].join('|');
}

/**
 * Upgrades eligible HU River spots asynchronously via the non-blocking
 * postflop-solver WASM Web Worker, and provides cancellable on-demand Turn and
 * Flop CFR triggers with bounded time budgets. Always keys CFR results to spotKey
 * so stale evaluations can never leak across renders.
 */
export function useHybridCoach(
  spot: CoachSpotInput | null,
  baseEvaluation: CoachEvaluation | null,
  autoSolveRiver = true,
  includeRangeSummary = false
): HybridCoachResult {
  const [cfrState, setCfrState] = useState<{
    key: string;
    evaluation: CoachEvaluation;
  } | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [cfrElapsedMs, setCfrElapsedMs] = useState(0);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(null);
  const reqIdRef = useRef(0);
  const loadingStartRef = useRef(0);

  const spotKey = useMemo(() => buildHybridSpotKey(spot), [spot]);
  const cfrIneligibleReason = useMemo(
    () => (spot ? getCfrIneligibilityReason(spot) : null),
    [spot]
  );

  // Only expose CFR state if it matches the exact current spotKey (zero 1-render stale window)
  const activeCfrEval =
    cfrState && cfrState.key === spotKey ? cfrState.evaluation : null;
  const cfrLoading = loadingKey !== null && loadingKey === spotKey;
  const cfrError = errorState && errorState.key === spotKey ? errorState.message : null;

  // Live elapsed timer while a worker solve is running
  useEffect(() => {
    if (!cfrLoading) {
      setCfrElapsedMs(0);
      return;
    }
    loadingStartRef.current = performance.now();
    setCfrElapsedMs(0);
    const id = window.setInterval(() => {
      setCfrElapsedMs(Math.round(performance.now() - loadingStartRef.current));
    }, 200);
    return () => window.clearInterval(id);
  }, [cfrLoading, spotKey]);

  // Auto-solve eligible River spots; cancel any stale in-flight solve when spot changes
  useEffect(() => {
    const myReq = ++reqIdRef.current;

    if (
      !autoSolveRiver ||
      !spot ||
      !baseEvaluation ||
      spot.street !== 'river' ||
      cfrIneligibleReason !== null
    ) {
      setLoadingKey(null);
      return () => {
        cancelPendingCfrSolves();
      };
    }

    setLoadingKey(spotKey);
    setErrorState(null);
    solveSpotWithCfrWasm(spot, baseEvaluation, {
      timeoutMs: 6500,
      includeRangeSummary,
    })
      .then((upgraded) => {
        if (reqIdRef.current !== myReq) return;
        if (upgraded) {
          setCfrState({ key: spotKey, evaluation: upgraded });
        }
      })
      .catch((err) => {
        if (reqIdRef.current !== myReq) return;
        setErrorState({
          key: spotKey,
          message: err instanceof Error ? err.message : 'CFR solve failed',
        });
      })
      .finally(() => {
        if (reqIdRef.current === myReq) {
          setLoadingKey(null);
        }
      });

    return () => {
      if (reqIdRef.current === myReq) {
        reqIdRef.current += 1;
      }
      cancelPendingCfrSolves();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey, autoSolveRiver, cfrIneligibleReason, includeRangeSummary]);

  const cancelCfr = useCallback(() => {
    reqIdRef.current += 1;
    cancelPendingCfrSolves();
    setLoadingKey(null);
    setCfrElapsedMs(0);
  }, []);

  const triggerStreetCfr = useCallback(
    (
      targetStreet: 'turn' | 'flop',
      opts: { maxIterations: number; targetExploitabilityPct: number; timeoutMs: number }
    ) => {
      if (
        !spot ||
        !baseEvaluation ||
        spot.street !== targetStreet ||
        cfrIneligibleReason !== null
      ) {
        return;
      }
      const myReq = ++reqIdRef.current;
      const keyForSolve = spotKey;
      setLoadingKey(keyForSolve);
      setErrorState(null);

      solveSpotWithCfrWasm(spot, baseEvaluation, {
        ...opts,
        includeRangeSummary,
      })
        .then((upgraded) => {
          if (reqIdRef.current !== myReq) return;
          if (upgraded) {
            setCfrState({ key: keyForSolve, evaluation: upgraded });
          } else {
            setErrorState({
              key: keyForSolve,
              message: `${targetStreet === 'turn' ? 'Turn' : 'Flop'} solve exceeded time or memory budget — showing heuristic EV.`,
            });
          }
        })
        .catch((err) => {
          if (reqIdRef.current !== myReq) return;
          setErrorState({
            key: keyForSolve,
            message: err instanceof Error ? err.message : `${targetStreet} solve failed`,
          });
        })
        .finally(() => {
          if (reqIdRef.current === myReq) {
            setLoadingKey(null);
          }
        });
    },
    [spot, baseEvaluation, spotKey, cfrIneligibleReason, includeRangeSummary]
  );

  const runTurnCfr = useCallback(() => {
    triggerStreetCfr('turn', {
      maxIterations: 60,
      targetExploitabilityPct: 0.9,
      timeoutMs: 14000,
    });
  }, [triggerStreetCfr]);

  const runFlopCfr = useCallback(() => {
    triggerStreetCfr('flop', {
      maxIterations: 32,
      targetExploitabilityPct: 2.0,
      timeoutMs: 25000,
    });
  }, [triggerStreetCfr]);

  return {
    evaluation: activeCfrEval ?? baseEvaluation,
    cfrLoading,
    cfrElapsedMs,
    cfrIneligibleReason,
    cfrError,
    canRunTurnCfr: Boolean(
      spot &&
        spot.street === 'turn' &&
        cfrIneligibleReason === null &&
        !activeCfrEval &&
        !cfrLoading
    ),
    canRunFlopCfr: Boolean(
      spot &&
        spot.street === 'flop' &&
        cfrIneligibleReason === null &&
        !activeCfrEval &&
        !cfrLoading
    ),
    runTurnCfr,
    runFlopCfr,
    cancelCfr,
  };
}

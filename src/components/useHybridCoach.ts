import { useCallback, useEffect, useRef, useState } from 'react';
import { CoachEvaluation, CoachSpotInput } from '../engine/coach';
import { solveSpotWithCfrWasm } from '../engine/wasmSolver';

interface HybridCoachResult {
  evaluation: CoachEvaluation | null;
  cfrLoading: boolean;
  canRunTurnCfr: boolean;
  runTurnCfr: () => void;
}

/**
 * Seamlessly upgrades River spots automatically via the non-blocking b-inary/postflop-solver
 * WASM Web Worker (~160ms), and provides an on-demand Deep Turn CFR trigger (~5–8s).
 */
export function useHybridCoach(
  spot: CoachSpotInput | null,
  baseEvaluation: CoachEvaluation | null,
  autoSolveRiver = true
): HybridCoachResult {
  const [cfrEval, setCfrEval] = useState<CoachEvaluation | null>(null);
  const [cfrLoading, setCfrLoading] = useState(false);
  const reqIdRef = useRef(0);

  // Build a stable fingerprint for the current spot
  const spotKey = spot
    ? `${spot.street}|${spot.heroCards[0].id},${spot.heroCards[1].id}|${spot.board
        .map((c) => c.id)
        .join(',')}|${spot.pot.toFixed(2)}|${spot.toCall.toFixed(2)}|${spot.heroStack.toFixed(
        2
      )}|${spot.heroPosition}|${spot.villainArchetype ?? ''}|${
        spot.villainRangeLabel ?? ''
      }|${spot.villainRange ? Object.keys(spot.villainRange).length : 0}`
    : '';

  useEffect(() => {
    const myReq = ++reqIdRef.current;
    setCfrEval(null);

    if (
      !autoSolveRiver ||
      !spot ||
      !baseEvaluation ||
      spot.street !== 'river' ||
      spot.board.length !== 5
    ) {
      setCfrLoading(false);
      return;
    }

    setCfrLoading(true);
    solveSpotWithCfrWasm(spot, baseEvaluation)
      .then((upgraded) => {
        if (reqIdRef.current !== myReq) return;
        if (upgraded) setCfrEval(upgraded);
      })
      .catch(() => {
        // Gracefully keep calibrated heuristic evaluation on any worker/WASM error
      })
      .finally(() => {
        if (reqIdRef.current === myReq) setCfrLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey, autoSolveRiver]);

  const runTurnCfr = useCallback(() => {
    if (!spot || !baseEvaluation || spot.street !== 'turn' || spot.board.length !== 4) {
      return;
    }
    const myReq = ++reqIdRef.current;
    setCfrLoading(true);
    solveSpotWithCfrWasm(spot, baseEvaluation, {
      maxIterations: 110,
      targetExploitabilityPct: 0.55,
    })
      .then((upgraded) => {
        if (reqIdRef.current !== myReq) return;
        if (upgraded) setCfrEval(upgraded);
      })
      .catch(() => {
        // Keep heuristic fallback cleanly
      })
      .finally(() => {
        if (reqIdRef.current === myReq) setCfrLoading(false);
      });
  }, [spot, baseEvaluation]);

  return {
    evaluation: cfrEval ?? baseEvaluation,
    cfrLoading,
    canRunTurnCfr: Boolean(
      spot && spot.street === 'turn' && spot.board.length === 4 && !cfrEval
    ),
    runTurnCfr,
  };
}

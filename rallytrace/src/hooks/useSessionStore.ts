import { useState, useCallback, useMemo, useEffect } from 'react';
import type { TrainingSession, StrokeRep, StrokeStatus } from '../data/types';
import { getValidStrokes, summarizeSessionMetrics, type SessionMetricsSummary } from '../services/metrics';

export interface SessionStore {
  session: TrainingSession;
  selectedStrokeId: string | null;
  validCount: number;
  totalCount: number;
  summary: SessionMetricsSummary;
}

export function useSessionStore(initialSession: TrainingSession) {
  const [strokes, setStrokes] = useState<StrokeRep[]>(initialSession.strokes);
  const [selectedStrokeId, setSelectedStrokeId] = useState<string | null>(
    initialSession.strokes[0]?.id ?? null
  );

  // 当 session 切换时重置 strokes 和 selectedStrokeId
  useEffect(() => {
    setStrokes(initialSession.strokes);
    setSelectedStrokeId(initialSession.strokes[0]?.id ?? null);
  }, [initialSession.id, initialSession.strokes]);

  const session: TrainingSession = useMemo(
    () => ({ ...initialSession, strokes }),
    [initialSession, strokes]
  );

  const validStrokes = useMemo(() => getValidStrokes(strokes), [strokes]);
  const summary = useMemo(() => summarizeSessionMetrics(strokes), [strokes]);

  const selectedStroke = useMemo(
    () => strokes.find((s) => s.id === selectedStrokeId) ?? null,
    [strokes, selectedStrokeId]
  );

  const setStrokeStatus = useCallback((strokeId: string, status: StrokeStatus) => {
    setStrokes((prev) =>
      prev.map((s) => (s.id === strokeId ? { ...s, userStatus: status } : s))
    );
  }, []);

  const selectStroke = useCallback((strokeId: string) => {
    setSelectedStrokeId(strokeId);
  }, []);

  return {
    session,
    strokes,
    validStrokes,
    validCount: validStrokes.length,
    totalCount: strokes.length,
    summary,
    selectedStroke,
    selectedStrokeId,
    setStrokeStatus,
    selectStroke,
  };
}
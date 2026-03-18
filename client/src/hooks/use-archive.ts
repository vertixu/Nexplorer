import { useState, useRef, useCallback, useEffect } from 'react';

export type ConflictDecision = 'replace' | 'skip' | 'cancel';

export interface ArchiveConflict {
  archivePath: string;
  existingPath: string;
}

export type ArchiveStatus =
  | 'idle'
  | 'starting'
  | 'awaiting-conflict'
  | 'running'
  | 'complete'
  | 'error'
  | 'cancelled';

export interface ArchiveState {
  jobId: string | null;
  opType: 'extract' | 'pack' | null;
  status: ArchiveStatus;
  totalFiles: number;
  processedFiles: number;
  currentFile: string;
  speedHistory: number[]; // files/sec rolling samples (max 60)
  outputPath: string | null;
  errorMessage: string | null;
  conflicts: ArchiveConflict[];
  sourceName: string;
  destPath: string;
  startedAt: number;
}

const INITIAL_STATE: ArchiveState = {
  jobId: null,
  opType: null,
  status: 'idle',
  totalFiles: 0,
  processedFiles: 0,
  currentFile: '',
  speedHistory: [],
  outputPath: null,
  errorMessage: null,
  conflicts: [],
  sourceName: '',
  destPath: '',
  startedAt: 0,
};

interface RawEvent {
  type: string;
  totalFiles?: number;
  processedFiles?: number;
  currentFile?: string;
  outputPath?: string;
  message?: string;
  conflicts?: ArchiveConflict[];
}

export function useArchive() {
  const [state, setState] = useState<ArchiveState>(INITIAL_STATE);
  const esRef = useRef<EventSource | null>(null);
  const prevProgressRef = useRef<{ count: number; time: number } | null>(null);

  const closeES = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
  }, []);

  const reset = useCallback(() => {
    closeES();
    setState(INITIAL_STATE);
    prevProgressRef.current = null;
  }, [closeES]);

  const connectSSE = useCallback(
    (jobId: string) => {
      closeES();
      const es = new EventSource(`/api/archive/progress/${jobId}`);
      esRef.current = es;

      es.onmessage = (e: MessageEvent) => {
        const data = JSON.parse(e.data as string) as RawEvent;

        setState((prev) => {
          const now = Date.now();
          let newSpeedHistory = prev.speedHistory;

          if (data.type === 'progress' && data.processedFiles != null) {
            const pf = data.processedFiles;
            if (prevProgressRef.current && pf > prevProgressRef.current.count) {
              const dt = (now - prevProgressRef.current.time) / 1000;
              if (dt > 0.05) {
                const fps = (pf - prevProgressRef.current.count) / dt;
                newSpeedHistory = [...prev.speedHistory.slice(-59), fps];
                prevProgressRef.current = { count: pf, time: now };
              }
            } else if (!prevProgressRef.current) {
              prevProgressRef.current = { count: pf, time: now };
            }
          }

          if (data.type === 'info') {
            return {
              ...prev,
              status: ((data.conflicts?.length ?? 0) > 0
                ? 'awaiting-conflict'
                : 'running') as ArchiveStatus,
              totalFiles: data.totalFiles ?? prev.totalFiles,
              conflicts: data.conflicts ?? [],
            };
          }

          if (data.type === 'progress') {
            return {
              ...prev,
              status: 'running' as ArchiveStatus,
              processedFiles: data.processedFiles ?? prev.processedFiles,
              currentFile: data.currentFile ?? prev.currentFile,
              speedHistory: newSpeedHistory,
            };
          }

          if (data.type === 'complete') {
            es.close();
            return {
              ...prev,
              status: 'complete' as ArchiveStatus,
              processedFiles: data.processedFiles ?? prev.totalFiles,
              outputPath: data.outputPath ?? null,
            };
          }

          if (data.type === 'error') {
            es.close();
            return {
              ...prev,
              status: 'error' as ArchiveStatus,
              errorMessage: data.message ?? 'Unknown error',
            };
          }

          if (data.type === 'cancelled') {
            es.close();
            return { ...prev, status: 'cancelled' as ArchiveStatus };
          }

          return prev;
        });
      };

      es.onerror = () => {
        setState((prev) => {
          if (['complete', 'error', 'cancelled'].includes(prev.status)) return prev;
          return {
            ...prev,
            status: 'error' as ArchiveStatus,
            errorMessage: 'Connection to server lost',
          };
        });
      };
    },
    [closeES],
  );

  const startExtract = useCallback(
    async (sourcePath: string, destPath: string): Promise<boolean> => {
      const sourceName = sourcePath.split('/').pop() ?? sourcePath;
      setState({
        ...INITIAL_STATE,
        status: 'starting',
        opType: 'extract',
        sourceName,
        destPath,
        startedAt: Date.now(),
      });
      prevProgressRef.current = null;

      try {
        const res = await fetch('/api/archive/start-extract', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sourcePath, destPath }),
        });

        if (!res.ok) {
          const err = (await res.json()) as { message: string };
          setState((prev) => ({ ...prev, status: 'error', errorMessage: err.message }));
          return false;
        }

        const { jobId } = (await res.json()) as { jobId: string };
        setState((prev) => ({ ...prev, jobId }));
        connectSSE(jobId);
        return true;
      } catch (e) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: (e as Error).message,
        }));
        return false;
      }
    },
    [connectSSE],
  );

  const startPack = useCallback(
    async (paths: string[], outputPath: string, format: string): Promise<boolean> => {
      const sourceName =
        paths.length === 1 ? (paths[0].split('/').pop() ?? paths[0]) : `${paths.length} items`;
      setState({
        ...INITIAL_STATE,
        status: 'starting',
        opType: 'pack',
        sourceName,
        destPath: outputPath,
        startedAt: Date.now(),
      });
      prevProgressRef.current = null;

      try {
        const res = await fetch('/api/archive/start-pack', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paths, outputPath, format }),
        });

        if (!res.ok) {
          const err = (await res.json()) as { message: string };
          setState((prev) => ({ ...prev, status: 'error', errorMessage: err.message }));
          return false;
        }

        const { jobId } = (await res.json()) as { jobId: string };
        setState((prev) => ({ ...prev, jobId }));
        connectSSE(jobId);
        return true;
      } catch (e) {
        setState((prev) => ({
          ...prev,
          status: 'error',
          errorMessage: (e as Error).message,
        }));
        return false;
      }
    },
    [connectSSE],
  );

  const resolveConflict = useCallback(
    async (decision: ConflictDecision) => {
      const { jobId } = state;
      if (!jobId) return;
      if (decision !== 'cancel') {
        setState((prev) => ({ ...prev, status: 'running', conflicts: [] }));
      }
      await fetch('/api/archive/conflict-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId, decision }),
      });
    },
    [state],
  );

  const cancel = useCallback(async () => {
    const { jobId } = state;
    if (!jobId) return;
    await fetch('/api/archive/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId }),
    }).catch(() => {
      /* best effort */
    });
  }, [state]);

  useEffect(() => () => closeES(), [closeES]);

  return { state, startExtract, startPack, resolveConflict, cancel, reset };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import recordedBundleRaw from './data/recorded-case.json';
import { TopBar } from './components/TopBar';
import { FirstDivergencePanel } from './components/FirstDivergencePanel';
import { TimelineScrubber } from './components/TimelineScrubber';
import { VerificationModal } from './components/VerificationModal';
import { VivisectStage } from './three/VivisectStage';
import type { AppMode, RecordedCaseBundle, RunRecord, ScenePhase } from './types';
import { useSettings } from './settings';
import { usePhaseSounds } from './audio/usePhaseSounds';

const recordedBundle = recordedBundleRaw as unknown as RecordedCaseBundle;
const API_URL = 'http://localhost:7778';
const WS_URL = 'ws://localhost:7778';
// The live Node probe only exists on a developer machine; hosted builds use the recorded case.
const LIVE_PROBE_ENABLED = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

export function RaceStudio({ onHome }: { onHome: () => void }) {
  const settings = useSettings();
  const [mode, setMode] = useState<AppMode>('RECORDED');
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [verificationOpen, setVerificationOpen] = useState(false);

  const [beforeRun, setBeforeRun] = useState<RunRecord | null>(recordedBundle.before);
  const [afterRun, setAfterRun] = useState<RunRecord | null>(null);
  const [activeRun, setActiveRun] = useState<RunRecord | null>(recordedBundle.before);

  const [phase, setPhase] = useState<ScenePhase>('PREVIEW_HEALTHY');
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [exorcising, setExorcising] = useState(false);

  const [selectedService, setSelectedService] = useState<string>('InventoryService');
  const reducedMotion = settings.reducedMotion;
  const [showLegend, setShowLegend] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);

  const animRafRef = useRef<number | null>(null);
  const lastRafTsRef = useRef<number | null>(null);

  const maxDurationMs = useMemo(() => Math.max(25, activeRun?.durationMs ?? 25), [activeRun]);
  const firstErrorMs = useMemo(() => {
    const err = activeRun?.frames.find((f) => f.status === 'error');
    return err?.tMs ?? maxDurationMs * 0.72;
  }, [activeRun, maxDurationMs]);

  const progress = useMemo(
    () => Math.min(1, Math.max(0, currentTimeMs / maxDurationMs)),
    [currentTimeMs, maxDurationMs]
  );

  // Derive fuel level smoothly from phase and timeline progress
  const fuelLevel = useMemo(() => {
    if (phase === 'PREVIEW_HEALTHY') return 1;
    if (phase === 'HEALED' || phase === 'EXORCISING') return 1;
    if (phase === 'FUEL_DEPLETED') return 0;
    if (!activeRun?.testPassed && currentTimeMs >= firstErrorMs) {
      const over = Math.min(1, (currentTimeMs - firstErrorMs) / Math.max(4, maxDurationMs - firstErrorMs));
      return Math.max(0, 0.55 * (1 - over));
    }
    return 1 - progress * 0.35;
  }, [phase, activeRun, currentTimeMs, firstErrorMs, maxDurationMs, progress]);

  const syncPhaseFromTime = useCallback(
    (run: RunRecord | null, tMs: number) => {
      if (!run) {
        setPhase('PREVIEW_HEALTHY');
        return;
      }
      const dur = Math.max(25, run.durationMs);
      if (run.testPassed) {
        setPhase(tMs >= dur * 0.92 ? 'HEALED' : 'RUNNING');
        return;
      }
      const errMs = run.frames.find((f) => f.status === 'error')?.tMs ?? dur * 0.72;
      if (tMs >= dur * 0.96) {
        setPhase('FUEL_DEPLETED');
      } else if (tMs >= errMs) {
        setPhase('COLLISION_CRUMBLING');
      } else {
        setPhase('RUNNING');
      }
    },
    []
  );

  // Check optional local haunted-api & attach WebSocket listener
  useEffect(() => {
    let ws: WebSocket | null = null;
    let cancelled = false;

    if (!LIVE_PROBE_ENABLED) return;

    fetch(`${API_URL}/api/health`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        setLiveAvailable(true);
        ws = new WebSocket(WS_URL);
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.type === 'mcp_verification' && msg.dossier?.afterRun) {
              const verifiedRun = {
                ...msg.dossier.afterRun,
                sourceExcerpt: msg.dossier.sourceExcerpt,
                testOutput: msg.testOutput
              };
              setMode('LIVE');
              setAfterRun(verifiedRun);
              setActiveRun(verifiedRun);
              setCurrentTimeMs(0);
              setIsPlaying(true);
              setPhase('RUNNING');
            }
          } catch {
            // ignore malformed ws frame
          }
        };
      })
      .catch(() => {
        setLiveAvailable(false);
      });

    return () => {
      cancelled = true;
      ws?.close();
    };
  }, []);

  // Playback loop (stretches ~26ms real Node trace into ~2.8s cinematic 3D playback)
  useEffect(() => {
    if (!isPlaying || !activeRun) {
      lastRafTsRef.current = null;
      return;
    }

    const playbackRealSeconds = reducedMotion ? 1.0 : 2.8;
    const msPerRealSecond = maxDurationMs / playbackRealSeconds;

    const tick = (now: number) => {
      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const dtSec = Math.min(0.05, (now - lastRafTsRef.current) / 1000);
      lastRafTsRef.current = now;

      setCurrentTimeMs((prev) => {
        const next = Math.min(maxDurationMs, prev + dtSec * msPerRealSecond);
        syncPhaseFromTime(activeRun, next);
        if (next >= maxDurationMs) {
          setIsPlaying(false);
        }
        return next;
      });

      animRafRef.current = requestAnimationFrame(tick);
    };

    animRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (animRafRef.current !== null) cancelAnimationFrame(animRafRef.current);
      lastRafTsRef.current = null;
    };
  }, [isPlaying, activeRun, maxDurationMs, reducedMotion, syncPhaseFromTime]);

  const startRecordedInvestigation = useCallback(() => {
        setMode('RECORDED');
    setBeforeRun(recordedBundle.before);
    setAfterRun(null);
    setActiveRun(recordedBundle.before);
    setCurrentTimeMs(0);
    setPhase('RUNNING');
    setIsPlaying(true);
  }, []);

  const triggerRace = useCallback(async () => {
        if (liveAvailable) {
      try {
        setMode('LIVE');
        const res = await fetch(`${API_URL}/api/trigger-race`, { method: 'POST' });
        const data = await res.json();
        const run: RunRecord = {
          ...data.dossier.latestRun,
          firstInconsistency: data.dossier.firstInconsistency,
          probableCause: data.dossier.probableCause,
          sourceExcerpt: data.dossier.sourceExcerpt,
          testOutput: data.testOutput
        };
        if (run.testPassed) {
          setAfterRun(run);
        } else {
          setBeforeRun(run);
        }
        setActiveRun(run);
        setCurrentTimeMs(0);
        setPhase('RUNNING');
        setIsPlaying(true);
        return;
      } catch {
        // Fallback to recorded
      }
    }
    startRecordedInvestigation();
  }, [liveAvailable, startRecordedInvestigation]);

  const handleExorcise = useCallback(async () => {
    if (exorcising) return;
    setExorcising(true);
    setIsPlaying(false);
    setPhase('EXORCISING');

    try {
      if (liveAvailable && mode === 'LIVE') {
        const res = await fetch(`${API_URL}/api/exorcise`, { method: 'POST' });
        const data = await res.json();
        const fixedRun: RunRecord = {
          ...data.dossier.afterRun,
          probableCause: data.dossier.probableCause,
          sourceExcerpt: data.dossier.sourceExcerpt,
          testOutput: data.testOutput
        };
        setAfterRun(fixedRun);
        setActiveRun(fixedRun);
        setCurrentTimeMs(0);
        setPhase('RUNNING');
        setIsPlaying(true);
        setExorcising(false);
        return;
      }

      // Recorded / fallback mode: show authentic pre-captured passing test run after brief verification beat
      await new Promise((r) => setTimeout(r, reducedMotion ? 250 : 950));
      setAfterRun(recordedBundle.after);
      setActiveRun(recordedBundle.after);
      setCurrentTimeMs(0);
      setPhase('RUNNING');
      setIsPlaying(true);
    } finally {
      setExorcising(false);
    }
  }, [exorcising, liveAvailable, mode, reducedMotion]);

  const handleResetDemo = useCallback(async () => {
    setIsPlaying(false);
    if (liveAvailable) {
      try {
        await fetch(`${API_URL}/api/reset-bug`, { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setAfterRun(null);
    setBeforeRun(recordedBundle.before);
    setActiveRun(recordedBundle.before);
    setCurrentTimeMs(0);
    setPhase('PREVIEW_HEALTHY');
  }, [liveAvailable]);

  const handleSeek = useCallback(
    (timeMs: number) => {
      setIsPlaying(false);
      if (mode === 'RECORDED') setMode('REPLAY');
      setCurrentTimeMs(timeMs);
      syncPhaseFromTime(activeRun, timeMs);
    },
    [activeRun, mode, syncPhaseFromTime]
  );

  const handleStep = useCallback(
    (direction: -1 | 1) => {
      const frames = activeRun?.frames ?? [];
      if (frames.length === 0) return;
      setIsPlaying(false);
      if (mode === 'RECORDED') setMode('REPLAY');

      const sorted = [...frames].sort((a, b) => a.tMs - b.tMs);
      if (direction === 1) {
        const next = sorted.find((f) => f.tMs > currentTimeMs + 0.25) ?? sorted[sorted.length - 1];
        setCurrentTimeMs(next.tMs);
        syncPhaseFromTime(activeRun, next.tMs);
      } else {
        const prev = [...sorted].reverse().find((f) => f.tMs < currentTimeMs - 0.25) ?? sorted[0];
        setCurrentTimeMs(prev.tMs);
        syncPhaseFromTime(activeRun, prev.tMs);
      }
    },
    [activeRun, currentTimeMs, mode, syncPhaseFromTime]
  );

  const handleSwitchRunView = useCallback(
    (runType: 'before' | 'after') => {
      const target = runType === 'before' ? beforeRun : afterRun;
      if (!target) return;
      setMode('REPLAY');
      setActiveRun(target);
      setCurrentTimeMs(0);
      setPhase('RUNNING');
      setIsPlaying(true);
    },
    [beforeRun, afterRun]
  );

  usePhaseSounds(phase);

  const activeFrame = useMemo(() => {
    const frames = activeRun?.frames ?? [];
    return [...frames].reverse().find((f) => f.tMs <= currentTimeMs + 0.5) ?? null;
  }, [activeRun, currentTimeMs]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#171819] text-[#F2EFE9] overflow-hidden">
      <TopBar
        mode={mode}
        phase={phase}
        activeRun={activeRun}
        onStartInvestigation={startRecordedInvestigation}
        onTriggerRace={triggerRace}
        onResetDemo={handleResetDemo}
        onHome={onHome}
        evidenceOpen={showEvidence}
        onToggleEvidence={() => setShowEvidence((v) => !v)}
      />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <section className="flex-1 min-h-[320px] p-3" data-spiders>
          <VivisectStage
            phase={phase}
            progress={progress}
            fuelLevel={fuelLevel}
            isPatchedRun={Boolean(activeRun?.testPassed)}
            activeFrame={activeFrame}
            beforeRun={beforeRun}
            afterRun={afterRun}
            selectedService={selectedService}
            onSelectService={setSelectedService}
            reducedMotion={reducedMotion}
            theme={settings.theme}
            buildingStyle={settings.buildingStyle}
            showLegend={showLegend}
            onToggleLegend={() => setShowLegend((v) => !v)}
            onExorcise={handleExorcise}
            exorcising={exorcising}
          />
        </section>

        {showEvidence && <FirstDivergencePanel
          phase={phase}
          activeRun={activeRun}
          beforeRun={beforeRun}
          afterRun={afterRun}
          currentTimeMs={currentTimeMs}
          onExorcise={handleExorcise}
          exorcising={exorcising}
          onOpenVerificationModal={() => setVerificationOpen(true)}
        />}
      </main>

      <TimelineScrubber
        activeRun={activeRun}
        currentTimeMs={currentTimeMs}
        maxDurationMs={maxDurationMs}
        isPlaying={isPlaying}
        onTogglePlay={() => {
          if (currentTimeMs >= maxDurationMs) {
            setCurrentTimeMs(0);
            setPhase('RUNNING');
          }
          setIsPlaying((p) => !p);
        }}
        onSeek={handleSeek}
        onStep={handleStep}
        onSwitchRunView={handleSwitchRunView}
        hasBeforeAndAfter={Boolean(beforeRun && afterRun)}
      />

      <VerificationModal
        open={verificationOpen}
        beforeRun={beforeRun}
        afterRun={afterRun}
        onReplayRun={handleSwitchRunView}
        onClose={() => setVerificationOpen(false)}
      />
    </div>
  );
}

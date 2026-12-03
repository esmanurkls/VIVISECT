import { useSettings } from '../settings';
import { Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { CheckpointFrame, RunRecord } from '../types';

interface TimelineScrubberProps {
  activeRun: RunRecord | null;
  currentTimeMs: number;
  maxDurationMs: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSeek: (timeMs: number) => void;
  onStep: (direction: -1 | 1) => void;
  onSwitchRunView?: (runType: 'before' | 'after') => void;
  hasBeforeAndAfter?: boolean;
}

export function TimelineScrubber({
  activeRun,
  currentTimeMs,
  maxDurationMs,
  isPlaying,
  onTogglePlay,
  onSeek,
  onStep,
  onSwitchRunView,
  hasBeforeAndAfter
}: TimelineScrubberProps) {
  const { t } = useSettings();
  const frames: CheckpointFrame[] = activeRun?.frames ?? [];
  const safeMax = Math.max(25, maxDurationMs);
  const pct = Math.min(100, Math.max(0, (currentTimeMs / safeMax) * 100));

  const crashMarkers = frames.filter((f) => f.status === 'error' || f.stage === 'readStock');
  const firstError = frames.find((f) => f.status === 'error');
  const isHealed = Boolean(activeRun?.testPassed);

  // Deterministic waveform points derived from frame density
  const waveformPoints = Array.from({ length: 44 }, (_, i) => {
    const tSlice = (i / 43) * safeMax;
    const nearby = frames.filter((f) => Math.abs(f.tMs - tSlice) < safeMax / 18).length;
    const spike = nearby > 0 ? Math.min(24, 6 + nearby * 6) : 2;
    const y = 30 - spike * (i % 2 === 0 ? 1 : 0.65);
    return `${(i / 43) * 1000},${y.toFixed(1)}`;
  }).join(' ');

  return (
    <footer className="h-24 px-4 bg-[#171819] border-t border-[#2E3134] flex items-center gap-4 shrink-0">
      {/* Transport Controls */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onStep(-1)}
          className="p-2 rounded bg-[#202224] hover:bg-[#2a2d30] border border-[#2E3134] text-[#F2EFE9] transition-colors"
          title={t('tl.back')}
        >
          <SkipBack className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onTogglePlay}
          className={`p-2 rounded border transition-colors ${
            isHealed
              ? 'bg-[#8B956E] hover:bg-[#A3B18A] border-[#A3B18A] text-[#171819]'
              : 'bg-[#FF6B42] hover:bg-[#ff7e59] border-[#FF6B42] text-[#171819]'
          }`}
          title={isPlaying ? t('tl.pause') : t('tl.play')}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
        </button>

        <button
          onClick={() => onStep(1)}
          className="p-2 rounded bg-[#202224] hover:bg-[#2a2d30] border border-[#2E3134] text-[#F2EFE9] transition-colors"
          title={t('tl.fwd')}
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Time Readout & Optional Before/After Toggle */}
      <div className="min-w-[200px] hidden sm:block">
        <div className="font-mono text-xs font-semibold text-[#F2EFE9]">
          t = {currentTimeMs.toFixed(2)} ms{' '}
          <span className={isHealed ? 'text-[#A3B18A]' : firstError ? 'text-[#FF6B42]' : 'text-[#9BA09A]'}>
            — {isHealed ? t('tl.passed') : firstError ? t('tl.crash') : t('tl.standby')}
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1 font-mono text-[10px] text-[#9BA09A]">
          <span>{t('tl.window', { max: safeMax.toFixed(2) })}</span>
          {hasBeforeAndAfter && onSwitchRunView && (
            <div className="flex items-center gap-1 ml-1">
              <button
                onClick={() => onSwitchRunView('before')}
                className={`px-1.5 py-0.5 rounded border ${
                  activeRun?.runType === 'before'
                    ? 'border-[#D64218] bg-[#D64218]/20 text-[#FF6B42]'
                    : 'border-[#2E3134] text-[#9BA09A]'
                }`}
              >
                {t('tl.before')}
              </button>
              <button
                onClick={() => onSwitchRunView('after')}
                className={`px-1.5 py-0.5 rounded border ${
                  activeRun?.runType === 'after'
                    ? 'border-[#8B956E] bg-[#8B956E]/20 text-[#A3B18A]'
                    : 'border-[#2E3134] text-[#9BA09A]'
                }`}
              >
                {t('tl.after')}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Interactive EKG Waveform + Error Markers + Scrubber */}
      <div className="relative flex-1 h-14 bg-[#121314] rounded border border-[#2E3134] overflow-hidden flex items-center">
        <svg viewBox="0 0 1000 36" preserveAspectRatio="none" className="w-full h-full opacity-90">
          <line x1="0" y1="30" x2="1000" y2="30" stroke="#2E3134" strokeWidth="1" />
          <polyline
            fill="none"
            stroke={isHealed ? '#8B956E' : '#9BA09A'}
            strokeWidth="1.8"
            points={waveformPoints}
          />
        </svg>

        {/* Collision / Event Markers */}
        {crashMarkers.map((m) => {
          const leftPct = Math.min(98, Math.max(2, (m.tMs / safeMax) * 100));
          const isErr = m.status === 'error';
          return (
            <button
              key={m.id}
              onClick={() => onSeek(m.tMs)}
              style={{ left: `${leftPct}%` }}
              className="absolute top-0 bottom-0 -translate-x-1/2 group z-10 flex flex-col items-center justify-start"
              title={`${m.reqLabel} ${m.stage} @ t=${m.tMs}ms`}
            >
              <span
                className={`w-[2px] h-full ${
                  isErr ? 'bg-[#D64218]' : isHealed ? 'bg-[#A3B18A]/70' : 'bg-[#FF6B42]/75'
                }`}
              />
              <span
                className={`absolute top-1 px-1 rounded font-mono text-[8px] font-bold text-[#171819] whitespace-nowrap ${
                  isErr ? 'bg-[#D64218] text-[#F2EFE9]' : isHealed ? 'bg-[#A3B18A]' : 'bg-[#FF6B42]'
                }`}
              >
                {m.tMs.toFixed(0)}ms
              </span>
            </button>
          );
        })}

        {/* Draggable Playhead */}
        <div
          style={{ left: `${pct}%` }}
          className="absolute top-0 bottom-0 w-0.5 bg-[#F2EFE9] shadow-[0_0_8px_#F2EFE9] pointer-events-none z-20"
        />

        <input
          type="range"
          min={0}
          max={safeMax}
          step={0.1}
          value={Math.min(safeMax, currentTimeMs)}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-30"
          aria-label={t('tl.scrubber')}
        />
      </div>
    </footer>
  );
}

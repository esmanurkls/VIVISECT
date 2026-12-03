import { FileSearch, Play, RotateCcw, Zap } from 'lucide-react';
import type { AppMode, RunRecord, ScenePhase } from '../types';
import { LangToggle, SettingsMenu, SoundToggle } from './SettingsMenu';
import { useSettings } from '../settings';
import type { StringKey } from '../i18n';

interface TopBarProps {
  mode: AppMode;
  phase: ScenePhase;
  activeRun: RunRecord | null;
  onStartInvestigation: () => void;
  onTriggerRace: () => void;
  onResetDemo: () => void;
  onHome: () => void;
  evidenceOpen: boolean;
  onToggleEvidence: () => void;
}

export function TopBar({ mode, phase, activeRun, onStartInvestigation, onTriggerRace, onResetDemo, onHome, evidenceOpen, onToggleEvidence }: TopBarProps) {
  const { t } = useSettings();
  const isHealed = phase === 'HEALED' || activeRun?.testPassed;
  const stock = phase === 'PREVIEW_HEALTHY' ? 1 : isHealed ? 0 : activeRun?.finalStock ?? -1;

  return (
    <header className="h-14 px-4 bg-[#171819] border-b border-[#2E3134] flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3">
        <button
          onClick={onHome}
          className="font-display-tight text-2xl tracking-wider text-[#F2EFE9] hover:text-[var(--vv-accent)] transition-colors leading-none"
          title={t('race.home')}
        >
          VIVISECT
        </button>
        <span
          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[10px] font-semibold border ${
            mode === 'LIVE'
              ? 'bg-[#8B956E]/15 border-[#8B956E] text-[#A3B18A]'
              : mode === 'REPLAY'
                ? 'bg-[#FF6B42]/15 border-[#FF6B42] text-[#FF6B42]'
                : 'bg-[#202224] border-[#2E3134] text-[#F2EFE9]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${mode === 'LIVE' ? 'bg-[#A3B18A] animate-pulse' : mode === 'REPLAY' ? 'bg-[#FF6B42]' : 'bg-[#D64218]'}`} />
          {t(`mode.${mode}` as StringKey)}
        </span>
        <span
          className={`hidden md:inline-block px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
            isHealed
              ? 'border-[#8B956E] text-[#A3B18A]'
              : phase === 'PREVIEW_HEALTHY'
                ? 'border-[#2E3134] text-[#9BA09A]'
                : 'border-[#D64218] text-[#FF6B42]'
          }`}
          title={t('race.stockTitle')}
        >
          {t('race.stock', { n: stock })}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onResetDemo}
          className="p-2 rounded bg-[#202224] hover:bg-[#2a2d30] border border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9] transition-colors"
          title={t('race.reset')}
          aria-label={t('race.reset')}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          onClick={onTriggerRace}
          className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1.5 rounded bg-[#202224] hover:bg-[#2a2d30] border border-[#2E3134] hover:border-[#FF6B42] font-mono text-[11px] font-semibold text-[#F2EFE9] transition-colors"
          title={t('race.triggerTitle')}
        >
          <Zap className="w-3.5 h-3.5 text-[#FF6B42]" />
          {t('race.trigger')}
        </button>
        <button
          onClick={onStartInvestigation}
          className="flex items-center gap-1.5 whitespace-nowrap px-3.5 py-1.5 rounded bg-[#FF6B42] hover:bg-[#ff7e59] font-mono text-[11px] font-bold text-[#171819] transition-colors shadow-[0_0_20px_rgba(255,107,66,0.25)]"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          {t('race.start')}
        </button>
        <button
          onClick={onToggleEvidence}
          className={`p-2 rounded border bg-[#202224] transition-colors ${evidenceOpen ? 'border-[var(--vv-accent)] text-[#F2EFE9]' : 'border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]'}`}
          title={t('race.evidence')}
          aria-label={t('race.evidence')}
        >
          <FileSearch className="w-4 h-4" />
        </button>
        <LangToggle />
        <SoundToggle />
        <SettingsMenu />
      </div>
    </header>
  );
}

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import type { Autopsy } from '../engine/explain';
import { useSettings } from '../settings';

interface CrashCardProps {
  autopsy: Autopsy;
  subject: string;
  tone: 'error' | 'warning' | 'info';
  onClose?: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}

/** “Why did it collapse?” — one card, three short answers. */
export function CrashCard({ autopsy, subject, tone, onClose, actions, children }: CrashCardProps) {
  const { t } = useSettings();
  const color = tone === 'error' ? 'var(--vv-error, #D64218)' : tone === 'warning' ? '#FF9B42' : '#9BA09A';
  return (
    <div
      className="pointer-events-auto w-full max-w-xl rounded-lg bg-[#131416]/95 border p-4 backdrop-blur-md shadow-[0_18px_60px_rgba(0,0,0,0.6)] vv-rise"
      style={{ borderColor: color }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[10px] tracking-widest truncate" style={{ color }}>
            {subject}
            {autopsy.line ? ` · ${t('card.line')} ${autopsy.line}` : ''}
          </div>
          <div className="font-display-tight text-2xl text-[#F2EFE9] leading-tight mt-0.5">{autopsy.title}</div>
        </div>
        {onClose && (
          <button onClick={onClose} className="p-1 rounded text-[#9BA09A] hover:text-[#F2EFE9]" aria-label={t('card.close')}>
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <dl className="mt-3 space-y-2.5 text-[13px] leading-relaxed">
        <div>
          <dt className="font-mono text-[10px] tracking-widest text-[#9BA09A]">{t('card.what')}</dt>
          <dd className="text-[#F2EFE9]/90">{autopsy.what}</dd>
        </div>
        {autopsy.why && (
          <div>
            <dt className="font-mono text-[10px] tracking-widest text-[#9BA09A]">{t('card.why')}</dt>
            <dd className="text-[#F2EFE9]/80">{autopsy.why}</dd>
          </div>
        )}
        <div>
          <dt className="font-mono text-[10px] tracking-widest text-[#A3B18A]">{t('card.fix')}</dt>
          <dd className="text-[#F2EFE9]/90">{autopsy.fix}</dd>
        </div>
      </dl>

      {children}
      {actions && <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

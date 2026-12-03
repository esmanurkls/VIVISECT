import { useEffect, useRef, useState } from 'react';
import { Settings2, Volume2, VolumeX } from 'lucide-react';
import { useSettings } from '../settings';
import { BUILDING_STYLES, THEMES, type ThemeId } from '../themes';
import type { StringKey } from '../i18n';

export function LangToggle() {
  const { lang, update, t } = useSettings();
  return (
    <button
      onClick={() => update({ lang: lang === 'tr' ? 'en' : 'tr' })}
      className="h-[34px] px-2 rounded border border-[#2E3134] bg-[#202224]/80 font-mono text-[11px] font-bold text-[#9BA09A] hover:text-[#F2EFE9] transition-colors"
      title={t('lang.switch')}
      aria-label={t('lang.switch')}
    >
      <span className={lang === 'tr' ? 'text-[#F2EFE9]' : ''}>TR</span>
      <span className="mx-0.5 text-[#4B5056]">/</span>
      <span className={lang === 'en' ? 'text-[#F2EFE9]' : ''}>EN</span>
    </button>
  );
}

export function SoundToggle() {
  const { sound, update, t } = useSettings();
  return (
    <button
      onClick={() => update({ sound: !sound })}
      className="p-2 rounded border border-[#2E3134] bg-[#202224]/80 text-[#9BA09A] hover:text-[#F2EFE9] transition-colors"
      aria-label={sound ? t('sound.on') : t('sound.off')}
      title={sound ? t('sound.on') : t('sound.off')}
    >
      {sound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
    </button>
  );
}

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className="w-full flex items-center justify-between py-1.5 text-left font-mono text-[11px] text-[#F2EFE9]">
      {label}
      <span className={`w-8 h-4 rounded-full relative transition-colors ${on ? 'bg-[var(--vv-accent)]' : 'bg-[#2E3134]'}`}>
        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-[#171819] transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

export function SettingsMenu() {
  const s = useSettings();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={`p-2 rounded border bg-[#202224]/80 transition-colors ${open ? 'border-[var(--vv-accent)] text-[#F2EFE9]' : 'border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]'}`}
        aria-label={s.t('settings.open')}
        title={s.t('settings.open')}
      >
        <Settings2 className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-64 rounded-lg bg-[#171819]/97 border border-[#2E3134] shadow-[0_20px_60px_rgba(0,0,0,0.6)] p-3 backdrop-blur-md">
          <div className="font-mono text-[10px] tracking-widest text-[#9BA09A] mb-2">{s.t('settings.theme')}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(THEMES) as ThemeId[]).map((id) => {
              const t = THEMES[id];
              return (
                <button
                  key={id}
                  onClick={() => s.update({ themeId: id })}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded border font-mono text-[10px] text-left transition-colors ${
                    s.themeId === id ? 'border-[var(--vv-accent)] text-[#F2EFE9]' : 'border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ background: `radial-gradient(circle at 35% 35%, ${t.moon}, ${t.sky} 75%)`, boxShadow: `0 0 6px ${t.moonGlow}` }} />
                  {s.t(`theme.${id}` as StringKey)}
                </button>
              );
            })}
          </div>

          <div className="font-mono text-[10px] tracking-widest text-[#9BA09A] mt-3 mb-2">{s.t('settings.buildings')}</div>
          <div className="grid grid-cols-3 gap-1.5">
            {BUILDING_STYLES.map((b) => (
              <button
                key={b.id}
                onClick={() => s.update({ buildingStyle: b.id })}
                className={`px-1.5 py-1.5 rounded border font-mono text-[10px] transition-colors ${
                  s.buildingStyle === b.id ? 'border-[var(--vv-accent)] text-[#F2EFE9]' : 'border-[#2E3134] text-[#9BA09A] hover:text-[#F2EFE9]'
                }`}
              >
                {s.t(`style.${b.id}` as StringKey)}
              </button>
            ))}
          </div>

          <div className="mt-3 pt-2 border-t border-[#2E3134]">
            <Toggle label={s.t('settings.sound')} on={s.sound} onClick={() => s.update({ sound: !s.sound })} />
            <Toggle label={s.t('settings.spiders')} on={s.spiders} onClick={() => s.update({ spiders: !s.spiders })} />
            <Toggle label={s.t('settings.reducedMotion')} on={s.reducedMotion} onClick={() => s.update({ reducedMotion: !s.reducedMotion })} />
          </div>
        </div>
      )}
    </div>
  );
}

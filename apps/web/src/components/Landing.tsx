import { useState, type ReactNode } from 'react';
import { ArrowRight, Code2, FileArchive, FlaskConical, Github, Play, ScanSearch, Skull, Building2 } from 'lucide-react';
import { CityStage } from '../three/CityStage';
import { DEMO_CITY } from '../three/demoCity';
import { SettingsMenu, SoundToggle } from './SettingsMenu';
import { useSettings } from '../settings';
import { SAMPLES } from '../engine/samples';
import type { LabIntent } from './CodeStudio';

/** Shows an image from /public/assets if the user dropped one in, otherwise the fallback. */
function OptionalArt({ src, fallback, className }: { src: string; fallback: ReactNode; className?: string }) {
  const [ok, setOk] = useState(true);
  return ok ? <img src={src} alt="" className={className} onError={() => setOk(false)} /> : <>{fallback}</>;
}

interface LandingProps {
  onOpenCase: () => void;
  onOpenLab: (intent: LabIntent) => void;
}

export function Landing({ onOpenCase, onOpenLab }: LandingProps) {
  const { theme, buildingStyle, reducedMotion } = useSettings();
  const [gh, setGh] = useState('');

  const steps = [
    {
      icon: <Code2 className="w-6 h-6" />,
      art: '/assets/step-feed.png',
      title: 'Feed it code',
      text: 'A snippet, a sample, a GitHub repo or a ZIP.'
    },
    {
      icon: <Building2 className="w-6 h-6" />,
      art: '/assets/step-city.png',
      title: 'Watch it run',
      text: 'Functions and files rise as buildings. The pumpkin flies the execution path — its fuel is the system’s health.'
    },
    {
      icon: <ScanSearch className="w-6 h-6" />,
      art: '/assets/step-autopsy.png',
      title: 'Read the autopsy',
      text: 'When a building collapses, click it: what happened, why, the exact line, and the fix.'
    }
  ];

  return (
    <div className="h-screen w-screen overflow-y-auto overflow-x-hidden bg-[#111214] text-[#F2EFE9]">
      {/* nav */}
      <nav className="fixed top-0 inset-x-0 z-40 h-14 px-5 flex items-center justify-between bg-gradient-to-b from-[#111214]/90 to-transparent">
        <span className="font-display-tight text-2xl tracking-wider">VIVISECT</span>
        <div className="flex items-center gap-2">
          <a href="#how" className="hidden sm:inline px-3 py-1.5 font-mono text-[11px] text-[#9BA09A] hover:text-[#F2EFE9]">How it works</a>
          <a href="#try" className="hidden sm:inline px-3 py-1.5 font-mono text-[11px] text-[#9BA09A] hover:text-[#F2EFE9]">Try it</a>
          <SoundToggle />
          <SettingsMenu />
        </div>
      </nav>

      {/* hero */}
      <section className="relative h-screen min-h-[560px]" data-spiders>
        <div className="absolute inset-0">
          <CityStage
            buildings={DEMO_CITY}
            phase="PREVIEW_HEALTHY"
            progress={0}
            fuelLevel={1}
            tour={[]}
            focusId={null}
            selectedId={null}
            theme={theme}
            style={buildingStyle}
            reducedMotion={reducedMotion}
            interactive={false}
            autoRotate
          />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#111214]/95 via-[#111214]/55 to-transparent pointer-events-none" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#111214] to-transparent pointer-events-none" />

        <div className="relative z-10 h-full max-w-6xl mx-auto px-6 flex flex-col justify-center">
          <OptionalArt src="/assets/hero-pumpkin.png" className="w-28 h-28 object-contain mb-4 drop-shadow-[0_0_30px_rgba(255,107,66,0.5)]" fallback={null} />
          <h1 className="font-display-tight text-6xl md:text-8xl leading-[0.92] max-w-3xl">
            Your code
            <br />
            has <span style={{ color: theme.accent }}>ghosts.</span>
          </h1>
          <p className="mt-5 max-w-lg text-[15px] text-[#F2EFE9]/75 leading-relaxed">
            Vivisect turns running code into a haunted 3D city. When something breaks, a building collapses — and tells you exactly why.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#try" className="flex items-center gap-2 px-5 py-3 rounded-md font-mono text-sm font-bold text-[#171819] transition hover:brightness-110" style={{ background: theme.accent }}>
              Start dissecting <ArrowRight className="w-4 h-4" />
            </a>
            <button onClick={onOpenCase} className="flex items-center gap-2 px-5 py-3 rounded-md border border-[#F2EFE9]/25 hover:border-[#F2EFE9]/60 font-mono text-sm text-[#F2EFE9] transition-colors backdrop-blur-sm">
              <Play className="w-4 h-4 fill-current" /> Watch a live race
            </button>
          </div>
        </div>
      </section>

      {/* how it works */}
      <section id="how" className="max-w-6xl mx-auto px-6 py-24">
        <h2 className="font-display-tight text-4xl md:text-5xl">How it works</h2>
        <div className="mt-10 grid md:grid-cols-3 gap-5">
          {steps.map((s, i) => (
            <div key={s.title} className="relative p-6 rounded-xl bg-[#171819] border border-[#2E3134]">
              <div className="absolute top-5 right-5 font-display-tight text-5xl text-[#2E3134]">{i + 1}</div>
              <OptionalArt
                src={s.art}
                className="w-16 h-16 object-contain"
                fallback={
                  <div className="w-12 h-12 rounded-lg flex items-center justify-center bg-[#202224] border border-[#2E3134]" style={{ color: theme.accent }}>
                    {s.icon}
                  </div>
                }
              />
              <h3 className="mt-5 font-display-tight text-2xl">{s.title}</h3>
              <p className="mt-2 text-sm text-[#F2EFE9]/65 leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-8 grid sm:grid-cols-3 gap-3 font-mono text-[11px] text-[#9BA09A]">
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: theme.healed }} /> healthy / healed</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: theme.warning }} /> risky — click to see why</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: theme.error }} /> collapsed — the autopsy waits inside</div>
        </div>
      </section>

      {/* try */}
      <section id="try" className="max-w-6xl mx-auto px-6 pb-24" data-spiders>
        <h2 className="font-display-tight text-4xl md:text-5xl">Pick a specimen</h2>

        <div className="mt-10 grid lg:grid-cols-3 gap-5">
          {/* flagship */}
          <button onClick={onOpenCase} className="group text-left p-6 rounded-xl border bg-[#171819] transition-colors lg:row-span-2 flex flex-col" style={{ borderColor: theme.accent }}>
            <Skull className="w-7 h-7" style={{ color: theme.accent }} />
            <div className="mt-4 font-mono text-[10px] tracking-widest" style={{ color: theme.accent }}>FLAGSHIP CASE</div>
            <h3 className="mt-1 font-display-tight text-3xl">Two orders. One item.</h3>
            <p className="mt-3 text-sm text-[#F2EFE9]/65 leading-relaxed flex-1">
              A real Node.js checkout race. Trigger it live, rewind to the divergence, patch it through Kiro MCP and prove it with <span className="font-mono">node --test</span>.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 font-mono text-xs font-bold" style={{ color: theme.accent }}>
              Open the case <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </span>
          </button>

          {/* samples */}
          <div className="p-6 rounded-xl bg-[#171819] border border-[#2E3134] lg:col-span-2">
            <div className="flex items-center gap-2 font-mono text-[10px] tracking-widest text-[#9BA09A]">
              <FlaskConical className="w-4 h-4" /> SAMPLE SPECIMENS
            </div>
            <div className="mt-4 grid sm:grid-cols-2 gap-2.5">
              {SAMPLES.map((s) => (
                <button key={s.id} onClick={() => onOpenLab({ kind: 'sample', id: s.id })} className="text-left p-3.5 rounded-lg bg-[#131416] border border-[#2E3134] hover:border-[#9BA09A] transition-colors">
                  <div className="font-mono text-[10px] tracking-widest" style={{ color: theme.accent }}>{s.tagline.toUpperCase()}</div>
                  <div className="font-display-tight text-xl mt-0.5">{s.name}</div>
                </button>
              ))}
            </div>
          </div>

          {/* own code */}
          <button onClick={() => onOpenLab({ kind: 'paste' })} className="text-left p-6 rounded-xl bg-[#171819] border border-[#2E3134] hover:border-[#9BA09A] transition-colors">
            <Code2 className="w-6 h-6 text-[#9BA09A]" />
            <h3 className="mt-3 font-display-tight text-2xl">Your own code</h3>
            <p className="mt-1.5 text-sm text-[#F2EFE9]/60">Paste JS / TS. It really runs, sandboxed in your browser.</p>
          </button>

          {/* github + zip */}
          <div className="p-6 rounded-xl bg-[#171819] border border-[#2E3134] flex flex-col gap-3">
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (gh.trim()) onOpenLab({ kind: 'github', url: gh.trim() });
              }}
            >
              <div className="relative flex-1">
                <Github className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#9BA09A]" />
                <input
                  value={gh}
                  onChange={(e) => setGh(e.target.value)}
                  placeholder="github.com/owner/repo"
                  className="w-full pl-9 pr-3 py-2.5 rounded-md bg-[#0f1012] border border-[#2E3134] focus:border-[var(--vv-accent)] outline-none font-mono text-xs"
                />
              </div>
              <button type="submit" className="px-3 rounded-md font-mono text-xs font-bold text-[#171819]" style={{ background: theme.accent }} aria-label="Scan repository">
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            <label className="flex items-center justify-center gap-2 py-2.5 rounded-md border border-dashed border-[#2E3134] hover:border-[var(--vv-accent)] cursor-pointer font-mono text-xs text-[#9BA09A] hover:text-[#F2EFE9] transition-colors">
              <FileArchive className="w-4 h-4" /> Upload a project .zip
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onOpenLab({ kind: 'zip', file: f });
                }}
              />
            </label>
            <p className="font-mono text-[10px] text-[#9BA09A]">Whole projects get a static autopsy — every file becomes a building.</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#2E3134] py-6 text-center font-mono text-[10px] tracking-widest text-[#4B5056]">KIROWEEN 2026 · FRANKENSTEIN · MIT</footer>
    </div>
  );
}

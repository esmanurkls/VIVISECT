import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Code2, Copy, FileArchive, Flame, Github, Loader2, Play, Sparkles, Terminal, Wand2, X, FlaskConical, ChevronLeft } from 'lucide-react';
import { CityStage, type CityBuilding } from '../three/CityStage';
import { DEMO_CITY } from '../three/demoCity';
import { CodeEditor } from './CodeEditor';
import { CrashCard } from './CrashCard';
import { LangToggle, SettingsMenu, SoundToggle } from './SettingsMenu';
import { useSettings } from '../settings';
import { usePhaseSounds } from '../audio/usePhaseSounds';
import { runSnippet, type SnippetRun } from '../engine/run';
import { analyzeSource, worstSeverity, type FileReport, type Finding } from '../engine/analyze';
import { explainFinding, explainRun, type Autopsy } from '../engine/explain';
import { findingCopy, kiroPrompt } from '../engine/copy';
import { DEFAULT_PASTE, SAMPLES, sampleName, sampleTagline } from '../engine/samples';
import { districtOf, loadGithub, loadZip, MAX_FILES, SourceError, type Project } from '../engine/sources';
import type { StringKey } from '../i18n';
import type { ScenePhase } from '../types';

export type LabIntent = { kind: 'sample'; id: string } | { kind: 'paste' } | { kind: 'github'; url?: string } | { kind: 'zip'; file?: File };
type Tab = 'samples' | 'code' | 'github' | 'zip';

type Loaded =
  | { kind: 'snippet'; run: SnippetRun; sampleId: string | null; fixed: boolean }
  | { kind: 'project'; project: Project; reports: FileReport[]; worst: string | null };

const TOP = '__top';
const IDLE_CITY: CityBuilding[] = DEMO_CITY.map((b) => ({ ...b, health: 'idle', activity: 0 }));
const basename = (p: string) => p.split('/').pop() ?? p;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));


export function CodeStudio({ intent, onHome }: { intent: LabIntent; onHome: () => void }) {
  const settings = useSettings();
  const { theme, buildingStyle, reducedMotion, lang, t } = settings;
  const errText = (e: unknown) =>
    e instanceof SourceError ? t(`err.${e.code}` as StringKey, { detail: e.detail }) : e instanceof Error ? e.message : String(e);

  const [tab, setTab] = useState<Tab>(intent.kind === 'sample' ? 'samples' : intent.kind === 'paste' ? 'code' : intent.kind);
  const [drawer, setDrawer] = useState(true);
  const [code, setCode] = useState(DEFAULT_PASTE);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [ghUrl, setGhUrl] = useState(intent.kind === 'github' ? intent.url ?? '' : '');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [phase, setPhase] = useState<ScenePhase>('PREVIEW_HEALTHY');
  const [progress, setProgress] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cardHidden, setCardHidden] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const playToken = useRef(0);

  usePhaseSounds(phase);

  /* ---------------- playback timeline ---------------- */
  const play = useCallback(
    async (fail: boolean, exorcise: boolean) => {
      const token = ++playToken.current;
      const alive = () => token === playToken.current;
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, reducedMotion ? Math.min(ms, 250) : ms));
      setCardHidden(false);
      setSelectedId(null);
      if (exorcise) {
        setPhase('EXORCISING');
        await sleep(950);
        if (!alive()) return;
      }
      setProgress(0);
      setPhase('RUNNING');
      const dur = reducedMotion ? 900 : 2800;
      const t0 = performance.now();
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          if (!alive()) return resolve();
          const p = Math.min(1, (now - t0) / dur);
          setProgress(p);
          if (p < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      if (!alive()) return;
      if (fail) {
        setPhase('COLLISION_CRUMBLING');
        await sleep(1300);
        if (!alive()) return;
        setPhase('FUEL_DEPLETED');
      } else {
        setPhase('HEALED');
      }
    },
    [reducedMotion]
  );

  /* ---------------- actions ---------------- */
  const runCode = useCallback(
    async (source: string, sid: string | null, fixed: boolean, exorcise = false) => {
      setError(null);
      setBusy(t('lab.busy.running'));
      setDrawer(window.innerWidth >= 1280 && tab === 'code');
      try {
        const run = await runSnippet(source);
        setLoaded({ kind: 'snippet', run, sampleId: sid, fixed });
        setBusy(null);
        void play(run.outcome !== 'ok', exorcise);
      } catch (e) {
        setBusy(null);
        setError(errText(e));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play, tab, lang]
  );

  const openSample = useCallback(
    (id: string) => {
      const s = SAMPLES.find((x) => x.id === id);
      if (!s) return;
      setSampleId(id);
      setCode(s.buggy);
      void runCode(s.buggy, id, false);
    },
    [runCode]
  );

  const applyFix = useCallback(() => {
    if (loaded?.kind !== 'snippet' || !loaded.sampleId) return;
    const s = SAMPLES.find((x) => x.id === loaded.sampleId)!;
    setCode(s.fixed);
    void runCode(s.fixed, s.id, true, true);
  }, [loaded, runCode]);

  const scanProject = useCallback(
    async (getProject: () => Promise<Project>) => {
      setError(null);
      setBusy(t('lab.busy.fetching'));
      try {
        const project = await getProject();
        setBusy(t('lab.busy.dissecting', { n: project.files.length }));
        await new Promise((r) => setTimeout(r, 30));
        const reports = project.files.map((f) => analyzeSource(f.content, f.path).report);
        const rank = (r: FileReport) =>
          r.findings.filter((f) => f.severity === 'error').length * 100 + r.findings.filter((f) => f.severity === 'warning').length;
        const worstReport = [...reports].sort((a, b) => rank(b) - rank(a))[0];
        const worst = worstReport && worstSeverity(worstReport.findings) === 'error' ? worstReport.path : null;
        setLoaded({ kind: 'project', project, reports, worst });
        setBusy(null);
        setDrawer(false);
        void play(Boolean(worst), false);
      } catch (e) {
        setBusy(null);
        setError(errText(e));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [play, lang]
  );

  // Honour the intent we arrived with.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (intent.kind === 'sample') openSample(intent.id);
    else if (intent.kind === 'github' && intent.url) void scanProject(() => loadGithub(intent.url!, (d, total) => setBusy(t('lab.busy.fetchingN', { done: d, total }))));
    else if (intent.kind === 'zip' && intent.file) void scanProject(() => loadZip(intent.file!));
  }, [intent, openSample, scanProject]);

  const snippetAutopsy = useMemo<Autopsy | null>(
    () => (loaded?.kind === 'snippet' ? explainRun(loaded.run, lang) : null),
    [loaded, lang]
  );

  /* ---------------- derived city ---------------- */
  const crashPhase = phase === 'COLLISION_CRUMBLING' || phase === 'FUEL_DEPLETED';
  const afterRun = crashPhase || phase === 'HEALED';

  const city = useMemo(() => {
    if (!loaded) return null;

    if (loaded.kind === 'snippet') {
      const { run } = loaded;
      const autopsy = snippetAutopsy;
      const fns = run.report.functions;
      const ids = new Set(fns.map((f) => f.id));
      const failing = run.outcome !== 'ok';
      let crashId = failing ? autopsy?.buildingId ?? run.failure?.id ?? TOP : null;
      if (crashId && !ids.has(crashId)) crashId = TOP;
      const needTop = fns.length === 0 || crashId === TOP;
      const executed = new Set(run.executed);
      let tour = run.executed.filter((id) => ids.has(id));
      if (crashId) tour = [...tour.filter((x) => x !== crashId).slice(-9), crashId];
      else tour = tour.slice(0, 12);
      const visited = new Set(tour.slice(0, phase === 'RUNNING' ? Math.round(progress * tour.length + 0.4) : afterRun ? tour.length : 0));
      const failStack = new Set(run.failure?.stack ?? []);

      const buildings: CityBuilding[] = fns.map((f) => {
        const errs = run.report.findings.filter((x) => x.fnId === f.id && x.severity !== 'info');
        let health: CityBuilding['health'] = visited.has(f.id) ? 'healthy' : 'idle';
        let crumble = 0;
        if (crashPhase) {
          if (f.id === crashId) {
            health = 'error';
            crumble = phase === 'FUEL_DEPLETED' ? 1 : 0.75;
          } else if (failStack.has(f.id) || errs.length) health = 'warning';
          else health = executed.has(f.id) ? 'healthy' : 'idle';
        } else if (phase === 'HEALED') {
          health = errs.length ? 'warning' : executed.has(f.id) ? 'healed' : 'idle';
        }
        return {
          id: f.id,
          label: f.name,
          sublabel: f.id === crashId && crashPhase ? autopsy?.title : `${f.loc === 1 ? t('lab.line1') : t('lab.lines', { n: f.loc })}${f.isAsync ? ` · ${t('lab.async')}` : ''}`,
          district: 'snippet',
          height: clamp(0.9 + Math.log2(f.loc + 1) * 0.6, 1, 4.4),
          width: clamp(0.85 + f.complexity * 0.06, 0.85, 1.45),
          health,
          crumble,
          activity: visited.has(f.id) ? 1 : 0
        };
      });
      if (needTop) {
        buildings.push({
          id: TOP,
          label: t('lab.topLevel'),
          district: 'snippet',
          height: 1.4,
          width: 1.1,
          health: crashPhase && crashId === TOP ? 'error' : phase === 'HEALED' ? 'healed' : 'idle',
          crumble: crashPhase && crashId === TOP ? (phase === 'FUEL_DEPLETED' ? 1 : 0.75) : 0,
          activity: afterRun ? 1 : 0
        });
      }
      return { buildings, tour: tour.length ? tour : [buildings[0].id], focusId: crashId, crashId };
    }

    const { reports, worst } = loaded;
    const ordered = [...reports].sort((a, b) => a.path.localeCompare(b.path));
    const step = Math.max(1, Math.floor(ordered.length / 9));
    let tour = ordered.filter((_, i) => i % step === 0).map((r) => r.path).slice(0, 9);
    if (worst) tour = [...tour.filter((p) => p !== worst), worst];
    const visited = new Set(tour.slice(0, phase === 'RUNNING' ? Math.round(progress * tour.length + 0.4) : afterRun ? tour.length : 0));
    const scanned = phase === 'RUNNING' ? progress : afterRun ? 1 : 0;

    const buildings: CityBuilding[] = ordered.map((r, i) => {
      const sev = worstSeverity(r.findings);
      const revealed = i / ordered.length <= scanned;
      let health: CityBuilding['health'] = revealed ? 'healthy' : 'idle';
      let crumble = 0;
      if (afterRun) {
        if (sev === 'error') {
          health = 'error';
          crumble = crashPhase ? (r.path === worst && phase === 'FUEL_DEPLETED' ? 1 : 0.7) : 0.7;
        } else if (sev === 'warning') health = 'warning';
        else health = phase === 'HEALED' ? 'healed' : 'healthy';
      }
      const errs = r.findings.filter((f) => f.severity === 'error').length;
      const warns = r.findings.filter((f) => f.severity === 'warning').length;
      return {
        id: r.path,
        label: basename(r.path),
        sublabel: errs ? t('lab.critical', { n: errs }) : warns ? (warns === 1 ? t('lab.warning1') : t('lab.warnings', { n: warns })) : t('lab.lines', { n: r.loc }),
        district: districtOf(r.path),
        height: clamp(0.7 + Math.log2(r.loc + 1) * 0.42, 0.8, 5),
        width: clamp(0.8 + r.functions.length * 0.035, 0.8, 1.5),
        health,
        crumble,
        activity: visited.has(r.path) ? 1 : 0
      };
    });
    return { buildings, tour, focusId: worst, crashId: worst };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, snippetAutopsy, phase, progress, crashPhase, afterRun, lang]);

  /* ---------------- card ---------------- */
  const card = useMemo(() => {
    if (!loaded || !city) return null;
    const target = selectedId ?? (crashPhase && phase === 'FUEL_DEPLETED' ? city.crashId : null);
    if (!target || (cardHidden && !selectedId)) return null;

    if (loaded.kind === 'snippet') {
      const fn = loaded.run.report.functions.find((f) => f.id === target);
      if (target === city.crashId && snippetAutopsy && (crashPhase || selectedId)) {
        return { subject: t('card.collapsed', { name: (fn?.name ?? t('lab.topLevel')).toUpperCase() }), tone: 'error' as const, autopsy: snippetAutopsy };
      }
      const fnFindings = loaded.run.report.findings.filter((f) => f.fnId === target);
      if (fnFindings.length) {
        const f = fnFindings[0];
        return { subject: (fn?.name ?? target).toUpperCase(), tone: f.severity, autopsy: explainFinding(f, target, fnFindings.slice(1), lang) };
      }
      if (fn) {
        const ran = loaded.run.executed.includes(fn.id);
        return {
          subject: fn.name.toUpperCase(),
          tone: 'info' as const,
          autopsy: {
            buildingId: fn.id,
            title: ran ? t('lab.fn.ok.title') : t('lab.fn.idle.title'),
            what: ran
              ? t('lab.fn.ok.what', { loc: fn.loc, c: fn.complexity, async: fn.isAsync ? ', async' : '' })
              : t('lab.fn.idle.what'),
            why: '',
            fix: ran ? t('lab.fn.ok.fix') : t('lab.fn.idle.fix'),
            line: fn.line,
            related: []
          }
        };
      }
      return null;
    }

    const report = loaded.reports.find((r) => r.path === target);
    if (!report) return null;
    const top = report.findings[0];
    if (!top) {
      return {
        subject: report.path.toUpperCase(),
        tone: 'info' as const,
        autopsy: {
          buildingId: report.path,
          title: t('lab.file.clean.title'),
          what: t('lab.file.clean.what', { loc: report.loc, n: report.functions.length }),
          why: '',
          fix: t('lab.fn.ok.fix'),
          line: null,
          related: []
        }
      };
    }
    return { subject: report.path.toUpperCase(), tone: top.severity, autopsy: explainFinding(top, report.path, report.findings.slice(1), lang) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, city, selectedId, crashPhase, phase, cardHidden, snippetAutopsy, lang]);

  const copyPrompt = async () => {
    if (!loaded) return;
    type Item = { path: string; line: number; title: string; why: string; fix: string };
    const fromFinding = (path: string, f: Finding): Item => ({ path, line: f.line, ...findingCopy(f, lang) });
    let items: Item[] = [];
    let name = '';
    if (loaded.kind === 'project') {
      name = loaded.project.name;
      const target = selectedId ?? loaded.worst;
      const reports = target ? loaded.reports.filter((r) => r.path === target) : loaded.reports;
      items = reports.flatMap((r) => r.findings.filter((f) => f.severity !== 'info').map((f) => fromFinding(r.path, f)));
    } else {
      name = 'snippet';
      const a = snippetAutopsy;
      if (a) items.push({ path: 'snippet', line: a.line ?? 0, title: a.title, why: `${a.what} ${a.why}`.trim(), fix: a.fix });
      items.push(...loaded.run.report.findings.filter((f) => f.severity !== 'info').map((f) => fromFinding('snippet', f)));
    }
    await navigator.clipboard.writeText(kiroPrompt(lang, name, items));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const fuel =
    phase === 'FUEL_DEPLETED' ? 0 : phase === 'COLLISION_CRUMBLING' ? 0.25 : phase === 'RUNNING' ? 1 - progress * (loaded?.kind === 'snippet' && loaded.run.outcome !== 'ok' ? 0.5 : 0.15) : 1;

  const subject =
    loaded?.kind === 'project'
      ? t('lab.files', { name: loaded.project.name, n: loaded.project.files.length })
      : loaded?.kind === 'snippet'
        ? (() => {
            const smp = SAMPLES.find((x) => x.id === loaded.sampleId);
            return smp ? sampleName(smp, lang) : t('lab.yourCode');
          })()
        : null;

  const errorLine = loaded?.kind === 'snippet' && loaded.run.outcome !== 'ok' && !loaded.fixed ? snippetAutopsy?.line ?? null : null;
  const logs = loaded?.kind === 'snippet' ? loaded.run.logs : [];

  /* ---------------- render ---------------- */
  const tabBtn = (id: Tab, icon: JSX.Element, label: string) => (
    <button
      onClick={() => setTab(id)}
      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded font-mono text-[11px] transition-colors ${
        tab === id ? 'bg-[#202224] text-[#F2EFE9] border border-[#2E3134]' : 'text-[#9BA09A] hover:text-[#F2EFE9] border border-transparent'
      }`}
    >
      {icon}
      {label}
    </button>
  );

  return (
    <div className="h-screen w-screen flex flex-col bg-[#171819] text-[#F2EFE9] overflow-hidden">
      <header className="h-14 px-4 bg-[#171819] border-b border-[#2E3134] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onHome} className="font-display-tight text-2xl tracking-wider text-[#F2EFE9] hover:text-[var(--vv-accent)] transition-colors leading-none" title={t('nav.home')}>
            VIVISECT
          </button>
          {subject && <span className="truncate font-mono text-[11px] text-[#9BA09A]">{subject}</span>}
        </div>
        <div className="flex items-center gap-2">
          {loaded?.kind === 'snippet' && (
            <button
              onClick={() => runCode(code, sampleId, loaded.fixed)}
              disabled={Boolean(busy)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[var(--vv-accent)] hover:brightness-110 font-mono text-[11px] font-bold text-[#171819] transition disabled:opacity-60"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> {t('lab.runAgain')}
            </button>
          )}
          <LangToggle />
          <SoundToggle />
          <SettingsMenu />
        </div>
      </header>

      <main className="flex-1 min-h-0 relative">
        {/* 3D city */}
        <div className="absolute inset-0 p-3" data-spiders>
          <div className="relative w-full h-full rounded-lg border border-[#2E3134] overflow-hidden bg-[#131416]">
            {city ? (
              <CityStage
                key={loaded?.kind === 'project' ? loaded.project.name : 'snippet'}
                buildings={city.buildings}
                phase={phase}
                progress={progress}
                fuelLevel={fuel}
                tour={city.tour}
                focusId={city.focusId}
                selectedId={selectedId}
                onSelect={(id) => {
                  setSelectedId(id);
                  if (id) setCardHidden(false);
                }}
                theme={theme}
                style={buildingStyle}
                reducedMotion={reducedMotion}
                alwaysShowLabels={loaded?.kind === 'snippet' && city.buildings.length <= 8}
              />
            ) : (
              <CityStage
                buildings={IDLE_CITY}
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
            )}

            {/* fuel */}
            {city && (
              <div
                title={t('lab.fuel')}
                className={`absolute top-3 right-3 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded border font-mono text-[11px] backdrop-blur-md ${
                  fuel === 0 ? 'border-[#D64218] text-[#FF6B42] bg-[#D64218]/15' : phase === 'HEALED' ? 'border-[#8B956E] text-[#A3B18A] bg-[#171819]/80' : 'border-[#2E3134] text-[#F2EFE9] bg-[#171819]/80'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> {Math.round(fuel * 100)}%
              </div>
            )}

            {/* open drawer */}
            {!drawer && (
              <button
                onClick={() => setDrawer(true)}
                className="absolute top-3 left-3 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#2E3134] bg-[#171819]/85 text-[#9BA09A] hover:text-[#F2EFE9] font-mono text-[11px] backdrop-blur-md"
                title={t('lab.openCode')}
              >
                <Code2 className="w-4 h-4" />
              </button>
            )}

            {/* console */}
            {logs.length > 0 && (
              <div className="absolute bottom-3 left-3 z-20 max-w-md">
                {consoleOpen && (
                  <div className="mb-2 max-h-48 overflow-auto rounded border border-[#2E3134] bg-[#0f1012]/95 p-2 font-mono text-[11px] text-[#F2EFE9]/85 backdrop-blur-md">
                    {logs.map((l, i) => (
                      <div key={i} className={l.startsWith('✖') ? 'text-[#FF6B42]' : ''}>
                        {l}
                      </div>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => setConsoleOpen((v) => !v)}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#2E3134] bg-[#171819]/85 text-[#9BA09A] hover:text-[#F2EFE9] font-mono text-[10px] backdrop-blur-md"
                >
                  <Terminal className="w-3.5 h-3.5" /> {logs.length}
                </button>
              </div>
            )}

            {/* autopsy card */}
            {card && (
              <div className="absolute inset-x-0 bottom-3 z-30 flex justify-center px-4 pointer-events-none">
                <CrashCard
                  key={card.subject + card.autopsy.title}
                  subject={card.subject}
                  tone={card.tone}
                  autopsy={card.autopsy}
                  onClose={() => {
                    setSelectedId(null);
                    setCardHidden(true);
                  }}
                  actions={
                    <>
                      {loaded?.kind === 'snippet' && loaded.sampleId && !loaded.fixed && card.tone === 'error' && (
                        <button onClick={applyFix} className="flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#8B956E] hover:bg-[#A3B18A] text-[#171819] font-mono text-xs font-bold transition-colors">
                          <Wand2 className="w-3.5 h-3.5" /> {t('lab.applyFix')}
                        </button>
                      )}
                      {loaded?.kind === 'snippet' && card.autopsy.line ? (
                        <button
                          onClick={() => {
                            setTab('code');
                            setDrawer(true);
                          }}
                          className="flex items-center gap-1.5 px-3 py-2 rounded border border-[#2E3134] hover:border-[#9BA09A] text-[#F2EFE9] font-mono text-xs transition-colors"
                        >
                          <Code2 className="w-3.5 h-3.5" /> {t('lab.showLine', { n: card.autopsy.line })}
                        </button>
                      ) : null}
                      {card.tone !== 'info' && (
                        <button onClick={copyPrompt} className="flex items-center gap-1.5 px-3 py-2 rounded border border-[#2E3134] hover:border-[#9BA09A] text-[#F2EFE9] font-mono text-xs transition-colors">
                          <Copy className="w-3.5 h-3.5" /> {copied ? t('lab.copied') : t('lab.copyPrompt')}
                        </button>
                      )}
                    </>
                  }
                >
                  {card.autopsy.related.length > 0 && (
                    <div className="mt-3 pt-2 border-t border-[#2E3134] space-y-1">
                      {card.autopsy.related.slice(0, 4).map((f, i) => (
                        <div key={i} className="flex gap-2 font-mono text-[11px]">
                          <span className={f.severity === 'error' ? 'text-[#FF6B42]' : f.severity === 'warning' ? 'text-[#FF9B42]' : 'text-[#9BA09A]'}>L{f.line}</span>
                          <span className="text-[#F2EFE9]/80">{findingCopy(f, lang).title}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CrashCard>
              </div>
            )}

            {/* healed */}
            {phase === 'HEALED' && !card && (
              <div className="absolute inset-x-0 bottom-4 z-20 flex justify-center pointer-events-none vv-rise">
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#171819]/92 border border-[#A3B18A] font-mono text-xs text-[#A3B18A]">
                  <Sparkles className="w-4 h-4" />
                  {loaded?.kind === 'project'
                    ? (() => {
                        const n = loaded.reports.filter((r) => worstSeverity(r.findings) === 'warning').length;
                        return n ? t('lab.healed.noCollapse', { n }) : t('lab.healed.cleanCity');
                      })()
                    : loaded?.kind === 'snippet' && loaded.fixed
                      ? t('lab.healed.fix')
                      : t('lab.healed.clean')}
                </div>
              </div>
            )}

            {busy && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#111214]/40 backdrop-blur-[2px]">
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#171819]/95 border border-[#2E3134] font-mono text-xs text-[#F2EFE9]">
                  <Loader2 className="w-4 h-4 animate-spin text-[var(--vv-accent)]" /> {busy}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* drawer */}
        {drawer && (
          <aside className="absolute top-3 bottom-3 left-3 z-30 w-[min(440px,calc(100%-1.5rem))] flex flex-col rounded-lg bg-[#171819]/96 border border-[#2E3134] shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-md p-3 vv-rise">
            <div className="flex items-center gap-1 mb-3">
              {tabBtn('samples', <FlaskConical className="w-3.5 h-3.5" />, t('lab.tab.samples'))}
              {tabBtn('code', <Code2 className="w-3.5 h-3.5" />, t('lab.tab.code'))}
              {tabBtn('github', <Github className="w-3.5 h-3.5" />, 'GitHub')}
              {tabBtn('zip', <FileArchive className="w-3.5 h-3.5" />, 'ZIP')}
              <button onClick={() => setDrawer(false)} className="ml-1 p-1.5 rounded text-[#9BA09A] hover:text-[#F2EFE9]" aria-label={t('lab.hidePanel')}>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {tab === 'samples' && (
              <div className="space-y-2 overflow-auto">
                {SAMPLES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => openSample(s.id)}
                    className={`w-full text-left p-3 rounded-md border transition-colors ${
                      sampleId === s.id ? 'border-[var(--vv-accent)] bg-[#202224]' : 'border-[#2E3134] hover:border-[#9BA09A] bg-[#131416]'
                    }`}
                  >
                    <div className="font-mono text-[10px] tracking-widest text-[var(--vv-accent)]">{sampleTagline(s, lang).toLocaleUpperCase(lang)}</div>
                    <div className="font-display-tight text-lg text-[#F2EFE9] mt-0.5">{sampleName(s, lang)}</div>
                  </button>
                ))}
              </div>
            )}

            {tab === 'code' && (
              <div className="flex-1 min-h-0 flex flex-col gap-2">
                <CodeEditor
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (sampleId) setSampleId(null);
                  }}
                  errorLine={errorLine}
                />
                <button
                  onClick={() => runCode(code, sampleId, false)}
                  disabled={Boolean(busy)}
                  className="flex items-center justify-center gap-2 py-2.5 rounded bg-[var(--vv-accent)] hover:brightness-110 text-[#171819] font-mono text-xs font-bold transition disabled:opacity-60"
                >
                  <Play className="w-4 h-4 fill-current" /> {t('lab.runDissect')}
                </button>
              </div>
            )}

            {tab === 'github' && (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (ghUrl.trim()) void scanProject(() => loadGithub(ghUrl, (d, total) => setBusy(t('lab.busy.fetchingN', { done: d, total }))));
                }}
              >
                <input
                  value={ghUrl}
                  onChange={(e) => setGhUrl(e.target.value)}
                  placeholder="github.com/owner/repo"
                  className="w-full px-3 py-2.5 rounded-md bg-[#0f1012] border border-[#2E3134] focus:border-[var(--vv-accent)] outline-none font-mono text-xs text-[#F2EFE9]"
                />
                <button type="submit" disabled={Boolean(busy) || !ghUrl.trim()} className="w-full flex items-center justify-center gap-2 py-2.5 rounded bg-[var(--vv-accent)] hover:brightness-110 text-[#171819] font-mono text-xs font-bold transition disabled:opacity-50">
                  <Github className="w-4 h-4" /> {t('lab.gh.scan')}
                </button>
                <p className="font-mono text-[10px] text-[#9BA09A] leading-relaxed">{t('lab.gh.note', { max: MAX_FILES })}</p>
              </form>
            )}

            {tab === 'zip' && (
              <label className="flex-1 min-h-[160px] flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-[#2E3134] hover:border-[var(--vv-accent)] cursor-pointer transition-colors text-center p-4"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) void scanProject(() => loadZip(f));
                }}
              >
                <FileArchive className="w-8 h-8 text-[#9BA09A]" />
                <span className="font-mono text-xs text-[#F2EFE9]">{t('lab.zip.drop')}</span>
                <span className="font-mono text-[10px] text-[#9BA09A]">{t('lab.zip.note')}</span>
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void scanProject(() => loadZip(f));
                    e.target.value = '';
                  }}
                />
              </label>
            )}

            {error && (
              <div className="mt-3 flex items-start gap-2 p-2.5 rounded border border-[#D64218]/60 bg-[#D64218]/10 font-mono text-[11px] text-[#FF9B7A]">
                <span className="flex-1">{error}</span>
                <button onClick={() => setError(null)} aria-label={t('lab.dismiss')}>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </aside>
        )}
      </main>
    </div>
  );
}

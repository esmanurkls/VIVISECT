import { describe, it, expect } from 'vitest'
import {
  buildSchedule,
  sceneAt,
  pumpkinPhaseOf,
  STAGE_NAMES,
  REDUCED_RUN_MAX_MS,
  type LabPhase,
  type Schedule
} from '../src/engine/schedule'
import type { BuildingSpec, Step, Timeline } from '../src/engine/timeline'
import type { ScenePhase } from '../src/types'

function spec(id: string, extra: Partial<BuildingSpec> = {}): BuildingSpec {
  return {
    id,
    kind: 'function',
    label: id,
    district: 'snippet',
    width: 1,
    height: 2,
    failing: false,
    worst: null,
    healed: false,
    ...extra
  }
}

function timeline(buildings: BuildingSpec[], steps: Step[], extra: Partial<Timeline> = {}): Timeline {
  return {
    mode: 'snippet',
    buildings,
    steps,
    ignored: [],
    failingId: null,
    healedId: null,
    ending: 'ok',
    ...extra
  }
}

const build = (id: string, extra: Partial<Extract<Step, { kind: 'build' }>> = {}): Step => ({
  kind: 'build',
  id,
  eventIndex: 0,
  district: 'snippet',
  ...extra
})

// a and b build fully; c is interrupted by its own collapse.
const failTl = timeline(
  [spec('a'), spec('b'), spec('c', { failing: true })],
  [build('a'), build('b'), build('c', { interruptedBy: 'collapse' }), { kind: 'collapse', id: 'c', eventIndex: 3 }],
  { failingId: 'c', ending: 'fail' }
)

// h is the rebuilt (healed) building; a is an ordinary one.
const healTl = timeline(
  [spec('a'), spec('h', { healed: true })],
  [build('a'), build('h', { healed: true })],
  { healedId: 'h' }
)

const NORMAL = { reducedMotion: false }
const REDUCED = { reducedMotion: true }

function entryOf(s: Schedule, id: string, kind: 'build' | 'collapse') {
  const e = s.entries.find((x) => x.step.kind === kind && 'id' in x.step && x.step.id === id)
  if (!e) throw new Error(`no ${kind} entry for ${id}`)
  return e
}

describe('sceneAt', () => {
  it('has every building unbuilt before Execution_Start and at the start of the first entry minus 1 (Req 3.4, 4.1)', () => {
    const s = buildSchedule(failTl, NORMAL)
    for (const t of [-5000, -1, -0.001]) {
      const st = sceneAt(s, failTl, t, NORMAL)
      for (const v of st.buildings.values()) {
        expect(v.status).toBe('unbuilt')
        expect(v.stage).toBeNull()
        expect(v.crack).toBe(0)
        expect(v.crumble).toBe(0)
      }
      expect(st.collapseStarted).toBe(false)
      expect(st.done).toBe(false)
      expect(st.focus).toEqual({ kind: 'idle' })
    }
  })

  it('creates buildings in step order and only after their entry starts (Req 4.2)', () => {
    const s = buildSchedule(failTl, NORMAL)
    const eb = entryOf(s, 'b', 'build')
    const st = sceneAt(s, failTl, eb.startMs + 1, NORMAL)
    expect(st.buildings.get('a')!.status).toBe('built')
    expect(st.buildings.get('b')!.status).toBe('building')
    expect(st.buildings.get('c')!.status).toBe('unbuilt')
  })

  it('passes through scaffold, floors, lights in that order while rising (Req 4.6)', () => {
    const s = buildSchedule(failTl, NORMAL)
    const ea = entryOf(s, 'a', 'build')
    const seen: string[] = []
    const steps = 60
    for (let i = 0; i < steps; i++) {
      const t = ea.startMs + (ea.durMs * i) / steps
      const v = sceneAt(s, failTl, t, NORMAL).buildings.get('a')!
      expect(v.status).toBe('building')
      expect(v.stageT).toBeGreaterThanOrEqual(0)
      expect(v.stageT).toBeLessThanOrEqual(1)
      if (seen[seen.length - 1] !== v.stage) seen.push(v.stage!)
    }
    expect(seen).toEqual([...STAGE_NAMES])
    const after = sceneAt(s, failTl, ea.startMs + ea.durMs, NORMAL).buildings.get('a')!
    expect(after.status).toBe('built')
  })

  it('starts cracking at collapse start and keeps the stage it had at the interrupt (Req 5.1, 5.2, 5.4)', () => {
    const s = buildSchedule(failTl, NORMAL)
    const ec = entryOf(s, 'c', 'collapse')
    const eb = entryOf(s, 'c', 'build')
    const before = sceneAt(s, failTl, ec.startMs - 1, NORMAL)
    expect(before.collapseStarted).toBe(false)
    expect(before.buildings.get('c')!.status).toBe('building')
    expect(before.buildings.get('c')!.crack).toBe(0)

    const atStart = sceneAt(s, failTl, ec.startMs, NORMAL)
    const c0 = atStart.buildings.get('c')!
    expect(atStart.collapseStarted).toBe(true)
    expect(atStart.collapseDone).toBe(false)
    expect(c0.status).toBe('collapsing')
    expect(c0.crumble).toBe(0)

    const later = sceneAt(s, failTl, ec.startMs + ec.durMs * 0.2, NORMAL).buildings.get('c')!
    expect(later.status).toBe('collapsing')
    expect(later.crack).toBeGreaterThan(0)
    // Never advances beyond the stage reached at the interrupt (halfway through its rise).
    const interruptStage = sceneAt(s, failTl, eb.startMs + eb.durMs * 0.5 - 1, NORMAL).buildings.get('c')!.stage
    expect(later.stage).toBe(interruptStage)
    expect(later.stage).not.toBe('lights')

    const finished = sceneAt(s, failTl, ec.startMs + ec.durMs, NORMAL)
    const cf = finished.buildings.get('c')!
    expect(finished.collapseDone).toBe(true)
    expect(cf.status).toBe('collapsed')
    expect(cf.crack).toBe(1)
    expect(cf.crumble).toBe(1)
  })

  it('shows the final state of each step in reduced motion and finishes within 5 s (Req 5.7, 12.4, 12.5)', () => {
    const s = buildSchedule(failTl, REDUCED)
    expect(s.totalMs).toBeLessThanOrEqual(REDUCED_RUN_MAX_MS)
    expect(s.intro.flyInMs).toBe(0)

    const ea = entryOf(s, 'a', 'build')
    const a = sceneAt(s, failTl, ea.startMs, REDUCED).buildings.get('a')!
    expect(a.status).toBe('built')
    expect(a.stage).toBe('lights')

    const ec = entryOf(s, 'c', 'collapse')
    const atCollapse = sceneAt(s, failTl, ec.startMs, REDUCED).buildings.get('c')!
    expect(atCollapse.status).toBe('collapsing')

    const end = sceneAt(s, failTl, s.totalMs - s.intro.totalMs, REDUCED)
    expect(end.done).toBe(true)
    expect(end.collapseDone).toBe(true)
    expect(end.buildings.get('a')!.status).toBe('built')
    expect(end.buildings.get('b')!.status).toBe('built')
    const c = end.buildings.get('c')!
    expect(c.status).toBe('collapsed')
    expect(c.crack).toBe(1)
    expect(c.crumble).toBe(1)
  })

  it('reaches healed only after the lights stage completes (Req 11.8)', () => {
    for (const opts of [NORMAL, REDUCED]) {
      const s = buildSchedule(healTl, opts)
      const eh = entryOf(s, 'h', 'build')
      if (eh.durMs > 0) {
        const samples = 80
        for (let i = 0; i < samples; i++) {
          const t = eh.startMs + (eh.durMs * i) / samples
          const h = sceneAt(s, healTl, t, opts).buildings.get('h')!
          if (!opts.reducedMotion) expect(h.status).toBe('building')
          expect(h.status).not.toBe('collapsing')
        }
        const justBefore = sceneAt(s, healTl, eh.startMs + eh.durMs - 0.001, NORMAL).buildings.get('h')!
        if (!opts.reducedMotion) {
          expect(justBefore.stage).toBe('lights')
          expect(justBefore.status).toBe('building')
        }
      }
      const h = sceneAt(s, healTl, eh.startMs + eh.durMs, opts).buildings.get('h')!
      expect(h.status).toBe('healed')
      expect(h.stage).toBe('lights')
    }
  })

  it('never marks any other building healed, at any time (Req 11.8, 11.11)', () => {
    for (const [tl, opts] of [
      [healTl, NORMAL],
      [healTl, REDUCED],
      [failTl, NORMAL],
      [failTl, REDUCED]
    ] as const) {
      const s = buildSchedule(tl, opts)
      const horizon = s.totalMs - s.intro.totalMs + 500
      for (let t = -200; t <= horizon; t += 25) {
        const st = sceneAt(s, tl, t, opts)
        for (const [id, v] of st.buildings) {
          if (id !== tl.healedId) expect(v.status).not.toBe('healed')
        }
      }
    }
    const s = buildSchedule(healTl, NORMAL)
    const end = sceneAt(s, healTl, s.totalMs, NORMAL)
    expect(end.buildings.get('a')!.status).toBe('built')
    expect(end.buildings.get('h')!.status).toBe('healed')
  })

  it('does not produce healed when the timeline names no healed building', () => {
    const tl = timeline([spec('a'), spec('b')], [build('a'), build('b')])
    const s = buildSchedule(tl, NORMAL)
    const end = sceneAt(s, tl, s.totalMs, NORMAL)
    for (const v of end.buildings.values()) expect(v.status).toBe('built')
  })
})

describe('pumpkinPhaseOf', () => {
  const none = { collapseStarted: false, collapseDone: false }
  const started = { collapseStarted: true, collapseDone: false }
  const done = { collapseStarted: true, collapseDone: true }

  const table: Array<[LabPhase, typeof none, ScenePhase]> = [
    ['EMPTY', none, 'PREVIEW_HEALTHY'],
    ['LOADING', none, 'PREVIEW_HEALTHY'],
    ['INTRO', none, 'PREVIEW_HEALTHY'],
    ['EXECUTING', none, 'RUNNING'],
    ['EXECUTING', started, 'COLLISION_CRUMBLING'],
    ['EXECUTING', done, 'FUEL_DEPLETED'],
    ['DONE_FAIL', done, 'FUEL_DEPLETED'],
    ['DONE_FAIL', none, 'FUEL_DEPLETED'],
    ['DONE_OK', none, 'HEALED'],
    ['DONE_OK', done, 'HEALED']
  ]

  it.each(table)('%s with %j maps to %s (Req 5.12)', (lab, scene, expected) => {
    expect(pumpkinPhaseOf(lab, scene)).toBe(expected)
  })

  it('covers all six LabPhase values and only DONE_OK yields HEALED (Req 5.11, 5.13)', () => {
    const all: LabPhase[] = ['EMPTY', 'LOADING', 'INTRO', 'EXECUTING', 'DONE_OK', 'DONE_FAIL']
    const covered = new Set(table.map((r) => r[0]))
    for (const p of all) expect(covered.has(p)).toBe(true)
    for (const p of all) {
      for (const sc of [none, started, done]) {
        expect(pumpkinPhaseOf(p, sc) === 'HEALED').toBe(p === 'DONE_OK')
      }
    }
  })
})

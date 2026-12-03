import { describe, it, expect } from 'vitest'
import { CueBatcher, SFX_OVERLAP_WINDOW_MS, type CueType } from '../src/audio/cues'

function setup() {
  let time = 0
  let nextId = 1
  const timers = new Map<number, { at: number; fn: () => void }>()
  const played: CueType[] = []
  const batcher = new CueBatcher(
    (t) => played.push(t),
    () => time,
    (fn, ms) => {
      const id = nextId++
      timers.set(id, { at: time + ms, fn })
      return id
    },
    (h) => {
      timers.delete(h as number)
    },
  )
  const advance = (ms: number) => {
    const target = time + ms
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, t]) => t.at <= target)
        .sort((a, b) => a[1].at - b[1].at)[0]
      if (!due) break
      timers.delete(due[0])
      time = due[1].at
      due[1].fn()
    }
    time = target
  }
  return { batcher, played, advance, timers }
}

describe('CueBatcher', () => {
  it('plays one cue for overlapping pushes, with the highest priority', () => {
    const { batcher, played, advance } = setup()
    batcher.push('build-start')
    advance(50)
    batcher.push('collapse')
    advance(50)
    batcher.push('build-done')
    expect(played).toEqual([])
    advance(SFX_OVERLAP_WINDOW_MS)
    expect(played).toEqual(['collapse'])
  })

  it('plays a lone push as its own cue', () => {
    const { batcher, played, advance } = setup()
    batcher.push('build-done')
    advance(SFX_OVERLAP_WINDOW_MS)
    expect(played).toEqual(['build-done'])
    advance(1000)
    batcher.push('execution-start')
    advance(SFX_OVERLAP_WINDOW_MS)
    expect(played).toEqual(['build-done', 'execution-start'])
  })

  it('plays nothing after cancel() and leaves no timer', () => {
    const { batcher, played, advance, timers } = setup()
    batcher.push('collapse')
    batcher.cancel()
    advance(1000)
    expect(played).toEqual([])
    expect(timers.size).toBe(0)
  })

  it('can be reused after cancel()', () => {
    const { batcher, played, advance } = setup()
    batcher.push('collapse')
    batcher.cancel()
    batcher.push('build-start')
    advance(SFX_OVERLAP_WINDOW_MS)
    expect(played).toEqual(['build-start'])
  })
})

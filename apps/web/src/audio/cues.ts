// Pure SFX cue selection. No React, Three.js, window, settings or sfx imports.

export const SFX_OVERLAP_WINDOW_MS = 150;

export type CueType = 'build-start' | 'build-done' | 'collapse' | 'execution-start';

export const CUE_PRIORITY: Record<CueType, number> = {
  collapse: 4,
  'execution-start': 3,
  'build-done': 2,
  'build-start': 1,
};

export interface CueEvent {
  type: CueType;
  atMs: number;
}

/**
 * Groups events into windows anchored at the first event of each group: an event
 * joins the group while atMs - anchor <= SFX_OVERLAP_WINDOW_MS. Returns one cue per
 * group, with the type of the highest-priority event and atMs = the group anchor.
 * The input is not mutated and need not be sorted.
 */
export function selectCues(events: CueEvent[]): CueEvent[] {
  const sorted = events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.atMs - b.e.atMs || a.i - b.i)
    .map((x) => x.e);
  const out: CueEvent[] = [];
  let anchor = 0;
  let best: CueType | null = null;
  for (const ev of sorted) {
    if (best !== null && ev.atMs - anchor <= SFX_OVERLAP_WINDOW_MS) {
      if (CUE_PRIORITY[ev.type] > CUE_PRIORITY[best]) best = ev.type;
    } else {
      if (best !== null) out.push({ type: best, atMs: anchor });
      anchor = ev.atMs;
      best = ev.type;
    }
  }
  if (best !== null) out.push({ type: best, atMs: anchor });
  return out;
}

/**
 * Live version of selectCues. The first push opens a window of
 * SFX_OVERLAP_WINDOW_MS; when it closes, one cue (highest priority) is played.
 * Clock and timer are injected so tests can drive it without real time.
 */
export class CueBatcher {
  private best: CueType | null = null;
  private anchor = 0;
  private handle: unknown = null;

  constructor(
    private readonly play: (t: CueType) => void,
    private readonly now: () => number,
    private readonly setTimer: (fn: () => void, ms: number) => unknown,
    private readonly clearTimer: (h: unknown) => void,
  ) {}

  push(type: CueType): void {
    const t = this.now();
    if (this.best !== null && t - this.anchor > SFX_OVERLAP_WINDOW_MS) {
      // The timer is late; close the stale window first.
      this.flush();
    }
    if (this.best === null) {
      this.best = type;
      this.anchor = t;
      this.handle = this.setTimer(() => this.flush(), SFX_OVERLAP_WINDOW_MS);
    } else if (CUE_PRIORITY[type] > CUE_PRIORITY[this.best]) {
      this.best = type;
    }
  }

  /** Drops the open window without playing anything. */
  cancel(): void {
    if (this.handle !== null) this.clearTimer(this.handle);
    this.handle = null;
    this.best = null;
  }

  private flush(): void {
    const type = this.best;
    if (this.handle !== null) this.clearTimer(this.handle);
    this.handle = null;
    this.best = null;
    if (type !== null) this.play(type);
  }
}

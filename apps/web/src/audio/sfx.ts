/**
 * Tiny procedural sound engine (WebAudio, no asset files).
 * Browsers only allow audio after a user gesture, so call unlock() from a pointer event.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: { stop: () => void } | null = null;
  private enabled = true;
  private noiseBuf: AudioBuffer | null = null;

  get ready() {
    return this.ctx !== null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.9 : 0;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    if (this.enabled) this.startAmbient();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.08);
    if (on && !this.ambient) this.startAmbient();
  }

  private noise(): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuf) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    return src;
  }

  private startAmbient() {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.ambient) return;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, ctx.currentTime, 1.5);
    out.connect(this.master);

    // Wind: filtered noise with a slowly wandering band
    const wind = this.noise()!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 0.9;
    const windGain = ctx.createGain();
    windGain.gain.value = 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 260;
    lfo.connect(lfoGain).connect(bp.frequency);
    wind.connect(bp).connect(windGain).connect(out);

    // Low drone: two detuned voices breathing in and out
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.018;
    const breath = ctx.createOscillator();
    breath.frequency.value = 0.11;
    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.01;
    breath.connect(breathGain).connect(droneGain.gain);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    const voices = [55, 82.6, 55.4].map((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 1 ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      return o;
    });
    lp.connect(droneGain).connect(out);

    [wind, lfo, breath, ...voices].forEach((n) => n.start());
    this.ambient = {
      stop: () => {
        [wind, lfo, breath, ...voices].forEach((n) => {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        });
        out.disconnect();
      }
    };
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  click() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
    this.env(g, t, 0.06, 0.004, 0.07);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.1);
  }

  whoosh() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const n = this.noise()!;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
    f.frequency.exponentialRampToValueAtTime(500, t + 1.1);
    const g = ctx.createGain();
    this.env(g, t, 0.22, 0.25, 0.9);
    n.connect(f).connect(g).connect(this.master);
    n.start(t);
    n.stop(t + 1.3);
  }

  crash() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    // Thump
    const o = ctx.createOscillator();
    const og = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 0.7);
    this.env(og, t, 0.7, 0.01, 0.9);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 1);
    // Rubble: crackly noise bursts
    for (let i = 0; i < 6; i++) {
      const n = this.noise()!;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900 + Math.random() * 1600;
      const g = ctx.createGain();
      const s = t + 0.03 + i * (0.06 + Math.random() * 0.08);
      this.env(g, s, 0.18 + Math.random() * 0.12, 0.005, 0.25 + Math.random() * 0.3);
      n.connect(f).connect(g).connect(this.master);
      n.start(s);
      n.stop(s + 0.7);
    }
  }

  failDrone() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(196, t);
    o.frequency.exponentialRampToValueAtTime(49, t + 1.6);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 700;
    this.env(g, t, 0.09, 0.05, 1.7);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1.9);
  }

  heal() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const s = t + i * 0.11;
      this.env(g, s, 0.12, 0.02, 1.2);
      o.connect(g).connect(this.master!);
      o.start(s);
      o.stop(s + 1.4);
    });
  }

  /** Cue: a building starts rising. Short low rumble with a rising knock. */
  buildStart() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.25);
    this.env(g, t, 0.1, 0.02, 0.3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  /** Cue: a building finishes rising. Two-note settle. */
  buildDone() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    [392, 587.33].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      const s = t + i * 0.08;
      this.env(g, s, 0.08, 0.01, 0.35);
      o.connect(g).connect(this.master!);
      o.start(s);
      o.stop(s + 0.5);
    });
  }

  /** Cue: execution begins. Rising filtered-noise sweep. */
  executionStart() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const n = this.noise()!;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(1800, t + 0.35);
    const g = ctx.createGain();
    this.env(g, t, 0.12, 0.08, 0.3);
    n.connect(f).connect(g).connect(this.master);
    n.start(t);
    n.stop(t + 0.6);
  }

  wink() {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.enabled) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1200, t);
    o.frequency.exponentialRampToValueAtTime(2200, t + 0.08);
    this.env(g, t, 0.08, 0.005, 0.12);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }
}

export const sfx = new Sfx();

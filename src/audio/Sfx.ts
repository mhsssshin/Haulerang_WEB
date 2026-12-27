// Procedural voices (PRD §14): wind-up hum (pitch by p), whoosh (pitch by spin), thunk/pop snags, slap + chord on
// PERFECT, swish on a whiff, thud on a miss, relic fanfare, soft biome ambience. No audio files (AGENTS §2).
import type { SimEvent } from '../game/sim/types';

const AMBIENCE: Record<number, { freq: number; q: number; vol: number; lfo: number }> = {
  1: { freq: 900, q: 0.7, vol: 0.05, lfo: 0.15 },   // orchard breeze
  2: { freq: 700, q: 0.6, vol: 0.06, lfo: 0.2 },    // meadow wind
  3: { freq: 420, q: 0.9, vol: 0.09, lfo: 0.09 },   // surf
  4: { freq: 1300, q: 1.2, vol: 0.04, lfo: 0.25 },  // dry canyon air
  5: { freq: 1800, q: 0.5, vol: 0.035, lfo: 0.1 },  // high clouds
  6: { freq: 2400, q: 0.4, vol: 0.05, lfo: 0.3 },   // jet stream
};

export class Sfx {
  readonly master: GainNode;
  private readonly noise: AudioBuffer;
  private hum: { osc: OscillatorNode; g: GainNode } | null = null;
  private whoosh: { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode } | null = null;
  private amb: { src: AudioBufferSourceNode; f: BiquadFilterNode; g: GainNode; lfo: OscillatorNode; biome: number } | null = null;

  constructor(private readonly ctx: AudioContext) {
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    let s = 22222; for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
  }

  /** E3: snag combo (audio clock), so the chime climbs with hits in a row */
  private combo = 0;
  private comboAt = -99;

  setMuted(m: boolean): void { this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.03); }
  get gain(): number { return this.master.gain.value; }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, at = 0): void {
    const t = this.ctx.currentTime + at, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  private burst(dur: number, type: BiquadFilterType, f0: number, f1: number, vol: number, at = 0): void {
    const t = this.ctx.currentTime + at, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }

  /** E5: sounds the renderer finds (space entry, re-entry) */
  cue(name: string): void {
    if (name === 'space') { this.tone(220, 440, 1.2, 'sine', 0.14); this.tone(330, 660, 1.4, 'sine', 0.1, 0.1); for (let i = 0; i < 5; i++) this.tone(1760 + i * 220, 1760 + i * 220, 0.18, 'triangle', 0.05, 0.15 + i * 0.09); }
    else if (name === 'item') { this.tone(520, 1040, 0.16, 'square', 0.08); this.tone(780, 1560, 0.2, 'triangle', 0.12, 0.06); } // E7: an arcade "pow-wing"
    else if (name === 'burn') { this.burst(2.5, 'lowpass', 900, 260, 0.22); this.tone(110, 70, 2.4, 'sawtooth', 0.035); } // E14: the rocket's 2.5 s burn rumbles on
    else if (name === 'swap') { this.tone(700, 520, 0.07, 'triangle', 0.1); this.tone(520, 700, 0.07, 'triangle', 0.1, 0.07); } // E7 ⑤: a quick "tick-tock" shuffle
    else if (name === 'skim') { this.burst(0.35, 'bandpass', 2400, 700, 0.18); this.tone(300, 180, 0.25, 'triangle', 0.05); } // E18 ⑥: the loop scrapes past the ground
    else if (name === 'reentry') { this.burst(1.1, 'lowpass', 1800, 300, 0.5); this.tone(160, 90, 0.9, 'sawtooth', 0.06); }
  }

  onEvents(ev: readonly SimEvent[]): void {
    for (const e of ev) {
      switch (e.type) {
        case 'reelStop': this.tone(180 + e.i * 60, 120 + e.i * 40, 0.07, 'square', 0.12); this.burst(0.05, 'lowpass', 1200, 400, 0.3); break; // E13: a reel thunks home
        case 'throw':
          this.humStop(); this.burst(0.18, 'bandpass', 900, 2600, 0.5); this.combo = 0;
          if (e.match === 'triple') this.fanfare(); // E13: three alike
          if (e.perfect) { this.tone(880, 1320, 0.14, 'triangle', 0.18); this.tone(110, 55, 0.18, 'sine', 0.55); this.burst(0.3, 'highpass', 2000, 6000, 0.35, 0.03); } // E3: + a punchy thump and a shimmer
          break;
        case 'snag': { // E3: hits in a row climb the scale, a semitone a hit (up to an octave)
          const now = this.ctx.currentTime;
          this.combo = now - this.comboAt < 1.1 ? this.combo + 1 : 1; this.comboAt = now;
          const up = 2 ** (Math.min(this.combo - 1, 12) / 12);
          this.tone(190, 90, 0.09, 'sine', 0.45); this.tone(620 * up, 940 * up, 0.06, 'triangle', 0.18, 0.02);
          if (this.combo >= 3) this.tone(1320 * up, 1320 * up, 0.12, 'triangle', 0.1, 0.05);
          break;
        }
        case 'gust':
          if (e.sign > 0) { this.burst(0.55, 'bandpass', 350, 3200, 0.75); this.tone(260, 780, 0.4, 'sine', 0.16); this.tone(420, 1500, 0.42, 'triangle', 0.1, 0.05); } // E2: + a cartoon slide-whistle up
          else { this.burst(0.6, 'bandpass', 2200, 140, 0.85); this.tone(300, 60, 0.45, 'sine', 0.35); }
          break;
        case 'hazard': if (e.kind === 'gustZone') break; this.burst(0.22, 'lowpass', 600, 150, 0.5); this.tone(140, 70, 0.2, 'sine', 0.3); break;
        case 'itemGet': if (e.lost) this.tone(300, 200, 0.15, 'square', 0.06); else { this.tone(660, 990, 0.08, 'triangle', 0.16); this.tone(990, 1480, 0.1, 'triangle', 0.12, 0.07); } break; // E7
        case 'relicSnag': this.tone(660, 990, 0.18, 'triangle', 0.25); this.tone(990, 1320, 0.2, 'triangle', 0.2, 0.1); break;
        case 'kink': this.burst(0.3, 'bandpass', 700, 3000, 0.6); this.tone(520, 1040, 0.16, 'triangle', 0.22); this.tone(780, 1560, 0.18, 'triangle', 0.18, 0.09); break;
        case 'bounce': this.tone(150, 520, 0.16, 'sine', 0.5); this.tone(300, 760, 0.12, 'triangle', 0.2, 0.05); break;
        case 'rocket': this.burst(0.8, 'bandpass', 300, 2600, 0.95); this.tone(90, 420, 0.5, 'sawtooth', 0.14); break;
        case 'hop': this.tone(260, 780, 0.14, 'triangle', 0.4); break;
        case 'block': this.tone(1500, 1100, 0.08, 'square', 0.12); this.tone(760, 700, 0.12, 'triangle', 0.25); break;
        case 'lucky': for (let i = 0; i < 4; i++) this.tone(880 * 2 ** (i * 4 / 12), 880 * 2 ** (i * 4 / 12), 0.1, 'triangle', 0.22, i * 0.05); break;
        case 'loop': this.tone(880, 440, 0.2, 'sine', 0.2); this.tone(440, 1100, 0.3, 'sine', 0.22, 0.18); break;
        case 'pad': this.tone(110, 420, 0.22, 'sine', 0.55); this.tone(420, 900, 0.3, 'triangle', 0.18, 0.08); this.tone(900, 300, 0.25, 'sine', 0.1, 0.25); break; // E10: a cartoon BOING
        case 'wall': // E8: a crash and a tinkle, or a rubbery boing
          if (e.broke) { this.burst(0.5, 'highpass', 800, 5000, 0.9); this.tone(90, 40, 0.3, 'sine', 0.6); for (let i = 0; i < 4; i++) this.tone(1800 + i * 420, 1500 + i * 400, 0.09, 'triangle', 0.08, 0.06 + i * 0.05); }
          else { this.tone(170, 560, 0.2, 'sine', 0.5); this.tone(560, 220, 0.25, 'sine', 0.25, 0.18); this.burst(0.12, 'lowpass', 500, 120, 0.4); }
          break;
        case 'turn': this.burst(0.32, 'bandpass', 700, 2600, 0.3); this.tone(520, 880, 0.22, 'sine', 0.08); break; // E1: the apex swish
        case 'stall': this.tone(420, 160, 0.4, 'sawtooth', 0.08); break;
        case 'whiff': this.burst(0.16, 'bandpass', 2400, 500, 0.45); break;
        case 'caught':
          this.whooshStop();
          this.burst(0.06, 'highpass', 1800, 2400, 0.7); this.tone(320, 200, 0.1, 'sine', 0.4);
          if (e.quality === 'perfect') { // E3: a short fanfare — the chord, then a run up to the octave
            for (const [i, f] of [523.25, 659.25, 783.99].entries()) this.tone(f, f, 0.45, 'triangle', 0.16, 0.03 + i * 0.015);
            for (const [i, f] of [783.99, 1046.5].entries()) this.tone(f, f, 0.32, 'square', 0.06, 0.2 + i * 0.1);
          }
          break;
        case 'missed': // E3: a comic tumble — the thud, then three springy boings
          this.whooshStop(); this.tone(120, 48, 0.3, 'sine', 0.55); this.burst(0.2, 'lowpass', 400, 80, 0.35);
          for (let i = 0; i < 3; i++) this.tone(300 - i * 50, 640 - i * 90, 0.12, 'sine', 0.18 - i * 0.04, 0.28 + i * 0.2);
          break;
        default: break;
      }
    }
  }

  fanfare(): void { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, f, 0.38, 'triangle', 0.2, i * 0.11)); this.tone(1046.5, 1046.5, 0.8, 'sine', 0.12, 0.44); }

  /** per frame: wind-up hum (p 0..1 or null), whoosh (spin 0..1 and speed 0..1, or null), ambience biome */
  frame(windP: number | null, spin: number | null, speed: number, biome: number): void {
    const t = this.ctx.currentTime;
    if (windP !== null) {
      if (!this.hum) {
        const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = 'sawtooth'; g.gain.value = 0.0001; osc.connect(g).connect(this.master); osc.start();
        this.hum = { osc, g };
      }
      this.hum.osc.frequency.setTargetAtTime(90 + windP * 260, t, 0.03); this.hum.g.gain.setTargetAtTime(0.03 + windP * 0.05, t, 0.05);
    } else this.humStop();
    if (spin !== null) {
      if (!this.whoosh) {
        const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
        src.buffer = this.noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 3; g.gain.value = 0.0001;
        src.connect(f).connect(g).connect(this.master); src.start();
        this.whoosh = { src, f, g };
      }
      // the "whup" of the blade: amplitude pulses at the spin rate
      const pulse = 0.55 + 0.45 * Math.sin(t * (8 + spin * 26) * Math.PI);
      this.whoosh.f.frequency.setTargetAtTime(350 + spin * 1700, t, 0.04);
      this.whoosh.g.gain.setTargetAtTime((0.04 + 0.12 * speed) * pulse, t, 0.02);
    } else this.whooshStop();
    if (!this.amb || this.amb.biome !== biome) this.ambience(biome);
  }

  private ambience(biome: number): void {
    const a = AMBIENCE[biome] ?? AMBIENCE[1];
    if (!a) return;
    const t = this.ctx.currentTime;
    if (this.amb) { const old = this.amb; old.g.gain.setTargetAtTime(0.0001, t, 0.4); old.src.stop(t + 2); old.lfo.stop(t + 2); }
    const src = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), lfo = this.ctx.createOscillator(), lg = this.ctx.createGain();
    src.buffer = this.noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = a.freq; f.Q.value = a.q;
    g.gain.value = 0.0001; g.gain.setTargetAtTime(a.vol, t, 0.6);
    lfo.frequency.value = a.lfo; lg.gain.value = a.vol * 0.6; lfo.connect(lg).connect(g.gain);
    src.connect(f).connect(g).connect(this.master); src.start(); lfo.start();
    this.amb = { src, f, g, lfo, biome };
  }

  private humStop(): void { if (!this.hum) return; const h = this.hum; this.hum = null; h.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03); h.osc.stop(this.ctx.currentTime + 0.2); }
  private whooshStop(): void { if (!this.whoosh) return; const w = this.whoosh; this.whoosh = null; w.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05); w.src.stop(this.ctx.currentTime + 0.3); }
}

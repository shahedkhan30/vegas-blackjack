/**
 * Synthesized Web Audio effects (no audio files). iOS Safari requires the
 * AudioContext to be created/resumed inside a user gesture, so unlock() runs
 * on the first pointerdown/touchstart.
 */
export type SoundName = 'card' | 'flip' | 'chip' | 'win' | 'warn' | 'sharp';

type AC = typeof AudioContext;

class SoundEngine {
  private ctx: AudioContext | null = null;
  muted = false;

  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor: AC | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AC }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      this.ctx = null;
    }
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  play(name: SoundName): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    switch (name) {
      case 'card':
        this.noise(t, 0.07, 2600, 0.22);
        break;
      case 'flip':
        this.noise(t, 0.09, 1500, 0.2);
        break;
      case 'chip':
        this.tone(t, 2650, 0.07, 0.12, 'sine');
        this.tone(t + 0.035, 3400, 0.06, 0.09, 'sine');
        break;
      case 'win':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(t + i * 0.085, f, 0.22, 0.12, 'triangle'));
        break;
      case 'sharp':
        this.tone(t, 880, 0.12, 0.08, 'triangle');
        this.tone(t + 0.08, 1318.5, 0.18, 0.08, 'triangle');
        break;
      case 'warn':
        this.tone(t, 110, 0.22, 0.32, 'sine', 70);
        break;
    }
  }

  private tone(at: number, freq: number, dur: number, gain: number, type: OscillatorType, endFreq?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private noise(at: number, dur: number, freq: number, gain: number): void {
    const ctx = this.ctx!;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(g).connect(ctx.destination);
    src.start(at);
  }
}

export const sound = new SoundEngine();

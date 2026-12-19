import type { AmbientChannelId, ChimeTone } from '../types/desk';

interface ChannelNodes {
  gain: GainNode;
  cleanup: () => void;
}

class CalmAudioEngine {
  private ctx: AudioContext | null = null;
  private channels = new Map<AmbientChannelId, ChannelNodes>();
  private noiseBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getBrownNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer) return this.brownBuffer;
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0.0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = output[i];
      output[i] *= 0.28;
    }
    this.brownBuffer = buffer;
    return buffer;
  }

  private startChannel(id: AmbientChannelId): ChannelNodes | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(ctx.destination);

    const stoppables: AudioScheduledSourceNode[] = [];
    let intervalId: number | null = null;

    if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.getPinkNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;

      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 220;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.9;

      src.connect(highpass);
      highpass.connect(filter);
      filter.connect(subGain);
      subGain.connect(gain);
      src.start();
      stoppables.push(src);
    } else if (id === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.getBrownNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 340;

      const subGain = ctx.createGain();
      subGain.gain.value = 1.6;

      src.connect(filter);
      filter.connect(subGain);
      subGain.connect(gain);
      src.start();
      stoppables.push(src);
    } else if (id === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.getPinkNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 420;
      filter.Q.value = 2.6;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 190;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const subGain = ctx.createGain();
      subGain.gain.value = 1.25;

      src.connect(filter);
      filter.connect(subGain);
      subGain.connect(gain);
      src.start();
      lfo.start();
      stoppables.push(src, lfo);
    } else if (id === 'cafe') {
      const src = ctx.createBufferSource();
      src.buffer = this.getBrownNoiseBuffer(ctx);
      src.loop = true;

      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 650;
      band.Q.value = 0.7;

      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 1100;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.24;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.15;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.75;
      lfo.connect(lfoGain);
      lfoGain.connect(subGain.gain);

      src.connect(band);
      band.connect(low);
      low.connect(subGain);
      subGain.connect(gain);
      src.start();
      lfo.start();
      stoppables.push(src, lfo);
    } else if (id === 'fireplace') {
      const src = ctx.createBufferSource();
      src.buffer = this.getBrownNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 260;

      const baseGain = ctx.createGain();
      baseGain.gain.value = 1.05;

      src.connect(filter);
      filter.connect(baseGain);
      baseGain.connect(gain);
      src.start();
      stoppables.push(src);

      // Gentle occasional crackle impulses
      intervalId = window.setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() > 0.45) return;
        const now = this.ctx.currentTime;
        const popLen = Math.floor(this.ctx.sampleRate * 0.014);
        const popBuf = this.ctx.createBuffer(1, popLen, this.ctx.sampleRate);
        const data = popBuf.getChannelData(0);
        for (let i = 0; i < popLen; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (popLen * 0.25));
        }
        const pop = this.ctx.createBufferSource();
        pop.buffer = popBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400 + Math.random() * 1900;
        const pg = this.ctx.createGain();
        pg.gain.value = 0.08 + Math.random() * 0.14;
        pop.connect(bp);
        bp.connect(pg);
        pg.connect(gain);
        pop.start(now);
      }, 240);
    } else if (id === 'binaural') {
      // Soft 200Hz left / 240Hz right 40Hz focus beat
      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = 200;
      oscR.frequency.value = 240;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.085;

      if (typeof ctx.createStereoPanner === 'function') {
        const panL = ctx.createStereoPanner();
        const panR = ctx.createStereoPanner();
        panL.pan.value = -0.8;
        panR.pan.value = 0.8;
        oscL.connect(panL);
        oscR.connect(panR);
        panL.connect(subGain);
        panR.connect(subGain);
      } else {
        oscL.connect(subGain);
        oscR.connect(subGain);
      }

      subGain.connect(gain);
      oscL.start();
      oscR.start();
      stoppables.push(oscL, oscR);
    }

    const cleanup = () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      for (const s of stoppables) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // already stopped
        }
      }
      try {
        gain.disconnect();
      } catch {
        // already disconnected
      }
    };

    const node: ChannelNodes = { gain, cleanup };
    this.channels.set(id, node);
    return node;
  }

  public syncAmbient(
    volumes: Record<AmbientChannelId, number>,
    muted: boolean,
  ): void {
    const entries = Object.entries(volumes) as Array<[AmbientChannelId, number]>;
    const anyActive = !muted && entries.some(([, vol]) => vol > 0.005);

    if (!anyActive && !this.ctx) return;

    for (const [id, rawVol] of entries) {
      const target = muted ? 0 : Math.max(0, Math.min(1, rawVol));
      const existing = this.channels.get(id);

      if (target <= 0.005) {
        if (existing && this.ctx) {
          const now = this.ctx.currentTime;
          existing.gain.gain.cancelScheduledValues(now);
          existing.gain.gain.setTargetAtTime(0, now, 0.08);
          window.setTimeout(() => {
            if (this.channels.get(id) === existing && existing.gain.gain.value < 0.002) {
              existing.cleanup();
              this.channels.delete(id);
            }
          }, 420);
        }
        continue;
      }

      const node = existing ?? this.startChannel(id);
      if (node && this.ctx) {
        const now = this.ctx.currentTime;
        node.gain.gain.cancelScheduledValues(now);
        node.gain.gain.setTargetAtTime(target, now, 0.09);
      }
    }
  }

  public stopAllAmbient(): void {
    for (const [, node] of this.channels.entries()) {
      node.cleanup();
    }
    this.channels.clear();
  }

  public playTick(volume = 0.25): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);
    gain.gain.setValueAtTime(Math.max(0.01, volume * 0.055), now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playChime(
    tone: ChimeTone,
    volume = 0.65,
    variant: 'end' | 'halfway' | 'break' = 'end',
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = Math.max(0.02, Math.min(1, volume)) * (variant === 'halfway' ? 0.35 : 0.6);
    master.connect(ctx.destination);

    const playPartial = (
      freq: number,
      delay: number,
      duration: number,
      level: number,
      type: OscillatorType = 'sine',
    ) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(level, now + delay + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(g);
      g.connect(master);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.05);
    };

    if (variant === 'halfway') {
      playPartial(392, 0, 1.4, 0.45, 'sine');
      return;
    }

    if (tone === 'bowl') {
      // Warm Tibetan singing bowl partials
      const base = variant === 'break' ? 329.63 : 261.63;
      playPartial(base, 0, 3.8, 0.52, 'sine');
      playPartial(base * 2.003, 0, 2.8, 0.2, 'sine');
      playPartial(base * 2.996, 0, 1.9, 0.12, 'sine');
      if (variant === 'break') {
        playPartial(base * 1.25, 0.45, 3.2, 0.36, 'sine');
      }
    } else if (tone === 'bell') {
      playPartial(523.25, 0, 2.6, 0.48, 'sine');
      playPartial(1046.5, 0, 1.8, 0.16, 'sine');
      playPartial(659.25, variant === 'break' ? 0.32 : 0.42, 2.5, 0.4, 'sine');
    } else if (tone === 'marimba') {
      playPartial(392, 0, 0.55, 0.55, 'triangle');
      playPartial(493.88, 0.14, 0.6, 0.5, 'triangle');
      playPartial(587.33, 0.28, 0.9, 0.52, 'triangle');
      if (variant === 'break') {
        playPartial(783.99, 0.44, 1.1, 0.38, 'triangle');
      }
    } else {
      // Soft wind chime pair
      playPartial(880, 0, 1.9, 0.28, 'sine');
      playPartial(1174.66, 0.18, 2.1, 0.25, 'sine');
      playPartial(1318.51, 0.36, 2.4, 0.22, 'sine');
    }
  }

  /**
   * Warm, gentle major-9th ascending chord for Quiet Journey level-ups.
   * Uses soft sine + quiet triangle shimmer with no harsh transients.
   */
  public playCelebrationChord(volume = 0.55): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    const safeVol = Math.max(0.02, Math.min(1, volume));
    master.gain.setValueAtTime(safeVol * 0.34, now);
    master.connect(ctx.destination);

    // Gentle lowpass warmth so upper harmonics feel airy, never sharp
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(0.6, now);
    filter.connect(master);

    const notes: Array<{
      freq: number;
      delay: number;
      duration: number;
      level: number;
      type: OscillatorType;
    }> = [
      // F major 9 voicing (calm, open, heartfelt)
      { freq: 349.23, delay: 0.0, duration: 2.8, level: 0.34, type: 'sine' }, // F4
      { freq: 440.0, delay: 0.14, duration: 2.6, level: 0.28, type: 'sine' }, // A4
      { freq: 523.25, delay: 0.28, duration: 2.5, level: 0.26, type: 'sine' }, // C5
      { freq: 659.25, delay: 0.42, duration: 2.6, level: 0.22, type: 'triangle' }, // E5
      { freq: 783.99, delay: 0.56, duration: 2.9, level: 0.18, type: 'sine' }, // G5
      { freq: 1046.5, delay: 0.72, duration: 2.4, level: 0.1, type: 'sine' }, // C6 soft bloom
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, now + note.delay);
      gain.gain.setValueAtTime(0.0001, now + note.delay);
      gain.gain.linearRampToValueAtTime(note.level, now + note.delay + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.delay + note.duration);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now + note.delay);
      osc.stop(now + note.delay + note.duration + 0.08);
    }
  }
}

export const calmAudio = new CalmAudioEngine();

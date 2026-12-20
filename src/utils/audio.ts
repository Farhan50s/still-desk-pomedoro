import type { AmbientChannelId, ChimeTone } from '../types/desk';

export interface AmbientShapingOptions {
  /** 0 (open/brighter) to 1 (softest/warmest low-pass cutoff). Defaults to 0.55. */
  warmth?: number;
  /** 0 (steady) to 1 (gentle organic volume swells). Defaults to 0.35. */
  drift?: number;
  /** Smooth fade-in / fade-out transition time in ms. Defaults to 900. */
  fadeMs?: number;
}

interface ChannelNodes {
  gain: GainNode;
  driftGain: GainNode;
  driftLfoGain: GainNode;
  cleanupTimer: number | null;
  cleanup: () => void;
}

const CHANNEL_DRIFT_RATES: Record<AmbientChannelId, number> = {
  rain: 0.075,
  thunder: 0.04,
  waves: 0.06,
  brook: 0.11,
  wind: 0.09,
  crickets: 0.065,
  fireplace: 0.085,
  library: 0.05,
  cafe: 0.095,
  vinyl: 0.07,
  train: 0.045,
  pink: 0.055,
  brown: 0.05,
  drone: 0.068,
  binaural: 0.042,
};

function mapWarmthToCutoff(warmth: number): number {
  const w = Math.max(0, Math.min(1, warmth));
  // Exponential curve: 0 -> 10500Hz (airy), 0.55 -> ~3000Hz (warm), 1 -> 950Hz (deep velvet)
  return 10500 * Math.pow(950 / 10500, w);
}

function fadeTimeConstant(fadeMs: number): number {
  const clamped = Math.max(150, Math.min(4000, fadeMs));
  // setTargetAtTime reaches ~95% in 3 * tau
  return clamped / 3000;
}

class CalmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterBus: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private channels = new Map<AmbientChannelId, ChannelNodes>();
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;
  private currentWarmth = 0.55;
  private currentDrift = 0.35;
  private currentFadeMs = 900;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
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
    } catch {
      return null;
    }
  }

  private ensureMasterBus(ctx: AudioContext): GainNode {
    if (this.masterBus && this.masterFilter && this.masterGain) {
      return this.masterBus;
    }

    const bus = ctx.createGain();
    bus.gain.value = 1;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = mapWarmthToCutoff(this.currentWarmth);
    filter.Q.value = 0.62;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 24;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.04;
    compressor.release.value = 0.25;

    const outGain = ctx.createGain();
    outGain.gain.value = 1;

    bus.connect(filter);
    filter.connect(compressor);
    compressor.connect(outGain);
    outGain.connect(ctx.destination);

    this.masterBus = bus;
    this.masterFilter = filter;
    this.masterGain = outGain;
    return bus;
  }

  private createStereoPinkBuffer(ctx: AudioContext): AudioBuffer {
    if (this.pinkBuffer) return this.pinkBuffer;
    const sampleRate = ctx.sampleRate;
    const seconds = 6;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.044;
        b6 = white * 0.115926;
      }
      // Subtle seam smoothing for invisible looping
      const fadeSamples = Math.min(2048, Math.floor(length * 0.02));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        output[length - fadeSamples + i] =
          output[length - fadeSamples + i] * (1 - t) + output[i] * t;
      }
    }

    this.pinkBuffer = buffer;
    return buffer;
  }

  private createStereoBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (this.brownBuffer) return this.brownBuffer;
    const sampleRate = ctx.sampleRate;
    const seconds = 6;
    const length = sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      let lastOut = 0.0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.018 * white) / 1.018;
        lastOut = output[i];
        output[i] *= 0.27;
      }
      // Gentle seam crossfade
      const fadeSamples = Math.min(3072, Math.floor(length * 0.03));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        output[length - fadeSamples + i] =
          output[length - fadeSamples + i] * (1 - t) + output[i] * t;
      }
    }

    this.brownBuffer = buffer;
    return buffer;
  }

  private attachStereoPan(ctx: AudioContext, pan: number, dest: AudioNode): AudioNode {
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(dest);
      return panner;
    }
    return dest;
  }

  private createBurstBuffer(
    ctx: AudioContext,
    durationSec: number,
    decayRatio: number,
  ): AudioBuffer {
    const len = Math.max(16, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * decayRatio));
    }
    return buf;
  }

  private startChannel(id: AmbientChannelId): ChannelNodes | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    const masterBus = this.ensureMasterBus(ctx);

    const driftGain = ctx.createGain();
    driftGain.gain.value = 1;

    const driftLfo = ctx.createOscillator();
    driftLfo.type = 'sine';
    driftLfo.frequency.value = CHANNEL_DRIFT_RATES[id] ?? 0.07;

    const driftLfoGain = ctx.createGain();
    driftLfoGain.gain.value = this.currentDrift * 0.2;
    driftLfo.connect(driftLfoGain);
    driftLfoGain.connect(driftGain.gain);
    driftLfo.start();

    const gain = ctx.createGain();
    gain.gain.value = 0;

    // Input node for each voice feeds into driftGain -> channel gain -> master bus
    const voiceOut = ctx.createGain();
    voiceOut.gain.value = 1;
    voiceOut.connect(driftGain);
    driftGain.connect(gain);
    gain.connect(masterBus);

    const stoppables: AudioScheduledSourceNode[] = [driftLfo];
    const timers: number[] = [];

    const playLoop = (buffer: AudioBuffer) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.start();
      stoppables.push(src);
      return src;
    };

    if (id === 'rain') {
      // Soft stereo rainfall bed
      const src = playLoop(this.createStereoPinkBuffer(ctx));
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 210;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2050;
      lp.Q.value = 0.5;
      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.85;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(voiceOut);

      // Gentle random water droplets across stereo field
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.52) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          const freq = 900 + Math.random() * 1450;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          osc.frequency.exponentialRampToValueAtTime(freq * 0.55, now + 0.05);
          const vol = 0.014 + Math.random() * 0.022;
          dg.gain.setValueAtTime(0.0001, now);
          dg.gain.linearRampToValueAtTime(vol, now + 0.004);
          dg.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
          osc.connect(dg);
          dg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.85, voiceOut));
          osc.start(now);
          osc.stop(now + 0.075);
        }, 160),
      );
    } else if (id === 'thunder') {
      // Soft distant atmospheric bed
      const base = playLoop(this.createStereoBrownBuffer(ctx));
      const baseLp = ctx.createBiquadFilter();
      baseLp.type = 'lowpass';
      baseLp.frequency.value = 145;
      const baseGain = ctx.createGain();
      baseGain.gain.value = 0.55;
      base.connect(baseLp);
      baseLp.connect(baseGain);
      baseGain.connect(voiceOut);

      // Periodic distant rolling thunder swells
      const triggerRumble = () => {
        if (!this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() > 0.55) return;
        const now = this.ctx.currentTime;
        const dur = 5.5 + Math.random() * 5.0;
        const src = this.ctx.createBufferSource();
        src.buffer = this.createStereoBrownBuffer(this.ctx);
        src.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(160 + Math.random() * 90, now);
        lp.frequency.exponentialRampToValueAtTime(65, now + dur);

        const rg = this.ctx.createGain();
        const peak = 0.55 + Math.random() * 0.45;
        rg.gain.setValueAtTime(0.0001, now);
        rg.gain.linearRampToValueAtTime(peak, now + 0.9 + Math.random() * 0.8);
        rg.gain.linearRampToValueAtTime(peak * 0.5, now + dur * 0.45);
        rg.gain.exponentialRampToValueAtTime(0.0001, now + dur);

        src.connect(lp);
        lp.connect(rg);
        rg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.55, voiceOut));
        src.start(now, Math.random() * 3, dur + 0.1);
      };

      window.setTimeout(triggerRumble, 600);
      timers.push(window.setInterval(triggerRumble, 6200));
    } else if (id === 'waves') {
      const pink = playLoop(this.createStereoPinkBuffer(ctx));
      const brown = playLoop(this.createStereoBrownBuffer(ctx));

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 520;
      lp.Q.value = 0.55;

      const tideGain = ctx.createGain();
      tideGain.gain.value = 0.55;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.105; // ~9.5s ocean breath

      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 0.36;
      const lfoFreq = ctx.createGain();
      lfoFreq.gain.value = 460;

      lfo.connect(lfoAmp);
      lfoAmp.connect(tideGain.gain);
      lfo.connect(lfoFreq);
      lfoFreq.connect(lp.frequency);

      const brownMix = ctx.createGain();
      brownMix.gain.value = 0.72;
      const pinkMix = ctx.createGain();
      pinkMix.gain.value = 0.58;

      brown.connect(brownMix);
      brownMix.connect(lp);
      pink.connect(pinkMix);
      pinkMix.connect(lp);
      lp.connect(tideGain);
      tideGain.connect(voiceOut);

      lfo.start();
      stoppables.push(lfo);
    } else if (id === 'brook') {
      const src1 = playLoop(this.createStereoPinkBuffer(ctx));
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 580;
      bp1.Q.value = 1.1;

      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 1120;
      bp2.Q.value = 1.5;

      const lfo1 = ctx.createOscillator();
      lfo1.type = 'sine';
      lfo1.frequency.value = 0.27;
      const lfo1Gain = ctx.createGain();
      lfo1Gain.gain.value = 140;
      lfo1.connect(lfo1Gain);
      lfo1Gain.connect(bp1.frequency);

      const lfo2 = ctx.createOscillator();
      lfo2.type = 'sine';
      lfo2.frequency.value = 0.41;
      const lfo2Gain = ctx.createGain();
      lfo2Gain.gain.value = 220;
      lfo2.connect(lfo2Gain);
      lfo2Gain.connect(bp2.frequency);

      const g1 = ctx.createGain();
      g1.gain.value = 0.72;
      const g2 = ctx.createGain();
      g2.gain.value = 0.44;

      src1.connect(bp1);
      bp1.connect(g1);
      g1.connect(this.attachStereoPan(ctx, -0.35, voiceOut));

      src1.connect(bp2);
      bp2.connect(g2);
      g2.connect(this.attachStereoPan(ctx, 0.35, voiceOut));

      lfo1.start();
      lfo2.start();
      stoppables.push(lfo1, lfo2);

      // Gentle bubbling brook droplets
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.58) return;
          const now = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const bg = this.ctx.createGain();
          const startF = 380 + Math.random() * 540;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(startF, now);
          osc.frequency.exponentialRampToValueAtTime(startF * 1.38, now + 0.065);
          bg.gain.setValueAtTime(0.0001, now);
          bg.gain.linearRampToValueAtTime(0.02 + Math.random() * 0.025, now + 0.012);
          bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
          osc.connect(bg);
          bg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.65, voiceOut));
          osc.start(now);
          osc.stop(now + 0.095);
        }, 190),
      );
    } else if (id === 'wind') {
      const src = playLoop(this.createStereoPinkBuffer(ctx));
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 340;
      bp1.Q.value = 2.1;

      const bp2 = ctx.createBiquadFilter();
      bp2.type = 'bandpass';
      bp2.frequency.value = 690;
      bp2.Q.value = 2.5;

      const lfo1 = ctx.createOscillator();
      lfo1.type = 'sine';
      lfo1.frequency.value = 0.09;
      const gLfo1 = ctx.createGain();
      gLfo1.gain.value = 155;
      lfo1.connect(gLfo1);
      gLfo1.connect(bp1.frequency);

      const lfo2 = ctx.createOscillator();
      lfo2.type = 'sine';
      lfo2.frequency.value = 0.135;
      const gLfo2 = ctx.createGain();
      gLfo2.gain.value = 210;
      lfo2.connect(gLfo2);
      gLfo2.connect(bp2.frequency);

      const sub1 = ctx.createGain();
      sub1.gain.value = 0.95;
      const sub2 = ctx.createGain();
      sub2.gain.value = 0.55;

      src.connect(bp1);
      bp1.connect(sub1);
      sub1.connect(this.attachStereoPan(ctx, -0.3, voiceOut));

      src.connect(bp2);
      bp2.connect(sub2);
      sub2.connect(this.attachStereoPan(ctx, 0.3, voiceOut));

      lfo1.start();
      lfo2.start();
      stoppables.push(lfo1, lfo2);
    } else if (id === 'crickets') {
      // Soft warm dusk air
      const dusk = playLoop(this.createStereoBrownBuffer(ctx));
      const dlp = ctx.createBiquadFilter();
      dlp.type = 'lowpass';
      dlp.frequency.value = 220;
      const dg = ctx.createGain();
      dg.gain.value = 0.35;
      dusk.connect(dlp);
      dlp.connect(dg);
      dg.connect(voiceOut);

      // Gentle far-away meadow cricket chirps smoothed through LP filter
      const cricketFilter = ctx.createBiquadFilter();
      cricketFilter.type = 'lowpass';
      cricketFilter.frequency.value = 4500;
      cricketFilter.connect(voiceOut);

      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.65) return;
          const now = this.ctx.currentTime;
          const baseFreq = 3550 + Math.random() * 520;
          const panNode = this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.78, cricketFilter);
          const pulses = 2 + Math.floor(Math.random() * 2);
          for (let p = 0; p < pulses; p++) {
            const t = now + p * 0.085;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(baseFreq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.015 + Math.random() * 0.012, t + 0.014);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.068);
            osc.connect(g);
            g.connect(panNode);
            osc.start(t);
            osc.stop(t + 0.075);
          }
        }, 780),
      );
    } else if (id === 'fireplace') {
      const src = playLoop(this.createStereoBrownBuffer(ctx));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;

      const glow = ctx.createBiquadFilter();
      glow.type = 'bandpass';
      glow.frequency.value = 440;
      glow.Q.value = 0.8;

      const baseGain = ctx.createGain();
      baseGain.gain.value = 1.05;
      const glowGain = ctx.createGain();
      glowGain.gain.value = 0.42;

      src.connect(lp);
      lp.connect(baseGain);
      baseGain.connect(voiceOut);

      src.connect(glow);
      glow.connect(glowGain);
      glowGain.connect(voiceOut);

      // Natural varied wood crackles & soft ember pops
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.5) return;
          const now = this.ctx.currentTime;
          const isBigPop = Math.random() > 0.78;
          const pop = this.ctx.createBufferSource();
          pop.buffer = this.createBurstBuffer(this.ctx, isBigPop ? 0.028 : 0.014, isBigPop ? 0.22 : 0.28);
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = isBigPop ? 820 + Math.random() * 900 : 1500 + Math.random() * 1900;
          bp.Q.value = 1.4;
          const pg = this.ctx.createGain();
          pg.gain.value = isBigPop ? 0.16 + Math.random() * 0.12 : 0.07 + Math.random() * 0.11;
          pop.connect(bp);
          bp.connect(pg);
          pg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.5, voiceOut));
          pop.start(now);
        }, 210),
      );
    } else if (id === 'library') {
      // Quiet wooden room warmth + delicate air
      const brown = playLoop(this.createStereoBrownBuffer(ctx));
      const blp = ctx.createBiquadFilter();
      blp.type = 'lowpass';
      blp.frequency.value = 210;
      const bg = ctx.createGain();
      bg.gain.value = 0.72;
      brown.connect(blp);
      blp.connect(bg);
      bg.connect(voiceOut);

      const pink = playLoop(this.createStereoPinkBuffer(ctx));
      const php = ctx.createBiquadFilter();
      php.type = 'highpass';
      php.frequency.value = 300;
      const plp = ctx.createBiquadFilter();
      plp.type = 'lowpass';
      plp.frequency.value = 1050;
      const pg = ctx.createGain();
      pg.gain.value = 0.16;
      pink.connect(php);
      php.connect(plp);
      plp.connect(pg);
      pg.connect(voiceOut);

      // Subtle distant page turn rustle
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.35) return;
          const now = this.ctx.currentTime;
          const dur = 0.32 + Math.random() * 0.28;
          const src = this.ctx.createBufferSource();
          src.buffer = this.createStereoPinkBuffer(this.ctx);
          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(1100 + Math.random() * 700, now);
          bp.Q.value = 1.2;
          const rg = this.ctx.createGain();
          rg.gain.setValueAtTime(0.0001, now);
          rg.gain.linearRampToValueAtTime(0.08 + Math.random() * 0.05, now + dur * 0.35);
          rg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
          src.connect(bp);
          bp.connect(rg);
          rg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.65, voiceOut));
          src.start(now, Math.random() * 4, dur + 0.05);
        }, 4200),
      );
    } else if (id === 'cafe') {
      const src = playLoop(this.createStereoBrownBuffer(ctx));
      const pink = playLoop(this.createStereoPinkBuffer(ctx));

      // Warm layered vocal-range room murmur
      const band1 = ctx.createBiquadFilter();
      band1.type = 'bandpass';
      band1.frequency.value = 480;
      band1.Q.value = 0.85;

      const band2 = ctx.createBiquadFilter();
      band2.type = 'bandpass';
      band2.frequency.value = 880;
      band2.Q.value = 1.1;

      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 1150;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.23;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.14;

      const g1 = ctx.createGain();
      g1.gain.value = 0.8;
      const g2 = ctx.createGain();
      g2.gain.value = 0.36;

      lfo.connect(lfoGain);
      lfoGain.connect(g1.gain);

      src.connect(band1);
      band1.connect(low);
      low.connect(g1);
      g1.connect(this.attachStereoPan(ctx, -0.25, voiceOut));

      pink.connect(band2);
      band2.connect(g2);
      g2.connect(this.attachStereoPan(ctx, 0.28, voiceOut));

      lfo.start();
      stoppables.push(lfo);
    } else if (id === 'vinyl') {
      // Soft analog surface warmth
      const src = playLoop(this.createStereoPinkBuffer(ctx));
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 650;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2900;
      const bed = ctx.createGain();
      bed.gain.value = 0.28;
      src.connect(hp);
      hp.connect(lp);
      lp.connect(bed);
      bed.connect(voiceOut);

      // Gentle vinyl dust ticks & soft pops
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          if (Math.random() > 0.58) return;
          const now = this.ctx.currentTime;
          const pop = this.ctx.createBufferSource();
          pop.buffer = this.createBurstBuffer(this.ctx, 0.009, 0.2);
          const hpPop = this.ctx.createBiquadFilter();
          hpPop.type = 'bandpass';
          hpPop.frequency.value = 1800 + Math.random() * 2400;
          hpPop.Q.value = 1.8;
          const pg = this.ctx.createGain();
          pg.gain.value = 0.03 + Math.random() * 0.055;
          pop.connect(hpPop);
          hpPop.connect(pg);
          pg.connect(this.attachStereoPan(this.ctx, (Math.random() * 2 - 1) * 0.7, voiceOut));
          pop.start(now);
        }, 170),
      );
    } else if (id === 'train') {
      // Soft steady cabin rumble
      const src = playLoop(this.createStereoBrownBuffer(ctx));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;
      const cabinGain = ctx.createGain();
      cabinGain.gain.value = 1.15;
      src.connect(lp);
      lp.connect(cabinGain);
      cabinGain.connect(voiceOut);

      // Hypnotic distant rail cadence (soft ba-dum ... ba-dum)
      timers.push(
        window.setInterval(() => {
          if (!this.ctx || this.ctx.state !== 'running') return;
          const now = this.ctx.currentTime;
          const pulse = (offset: number, peak: number) => {
            if (!this.ctx) return;
            const b = this.ctx.createBufferSource();
            b.buffer = this.createBurstBuffer(this.ctx, 0.14, 0.35);
            const flt = this.ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.value = 155;
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0.0001, now + offset);
            g.gain.linearRampToValueAtTime(peak, now + offset + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
            b.connect(flt);
            flt.connect(g);
            g.connect(voiceOut);
            b.start(now + offset);
          };
          pulse(0, 0.32);
          pulse(0.22, 0.24);
        }, 1320),
      );
    } else if (id === 'pink') {
      const src = playLoop(this.createStereoPinkBuffer(ctx));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2600;
      lp.Q.value = 0.5;
      const g = ctx.createGain();
      g.gain.value = 0.72;
      src.connect(lp);
      lp.connect(g);
      g.connect(voiceOut);
    } else if (id === 'brown') {
      const src = playLoop(this.createStereoBrownBuffer(ctx));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 290;
      lp.Q.value = 0.55;
      const g = ctx.createGain();
      g.gain.value = 1.45;
      src.connect(lp);
      lp.connect(g);
      g.connect(voiceOut);
    } else if (id === 'drone') {
      // Soft F-major/add9 harmonic ambient pad
      const padFilter = ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.value = 520;
      padFilter.Q.value = 0.8;

      const filterLfo = ctx.createOscillator();
      filterLfo.type = 'sine';
      filterLfo.frequency.value = 0.055;
      const filterLfoGain = ctx.createGain();
      filterLfoGain.gain.value = 190;
      filterLfo.connect(filterLfoGain);
      filterLfoGain.connect(padFilter.frequency);
      filterLfo.start();
      stoppables.push(filterLfo);

      const padGain = ctx.createGain();
      padGain.gain.value = 0.14;
      padFilter.connect(padGain);
      padGain.connect(voiceOut);

      const freqs: Array<{ f: number; pan: number; type: OscillatorType; vol: number }> = [
        { f: 87.31, pan: 0, type: 'sine', vol: 0.42 }, // F2
        { f: 130.81, pan: -0.45, type: 'triangle', vol: 0.24 }, // C3
        { f: 174.61, pan: 0.45, type: 'sine', vol: 0.26 }, // F3
        { f: 196.0, pan: -0.25, type: 'sine', vol: 0.16 }, // G3
        { f: 220.0, pan: 0.28, type: 'sine', vol: 0.15 }, // A3
      ];

      for (const voice of freqs) {
        const osc = ctx.createOscillator();
        osc.type = voice.type;
        osc.frequency.value = voice.f;
        const vg = ctx.createGain();
        vg.gain.value = voice.vol;
        osc.connect(vg);
        vg.connect(this.attachStereoPan(ctx, voice.pan, padFilter));
        osc.start();
        stoppables.push(osc);
      }
    } else if (id === 'binaural') {
      // Soft 200Hz L / 240Hz R 40Hz focus beat with gentle low-pass warmth
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.08;

      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = 200;
      oscR.frequency.value = 240;

      oscL.connect(this.attachStereoPan(ctx, -0.78, lp));
      oscR.connect(this.attachStereoPan(ctx, 0.78, lp));
      lp.connect(subGain);
      subGain.connect(voiceOut);

      oscL.start();
      oscR.start();
      stoppables.push(oscL, oscR);
    }

    const cleanup = () => {
      for (const t of timers) window.clearInterval(t);
      for (const s of stoppables) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // already stopped
        }
      }
      try {
        voiceOut.disconnect();
        driftGain.disconnect();
        driftLfoGain.disconnect();
        gain.disconnect();
      } catch {
        // already disconnected
      }
    };

    const node: ChannelNodes = { gain, driftGain, driftLfoGain, cleanupTimer: null, cleanup };
    this.channels.set(id, node);
    return node;
  }

  public syncAmbient(
    volumes: Partial<Record<AmbientChannelId, number>>,
    muted: boolean,
    shaping?: AmbientShapingOptions,
  ): void {
    if (shaping?.warmth !== undefined && Number.isFinite(shaping.warmth)) {
      this.currentWarmth = Math.max(0, Math.min(1, shaping.warmth));
    }
    if (shaping?.drift !== undefined && Number.isFinite(shaping.drift)) {
      this.currentDrift = Math.max(0, Math.min(1, shaping.drift));
    }
    if (shaping?.fadeMs !== undefined && Number.isFinite(shaping.fadeMs)) {
      this.currentFadeMs = Math.max(150, Math.min(4000, shaping.fadeMs));
    }

    const entries = Object.entries(volumes) as Array<[AmbientChannelId, number | undefined]>;
    const anyActive = !muted && entries.some(([, vol]) => (vol ?? 0) > 0.005);

    if (!anyActive && !this.ctx) return;

    const tau = fadeTimeConstant(this.currentFadeMs);

    if (this.ctx && this.masterFilter) {
      const now = this.ctx.currentTime;
      this.masterFilter.frequency.setTargetAtTime(
        mapWarmthToCutoff(this.currentWarmth),
        now,
        0.18,
      );
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, tau);
    }

    // Update drift modulation depth across all live channels
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const node of this.channels.values()) {
        node.driftLfoGain.gain.setTargetAtTime(this.currentDrift * 0.2, now, 0.2);
      }
    }

    for (const [id, rawVol] of entries) {
      const safeVol = typeof rawVol === 'number' && Number.isFinite(rawVol) ? rawVol : 0;
      const target = muted ? 0 : Math.max(0, Math.min(1, safeVol));
      const existing = this.channels.get(id);

      if (target <= 0.005) {
        if (existing && this.ctx) {
          const now = this.ctx.currentTime;
          existing.gain.gain.cancelScheduledValues(now);
          existing.gain.gain.setTargetAtTime(0, now, tau);
          if (existing.cleanupTimer !== null) {
            window.clearTimeout(existing.cleanupTimer);
          }
          const delay = Math.max(450, Math.round(this.currentFadeMs * 1.45));
          existing.cleanupTimer = window.setTimeout(() => {
            if (this.channels.get(id) === existing && existing.gain.gain.value < 0.002) {
              existing.cleanup();
              this.channels.delete(id);
            }
          }, delay);
        }
        continue;
      }

      if (existing && existing.cleanupTimer !== null) {
        window.clearTimeout(existing.cleanupTimer);
        existing.cleanupTimer = null;
      }

      const node = existing ?? this.startChannel(id);
      if (node && this.ctx) {
        const now = this.ctx.currentTime;
        node.driftLfoGain.gain.setTargetAtTime(this.currentDrift * 0.2, now, 0.2);
        node.gain.gain.cancelScheduledValues(now);
        node.gain.gain.setTargetAtTime(target, now, tau);
      }
    }
  }

  public stopAllAmbient(): void {
    for (const [, node] of this.channels.entries()) {
      if (node.cleanupTimer !== null) window.clearTimeout(node.cleanupTimer);
      node.cleanup();
    }
    this.channels.clear();
  }

  public playTick(volume = 0.25): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const safeVol = Number.isFinite(volume) ? volume : 0.25;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);
      gain.gain.setValueAtTime(Math.max(0.01, safeVol * 0.055), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // Ignore autoplay or closed AudioContext errors gracefully
    }
  }

  public playChime(
    tone: ChimeTone,
    volume = 0.65,
    variant: 'end' | 'halfway' | 'break' = 'end',
  ): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const safeVol = Number.isFinite(volume) ? volume : 0.65;
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.value = Math.max(0.02, Math.min(1, safeVol)) * (variant === 'halfway' ? 0.35 : 0.6);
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
        playPartial(880, 0, 1.9, 0.28, 'sine');
        playPartial(1174.66, 0.18, 2.1, 0.25, 'sine');
        playPartial(1318.51, 0.36, 2.4, 0.22, 'sine');
      }
    } catch {
      // Ignore autoplay or closed AudioContext errors gracefully
    }
  }

  public playCelebrationChord(volume = 0.55): void {
    try {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const master = ctx.createGain();
      const safeVol = Number.isFinite(volume) ? Math.max(0.02, Math.min(1, volume)) : 0.55;
      master.gain.setValueAtTime(safeVol * 0.34, now);
      master.connect(ctx.destination);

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
      { freq: 349.23, delay: 0.0, duration: 2.8, level: 0.34, type: 'sine' },
      { freq: 440.0, delay: 0.14, duration: 2.6, level: 0.28, type: 'sine' },
      { freq: 523.25, delay: 0.28, duration: 2.5, level: 0.26, type: 'sine' },
      { freq: 659.25, delay: 0.42, duration: 2.6, level: 0.22, type: 'triangle' },
      { freq: 783.99, delay: 0.56, duration: 2.9, level: 0.18, type: 'sine' },
      { freq: 1046.5, delay: 0.72, duration: 2.4, level: 0.1, type: 'sine' },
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
    } catch {
      // Ignore autoplay or closed AudioContext errors gracefully
    }
  }
}

export const calmAudio = new CalmAudioEngine();

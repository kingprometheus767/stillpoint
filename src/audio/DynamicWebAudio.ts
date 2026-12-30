import type { WeaponType } from '../levels/types.ts';

interface TrackedSource {
  node: AudioBufferSourceNode | OscillatorNode;
  endTime: number;
}

export class DynamicWebAudio {
  private ctx: AudioContext | null = null;
  private worldFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private humGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeSources: TrackedSource[] = [];
  private volume = 0.75;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.unlocked = true;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      comp.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(comp);

      this.worldFilter = this.ctx.createBiquadFilter();
      this.worldFilter.type = 'lowpass';
      this.worldFilter.frequency.value = 18000;
      this.worldFilter.Q.value = 0.75;
      this.worldFilter.connect(this.masterGain);

      // Shared 2-second white noise buffer
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Continuous low-pass time-dilation hum (2 detuned low oscillators)
      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0;
      const humFilter = this.ctx.createBiquadFilter();
      humFilter.type = 'lowpass';
      humFilter.frequency.value = 140;
      this.humGain.connect(humFilter);
      humFilter.connect(this.masterGain);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 46;
      osc1.connect(this.humGain);
      osc1.start();

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 69.2;
      osc2.connect(this.humGain);
      osc2.start();
    } catch {
      // Audio unavailable (headless / restricted environment)
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  update(timeScale: number): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const ts = Math.max(0.025, Math.min(1, timeScale));

    if (this.worldFilter) {
      const cutoff = 420 * Math.pow(18000 / 420, Math.pow(ts, 0.6));
      this.worldFilter.frequency.setTargetAtTime(cutoff, now, 0.03);
    }
    if (this.humGain) {
      this.humGain.gain.setTargetAtTime((1 - ts) * 0.095, now, 0.05);
    }

    const rate = 0.42 + 0.58 * ts;
    for (let i = this.activeSources.length - 1; i >= 0; i--) {
      const s = this.activeSources[i];
      if (now >= s.endTime) {
        this.activeSources.splice(i, 1);
      } else if ('playbackRate' in s.node) {
        try {
          (s.node as AudioBufferSourceNode).playbackRate.setTargetAtTime(rate, now, 0.02);
        } catch {
          // ignore
        }
      }
    }
  }

  private ready(): AudioContext | null {
    if (!this.ctx || this.ctx.state !== 'running' || !this.worldFilter || !this.noiseBuffer) return null;
    return this.ctx;
  }

  playGunshot(weapon: WeaponType, fromPlayer: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;
    const isRpg = weapon === 'rpg';
    const isAk = weapon === 'ak47';
    const isRail = weapon === 'railgun';
    const isRev = weapon === 'revolver';
    const isDual = weapon === 'dual';
    const isShur = weapon === 'shuriken';

    if (isShur) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, now);
      hp.frequency.exponentialRampToValueAtTime(1400, now + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      src.connect(hp).connect(g).connect(this.worldFilter);
      src.start(now);
      src.stop(now + 0.14);
      return;
    }

    if (isRail) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1900, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.34);
      const og = ctx.createGain();
      og.gain.setValueAtTime(fromPlayer ? 0.46 : 0.28, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(og).connect(this.worldFilter);
      osc.start(now);
      osc.stop(now + 0.38);

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400, now);
      bp.frequency.exponentialRampToValueAtTime(340, now + 0.38);
      const g = ctx.createGain();
      g.gain.setValueAtTime(fromPlayer ? 0.56 : 0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      src.connect(bp).connect(g).connect(this.worldFilter);
      src.start(now);
      src.stop(now + 0.42);
      this.activeSources.push({ node: src, endTime: now + 0.43 });
      return;
    }

    const dur = isRpg
      ? 0.52
      : weapon === 'shotgun'
        ? 0.36
        : isRev
          ? 0.34
          : isAk
            ? 0.24
            : isDual
              ? 0.13
              : weapon === 'smg'
                ? 0.14
                : 0.22;
    const vol = fromPlayer ? (isRpg ? 0.62 : isRev ? 0.58 : isDual ? 0.36 : 0.55) : isRpg ? 0.38 : 0.28;

    // Noise burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(
      isRpg
        ? 520
        : isRev
          ? 680
          : weapon === 'shotgun'
            ? 750
            : isAk
              ? 980
              : isDual
                ? 1850
                : weapon === 'smg'
                  ? 1600
                  : 1200,
      now
    );
    filt.frequency.exponentialRampToValueAtTime(isRpg ? 160 : 220, now + dur);
    filt.Q.value = isRpg ? 0.65 : isRev ? 1.15 : 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt).connect(g).connect(this.worldFilter);
    src.start(now);
    src.stop(now + dur + 0.05);
    this.activeSources.push({ node: src, endTime: now + dur + 0.06 });

    // Low sine thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const baseF = isRpg ? 82 : isRev ? 96 : weapon === 'shotgun' ? 110 : isAk ? 125 : isDual ? 190 : 155;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(isRpg ? 28 : 38, now + dur * 0.65);
    const og = ctx.createGain();
    og.gain.setValueAtTime(vol * 0.95, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.72);
    osc.connect(og).connect(this.worldFilter);
    osc.start(now);
    osc.stop(now + dur);

    // Metallic cylinder ring on magnum revolver
    if (isRev) {
      const ring = ctx.createOscillator();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(2200, now + 0.02);
      ring.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.075, now + 0.02);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      ring.connect(rg).connect(this.worldFilter);
      ring.start(now + 0.02);
      ring.stop(now + 0.19);
    }
  }

  playExplosion(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;

    // Deep sub-bass drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(95, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 0.75);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.7, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    sub.connect(sg).connect(this.worldFilter);
    sub.start(now);
    sub.stop(now + 0.88);

    // Roaring low-passed explosion blast
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + 1.0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.68, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(lp).connect(g).connect(this.worldFilter);
    src.start(now);
    src.stop(now + 1.1);
    this.activeSources.push({ node: src, endTime: now + 1.12 });
  }

  playShatter(crystal: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;

    // High crystalline pings
    const count = crystal ? 9 : 6;
    for (let i = 0; i < count; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const f = (crystal ? 1800 : 2400) + Math.random() * 4400;
      const delay = Math.random() * 0.08;
      osc.frequency.setValueAtTime(f, now + delay);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + delay + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.075, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.22);
      osc.connect(g).connect(this.worldFilter);
      osc.start(now + delay);
      osc.stop(now + delay + 0.25);
    }

    // Highpassed noise crack
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(crystal ? 0.34 : 0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    src.connect(hp).connect(g).connect(this.worldFilter);
    src.start(now);
    src.stop(now + 0.38);
    this.activeSources.push({ node: src, endTime: now + 0.4 });
  }

  playWhoosh(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(400, now);
    bp.frequency.exponentialRampToValueAtTime(2100, now + 0.1);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.24);
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp).connect(g).connect(this.worldFilter);
    src.start(now);
    src.stop(now + 0.28);
  }

  playCatch(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = i === 0 ? 520 : 880;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, now + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.04);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 0.05);
    }
  }

  playPunch(hit: boolean): void {
    const ctx = this.ready();
    if (!ctx || !this.worldFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hit ? 140 : 190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(hit ? 0.4 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(this.worldFilter);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playKatana(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(2200, now);
    hp.frequency.exponentialRampToValueAtTime(900, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(hp).connect(g).connect(this.worldFilter);
    src.start(now);
    src.stop(now + 0.2);
  }

  playTelegraph(): void {
    const ctx = this.ready();
    if (!ctx || !this.worldFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1640, now + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(this.worldFilter);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playDeath(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.7);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(lp).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.8);
  }

  playReplayStab(high: boolean): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = high ? [220, 330, 440] : [164.8, 246.9, 329.6];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.085, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  playRicochet(): void {
    const ctx = this.ready();
    if (!ctx || !this.worldFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(2100, now);
    osc.frequency.exponentialRampToValueAtTime(3800, now + 0.035);
    osc.frequency.exponentialRampToValueAtTime(1350, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g).connect(this.worldFilter);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playJumpPad(): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.worldFilter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g).connect(this.worldFilter);
    osc.start(now);
    osc.stop(now + 0.28);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(350, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.22);
    bp.Q.value = 1.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(bp).connect(ng).connect(this.worldFilter);
    src.start(now);
    src.stop(now + 0.26);
    this.activeSources.push({ node: src, endTime: now + 0.28 });
  }
}

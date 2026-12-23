/* ============================================================================
 * RONIN 360 — Synthesized Web Audio SFX & Procedural Cyber-Dojo Beat
 * Zero external assets; crisp Flash-arcade sound design
 * ============================================================================ */
(function (root) {
  'use strict';

  // Japanese Yo pentatonic frequencies (D4 up to A5) for combo chimes
  const PENTATONIC = [
    293.66, 329.63, 392.00, 440.00, 523.25,
    587.33, 659.25, 783.99, 880.00, 1046.50,
    1174.66, 1318.51
  ];

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.sfxEnabled = true;
      this.musicEnabled = true;
      this.musicTimer = null;
      this.musicStep = 0;
      this.noiseBuffer = null;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(0.6);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    _createNoiseBuffer(duration) {
      const rate = this.ctx.sampleRate;
      const len = Math.floor(rate * duration);
      const buf = this.ctx.createBuffer(1, len, rate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    playJump(isDouble) {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = isDouble ? 'triangle' : 'sine';

      const startF = isDouble ? 360 : 195;
      const endF = isDouble ? 790 : 470;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + (isDouble ? 0.14 : 0.12));

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(isDouble ? 0.16 : 0.13, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isDouble ? 0.17 : 0.14));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);

      if (isDouble) {
        // Extra crisp plasma shimmer for mid-air double jump
        const osc2 = this.ctx.createOscillator();
        const g2 = this.ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(660, now);
        osc2.frequency.exponentialRampToValueAtTime(1180, now + 0.13);
        g2.gain.setValueAtTime(0.08, now);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc2.connect(g2);
        g2.connect(this.ctx.destination);
        osc2.start(now);
        osc2.stop(now + 0.16);
      }
    }

    playSlash(overdrive) {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;

      // 1. Filtered noise plasma whoosh
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(2.6, now);
        filter.frequency.setValueAtTime(overdrive ? 2600 : 2100, now);
        filter.frequency.exponentialRampToValueAtTime(340, now + 0.18);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.20, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.20);
      }

      // 2. Dual detuned laser-sword hum sweep
      const freqs = overdrive ? [195, 293] : [155, 232];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = idx === 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(f * 1.45, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.17);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + 0.17);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(idx === 0 ? 0.095 : 0.065, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      });
    }

    playSlice(combo, multiCount) {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const noteIdx = Math.min(PENTATONIC.length - 1, Math.max(0, (combo - 1) % PENTATONIC.length));
      const baseFreq = PENTATONIC[noteIdx];

      // Crisp laser bisect transient
      const zap = this.ctx.createOscillator();
      const zapGain = this.ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(1150, now);
      zap.frequency.exponentialRampToValueAtTime(220, now + 0.08);
      zapGain.gain.setValueAtTime(0.11, now);
      zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      zap.connect(zapGain);
      zapGain.connect(this.ctx.destination);
      zap.start(now);
      zap.stop(now + 0.09);

      // Addictive pentatonic combo bell
      const chime = this.ctx.createOscillator();
      const chimeGain = this.ctx.createGain();
      chime.type = 'triangle';
      chime.frequency.setValueAtTime(baseFreq, now);
      chimeGain.gain.setValueAtTime(0.001, now);
      chimeGain.gain.linearRampToValueAtTime(0.16, now + 0.01);
      chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      chime.connect(chimeGain);
      chimeGain.connect(this.ctx.destination);
      chime.start(now);
      chime.stop(now + 0.26);

      // Multi-slice harmonic sparkle!
      if (multiCount >= 2) {
        const chordFreqs = multiCount >= 3 ? [baseFreq * 1.25, baseFreq * 1.5, baseFreq * 2] : [baseFreq * 1.5];
        chordFreqs.forEach((cf, i) => {
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'sine';
          const t = now + 0.03 * (i + 1);
          o.frequency.setValueAtTime(cf, t);
          g.gain.setValueAtTime(0.001, t);
          g.gain.linearRampToValueAtTime(0.11, t + 0.015);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
          o.connect(g);
          g.connect(this.ctx.destination);
          o.start(t);
          o.stop(t + 0.32);
        });
      }
    }

    playPerfect() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [880, 1318.51, 1760].forEach((freq, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        const t = now + i * 0.025;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.10, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + 0.24);
      });
    }

    playWhiff() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(210, now);
      o.frequency.exponentialRampToValueAtTime(115, now + 0.11);
      g.gain.setValueAtTime(0.06, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.13);
    }

    playRivalPassed() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      [587.33, 783.99, 1174.66].forEach((freq, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        const t = now + i * 0.055;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.11, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + 0.24);
      });
    }

    playDamage(isBomb) {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(isBomb ? 170 : 140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + (isBomb ? 0.36 : 0.25));

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (isBomb ? 0.38 : 0.27));

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.40);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(isBomb ? 950 : 600, now);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(isBomb ? 0.24 : 0.14, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        src.connect(filt);
        filt.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.28);
      }
    }

    playBreach() {
      if (!this.sfxEnabled) return;
      this.unlock();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      [220, 165].forEach((freq, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'square';
        const t = now + i * 0.085;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(t);
        o.stop(t + 0.13);
      });
    }

    startMusic() {
      if (this.musicTimer) return;
      this.musicStep = 0;
      const bassPattern = [146.83, 0, 146.83, 174.61, 130.81, 0, 164.81, 146.83];
      const leadPattern = [587.33, 0, 659.25, 0, 783.99, 659.25, 587.33, 440.00];

      this.musicTimer = setInterval(() => {
        if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        const idx = this.musicStep % 8;

        // Soft taiko pulse on steps 0, 3, 4, 6
        if (idx === 0 || idx === 3 || idx === 4 || idx === 6) {
          const kick = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(idx === 0 ? 115 : 92, now);
          kick.frequency.exponentialRampToValueAtTime(38, now + 0.11);
          kg.gain.setValueAtTime(idx === 0 ? 0.09 : 0.055, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          kick.connect(kg);
          kg.connect(this.ctx.destination);
          kick.start(now);
          kick.stop(now + 0.14);
        }

        // Subtle synth koto bass
        const bf = bassPattern[idx];
        if (bf > 0) {
          const b = this.ctx.createOscillator();
          const bg = this.ctx.createGain();
          b.type = 'triangle';
          b.frequency.setValueAtTime(bf, now);
          bg.gain.setValueAtTime(0.045, now);
          bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
          b.connect(bg);
          bg.connect(this.ctx.destination);
          b.start(now);
          b.stop(now + 0.17);
        }

        // Light shamisen-like top accent every other bar
        if (this.musicStep >= 8 && (this.musicStep % 16) >= 8) {
          const lf = leadPattern[idx];
          if (lf > 0) {
            const l = this.ctx.createOscillator();
            const lg = this.ctx.createGain();
            l.type = 'sine';
            l.frequency.setValueAtTime(lf, now);
            lg.gain.setValueAtTime(0.025, now);
            lg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            l.connect(lg);
            lg.connect(this.ctx.destination);
            l.start(now);
            l.stop(now + 0.13);
          }
        }

        this.musicStep++;
      }, 175); // ~171 BPM energetic ninja pulse
    }

    stopMusic() {
      if (this.musicTimer) {
        clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
    }
  }

  root.RoninAudio = new SoundEngine();
})(typeof window !== 'undefined' ? window : globalThis);

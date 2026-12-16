const PENTATONIC_FREQS = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.platformAudioEnabled = true;
    this.userMuted = false;
  }

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    this.ctx = new AudioCtx();
    return this.ctx;
  }

  _canPlay() {
    return this.platformAudioEnabled && !this.userMuted;
  }

  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended' && this._canPlay()) {
      ctx.resume().catch(() => {});
    }
  }

  setPlatformEnabled(enabled) {
    this.platformAudioEnabled = Boolean(enabled);
    if (!this.ctx) return;
    if (this._canPlay()) {
      this.ctx.resume().catch(() => {});
    } else if (this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  toggleUserMute() {
    this.userMuted = !this.userMuted;
    if (this.ctx) {
      if (this._canPlay()) {
        this.ctx.resume().catch(() => {});
      } else if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    }
    return this.isMuted();
  }

  isMuted() {
    return !this.platformAudioEnabled || this.userMuted;
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended' && this._canPlay()) {
      this.ctx.resume().catch(() => {});
    }
  }

  _playTone(freq, endFreq, duration, type, gainPeak, startOffset = 0) {
    if (!this._canPlay()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _playNoiseBurst(duration, filterType, filterFreq, gainPeak) {
    if (!this._canPlay()) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  playDrop() {
    this._playTone(540, 290, 0.08, 'triangle', 0.08);
    this._playTone(260, 140, 0.11, 'sine', 0.06, 0.02);
  }

  playPlace(floor) {
    const pitchLift = Math.min(floor, 30) * 5;
    this._playTone(230 + pitchLift, 165 + pitchLift * 0.6, 0.09, 'triangle', 0.16);
    this._playTone(460 + pitchLift, 320 + pitchLift * 0.6, 0.055, 'sine', 0.08);
  }

  playPerfect(combo) {
    const idx = Math.min(Math.max(combo - 1, 0), PENTATONIC_FREQS.length - 1);
    const freq = PENTATONIC_FREQS[idx];
    this._playTone(freq, freq * 1.005, 0.22, 'sine', 0.18);
    this._playTone(freq * 1.5, freq * 1.5, 0.16, 'triangle', 0.06, 0.015);
  }

  playMiss() {
    this._playTone(190, 95, 0.24, 'sawtooth', 0.11);
    this._playTone(130, 68, 0.28, 'sine', 0.15, 0.02);
  }

  playEdgeTip() {
    this._playTone(310, 150, 0.14, 'triangle', 0.13);
    this._playNoiseBurst(0.11, 'bandpass', 1200, 0.07);
    this._playTone(210, 95, 0.22, 'sine', 0.08, 0.06);
  }

  playRevive() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._playTone(freq, freq * 1.01, 0.24, 'sine', 0.14, i * 0.06);
    });
  }

  playWreckingSwing() {
    this._playTone(165, 92, 0.34, 'triangle', 0.1);
    this._playNoiseBurst(0.28, 'bandpass', 620, 0.05);
  }

  playWreckingSmash() {
    this._playTone(140, 42, 0.32, 'sine', 0.24);
    this._playTone(240, 75, 0.18, 'sawtooth', 0.11);
    this._playNoiseBurst(0.24, 'lowpass', 1150, 0.16);
  }

  playExpand() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._playTone(freq, freq, 0.22, 'sine', 0.12, i * 0.05);
    });
  }

  playSlice() {
    this._playTone(320, 110, 0.09, 'sawtooth', 0.05);
    this._playNoiseBurst(0.07, 'bandpass', 1400, 0.06);
  }

  playGameOver() {
    const notes = [392.0, 329.63, 261.63];
    notes.forEach((freq, i) => {
      this._playTone(freq, freq * 0.96, 0.24, 'triangle', 0.14, i * 0.09);
    });
    this._playTone(110, 55, 0.28, 'sine', 0.16, 0);
  }

  playNewBest() {
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((freq, i) => {
      this._playTone(freq, freq, 0.26, 'sine', 0.11, i * 0.065);
    });
  }
}

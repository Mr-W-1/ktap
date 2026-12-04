// K-Tap audio: Web Audio clock is the single source of truth for song time (video + notes follow it).
export class KAudio {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.src = null;
    this.gain = null;
    this.startCtx = 0;      // ctx time at which song t=0 plays
    this.pausedAt = null;
    this.fallbackT0 = 0;    // performance clock fallback (headless / locked audio)
    this.useFallback = false;
    this.userOffset = 0;    // User-calibrated audio offset in seconds (for Bluetooth / AirPods sync)
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}  // iOS: ignore silent switch
  }

  setUserOffsetMs(ms) {
    const clamped = Math.max(-200, Math.min(200, Math.round(Number(ms) || 0)));
    this.userOffset = clamped / 1000;
    return clamped;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.gain = this.ctx.createGain();
      this.gain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  // Call from inside a user gesture (iOS unlock).
  unlock() {
    const ctx = this.ensure();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!this._primed) {
      const b = ctx.createBuffer(1, 1, 22050);
      const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      this._primed = true;
    }
  }

  async load(url) {
    if (this.buffers.has(url)) return this.buffers.get(url);
    const p = (async () => {
      const ctx = this.ensure();
      const data = await (await fetch(url)).arrayBuffer();
      return await new Promise((res, rej) => ctx.decodeAudioData(data, res, rej));
    })();
    this.buffers.set(url, p);
    return p;
  }

  get latency() { return this.ctx ? (this.ctx.outputLatency || this.ctx.baseLatency || 0) : 0; }

  async play(url, { delay = 0, offset = 0 } = {}) {
    this.stop();
    this.pausedAt = -delay + offset; // Hold clock cleanly at lead-in while decoding/resuming!
    const ctx = this.ensure();
    const buf = await this.load(url);
    if (ctx.state !== 'running') { try { await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 400))]); } catch {} }
    this.useFallback = ctx.state !== 'running';
    const src = ctx.createBufferSource();
    src.buffer = buf;
    this.gain.gain.cancelScheduledValues(ctx.currentTime);
    this.gain.gain.setValueAtTime(1.0, ctx.currentTime);
    src.connect(this.gain);
    const when = ctx.currentTime + delay;
    src.start(when, Math.max(0, offset));
    this.src = src;
    this.startCtx = when - offset;
    this.fallbackT0 = performance.now() / 1000 + delay - offset;
    this.pausedAt = null;
    this.duration = buf.duration;
  }

  get time() {
    if (this.pausedAt !== null) return this.pausedAt;
    const base = (this.useFallback || !this.ctx)
      ? (performance.now() / 1000 - this.fallbackT0)
      : (this.ctx.currentTime - this.startCtx - this.latency);
    return base + this.userOffset;
  }

  pause() {
    if (this.pausedAt !== null) return;
    this.pausedAt = this.time;
    if (this.ctx && !this.useFallback) this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.pausedAt === null) return;
    const t = this.pausedAt;
    this.pausedAt = null;
    if (this.ctx && !this.useFallback) {
      this.ctx.resume().catch(() => {});
    } else {
      this.fallbackT0 = performance.now() / 1000 - t;
    }
  }

  fadeOut(durSec = 2.2) {
    if (!this.ctx || !this.gain || this.useFallback) return;
    const now = this.ctx.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setValueAtTime(Math.max(0.0001, this.gain.gain.value), now);
    this.gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.15, durSec));
  }

  stop() {
    if (this.src) { try { this.src.stop(); } catch {} this.src.disconnect(); this.src = null; }
    if (this.ctx && this.gain) {
      this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.gain.gain.setValueAtTime(1.0, this.ctx.currentTime);
    }
    this.pausedAt = -999; // Never expose stale previous-song elapsed time while restarting!
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  // tiny synthesized UI blips (no asset downloads)
  blip(freq = 880, dur = 0.06, vol = 0.06, type = 'sine') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur + 0.02);
  }

  // Ultra-tight 18ms physical tactile sub-thump (gives crisp physical punch on iPhone speakers alongside Taptic!)
  thump(vol = 0.09, startHz = 135, endHz = 44) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(startHz, t);
    o.frequency.exponentialRampToValueAtTime(endHz, t + 0.032);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.036);
    o.connect(g).connect(this.ctx.destination);
    o.start(t); o.stop(t + 0.042);
  }

  whoosh(vol = 0.08) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx, t = ctx.currentTime, len = 0.45;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
    const s = ctx.createBufferSource(); s.buffer = b;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3200, t + len);
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f).connect(g).connect(ctx.destination); s.start(t);
  }
}

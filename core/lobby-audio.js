// K-Tap 3D Boulevard Pure Ambient Night-City Soundscape:
// Procedural stereo night-city atmosphere (gentle rain on neon pavement, distant low boulevard traffic hum,
// soft night-breeze modulation, and subtle harbour-air wash when swiping left into Sydney Circular Quay).
// Zero background music tracks — crisp, atmospheric, lightweight, and fades out smoothly in Song Mode!

function makeCityAmbienceBuffer(ctx, dur = 8.0) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, brown = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      // Rich pink rain/air sheen
      b0 = 0.99765 * b0 + w * 0.0990460;
      b1 = 0.96300 * b1 + w * 0.2965164;
      b2 = 0.57000 * b2 + w * 1.0526913;
      b3 = 0.99000 * b3 + w * 0.0550000;
      const pink = (b0 + b1 + b2 + b3 + w * 0.18) * 0.11;
      // Deep distant city traffic & night subway air rumble
      brown = (brown + 0.018 * w) / 1.018;
      // Seamless loop edge crossfade
      const fade = Math.min(1, i / 6144, (len - 1 - i) / 6144);
      d[i] = (pink * 0.56 + brown * 2.55) * (0.4 + 0.6 * fade);
    }
  }
  return buf;
}

function makeHarbourWashBuffer(ctx, dur = 9.0) {
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    const phaseOff = ch * 1.3;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const w = Math.random() * 2 - 1;
      lp = lp * 0.96 + w * 0.04;
      // Slow gentle Sydney Harbour water lap envelope
      const swell = 0.55 + 0.45 * Math.sin(t * 0.7 + phaseOff);
      const fade = Math.min(1, i / 6144, (len - 1 - i) / 6144);
      d[i] = lp * 1.8 * swell * (0.4 + 0.6 * fade);
    }
  }
  return buf;
}

export class LobbySoundscape {
  constructor(audio) {
    this.audio = audio;
    this.started = false;
    this.active = true;
    this.muted = false;
    this.connected = false;
    this._discTimer = null;
    this.plazaProximity = 1.0;
    this.masterGain = null;
    this.cityGain = null;
    this.harbourGain = null;
    this.cityFilter = null;
  }

  async ensureStarted() {
    if (!this.active) return;
    if (this.started) {
      this._syncGains();
      return;
    }
    const ctx = this.audio.ensure();
    if (ctx.state !== 'running') {
      try { await ctx.resume(); } catch {}
    }
    if (ctx.state !== 'running' || !this.active || this.started) return;

    try {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0, ctx.currentTime);
      master.connect(ctx.destination);
      this.connected = true;
      this.masterGain = master;

      // 1. Wet-night city rain + distant skyline traffic bed
      const citySrc = ctx.createBufferSource();
      citySrc.buffer = makeCityAmbienceBuffer(ctx, 8.0);
      citySrc.loop = true;

      const cHigh = ctx.createBiquadFilter();
      cHigh.type = 'highpass';
      cHigh.frequency.value = 65;

      const cLow = ctx.createBiquadFilter();
      cLow.type = 'lowpass';
      cLow.frequency.value = 1850;
      cLow.Q.value = 0.55;
      this.cityFilter = cLow;

      const breeze = ctx.createOscillator();
      breeze.type = 'sine';
      breeze.frequency.value = 0.12;
      const breezeDepth = ctx.createGain();
      breezeDepth.gain.value = 440;
      breeze.connect(breezeDepth).connect(cLow.frequency);
      breeze.start(0);

      const cityGain = ctx.createGain();
      cityGain.gain.value = 0.34;
      this.cityGain = cityGain;

      citySrc.connect(cHigh).connect(cLow).connect(cityGain).connect(master);
      citySrc.start(0);

      // 2. Subtle harbour-air & water lap layer (fades up smoothly at Sydney Circular Quay!)
      const harbourSrc = ctx.createBufferSource();
      harbourSrc.buffer = makeHarbourWashBuffer(ctx, 9.0);
      harbourSrc.loop = true;

      const hBand = ctx.createBiquadFilter();
      hBand.type = 'bandpass';
      hBand.frequency.value = 460;
      hBand.Q.value = 0.7;

      const harbourGain = ctx.createGain();
      harbourGain.gain.value = 0.04;
      this.harbourGain = harbourGain;

      harbourSrc.connect(hBand).connect(harbourGain).connect(master);
      harbourSrc.start(0);

      this.started = true;
      this._syncGains(0.8);
    } catch (err) {
      console.warn('[K-Tap] Ambient soundscape failed:', err);
    }
  }

  setActive(active) {
    this.active = Boolean(active);
    this._syncGains(active ? 0.75 : 0.35);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._syncGains(0.18);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // Spatially shifts ambient texture along the 4-stop boulevard (harbour water at Sydney, city rain across Plaza/Bangkok/Gangnam)
  setBoulevardX(worldX) {
    const dist = Math.min(1, Math.abs(worldX) / 22);
    this.plazaProximity = 1.0 - dist * 0.52;
    if (!this.started || !this.audio.ctx) return;
    const now = this.audio.ctx.currentTime;
    const sydneyFactor = Math.max(0, Math.min(1, (-worldX - 4.0) / 12.5));
    if (this.cityFilter) {
      this.cityFilter.frequency.setTargetAtTime(1650 + this.plazaProximity * 550, now, 0.2);
    }
    if (this.harbourGain) {
      this.harbourGain.gain.setTargetAtTime(0.03 + sydneyFactor * 0.24, now, 0.22);
    }
  }

  _syncGains(ramp = 0.35) {
    if (!this.masterGain || !this.audio.ctx) return;
    const ctx = this.audio.ctx;
    const now = ctx.currentTime;
    const shouldPlay = this.active && !this.muted;
    if (this._discTimer) { clearTimeout(this._discTimer); this._discTimer = null; }
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);

    if (shouldPlay) {
      if (!this.connected) {
        try { this.masterGain.connect(ctx.destination); this.connected = true; } catch {}
      }
      this.masterGain.gain.linearRampToValueAtTime(1.0, now + Math.max(0.08, ramp));
    } else {
      const fadeSec = Math.min(0.14, Math.max(0.04, ramp * 0.4));
      this.masterGain.gain.linearRampToValueAtTime(0.0, now + fadeSec);
      this._discTimer = setTimeout(() => {
        this._discTimer = null;
        if ((!this.active || this.muted) && this.connected && this.masterGain) {
          try { this.masterGain.disconnect(); this.connected = false; } catch {}
        }
      }, Math.round(fadeSec * 1000) + 40);
    }
  }
}

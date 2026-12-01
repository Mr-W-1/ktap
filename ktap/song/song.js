// K-Tap song mode: pre-rendered concert video (or portrait Cycles frame) + finger-sized Glisse Liquid Glass pads
// + explosive K-Pop diamond sparkles, crystal shards, shockwaves & genuine Glisse React HUD!
import * as THREE from 'three';
import { FS_VERT, BG_FRAG, COPY_FRAG, BLUR_FRAG, GLASS_VERT, GLASS_FRAG, PART_VERT, PART_FRAG } from './shaders.js';
import { DIFFICULTY, LANE_COLORS } from '../data/songs.js';
import { recordScore } from '../core/scores.js';
import { haptics } from '../core/haptics.js';

const MAX_NOTES_ON_SCREEN = 48;
const MAX_PARTICLES = 1400;
const LANE_KEYS = [['KeyD', 'ArrowLeft'], ['KeyF', 'ArrowDown'], ['KeyJ', 'ArrowUp'], ['KeyK', 'ArrowRight']];

function fsMesh(material) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const m = new THREE.Mesh(g, material);
  m.frustumCulled = false;
  return m;
}
const hexVec = (h) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class SongMode {
  constructor({ renderer, audio, safe, onUiPatch }) {
    this.renderer = renderer;
    this.audio = audio;
    this.safe = safe;
    this.onUiPatch = onUiPatch || (() => {});
    this.hud = {};
    this.active = false;
    this.ready = false;
    this._startSeq = 0;
    this._restarting = false;
    this._goTimer = null;
    this._botTimers = new Set();
    this.params = new URLSearchParams(location.search);
    this.bot = this.params.has('bot');
    this.time = 0;
    this.cam = new THREE.Camera();
    this.laneCol = LANE_COLORS.map(hexVec);
    this._buildGL();
    this._bindInput();
  }

  setHudRefs(refs) {
    this.hud = refs || {};
    this._applyHudPositions();
  }

  // ───────────────────────────────────────────── GL
  _buildGL() {
    const r = this.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    this.bgRT = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.UnsignedByteType,
      generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
    });
    const half = (v) => Math.max(1, Math.floor(v / 2));
    const quarter = (v) => Math.max(1, Math.floor(v / 4));
    this.glowRT = new THREE.WebGLRenderTarget(half(size.x), half(size.y), { depthBuffer: false });
    this.blurA = new THREE.WebGLRenderTarget(quarter(size.x), quarter(size.y), { depthBuffer: false });
    this.blurB = new THREE.WebGLRenderTarget(quarter(size.x), quarter(size.y), { depthBuffer: false });

    const blank = new THREE.DataTexture(new Uint8Array([20, 8, 30, 255]), 1, 1);
    blank.needsUpdate = true;
    this.bgUniforms = {
      tSrc: { value: blank }, uSrcAspect: { value: 9 / 19.5 }, uFocus: { value: new THREE.Vector2(0.5, 0.5) },
      uRes: { value: new THREE.Vector2(size.x, size.y) }, uDpr: { value: r.getPixelRatio() }, uTime: { value: 0 },
      uZoom: { value: 1 }, uBeat: { value: 0 }, uCA: { value: 0 }, uFever: { value: 0 }, uDim: { value: 0 }, uMiss: { value: 0 }, uShake: { value: 0 },
      uTopY: { value: 200 }, uPadY: { value: 700 }, uCx: { value: 200 }, uLaneW: { value: 95 }, uTopSpread: { value: 0.36 }, uHw: { value: 1 },
      uFlash: { value: [0, 0, 0, 0] }, uPress: { value: [0, 0, 0, 0] }, uLaneCol: { value: this.laneCol },
      uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
      uRipCol: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)) },
    };
    this.bgScene = new THREE.Scene();
    this.bgScene.add(fsMesh(new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BG_FRAG, uniforms: this.bgUniforms, depthTest: false, depthWrite: false })));

    this.blurMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: BLUR_FRAG, uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    this.blurScene = new THREE.Scene(); this.blurScene.add(fsMesh(this.blurMat));

    this.copyMat = new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: COPY_FRAG, uniforms: { tBg: { value: this.bgRT.texture }, tBloom: { value: this.blurB.texture }, uBloom: { value: 0.44 } }, depthTest: false, depthWrite: false });
    this.mainScene = new THREE.Scene();
    const copy = fsMesh(this.copyMat); copy.renderOrder = 0; this.mainScene.add(copy);

    // Finger-sized Glisse GLSL3 Liquid Glass instances: 4 pads + falling notes
    const N = 4 + MAX_NOTES_ON_SCREEN;
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(2, 2);
    geo.index = plane.index; geo.setAttribute('position', plane.getAttribute('position'));
    this.gCenter = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.gRadius = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    this.gTint = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.gParams = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.gAlpha = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iCenter', this.gCenter); geo.setAttribute('iRadius', this.gRadius);
    geo.setAttribute('iTint', this.gTint); geo.setAttribute('iParams', this.gParams); geo.setAttribute('iAlpha', this.gAlpha);
    geo.instanceCount = 4;
    this.glassGeo = geo;

    const gU = () => ({ tBg: { value: this.bgRT.texture }, uRes: this.bgUniforms.uRes, uDpr: this.bgUniforms.uDpr, uTime: this.bgUniforms.uTime, uFever: this.bgUniforms.uFever });
    const premul = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    this.glassMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
      uniforms: { ...gU(), uGlowPass: { value: 0 } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premul,
    });
    this.glassGlowMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
      uniforms: { ...gU(), uGlowPass: { value: 1 } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.glass = new THREE.Mesh(geo, this.glassMat); this.glass.frustumCulled = false; this.glass.renderOrder = 2;
    this.mainScene.add(this.glass);
    this.glowScene = new THREE.Scene();
    this.glassGlow = new THREE.Mesh(geo, this.glassGlowMat); this.glassGlow.frustumCulled = false;
    this.glowScene.add(this.glassGlow);

    // K-Pop Sparkles, 4-point Star Flares, Crystal Prism Shards & Shock Rings
    const pg = new THREE.BufferGeometry();
    this.pPos = new Float32Array(MAX_PARTICLES * 3); this.pVel = new Float32Array(MAX_PARTICLES * 2);
    this.pCol = new Float32Array(MAX_PARTICLES * 3); this.pSize = new Float32Array(MAX_PARTICLES);
    this.pLife = new Float32Array(MAX_PARTICLES); this.pType = new Float32Array(MAX_PARTICLES);
    this.pSeed = new Float32Array(MAX_PARTICLES);
    this.pDecay = new Float32Array(MAX_PARTICLES); this.pGrav = new Float32Array(MAX_PARTICLES);
    pg.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aColor', new THREE.BufferAttribute(this.pCol, 3).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aSize', new THREE.BufferAttribute(this.pSize, 1).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aLife', new THREE.BufferAttribute(this.pLife, 1).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aType', new THREE.BufferAttribute(this.pType, 1).setUsage(THREE.DynamicDrawUsage));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(this.pSeed, 1).setUsage(THREE.DynamicDrawUsage));
    this.partGeo = pg; this.pNext = 0;
    const partMat = new THREE.ShaderMaterial({
      vertexShader: PART_VERT, fragmentShader: PART_FRAG,
      uniforms: { uRes: this.bgUniforms.uRes, uDpr: this.bgUniforms.uDpr, uTime: this.bgUniforms.uTime },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(pg, partMat); this.particles.frustumCulled = false; this.particles.renderOrder = 3;
    this.mainScene.add(this.particles);
    this.particlesGlow = new THREE.Points(pg, partMat); this.particlesGlow.frustumCulled = false;
    this.glowScene.add(this.particlesGlow);

    this.ripples = this.bgUniforms.uRip.value; this.ripCols = this.bgUniforms.uRipCol.value; this.ripNext = 0;
  }

  _resizeGL() {
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (size.x !== this.bgRT.width || size.y !== this.bgRT.height) {
      this.bgRT.setSize(size.x, size.y);
      this.glowRT.setSize(Math.max(1, size.x >> 1), Math.max(1, size.y >> 1));
      this.blurA.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
      this.blurB.setSize(Math.max(1, size.x >> 2), Math.max(1, size.y >> 2));
    }
    this.bgUniforms.uRes.value.set(size.x, size.y);
    this.bgUniforms.uDpr.value = this.renderer.getPixelRatio();
    this._layout();
  }

  _layout() {
    const W = innerWidth, H = Math.round(window.visualViewport?.height || innerHeight), s = this.safe();
    const areaW = Math.min(W * 0.97, 500);
    const laneW = areaW / 4;
    const padR = Math.min(laneW * 0.475, 54);
    const padY = H - Math.max(s.bottom, 14) - padR - 22;
    const topY = Math.max(H * 0.28, s.top + 128);
    this.L = { W, H, cx: W / 2, laneW, padR, padY, topY, topSpread: 0.34 };
    const u = this.bgUniforms;
    u.uTopY.value = topY; u.uPadY.value = padY; u.uCx.value = W / 2; u.uLaneW.value = laneW; u.uTopSpread.value = 0.34;
    this._applyHudPositions();
  }

  _applyHudPositions() {
    if (!this.L) return;
    const { topY, padY } = this.L;
    if (this.hud.combo) this.hud.combo.style.top = `${topY + (padY - topY) * 0.26}px`;
    if (this.hud.judge) this.hud.judge.style.top = `${topY + (padY - topY) * 0.48}px`;
  }

  _notePos(lane, u) {
    const L = this.L;
    const f = u <= 1 ? Math.pow(Math.max(u, 0), 1.55) : 1 + (u - 1) * 1.55;
    const spread = L.topSpread + (1 - L.topSpread) * Math.min(f, 1.3);
    return {
      x: L.cx + (lane - 1.5) * L.laneW * spread,
      y: L.topY + (L.padY - L.topY) * f,
      s: 0.38 + 0.62 * Math.min(f, 1.15),
      f,
    };
  }

  _pop(node, text, cls) {
    if (!node) return;
    node.textContent = text;
    node.className = node.className.split(' ')[0] + (cls ? ' ' + cls : '');
    node.classList.remove('kt-anim'); void node.offsetWidth; node.classList.add('kt-anim');
  }

  // ───────────────────────────────────────────── input
  _bindInput() {
    this.touchLane = new Map();
    this.held = [0, 0, 0, 0];
    const laneAt = (x, y) => {
      const L = this.L; if (!L) return -1;
      if (y < L.topY + (L.padY - L.topY) * 0.35) return -1;
      const f = clamp((y - L.topY) / (L.padY - L.topY), 0, 1.3);
      const spread = L.topSpread + (1 - L.topSpread) * f;
      const lx = (x - L.cx) / (L.laneW * spread);
      return clamp(Math.floor(lx + 2), 0, 3);
    };
    this._onDown = (e) => {
      if (!this.active || !this.ready || this.paused || this.finished) return;
      if (e.target.closest && e.target.closest('button, .lg-button, .lg-glass')) return;
      e.preventDefault();
      const lane = laneAt(e.clientX, e.clientY);
      if (lane < 0) return;
      this.touchLane.set(e.pointerId, lane);
      this._press(lane);
    };
    this._onUp = (e) => {
      const lane = this.touchLane.get(e.pointerId);
      if (lane === undefined) return;
      this.touchLane.delete(e.pointerId);
      this.held[lane] = Math.max(0, this.held[lane] - 1);
    };
    this._onKey = (e) => {
      if (!this.active || !this.ready || e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { this.paused ? this.resume() : this.pause(); return; }
      const lane = LANE_KEYS.findIndex((k) => k.includes(e.code));
      if (lane >= 0 && !this.paused && !this.finished) this._press(lane);
    };
    this._onKeyUp = (e) => {
      const lane = LANE_KEYS.findIndex((k) => k.includes(e.code));
      if (lane >= 0) this.held[lane] = Math.max(0, this.held[lane] - 1);
    };
  }

  _attach() {
    addEventListener('pointerdown', this._onDown, { passive: false });
    addEventListener('pointerup', this._onUp); addEventListener('pointercancel', this._onUp);
    addEventListener('keydown', this._onKey); addEventListener('keyup', this._onKeyUp);
    this._onResize = () => this._resizeGL();
    addEventListener('resize', this._onResize);
    window.visualViewport?.addEventListener('resize', this._onResize);
    this._onVis = () => { if (document.hidden && this.active && !this.finished) this.pause(); };
    document.addEventListener('visibilitychange', this._onVis);
  }
  _detach() {
    removeEventListener('pointerdown', this._onDown); removeEventListener('pointerup', this._onUp); removeEventListener('pointercancel', this._onUp);
    removeEventListener('keydown', this._onKey); removeEventListener('keyup', this._onKeyUp); removeEventListener('resize', this._onResize);
    window.visualViewport?.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVis);
  }

  // ───────────────────────────────────────────── lifecycle
  async prepare(station, { difficulty = 'normal', quick = false, onProgress } = {}) {
    this.station = station;
    this.cfg = station.song;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.diffKey = difficulty;
    this.quick = quick;
    this.end = quick ? this.cfg.quickEnd : this.cfg.end;
    onProgress?.(0.1);
    const [chart] = await Promise.all([
      fetch(this.cfg.chart).then((r) => r.json()),
      this.audio.load(this.cfg.audio),
      this._loadBackground(),
    ]);
    onProgress?.(1);
    this.chart = chart;
    this.beats = chart.beats || [];
  }

  async _loadBackground() {
    const cfg = this.cfg;
    this.video = null;
    const videoList = this.params.has('video') ? (cfg.bgVideoCandidates || cfg.bgVideo || []) : (cfg.bgVideo || []);
    for (const url of videoList) {
      const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok && /video/.test(r.headers.get('content-type') || '')).catch(() => false);
      if (!ok) continue;
      const v = document.createElement('video');
      Object.assign(v, { src: url, muted: true, playsInline: true, preload: 'auto', crossOrigin: 'anonymous' });
      v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      await new Promise((res) => { v.addEventListener('loadeddata', res, { once: true }); v.addEventListener('error', res, { once: true }); setTimeout(res, 4000); });
      if (v.readyState >= 2) { this.video = v; break; }
    }
    let tex;
    if (this.video) {
      tex = new THREE.VideoTexture(this.video);
      this.bgUniforms.uSrcAspect.value = this.video.videoWidth / this.video.videoHeight;
    } else {
      tex = await new THREE.TextureLoader().loadAsync(cfg.bgImage).catch(() => null);
      if (tex) this.bgUniforms.uSrcAspect.value = tex.image.width / tex.image.height;
    }
    if (tex) {
      tex.colorSpace = THREE.NoColorSpace;
      tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      this.bgUniforms.tSrc.value = tex;
    }
    this.bgUniforms.uFocus.value.set(cfg.focusX ?? 0.5, 1 - (cfg.focusY ?? 0.5));
  }

  _clearTimers() {
    if (this._goTimer) { clearTimeout(this._goTimer); this._goTimer = null; }
    for (const id of this._botTimers) clearTimeout(id);
    this._botTimers.clear();
  }

  async start() {
    const seq = ++this._startSeq;
    this._clearTimers();
    this.ready = false;
    this.finished = false;
    this.paused = false;
    this.held = [0, 0, 0, 0];
    this.touchLane.clear();
    this._attach();
    this._resizeGL();
    this.onUiPatch({
      mode: 'song',
      paused: false,
      finished: false,
      fever: false,
      results: null,
      songMeta: { title: this.station.title, artist: `${this.station.artist} · ${this.diff.label}` },
    });
    this.score = 0; this.shownScore = 0; this.combo = 0; this.maxCombo = 0; this.perfect = 0; this.good = 0; this.miss = 0;
    this.judged = 0; this.fever = 0; this.feverOn = false;
    this.flash = [0, 0, 0, 0]; this.press = [0, 0, 0, 0]; this.pressVel = [0, 0, 0, 0]; this.glowLane = [0, 0, 0, 0];
    this.beatPulse = 0; this.caKick = 0; this.zoomKick = 0; this.missFlash = 0; this.shake = 0; this.dim = 0;
    this.beatIdx = 0;
    for (const r of this.ripples) r.set(0, 0, -99, 0);
    this.pLife.fill(0);
    const offset = Math.max(0, parseFloat(this.params.get('t') || '0') || 0);
    this.offset = offset;
    this.notes = (this.chart.cues || []).filter((c) => c.time < this.end - 0.6 && c.time > offset + 0.5).map((c) => ({ lane: c.lane, time: c.time, done: false, hit: 0 }));
    this.total = this.notes.length;
    this.noteHead = 0;
    while (this.beatIdx < this.beats.length && this.beats[this.beatIdx] < offset) this.beatIdx++;
    if (this.hud.score) this.hud.score.textContent = '0000000';
    if (this.hud.acc) this.hud.acc.textContent = '100.0%';
    if (this.hud.mult) this.hud.mult.textContent = '';
    if (this.hud.progFill) this.hud.progFill.style.transform = 'scaleX(0)';
    this.hud.combo?.classList.remove('show');
    this._pop(this.hud.count, '3', 'go');
    this.lead = 2.2;
    if (this.video) { try { this.video.pause(); this.video.currentTime = offset; } catch {} }
    this.active = true;
    await this.audio.play(this.cfg.audio, { delay: this.lead, offset });
    if (seq !== this._startSeq) return;
    this.ready = true;
  }

  pause() {
    if (!this.active || !this.ready || this.paused || this.finished) return;
    this.paused = true;
    this.audio.pause();
    this.video?.pause();
    this.onUiPatch({ paused: true });
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.onUiPatch({ paused: false });
    this.audio.resume();
  }
  async restart() {
    if (this._restarting) return;
    this._restarting = true;
    try {
      this._clearTimers();
      this.ready = false;
      this.audio.stop();
      this.video?.pause();
      this._detach();
      await this.start();
    } finally {
      this._restarting = false;
    }
  }
  exit() {
    this._startSeq++;
    this._clearTimers();
    this.ready = false;
    this.audio.stop();
    this.video?.pause();
    this.active = false;
    this._detach();
    this.onUiPatch({ paused: false, finished: false, fever: false });
    this.onExit?.();
  }

  // ───────────────────────────────────────────── gameplay
  _press(lane) {
    this.held[lane]++;
    this.pressVel[lane] += 10;
    const t = this.audio.time;
    let best = null, bestD = 9;
    for (let i = this.noteHead; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - t > this.diff.good + 0.05) break;
      if (n.done || n.lane !== lane) continue;
      const d = Math.abs(n.time - t);
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best && bestD <= this.diff.good) {
      best.done = true; best.hit = 1; best.hitAt = this.time;
      const perfect = bestD <= this.diff.perfect;
      this._judge(lane, perfect ? 'perfect' : 'good', best);
    } else {
      const L = this.L;
      const x = L.cx + (lane - 1.5) * L.laneW;
      const c = this.laneCol[lane];
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 70 + Math.random() * 140;
        this._spawn(x + Math.cos(a) * L.padR * 0.5, L.padY + Math.sin(a) * L.padR * 0.5, Math.cos(a) * sp, Math.sin(a) * sp - 80, c, 12 + Math.random() * 12, 0.8, 0, 320, 2.2);
      }
      this.audio.blip(520 + lane * 90, 0.04, 0.025, 'triangle');
    }
  }

  _judge(lane, kind) {
    const L = this.L;
    const x = L.cx + (lane - 1.5) * L.laneW, y = L.padY;
    if (kind === 'miss') {
      this.miss++; this.judged++;
      if (this.combo >= 10) {
        this._pop(this.hud.banner, 'COMBO BREAK', 'bad');
        haptics.miss();
      }
      this.combo = 0; this.missFlash = 1; this.shake = Math.max(this.shake, 0.5);
      this._setFever(false);
      this._pop(this.hud.judge, 'MISS', 'miss');
      this._updateCombo();
      return;
    }
    const perfect = kind === 'perfect';
    perfect ? this.perfect++ : this.good++;
    this.judged++;
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    const mult = (1 + Math.min(3, Math.floor(this.combo / 25))) * (this.feverOn ? 2 : 1);
    this.score += (perfect ? 300 : 120) * mult;
    this.flash[lane] = perfect ? 1.15 : 0.72;
    this.pressVel[lane] += perfect ? 7.5 : 4.0;
    this._ripple(x, y, perfect ? 1.15 : 0.70, this.laneCol[lane]);
    this._burst(x, y, lane, perfect ? 1.15 : 0.70);
    this.caKick = Math.max(this.caKick, perfect ? 0.65 : 0.35);
    this._pop(this.hud.judge, perfect ? 'PERFECT' : 'GREAT', perfect ? 'perfect' : 'good');
    this.audio.blip(perfect ? 1320 : 990, 0.05, 0.035);

    // Tactile haptics: milestone / fever > 10-combo burst > crisp Perfect/Great hit!
    const triggeredFever = this.combo >= 40 && !this.feverOn;
    const isBigMilestone = this.combo > 0 && this.combo % 50 === 0;
    if (triggeredFever) {
      this._setFever(true);
      haptics.fever();
    } else if (isBigMilestone) {
      haptics.milestone();
    } else if (this.combo > 0 && this.combo % 10 === 0) {
      haptics.combo();
    } else {
      perfect ? haptics.perfect() : haptics.great();
    }

    if (isBigMilestone) {
      this._pop(this.hud.banner, `${this.combo} COMBO`, 'milestone');
      this._ripple(L.cx, L.H * 0.45, 1.8, new THREE.Vector3(1, 0.7, 1));
      this.zoomKick = 1; this.shake = 0.65;
      for (let i = 0; i < 4; i++) this._burst(L.cx + (i - 1.5) * L.laneW, L.padY, i, 0.8);
    }
    this._updateCombo();
  }

  _setFever(on) {
    if (on === this.feverOn) return;
    this.feverOn = on;
    this.onUiPatch({ fever: on });
    if (on) {
      this._pop(this.hud.banner, 'FEVER ×2', 'fever');
      this._ripple(this.L.cx, this.L.H * 0.5, 2.2, new THREE.Vector3(0.7, 0.9, 1));
      this.zoomKick = 1;
    }
  }

  _updateCombo() {
    const c = this.hud.combo;
    if (c) {
      if (this.combo >= 3) {
        c.classList.add('show');
        if (this.hud.comboNum) this.hud.comboNum.textContent = this.combo;
        c.classList.remove('kt-bump'); void c.offsetWidth; c.classList.add('kt-bump');
      } else c.classList.remove('show');
    }
    const mult = (1 + Math.min(3, Math.floor(this.combo / 25))) * (this.feverOn ? 2 : 1);
    if (this.hud.mult) this.hud.mult.textContent = mult > 1 ? `×${mult}` : '';
  }

  _ripple(x, y, strength, col) {
    const i = this.ripNext++ % 8;
    this.ripples[i].set(x, y, this.time, strength);
    this.ripCols[i].copy(col);
  }

  _spawn(x, y, vx, vy, col, size, life, type, grav = 540, decay = 1.35) {
    const i = this.pNext++ % MAX_PARTICLES;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y;
    this.pVel[i * 2] = vx; this.pVel[i * 2 + 1] = vy;
    this.pCol[i * 3] = col.x; this.pCol[i * 3 + 1] = col.y; this.pCol[i * 3 + 2] = col.z;
    this.pSize[i] = size; this.pLife[i] = life; this.pType[i] = type;
    this.pSeed[i] = Math.random();
    this.pGrav[i] = grav; this.pDecay[i] = decay;
  }

  _burst(x, y, lane, k) {
    const c = this.laneCol[lane];
    const cAlt = this.laneCol[(lane + 1) % 4];
    const white = new THREE.Vector3(1, 1, 1);

    this._spawn(x, y, 0, 0, white, this.L.padR * 1.55 * k, 0.85, 0, 0, 3.4);

    const n = Math.round(28 * k);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.55;
      const sp = 210 + Math.random() * 640 * k;
      const roll = Math.random();
      const type = roll < 0.48 ? 0 : roll < 0.80 ? 3 : 1;
      const col = roll < 0.30 ? white : roll < 0.78 ? c : cAlt;
      const sz = type === 0 ? (15 + Math.random() * 22 * k) : type === 3 ? (11 + Math.random() * 14 * k) : (8 + Math.random() * 11 * k);
      const r0 = this.L.padR * (0.45 + Math.random() * 0.55);
      this._spawn(
        x + Math.cos(a) * r0,
        y + Math.sin(a) * r0,
        Math.cos(a) * sp, Math.sin(a) * sp - 95,
        col, sz, 0.95, type, 680, 1.15 + Math.random() * 0.75,
      );
    }

    for (let i = 0; i < Math.round(13 * k); i++) {
      const type = Math.random() < 0.65 ? 0 : 1;
      const col = Math.random() < 0.38 ? white : c;
      this._spawn(
        x + (Math.random() - 0.5) * this.L.laneW * 0.82,
        y - 25 - Math.random() * 95,
        (Math.random() - 0.5) * 65,
        -250 - Math.random() * 520,
        col, 11 + Math.random() * 16, 0.95, type, -120, 0.95 + Math.random() * 0.65,
      );
    }

    this._spawn(x, y, 0, 0, c, this.L.padR * 2.25 * k, 0.92, 2, 0, 2.5);
  }

  // ───────────────────────────────────────────── frame
  frame(dt) {
    if (!this.active) return;
    this.time += dt;
    const u = this.bgUniforms;
    const t = this.audio.time;
    const L = this.L;
    u.uTime.value = this.time;

    if (this.ready && !this.paused && !this.finished) {
      const relT = t - (this.offset || 0);
      if (relT < 0) {
        const c = Math.ceil(-relT / (this.lead / 3));
        if (this.hud.count && String(c) !== this.hud.count.textContent && c >= 1 && c <= 3) this._pop(this.hud.count, String(c), 'go');
      } else if (this.hud.count && this.hud.count.textContent !== '' && this.hud.count.textContent !== 'GO') {
        this._pop(this.hud.count, 'GO', 'go');
        if (this._goTimer) clearTimeout(this._goTimer);
        this._goTimer = setTimeout(() => { if (this.hud.count) this.hud.count.textContent = ''; this._goTimer = null; }, 600);
      }
      if (this.video && relT >= 0) {
        if (this.video.paused) this.video.play().catch(() => {});
        if (Math.abs(this.video.currentTime - t) > 0.12) { try { this.video.currentTime = t; } catch {} }
      }
      while (this.beatIdx < this.beats.length && this.beats[this.beatIdx] <= t) {
        const down = this.beatIdx % 4 === 0;
        this.beatPulse = down ? 1 : 0.65;
        if (down) this.zoomKick = Math.max(this.zoomKick, 0.35);
        for (let s = 0; s < (down ? 7 : 3); s++) {
          const lane = Math.floor(Math.random() * 4);
          const col = Math.random() < 0.35 ? new THREE.Vector3(1, 1, 1) : this.laneCol[lane];
          this._spawn(
            L.W * (0.08 + Math.random() * 0.84),
            L.H * (0.18 + Math.random() * 0.65),
            (Math.random() - 0.5) * 35,
            -55 - Math.random() * 90,
            col, 14 + Math.random() * 18, 0.9, 0, -25, 0.85 + Math.random() * 0.5,
          );
        }
        this.beatIdx++;
      }
      while (this.noteHead < this.notes.length && (this.notes[this.noteHead].done || t - this.notes[this.noteHead].time > this.diff.good)) {
        const n = this.notes[this.noteHead];
        if (!n.done) { n.done = true; n.hit = -1; n.hitAt = this.time; this._judge(n.lane, 'miss'); }
        this.noteHead++;
      }
      if (this.bot) {
        for (let i = this.noteHead; i < this.notes.length; i++) {
          const n = this.notes[i];
          if (n.time > t) break;
          if (!n.done) {
            this._press(n.lane);
            const lane = n.lane;
            const tid = setTimeout(() => {
              this._botTimers.delete(tid);
              this.held[lane] = Math.max(0, this.held[lane] - 1);
            }, 80);
            this._botTimers.add(tid);
          }
        }
      }
      if (t > this.end) this._finish();
    }

    const k = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < 4; i++) {
      const target = this.held[i] > 0 ? 1 : 0;
      this.pressVel[i] += ((target - this.press[i]) * 260 - this.pressVel[i] * 14) * dt;
      this.press[i] += this.pressVel[i] * dt;
      this.flash[i] *= Math.exp(-dt * 5.0);
      u.uFlash.value[i] = this.flash[i];
      u.uPress.value[i] = clamp(this.press[i], 0, 1.4);
      this.glowLane[i] = 0;
    }
    this.beatPulse *= Math.exp(-dt * 6); this.caKick *= Math.exp(-dt * 7); this.zoomKick *= Math.exp(-dt * 4);
    this.missFlash *= Math.exp(-dt * 6); this.shake *= Math.exp(-dt * 8);
    this.fever += ((this.feverOn ? 1 : 0) - this.fever) * k;
    this.dim += (((this.paused || this.finished) ? 1 : 0) - this.dim) * k;
    const prog = clamp((t - (this.offset || 0)) / (this.end - (this.offset || 0)), 0, 1);
    u.uBeat.value = this.beatPulse; u.uCA.value = this.caKick + this.fever * 0.15; u.uFever.value = this.fever;
    u.uZoom.value = 1.02 + prog * 0.05 + 0.03 * Math.sin(this.time * 0.11) * 0.3 + this.zoomKick * 0.025 + this.beatPulse * 0.006;
    u.uMiss.value = this.missFlash; u.uShake.value = this.shake; u.uDim.value = this.dim;
    u.uHw.value = 1 - this.dim * 0.7;

    let gi = 4;
    const lead = this.diff.lead;
    if (this.notes) {
      for (let i = Math.max(0, this.noteHead - 8); i < this.notes.length && gi < 4 + MAX_NOTES_ON_SCREEN; i++) {
        const n = this.notes[i];
        const dtN = n.time - t;
        if (dtN > lead) break;
        if (n.hit === 1) continue;
        let alpha = 1;
        const uu = 1 - dtN / lead;
        if (n.hit === -1) { alpha = Math.max(0, 1 - (this.time - n.hitAt) * 4); if (alpha <= 0) continue; }
        if (dtN > 0) this.glowLane[n.lane] = Math.max(this.glowLane[n.lane], smooth(0.48, 0, dtN));
        const p = this._notePos(n.lane, uu);
        alpha *= smooth(0.0, 0.10, uu);
        const c = this.laneCol[n.lane];
        this._setGlass(gi++, p.x, p.y, L.padR * 0.72 * p.s, c, 0, 0.65, -0.32 * Math.min(p.f, 1), 1, alpha * (n.hit === -1 ? 0.55 : 1));
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = L.cx + (i - 1.5) * L.laneW;
      const pr = clamp(this.press[i], -0.4, 1.4);
      this._setGlass(i, x, L.padY + pr * 3, L.padR * (1 + 0.035 * this.beatPulse), this.laneCol[i], clamp(pr, 0, 1.2) * 0.85 + this.flash[i] * 0.65, this.glowLane[i] + this.beatPulse * 0.18, pr, 0, 1 - this.dim * 0.45);
    }
    this.glassGeo.instanceCount = gi;
    this.gCenter.needsUpdate = this.gRadius.needsUpdate = this.gTint.needsUpdate = this.gParams.needsUpdate = this.gAlpha.needsUpdate = true;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pVel[i * 2] *= Math.exp(-dt * 2.0);
      this.pVel[i * 2 + 1] = this.pVel[i * 2 + 1] * Math.exp(-dt * 2.0) + this.pGrav[i] * dt;
      this.pPos[i * 3] += this.pVel[i * 2] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 2 + 1] * dt;
      this.pLife[i] -= dt * this.pDecay[i];
      if (this.pType[i] > 1.5 && this.pType[i] < 2.5) this.pSize[i] += dt * 310;
      if (this.pLife[i] < 0) this.pLife[i] = 0;
    }
    const pa = this.partGeo.attributes;
    pa.position.needsUpdate = pa.aColor.needsUpdate = pa.aSize.needsUpdate = pa.aLife.needsUpdate = pa.aType.needsUpdate = pa.aSeed.needsUpdate = true;

    this.shownScore += (this.score - this.shownScore) * (1 - Math.exp(-dt * 12));
    if (this.hud.score) this.hud.score.textContent = String(Math.round(this.shownScore)).padStart(7, '0');
    const accv = this.judged ? ((this.perfect + this.good * 0.6) / this.judged) * 100 : 100;
    if (this.hud.acc) this.hud.acc.textContent = `${accv.toFixed(1)}%`;
    if (this.hud.progFill) this.hud.progFill.style.transform = `scaleX(${prog})`;

    this._render();
  }

  _setGlass(i, x, y, r, c, press, glow, squash, kind, alpha) {
    this.gCenter.array[i * 2] = x; this.gCenter.array[i * 2 + 1] = y;
    this.gRadius.array[i] = r;
    this.gTint.array[i * 3] = c.x; this.gTint.array[i * 3 + 1] = c.y; this.gTint.array[i * 3 + 2] = c.z;
    this.gParams.array[i * 4] = press; this.gParams.array[i * 4 + 1] = glow; this.gParams.array[i * 4 + 2] = squash; this.gParams.array[i * 4 + 3] = kind;
    this.gAlpha.array[i] = alpha;
  }

  _render() {
    const r = this.renderer;
    r.info.reset();
    const prevTone = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;

    r.setRenderTarget(this.bgRT); r.render(this.bgScene, this.cam);
    r.setRenderTarget(this.glowRT); r.setClearColor(0x000000, 1); r.clear(); r.render(this.glowScene, this.cam);
    const bw = this.blurA.width, bh = this.blurA.height;
    this.blurMat.uniforms.tSrc.value = this.glowRT.texture; this.blurMat.uniforms.uDir.value.set(1 / bw, 0);
    r.setRenderTarget(this.blurA); r.render(this.blurScene, this.cam);
    this.blurMat.uniforms.tSrc.value = this.blurA.texture; this.blurMat.uniforms.uDir.value.set(0, 1 / bh);
    r.setRenderTarget(this.blurB); r.render(this.blurScene, this.cam);
    this.blurMat.uniforms.tSrc.value = this.blurB.texture; this.blurMat.uniforms.uDir.value.set(2 / bw, 0);
    r.setRenderTarget(this.blurA); r.render(this.blurScene, this.cam);
    this.blurMat.uniforms.tSrc.value = this.blurA.texture; this.blurMat.uniforms.uDir.value.set(0, 2 / bh);
    r.setRenderTarget(this.blurB); r.render(this.blurScene, this.cam);

    // Direct to screen canvas so Glisse's data-glisse-backdrop lenses sample the live gameplay frame!
    r.setRenderTarget(null);
    r.render(this.mainScene, this.cam);
    r.toneMapping = prevTone;
  }

  _finish() {
    if (this.finished) return;
    this.finished = true;
    this._setFever(false);
    const total = Math.max(1, this.judged);
    const acc = ((this.perfect + this.good * 0.6) / total) * 100;
    const grade = acc >= 97 ? 'S+' : acc >= 93 ? 'S' : acc >= 85 ? 'A' : acc >= 75 ? 'B' : acc >= 60 ? 'C' : 'D';
    this.hud.combo?.classList.remove('show');
    const saved = recordScore(this.station.id, this.diffKey, {
      score: this.score,
      acc,
      grade,
      maxCombo: this.maxCombo,
      miss: this.miss,
    });
    this.onScoreSaved?.(saved);
    const results = {
      score: this.score, perfect: this.perfect, good: this.good, miss: this.miss, maxCombo: this.maxCombo, grade,
      song: `${this.station.title} · ${this.station.artist}`,
      accText: `${acc.toFixed(1)}% ACCURACY`,
      isNewBest: saved.isNewBest,
      best: saved.best,
    };
    this.onUiPatch({ finished: true, results });
    for (let i = 0; i < 4; i++) this._burst(this.L.cx + (i - 1.5) * this.L.laneW, this.L.H * 0.4, i, 1.2);
    this._ripple(this.L.cx, this.L.H * 0.4, 2, new THREE.Vector3(1, 0.8, 1));
    window.__results = results;
  }
}

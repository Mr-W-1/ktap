// K-Tap song mode: pre-rendered concert video (or portrait Cycles frame) + finger-sized Glisse Liquid Glass pads
// + explosive K-Pop diamond sparkles, crystal shards, shockwaves & genuine Glisse React HUD!
import * as THREE from 'three';
import { FS_VERT, BG_FRAG, COPY_FRAG, BLUR_FRAG, GLASS_VERT, GLASS_FRAG, PART_VERT, PART_FRAG, HOLD_VERT, HOLD_FRAG } from './shaders.js';
import { DIFFICULTY, LANE_COLORS } from '../data/songs.js';
import { recordScore } from '../core/scores.js';
import { haptics } from '../core/haptics.js';

const MAX_NOTES_ON_SCREEN = 48;
const MAX_HOLDS_ON_SCREEN = 10;
const HOLD_SEGS = 12;
const HOLD_VERTS_PER = HOLD_SEGS * 6;
const MAX_PARTICLES = 512;
const TRACK_TOL_LANES = 0.88; // Generous horizontal tracking tolerance (~0.88 lane width each side) for smooth snake curves
const LANE_KEYS = [['KeyD', 'ArrowLeft'], ['KeyF', 'ArrowDown'], ['KeyJ', 'ArrowUp'], ['KeyK', 'ArrowRight']];
const MULT_TIERS = [
  { min: 0,  mult: 1, tag: '',           cls: 't1' },
  { min: 10, mult: 2, tag: 'GROOVE',     cls: 't2' },
  { min: 25, mult: 3, tag: 'BLAZE',      cls: 't3' },
  { min: 40, mult: 4, tag: 'FEVER',      cls: 't4' },
  { min: 60, mult: 8, tag: 'HYPERDRIVE', cls: 't8' },
];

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
      generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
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
      uZoom: { value: 1 }, uBeat: { value: 0 }, uCA: { value: 0 }, uFever: { value: 0 }, uHyper: { value: 0 }, uDim: { value: 0 }, uMiss: { value: 0 }, uShake: { value: 0 },
      uTopY: { value: 200 }, uPadY: { value: 700 }, uCx: { value: 200 }, uLaneW: { value: 95 }, uTopSpread: { value: 0.36 }, uHw: { value: 1 },
      uLayoutMode: { value: 0 }, uScreenBounds: { value: new THREE.Vector2(54, 300) },
      uFlash: { value: [0, 0, 0, 0] }, uPress: { value: [0, 0, 0, 0] }, uLaneCol: { value: this.laneCol },
      uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)) },
      uRipCol: { value: Array.from({ length: 8 }, () => new THREE.Vector3(1, 1, 1)) },
      uHasRip: { value: 0 },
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

    const gU = () => ({ tBg: { value: this.bgRT.texture }, uRes: this.bgUniforms.uRes, uDpr: this.bgUniforms.uDpr, uTime: this.bgUniforms.uTime, uFever: this.bgUniforms.uFever, uHyper: this.bgUniforms.uHyper });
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

    // Perspective Liquid Glass Touch-and-Hold Ribbons (rendered behind droplets in mainScene & bloomed in glowScene!)
    const maxHoldVerts = MAX_HOLDS_ON_SCREEN * HOLD_VERTS_PER;
    const hGeo = new THREE.BufferGeometry();
    this.hPos = new Float32Array(maxHoldVerts * 3);
    this.hUv = new Float32Array(maxHoldVerts * 2);
    this.hCol = new Float32Array(maxHoldVerts * 3);
    this.hState = new Float32Array(maxHoldVerts * 3);
    hGeo.setAttribute('position', new THREE.BufferAttribute(this.hPos, 3).setUsage(THREE.DynamicDrawUsage));
    hGeo.setAttribute('aUv', new THREE.BufferAttribute(this.hUv, 2).setUsage(THREE.DynamicDrawUsage));
    hGeo.setAttribute('aColor', new THREE.BufferAttribute(this.hCol, 3).setUsage(THREE.DynamicDrawUsage));
    hGeo.setAttribute('aState', new THREE.BufferAttribute(this.hState, 3).setUsage(THREE.DynamicDrawUsage));
    hGeo.setDrawRange(0, 0);
    this.holdGeo = hGeo;

    const hU = () => ({ uRes: this.bgUniforms.uRes, uDpr: this.bgUniforms.uDpr, uTime: this.bgUniforms.uTime, uFever: this.bgUniforms.uFever, uHyper: this.bgUniforms.uHyper });
    this.holdMat = new THREE.ShaderMaterial({
      vertexShader: HOLD_VERT, fragmentShader: HOLD_FRAG,
      uniforms: { ...hU(), uGlowPass: { value: 0 } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, ...premul,
    });
    this.holdGlowMat = new THREE.ShaderMaterial({
      vertexShader: HOLD_VERT, fragmentShader: HOLD_FRAG,
      uniforms: { ...hU(), uGlowPass: { value: 1 } },
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    this.holdMesh = new THREE.Mesh(hGeo, this.holdMat); this.holdMesh.frustumCulled = false; this.holdMesh.renderOrder = 1;
    this.mainScene.add(this.holdMesh);
    this.holdGlowMesh = new THREE.Mesh(hGeo, this.holdGlowMat); this.holdGlowMesh.frustumCulled = false;
    this.glowScene.add(this.holdGlowMesh);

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
    this.partGeo = pg; this.pNext = 0; this.pActiveMax = 0; this._pSpawnDirty = false;
    pg.setDrawRange(0, 0);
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
    const isCinema = this.cfg?.bgLayout === 'cinema-reflect';
    const u = this.bgUniforms;
    let topY = Math.max(H * 0.28, s.top + 128);
    if (isCinema) {
      const aspect = Math.max(1.2, u.uSrcAspect.value || (16 / 9));
      const scrH = this.watchMode ? Math.min(H * 0.56, W / aspect) : Math.min(H * 0.34, W / aspect);
      const scrTop = this.watchMode ? Math.max(s.top + 56, Math.round((H - scrH) * 0.42)) : Math.max(s.top + 48, 52);
      const scrBot = Math.round(scrTop + scrH);
      u.uLayoutMode.value = 1;
      u.uScreenBounds.value.set(scrTop, scrBot);
      topY = Math.max(scrBot, H * 0.28);
    } else {
      u.uLayoutMode.value = 0;
    }
    this.L = { W, H, cx: W / 2, laneW, padR, padY, topY, topSpread: 0.34 };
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

  // Smoothly sample a snake hold trail's expected floating-point lane (0..3) at any song timestamp `t`
  _holdLaneAt(n, t) {
    if (!n || n.dur <= 0) return n ? n.lane : 0;
    const frac = clamp((t - n.time) / Math.max(0.001, n.dur), 0, 1);
    const path = n.path;
    if (path && path.length >= 2) {
      if (frac <= path[0].frac) return path[0].lane;
      const last = path[path.length - 1];
      if (frac >= last.frac) return last.lane;
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1];
        if (frac >= a.frac && frac <= b.frac) {
          const u = clamp((frac - a.frac) / Math.max(0.0001, b.frac - a.frac), 0, 1);
          const s = u * u * (3 - 2 * u); // Smooth Hermite curve ease
          return a.lane + (b.lane - a.lane) * s;
        }
      }
      return last.lane;
    }
    if (n.endLane !== undefined && n.endLane !== n.lane) {
      const s = frac * frac * (3 - 2 * frac);
      return n.lane + (n.endLane - n.lane) * s;
    }
    return n.lane;
  }

  _laneXAtPad(laneFloat) {
    return this.L.cx + (laneFloat - 1.5) * this.L.laneW;
  }

  _trackTolerancePx() {
    return this.L ? this.L.laneW * TRACK_TOL_LANES : 85;
  }

  _isWithinSnakeTrack(n, t, px, py) {
    if (!this.L) return true;
    const targetLane = this._holdLaneAt(n, t);
    const targetX = this._laneXAtPad(targetLane);
    const dx = Math.abs(px - targetX);
    if (dx > this._trackTolerancePx()) return false;
    // Generous vertical envelope around the hit zone so comfortable thumb drift never unfairly drops
    if (py !== undefined && py !== null && py < this.L.topY + (this.L.padY - this.L.topY) * 0.22) return false;
    return true;
  }

  _pop(node, text, cls) {
    if (!node) return;
    node.textContent = text;
    node.className = node.className.split(' ')[0] + (cls ? ' ' + cls : '');
    // Zero-reflow animation restart (avoids forced synchronous layout thrashing every hit!)
    node.classList.remove('kt-anim');
    requestAnimationFrame(() => node.classList.add('kt-anim'));
  }

  // ───────────────────────────────────────────── input (independent multi-pointer tracking)
  _bindInput() {
    // Independent pointer registry keyed by pointerId (Pointer Events API + synthetic negative IDs for keyboard/bot)
    this.pointers = new Map();
    this.boundHoldByPointer = new Map();
    this.touchLane = this.pointers; // Backward-compatible alias
    this.held = [0, 0, 0, 0];

    const laneAt = (x, y) => {
      const L = this.L; if (!L) return -1;
      if (y < L.topY + (L.padY - L.topY) * 0.30) return -1;
      const f = clamp((y - L.topY) / (L.padY - L.topY), 0, 1.3);
      const spread = L.topSpread + (1 - L.topSpread) * f;
      const lx = (x - L.cx) / (L.laneW * spread);
      return clamp(Math.floor(lx + 2), 0, 3);
    };

    this._onDown = (e) => {
      if (this.watchMode) return;
      if (!this.active || !this.ready || this.paused || this.finished) return;
      if (e.target.closest && e.target.closest('button, .lg-button, .lg-glass, label, input')) return;
      const lane = laneAt(e.clientX, e.clientY);
      if (lane < 0) return;

      // Clean up any stale entry with the same pointerId before registering fresh touch
      if (this.pointers.has(e.pointerId)) this._releasePointer(e.pointerId, e.clientX, e.clientY, true);

      const ptr = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lane,
        boundNote: null,
        isKey: false,
      };
      this.pointers.set(e.pointerId, ptr);
      // Fire _press (and iOS Taptic Engine switch) BEFORE preventDefault so WebKit preserves trusted user activation!
      this._press(lane, e.pointerId, e.clientX, e.clientY);
      e.preventDefault();
    };

    this._onMove = (e) => {
      if (this.watchMode) return;
      const ptr = this.pointers.get(e.pointerId);
      if (!ptr) return;
      ptr.x = e.clientX;
      ptr.y = e.clientY;

      // Update visual pad-press lane as finger traces across curving snake trails
      const nextLane = laneAt(e.clientX, e.clientY);
      if (nextLane >= 0 && nextLane !== ptr.lane) {
        this.held[ptr.lane] = Math.max(0, this.held[ptr.lane] - 1);
        ptr.lane = nextLane;
        this.held[nextLane]++;
      }

      // Evaluate ONLY the snake hold bound to this specific pointerId (never interferes with other fingers!)
      const n = this.boundHoldByPointer.get(e.pointerId);
      if (n && n.holding && n.boundPointerId === e.pointerId && this.active && this.ready && !this.paused && !this.finished) {
        const t = this.audio.time;
        if (!this._isWithinSnakeTrack(n, t, ptr.x, ptr.y)) {
          this._dropHold(n, 'drift');
        }
      }
    };

    this._onUp = (e) => {
      if (this.watchMode) return;
      this._releasePointer(e.pointerId, e.clientX, e.clientY, e.type === 'pointercancel');
    };

    this._onKey = (e) => {
      if (!this.active || !this.ready || e.repeat) return;
      if (this.watchMode) {
        if (e.code === 'Space' || e.code === 'KeyP') { e.preventDefault(); this.paused ? this.resume() : this.pause(); return; }
        if (e.code === 'Escape') { this.exit(); return; }
        if (e.code === 'ArrowRight') { e.preventDefault(); this.seek(this.audio.time + 5); return; }
        if (e.code === 'ArrowLeft') { e.preventDefault(); this.seek(this.audio.time - 5); return; }
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') { this.paused ? this.resume() : this.pause(); return; }
      const lane = LANE_KEYS.findIndex((k) => k.includes(e.code));
      if (lane >= 0 && !this.paused && !this.finished) {
        const pid = -(lane + 1);
        const x = this._laneXAtPad(lane);
        const y = this.L ? this.L.padY : 0;
        this.pointers.set(pid, { pointerId: pid, x, y, lane, boundNote: null, isKey: true });
        this._press(lane, pid, x, y);
      }
    };

    this._onKeyUp = (e) => {
      if (this.watchMode) return;
      const lane = LANE_KEYS.findIndex((k) => k.includes(e.code));
      if (lane >= 0) {
        const pid = -(lane + 1);
        const n = this.boundHoldByPointer.get(pid);
        // On keyboard play, track tail lane cleanly so players can still release on the beat
        const releaseX = n ? this._laneXAtPad(this._holdLaneAt(n, this.audio.time)) : this._laneXAtPad(lane);
        this._releasePointer(pid, releaseX, this.L ? this.L.padY : 0, false);
      }
    };
  }

  _releasePointer(pointerId, px, py, cancelled = false) {
    const ptr = this.pointers.get(pointerId);
    if (!ptr) return;
    this.pointers.delete(pointerId);
    this.held[ptr.lane] = Math.max(0, this.held[ptr.lane] - 1);

    const n = this.boundHoldByPointer.get(pointerId);
    if (n && n.holding && n.boundPointerId === pointerId) {
      this._releaseHold(n, px ?? ptr.x, py ?? ptr.y, cancelled);
    } else {
      this.boundHoldByPointer.delete(pointerId);
    }
  }

  _attach() {
    addEventListener('pointerdown', this._onDown, { passive: false });
    addEventListener('pointermove', this._onMove, { passive: true });
    addEventListener('pointerup', this._onUp);
    addEventListener('pointercancel', this._onUp);
    addEventListener('keydown', this._onKey);
    addEventListener('keyup', this._onKeyUp);
    this._onResize = () => this._resizeGL();
    addEventListener('resize', this._onResize);
    window.visualViewport?.addEventListener('resize', this._onResize);
    this._onVis = () => { if (document.hidden && this.active && !this.finished) this.pause(); };
    document.addEventListener('visibilitychange', this._onVis);
  }
  _detach() {
    removeEventListener('pointerdown', this._onDown);
    removeEventListener('pointermove', this._onMove);
    removeEventListener('pointerup', this._onUp);
    removeEventListener('pointercancel', this._onUp);
    removeEventListener('keydown', this._onKey);
    removeEventListener('keyup', this._onKeyUp);
    removeEventListener('resize', this._onResize);
    window.visualViewport?.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVis);
  }

  // ───────────────────────────────────────────── lifecycle
  async prepare(station, { difficulty = 'normal', quick = false, shortMode = false, watch = false, onProgress } = {}) {
    this.station = station;
    this.cfg = station.song;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.diffKey = difficulty;
    this.quick = quick;
    this.watchMode = Boolean(watch);
    this.shortMode = Boolean(shortMode) && !this.watchMode && !quick;
    this._fadedOut = false;
    this._pendingSeek = null;
    this._scrubbing = false;
    this.end = quick
      ? this.cfg.quickEnd
      : (this.shortMode ? (this.cfg.shortEnd || Math.min(72, Math.round(this.cfg.end * 0.42))) : this.cfg.end);
    onProgress?.(0.1);
    const [chart] = await Promise.all([
      this.watchMode ? Promise.resolve({ beats: [], cues: [] }) : fetch(this.cfg.chart).then((r) => r.json()),
      this.audio.load(this.cfg.audio),
      this._loadBackground(),
    ]);
    onProgress?.(1);
    this.chart = chart;
    this.beats = chart.beats || [];
    if (this.watchMode && this.video && Number.isFinite(this.video.duration) && this.video.duration > 10) {
      this.end = Math.min(this.end, this.video.duration);
    }
  }

  _ensureVideoEl() {
    if (this._vidEl) return this._vidEl;
    const v = document.createElement('video');
    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.style.cssText = 'position:fixed;left:-10px;top:-10px;width:2px;height:2px;opacity:0.001;pointer-events:none;z-index:-1;';
    document.body.appendChild(v);
    this._vidEl = v;
    return v;
  }

  // Call synchronously inside Play/Watch tap handler so iOS Safari grants playback activation immediately!
  primeVideo(station) {
    const list = station?.song?.bgVideo;
    if (!list?.length) return;
    const v = this._ensureVideoEl();
    v.muted = true;
    v.defaultMuted = true;
    // Only pre-point single-candidate videos synchronously (multi-candidate lists resolve via HEAD first)
    if (list.length === 1 && v.src !== list[0]) {
      v.src = list[0];
      v.load();
    }
    const p = v.play();
    if (p && typeof p.then === 'function') p.then(() => { if (!this.active) v.pause(); }).catch(() => {});
  }

  _bindVideoTexture(v) {
    if (!v || !v.videoWidth || !v.videoHeight) return;
    const tex = new THREE.VideoTexture(v);
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    this._videoTex = tex;
    this.bgUniforms.tSrc.value = tex;
    this.bgUniforms.uSrcAspect.value = v.videoWidth / v.videoHeight;
    if (this.watchMode && Number.isFinite(v.duration) && v.duration > 10) {
      this.end = Math.min(this.cfg.end, v.duration);
    }
    this._layout();
  }

  async _loadBackground() {
    const cfg = this.cfg;
    this._bgLoadSeq = (this._bgLoadSeq || 0) + 1;
    const loadId = this._bgLoadSeq;
    this.video = null;
    this._videoTex = null;
    const videoList = this.params.has('video') ? (cfg.bgVideoCandidates || cfg.bgVideo || []) : (cfg.bgVideo || []);

    // Load crisp poster image as immediate zero-flash fallback while streaming video initializes
    const posterPromise = cfg.bgImage
      ? new THREE.TextureLoader().loadAsync(cfg.bgImage).catch(() => null)
      : Promise.resolve(null);

    let chosenUrl = null;
    let chosenEl = null;
    for (const url of videoList) {
      if (videoList.length > 1) {
        const ok = await fetch(url, { method: 'HEAD' }).then((r) => r.ok && /video/.test(r.headers.get('content-type') || '')).catch(() => false);
        if (!ok) continue;
      }
      const v = this._ensureVideoEl();
      v.muted = true;
      v.defaultMuted = true;
      v.setAttribute('muted', '');
      v.setAttribute('playsinline', '');
      v.setAttribute('webkit-playsinline', '');
      if (v.src !== url || v.error) {
        v.src = url;
        v.load();
      }
      if (v.readyState < 2) {
        await new Promise((res) => {
          let done = false;
          const finish = () => { if (done) return; done = true; clearTimeout(tid); v.removeEventListener('loadeddata', finish); v.removeEventListener('canplay', finish); v.removeEventListener('error', finish); res(); };
          const tid = setTimeout(finish, 9000);
          v.addEventListener('loadeddata', finish, { once: true });
          v.addEventListener('canplay', finish, { once: true });
          v.addEventListener('error', finish, { once: true });
        });
      }
      if (loadId !== this._bgLoadSeq) return;
      if (v.error) continue;
      chosenUrl = url;
      chosenEl = v;
      break;
    }

    if (chosenEl && chosenEl.readyState >= 2 && chosenEl.videoWidth > 0) {
      this.video = chosenEl;
      this._bindVideoTexture(chosenEl);
    } else {
      const poster = await posterPromise;
      if (loadId !== this._bgLoadSeq) return;
      if (poster) {
        poster.colorSpace = THREE.NoColorSpace;
        poster.minFilter = THREE.LinearFilter;
        poster.generateMipmaps = false;
        this.bgUniforms.tSrc.value = poster;
        this.bgUniforms.uSrcAspect.value = poster.image.width / poster.image.height;
      }
      // Still hot-swap to live video the instant slow cellular/CDN finishes buffering the first frame!
      if (chosenEl && !chosenEl.error && chosenUrl) {
        this.video = chosenEl;
        const onReady = () => {
          if (loadId !== this._bgLoadSeq || this.video !== chosenEl) return;
          if (chosenEl.videoWidth > 0) {
            this._bindVideoTexture(chosenEl);
            if (this.active && !this.paused && !this.finished && this.audio.time >= 0) {
              try { chosenEl.currentTime = Math.max(0, this.audio.time); } catch {}
              chosenEl.play().catch(() => {});
            }
          }
        };
        chosenEl.addEventListener('loadeddata', onReady, { once: true });
        chosenEl.addEventListener('canplay', onReady, { once: true });
      }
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
    this._fadedOut = false;
    this.held = [0, 0, 0, 0];
    this.pointers.clear();
    this.boundHoldByPointer.clear();
    this._botPidSeq = -100;
    this._attach();
    this._resizeGL();
    this.onUiPatch({
      mode: 'song',
      watchMode: this.watchMode,
      paused: false,
      finished: false,
      fever: false,
      hyper: false,
      results: null,
      songMeta: {
        title: this.station.title,
        artist: this.watchMode ? this.station.artist : `${this.station.artist} · ${this.diff.label}${this.shortMode ? ' · SHORT' : ''}`,
      },
      watchDuration: this.end,
    });
    this.score = 0; this.shownScore = 0; this.combo = 0; this.maxCombo = 0; this.perfect = 0; this.good = 0; this.miss = 0;
    this.judged = 0; this.fever = 0; this.feverOn = false; this.hyper = 0; this.hyperOn = false; this.multIdx = 0;
    this.flash = [0, 0, 0, 0]; this.press = [0, 0, 0, 0]; this.pressVel = [0, 0, 0, 0]; this.glowLane = [0, 0, 0, 0];
    this.beatPulse = 0; this.caKick = 0; this.zoomKick = 0; this.missFlash = 0; this.shake = 0; this.dim = 0;
    this.beatIdx = 0;
    this._pendingSeek = null;
    for (const r of this.ripples) r.set(0, 0, -99, 0);
    this.bgUniforms.uHasRip.value = 0;
    this.bgUniforms.uHyper.value = 0;
    this.pLife.fill(0);
    this.pActiveMax = 0;
    this._pSpawnDirty = false;
    this.partGeo.setDrawRange(0, 0);
    const offset = Math.max(0, parseFloat(this.params.get('t') || '0') || 0);
    this.offset = offset;
    this.notes = this.watchMode ? [] : this._buildNotes(offset);
    this.total = this.notes.length;
    this.noteHead = 0;
    while (this.beatIdx < this.beats.length && this.beats[this.beatIdx] < offset) this.beatIdx++;
    if (this.hud.score) this.hud.score.textContent = '0000000';
    if (this.hud.acc) this.hud.acc.textContent = '100.0%';
    this._updateCombo();
    if (this.hud.progFill) this.hud.progFill.style.transform = 'scaleX(0)';
    this.hud.combo?.classList.remove('show');
    if (this.watchMode) {
      if (this.hud.count) this.hud.count.textContent = '';
      this.lead = 0.2;
      this.glassGeo.instanceCount = 0;
      this.holdGeo.setDrawRange(0, 0);
      this.bgUniforms.uHw.value = 0;
      this.bgUniforms.uZoom.value = 1;
      this.bgUniforms.uCA.value = 0;
    } else {
      this._pop(this.hud.count, '3', 'go');
      this.lead = 2.2;
    }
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
  async resume() {
    if (!this.paused) return;
    this.paused = false;
    this.onUiPatch({ paused: false });
    if (this._pendingSeek !== null && this._pendingSeek !== undefined) {
      const target = this._pendingSeek;
      this._pendingSeek = null;
      if (this.video) {
        try { this.video.currentTime = target; this.video.play().catch(() => {}); } catch {}
      }
      await this.audio.play(this.cfg.audio, { delay: 0, offset: target });
      return;
    }
    this.audio.resume();
    if (this.video && this.video.paused && this.audio.time >= 0) {
      this.video.play().catch(() => {});
    }
  }
  setScrubbing(isScrubbing) {
    this._scrubbing = Boolean(isScrubbing);
  }
  async seek(targetSec) {
    if (!this.active || !this.watchMode) return;
    const t = clamp(Number(targetSec) || 0, 0, Math.max(0.1, this.end - 0.15));
    if (this.finished) {
      this.finished = false;
      this.onUiPatch({ finished: false });
    }
    if (this.video) {
      try { this.video.currentTime = t; } catch {}
    }
    if (this.paused) {
      this.audio.pausedAt = t;
      this._pendingSeek = t;
      return;
    }
    this._pendingSeek = null;
    await this.audio.play(this.cfg.audio, { delay: 0, offset: t });
    if (this.video) {
      try { this.video.currentTime = t; if (this.video.paused) this.video.play().catch(() => {}); } catch {}
    }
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
    this.watchMode = false;
    this._pendingSeek = null;
    this._detach();
    this.onUiPatch({ watchMode: false, paused: false, finished: false, fever: false, hyper: false });
    this.onExit?.();
  }

  // Deterministic musical Note + Curving Snake Hold + INSANE Chord/Stream builder with overlap validation!
  _buildNotes(offset) {
    const makeNote = (lane, time, dur = 0, extra = {}) => {
      const d = Number(dur) > 0.25 ? +Number(dur).toFixed(3) : 0;
      const t = +time.toFixed(4);
      const path = Array.isArray(extra.path) && extra.path.length >= 2
        ? extra.path.map((pt, idx) => {
            const rawF = pt.frac !== undefined ? pt.frac : pt.t;
            const fVal = Number.isFinite(Number(rawF)) ? Number(rawF) : (idx / (extra.path.length - 1));
            const lVal = Number.isFinite(Number(pt.lane)) ? Number(pt.lane) : lane;
            return { frac: clamp(fVal, 0, 1), lane: clamp(lVal, 0, 3) };
          })
        : null;
      const endLane = path ? path[path.length - 1].lane : (extra.endLane !== undefined ? clamp(Number(extra.endLane), 0, 3) : lane);
      return {
        lane,
        endLane,
        path,
        time: t,
        dur: d,
        endTime: +(t + d).toFixed(4),
        done: false,
        hit: 0,
        holding: false,
        boundPointerId: null,
        curLane: lane,
        releaseGrade: null,
        nextTick: 0,
        nextSpark: 0,
        headPerfect: true,
      };
    };

    // Support handcrafted multi-difficulty ArrowVortex charts (`chart.difficulties[diffKey].cues`) or single `chart.cues`
    const diffCues = this.chart?.difficulties?.[this.diffKey]?.cues;
    const sourceCues = Array.isArray(diffCues) && diffCues.length ? diffCues : (this.chart.cues || []);
    const hasAuthoredDiff = Boolean(Array.isArray(diffCues) && diffCues.length);

    const noteCutoff = this.shortMode ? this.end - 1.8 : this.end - 0.6;
    const raw = sourceCues
      .filter((c) => c.time < noteCutoff && c.time > offset + 0.5)
      .map((c) => {
        const maxDur = Math.max(0, (this.end - 0.8) - c.time);
        const clampedDur = c.dur ? Math.min(c.dur, maxDur) : 0;
        return makeNote(c.lane, c.time, clampedDur, c);
      });

    const hasExplicitHolds = raw.some((n) => n.dur > 0);
    if (!hasExplicitHolds) {
      let lastHoldEnd = -99;
      let sinceHold = 3;
      let snakeCount = 0;
      for (let i = 0; i < raw.length - 1; i++) {
        const cur = raw[i];
        if (cur.time < lastHoldEnd + 0.45) { sinceHold++; continue; }

        const nextAny = raw[i + 1];
        // Check gap to next note on the SAME HAND (Left={0,1}, Right={2,3}) so a hold never crowds the same thumb!
        const curHand = cur.lane < 2 ? 0 : 1;
        let nextSameHandTime = this.end - 0.8;
        for (let j = i + 1; j < raw.length; j++) {
          if ((raw[j].lane < 2 ? 0 : 1) === curHand) { nextSameHandTime = raw[j].time; break; }
        }
        const gapHand = nextSameHandTime - cur.time;
        const gapAny = nextAny.time - cur.time;

        const wantsHold = (sinceHold >= 6 && gapHand >= 1.05 && gapAny >= 0.42) ||
                          (sinceHold >= 4 && gapAny >= 0.88 && gapHand >= 1.15);
        if (wantsHold) {
          const maxDur = Math.min(1.25, gapHand - 0.36, this.end - 0.9 - cur.time);
          const safeDur = (this.diffKey === 'hard' || this.diffKey === 'insane')
            ? maxDur
            : Math.min(maxDur, Math.max(0.55, gapAny * 0.88));
          if (safeDur >= 0.52) {
            cur.dur = +safeDur.toFixed(3);
            cur.endTime = +(cur.time + cur.dur).toFixed(4);
            // Keep curving snake glides cleanly within the SAME thumb's ergonomic zone (0<->1 for Left, 2<->3 for Right)!
            if (cur.dur >= 0.54 && (this.diffKey === 'hard' || this.diffKey === 'insane' || snakeCount % 2 === 0)) {
              const targetLane = cur.lane === 0 ? 1 : cur.lane === 1 ? 0 : cur.lane === 2 ? 3 : 2;
              if (cur.dur >= 1.05 && (this.diffKey === 'hard' || this.diffKey === 'insane')) {
                cur.path = [
                  { frac: 0.0, lane: cur.lane },
                  { frac: 0.5, lane: targetLane },
                  { frac: 1.0, lane: cur.lane },
                ];
                cur.endLane = cur.lane;
              } else {
                cur.path = [
                  { frac: 0.0, lane: cur.lane },
                  { frac: 1.0, lane: targetLane },
                ];
                cur.endLane = targetLane;
              }
            }
            snakeCount++;
            lastHoldEnd = cur.endTime;
            sinceHold = 0;
            continue;
          }
        }
        sinceHold++;
      }
    }

    // INSANE auto-augmentation (only when chart didn't supply a handcrafted `insane` difficulty from ArrowVortex!)
    if (this.diffKey === 'insane' && !hasAuthoredDiff) {
      const extras = [];
      const twinLane = (l) => (l === 0 ? 3 : l === 3 ? 0 : l === 1 ? 2 : 1);
      for (let i = 0; i < raw.length - 1; i++) {
        const cur = raw[i];
        const nxt = raw[i + 1];
        const gap = nxt.time - cur.time;

        if (cur.dur === 0 && i > 2 && i % 6 === 0 && gap >= 0.34) {
          extras.push(makeNote(twinLane(cur.lane), cur.time, 0));
        }
        if (cur.dur === 0 && gap >= 0.42 && gap <= 0.78 && i % 2 === 1) {
          const midT = (cur.time + nxt.time) * 0.5;
          const stepLane = (cur.lane + (i % 4 === 1 ? 1 : 3)) % 4;
          const lane = stepLane === nxt.lane ? (stepLane + 1) % 4 : stepLane;
          extras.push(makeNote(lane, midT, 0));
        }
      }
      raw.push(...extras);
    }

    raw.sort((a, b) => a.time - b.time || a.lane - b.lane);
    for (const n of raw) n.endTime = +(n.time + n.dur).toFixed(4);
    return this._validateChartOverlaps(raw);
  }

  // Two-Thumb Ergonomics + Overlap Validator:
  // 1) Enforces strict Left Thumb (lanes 0, 1) vs Right Thumb (lanes 2, 3) hold isolation so a player is NEVER
  //    asked to hold with their right thumb AND tap another right-hand beat simultaneously (or left + left)!
  // 2) Enforces a comfortable 0.22s breathing gap after hold release before reusing the same hand.
  // 3) Prevents normal taps from spawning inside any curving snake trail's horizontal tracking radius.
  _validateChartOverlaps(notes) {
    const SAFE_LANE_CLEARANCE = TRACK_TOL_LANES + 0.14; // ~1.02 lanes clear of active snake curve
    const TIME_PAD_BEFORE = 0.14;
    const TIME_PAD_AFTER = 0.22; // Generous release breathing gap so thumb can lift & re-tap comfortably
    const activeHolds = [];
    const out = [];
    let relocated = 0;
    let dropped = 0;

    // Determine whether a lane (0..3) collides with an active hold's thumb hand OR its snake tracking radius
    const laneHand = (l) => (l < 2 ? 0 : 1); // 0 = Left thumb (lanes 0,1), 1 = Right thumb (lanes 2,3)
    const holdUsesHand = (h, time, hand) => {
      const hLane = this._holdLaneAt(h, clamp(time, h.time, h.endTime));
      if (hand === 0) return hLane <= 1.65;
      return hLane >= 1.35;
    };

    const conflictsWithHolds = (lane, time, holdsList) => {
      const hand = laneHand(lane);
      for (const h of holdsList) {
        if (time >= h.time - TIME_PAD_BEFORE && time <= h.endTime + TIME_PAD_AFTER) {
          // Block BOTH same-hand beats AND anything within the curving snake trail's tracking radius!
          if (holdUsesHand(h, time, hand)) return true;
          const hLane = this._holdLaneAt(h, clamp(time, h.time, h.endTime));
          if (Math.abs(lane - hLane) < SAFE_LANE_CLEARANCE) return true;
        }
      }
      return false;
    };

    const conflictsWithTap = (lane, time) => {
      for (let i = out.length - 1; i >= 0; i--) {
        const prev = out[i];
        if (time - prev.time > 0.12) break;
        if (prev.lane === lane) return true;
      }
      return false;
    };

    for (const n of notes) {
      while (activeHolds.length && activeHolds[0].endTime + TIME_PAD_AFTER < n.time - TIME_PAD_BEFORE) {
        activeHolds.shift();
      }

      if (n.dur > 0) {
        // Max 2 simultaneous holds (one Left thumb, one Right thumb) with zero same-hand overlap or path crossing
        let holdOverlap = activeHolds.length >= 2;
        if (!holdOverlap) {
          for (const h of activeHolds) {
            const t0 = Math.max(n.time, h.time);
            const t1 = Math.min(n.endTime, h.endTime);
            if (t1 >= t0 - TIME_PAD_AFTER) {
              for (let s = 0; s <= 6; s++) {
                const st = t0 + (t1 - t0) * (s / 6);
                const ln = this._holdLaneAt(n, st);
                const lh = this._holdLaneAt(h, st);
                if (laneHand(Math.round(ln)) === laneHand(Math.round(lh)) || Math.abs(ln - lh) < SAFE_LANE_CLEARANCE) {
                  holdOverlap = true;
                  break;
                }
              }
            }
            if (holdOverlap) break;
          }
        }
        if (holdOverlap) {
          n.dur = 0; n.path = null; n.endLane = n.lane; n.endTime = n.time;
        }
      }

      if (n.dur === 0 && conflictsWithHolds(n.lane, n.time, activeHolds)) {
        // Relocate tap cleanly to the opposite free hand (farthest clear lane!)
        let bestLane = -1, bestDist = -1;
        for (let cand = 0; cand < 4; cand++) {
          if (conflictsWithHolds(cand, n.time, activeHolds) || conflictsWithTap(cand, n.time)) continue;
          let minD = 9;
          for (const h of activeHolds) {
            if (n.time >= h.time - TIME_PAD_BEFORE && n.time <= h.endTime + TIME_PAD_AFTER) {
              minD = Math.min(minD, Math.abs(cand - this._holdLaneAt(h, clamp(n.time, h.time, h.endTime))));
            }
          }
          if (minD > bestDist) { bestDist = minD; bestLane = cand; }
        }
        if (bestLane >= 0) {
          n.lane = bestLane;
          n.endLane = bestLane;
          relocated++;
        } else {
          dropped++;
          continue;
        }
      }

      if (n.dur === 0 && conflictsWithTap(n.lane, n.time)) {
        dropped++;
        continue;
      }

      out.push(n);
      if (n.dur > 0) {
        activeHolds.push(n);
        activeHolds.sort((a, b) => a.endTime - b.endTime);
      }
    }

    this._chartStats = {
      total: out.length,
      holds: out.filter((n) => n.dur > 0).length,
      snakeHolds: out.filter((n) => n.dur > 0 && (n.path || n.endLane !== n.lane)).length,
      relocated,
      dropped,
    };
    return out;
  }

  // ───────────────────────────────────────────── gameplay
  _press(lane, pointerId = null, px = null, py = null) {
    this.held[lane]++;
    this.pressVel[lane] += 10;
    const t = this.audio.time;
    const pressX = px !== null ? px : this._laneXAtPad(lane);
    const tolPx = this._trackTolerancePx();

    let best = null, bestD = 9;
    for (let i = this.noteHead; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.time - t > this.diff.good + 0.05) break;
      if (n.done || n.holding) continue;
      // Exact lane match for taps/holds, or generous head hit radius for touch pointerdown on hold starts
      const laneMatch = n.lane === lane || (n.dur > 0 && Math.abs(pressX - this._laneXAtPad(n.lane)) <= tolPx * 0.85);
      if (!laneMatch) continue;
      const d = Math.abs(n.time - t);
      if (d < bestD) { bestD = d; best = n; }
    }

    if (best && bestD <= this.diff.good) {
      const perfect = bestD <= this.diff.perfect;
      if (best.dur > 0) {
        // Bind this snake hold exclusively to the initiating pointerId!
        best.holding = true;
        best.boundPointerId = pointerId;
        best.curLane = best.lane;
        best.headPerfect = perfect;
        best.nextTick = t + 0.14;
        best.nextSpark = this.time;
        if (pointerId !== null) {
          this.boundHoldByPointer.set(pointerId, best);
          const ptr = this.pointers.get(pointerId);
          if (ptr) ptr.boundNote = best;
        }
        this._judge(best.lane, perfect ? 'perfect' : 'good', { isHoldStart: true });
      } else {
        best.done = true; best.hit = 1; best.hitAt = this.time;
        this._judge(best.lane, perfect ? 'perfect' : 'good');
      }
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

  _unbindHold(n) {
    if (n.boundPointerId !== null && n.boundPointerId !== undefined) {
      const ptr = this.pointers.get(n.boundPointerId);
      if (ptr && ptr.boundNote === n) ptr.boundNote = null;
      if (this.boundHoldByPointer.get(n.boundPointerId) === n) {
        this.boundHoldByPointer.delete(n.boundPointerId);
      }
    }
    n.boundPointerId = null;
    n.holding = false;
  }

  _dropHold(n, reason = 'drift') {
    if (!n.holding || n.done) return;
    const t = this.audio.time;
    const curLane = this._holdLaneAt(n, t);
    const curX = this._laneXAtPad(curLane);
    this._unbindHold(n);
    n.done = true;
    n.hit = -1;
    n.hitAt = this.time;
    n.releaseGrade = reason;
    this._judge(clamp(Math.round(curLane), 0, 3), 'miss', { [reason]: true, x: curX });
  }

  // Scored Hold-Release Timing Judgment: evaluates pointerup against tap timing windows + tail tracking radius!
  _releaseHold(n, ptrX, ptrY, cancelled = false) {
    if (!n.holding || n.done) return;
    const t = this.audio.time;
    const tailLane = this._holdLaneAt(n, n.endTime);
    const tailX = this._laneXAtPad(tailLane);
    const padLane = clamp(Math.round(tailLane), 0, 3);
    this._unbindHold(n);
    n.done = true;

    if (cancelled) {
      n.hit = -1; n.hitAt = this.time; n.releaseGrade = 'miss';
      this._judge(padLane, 'miss', { x: tailX });
      return;
    }

    const delta = t - n.endTime;         // < 0 early, > 0 late
    const absD = Math.abs(delta);
    const goodWin = this.diff.good * 1.35;
    const inTailTrack = this._isWithinSnakeTrack(n, n.endTime, ptrX, ptrY);

    if (!inTailTrack || absD > goodWin) {
      n.hit = -1; n.hitAt = this.time;
      n.releaseGrade = !inTailTrack ? 'drift' : (delta < 0 ? 'early' : 'late');
      this._judge(padLane, 'miss', {
        early: inTailTrack && delta < 0,
        late: inTailTrack && delta > 0,
        drift: !inTailTrack,
        x: inTailTrack ? tailX : this._laneXAtPad(this._holdLaneAt(n, t)),
      });
      return;
    }

    n.hit = 1;
    n.hitAt = this.time;
    if (absD <= this.diff.perfect) {
      n.releaseGrade = 'perfect';
      this._judge(padLane, 'perfect', { isHoldRelease: true, releaseLabel: 'PERFECT', x: tailX });
    } else if (absD <= this.diff.good) {
      n.releaseGrade = 'great';
      this._judge(padLane, 'good', { isHoldRelease: true, releaseLabel: 'GREAT', x: tailX });
    } else {
      n.releaseGrade = 'good';
      this._judge(padLane, 'good', { isHoldRelease: true, isOuterGood: true, releaseLabel: 'GOOD', x: tailX });
    }
  }

  _judge(lane, kind, opts = {}) {
    const L = this.L;
    const x = opts.x !== undefined ? opts.x : (L.cx + (lane - 1.5) * L.laneW), y = L.padY;
    if (kind === 'miss') {
      this.miss++; this.judged++;
      if (this.combo >= 10) {
        this._pop(this.hud.banner, 'COMBO BREAK', 'bad');
        haptics.miss();
      }
      this.combo = 0; this.missFlash = 1; this.shake = Math.max(this.shake, 0.5);
      this._setFever(false);
      this._setHyper(false);
      this.multIdx = 0;
      const missTxt = opts.early ? 'EARLY' : opts.late ? 'LATE' : 'MISS';
      this._pop(this.hud.judge, missTxt, 'miss');
      this._updateCombo();
      return;
    }
    const perfect = kind === 'perfect';
    const isRelease = Boolean(opts.isHoldRelease || opts.isHoldClear);
    perfect ? this.perfect++ : this.good++;
    this.judged++;
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    const { mult } = this._multInfo();
    const basePts = isRelease
      ? (perfect ? 450 : (opts.isOuterGood ? 150 : 280))
      : (perfect ? 300 : 120);
    this.score += basePts * mult;
    this.flash[lane] = isRelease ? 1.35 : (perfect ? 1.15 : 0.72);
    this.pressVel[lane] += isRelease ? 9.5 : (perfect ? 7.5 : 4.0);
    this._ripple(x, y, isRelease ? 1.45 : (perfect ? 1.15 : 0.70), this.laneCol[lane]);
    this._burst(x, y, lane, isRelease ? 1.38 : (perfect ? 1.15 : 0.70));
    this.caKick = Math.max(this.caKick, isRelease ? 0.78 : (perfect ? 0.65 : 0.35));
    const judgeTxt = opts.isHoldStart
      ? 'HOLD'
      : (opts.releaseLabel || (perfect ? 'PERFECT' : 'GREAT'));
    this._pop(this.hud.judge, judgeTxt, perfect ? 'perfect' : 'good');
    this.audio.blip(isRelease ? 1560 : (perfect ? 1320 : 990), isRelease ? 0.08 : 0.05, 0.038);
    this.audio.thump(isRelease ? 0.12 : (perfect ? 0.095 : 0.065), isRelease ? 168 : (perfect ? 140 : 112), 44);

    // Multiplier tier upgrades (×2 -> ×3 -> ×4 FEVER -> ⚡ ×8 HYPERDRIVE!) & milestone haptics
    const tieredUp = this._checkTierUp();
    const isBigMilestone = this.combo > 0 && this.combo % 50 === 0 && !tieredUp;
    if (!tieredUp) {
      if (isBigMilestone) {
        haptics.milestone();
      } else if (isRelease) {
        haptics.holdClear();
      } else if (this.combo > 0 && this.combo % 10 === 0) {
        haptics.combo();
      } else if (opts.isHoldStart) {
        haptics.holdStart();
      } else {
        perfect ? haptics.perfect() : haptics.great();
      }
    }

    if (isBigMilestone) {
      this._pop(this.hud.banner, `${this.combo} COMBO`, 'milestone');
      this._ripple(L.cx, L.H * 0.45, 1.8, new THREE.Vector3(1, 0.7, 1));
      this.zoomKick = 1; this.shake = 0.65;
      for (let i = 0; i < 4; i++) this._burst(L.cx + (i - 1.5) * L.laneW, L.padY, i, 0.8);
    }
    this._updateCombo();
  }

  _holdSparkle(lane, xOverride = null) {
    const L = this.L;
    const x = xOverride !== null ? xOverride : (L.cx + (lane - 1.5) * L.laneW), y = L.padY;
    const c = this.laneCol[lane];
    const cAlt = this.laneCol[(lane + 1) % 4];
    const white = new THREE.Vector3(1, 1, 1);
    // Fountain of blazing diamond sparkles, prism shards & rising plasma embers right out of the held pad!
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.45;
      const sp = 170 + Math.random() * 410;
      const roll = Math.random();
      const type = roll < 0.52 ? 0 : roll < 0.82 ? 3 : 1;
      const col = roll < 0.36 ? white : roll < 0.80 ? c : cAlt;
      const sz = type === 0 ? (15 + Math.random() * 19) : (10 + Math.random() * 12);
      this._spawn(
        x + (Math.random() - 0.5) * L.padR * 0.9,
        y + (Math.random() - 0.5) * L.padR * 0.4,
        Math.cos(a) * sp,
        Math.sin(a) * sp - 110,
        col, sz, 0.92, type, 280, 1.65 + Math.random() * 0.65,
      );
    }
  }

  _multInfo() {
    let idx = 0;
    for (let i = MULT_TIERS.length - 1; i >= 0; i--) {
      if (this.combo >= MULT_TIERS[i].min) { idx = i; break; }
    }
    const cur = MULT_TIERS[idx];
    const next = MULT_TIERS[idx + 1] || null;
    const progress = next
      ? clamp((this.combo - cur.min) / Math.max(1, next.min - cur.min), 0, 1)
      : 1;
    return { idx, ...cur, next, progress };
  }

  _checkTierUp() {
    const info = this._multInfo();
    if (info.idx <= this.multIdx) return false;
    this.multIdx = info.idx;
    const L = this.L;

    if (info.mult >= 8) {
      this._setFever(true);
      this._setHyper(true);
      haptics.milestone();
      return true;
    }
    if (info.mult >= 4) {
      this._setFever(true);
      haptics.fever();
      return true;
    }
    // ×2 GROOVE or ×3 BLAZE punchy celebration!
    this._pop(this.hud.banner, `×${info.mult} ${info.tag}`, 'milestone');
    this._ripple(L.cx, L.H * 0.52, info.mult === 3 ? 1.55 : 1.15, info.mult === 3 ? new THREE.Vector3(0.75, 0.45, 1) : new THREE.Vector3(0.22, 0.9, 1));
    this.zoomKick = Math.max(this.zoomKick, 0.55);
    this.audio.blip(info.mult === 3 ? 1568 : 1175, 0.09, 0.048, 'triangle');
    haptics.combo();
    return true;
  }

  _setFever(on) {
    if (on === this.feverOn) return;
    this.feverOn = on;
    this.onUiPatch({ fever: on });
    if (on && !this.hyperOn) {
      this._pop(this.hud.banner, 'FEVER ×4', 'fever');
      this._ripple(this.L.cx, this.L.H * 0.5, 2.0, new THREE.Vector3(1.0, 0.35, 0.85));
      this.audio.blip(1318, 0.08, 0.045, 'triangle');
      setTimeout(() => this.audio.blip(1760, 0.11, 0.05, 'triangle'), 75);
      this.zoomKick = 1;
    }
  }

  _setHyper(on) {
    if (on === this.hyperOn) return;
    this.hyperOn = on;
    this.onUiPatch({ hyper: on });
    if (on) {
      const L = this.L;
      this._pop(this.hud.banner, '⚡ HYPERDRIVE ×8', 'hyper');
      this._ripple(L.cx, L.H * 0.46, 2.6, new THREE.Vector3(1.0, 0.28, 0.82));
      this._ripple(L.cx, L.padY, 2.2, new THREE.Vector3(0.24, 0.92, 1.0));
      for (let i = 0; i < 4; i++) this._burst(L.cx + (i - 1.5) * L.laneW, L.padY, i, 1.25);
      this.zoomKick = 1.35;
      this.shake = Math.max(this.shake, 0.85);
      this.caKick = Math.max(this.caKick, 1.15);
      // Celebratory 4-note K-Pop synth arpeggio fanfare!
      [1046.5, 1318.5, 1568.0, 2093.0].forEach((hz, k) => {
        setTimeout(() => this.audio.blip(hz, 0.10, 0.05, 'triangle'), k * 58);
      });
    }
  }

  _updateCombo() {
    const c = this.hud.combo;
    if (c) {
      if (this.combo >= 3) {
        c.classList.add('show');
        if (this.hud.comboNum) this.hud.comboNum.textContent = this.combo;
        c.classList.remove('kt-bump');
        requestAnimationFrame(() => c.classList.add('kt-bump'));
      } else c.classList.remove('show');
    }
    const info = this._multInfo();
    const m = this.hud.mult;
    if (m) {
      const prevTier = m.dataset.tier || '';
      m.dataset.tier = info.cls;
      m.className = `kt-mult ${info.cls}`;
      if (this.hud.multVal) this.hud.multVal.textContent = info.mult >= 8 ? '⚡×8' : `×${info.mult}`;
      if (this.hud.multTag) this.hud.multTag.textContent = info.tag || `NEXT ×${info.next?.mult || 2}`;
      if (this.hud.multFill) this.hud.multFill.style.transform = `scaleX(${info.progress.toFixed(3)})`;
      if (prevTier && prevTier !== info.cls && info.mult > 1) {
        m.classList.remove('kt-pop');
        requestAnimationFrame(() => m.classList.add('kt-pop'));
      }
    }
  }

  _ripple(x, y, strength, col) {
    const i = this.ripNext++ % 8;
    this.ripples[i].set(x, y, this.time, strength);
    this.ripCols[i].copy(col);
  }

  _spawn(x, y, vx, vy, col, size, life, type, grav = 540, decay = 1.35) {
    const i = this.pNext++ % MAX_PARTICLES;
    if (i + 1 > this.pActiveMax) this.pActiveMax = i + 1;
    this.pPos[i * 3] = x; this.pPos[i * 3 + 1] = y;
    this.pVel[i * 2] = vx; this.pVel[i * 2 + 1] = vy;
    this.pCol[i * 3] = col.x; this.pCol[i * 3 + 1] = col.y; this.pCol[i * 3 + 2] = col.z;
    this.pSize[i] = size; this.pLife[i] = life; this.pType[i] = type;
    this.pSeed[i] = Math.random();
    this.pGrav[i] = grav; this.pDecay[i] = decay;
    this._pSpawnDirty = true;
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

    if (this.watchMode) {
      if (this.ready && !this.paused && !this.finished) {
        const relT = t - (this.offset || 0);
        if (this.video && relT >= 0) {
          if (this.video.paused) this.video.play().catch(() => {});
          if (Math.abs(this.video.currentTime - t) > 0.22 && this.time - (this._lastVidSeek || 0) > 1.2) {
            this._lastVidSeek = this.time;
            try { this.video.currentTime = t; } catch {}
          }
        }
        if (t >= this.end) this._finish();
      }

      const kW = 1 - Math.exp(-dt * 8);
      this.dim += (((this.finished) ? 0.55 : (this.paused ? 0.22 : 0)) - this.dim) * kW;
      const curT = clamp(Math.max(0, t), 0, this.end);
      const progW = clamp(curT / Math.max(0.1, this.end), 0, 1);

      u.uBeat.value = 0;
      u.uCA.value = 0;
      u.uFever.value = 0;
      u.uHyper.value = 0;
      u.uZoom.value = 1.0;
      u.uMiss.value = 0;
      u.uShake.value = 0;
      u.uDim.value = this.dim;
      u.uHw.value = 0;
      u.uHasRip.value = 0;
      this.copyMat.uniforms.uBloom.value = 0.0;
      this.glassGeo.instanceCount = 0;
      this.holdGeo.setDrawRange(0, 0);
      this.partGeo.setDrawRange(0, 0);

      const fmtT = (sec) => {
        const s = Math.max(0, Math.floor(sec));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      };
      if (this.hud.watchTime) this.hud.watchTime.textContent = fmtT(curT);
      if (this.hud.watchDur) this.hud.watchDur.textContent = fmtT(this.end);
      if (this.hud.watchScrub && !this._scrubbing) this.hud.watchScrub.value = String(curT.toFixed(2));
      if (this.hud.progFill) this.hud.progFill.style.transform = `scaleX(${progW})`;

      this._render();
      return;
    }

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
        if (Math.abs(this.video.currentTime - t) > 0.35 && this.time - (this._lastVidSeek || 0) > 1.5) {
          this._lastVidSeek = this.time;
          try { this.video.currentTime = t; } catch {}
        }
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
      // Update active Snake Hold trails: per-pointer tracking, continuous sparkles, score ticks & late release auto-resolve!
      const lateReleaseLimit = this.diff.good * 1.35;
      for (let i = this.noteHead; i < this.notes.length; i++) {
        const n = this.notes[i];
        if (n.time > t + 0.1) break;
        if (!n.holding) continue;

        const curLane = this._holdLaneAt(n, t);
        n.curLane = curLane;
        const padLane = clamp(Math.round(curLane), 0, 3);
        const curX = this._laneXAtPad(curLane);

        // Bot smoothly traces its bound virtual pointer along the snake curve and releases on beat!
        if (this.bot && n.boundPointerId !== null && n.boundPointerId <= -100) {
          const bPtr = this.pointers.get(n.boundPointerId);
          if (bPtr) { bPtr.x = curX; bPtr.y = L.padY; }
          if (t >= n.endTime) {
            this._releasePointer(n.boundPointerId, curX, L.padY, false);
            continue;
          }
        }

        const ptr = n.boundPointerId !== null ? this.pointers.get(n.boundPointerId) : null;
        if (!ptr) {
          this._dropHold(n, 'early');
          continue;
        }

        // Verify bound pointerId stays within the snake trail's horizontal tracking tolerance (non-keyboard touch/mouse)
        if (!ptr.isKey && !this._isWithinSnakeTrack(n, t, ptr.x, ptr.y)) {
          this._dropHold(n, 'drift');
          continue;
        }

        // Auto-resolve if player holds past the late release timing window without lifting!
        if (t > n.endTime + lateReleaseLimit) {
          const tailLane = this._holdLaneAt(n, n.endTime);
          const tailPad = clamp(Math.round(tailLane), 0, 3);
          const tailX = this._laneXAtPad(tailLane);
          this._unbindHold(n);
          n.done = true;
          n.hit = -1;
          n.hitAt = this.time;
          n.releaseGrade = 'late';
          this._judge(tailPad, 'miss', { late: true, x: tailX });
          continue;
        }

        // Sustaining cleanly along the snake curve — preserve all existing active hold effects!
        this.flash[padLane] = Math.max(this.flash[padLane], 0.82);
        this.press[padLane] = Math.max(this.press[padLane], 0.92);
        if (this.time >= n.nextSpark) {
          n.nextSpark = this.time + 0.052;
          this._holdSparkle(n.lane, curX);
        }
        if (t >= n.nextTick && t < n.endTime - 0.05) {
          n.nextTick += 0.15;
          this.combo++;
          this.maxCombo = Math.max(this.maxCombo, this.combo);
          const { mult } = this._multInfo();
          this.score += 80 * mult;
          this.caKick = Math.max(this.caKick, 0.24);
          this.audio.blip(780 + padLane * 110, 0.03, 0.018, 'triangle');
          this.audio.thump(0.048, 96, 42);
          haptics.holdTick();
          this._spawn(curX, L.padY, 0, 0, this.laneCol[n.lane], L.padR * 1.45, 0.65, 2, 0, 3.2);
          this._checkTierUp();
          this._updateCombo();
        }
      }

      while (this.noteHead < this.notes.length) {
        const n = this.notes[this.noteHead];
        if (n.holding) break; // Keep active hold inside scan window until released or auto-resolved!
        if (!n.done && t - n.time > this.diff.good) {
          n.done = true; n.hit = -1; n.hitAt = this.time; this._judge(n.lane, 'miss');
        }
        if (n.done) this.noteHead++;
        else break;
      }
      if (this.bot) {
        for (let i = this.noteHead; i < this.notes.length; i++) {
          const n = this.notes[i];
          if (n.time > t) break;
          if (!n.done && !n.holding) {
            const bPid = --this._botPidSeq;
            const bx = this._laneXAtPad(n.lane);
            this.pointers.set(bPid, { pointerId: bPid, x: bx, y: L.padY, lane: n.lane, boundNote: null, isKey: false });
            this._press(n.lane, bPid, bx, L.padY);
            if (n.dur <= 0) {
              const tid = setTimeout(() => {
                this._botTimers.delete(tid);
                this._releasePointer(bPid, bx, L.padY, false);
              }, 80);
              this._botTimers.add(tid);
            }
          }
        }
      }
      if (this.shortMode && !this._fadedOut && t >= this.end - 2.2) {
        this._fadedOut = true;
        this.audio.fadeOut(2.2);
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
    this.hyper += ((this.hyperOn ? 1 : 0) - this.hyper) * k;
    this.dim += (((this.paused || this.finished) ? 1 : 0) - this.dim) * k;
    const prog = clamp((t - (this.offset || 0)) / (this.end - (this.offset || 0)), 0, 1);
    u.uBeat.value = this.beatPulse; u.uCA.value = this.caKick + this.fever * 0.04 + this.hyper * 0.06; u.uFever.value = this.fever; u.uHyper.value = this.hyper;
    u.uZoom.value = 1.02 + prog * 0.05 + 0.03 * Math.sin(this.time * 0.11) * 0.3 + this.zoomKick * 0.025 + this.beatPulse * (0.006 + this.hyper * 0.006);
    this.copyMat.uniforms.uBloom.value = 0.44 + this.hyper * 0.05;
    u.uMiss.value = this.missFlash; u.uShake.value = this.shake; u.uDim.value = this.dim;
    u.uHw.value = 1 - this.dim * 0.7;

    let gi = 4;
    let hi = 0; // Active Hold Ribbon quad vertex count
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
        const activeLane = n.holding ? this._holdLaneAt(n, t) : n.lane;
        if (n.holding) this.glowLane[clamp(Math.round(activeLane), 0, 3)] = 1.0;

        const c = this.laneCol[n.lane];

        // Render Perspective Liquid Glass Hold Ribbon + glowing tail orb (exact existing shader & visual style!)
        if (n.dur > 0 && hi < MAX_HOLDS_ON_SCREEN * HOLD_VERTS_PER) {
          const uHead = n.holding ? 1.0 : clamp(uu, 0.0, 1.15);
          const uTail = clamp(1 - (n.endTime - t) / lead, 0.0, 1.02);
          if (uHead > uTail + 0.005) {
            const ribAlpha = alpha * smooth(0.0, 0.09, uHead) * (n.hit === -1 ? 0.42 : 1.0);
            const activeF = n.holding ? 1.0 : 0.0;
            const heldProg = n.holding ? clamp((t - n.time) / Math.max(0.1, n.dur), 0, 1) : 0;
            hi = this._writeHoldRibbon(hi, n, t, lead, uHead, uTail, c, activeF, ribAlpha, heldProg);
          }
          // Glowing crystal tail orb gliding along the tail lane (release beat target!)
          if (uTail > 0.01 && uTail < 1.08 && gi < 4 + MAX_NOTES_ON_SCREEN - 1) {
            const tailLane = this._holdLaneAt(n, n.endTime);
            const pt = this._notePos(tailLane, uTail);
            const ta = alpha * smooth(0.0, 0.08, uTail) * (n.hit === -1 ? 0.45 : 0.92);
            this._setGlass(gi++, pt.x, pt.y, L.padR * 0.46 * pt.s, c, n.holding ? 0.55 : 0.0, n.holding ? 1.0 : 0.55, 0, 1, ta);
          }
        }

        const p = this._notePos(activeLane, n.holding ? 1.0 : uu);
        alpha *= smooth(0.0, 0.10, n.holding ? 1.0 : uu);
        const headR = n.holding ? L.padR * (0.86 + 0.07 * Math.sin(this.time * 28)) : L.padR * (n.dur > 0 ? 0.78 : 0.72) * p.s;
        this._setGlass(
          gi++, p.x, p.y, headR, c,
          n.holding ? 1.05 : 0,
          n.holding ? 1.15 : (n.dur > 0 ? 0.92 : 0.65),
          n.holding ? 0.25 : -0.32 * Math.min(p.f, 1),
          1, alpha * (n.hit === -1 ? 0.55 : 1),
        );
      }
    }
    this.holdGeo.setDrawRange(0, hi);
    if (hi > 0) {
      const ha = this.holdGeo.attributes;
      ha.position.needsUpdate = ha.aUv.needsUpdate = ha.aColor.needsUpdate = ha.aState.needsUpdate = true;
    }
    for (let i = 0; i < 4; i++) {
      const x = L.cx + (i - 1.5) * L.laneW;
      const pr = clamp(this.press[i], -0.4, 1.4);
      this._setGlass(i, x, L.padY + pr * 3, L.padR * (1 + 0.035 * this.beatPulse), this.laneCol[i], clamp(pr, 0, 1.2) * 0.85 + this.flash[i] * 0.65, this.glowLane[i] + this.beatPulse * 0.18, pr, 0, 1 - this.dim * 0.45);
    }
    this.glassGeo.instanceCount = gi;
    this.gCenter.needsUpdate = this.gRadius.needsUpdate = this.gTint.needsUpdate = this.gParams.needsUpdate = this.gAlpha.needsUpdate = true;

    let hasRip = 0;
    for (let i = 0; i < 8; i++) {
      const r = this.ripples[i];
      if (r.w > 0 && this.time - r.z >= 0 && this.time - r.z <= 1.8) { hasRip = 1; break; }
    }
    u.uHasRip.value = hasRip;

    const drag = Math.exp(-dt * 2.0);
    let hiAlive = 0;
    for (let i = 0; i < this.pActiveMax; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pVel[i * 2] *= drag;
      this.pVel[i * 2 + 1] = this.pVel[i * 2 + 1] * drag + this.pGrav[i] * dt;
      this.pPos[i * 3] += this.pVel[i * 2] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 2 + 1] * dt;
      this.pLife[i] -= dt * this.pDecay[i];
      if (this.pType[i] > 1.5 && this.pType[i] < 2.5) this.pSize[i] += dt * 310;
      if (this.pLife[i] <= 0) {
        this.pLife[i] = 0;
      } else {
        hiAlive = i + 1;
      }
    }
    this.pActiveMax = hiAlive;
    this.partGeo.setDrawRange(0, hiAlive);
    if (hiAlive > 0 || this._pSpawnDirty) {
      const pa = this.partGeo.attributes;
      pa.position.needsUpdate = pa.aSize.needsUpdate = pa.aLife.needsUpdate = true;
      if (this._pSpawnDirty) {
        pa.aColor.needsUpdate = pa.aType.needsUpdate = pa.aSeed.needsUpdate = true;
        this._pSpawnDirty = false;
      }
    }

    this.shownScore += (this.score - this.shownScore) * (1 - Math.exp(-dt * 12));
    if (this.hud.score) this.hud.score.textContent = String(Math.round(this.shownScore)).padStart(7, '0');
    const accv = this.judged ? ((this.perfect + this.good * 0.6) / this.judged) * 100 : 100;
    if (this.hud.acc) this.hud.acc.textContent = `${accv.toFixed(1)}%`;
    if (this.hud.progFill) this.hud.progFill.style.transform = `scaleX(${prog})`;

    this._render();
  }

  _writeHoldRibbon(vIdx, n, t, lead, uHead, uTail, c, active, alpha, heldProg) {
    const L = this.L;
    const widthMul = active > 0.5 ? 0.52 : 0.42;
    const tHead = n.holding ? Math.max(t, n.time) : n.time;
    const tTail = Math.min(n.endTime, t + lead);
    const pushVert = (x, y, u, v) => {
      this.hPos[vIdx * 3] = x; this.hPos[vIdx * 3 + 1] = y; this.hPos[vIdx * 3 + 2] = 0;
      this.hUv[vIdx * 2] = u; this.hUv[vIdx * 2 + 1] = v;
      this.hCol[vIdx * 3] = c.x; this.hCol[vIdx * 3 + 1] = c.y; this.hCol[vIdx * 3 + 2] = c.z;
      this.hState[vIdx * 3] = active; this.hState[vIdx * 3 + 1] = alpha; this.hState[vIdx * 3 + 2] = heldProg;
      vIdx++;
    };
    for (let s = 0; s < HOLD_SEGS; s++) {
      const f0 = s / HOLD_SEGS;
      const f1 = (s + 1) / HOLD_SEGS;
      const u0 = uHead + (uTail - uHead) * f0;
      const u1 = uHead + (uTail - uHead) * f1;
      const l0 = this._holdLaneAt(n, tHead + (tTail - tHead) * f0);
      const l1 = this._holdLaneAt(n, tHead + (tTail - tHead) * f1);
      const p0 = this._notePos(l0, u0);
      const p1 = this._notePos(l1, u1);
      const hw0 = L.padR * widthMul * p0.s;
      const hw1 = L.padR * widthMul * p1.s;
      pushVert(p0.x - hw0, p0.y, 0, f0);
      pushVert(p0.x + hw0, p0.y, 1, f0);
      pushVert(p1.x + hw1, p1.y, 1, f1);
      pushVert(p0.x - hw0, p0.y, 0, f0);
      pushVert(p1.x + hw1, p1.y, 1, f1);
      pushVert(p1.x - hw1, p1.y, 0, f1);
    }
    return vIdx;
  }

  _setGlass(i, x, y, r, c, press, glow, squash, kind, alpha) {
    this.gCenter.array[i * 2] = x; this.gCenter.array[i * 2 + 1] = y;
    this.gRadius.array[i] = r;
    this.gTint.array[i * 3] = c.x; this.gTint.array[i * 3 + 1] = c.y; this.gTint.array[i * 3 + 2] = c.z;
    this.gParams.array[i * 4] = press; this.gParams.array[i * 4 + 1] = glow; this.gParams.array[i * 4 + 2] = squash; this.gParams.array[i * 4 + 3] = kind;
    this.gAlpha.array[i] = alpha;
  }

  _render() {
    if (this._videoTex && this.video && this.video.readyState >= 2) {
      this._videoTex.needsUpdate = true;
    }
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
    if (this.watchMode) {
      this.video?.pause();
      this.audio.stop();
      this.onUiPatch({ finished: true, paused: false, results: null });
      return;
    }
    if (this.shortMode || this.quick) {
      this.video?.pause();
      this.audio.stop();
    }
    const total = Math.max(1, this.judged);
    const acc = ((this.perfect + this.good * 0.6) / total) * 100;
    const grade = acc >= 97 ? 'S+' : acc >= 93 ? 'S' : acc >= 85 ? 'A' : acc >= 75 ? 'B' : acc >= 60 ? 'C' : 'D';
    this.hud.combo?.classList.remove('show');
    const scoreDiffKey = this.shortMode ? `${this.diffKey}_short` : this.diffKey;
    const saved = recordScore(this.station.id, scoreDiffKey, {
      score: this.score,
      acc,
      grade,
      maxCombo: this.maxCombo,
      miss: this.miss,
    });
    const results = {
      stationId: this.station.id,
      diffKey: this.diffKey,
      diffLabel: `${this.diff.label}${this.shortMode ? ' · SHORT' : ''}`,
      shortMode: this.shortMode,
      score: this.score, perfect: this.perfect, good: this.good, miss: this.miss, maxCombo: this.maxCombo, grade,
      acc: +acc.toFixed(1),
      fullCombo: this.miss === 0,
      song: `${this.station.title} · ${this.station.artist}`,
      accText: `${acc.toFixed(1)}% ACCURACY`,
      isNewBest: saved.isNewBest,
      best: saved.best,
    };
    this.onScoreSaved?.(saved, results);
    this.onUiPatch({ finished: true, results });
    for (let i = 0; i < 4; i++) this._burst(this.L.cx + (i - 1.5) * this.L.laneW, this.L.H * 0.4, i, 1.2);
    this._ripple(this.L.cx, this.L.H * 0.4, 2, new THREE.Vector3(1, 0.8, 1));
    window.__results = results;
  }
}

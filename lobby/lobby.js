// K-Tap Continuous 3D Boulevard Camera Controller
// Physically dollies/trucks a 3D PerspectiveCamera smoothly along ONE unbroken 86-unit 3D night world:
//   Stop 0 (X = -16.5): STRAY KIDS · SYDNEY (Circular Quay Vivid Sydney placeholder stage!)
//   Stop 1 (X =   0.0): 3D Neon "K ✦ T A P" Sculpture floating over the midnight neon plaza [DEFAULT]
//   Stop 2 (X = +16.5): LISA · BANGKOK (foreground Lisa + live puddle mirror in front of Yaowarat & Wat Arun)
//   Stop 3 (X = +33.0): JENNIE · GANGNAM (foreground Jennie + live puddle mirror in front of COEX & Lotte Tower)
import * as THREE from 'three';
import { STATIONS } from '../data/songs.js';
import { buildContinuousWorld, WORLD_STOPS_X } from './world3d.js';

const CAM_Z = 6.4;
const CAM_FOV = 44;

export class KTapLobby {
  constructor({ R, audio }) {
    this.R = R;
    this.audio = audio;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05030c);
    this.camera = new THREE.PerspectiveCamera(CAM_FOV, R.width / R.height, 0.1, 140);

    const byId = (id) => STATIONS.find((s) => s.id === id) || null;
    this.stops = [
      { id: 'kylie',     kind: 'artist', station: byId('kylie'),     x: WORLD_STOPS_X[0], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'straykids', kind: 'artist', station: byId('straykids'), x: WORLD_STOPS_X[1], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'home',      kind: 'home',   station: null,              x: WORLD_STOPS_X[2], bloom: { strength: 0.34, radius: 0.42, threshold: 0.94 }, exposure: 1.00 },
      { id: 'lisa',      kind: 'artist', station: byId('lisa'),      x: WORLD_STOPS_X[3], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'jennie',    kind: 'artist', station: byId('jennie'),    x: WORLD_STOPS_X[4], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'claudia',   kind: 'artist', station: byId('claudia'),   x: WORLD_STOPS_X[5], bloom: { strength: 0.30, radius: 0.44, threshold: 0.95 }, exposure: 1.00 },
      { id: 'claudia2',    kind: 'artist', station: byId('claudia2'),    x: WORLD_STOPS_X[6],  bloom: { strength: 0.30, radius: 0.44, threshold: 0.95 }, exposure: 1.00 },
      { id: 'katseye',     kind: 'artist', station: byId('katseye'),     x: WORLD_STOPS_X[7],  bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'babymonster', kind: 'artist', station: byId('babymonster'), x: WORLD_STOPS_X[8],  bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'blackpink',   kind: 'artist', station: byId('blackpink'),   x: WORLD_STOPS_X[9],  bloom: { strength: 0.30, radius: 0.44, threshold: 0.95 }, exposure: 1.00 },
      { id: 'britney',     kind: 'artist', station: byId('britney'),     x: WORLD_STOPS_X[10], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'taylor',      kind: 'artist', station: byId('taylor'),      x: WORLD_STOPS_X[11], bloom: { strength: 0.28, radius: 0.44, threshold: 0.96 }, exposure: 1.00 },
      { id: 'claudia3',    kind: 'artist', station: byId('claudia3'),    x: WORLD_STOPS_X[12], bloom: { strength: 0.30, radius: 0.44, threshold: 0.95 }, exposure: 1.00 },
    ];

    this.targetIdx = 2; // Default to K ✦ T A P Plaza (index 2, X = 0.0)
    this.curX = 0;
    this.targetX = 0;
    this.dragX = 0;
    this.velX = 0;
    this.tiltX = 0;
    this.tiltY = 0;
    this.time = 0;
  }

  async init(onProgress) {
    onProgress?.(0.08, 'IGNITING 3D WORLD');
    this.world = await buildContinuousWorld(onProgress);
    this.scene.add(this.world.root);
    onProgress?.(1.0, 'READY');

    const reqStop = new URLSearchParams(location.search).get('stop');
    const found = reqStop ? this.stops.findIndex((s) => s.id === reqStop) : -1;
    const startIdx = found >= 0 ? found : 2; // Open on K-TAP Home Plaza by default
    this.snapTo(startIdx);
  }

  snapTo(idx) {
    idx = Math.max(0, Math.min(this.stops.length - 1, idx));
    this.targetIdx = idx;
    this.targetX = this.stops[idx].x;
    this.curX = this.targetX;
    this.dragX = 0;
    this.velX = 0;
    const st = this.stops[idx];
    this.R.bloom.strength = st.bloom.strength;
    this.R.bloom.radius = st.bloom.radius;
    this.R.bloom.threshold = st.bloom.threshold;
    this.R.renderer.toneMappingExposure = st.exposure;
  }

  goTo(idx) {
    // Seamless 360° loop around all 7 boulevard stops (Kylie <-> Claudia Sector 02 wraps smoothly!)
    const n = this.stops.length;
    const step = WORLD_STOPS_X[1] - WORLD_STOPS_X[0];
    const next = ((idx % n) + n) % n;
    if (next === this.targetIdx && idx === this.targetIdx) return;
    // Shortest signed step delta around the 7-stop ring so Kylie (-1) glides smoothly left into Claudia 2!
    let delta = next - this.targetIdx;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    if (delta === 0) return;
    this.audio.whoosh(0.06);
    this.targetIdx = next;
    this.targetX += delta * step;
  }

  goToId(id) {
    const idx = this.stops.findIndex((s) => s.id === id);
    if (idx >= 0) this.goTo(idx);
  }

  // Live 1:1 finger drag dollies the 3D camera seamlessly in either direction around the 360° boulevard!
  setDrag(normX) {
    const step = WORLD_STOPS_X[1] - WORLD_STOPS_X[0];
    this.dragX = normX * step;
  }

  setTilt(nx, ny) {
    this.tiltX = Math.max(-1, Math.min(1, nx));
    this.tiltY = Math.max(-1, Math.min(1, ny));
  }

  // Inspection helper: jump directly to any continuous world position (e.g. 0.5 = mid-dolly K-TAP -> Bangkok!)
  setWorldFraction(frac) {
    const step = WORLD_STOPS_X[1] - WORLD_STOPS_X[0];
    this.curX = frac * step;
    this.targetX = this.curX;
    this.dragX = 0;
  }

  get currentStop() {
    return this.stops[this.targetIdx];
  }

  frame(dt) {
    this.time += dt;
    const desiredX = this.targetX + this.dragX;
    const prevX = this.curX;
    const k = 1 - Math.exp(-dt * (this.dragX !== 0 ? 18 : 6.8));
    this.curX += (desiredX - this.curX) * k;
    this.velX = (this.curX - prevX) / Math.max(dt, 0.001);

    // Smoothly blend bloom & exposure
    const st = this.stops[this.targetIdx];
    const pk = 1 - Math.exp(-dt * 6);
    this.R.bloom.strength += (st.bloom.strength - this.R.bloom.strength) * pk;
    this.R.bloom.radius += (st.bloom.radius - this.R.bloom.radius) * pk;
    this.R.bloom.threshold += (st.bloom.threshold - this.R.bloom.threshold) * pk;
    this.R.renderer.toneMappingExposure += (st.exposure - this.R.renderer.toneMappingExposure) * pk;

    // Cinematic 3D tracking camera: subtle breathing + slight pull-back & lead-look during lateral dolly!
    const speedNorm = Math.min(1, Math.abs(this.velX) / 28);
    const swayX = Math.sin(this.time * 0.52) * 0.16 + this.tiltX * 0.42;
    const swayY = Math.cos(this.time * 0.68) * 0.06 + this.tiltY * 0.16;
    const camX = this.curX + swayX;
    const camZ = CAM_Z + speedNorm * 0.85;

    this.camera.position.set(camX, swayY, camZ);
    this.camera.aspect = this.R.width / Math.max(1, this.R.height);
    this.camera.fov = CAM_FOV;
    this.camera.updateProjectionMatrix();

    // Subtle look-ahead into the direction of motion so the 3D dolly feels alive and fluid!
    const lookLeadX = Math.max(-1.2, Math.min(1.2, this.velX * 0.045));
    this.camera.lookAt(this.curX + lookLeadX, swayY * 0.35, -8.5);

    this.world?.update(this.time, dt, { dpr: this.R.dpr, camX });
    this.R.render(this.scene, this.camera);
  }
}

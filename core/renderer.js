// K-Tap shared renderer: one WebGL2 context (preserveDrawingBuffer: true so genuine Glisse
// data-glisse-backdrop lenses sample the live 60fps Three.js canvas directly in Safari & Chrome!),
// smart pixel-budget DPR scaling (full Retina 2x on iPhone, crisp 60fps-locked budget on huge desktop monitors!),
// HDR half-float composer, bloom, single ACES tone-map owner.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY = (() => {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'low' || q === 'high') return q;
  const mobile = /iPhone|iPad|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
  return mobile ? 'mobile' : 'high';
})();

// Cap total WebGL drawing-buffer pixels to ~1.55M so iPhone portrait (393x852 @ 2x = 1.34M px) stays full
// Retina 2x while wide Retina desktop monitors don't bottleneck Glisse's per-frame texImage2D + mipmap copy!
const MAX_BUFFER_PIXELS = QUALITY === 'low' ? 900_000 : 1_550_000;

export function createRenderer(canvas, opts = {}) {
  const maxDpr = opts.maxDpr ?? (QUALITY === 'low' ? 1.25 : 2);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true, // Required so Glisse createOpticLens reads live frames on Safari WebKit!
    powerPreference: 'high-performance',
    stencil: false,
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  renderer.info.autoReset = false;

  // Measure the full-bleed 100lvh canvas rect so WebGL renders all the way under the iOS bottom nav bar & home indicator!
  const size = () => {
    const r = canvas.getBoundingClientRect();
    const cw = Math.round(r.width || canvas.clientWidth || innerWidth);
    const ch = Math.round(Math.max(r.height || 0, canvas.clientHeight || 0, innerHeight));
    return [Math.max(1, cw), Math.max(1, ch)];
  };
  const computeDpr = (cw, ch) => {
    const raw = Math.min(devicePixelRatio || 1, maxDpr);
    const budget = Math.sqrt(MAX_BUFFER_PIXELS / Math.max(1, cw * ch));
    return Math.max(1, Math.min(raw, budget));
  };

  let [w, h] = size();
  let dpr = computeDpr(w, h);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);

  const rt = new THREE.WebGLRenderTarget(Math.floor(w * dpr), Math.floor(h * dpr), {
    type: THREE.HalfFloatType,
    samples: 0, // Zero MSAA resolve overhead on Retina 2x photo/alpha scenes -> halves mobile GPU tile memory & heat!
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.setSize(w, h);
  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  composer.addPass(renderPass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(Math.max(1, w >> 1), Math.max(1, h >> 1)), 0.85, 0.55, 0.82);
  composer.addPass(bloom);
  const output = new OutputPass();
  composer.addPass(output);

  const api = {
    renderer, composer, bloom, renderPass, output,
    get width() { return w; }, get height() { return h; }, get dpr() { return dpr; },
    resize() {
      [w, h] = size();
      dpr = computeDpr(w, h);
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
      bloom.resolution.set(Math.max(1, w >> 1), Math.max(1, h >> 1));
    },
    render(scene, camera) {
      renderPass.scene = scene;
      renderPass.camera = camera;
      renderer.info.reset();
      composer.render();
    },
  };
  addEventListener('resize', () => api.resize());
  addEventListener('orientationchange', () => setTimeout(() => api.resize(), 120));
  window.visualViewport?.addEventListener('resize', () => api.resize());
  return api;
}

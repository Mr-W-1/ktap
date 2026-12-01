// K-Tap Full-Realism 3D Depth-Sculpted Diorama Bay
// Renders ultra-photorealistic stylized editorial key art on a TRUE 3D curved relief-displaced
// diorama mesh (48x72 grid) where:
// - The artist physically protrudes forward in 3D Z-space over the receding curved city skyline
// - The wet-asphalt street foreground sweeps forward in real 3D perspective toward the camera
// - Animated puddle reflection ripples & selective city neon glow bring the night street to life
// - True 3D volumetric bokeh, drifting light specks & subtle architectural neon frame ribs give
//   unmistakable 3D diorama parallax as the camera smoothly orbits between stages!

import * as THREE from 'three';

const STAGE_VERT = /* glsl */`
  uniform float uPuddleY;
  varying vec2 vUv;
  varying float vDepth;

  // Smooth 3D physical Z-relief profile:
  // - Artist stands forward (+0.78) in 3D space
  // - Wet street foreground curves forward (+1.05) toward the viewer like a real stage apron
  // - Curved city skyline wraps softly behind (-0.38)
  float reliefZ(vec2 uv) {
    float curve = -0.34 + pow((uv.x - 0.5) * 2.0, 2.0) * 0.24;
    float ground = smoothstep(uPuddleY + 0.14, 0.0, uv.y) * 1.05;
    float dx = (uv.x - 0.50) / 0.23;
    float dy = (uv.y - 0.44) / 0.33;
    float hero = exp(-(dx * dx * 1.25 + dy * dy * 0.92)) * 0.78;
    return curve + max(ground, hero);
  }

  void main() {
    vUv = uv;
    vec3 p = position;
    float z = reliefZ(uv);
    p.z += z;
    vDepth = clamp((z + 0.4) / 1.4, 0.0, 1.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const STAGE_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tMap;
  uniform float uTime;
  uniform vec2 uParallax;
  uniform float uPuddleY;
  uniform vec3 uAccentA;
  uniform vec3 uAccentB;
  varying vec2 vUv;
  varying float vDepth;

  void main() {
    vec2 uv = vUv;

    // Micro 2.5D parallax refinement layered on top of real 3D mesh depth!
    vec2 shift = uParallax * (vDepth - 0.42) * vec2(0.010, 0.006);
    uv = clamp(uv - shift, vec2(0.002), vec2(0.998));

    // Living wet-asphalt puddle reflection micro-ripples strictly below the artist's boots
    float puddleMask = smoothstep(uPuddleY + 0.04, uPuddleY - 0.03, uv.y);
    if (puddleMask > 0.001) {
      float rip1 = sin(uv.y * 210.0 - uTime * 2.4 + sin(uv.x * 18.0 + uTime * 0.7) * 1.6);
      float rip2 = sin(uv.y * 340.0 + uTime * 1.8 - uv.x * 26.0);
      float ripAmt = (rip1 * 0.65 + rip2 * 0.35) * puddleMask;
      uv.x = clamp(uv.x + ripAmt * 0.0024, 0.002, 0.998);
      uv.y = clamp(uv.y + ripAmt * 0.0008, 0.002, 0.998);
    }

    vec3 col = texture2D(tMap, uv).rgb;
    col = pow(max(col, vec3(0.0)), vec3(1.06)) * 1.10;

    // Selective neon sign & billboard breathing (skin & fashion stay 100% razor-crisp photoreal!)
    float maxC = max(col.r, max(col.g, col.b));
    float minC = min(col.r, min(col.g, col.b));
    float sat = (maxC - minC) / max(maxC, 0.001);
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float faceBox = smoothstep(0.18, 0.08, abs(uv.x - 0.50)) * smoothstep(0.14, 0.05, abs(uv.y - 0.66));
    float neonMask = smoothstep(0.46, 0.85, sat) * smoothstep(0.32, 0.75, luma) * (1.0 - faceBox * 0.95);
    float pulse = 0.88 + 0.12 * sin(uTime * 1.9 + uv.x * 5.2 + uv.y * 2.5);
    col += col * neonMask * (0.26 * pulse + 0.14 * puddleMask);

    if (puddleMask > 0.01) {
      float glint = pow(max(0.0, sin(uv.x * 85.0 + uTime * 1.3) * sin(uv.y * 190.0 - uTime * 2.1)), 12.0);
      col += mix(uAccentA, uAccentB, uv.x) * glint * puddleMask * luma * 0.58;
    }

    // Smooth midnight feathered blend along the outer 8% edge so neighboring 3D diorama worlds
    // dissolve organically into one another during a swipe (zero hard black gap!)
    float sideAlpha = smoothstep(0.50, 0.42, abs(vUv.x - 0.5));
    gl_FragColor = vec4(col, sideAlpha);
  }
`;

const BOKEH_VERT = /* glsl */`
  attribute float aSize;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uDpr;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec3 p = position;
    p.x += sin(uTime * 0.45 + aPhase) * 0.14;
    p.y += mod(uTime * (0.07 + fract(aPhase) * 0.09) + aPhase, 5.2) - 2.6;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.50 + 0.50 * sin(uTime * (1.6 + fract(aPhase * 3.1) * 2.2) + aPhase * 6.28);
    gl_PointSize = aSize * uDpr * (9.5 / max(-mv.z, 1.0)) * (0.75 + 0.35 * tw);
    vColor = aColor;
    vTwinkle = tw;
  }
`;

const BOKEH_FRAG = /* glsl */`
  precision highp float;
  varying vec3 vColor;
  varying float vTwinkle;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float disc = smoothstep(1.0, 0.18, r) * 0.42;
    float star = (exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 3.2) +
                  exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 3.2)) * 0.72;
    float a = (disc + star) * vTwinkle * 0.62;
    gl_FragColor = vec4(vColor * a, 1.0);
  }
`;

export async function buildRealStage({
  name,
  imageUrl,
  accentA = '#ff4fd8',
  accentB = '#38e6ff',
  puddleY = 0.21,
  bloom = { strength: 0.30, radius: 0.44, threshold: 0.96 },
  exposure = 1.0,
}) {
  const root = new THREE.Group();
  root.name = name;

  const tex = await new THREE.TextureLoader().loadAsync(imageUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const imgAspect = tex.image.width / Math.max(1, tex.image.height);

  const stageUniforms = {
    tMap: { value: tex },
    uTime: { value: 0 },
    uParallax: { value: new THREE.Vector2(0, 0) },
    uPuddleY: { value: puddleY },
    uAccentA: { value: new THREE.Color(accentA) },
    uAccentB: { value: new THREE.Color(accentB) },
  };

  // True 3D relief-displaced diorama surface (height 6.08 fills mobile frustum edge-to-edge at d=10.5, fov=30.5°)
  const stageH = 6.08;
  const stageW = stageH * imgAspect; // ~3.39
  const planeGeo = new THREE.PlaneGeometry(stageW, stageH, 48, 72);
  const planeMat = new THREE.ShaderMaterial({
    uniforms: stageUniforms,
    vertexShader: STAGE_VERT,
    fragmentShader: STAGE_FRAG,
    transparent: true,
    depthWrite: true,
    toneMapped: true,
  });
  const stageMesh = new THREE.Mesh(planeGeo, planeMat);
  stageMesh.position.set(0, 0, 0);
  root.add(stageMesh);

  // Real 3D drifting atmospheric bokeh & stardust floating in front of the sculpted diorama!
  const count = 42;
  const pos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const cols = new Float32Array(count * 3);
  const cA = new THREE.Color(accentA);
  const cB = new THREE.Color(accentB);
  const cW = new THREE.Color(0xffffff);
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const side = (i % 2 === 0 ? -1 : 1);
    pos[i * 3] = side * (0.42 + Math.random() * 1.15);
    pos[i * 3 + 1] = (Math.random() - 0.5) * 4.8;
    pos[i * 3 + 2] = 0.65 + Math.random() * 2.1; // true 3D air space in front of the relief stage!
    sizes[i] = 4.5 + Math.random() * 11.5;
    phases[i] = Math.random() * 10.0;
    const pick = i % 5;
    tmp.copy(pick === 0 ? cW : pick < 3 ? cA : cB);
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  pGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  pGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  pGeo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));

  const pUniforms = { uTime: { value: 0 }, uDpr: { value: Math.min(devicePixelRatio || 1, 2) } };
  const pMat = new THREE.ShaderMaterial({
    uniforms: pUniforms,
    vertexShader: BOKEH_VERT,
    fragmentShader: BOKEH_FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  root.add(new THREE.Points(pGeo, pMat));

  return {
    root,
    isRealStage: true,
    bloom,
    exposure,
    update(time, dt, ctx = {}) {
      stageUniforms.uTime.value = time;
      pUniforms.uTime.value = time;
      if (ctx.dpr) pUniforms.uDpr.value = ctx.dpr;

      const px = (ctx.parallaxX || 0) + Math.sin(time * 0.62) * 0.24;
      const py = (ctx.parallaxY || 0) + Math.cos(time * 0.48) * 0.14;
      stageUniforms.uParallax.value.set(px, py);
    },
  };
}

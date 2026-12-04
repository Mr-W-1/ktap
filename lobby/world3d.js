// K-Tap ONE Continuous Long 3D Panoramic Night World!
// Built as a single unbroken 86-unit-wide 3D neon boulevard spanning 4 stops:
//   X = -16.5 →  STRAY KIDS · SYDNEY (all 8 members + live puddle mirror in front of
//                Vivid Sydney Opera House, Harbour Bridge & rain-slicked Circular Quay!)
//   X =   0.0 →  3D Beveled "K ✦ T A P" Neon Sculpture floating over the midnight neon plaza
//   X = +16.5 →  LISA · BANGKOK (foreground full-realism Lisa + live puddle mirror in front of
//                receding Yaowarat Chinatown neon, Golden Wat Arun & tuk-tuk!)
//   X = +33.0 →  JENNIE · SEOUL GANGNAM (foreground full-realism Jennie + live puddle mirror in front
//                of receding COEX 3D LED Wave Billboard, Gangnam towers & Lotte World Tower!)
// Real 3D depth separation delivers smooth real 3D camera dolly parallax as you swipe!

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const WORLD_STOPS_X = [-33.0, -16.5, 0.0, 16.5, 33.0, 49.5, 66.0, 82.5, 99.0, 115.5, 132.0, 148.5, 165.0];

const URLS = {
  melbourne:     new URL('../assets/scenes/env_melbourne.jpg', import.meta.url).href,
  sydney:        new URL('../assets/scenes/env_sydney.jpg', import.meta.url).href,
  plaza:         new URL('../assets/scenes/env_plaza.jpg', import.meta.url).href,
  bangkok:       new URL('../assets/scenes/env_bangkok.jpg', import.meta.url).href,
  gangnam:       new URL('../assets/scenes/env_gangnam.jpg', import.meta.url).href,
  dystopia1:     new URL('../assets/scenes/env_dystopia_1.jpg', import.meta.url).href,
  dystopia2:     new URL('../assets/scenes/env_dystopia_2.jpg', import.meta.url).href,
  america:       new URL('../assets/scenes/env_america.jpg', import.meta.url).href,
  seoulBm:       new URL('../assets/scenes/env_seoul_bm.jpg', import.meta.url).href,
  seoulBp:       new URL('../assets/scenes/env_seoul_bp.jpg', import.meta.url).href,
  vegas:         new URL('../assets/scenes/env_vegas.jpg', import.meta.url).href,
  sofi:          new URL('../assets/scenes/env_sofi.jpg', import.meta.url).href,
  dystopia3:     new URL('../assets/scenes/env_dystopia_3.jpg', import.meta.url).href,
  kylieFg:       new URL('../assets/scenes/kylie_fg.png', import.meta.url).href,
  straykidsFg:   new URL('../assets/scenes/straykids_fg.png', import.meta.url).href,
  lisaFg:        new URL('../assets/scenes/lisa_fg.png', import.meta.url).href,
  jennieFg:      new URL('../assets/scenes/jennie_fg.png', import.meta.url).href,
  claudiaHolo:   new URL('../assets/scenes/claudia_holo_fg.png', import.meta.url).href,
  claudiaRed:    new URL('../assets/scenes/claudia_red_fg.png', import.meta.url).href,
  katseyeFg:     new URL('../assets/scenes/katseye_fg.png', import.meta.url).href,
  babymonsterFg: new URL('../assets/scenes/babymonster_fg.png', import.meta.url).href,
  blackpinkFg:   new URL('../assets/scenes/blackpink_fg.png', import.meta.url).href,
  britneyFg:     new URL('../assets/scenes/britney_fg.png', import.meta.url).href,
  taylorFg:      new URL('../assets/scenes/taylor_fg.png', import.meta.url).href,
  claudiaAi:     new URL('../assets/scenes/claudia_ai_fg.png', import.meta.url).href,
};

function safeMerge(geos) {
  const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  norm.forEach((g, i) => { if (g !== geos[i]) g.dispose(); });
  geos.forEach((g) => g.dispose());
  return merged;
}

function shapeFromPts(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function buildSculpturalKTapLogo() {
  const H = 1.48;
  const h2 = H * 0.5;
  const shapes = [];
  // K
  {
    const x0 = -2.62;
    shapes.push(shapeFromPts([
      [x0, -h2], [x0 + 0.34, -h2], [x0 + 0.34, -0.05],
      [x0 + 0.82, -h2], [x0 + 1.20, -h2], [x0 + 0.58, 0.02],
      [x0 + 1.16, h2], [x0 + 0.79, h2], [x0 + 0.34, 0.14],
      [x0 + 0.34, h2], [x0, h2],
    ]));
  }
  // 4-point K-Pop diamond
  {
    const cx = -0.88, r = 0.25, ir = 0.085;
    shapes.push(shapeFromPts([
      [cx, r], [cx + ir, ir], [cx + r, 0], [cx + ir, -ir],
      [cx, -r], [cx - ir, -ir], [cx - r, 0], [cx - ir, ir],
    ]));
  }
  // T
  {
    const x0 = -0.42;
    shapes.push(shapeFromPts([
      [x0, h2 - 0.30], [x0 + 0.34, h2 - 0.30], [x0 + 0.34, -h2],
      [x0 + 0.68, -h2], [x0 + 0.68, h2 - 0.30], [x0 + 1.02, h2 - 0.30],
      [x0 + 1.02, h2], [x0, h2],
    ]));
  }
  // A
  {
    const x0 = 0.66;
    const s = shapeFromPts([
      [x0, -h2], [x0 + 0.33, -h2], [x0 + 0.44, -0.34],
      [x0 + 0.78, -0.34], [x0 + 0.89, -h2], [x0 + 1.22, -h2],
      [x0 + 0.78, h2], [x0 + 0.44, h2],
    ]);
    const hole = new THREE.Path();
    hole.moveTo(x0 + 0.50, -0.08); hole.lineTo(x0 + 0.72, -0.08); hole.lineTo(x0 + 0.61, 0.34); hole.closePath();
    s.holes.push(hole);
    shapes.push(s);
  }
  // P
  {
    const x0 = 1.98;
    const s = shapeFromPts([
      [x0, -h2], [x0 + 0.33, -h2], [x0 + 0.33, -0.10],
      [x0 + 0.70, -0.10], [x0 + 0.94, 0.05], [x0 + 1.01, 0.29],
      [x0 + 1.01, 0.46], [x0 + 0.91, 0.66], [x0 + 0.68, h2],
      [x0, h2],
    ]);
    const hole = new THREE.Path();
    hole.moveTo(x0 + 0.33, 0.17); hole.lineTo(x0 + 0.60, 0.17); hole.lineTo(x0 + 0.68, 0.29);
    hole.lineTo(x0 + 0.68, 0.40); hole.lineTo(x0 + 0.60, 0.48); hole.lineTo(x0 + 0.33, 0.48); hole.closePath();
    s.holes.push(hole);
    shapes.push(s);
  }

  const geos = shapes.map((sh) => {
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.62,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.044,
      bevelThickness: 0.058,
    });
    g.translate(-0.14, 0, -0.31);
    return g;
  });
  const logoGeo = safeMerge(geos);
  const logoMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vPos; varying vec3 vNorm; varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vPos; varying vec3 vNorm; varying vec3 vView;
      uniform float uTime;
      void main() {
        float u = clamp((vPos.x + 2.75) / 5.75, 0.0, 1.0);
        float v = clamp((vPos.y + 0.80) / 1.60, 0.0, 1.0);
        vec3 pink   = vec3(1.00, 0.14, 0.68);
        vec3 purple = vec3(0.56, 0.22, 1.00);
        vec3 blue   = vec3(0.06, 0.78, 1.00);
        float t = clamp(u + 0.04 * sin(uTime * 0.9 + v * 1.6), 0.0, 1.0);
        vec3 neon = t < 0.5 ? mix(pink, purple, t * 2.0) : mix(purple, blue, (t - 0.5) * 2.0);

        vec3 N = normalize(vNorm);
        vec3 V = normalize(vView);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.3);
        float isFront = smoothstep(0.84, 0.96, abs(N.z));
        float isSide  = smoothstep(0.32, 0.08, abs(N.z));
        float isBevel = clamp(1.0 - isFront - isSide, 0.0, 1.0);

        float sheenPos = fract(uTime * 0.24) * 2.4 - 0.7;
        float sheen = exp(-pow((u * 1.1 - v * 0.3 - sheenPos) * 8.5, 2.0));

        vec3 frontCol = neon * (0.60 + 0.42 * v) + vec3(0.96, 0.94, 1.0) * sheen * 0.46;
        vec3 bevelCol = mix(neon * 1.48, vec3(1.0, 0.96, 1.0), 0.30);
        vec3 sideCol  = neon * (0.14 + 0.22 * max(N.y, 0.0)) + vec3(0.03, 0.01, 0.06);

        vec3 col = frontCol * isFront + bevelCol * isBevel + sideCol * isSide;
        col += neon * fresnel * 0.42 * (1.0 - isSide * 0.6);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const group = new THREE.Group();
  group.add(new THREE.Mesh(logoGeo, logoMat));

  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(5.15, 0.048, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x38e6ff }),
  );
  bar.position.set(0, -1.06, 0.04);
  group.add(bar);

  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.02, 0.016, 14, 72),
    new THREE.MeshBasicMaterial({ color: 0xff36cc }),
  );
  ring1.position.set(0, 0.22, -1.55);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.22, 0.012, 14, 72),
    new THREE.MeshBasicMaterial({ color: 0x20e2ff }),
  );
  ring2.position.set(0, 0.22, -2.05);
  ring2.rotation.x = 0.28;
  ring2.rotation.y = -0.22;

  const anchor = new THREE.Group();
  group.scale.setScalar(0.325);
  group.position.set(0, 0.22, -0.75);
  anchor.add(group, ring1, ring2);

  // Soft wet-asphalt reflection pool cast by K-TAP directly onto the real dark wet road below!
  const reflTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    for (const [x, r, col] of [[75, 90, 'rgba(255,44,200,0.42)'], [128, 105, 'rgba(145,62,255,0.36)'], [182, 90, 'rgba(26,214,255,0.42)']]) {
      const g = ctx.createRadialGradient(x, 128, 6, x, 128, r);
      g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const roadGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 5.2),
    new THREE.MeshBasicMaterial({ map: reflTex, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  roadGlow.rotation.x = -Math.PI / 2;
  roadGlow.position.set(0, -1.85, -0.2);
  anchor.add(roadGlow);

  return { anchor, logoGroup: group, logoMat, ring1, ring2 };
}

function buildSeamlessPanoramaWall(tMelbourne, tSydney, tPlaza, tBangkok, tGangnam, tDystopia1, tDystopia2, tAmerica, tSeoulBm, tSeoulBp, tVegas, tSofi, tDystopia3) {
  // Infinite 360° Seamless Panoramic Wall: travels with camera X while wrapping world X modulo 214.5 (13 stops × 16.5),
  // so swiping left past Kylie (Melbourne) morphs seamlessly into Claudia Sector 03 (AI Core) and vice versa!
  const wallW = 48.0;
  const wallH = 14.8;
  const geo = new THREE.PlaneGeometry(wallW, wallH, 72, 24);
  // Subtle concave world wrap-around & gentle foreground ground slope at bottom
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const v = (y + wallH * 0.5) / wallH; // 0 = bottom, 1 = top
    // Pull wet street bottom smoothly forward toward viewer for true 3D street depth!
    const streetForward = Math.pow(Math.max(0, 1.0 - v / 0.36), 1.65) * 4.2;
    pos.setZ(i, streetForward);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tMelbourne: { value: tMelbourne },
      tSydney:    { value: tSydney },
      tPlaza:     { value: tPlaza },
      tBangkok:   { value: tBangkok },
      tGangnam:   { value: tGangnam },
      tDystopia1: { value: tDystopia1 },
      tDystopia2: { value: tDystopia2 },
      tAmerica:   { value: tAmerica },
      tSeoulBm:   { value: tSeoulBm },
      tSeoulBp:   { value: tSeoulBp },
      tVegas:     { value: tVegas },
      tSofi:      { value: tSofi },
      tDystopia3: { value: tDystopia3 },
      uTime:      { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying float vWorldX;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldX = wp.x;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tMelbourne;
      uniform sampler2D tSydney;
      uniform sampler2D tPlaza;
      uniform sampler2D tBangkok;
      uniform sampler2D tGangnam;
      uniform sampler2D tDystopia1;
      uniform sampler2D tDystopia2;
      uniform sampler2D tAmerica;
      uniform sampler2D tSeoulBm;
      uniform sampler2D tSeoulBp;
      uniform sampler2D tVegas;
      uniform sampler2D tSofi;
      uniform sampler2D tDystopia3;
      uniform float uTime;
      varying vec2 vUv;
      varying float vWorldX;

      // Sample a 16:9 city plate centered at world X = centerX with 1:1 natural aspect ratio
      vec3 samplePlate(sampler2D tex, float wx, float centerX, float uBias, float vShift, vec2 uv) {
        float plateW = 26.52;
        float u = clamp((wx - centerX) / plateW + 0.5 + uBias, 0.002, 0.998);
        // Scale vertically when shifting horizon so bottom wet stones NEVER clamp-stretch!
        float v = clamp(uv.y * (1.0 - vShift), 0.002, 0.998);
        return texture2D(tex, vec2(u, v)).rgb;
      }

      void main() {
        vec2 uv = vUv;
        // Wrap world X seamlessly into one 13-stop 214.5-unit ring: [-41.25, +173.25)
        float wx = mod(vWorldX + 41.25, 214.5) - 41.25;

        // Animated rain-slicked puddle micro-ripples across the entire wet street bottom (v < 0.36)!
        float puddle = smoothstep(0.37, 0.24, uv.y);
        if (puddle > 0.001) {
          float r1 = sin(uv.y * 230.0 - uTime * 2.4 + sin(vWorldX * 2.2 + uTime * 0.7) * 1.8);
          float r2 = sin(uv.y * 360.0 + uTime * 1.9 - vWorldX * 3.1);
          uv.y = clamp(uv.y + (r1 * 0.65 + r2 * 0.35) * puddle * 0.0009, 0.002, 0.998);
        }

        // Seamless organic crossfade across all 13 districts + 360° wrap between Melbourne (-33) & Dystopia3 (+165.0)!
        float wWrapL = smoothstep(-38.5, -44.0, wx);
        float wM     = smoothstep(-22.0, -27.5, wx);
        float wS     = smoothstep( -5.5, -11.0, wx);
        float wB     = smoothstep(  5.5,  11.0, wx);
        float wG     = smoothstep( 22.0,  27.5, wx);
        float wD1    = smoothstep( 38.5,  44.0, wx);
        float wD2    = smoothstep( 55.0,  60.5, wx);
        float wA     = smoothstep( 71.5,  77.0, wx);
        float wBM    = smoothstep( 88.0,  93.5, wx);
        float wBP    = smoothstep(104.5, 110.0, wx);
        float wV     = smoothstep(121.0, 126.5, wx);
        float wSF    = smoothstep(137.5, 143.0, wx);
        float wD3    = smoothstep(154.0, 159.5, wx);
        float wWrapR = smoothstep(170.5, 176.0, wx);

        vec3 col;
        if (wWrapL > 0.001) {
          col = mix(samplePlate(tMelbourne, wx, -33.0, -0.02, 0.13, uv), samplePlate(tDystopia3, wx, -49.5, 0.00, 0.00, uv), wWrapL);
        } else if (wM > 0.999) {
          col = samplePlate(tMelbourne, wx, -33.0, -0.02, 0.13, uv);
        } else if (wM > 0.001) {
          col = mix(samplePlate(tSydney, wx, -16.5, -0.06, 0.13, uv), samplePlate(tMelbourne, wx, -33.0, -0.02, 0.13, uv), wM);
        } else if (wS > 0.999) {
          col = samplePlate(tSydney, wx, -16.5, -0.06, 0.13, uv);
        } else if (wS > 0.001) {
          col = mix(samplePlate(tPlaza, wx, 0.0, 0.00, 0.00, uv), samplePlate(tSydney, wx, -16.5, -0.06, 0.13, uv), wS);
        } else if (wB < 0.001) {
          col = samplePlate(tPlaza, wx, 0.0, 0.00, 0.00, uv);
        } else if (wB < 0.999) {
          col = mix(samplePlate(tPlaza, wx, 0.0, 0.00, 0.00, uv), samplePlate(tBangkok, wx, 16.5, 0.03, 0.00, uv), wB);
        } else if (wG < 0.001) {
          col = samplePlate(tBangkok, wx, 16.5, 0.03, 0.00, uv);
        } else if (wG < 0.999) {
          col = mix(samplePlate(tBangkok, wx, 16.5, 0.03, 0.00, uv), samplePlate(tGangnam, wx, 33.0, 0.08, 0.00, uv), wG);
        } else if (wD1 < 0.001) {
          col = samplePlate(tGangnam, wx, 33.0, 0.08, 0.00, uv);
        } else if (wD1 < 0.999) {
          col = mix(samplePlate(tGangnam, wx, 33.0, 0.08, 0.00, uv), samplePlate(tDystopia1, wx, 49.5, 0.00, 0.00, uv), wD1);
        } else if (wD2 < 0.001) {
          col = samplePlate(tDystopia1, wx, 49.5, 0.00, 0.00, uv);
        } else if (wD2 < 0.999) {
          col = mix(samplePlate(tDystopia1, wx, 49.5, 0.00, 0.00, uv), samplePlate(tDystopia2, wx, 66.0, 0.00, 0.00, uv), wD2);
        } else if (wA < 0.001) {
          col = samplePlate(tDystopia2, wx, 66.0, 0.00, 0.00, uv);
        } else if (wA < 0.999) {
          col = mix(samplePlate(tDystopia2, wx, 66.0, 0.00, 0.00, uv), samplePlate(tAmerica, wx, 82.5, 0.00, 0.13, uv), wA);
        } else if (wBM < 0.001) {
          col = samplePlate(tAmerica, wx, 82.5, 0.00, 0.13, uv);
        } else if (wBM < 0.999) {
          col = mix(samplePlate(tAmerica, wx, 82.5, 0.00, 0.13, uv), samplePlate(tSeoulBm, wx, 99.0, 0.00, 0.00, uv), wBM);
        } else if (wBP < 0.001) {
          col = samplePlate(tSeoulBm, wx, 99.0, 0.00, 0.00, uv);
        } else if (wBP < 0.999) {
          col = mix(samplePlate(tSeoulBm, wx, 99.0, 0.00, 0.00, uv), samplePlate(tSeoulBp, wx, 115.5, 0.00, 0.00, uv), wBP);
        } else if (wV < 0.001) {
          col = samplePlate(tSeoulBp, wx, 115.5, 0.00, 0.00, uv);
        } else if (wV < 0.999) {
          col = mix(samplePlate(tSeoulBp, wx, 115.5, 0.00, 0.00, uv), samplePlate(tVegas, wx, 132.0, 0.00, 0.13, uv), wV);
        } else if (wSF < 0.001) {
          col = samplePlate(tVegas, wx, 132.0, 0.00, 0.13, uv);
        } else if (wSF < 0.999) {
          col = mix(samplePlate(tVegas, wx, 132.0, 0.00, 0.13, uv), samplePlate(tSofi, wx, 148.5, 0.00, 0.13, uv), wSF);
        } else if (wD3 < 0.001) {
          col = samplePlate(tSofi, wx, 148.5, 0.00, 0.13, uv);
        } else if (wD3 < 0.999) {
          col = mix(samplePlate(tSofi, wx, 148.5, 0.00, 0.13, uv), samplePlate(tDystopia3, wx, 165.0, 0.00, 0.00, uv), wD3);
        } else if (wWrapR > 0.001) {
          col = mix(samplePlate(tDystopia3, wx, 165.0, 0.00, 0.00, uv), samplePlate(tMelbourne, wx, 181.5, -0.02, 0.13, uv), wWrapR);
        } else {
          col = samplePlate(tDystopia3, wx, 165.0, 0.00, 0.00, uv);
        }

        float seamWrap = exp(-pow((wx + 41.25) / 2.2, 2.0)) + exp(-pow((wx - 173.25) / 2.2, 2.0));
        float seamM  = exp(-pow((wx + 24.75) / 2.2, 2.0));
        float seam0  = exp(-pow((wx +  8.25) / 2.2, 2.0));
        float seam1  = exp(-pow((wx -  8.25) / 2.2, 2.0));
        float seam2  = exp(-pow((wx - 24.75) / 2.2, 2.0));
        float seam3  = exp(-pow((wx - 41.25) / 2.2, 2.0));
        float seam4  = exp(-pow((wx - 57.75) / 2.2, 2.0));
        float seam5  = exp(-pow((wx - 74.25) / 2.2, 2.0));
        float seam6  = exp(-pow((wx - 90.75) / 2.2, 2.0));
        float seam7  = exp(-pow((wx - 107.25) / 2.2, 2.0));
        float seam8  = exp(-pow((wx - 123.75) / 2.2, 2.0));
        float seam9  = exp(-pow((wx - 140.25) / 2.2, 2.0));
        float seam10 = exp(-pow((wx - 156.75) / 2.2, 2.0));
        col *= 1.0 - (seamWrap + seamM + seam0 + seam1 + seam2 + seam3 + seam4 + seam5 + seam6 + seam7 + seam8 + seam9 + seam10) * 0.34 * smoothstep(0.18, 0.55, uv.y);

        // Crisp photographic contrast through ACESFilmicToneMapping
        col = pow(max(col, vec3(0.0)), vec3(1.06)) * 1.12;

        // Subtle dark atmospheric veil strictly behind the K-TAP 3D Logo (wx around 0) so the 3D neon letters pop!
        float hubDark = exp(-pow(wx / 5.2, 2.0)) * smoothstep(0.18, 0.56, uv.y);
        col *= 1.0 - hubDark * 0.24;

        // Subtle selective neon sign & puddle glow pulse (never blows out highlights!)
        float maxC = max(col.r, max(col.g, col.b));
        float minC = min(col.r, min(col.g, col.b));
        float sat = (maxC - minC) / max(maxC, 0.001);
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float neon = smoothstep(0.45, 0.85, sat) * smoothstep(0.30, 0.78, luma);
        float pulse = 0.90 + 0.10 * sin(uTime * 1.8 + vWorldX * 0.45);
        col += col * neon * (0.24 * pulse + 0.14 * puddle);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.22, -10.5);
  return { mesh, mat };
}

function buildForegroundArtist(tex, { x, z = -0.8, rimColor = '#ff4fd8', scaleH = 5.95, bootYFrac = 0.18, yOff = -0.05 }) {
  const aspect = tex.image.width / Math.max(1, tex.image.height);
  const w = scaleH * aspect;
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  // 1. Razor-sharp full-realism foreground artist cutout with subtle real-world night rim-light integration!
  const fgMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      tMap: { value: tex },
      uRim: { value: new THREE.Color(rimColor) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tMap;
      uniform vec3 uRim;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec4 s = texture2D(tMap, vUv);
        if (s.a < 0.03) discard;
        vec3 col = pow(max(s.rgb, vec3(0.0)), vec3(1.06)) * 1.08;
        float edgeGlow = smoothstep(0.85, 0.15, s.a) * 0.22 * smoothstep(0.22, 0.58, vUv.y);
        col += uRim * edgeGlow * (0.85 + 0.15 * sin(uTime * 1.6));
        gl_FragColor = vec4(col, s.a);
      }
    `,
  });
  const fgMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, scaleH), fgMat);
  fgMesh.position.set(0, yOff, 0);
  group.add(fgMesh);

  // 2. Live Inverted 3D Wet-Asphalt Mirror Reflection shimmering right beneath their shoes!
  const reflMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      tMap: { value: tex },
      uTime: { value: 0 },
      uTint: { value: new THREE.Color(rimColor) },
      uBootY: { value: bootYFrac },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      precision highp float;
      uniform sampler2D tMap;
      uniform float uTime;
      uniform vec3 uTint;
      uniform float uBootY;
      varying vec2 vUv;
      void main() {
        float dist = 1.0 - vUv.y;
        float rip = sin(dist * 110.0 - uTime * 2.6 + sin(vUv.x * 16.0) * 1.4) * 0.008 * (0.2 + dist);
        vec2 suv = vec2(clamp(vUv.x + rip, 0.002, 0.998), mix(uBootY, min(0.95, uBootY + 0.44), dist));
        vec4 s = texture2D(tMap, suv);
        float fade = smoothstep(1.0, 0.0, dist) * smoothstep(0.0, 0.06, dist);
        float a = s.a * fade * 0.48;
        if (a < 0.01) discard;
        vec3 col = s.rgb * 0.72 + uTint * 0.08 * fade;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const reflH = scaleH * 0.36;
  const bootWorldY = yOff - scaleH * (0.5 - bootYFrac);
  const reflMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, reflH), reflMat);
  reflMesh.position.set(0, bootWorldY - reflH * 0.5 + 0.04, -0.02);
  group.add(reflMesh);

  // Soft dark contact shadow right under boots so feet sit physically grounded on the wet street!
  const shTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 32, 4, 64, 32, 60);
    g.addColorStop(0, 'rgba(0,0,0,0.78)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 64);
    return new THREE.CanvasTexture(c);
  })();
  const shMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 0.55),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
  );
  shMesh.rotation.x = -Math.PI / 2;
  shMesh.position.set(0, bootWorldY + 0.01, 0);
  group.add(shMesh);

  return { group, fgMesh, fgMat, reflMat, baseY: yOff };
}

function build3DStreetlamps() {
  // Real 3D sleek dark-steel boulevard streetlamps & volumetric light cones placed cleanly
  // in the transition stretches between stops — they glide past in dramatic 3D foreground/midground
  // parallax as you swipe down the boulevard without EVER blocking K·TAP, Lisa, or Jennie!
  const root = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x0b0c14, metalness: 0.85, roughness: 0.32 });

  const beamTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 16, 2, 32, 64, 58);
    g.addColorStop(0.0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.22)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 128);
    return new THREE.CanvasTexture(c);
  })();

  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.45)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const specs = [
    // Left flank of K-TAP Plaza
    { x: -4.8, z: -3.2, h: 6.2, col: 0xff52d8, dir:  1 },
    // Boulevard transition: K-TAP Plaza → Bangkok (true multi-depth 3D parallax!)
    { x:  5.2, z: -2.4, h: 5.8, col: 0x4ae6ff, dir: -1 },
    { x:  8.4, z: -4.8, h: 6.8, col: 0xffb84d, dir:  1 },
    { x: 11.4, z: -2.6, h: 5.9, col: 0xff9a38, dir: -1 },
    // Boulevard transition: Bangkok → Seoul Gangnam
    { x: 21.8, z: -2.5, h: 5.8, col: 0xff55cc, dir:  1 },
    { x: 24.9, z: -4.8, h: 6.8, col: 0x6b7cff, dir: -1 },
    { x: 28.0, z: -2.4, h: 5.9, col: 0x38e6ff, dir:  1 },
    // Right flank of Seoul Gangnam
    { x: 38.2, z: -3.2, h: 6.2, col: 0x38e6ff, dir: -1 },
  ];

  const poleGeo = new THREE.CylinderGeometry(0.045, 0.075, 1, 10);
  const armGeo = new THREE.BoxGeometry(0.95, 0.055, 0.055);
  const headGeo = new THREE.BoxGeometry(0.34, 0.05, 0.14);

  for (const s of specs) {
    const lamp = new THREE.Group();
    const baseY = -2.35;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.scale.set(1, s.h, 1);
    pole.position.set(0, baseY + s.h * 0.5, 0);
    lamp.add(pole);

    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(s.dir * 0.44, baseY + s.h - 0.10, 0);
    lamp.add(arm);

    const head = new THREE.Mesh(headGeo, new THREE.MeshBasicMaterial({ color: s.col }));
    head.position.set(s.dir * 0.82, baseY + s.h - 0.15, 0);
    lamp.add(head);

    // Soft glowing streetlamp halo billboard
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.65, 1.65),
      new THREE.MeshBasicMaterial({ map: glowTex, color: s.col, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    halo.position.set(s.dir * 0.82, baseY + s.h - 0.15, 0.08);
    lamp.add(halo);

    // Volumetric downward misty streetlamp light veil
    const veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 4.6),
      new THREE.MeshBasicMaterial({ map: beamTex, color: s.col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    veil.position.set(s.dir * 0.82, baseY + s.h - 2.35, 0.05);
    lamp.add(veil);

    // Glowing reflection pool cast onto the wet boulevard below the lamp!
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 3.2),
      new THREE.MeshBasicMaterial({ map: glowTex, color: s.col, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(s.dir * 0.82, baseY + 0.28, 0.1);
    lamp.add(pool);

    lamp.position.set(s.x, 0, s.z);
    root.add(lamp);
  }
  return root;
}

function buildWorldAtmosphere() {
  // 520 floating 3D bokeh orbs & diamond stardust spanning the ENTIRE 12-stop 3D boulevard volume
  // (X = -41.25 .. +156.75, Z = -5.5 .. +3.2) so real 3D particles drift across the camera lens on every swipe!
  const count = 560;
  const pos = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const cols = new Float32Array(count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const x = -41.25 + Math.random() * 214.5;
    const y = -2.2 + Math.random() * 6.4;
    const z = -5.5 + Math.random() * 8.6;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    sizes[i] = 4.5 + Math.random() * 12.5;
    phases[i] = Math.random() * 12.0;

    // Color-keyed smoothly to each district along the 12-stop boulevard!
    if (x < -24.75) {
      c.setHex(i % 4 === 0 ? 0xffe4ea : i % 3 === 0 ? 0xff1e42 : i % 3 === 1 ? 0xff5ca8 : 0xffc864);
    } else if (x < -8.25) {
      c.setHex(i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xff3355 : i % 3 === 1 ? 0x38b6ff : 0xff4fd8);
    } else if (x < 8.5) {
      c.setHex(i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xff4fd8 : i % 3 === 1 ? 0xa65bff : 0x38e6ff);
    } else if (x < 24.5) {
      c.setHex(i % 4 === 0 ? 0xfff0c8 : i % 3 === 0 ? 0xffb547 : i % 3 === 1 ? 0xff4fd8 : 0x38e6ff);
    } else if (x < 41.25) {
      c.setHex(i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xff4fd8 : i % 3 === 1 ? 0x38e6ff : 0xa65bff);
    } else if (x < 57.75) {
      c.setHex(i % 4 === 0 ? 0xe8fbff : i % 3 === 0 ? 0x38e6ff : i % 3 === 1 ? 0xff2b6b : 0xb2c8ff);
    } else if (x < 74.25) {
      c.setHex(i % 4 === 0 ? 0xffe4e8 : i % 3 === 0 ? 0xff2b55 : i % 3 === 1 ? 0xff627a : 0x9ab8ff);
    } else if (x < 90.75) {
      c.setHex(i % 4 === 0 ? 0xfff0e4 : i % 3 === 0 ? 0xff6b35 : i % 3 === 1 ? 0xff3fa4 : 0x38e6ff);
    } else if (x < 107.25) {
      c.setHex(i % 4 === 0 ? 0xffeef4 : i % 3 === 0 ? 0xff2e63 : i % 3 === 1 ? 0x00e5ff : 0xffb84d);
    } else if (x < 123.75) {
      c.setHex(i % 4 === 0 ? 0xffe8f4 : i % 3 === 0 ? 0xff2a85 : i % 3 === 1 ? 0xff66b8 : 0xff9ad0);
    } else if (x < 140.25) {
      c.setHex(i % 4 === 0 ? 0xfff8dc : i % 3 === 0 ? 0xffd43b : i % 3 === 1 ? 0xff4fd8 : 0xffaa33);
    } else if (x < 156.75) {
      c.setHex(i % 4 === 0 ? 0xf2f7ff : i % 3 === 0 ? 0x4da6ff : i % 3 === 1 ? 0xb388ff : 0x8ce6ff);
    } else {
      c.setHex(i % 4 === 0 ? 0xfff1e6 : i % 3 === 0 ? 0xff6a1a : i % 3 === 1 ? 0x00e5ff : 0xff9e44);
    }
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));

  const uniforms = { uTime: { value: 0 }, uDpr: { value: Math.min(devicePixelRatio || 1, 2) }, uCamX: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float aSize; attribute float aPhase; attribute vec3 aColor;
      uniform float uTime; uniform float uDpr; uniform float uCamX;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec3 p = position;
        // Wrap floating 3D stardust seamlessly around uCamX across the 214.5-unit 360° boulevard!
        p.x = uCamX + mod(p.x - uCamX + 107.25, 214.5) - 107.25;
        p.x += sin(uTime * 0.45 + aPhase) * 0.16;
        p.y += sin(uTime * 0.65 + aPhase * 1.4) * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.45 + 0.55 * sin(uTime * (1.8 + fract(aPhase) * 2.0) + aPhase * 5.0);
        gl_PointSize = aSize * uDpr * (6.2 / max(-mv.z, 1.0)) * (0.75 + 0.35 * tw);
        vColor = aColor; vTw = tw;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float disc = smoothstep(1.0, 0.15, r) * 0.38;
        float star = (exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 2.8) +
                      exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 2.8)) * 0.78;
        float a = (disc + star) * vTw * 0.68;
        gl_FragColor = vec4(mix(vColor, vec3(1.0), star * 0.4) * a, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  return { points: new THREE.Points(geo, mat), uniforms };
}

export async function buildContinuousWorld(onProgress) {
  const loader = new THREE.TextureLoader();
  const loadTex = async (url) => {
    const t = await loader.loadAsync(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  };

  onProgress?.(0.18, 'BUILDING 3D BOULEVARD');
  const [
    tMelbourne, tSydney, tPlaza, tBangkok, tGangnam, tDystopia1, tDystopia2, tAmerica,
    tSeoulBm, tSeoulBp, tVegas, tSofi, tDystopia3,
    tKylieFg, tSkzFg, tLisaFg, tJennieFg, tClaudiaHolo, tClaudiaRed, tKatseyeFg,
    tBabymonsterFg, tBlackpinkFg, tBritneyFg, tTaylorFg, tClaudiaAi,
  ] = await Promise.all([
    loadTex(URLS.melbourne),
    loadTex(URLS.sydney),
    loadTex(URLS.plaza),
    loadTex(URLS.bangkok),
    loadTex(URLS.gangnam),
    loadTex(URLS.dystopia1),
    loadTex(URLS.dystopia2),
    loadTex(URLS.america),
    loadTex(URLS.seoulBm),
    loadTex(URLS.seoulBp),
    loadTex(URLS.vegas),
    loadTex(URLS.sofi),
    loadTex(URLS.dystopia3),
    loadTex(URLS.kylieFg),
    loadTex(URLS.straykidsFg),
    loadTex(URLS.lisaFg),
    loadTex(URLS.jennieFg),
    loadTex(URLS.claudiaHolo),
    loadTex(URLS.claudiaRed),
    loadTex(URLS.katseyeFg),
    loadTex(URLS.babymonsterFg),
    loadTex(URLS.blackpinkFg),
    loadTex(URLS.britneyFg),
    loadTex(URLS.taylorFg),
    loadTex(URLS.claudiaAi),
  ]);
  onProgress?.(0.82, 'LIGHTING 3D WORLD');

  const root = new THREE.Group();
  root.name = 'KTap_Continuous_3D_Boulevard';

  // 1. Seamless 214.5-unit wide 13-district panoramic night boulevard wall at Z = -10.5
  const pano = buildSeamlessPanoramaWall(tMelbourne, tSydney, tPlaza, tBangkok, tGangnam, tDystopia1, tDystopia2, tAmerica, tSeoulBm, tSeoulBp, tVegas, tSofi, tDystopia3);
  root.add(pano.mesh);

  // 2. Stop 0 (X = -33.0, Z = -0.8): Foreground standing KYLIE MINOGUE — exact height match to Lisa, Jennie & Claudia (3.39u)!
  const kylie = buildForegroundArtist(tKylieFg, {
    x: WORLD_STOPS_X[0], z: -0.8, rimColor: '#ff3b8d', scaleH: 3.75, bootYFrac: 0.022, yOff: -0.21,
  });
  root.add(kylie.group);

  // 3. Stop 1 (X = -16.5, Z = -1.25): Foreground STRAY KIDS (all 8 members) on Sydney Circular Quay!
  const straykids = buildForegroundArtist(tSkzFg, {
    x: WORLD_STOPS_X[1], z: -1.25, rimColor: '#38b6ff', scaleH: 4.18, bootYFrac: 0.075, yOff: -0.42,
  });
  root.add(straykids.group);

  // 4. Stop 2 (X = 0.0, Z = -0.75): Sculptural 3D Beveled "K ✦ T A P" Neon Logo floating right over the boulevard!
  const logo = buildSculpturalKTapLogo();
  logo.anchor.position.set(WORLD_STOPS_X[2], 0, 0);
  root.add(logo.anchor);

  // 5. Stop 3 (X = +16.5, Z = -0.8): Foreground Full-Realism LISA grounded cleanly on the Bangkok wet street!
  const lisa = buildForegroundArtist(tLisaFg, {
    x: WORLD_STOPS_X[3], z: -0.8, rimColor: '#ffb547', scaleH: 5.95, bootYFrac: 0.175, yOff: -0.18,
  });
  root.add(lisa.group);

  // 6. Stop 4 (X = +33.0, Z = -0.8): Foreground Full-Realism JENNIE grounded cleanly on the Gangnam wet street!
  const jennie = buildForegroundArtist(tJennieFg, {
    x: WORLD_STOPS_X[4], z: -0.8, rimColor: '#ff4fd8', scaleH: 5.95, bootYFrac: 0.185, yOff: -0.06,
  });
  root.add(jennie.group);

  // 7. Stop 5 (X = +49.5, Z = -0.8): Foreground CLAUDIA (Holo Chrome) — exact visual body height match to Lisa & Jennie (3.39u)!
  const claudia1 = buildForegroundArtist(tClaudiaHolo, {
    x: WORLD_STOPS_X[5], z: -0.8, rimColor: '#38e6ff', scaleH: 3.52, bootYFrac: 0.015, yOff: -0.31,
  });
  root.add(claudia1.group);

  // 8. Stop 6 (X = +66.0, Z = -0.8): Foreground CLAUDIA (Crimson Beret) — exact visual body height match to Lisa & Jennie (3.39u)!
  const claudia2 = buildForegroundArtist(tClaudiaRed, {
    x: WORLD_STOPS_X[6], z: -0.8, rimColor: '#ff2b55', scaleH: 3.49, bootYFrac: 0.011, yOff: -0.31,
  });
  root.add(claudia2.group);

  // 9. Stop 7 (X = +82.5, Z = -1.55): Foreground KATSEYE (all 5 members) on America neon waterfront!
  const katseye = buildForegroundArtist(tKatseyeFg, {
    x: WORLD_STOPS_X[7], z: -1.55, rimColor: '#ff6b35', scaleH: 2.62, bootYFrac: 0.015, yOff: -0.60,
  });
  root.add(katseye.group);

  // 10. Stop 8 (X = +99.0, Z = -1.45): Foreground BABYMONSTER (all 7 members) in Seoul Hongdae!
  const babymonster = buildForegroundArtist(tBabymonsterFg, {
    x: WORLD_STOPS_X[8], z: -1.45, rimColor: '#ff2e63', scaleH: 2.95, bootYFrac: 0.025, yOff: -0.52,
  });
  root.add(babymonster.group);

  // 11. Stop 9 (X = +115.5, Z = -1.55): Foreground BLACKPINK (all 4 members) in Pink & Black Seoul!
  const blackpink = buildForegroundArtist(tBlackpinkFg, {
    x: WORLD_STOPS_X[9], z: -1.55, rimColor: '#ff3b9a', scaleH: 2.86, bootYFrac: 0.018, yOff: -0.48,
  });
  root.add(blackpink.group);

  // 12. Stop 10 (X = +132.0, Z = -0.8): Foreground BRITNEY SPEARS on the Las Vegas Strip!
  const britney = buildForegroundArtist(tBritneyFg, {
    x: WORLD_STOPS_X[10], z: -0.8, rimColor: '#ffd43b', scaleH: 3.95, bootYFrac: 0.015, yOff: -0.14,
  });
  root.add(britney.group);

  // 13. Stop 11 (X = +148.5, Z = -0.8): Foreground TAYLOR SWIFT at SoFi Stadium!
  const taylor = buildForegroundArtist(tTaylorFg, {
    x: WORLD_STOPS_X[11], z: -0.8, rimColor: '#4da6ff', scaleH: 3.68, bootYFrac: 0.015, yOff: -0.24,
  });
  root.add(taylor.group);

  // 14. Stop 12 (X = +165.0, Z = -0.8): Foreground CLAUDIA (Working As Intended) in Dystopian AI Sector 03!
  const claudia3 = buildForegroundArtist(tClaudiaAi, {
    x: WORLD_STOPS_X[12], z: -0.8, rimColor: '#ff6a1a', scaleH: 3.62, bootYFrac: 0.012, yOff: -0.28,
  });
  root.add(claudia3.group);

  // 14. Continuous 3D atmospheric bokeh & diamond stardust spanning X = -41.25 .. +156.75, Z = -5.5 .. +3.1
  const atmo = buildWorldAtmosphere();
  root.add(atmo.points);

  // Ambient & accent lighting for 3D streetlamps & logo
  root.add(new THREE.HemisphereLight(0xd9b8ff, 0x120a24, 0.9));

  const LOOP_W = WORLD_STOPS_X.length * 16.5; // 198.0-unit seamless 360° boulevard ring
  const wrapNear = (baseX, cx) => cx + ((((baseX - cx + LOOP_W * 0.5) % LOOP_W) + LOOP_W) % LOOP_W) - LOOP_W * 0.5;

  return {
    root,
    update(time, dt, ctx = {}) {
      const camX = Number.isFinite(ctx.camX) ? ctx.camX : 0;
      pano.mesh.position.x = camX;
      pano.mat.uniforms.uTime.value = time;
      logo.logoMat.uniforms.uTime.value = time;
      atmo.uniforms.uTime.value = time;
      atmo.uniforms.uCamX.value = camX;
      if (ctx.dpr) atmo.uniforms.uDpr.value = ctx.dpr;

      // Keep every stop anchor wrapped seamlessly to the nearest periodic copy of camX!
      kylie.group.position.x       = wrapNear(WORLD_STOPS_X[0], camX);
      straykids.group.position.x   = wrapNear(WORLD_STOPS_X[1], camX);
      logo.anchor.position.x       = wrapNear(WORLD_STOPS_X[2], camX);
      lisa.group.position.x        = wrapNear(WORLD_STOPS_X[3], camX);
      jennie.group.position.x      = wrapNear(WORLD_STOPS_X[4], camX);
      claudia1.group.position.x    = wrapNear(WORLD_STOPS_X[5], camX);
      claudia2.group.position.x    = wrapNear(WORLD_STOPS_X[6], camX);
      katseye.group.position.x     = wrapNear(WORLD_STOPS_X[7], camX);
      babymonster.group.position.x = wrapNear(WORLD_STOPS_X[8], camX);
      blackpink.group.position.x   = wrapNear(WORLD_STOPS_X[9], camX);
      britney.group.position.x     = wrapNear(WORLD_STOPS_X[10], camX);
      taylor.group.position.x      = wrapNear(WORLD_STOPS_X[11], camX);
      claudia3.group.position.x    = wrapNear(WORLD_STOPS_X[12], camX);

      // Sculptural 3D K-TAP gentle hover + subtle 3D yaw turn
      logo.logoGroup.position.y = 0.22 + Math.sin(time * 1.45) * 0.06;
      logo.logoGroup.rotation.y = Math.sin(time * 0.72) * 0.20;
      logo.logoGroup.rotation.x = Math.sin(time * 0.95) * 0.04;
      logo.ring1.rotation.z = time * 0.30;
      logo.ring1.rotation.x = Math.sin(time * 0.5) * 0.18;
      logo.ring2.rotation.z = -time * 0.22;
      logo.ring2.rotation.y = -0.22 + Math.cos(time * 0.45) * 0.22;

      // Subtle living breathing + live animated puddle reflections under all foreground artists!
      kylie.fgMat.uniforms.uTime.value = time;
      kylie.reflMat.uniforms.uTime.value = time;
      kylie.fgMesh.position.y = kylie.baseY + Math.sin(time * 1.50 + 0.2) * 0.014;

      straykids.fgMat.uniforms.uTime.value = time;
      straykids.reflMat.uniforms.uTime.value = time;
      straykids.fgMesh.position.y = straykids.baseY + Math.sin(time * 1.55 + 0.7) * 0.015;

      lisa.fgMat.uniforms.uTime.value = time;
      lisa.reflMat.uniforms.uTime.value = time;
      lisa.fgMesh.position.y = lisa.baseY + Math.sin(time * 1.65) * 0.018;

      jennie.fgMat.uniforms.uTime.value = time;
      jennie.reflMat.uniforms.uTime.value = time;
      jennie.fgMesh.position.y = jennie.baseY + Math.sin(time * 1.65 + 1.4) * 0.018;

      claudia1.fgMat.uniforms.uTime.value = time;
      claudia1.reflMat.uniforms.uTime.value = time;
      claudia1.fgMesh.position.y = claudia1.baseY + Math.sin(time * 1.60 + 2.1) * 0.018;

      claudia2.fgMat.uniforms.uTime.value = time;
      claudia2.reflMat.uniforms.uTime.value = time;
      claudia2.fgMesh.position.y = claudia2.baseY + Math.sin(time * 1.60 + 2.8) * 0.018;

      katseye.fgMat.uniforms.uTime.value = time;
      katseye.reflMat.uniforms.uTime.value = time;
      katseye.fgMesh.position.y = katseye.baseY + Math.sin(time * 1.55 + 3.4) * 0.015;

      babymonster.fgMat.uniforms.uTime.value = time;
      babymonster.reflMat.uniforms.uTime.value = time;
      babymonster.fgMesh.position.y = babymonster.baseY + Math.sin(time * 1.55 + 4.0) * 0.015;

      blackpink.fgMat.uniforms.uTime.value = time;
      blackpink.reflMat.uniforms.uTime.value = time;
      blackpink.fgMesh.position.y = blackpink.baseY + Math.sin(time * 1.60 + 4.6) * 0.016;

      britney.fgMat.uniforms.uTime.value = time;
      britney.reflMat.uniforms.uTime.value = time;
      britney.fgMesh.position.y = britney.baseY + Math.sin(time * 1.62 + 5.2) * 0.018;

      taylor.fgMat.uniforms.uTime.value = time;
      taylor.reflMat.uniforms.uTime.value = time;
      taylor.fgMesh.position.y = taylor.baseY + Math.sin(time * 1.58 + 5.8) * 0.018;

      claudia3.fgMat.uniforms.uTime.value = time;
      claudia3.reflMat.uniforms.uTime.value = time;
      claudia3.fgMesh.position.y = claudia3.baseY + Math.sin(time * 1.60 + 6.4) * 0.018;
    },
  };
}

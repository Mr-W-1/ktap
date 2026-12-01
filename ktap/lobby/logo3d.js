// K-Tap Opening Hub (Bay 0 of the continuous 3D Carousel):
// Ultra-crisp, high-contrast sculptural 3D beveled "K ✦ T A P" neon signage (Pink -> Purple -> Electric Blue)
// on a deep obsidian velvet backdrop so EVERY letter reads razor-sharp at a glance!

import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function safeMerge(geos) {
  const norm = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(norm, false);
  norm.forEach((g, i) => { if (g !== geos[i]) g.dispose(); });
  geos.forEach((g) => g.dispose());
  return merged;
}

function shapeFromPts(THREE, pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

function makeLetterShapes(THREE) {
  const H = 1.48;
  const h2 = H * 0.5;
  const shapes = [];

  // ── "K"
  {
    const x0 = -2.62;
    shapes.push(shapeFromPts(THREE, [
      [x0, -h2], [x0 + 0.34, -h2], [x0 + 0.34, -0.05],
      [x0 + 0.82, -h2], [x0 + 1.20, -h2], [x0 + 0.58, 0.02],
      [x0 + 1.16, h2], [x0 + 0.79, h2], [x0 + 0.34, 0.14],
      [x0 + 0.34, h2], [x0, h2],
    ]));
  }

  // ── Crisp 4-Point K-Pop Diamond Dash
  {
    const cx = -0.88, r = 0.25, ir = 0.085;
    shapes.push(shapeFromPts(THREE, [
      [cx, r], [cx + ir, ir], [cx + r, 0], [cx + ir, -ir],
      [cx, -r], [cx - ir, -ir], [cx - r, 0], [cx - ir, ir],
    ]));
  }

  // ── "T"
  {
    const x0 = -0.42;
    shapes.push(shapeFromPts(THREE, [
      [x0, h2 - 0.30], [x0 + 0.34, h2 - 0.30], [x0 + 0.34, -h2],
      [x0 + 0.68, -h2], [x0 + 0.68, h2 - 0.30], [x0 + 1.02, h2 - 0.30],
      [x0 + 1.02, h2], [x0, h2],
    ]));
  }

  // ── "A" with crisp triangular counter
  {
    const x0 = 0.66;
    const s = shapeFromPts(THREE, [
      [x0, -h2], [x0 + 0.33, -h2], [x0 + 0.44, -0.34],
      [x0 + 0.78, -0.34], [x0 + 0.89, -h2], [x0 + 1.22, -h2],
      [x0 + 0.78, h2], [x0 + 0.44, h2],
    ]);
    const hole = new THREE.Path();
    hole.moveTo(x0 + 0.50, -0.08);
    hole.lineTo(x0 + 0.72, -0.08);
    hole.lineTo(x0 + 0.61, 0.34);
    hole.closePath();
    s.holes.push(hole);
    shapes.push(s);
  }

  // ── "P" with crisp bowl counter
  {
    const x0 = 1.98;
    const s = shapeFromPts(THREE, [
      [x0, -h2], [x0 + 0.33, -h2], [x0 + 0.33, -0.10],
      [x0 + 0.70, -0.10], [x0 + 0.94, 0.05], [x0 + 1.01, 0.29],
      [x0 + 1.01, 0.46], [x0 + 0.91, 0.66], [x0 + 0.68, h2],
      [x0, h2],
    ]);
    const hole = new THREE.Path();
    hole.moveTo(x0 + 0.33, 0.17);
    hole.lineTo(x0 + 0.60, 0.17);
    hole.lineTo(x0 + 0.68, 0.29);
    hole.lineTo(x0 + 0.68, 0.40);
    hole.lineTo(x0 + 0.60, 0.48);
    hole.lineTo(x0 + 0.33, 0.48);
    hole.closePath();
    s.holes.push(hole);
    shapes.push(s);
  }

  return shapes;
}

function makeHighContrastNeonShader(THREE) {
  // Deep sculptural metallic sides + richly saturated, razor-legible Pink -> Purple -> Cyan front face
  // with sharp bevel highlights (NEVER white-washed or blurred into the backdrop!).
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec3 vPos;
      varying vec3 vNorm;
      varying vec3 vView;
      void main() {
        vPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNorm = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      varying vec3 vNorm;
      varying vec3 vView;
      uniform float uTime;
      void main() {
        float u = clamp((vPos.x + 2.75) / 5.75, 0.0, 1.0);
        float v = clamp((vPos.y + 0.80) / 1.60, 0.0, 1.0);

        // Rich jewel-saturated K-Pop neon gradient (Pink -> Electric Purple -> Electric Cyan-Blue)
        vec3 pink   = vec3(1.00, 0.14, 0.68);
        vec3 purple = vec3(0.56, 0.22, 1.00);
        vec3 blue   = vec3(0.06, 0.78, 1.00);
        float t = clamp(u + 0.04 * sin(uTime * 0.9 + v * 1.6), 0.0, 1.0);
        vec3 neon = t < 0.5 ? mix(pink, purple, t * 2.0) : mix(purple, blue, (t - 0.5) * 2.0);

        vec3 N = normalize(vNorm);
        vec3 V = normalize(vView);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.4);

        // Distinct geometric separation between:
        // 1. Front face (rich glossy dark-enamel + bright vibrant neon fill + sleek diagonal chrome sheen)
        // 2. Bevel chamfer (crisp luminous neon edge catching rim light -> ultra-readable letter contours!)
        // 3. Deep 3D extruded side wall (dark obsidian-chrome tint -> unmistakable 3D sculptural depth!)
        float isFront = smoothstep(0.84, 0.96, abs(N.z));
        float isSide  = smoothstep(0.32, 0.08, abs(N.z));
        float isBevel = clamp(1.0 - isFront - isSide, 0.0, 1.0);

        float sheenPos = fract(uTime * 0.24) * 2.4 - 0.7;
        float sheen = exp(-pow((u * 1.1 - v * 0.3 - sheenPos) * 8.5, 2.0));

        // Top-to-bottom glossy chrome lighting across the front face
        vec3 frontCol = neon * (0.58 + 0.42 * v) + vec3(0.95, 0.92, 1.0) * sheen * 0.45;
        // Razor-crisp bright neon chamfer outlining every stroke!
        vec3 bevelCol = mix(neon * 1.48, vec3(1.0, 0.96, 1.0), 0.28);
        // Dark sculpted 3D extrusion sides catching colored reflection
        vec3 sideCol  = neon * (0.14 + 0.22 * max(N.y, 0.0)) + vec3(0.03, 0.01, 0.06);

        vec3 col = frontCol * isFront + bevelCol * isBevel + sideCol * isSide;
        col += neon * fresnel * 0.40 * (1.0 - isSide * 0.6);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function makeFloorGlowTex(THREE) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const blobs = [
    { x: 140, y: 270, r: 185, col: 'rgba(255, 42, 198, 0.62)' },
    { x: 256, y: 256, r: 215, col: 'rgba(142, 62, 255, 0.56)' },
    { x: 372, y: 270, r: 185, col: 'rgba(24, 212, 255, 0.62)' },
  ];
  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.r);
    g.addColorStop(0, b.col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function buildLogoHub({ THREE }) {
  const root = new THREE.Group();
  root.name = 'Bay_KTap_Home';

  // 1. Deep Obsidian-Velvet Curved Concert Backdrop Wall (fills full frustum edge-to-edge, zero top gap!)
  const wallGeo = new THREE.PlaneGeometry(4.2, 7.8, 16, 1);
  // Subtle concave curve matching neighboring photoreal diorama bays
  const wp = wallGeo.attributes.position;
  for (let i = 0; i < wp.count; i++) {
    const x = wp.getX(i);
    wp.setZ(i, -0.35 + (x * x) * 0.06);
  }
  wallGeo.computeVertexNormals();

  const wallMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = vUv - 0.5;
        // Deep midnight obsidian-indigo concert backdrop — rich, luxurious, ZERO foggy lavender wash!
        vec3 col = mix(vec3(0.012, 0.006, 0.032), vec3(0.042, 0.012, 0.095), smoothstep(0.55, 0.05, abs(p.y)));

        // Subtle atmospheric pink/cyan arena aura strictly in the outer corners & lower stage reflection
        float pinkSide = exp(-pow((vUv.x - 0.14) * 3.4, 2.0) - pow((vUv.y - 0.52) * 2.5, 2.0));
        float cyanSide = exp(-pow((vUv.x - 0.86) * 3.4, 2.0) - pow((vUv.y - 0.52) * 2.5, 2.0));
        col += vec3(0.16, 0.015, 0.13) * pinkSide * (0.85 + 0.15 * sin(uTime * 0.9));
        col += vec3(0.01, 0.11, 0.19) * cyanSide * (0.85 + 0.15 * cos(uTime * 0.8));

        // Delicate high-contrast volumetric laser shafts behind the outer edges (keep center dark for readability!)
        float beamL = exp(-pow((vUv.x - 0.16 - (1.0 - vUv.y) * 0.22) * 18.0, 2.0)) * smoothstep(0.15, 0.85, vUv.y);
        float beamR = exp(-pow((vUv.x - 0.84 + (1.0 - vUv.y) * 0.22) * 18.0, 2.0)) * smoothstep(0.15, 0.85, vUv.y);
        col += vec3(0.32, 0.05, 0.28) * beamL * 0.35;
        col += vec3(0.04, 0.24, 0.38) * beamR * 0.35;

        // Subtle dark stage center vignette directly behind the 3D K-TAP letters so they POP razor-sharp!
        float centerDark = exp(-pow(p.x * 3.2, 2.0) - pow((p.y - 0.04) * 4.5, 2.0));
        col *= 1.0 - centerDark * 0.55;

        // Smooth edge fade into the dark obsidian arena divider columns
        float edgeFade = smoothstep(0.50, 0.44, abs(p.x));
        col *= 0.25 + 0.75 * edgeFade;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const backWall = new THREE.Mesh(wallGeo, wallMat);
  backWall.position.set(0, 0.0, -1.6);
  root.add(backWall);

  // 2. Sculptural 3D Beveled "K ✦ T A P" Logo Assembly (protruding proudly forward in real 3D Z!)
  const logoGroup = new THREE.Group();
  const shapes = makeLetterShapes(THREE);
  const letterGeos = shapes.map((sh) => {
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.56,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.042,
      bevelThickness: 0.056,
    });
    g.translate(-0.14, 0, -0.28);
    return g;
  });
  const logoGeo = safeMerge(letterGeos);
  const logoMat = makeHighContrastNeonShader(THREE);
  const logoMesh = new THREE.Mesh(logoGeo, logoMat);
  logoGroup.add(logoMesh);

  // Crisp subtle neon underline accent bar
  const barGeo = new THREE.BoxGeometry(5.15, 0.048, 0.08);
  const barMat = new THREE.MeshBasicMaterial({ color: 0x38e6ff });
  const barMesh = new THREE.Mesh(barGeo, barMat);
  barMesh.position.set(0.0, -1.06, 0.04);
  logoGroup.add(barMesh);

  logoGroup.scale.setScalar(0.315);
  logoGroup.position.set(0, 0.22, 0.55); // floats well forward in true 3D depth with clean margin from edge chevrons!
  root.add(logoGroup);

  // 3. Twin Orbiting Holographic Neon Portal Rings positioned BEHIND the logo in 3D depth!
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.96, 0.015, 14, 72),
    new THREE.MeshBasicMaterial({ color: 0xff36cc }),
  );
  ring1.position.set(0, 0.22, -0.25);
  root.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.13, 0.011, 14, 72),
    new THREE.MeshBasicMaterial({ color: 0x20e2ff }),
  );
  ring2.position.set(0, 0.22, -0.58);
  ring2.rotation.x = 0.28;
  ring2.rotation.y = -0.22;
  root.add(ring2);

  // 4. Vibrant Pink/Purple/Cyan Floor Reflection Pool sitting on the shared obsidian arena floor (y = -2.25)
  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.8),
    new THREE.MeshBasicMaterial({
      map: makeFloorGlowTex(THREE), transparent: true, opacity: 0.90,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.set(0, -2.22, 0.55);
  root.add(floorGlow);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(1.18, 1.22, 64),
    new THREE.MeshBasicMaterial({ color: 0xa65bff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(0, -2.21, 0.20);
  root.add(floorRing);

  // 5. Floating 3D K-Pop 4-Point Diamond Stardust Sparkles inside the 3D bay volume!
  const nSpk = 48;
  const spPos = new Float32Array(nSpk * 3);
  const spSz = new Float32Array(nSpk);
  const spPh = new Float32Array(nSpk);
  const spCol = new Float32Array(nSpk * 3);
  const cTmp = new THREE.Color();
  for (let i = 0; i < nSpk; i++) {
    spPos[i * 3] = (Math.random() - 0.5) * 3.1;
    spPos[i * 3 + 1] = (Math.random() - 0.5) * 4.6;
    spPos[i * 3 + 2] = -0.9 + Math.random() * 2.4;
    spSz[i] = 6.5 + Math.random() * 14.0;
    spPh[i] = Math.random() * 12.0;
    cTmp.setHex(i % 4 === 0 ? 0xffffff : i % 4 === 1 ? 0xff4fd8 : i % 4 === 2 ? 0xa65bff : 0x38e6ff);
    spCol[i * 3] = cTmp.r; spCol[i * 3 + 1] = cTmp.g; spCol[i * 3 + 2] = cTmp.b;
  }
  const spGeo = new THREE.BufferGeometry();
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(spSz, 1));
  spGeo.setAttribute('aPhase', new THREE.BufferAttribute(spPh, 1));
  spGeo.setAttribute('aColor', new THREE.BufferAttribute(spCol, 3));
  const spUniforms = { uTime: { value: 0 }, uDpr: { value: Math.min(devicePixelRatio || 1, 2) } };
  const spMat = new THREE.ShaderMaterial({
    uniforms: spUniforms,
    vertexShader: `
      attribute float aSize;
      attribute float aPhase;
      attribute vec3 aColor;
      uniform float uTime;
      uniform float uDpr;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 0.8 + aPhase) * 0.14;
        p.x += cos(uTime * 0.55 + aPhase) * 0.08;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.45 + 0.55 * sin(uTime * 2.5 + aPhase * 3.0);
        gl_PointSize = aSize * uDpr * (9.5 / max(-mv.z, 1.0)) * (0.7 + 0.4 * tw);
        vColor = aColor; vTw = tw;
      }
    `,
    fragmentShader: `
      precision highp float;
      varying vec3 vColor;
      varying float vTw;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float star = exp(-abs(p.x) * 15.0) * exp(-abs(p.y) * 2.4) +
                     exp(-abs(p.y) * 15.0) * exp(-abs(p.x) * 2.4);
        float core = exp(-r * r * 12.0);
        float a = (star + core * 0.9) * vTw;
        gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.7) * a, 1.0);
      }
    `,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  root.add(new THREE.Points(spGeo, spMat));

  return {
    root,
    bloom: { strength: 0.34, radius: 0.42, threshold: 0.94 },
    exposure: 1.00,
    update(time, dt, ctx = {}) {
      wallMat.uniforms.uTime.value = time;
      logoMat.uniforms.uTime.value = time;
      spUniforms.uTime.value = time;
      if (ctx.dpr) spUniforms.uDpr.value = ctx.dpr;

      // Sculptural 3D hover + subtle 3D yaw turn so depth bevels gleam!
      logoGroup.position.y = 0.22 + Math.sin(time * 1.45) * 0.06;
      logoGroup.rotation.y = Math.sin(time * 0.72) * 0.20;
      logoGroup.rotation.x = Math.sin(time * 0.95) * 0.05;

      ring1.rotation.z = time * 0.32;
      ring1.rotation.x = Math.sin(time * 0.5) * 0.20;
      ring2.rotation.z = -time * 0.24;
      ring2.rotation.y = -0.22 + Math.cos(time * 0.45) * 0.24;
    },
  };
}

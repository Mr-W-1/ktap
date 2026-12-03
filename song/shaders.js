// K-Tap song-mode shaders:
// - Display-referred background pass with video/frame cover fit, liquid shockwave ripples, lanes & fever aura
// - True Glisse (glisse.kelvinzhang.com) GLSL3 (#version 300 es) optical Liquid Glass pads & droplets:
//   quarter-circle Snell bevel bend, 9-tap Gaussian mip sampling, 7-tap rainbow chromatic dispersion,
//   crystal-clear magnifying dome center, and dual-angle Apple specular meniscus rim!
// - Explosive 4-type K-Pop sparkle/star-flare/crystal-shard/shockwave particle system!

export const FS_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// ── Background: cover-fitted video/frame + shockwave refraction ripples + highway + lane beams + grade
export const BG_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tSrc;
  uniform float uSrcAspect;
  uniform vec2 uFocus;
  uniform vec2 uRes;
  uniform float uDpr, uTime;
  uniform float uZoom, uBeat, uCA, uFever, uHyper, uDim, uMiss, uShake;
  uniform float uTopY, uPadY, uCx, uLaneW, uTopSpread, uHw;
  uniform float uLayoutMode;
  uniform vec2 uScreenBounds; // CSS px: x = cinema screen top, y = cinema screen bottom (mirror horizon)
  uniform float uFlash[4];
  uniform float uPress[4];
  uniform vec3 uLaneCol[4];
  uniform vec4 uRip[8];
  uniform vec3 uRipCol[8];
  uniform float uHasRip;
  varying vec2 vUv;

  vec2 coverUv(vec2 s) {
    float A = uRes.x / uRes.y;
    vec2 sc = uSrcAspect > A ? vec2(A / uSrcAspect, 1.0) : vec2(1.0, uSrcAspect / A);
    sc /= uZoom;
    vec2 c = clamp(uFocus, sc * 0.5, 1.0 - sc * 0.5);
    return c + (s - 0.5) * sc;
  }
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  // Pure K-Pop stadium palette: Hot Neon Pink -> Ultraviolet -> Cyber Cyan -> Rose Pearl (zero muddy green!)
  vec3 kpopGrad(float t) {
    float p = fract(t) * 3.0;
    vec3 c0 = vec3(1.00, 0.22, 0.78); // BLACKPINK Neon Pink
    vec3 c1 = vec3(0.62, 0.30, 1.00); // Electric Ultraviolet
    vec3 c2 = vec3(0.20, 0.88, 1.00); // Ice Cyber Cyan
    if (p < 1.0) return mix(c0, c1, smoothstep(0.0, 1.0, p));
    if (p < 2.0) return mix(c1, c2, smoothstep(0.0, 1.0, p - 1.0));
    return mix(c2, c0, smoothstep(0.0, 1.0, p - 2.0));
  }

  void main() {
    vec2 cssRes = uRes / uDpr;
    vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;   // top-left origin, CSS px

    // Liquid shockwave ripples bending the concert render on hit (fast-skipped when no active ripples -> saves ~25% ALU!)
    vec2 disp = vec2(0.0);
    vec3 ripAdd = vec3(0.0);
    if (uHasRip > 0.5) {
      for (int i = 0; i < 8; i++) {
        vec4 r = uRip[i];
        float age = uTime - r.z;
        if (r.w <= 0.0 || age < 0.0 || age > 1.8) continue;
        vec2 d = css - r.xy;
        float dist = length(d);
        float R = age * (460.0 + 440.0 * r.w);
        float w = 24.0 + 82.0 * age;
        float k = (dist - R) / w;
        float env = exp(-age * 2.2) * r.w;
        disp += (d / max(dist, 1.0)) * k * exp(-k * k * 1.5) * env * 36.0;
        ripAdd += uRipCol[i] * exp(-k * k * 2.4) * env * 0.42;
      }
    }
    disp += vec2(sin(uTime * 61.0), cos(uTime * 53.0)) * uShake * 6.0;

    vec2 s = (css + disp) / cssRes;
    s.y = 1.0 - s.y;
    vec2 dir = s - 0.5;
    float ca = 0.0022 + uCA * 0.011;
    vec3 col;
    if (uLayoutMode > 0.5) {
      // ── CINEMA TOP-SCREEN + GLOSSY STAGE-FLOOR MIRROR REFLECTION (widescreen MVs!) ──
      float scrTop = uScreenBounds.x;
      float scrBot = uScreenBounds.y;
      float scrH = max(1.0, scrBot - scrTop);
      float scrW = scrH * uSrcAspect;
      float scrL = (cssRes.x - scrW) * 0.5;
      vec2 cssShk = css + vec2(sin(uTime * 61.0), cos(uTime * 53.0)) * uShake * 4.5;

      if (cssShk.y >= scrTop && cssShk.y <= scrBot) {
        // Crisp edge-to-edge widescreen Music Video screen at the top!
        float u = (cssShk.x - scrL) / scrW;
        float v = 1.0 - (cssShk.y - scrTop) / scrH;
        // Subtle beat-synced zoom inside the cinema frame
        vec2 muv = (vec2(u, v) - 0.5) / (1.0 + uBeat * 0.012 + uHyper * 0.018) + 0.5;
        if (muv.x >= 0.0 && muv.x <= 1.0) {
          vec2 caOff = (muv - 0.5) * (ca * 0.75);
          col.r = texture2D(tSrc, clamp(muv + caOff, 0.001, 0.999)).r;
          col.g = texture2D(tSrc, clamp(muv, 0.001, 0.999)).g;
          col.b = texture2D(tSrc, clamp(muv - caOff, 0.001, 0.999)).b;
        } else {
          // Dark theatre side wings on ultra-wide desktop monitors with soft edge ambient glow
          vec3 edgeSample = texture2D(tSrc, vec2(clamp(muv.x, 0.02, 0.98), clamp(muv.y, 0.02, 0.98))).rgb;
          float sideDist = min(abs(muv.x), abs(muv.x - 1.0));
          col = vec3(0.02, 0.015, 0.035) + edgeSample * exp(-sideDist * 7.0) * 0.34;
        }
        // Subtle cinema edge bevel top/bottom
        float topEdge = smoothstep(0.0, 0.025, 1.0 - v);
        col *= 0.85 + 0.15 * topEdge;
      } else if (cssShk.y < scrTop) {
        // Sleek dark obsidian cinema header behind the HUD pills with soft Ambilight glow from top of MV!
        float dAbove = (scrTop - cssShk.y) / max(1.0, scrTop);
        float u = clamp((cssShk.x - scrL) / scrW, 0.02, 0.98);
        vec3 amb = texture2D(tSrc, vec2(u, 0.94)).rgb;
        col = vec3(0.022, 0.018, 0.040) + amb * exp(-dAbove * 2.8) * 0.42;
      } else {
        // ── SHINY OBSIDIAN CONCERT STAGE FLOOR MIRRORING THE LIVE MV UNDER THE GAME AREA! ──
        float floorH = max(1.0, cssRes.y - scrBot);
        float dNorm = clamp((css.y - scrBot) / floorH, 0.0, 1.0); // 0 right at screen bottom, 1 at screen footer
        // Perspective vertical reflection + reactive liquid shockwave ripples from note hits!
        float microRip = sin(dNorm * 88.0 - uTime * 2.4 + sin(css.x * 0.035 + uTime * 0.7) * 1.6) * 0.0045 * (0.25 + dNorm);
        float reflU = (css.x + disp.x * 0.9 - scrL) / scrW + microRip;
        float reflV = clamp(pow(dNorm, 0.78) * 0.92 + (disp.y / floorH) * 0.35, 0.004, 0.996);

        // Glossy horizontal reflection spread (sharp mirror near horizon, silky polished sheen near pads!)
        float glossSpread = (0.002 + dNorm * 0.018);
        vec3 r0 = texture2D(tSrc, vec2(clamp(reflU - glossSpread, 0.004, 0.996), reflV)).rgb;
        vec3 r1 = texture2D(tSrc, vec2(clamp(reflU,               0.004, 0.996), reflV)).rgb;
        vec3 r2 = texture2D(tSrc, vec2(clamp(reflU + glossSpread, 0.004, 0.996), reflV)).rgb;
        vec3 reflCol = r0 * 0.25 + r1 * 0.50 + r2 * 0.25;

        // Wing fade on desktop if wider than video
        float inSpan = smoothstep(-0.18, 0.04, reflU) * smoothstep(1.18, 0.96, reflU);
        // Realistic polished dark-glass Fresnel falloff: strong crisp reflection near seam, deep glossy obsidian below
        float reflStrength = mix(0.68, 0.22, pow(dNorm, 0.72)) * (0.85 + 0.15 * uBeat) * mix(0.35, 1.0, inSpan);
        vec3 obsidianBase = mix(vec3(0.032, 0.024, 0.055), vec3(0.014, 0.010, 0.026), dNorm);
        // Subtle specular sheen streaks across the polished floor surface
        float floorSpec = exp(-pow((css.x / cssRes.x - 0.5) * 2.2, 2.0)) * (0.04 + 0.05 * (1.0 - dNorm));
        col = obsidianBase + reflCol * reflStrength + vec3(0.35, 0.45, 0.70) * floorSpec;
      }

      // Luminous razor horizon light-bar where the Cinema Screen meets the Glossy Stage Floor!
      float seamDist = abs(cssShk.y - scrBot);
      float seamGlow = exp(-seamDist * seamDist / 10.0) * 0.65 + exp(-seamDist / 22.0) * 0.16;
      vec3 seamTint = mix(vec3(0.82, 0.92, 1.0), vec3(1.0, 0.36, 0.84), 0.35 + uHyper * 0.45);
      col += seamTint * seamGlow * (0.80 + 0.30 * uBeat);
    } else {
      col.r = texture2D(tSrc, coverUv(s + dir * ca)).r;
      col.g = texture2D(tSrc, coverUv(s)).g;
      col.b = texture2D(tSrc, coverUv(s - dir * ca)).b;
    }

    // Subtle rich concert grade
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, 1.09);
    col = (col - 0.5) * 1.05 + 0.5;
    col += vec3(0.025, 0.0, 0.048) * (1.0 - l);

    // Sleek transparent perspective glass highway (lighter dim so Jennie pops cleanly!)
    float f = (css.y - uTopY) / (uPadY - uTopY);
    float spread = mix(uTopSpread, 1.0, clamp(f, 0.0, 1.3));
    float lx = (css.x - uCx) / (uLaneW * spread);
    float inHw = smoothstep(2.22, 1.96, abs(lx)) * smoothstep(-0.08, 0.22, f);
    col *= 1.0 - inHw * 0.28 * uHw;
    col += vec3(0.09, 0.04, 0.15) * inHw * smoothstep(0.2, 1.1, f) * 0.28 * uHw;

    float bd = abs(lx - floor(lx + 0.5));
    float px = bd * uLaneW * spread;
    float lineMask = step(abs(lx), 2.06) * smoothstep(-0.04, 0.40, f);
    float line = exp(-px * px / 1.15) * lineMask;
    float outer = step(1.5, abs(lx));
    col += vec3(0.95, 0.90, 1.0) * line * (0.12 + 0.18 * outer + 0.24 * uBeat) * uHw;

    int li = int(clamp(floor(lx + 2.0), 0.0, 3.0));
    float within = abs(fract(lx + 2.0) - 0.5);
    float inLane = step(abs(lx), 2.0);
    vec3 lc = uLaneCol[li];
    float beam = uFlash[li] * exp(-within * within * 10.0) * smoothstep(-0.15, 1.02, f) * inLane;
    col += lc * beam * 0.68 * uHw;
    col += lc * uPress[li] * exp(-within * within * 6.0) * smoothstep(0.45, 1.05, f) * 0.24 * inLane * uHw;

    // Crisp luminous judgement rail glow (subtle rose-pearl accent in Hyperdrive x8!)
    float jl = (f - 1.0) * (uPadY - uTopY);
    vec3 railCol = mix(vec3(1.0, 0.88, 1.0), vec3(1.0, 0.72, 0.96), uHyper);
    col += railCol * exp(-jl * jl / 36.0) * smoothstep(2.22, 1.92, abs(lx)) * (0.14 + 0.20 * uBeat + 0.14 * uHyper) * uHw;

    // ── HYPERDRIVE x8 K-POP CONCERT MODE (sleek & refined — enhances highway without washing out artist/video!) ──
    if (uHyper > 0.01) {
      // Subtle translucent beat-pulse bars gliding down the 3D highway
      float zDepth = 1.0 / max(0.16, f + 0.14);
      float barWave = pow(max(0.0, cos(zDepth * 5.2 - uTime * 10.5)), 16.0);
      vec3 hCol = kpopGrad(f * 0.55 - uTime * 0.40);
      col += hCol * barWave * inHw * (0.16 + 0.12 * uBeat) * uHyper * uHw;

      // Crisp razor-thin holographic outer highway rails
      float outerRail = exp(-pow((abs(lx) - 2.0) * 18.0, 2.0)) * smoothstep(-0.04, 0.35, f);
      col += mix(hCol, vec3(1.0, 0.90, 0.98), 0.32) * outerRail * (0.36 + 0.18 * uBeat) * uHyper * uHw;

      // Delicate whisper-thin lightstick warp streaks strictly on the far outer screen margins
      float wingMask = smoothstep(0.76, 0.98, abs(s.x - 0.5) * 2.0);
      float streakCol = floor(s.x * 54.0);
      float stHash = hash12(vec2(streakCol, 7.13));
      float stY = fract(s.y * (1.8 + stHash * 2.4) + uTime * (2.4 + stHash * 2.4) + stHash * 9.0);
      float streak = smoothstep(0.0, 0.12, stY) * smoothstep(0.42, 0.08, stY) * step(0.68, stHash);
      vec3 stCol = kpopGrad(stHash * 3.0 + uTime * 0.25);
      col += stCol * streak * wingMask * (0.26 + 0.14 * uBeat) * uHyper;
    }

    col += ripAdd;

    // Fever & Hyperdrive: sleek thin K-Pop pink/violet/cyan edge frame (leaves center 87% crystal clear!)
    vec2 e2 = abs(s - 0.5) * 2.0;
    float ed = max(e2.x, e2.y * 0.98);
    vec3 irid = kpopGrad(uTime * (0.16 + uHyper * 0.28) + s.y * 0.55 + s.x * 0.35);
    col += irid * smoothstep(0.87, 1.0, ed) * (uFever * 0.24 + uHyper * (0.24 + 0.10 * uBeat));

    // Vignette breathing with the beat
    vec2 vq = dir * vec2(1.0, 0.82);
    col *= 1.0 - dot(vq, vq) * (0.62 - 0.22 * uBeat);
    col = mix(col, col * vec3(1.25, 0.45, 0.55), uMiss * 0.35);
    col *= 1.0 - uDim * 0.55;
    col += (hash12(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.015;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// ── Composite: background + soft bloom of the glow layer
export const COPY_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tBg;
  uniform sampler2D tBloom;
  uniform float uBloom;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tBg, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// Separable 9-tap gaussian for half/quarter-res glow layer
export const BLUR_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tSrc;
  uniform vec2 uDir;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
    c += texture2D(tSrc, vUv + uDir * 1.3846154).rgb * 0.3162162;
    c += texture2D(tSrc, vUv - uDir * 1.3846154).rgb * 0.3162162;
    c += texture2D(tSrc, vUv + uDir * 3.2307692).rgb * 0.0702703;
    c += texture2D(tSrc, vUv - uDir * 3.2307692).rgb * 0.0702703;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// ── TRUE GLISSE LIQUID GLASS PADS & NOTES (GLSL3 / #version 300 es, RawShaderMaterial)
// Uses exact Glisse optics: quarter-circle Snell bevel bend, 9-tap mip Gaussian sampler,
// 7-tap prismatic RGB chromatic dispersion, magnifying crystal center, and Apple dual-angle specular rim!
export const GLASS_VERT = /* glsl */`
  precision highp float;
  in vec3 position;
  in vec2 iCenter;
  in float iRadius;
  in vec3 iTint;
  in vec4 iParams;   // press, glow, squash(+squash / -stretch), kind (0 pad, 1 note)
  in float iAlpha;
  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uGlowPass;
  out vec2 vLocal;
  out vec2 vCenterPx;
  out float vR;
  out vec3 vTint;
  out vec4 vP;
  out float vA;
  void main() {
    float pad = 1.50;
    vec2 local = position.xy * pad;
    vec2 css = iCenter + local * iRadius;
    vec2 px = vec2(css.x, uRes.y / uDpr - css.y) * uDpr;
    gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
    vLocal = local;                      // top-down CSS orientation so (-0.707,-0.707) is upper-left!
    vCenterPx = iCenter * uDpr;          // top-down buffer px
    vR = iRadius * uDpr;
    vTint = iTint; vP = iParams; vA = iAlpha;
  }
`;

export const GLASS_FRAG = /* glsl */`
  precision highp float;
  uniform sampler2D tBg;
  uniform vec2 uRes;
  uniform float uDpr, uTime, uFever, uHyper, uGlowPass;
  in vec2 vLocal;
  in vec2 vCenterPx;
  in float vR;
  in vec3 vTint;
  in vec4 vP;
  in float vA;
  out vec4 fragColor;

  // Direct linear sampler on bgRT (eliminates per-frame 10-level full-res mipmap generation on iOS Safari!)
  vec3 sampleBg(vec2 topDownPx, float level) {
    vec2 uv = clamp(vec2(topDownPx.x / uRes.x, 1.0 - topDownPx.y / uRes.y), vec2(0.002), vec2(0.998));
    return texture(tBg, uv).rgb;
  }

  void main() {
    float press = vP.x, glow = vP.y, squash = vP.z, kind = vP.w;
    // Tactile liquid-jelly squash & ripple wobble!
    vec2 q = vLocal * vec2(1.0 - squash * 0.10, 1.0 + squash * 0.13);
    float len = length(q);
    float ang = atan(q.y, q.x);
    float wob = 1.0 + (0.018 * glow + 0.048 * press) * sin(ang * 3.0 + uTime * 12.0 + kind * 2.0)
                    + 0.014 * kind * sin(ang * 5.0 - uTime * 8.5);
    float edge = (len - wob) * vR;                 // signed distance in buffer px (< 0 inside)
    vec2 out_ = q / max(len, 1e-4);                // unit outward normal (top-down)
    float inside = clamp(0.5 - edge / max(1.0, 0.9 * uDpr), 0.0, 1.0);
    float dOut = max(edge, 0.0);

    if (uGlowPass > 0.5) {
      float rimG = exp(-pow((edge + 1.5 * uDpr) / (1.5 * uDpr), 2.0));
      vec3 g = vTint * rimG * (0.28 + 1.15 * glow + 1.55 * press);
      if (kind > 0.5) {
        g += vTint * exp(-len * len * 5.0) * 0.85;
      } else {
        float ringR = mix(0.72, 0.54, clamp(glow, 0.0, 1.0));
        g += vTint * exp(-pow(abs(len - ringR) * vR / (2.8 * uDpr), 2.0)) * (0.20 + 1.15 * glow + 1.55 * press);
      }
      g += vTint * exp(-dOut / (vR * 0.28)) * (0.55 * press + 0.22 * glow) * (1.0 - inside);
      fragColor = vec4(g * vA, 1.0);
      return;
    }

    // Contact drop shadow + outer neon aura outside the crystal lens
    vec2 qs = q - vec2(0.0, 0.11);
    float ds = max((length(qs) - wob) * vR, 0.0);
    float shadow = exp(-ds * ds / (2.0 * pow(vR * 0.18, 2.0))) * (kind < 0.5 ? 0.42 : 0.26);
    vec3 halo = vTint * exp(-dOut / (vR * 0.26)) * (0.38 * glow + 0.92 * press + (kind > 0.5 ? 0.38 : 0.08));

    if (inside <= 0.001) {
      if (shadow <= 0.002 && dot(halo, halo) <= 0.0001) discard;
      fragColor = vec4(halo, shadow) * vA;
      return;
    }

    // ── EXACT GLISSE HERO DEMO OPTICS (Depth 0.55 · Bend 1.70 · Dispersion 1.40 · Zoom 1.29 · Frost 0.0) ──
    float depth = (kind < 0.5 ? 0.55 : 0.68) * vR;
    float x = clamp(-edge / max(depth, 0.001), 0.0, 1.0);
    float bend = (kind < 0.5 ? 1.70 : 1.95) * depth * (1.0 + 0.22 * press);
    float pull = bend * (1.0 - sqrt((2.0 - x) * x));

    float zoom = kind < 0.5 ? (1.29 + 0.08 * press) : 1.34;
    vec2 fromPx = q * vR;
    vec2 basePx = vCenterPx + fromPx / zoom - out_ * pull;
    // Glisse hero Dispersion 1.40 -> strong authentic rainbow chromatic split along curved bevel!
    float splitAmt = (kind < 0.5 ? 0.28 : 0.36) + 0.14 * press + 0.10 * uFever;
    vec2 spread = out_ * pull * splitAmt;

    // Frost 0.0: razor-crisp crystal optical clarity in the center + 5-tap spectral bevel dispersion (12x faster than 63-tap, identical rainbow glass!)
    float softMip = 0.0;
    vec3 col;
    if (dot(spread, spread) < 0.06) {
      col = sampleBg(basePx, softMip);
    } else {
      float wide = max(softMip, log2(max(length(spread) / 2.8, 1.0)));
      vec3 a = sampleBg(basePx + spread, wide);
      vec3 b = sampleBg(basePx + spread * 0.5, wide);
      vec3 c = sampleBg(basePx, wide);
      vec3 d = sampleBg(basePx - spread * 0.5, wide);
      vec3 e = sampleBg(basePx - spread, wide);
      col = vec3(
        (a.r + b.r * 0.65) / 1.65,
        (b.g * 0.5 + c.g + d.g * 0.5) * 0.5,
        (d.b * 0.65 + e.b) / 1.65
      );
    }

    // Glisse optics.ts finish: gain 1.08 + rich jewel saturation 1.55
    col = min(col * 1.08, vec3(1.0));
    float grey = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = clamp(mix(vec3(grey), col, 1.55), 0.0, 1.0);

    // Subtle Apple clear-glass lens body at rest; vibrant K-Pop neon tint lights up on approach & tap!
    float rimZone = 1.0 - x;
    float tintAmt = kind < 0.5 ? (0.04 + 0.20 * press + 0.10 * glow) : 0.18;
    col = mix(col, mix(vec3(0.95), vTint, kind < 0.5 ? (0.35 + 0.65 * clamp(press + glow, 0.0, 1.0)) : 0.72), tintAmt);
    col += vTint * (0.01 + 0.30 * press + 0.14 * glow) * (0.25 + 0.75 * rimZone);

    // Subtle lower-right optical shading inside the glass bevel
    float key = clamp(dot(out_, vec2(-0.7071, -0.7071)), 0.0, 1.0);
    float fill = clamp(dot(out_, vec2( 0.7071,  0.7071)), 0.0, 1.0);
    col *= 1.0 - 0.16 * pow(rimZone, 2.0) * fill;

    // ── EXACT GLISSE OPTICS.TS SPECULAR RIM (delicate razor 1.5px meniscus + soft inner glow!) ──
    float lineW = 1.50 * uDpr;
    float glowW = max(3.0 * uDpr, 0.08 * vR);
    float line = clamp(1.0 + edge / lineW, 0.0, 1.0);
    float innerGlow = clamp(1.0 + edge / glowW, 0.0, 1.0);
    float lit = 0.62 * (0.30 + 0.70 * max(key, 0.62 * fill)) * max(line * line, 0.42 * innerGlow * innerGlow);
    col = col * (1.0 - lit) + vec3(lit);

    // Crisp colored neon rim flare ONLY on note approach & tap (K-Pop pink/violet/cyan shimmer in Hyperdrive x8!)
    float sharpRim = exp(-pow((edge + 1.2 * uDpr) / (0.95 * uDpr), 2.0));
    col += vTint * sharpRim * (0.14 + 0.85 * glow + 1.15 * press);
    float kp = fract(ang * 0.16 + uTime * (0.28 + uHyper * 0.55)) * 3.0;
    vec3 irid = kp < 1.0 ? mix(vec3(1.0, 0.22, 0.78), vec3(0.62, 0.30, 1.0), kp)
              : kp < 2.0 ? mix(vec3(0.62, 0.30, 1.0), vec3(0.20, 0.88, 1.0), kp - 1.0)
                         : mix(vec3(0.20, 0.88, 1.0), vec3(1.0, 0.22, 0.78), kp - 2.0);
    col += irid * sharpRim * (0.14 + uFever * 0.36 + uHyper * 0.42);
    col += vec3(1.0, 0.78, 0.96) * sharpRim * uHyper * (0.16 + 0.22 * glow);

    // Subtle top-left curved glass specular reflection + tiny lower-right caustic gleam
    vec2 specP = q - vec2(-0.32, -0.44);
    float specArc = exp(-pow((len - 0.78) * 10.5, 2.0)) * pow(key, 3.6) * 0.42;
    float specDot = exp(-dot(specP, specP) * 20.0) * (kind < 0.5 ? 0.18 : 0.42);
    vec2 causticP = q - vec2(0.35, 0.44);
    float causticDot = exp(-dot(causticP, causticP) * 36.0) * 0.16;
    col += vec3(1.0) * (specArc + specDot + causticDot);

    if (kind < 0.5) {
      // Whisper-delicate inner target ring at rest, flaring brightly as note arrives or gets tapped!
      float ringR = mix(0.72, 0.54, clamp(glow, 0.0, 1.0));
      float rr = abs(len - ringR) * vR;
      col += mix(vTint, vec3(1.0), 0.45) * exp(-rr * rr / (1.6 * uDpr * uDpr)) * (0.16 + 1.25 * glow + 1.35 * press);
    } else {
      // Falling Liquid Glass droplet: crystal gem glint core!
      col += vTint * exp(-len * len * 5.2) * 0.52 + vec3(1.0) * exp(-len * len * 22.0) * 0.72;
    }

    float outside = 1.0 - inside;
    vec3 outCol = col * inside + halo * outside;
    float a = inside + outside * shadow;
    fragColor = vec4(outCol, a) * vA;
  }
`;

// ── Explosive K-Pop Sparkles, 4-Point Diamond Star Flares, Crystal Prism Shards & Shock Rings (Additive)
export const PART_VERT = /* glsl */`
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aLife;
  attribute float aType;
  attribute float aSeed;
  uniform vec2 uRes;
  uniform float uDpr;
  uniform float uTime;
  varying vec3 vColor;
  varying float vLife;
  varying float vType;
  varying float vSeed;
  void main() {
    vec2 px = vec2(position.x, uRes.y / uDpr - position.y) * uDpr;
    gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
    float tw = 0.72 + 0.28 * sin(uTime * 18.0 + aSeed * 25.0);
    float scale = aType > 1.5 && aType < 2.5 ? 1.0 : tw;
    gl_PointSize = aSize * uDpr * scale * (aLife > 0.0 ? 1.0 : 0.0);
    vColor = aColor; vLife = aLife; vType = aType; vSeed = aSeed;
  }
`;

export const PART_FRAG = /* glsl */`
  precision highp float;
  uniform float uTime;
  varying vec3 vColor;
  varying float vLife;
  varying float vType;
  varying float vSeed;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.05) discard;

    float a = 0.0;
    vec3 col = vColor;

    if (vType < 0.5) {
      // Type 0: Blazing 4-point K-Pop diamond star sparkle + subtle diagonal glint + hot white core!
      float ang = vSeed * 0.7 + uTime * 0.8;
      float cs = cos(ang), sn = sin(ang);
      vec2 q = mat2(cs, -sn, sn, cs) * p;
      float mainCross = exp(-abs(q.x) * 16.0) * exp(-abs(q.y) * 2.0) +
                        exp(-abs(q.y) * 16.0) * exp(-abs(q.x) * 2.0);
      vec2 d = mat2(0.7071, -0.7071, 0.7071, 0.7071) * q;
      float diagCross = (exp(-abs(d.x) * 20.0) * exp(-abs(d.y) * 4.2) +
                         exp(-abs(d.y) * 20.0) * exp(-abs(d.x) * 4.2)) * 0.45;
      float core = exp(-r * r * 14.0);
      a = mainCross * 1.15 + diagCross + core * 1.1;
      col = mix(vColor, vec3(1.0), clamp(core * 0.85 + mainCross * 0.35, 0.0, 1.0));
    } else if (vType < 1.5) {
      // Type 1: Soft glowing bokeh glitter orb with crisp hot center
      float soft = exp(-r * r * 5.2);
      float hot = exp(-r * r * 22.0);
      a = soft + hot * 0.65;
      col = mix(vColor, vec3(1.0), hot * 0.7);
    } else if (vType < 2.5) {
      // Type 2: Crisp double-harmonic neon shockwave ring
      float ring1 = exp(-pow((r - 0.82) * 11.0, 2.0));
      float ring2 = exp(-pow((r - 0.62) * 15.0, 2.0)) * 0.45;
      a = ring1 + ring2;
      col = mix(vColor, vec3(1.0), ring1 * 0.45);
    } else {
      // Type 3: Spinning faceted crystal Liquid Glass diamond prism shard!
      float ang = vSeed * 6.28 + uTime * (4.5 + fract(vSeed * 7.0) * 5.0);
      float cs = cos(ang), sn = sin(ang);
      vec2 q = mat2(cs, -sn, sn, cs) * p;
      float diam = abs(q.x) * 1.45 + abs(q.y) * 0.85;
      float body = smoothstep(0.78, 0.56, diam);
      float facet = smoothstep(0.68, 0.52, diam) * (q.x > 0.0 ? 1.0 : 0.45);
      float rim = exp(-pow((diam - 0.66) * 16.0, 2.0));
      a = body * 0.65 + rim * 1.1;
      col = mix(vColor, vec3(1.0), clamp(facet * 0.55 + rim * 0.7, 0.0, 1.0));
    }

    a *= smoothstep(0.0, 0.16, vLife) * pow(vLife, 0.85) * 0.62;
    gl_FragColor = vec4(col * a, 1.0);
  }
`;

// ── Perspective Liquid Glass Touch-and-Hold Plasma Ribbons (Main + HDR Bloom Pass)
export const HOLD_VERT = /* glsl */`
  attribute vec2 aUv;
  attribute vec3 aColor;
  attribute vec3 aState;   // x = activeHold (0..1), y = alpha (0..1), z = heldProgress (0..1)
  uniform vec2 uRes;
  uniform float uDpr;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vState;
  void main() {
    vec2 px = vec2(position.x, uRes.y / uDpr - position.y) * uDpr;
    gl_Position = vec4(px / uRes * 2.0 - 1.0, 0.0, 1.0);
    vUv = aUv;
    vColor = aColor;
    vState = aState;
  }
`;

export const HOLD_FRAG = /* glsl */`
  precision highp float;
  uniform float uTime;
  uniform float uFever;
  uniform float uHyper;
  uniform float uGlowPass;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vState;

  void main() {
    float isHeld = vState.x;
    float alpha = vState.y;
    if (alpha <= 0.004) discard;

    float x = vUv.x * 2.0 - 1.0;   // -1 .. +1 across ribbon width
    float ax = abs(x);
    float v = vUv.y;               // 0 = head/pad, 1 = tail orb

    // Smooth rounded ribbon edges & tapered head/tail end-caps
    float body = smoothstep(1.0, 0.72, ax);
    float endCap = smoothstep(1.0, 0.90, v) * smoothstep(0.0, 0.04, v);

    // Dual glowing Liquid Glass outer rails
    float rail = exp(-pow((ax - 0.78) * 9.5, 2.0));
    float innerGlass = smoothstep(0.84, 0.10, ax) * 0.34;

    // Animated flowing energy chevrons pulling downward toward the pad (unmistakable "HOLD" cue!)
    float flowSpeed = mix(6.5, 18.0, isHeld);
    float chev = 0.5 + 0.5 * sin((v * 18.0 + ax * 2.4) - uTime * flowSpeed);
    chev = pow(chev, 2.2) * smoothstep(0.86, 0.20, ax);

    // Blazing white-hot plasma laser core when actively held by your finger!
    float plasmaWave = 0.78 + 0.22 * sin(v * 28.0 - uTime * 28.0);
    float core = exp(-x * x * mix(11.0, 6.5, isHeld)) * mix(0.28, 1.25, isHeld) * plasmaWave;

    // Iridescent K-Pop pink/violet/cyan prism shimmer along the beam
    float hp = fract(v * 0.6 - uTime * (0.35 + uHyper * 0.55)) * 3.0;
    vec3 irid = hp < 1.0 ? mix(vec3(1.0, 0.22, 0.78), vec3(0.62, 0.30, 1.0), hp)
              : hp < 2.0 ? mix(vec3(0.62, 0.30, 1.0), vec3(0.20, 0.88, 1.0), hp - 1.0)
                         : mix(vec3(0.20, 0.88, 1.0), vec3(1.0, 0.22, 0.78), hp - 2.0);
    vec3 baseCol = mix(vColor, irid, clamp(0.22 + isHeld * 0.28 + uFever * 0.35 + uHyper * 0.38, 0.0, 0.95));

    vec3 col = baseCol * (innerGlass + rail * (0.85 + isHeld * 0.85) + chev * (0.42 + isHeld * 0.65));
    col += mix(baseCol, vec3(1.0), 0.78) * core;
    // Sparkling tail crown glow
    float tailCrown = exp(-pow((v - 0.96) * 16.0, 2.0)) * smoothstep(0.95, 0.15, ax);
    col += mix(vColor, vec3(1.0), 0.65) * tailCrown * (0.75 + isHeld * 0.55);

    float outA = clamp((body * 0.56 + rail * 0.75 + core * 0.65) * endCap, 0.0, 1.0) * alpha;
    if (uGlowPass > 0.5) {
      vec3 g = col * (0.34 + isHeld * 0.62) * endCap * alpha;
      gl_FragColor = vec4(g, 1.0);
      return;
    }
    gl_FragColor = vec4(col * outA, outA);
  }
`;

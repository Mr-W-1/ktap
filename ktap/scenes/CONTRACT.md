# K-Tap lobby diorama contract

Each artist station in the K-Tap lobby is a self-contained diorama module in `ktap/scenes/<name>.js`.
The lobby places dioramas on a ring around the K-TAP logo and swipes the camera between them.

```js
export async function build({ THREE, loader, renderer, quality, onProgress }) {
  // loader  = GLTFLoader instance (paths are relative to the page: ktap/index.html and ktap/dev/scene.html
  //           both live one/two levels under the repo root, so resolve assets with
  //           new URL('../../assets/...', import.meta.url).href  — never page-relative strings)
  // quality = 'mobile' | 'high' | 'low'
  return {
    root,          // THREE.Group, everything (meshes, lights, backdrop) lives under it
    heroAnchor,    // THREE.Vector3 local feet position for the 2D hero cut-out billboard (faces +Z)
    heroHeight,    // number, metres of the cut-out on screen (≈1.75)
    view: { pos, target, fov },   // local-space portrait camera framing
    bloom: { strength, radius, threshold },  // suggested UnrealBloom settings while this station is active
    exposure,      // suggested toneMappingExposure
    update(time, dt, active),     // per-frame animation; when !active do (almost) nothing
    dispose(),
  };
}
```

## Space
- Local origin is the stage spot. **+Z points toward the lobby centre** (camera side). Camera sits at z ≤ +14.
- Keep the walkable/visible set inside |x| ≤ 24, z from −80 (far backdrop) to +14, y ≤ 70.
- Do **not** set `scene.background` / `scene.fog` (shared scene). Provide your own sky: a large back-facing
  gradient dome segment / backdrop card placed behind the set, inside the limits above. Fog-like depth
  falloff should be baked into materials/colours (or use a custom shader), not global fog.
- The lobby UI covers the **bottom ~32 %** of a portrait phone screen (song card + START button) and the
  **top ~12 %** (logo strip). Frame the hero so her feet are at ~62–66 % of screen height and her head
  around 38–42 %; the iconic landmark/skyline should fill the upper middle. Test at 393×852 (iPhone).

## Look
- K-Tap brand: neon **pink → purple → electric blue**, night time, glossy wet ground with reflections
  (fake them: mirrored emissive strips / reflection cards / env map — no Reflector render pass).
- The renderer is HDR half-float → UnrealBloom (half-res) → ACES → sRGB. Emissive neon should be
  ~2–6 linear to bloom; normal surfaces stay < 1.
- No realtime shadow maps. Use baked/fake contact shadows (radial gradient decals).
- Light count small: hemisphere + 1–2 directional + a few point lights max. Prefer emissive + env map.

## Budget (iPhone Safari, WebGL2)
- ≤ 120 draw calls, ≤ 250k triangles, ≤ ~12 MB of GLB/textures downloaded for the station.
- Merge static geometry (BufferGeometryUtils.mergeGeometries is in `three/addons/utils/`),
  use InstancedMesh for repeats, CanvasTexture for signage/LED walls (keep ≤ 1024²).
- Available addons: GLTFLoader, OrbitControls, TransformControls, Reflector, SkeletonUtils,
  BufferGeometryUtils, EffectComposer/RenderPass/ShaderPass/UnrealBloomPass/OutputPass.
  Three.js r182 at `three/three.module.min.js` (import map `three`, `three/addons/`).

## Test
- Dev server: `python3 outputs/LaLaLisa-Repo/server.py --port 8091` (already running on 8091 normally).
- Harness: `http://127.0.0.1:8091/ktap/dev/scene.html?scene=<name>` (`&clean=1` hides the UI mock, `&orbit=1` adds orbit controls).
- Screenshot in WebKit (Safari engine), iPhone portrait:
  `cd work/ktap-tools && node shot.mjs "/ktap/dev/scene.html?scene=<name>" /abs/out.png 2500`
  It prints renderer stats (calls/triangles/textures) and console errors.

// TEMP asset inspector (deleted after use). ?scene=bangkok/_inspect&asset=bangkok/district/tuk-tuk.glb&yaw=0.6
export async function build({ THREE, loader }) {
  const p = new URLSearchParams(location.search);
  const asset = p.get('asset');
  const yaw = +(p.get('yaw') || 0.6);
  const root = new THREE.Group();
  const g = await loader.loadAsync(new URL('../../../assets/' + asset, import.meta.url).href);
  const s = g.scene;
  s.rotation.y = yaw;
  root.add(s);
  s.updateMatrixWorld(true);
  { const b0 = new THREE.Box3().setFromObject(s); const sz = b0.getSize(new THREE.Vector3()); const k = 10 / Math.max(sz.x, sz.y, sz.z); window.__scale = k; s.scale.setScalar(k); s.updateMatrixWorld(true); }
  const box = new THREE.Box3().setFromObject(s);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  let tris = 0, meshes = 0; const mats = new Set(); const names = [];
  s.traverse((o) => { if (o.isMesh) { meshes++; const gg = o.geometry; tris += (gg.index ? gg.index.count : gg.attributes.position.count) / 3; [o.material].flat().forEach((m) => mats.add(m.name + (m.map ? '[map ' + (m.map.image?.width || '?') + ']' : '') + (m.emissiveMap ? '[emap]' : ''))); if (names.length < 80) names.push(o.name); } });
  window.__meshes = []; s.updateMatrixWorld(true); s.traverse((o) => { if (o.isMesh) { const b = new THREE.Box3().setFromObject(o); window.__meshes.push([o.name, [o.material].flat()[0].name, b.min.toArray().map((v) => +(v/window.__scale).toFixed(0)), b.max.toArray().map((v) => +(v/window.__scale).toFixed(0)), (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3]); } });
  window.__info = { asset, size: size.toArray().map((v) => +v.toFixed(2)), center: c.toArray().map((v) => +v.toFixed(2)), min: box.min.toArray().map((v) => +v.toFixed(2)), tris, meshes, mats: [...mats].slice(0, 60), names, anims: g.animations.length };
  root.add(new THREE.HemisphereLight(0xffffff, 0x444466, 2.0));
  const d = new THREE.DirectionalLight(0xffffff, 2.0); d.position.set(3, 5, 4); root.add(d);
  const r = Math.max(size.x, size.y, size.z);
  return {
    root, heroAnchor: new THREE.Vector3(9999, 0, 0), heroHeight: 0.01,
    view: { pos: new THREE.Vector3(c.x, c.y + r * 0.35, c.z + r * 1.6), target: c, fov: 50 },
    bloom: { strength: 0.2, radius: 0.3, threshold: 1.5 }, exposure: 1,
    update() {},
  };
}

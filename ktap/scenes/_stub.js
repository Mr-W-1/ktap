export async function build({ THREE }) {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0x221133, roughness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; root.add(floor);
  const box = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 3), new THREE.MeshStandardMaterial({ color: 0x111122, emissive: 0xff3fb4, emissiveIntensity: 2.5 }));
  box.position.set(-5, 6, -8); root.add(box);
  root.add(new THREE.HemisphereLight(0x8899ff, 0x220022, 1.2));
  return { root, heroAnchor: new THREE.Vector3(0, 0, 0), heroHeight: 1.7, view: { pos: new THREE.Vector3(0, 1.6, 7), target: new THREE.Vector3(0, 2.2, 0), fov: 50 }, update() {} };
}

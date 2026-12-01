// K-Tap Station 2: JENNIE · SEOUL GANGNAM (Full-Realism 2.5D Living Stage)
// Ultra-photorealistic stylized editorial portrait of Jennie integrated seamlessly into
// rain-slicked Gangnam COEX K-Pop Square curved 3D billboard, skyscrapers & Lotte World Tower.
import { buildRealStage } from './realstage.js';

const IMG = new URL('../assets/scenes/jennie_gangnam_real.jpg', import.meta.url).href;

export async function build() {
  return buildRealStage({
    name: 'Station_Jennie_Gangnam_Real',
    imageUrl: IMG,
    accentA: '#ff4fd8', // K-Tap electric pink-ruby
    accentB: '#38e6ff', // Gangnam electric cyan
    puddleY: 0.22,
    bloom: { strength: 0.30, radius: 0.44, threshold: 0.96 },
    exposure: 1.00,
  });
}

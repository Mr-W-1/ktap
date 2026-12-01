// K-Tap Station 1: LISA · BANGKOK (Full-Realism 2.5D Living Stage)
// Ultra-photorealistic stylized editorial portrait of Lisa integrated seamlessly into
// rain-slicked Yaowarat Chinatown neon, glowing Golden Wat Arun & Bangkok tuk-tuk night street.
import { buildRealStage } from './realstage.js';

const IMG = new URL('../assets/scenes/lisa_bangkok_real.jpg', import.meta.url).href;

export async function build() {
  return buildRealStage({
    name: 'Station_Lisa_Bangkok_Real',
    imageUrl: IMG,
    accentA: '#ffb547', // molten Thai gold
    accentB: '#ff4fd8', // Yaowarat ruby-pink neon
    puddleY: 0.21,
    bloom: { strength: 0.30, radius: 0.44, threshold: 0.96 },
    exposure: 1.00,
  });
}

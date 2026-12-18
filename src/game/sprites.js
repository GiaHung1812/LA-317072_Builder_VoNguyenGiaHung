/**
 * Asset preloader for illustrated unified coupe & rooftop barrier PNG sprites.
 * Sprites live in ./assets/sprites/ and are pre-oriented facing +X (RIGHT).
 */

const COLORS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange', 'cyan'];

const spriteCache = new Map();

function loadImage(key, src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      spriteCache.set(key, img);
      resolve(img);
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = src;
  });
}

/**
 * Preloads all unified car sprites (6 colors + stealth mystery) and barrier sprite.
 */
export async function loadAllSprites() {
  const jobs = [
    loadImage('car_mystery', './assets/sprites/car_mystery.png'),
    loadImage('prop_barrier', './assets/sprites/prop_barrier.png'),
    loadImage('prop_tunnel', './assets/sprites/prop_tunnel.png'),
  ];

  for (const color of COLORS) {
    jobs.push(loadImage(`car_${color}`, `./assets/sprites/car_${color}.png`));
  }

  await Promise.all(jobs);
}

/**
 * Returns the loaded HTMLImageElement for a car (single unified 2-tile coupe style).
 */
export function getVehicleSprite(color, isMystery) {
  if (isMystery) {
    return spriteCache.get('car_mystery') || null;
  }
  return spriteCache.get(`car_${color}`) || spriteCache.get('car_blue') || null;
}

/**
 * Returns the loaded HTMLImageElement for the concrete/steel hazard barrier.
 */
export function getBarrierSprite() {
  return spriteCache.get('prop_barrier') || null;
}

/**
 * Returns the loaded HTMLImageElement for the concrete/steel garage tunnel sprite.
 */
export function getTunnelSprite() {
  return spriteCache.get('prop_tunnel') || null;
}

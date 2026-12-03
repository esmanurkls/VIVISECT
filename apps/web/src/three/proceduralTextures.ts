import * as THREE from 'three';

/**
 * Generates an architectural skyscraper facade texture procedurally on an offscreen canvas
 * so towers feature crisp lit/unlit window bays without external asset fetches.
 */
export function createBuildingFacadeTexture(accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return new THREE.CanvasTexture(canvas);
  }

  // Matte dark architectural panel base
  ctx.fillStyle = '#121417';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle vertical structural ribs
  ctx.fillStyle = '#1b1e22';
  for (let x = 0; x < canvas.width; x += 32) {
    ctx.fillRect(x, 0, 4, canvas.height);
  }

  // Deterministic pseudo-random lit windows
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let row = 0; row < 28; row++) {
    const y = 12 + row * 18;
    // Horizontal floor slab shadow
    ctx.fillStyle = '#0c0d0f';
    ctx.fillRect(0, y - 3, canvas.width, 3);

    for (let col = 0; col < 8; col++) {
      const x = 8 + col * 32;
      const r = rand();
      if (r > 0.62) {
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.7 + rand() * 0.3;
      } else if (r > 0.38) {
        ctx.fillStyle = '#F2EFE9';
        ctx.globalAlpha = 0.28 + rand() * 0.25;
      } else {
        ctx.fillStyle = '#1d2126';
        ctx.globalAlpha = 0.9;
      }
      ctx.fillRect(x, y, 18, 10);
      ctx.globalAlpha = 1;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

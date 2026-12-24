import * as THREE from 'three';

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

/** Deterministic hash in [0, 1] for seamless tileable procedural noise */
function hash2(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  let n = Math.imul(px, 374761393) + Math.imul(py, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const sx = xf * xf * (3 - 2 * xf);
  const sy = yf * yf * (3 - 2 * yf);

  const a = hash2(xi, yi, freq, seed);
  const b = hash2(xi + 1, yi, freq, seed);
  const c = hash2(xi, yi + 1, freq, seed);
  const d = hash2(xi + 1, yi + 1, freq, seed);

  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbmTileable(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableNoise(u, v, freq, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

/** Converts a float [0..1] tileable heightmap into a tangent-space normal DataTexture via Sobel filter */
function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function scalarToRoughnessTexture(
  rough: Float32Array,
  size: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Suelo de la Catedral Gótica (512×512 PBR):
 * Losas de basalto/obsidiana con juntas biseladas, desgaste especular en el centro,
 * micro-grietas, polvo en hendiduras e incrustaciones sutiles de bronce alquímico.
 */
export function createCathedralFloorPBR(repeat = 14): PbrTextureSet {
  const size = 512;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const tiles = 4;
  const tileSize = size / tiles;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const ty = Math.floor(y / tileSize);
    const ly = (y % tileSize) / tileSize;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Stagger alternating rows slightly for masonry realism
      const stagger = (ty % 2) * (tileSize * 0.5);
      const sx = (x + stagger) % size;
      const tx = Math.floor(sx / tileSize);
      const lx = (sx % tileSize) / tileSize;

      const tileSeed = hash2(tx, ty, tiles, 17);
      const tileTone = (tileSeed - 0.5) * 14;

      // Distance to closest stone edge (for mortar groove + bevel)
      const edgeX = Math.min(lx, 1 - lx);
      const edgeY = Math.min(ly, 1 - ly);
      const edge = Math.min(edgeX, edgeY);

      const macro = fbmTileable(u, v, 8, 4, 41);
      const micro = fbmTileable(u, v, 32, 3, 97);
      const puddleMask = fbmTileable(u, v, 4, 3, 211);

      // Subtle diagonal cracks
      const crackNoise = Math.abs(fbmTileable(u * 1.1, v * 0.9, 12, 3, 307) - 0.5);
      const crack = crackNoise < 0.012 ? (0.012 - crackNoise) / 0.012 : 0;

      let h = 0.72 + (macro - 0.5) * 0.16 + (micro - 0.5) * 0.09;
      let r = 0.62 + (macro - 0.5) * 0.22;

      // Mortar & chamfered bevel
      const mortarWidth = 0.024;
      const bevelWidth = 0.062;
      let mortarFactor = 0;
      let bevelHighlight = 0;
      if (edge < mortarWidth) {
        mortarFactor = 1;
        h = 0.12 + micro * 0.08;
        r = 0.95;
      } else if (edge < bevelWidth) {
        const t = (edge - mortarWidth) / (bevelWidth - mortarWidth);
        const smooth = t * t * (3 - 2 * t);
        h = 0.18 + smooth * (h - 0.18);
        r = 0.92 - smooth * (0.92 - r);
        bevelHighlight = (1 - smooth) * 0.35;
      }

      // Apply crack indentation
      if (crack > 0 && mortarFactor === 0) {
        h -= crack * 0.32;
        r = Math.min(0.96, r + crack * 0.25);
      }

      // Damp / polished stone patches that catch moonlight & spell reflections
      const damp = Math.max(0, (puddleMask - 0.58) / 0.42);
      if (mortarFactor === 0 && damp > 0) {
        r = r * (1 - damp * 0.55) + 0.22 * (damp * 0.55);
      }

      const idx = y * size + x;
      height[idx] = Math.max(0, Math.min(1, h));
      rough[idx] = Math.max(0.18, Math.min(0.98, r));

      // Base obsidian-slate stone color with warm ash crevices
      let cr = 34 + tileTone + (macro - 0.5) * 18 + (micro - 0.5) * 10;
      let cg = 33 + tileTone + (macro - 0.5) * 16 + (micro - 0.5) * 9;
      let cb = 41 + tileTone + (macro - 0.5) * 20 + (micro - 0.5) * 11;

      if (mortarFactor > 0) {
        cr = 14 + micro * 8;
        cg = 13 + micro * 7;
        cb = 16 + micro * 8;
      } else {
        // Subtle worn edge highlight + darkened cracks
        cr += bevelHighlight * 16 - crack * 18;
        cg += bevelHighlight * 15 - crack * 18;
        cb += bevelHighlight * 18 - crack * 20;
        // Slight cool sheen on damp stone
        if (damp > 0) {
          cr -= damp * 5;
          cg -= damp * 4;
          cb += damp * 4;
        }
      }

      const pIdx = idx * 4;
      px[pIdx] = Math.max(0, Math.min(255, Math.round(cr)));
      px[pIdx + 1] = Math.max(0, Math.min(255, Math.round(cg)));
      px[pIdx + 2] = Math.max(0, Math.min(255, Math.round(cb)));
      px[pIdx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle inlaid bronze alchemical geometry engraved into the central tile junction
  ctx.save();
  ctx.strokeStyle = 'rgba(182, 140, 74, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(182, 140, 74, 0.13)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.5, size * 0.22, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + Math.cos(a) * size * 0.22, size * 0.5 + Math.sin(a) * size * 0.22);
    ctx.lineTo(size * 0.5 + Math.cos(a) * size * 0.26, size * 0.5 + Math.sin(a) * size * 0.26);
    ctx.stroke();
  }
  ctx.restore();

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = heightToNormalTexture(height, size, 3.2, repeat, repeat);
  const roughnessMap = scalarToRoughnessTexture(rough, size, repeat, repeat);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Piedra Gótica Tallada (256×256 PBR) para columnas, bancos y gólems.
 */
export function createCarvedStonePBR(): PbrTextureSet {
  const size = 256;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  const rows = 6;
  const cols = 3;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rIdx = Math.floor(v * rows);
    const rv = (v * rows) % 1;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const uStag = (u + (rIdx % 2) * (0.5 / cols)) % 1;
      const cIdx = Math.floor(uStag * cols);
      const cu = (uStag * cols) % 1;

      const blockTone = (hash2(cIdx, rIdx, 16, 53) - 0.5) * 18;
      const n1 = fbmTileable(u, v, 8, 4, 71);
      const n2 = fbmTileable(u, v, 24, 3, 139);

      const seam = Math.min(Math.min(rv, 1 - rv) * 1.4, Math.min(cu, 1 - cu));
      let h = 0.68 + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.14;
      let rVal = 0.8 + (n1 - 0.5) * 0.18;

      const inSeam = seam < 0.04;
      if (inSeam) {
        h = 0.16;
        rVal = 0.96;
      } else if (seam < 0.09) {
        const t = (seam - 0.04) / 0.05;
        h = 0.16 + t * (h - 0.16);
      }

      const idx = y * size + x;
      height[idx] = Math.max(0, Math.min(1, h));
      rough[idx] = Math.max(0.45, Math.min(0.98, rVal));

      let cr = 68 + blockTone + (n1 - 0.5) * 26 + (n2 - 0.5) * 12;
      let cg = 70 + blockTone + (n1 - 0.5) * 24 + (n2 - 0.5) * 12;
      let cb = 82 + blockTone + (n1 - 0.5) * 28 + (n2 - 0.5) * 14;
      if (inSeam) {
        cr *= 0.42;
        cg *= 0.42;
        cb *= 0.45;
      }

      const pIdx = idx * 4;
      px[pIdx] = Math.max(0, Math.min(255, Math.round(cr)));
      px[pIdx + 1] = Math.max(0, Math.min(255, Math.round(cg)));
      px[pIdx + 2] = Math.max(0, Math.min(255, Math.round(cb)));
      px[pIdx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = heightToNormalTexture(height, size, 3.0);
  const roughnessMap = scalarToRoughnessTexture(rough, size);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Acero Forjado Martillado (256×256 PBR) con micro-rayado anisotrópico,
 * abolladuras de forja y variación de rugosidad para armaduras y hojas.
 */
export function createForgedSteelPBR(): PbrTextureSet {
  const size = 256;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const px = img.data;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Anisotropic horizontal brushing + subtle hammered dimples
      const brush = tileableNoise(u, v * 0.25, 32, 19);
      const dimple = fbmTileable(u, v, 8, 3, 83);
      const grime = fbmTileable(u, v, 16, 2, 151);

      const h = 0.5 + (dimple - 0.5) * 0.35 + (brush - 0.5) * 0.22;
      const rVal = 0.22 + (1 - dimple) * 0.24 + grime * 0.14;

      const idx = y * size + x;
      height[idx] = Math.max(0, Math.min(1, h));
      rough[idx] = Math.max(0.14, Math.min(0.68, rVal));

      const base = 148 + (dimple - 0.5) * 42 + (brush - 0.5) * 28 - grime * 18;
      const pIdx = idx * 4;
      px[pIdx] = Math.max(0, Math.min(255, Math.round(base * 0.94)));
      px[pIdx + 1] = Math.max(0, Math.min(255, Math.round(base * 0.98)));
      px[pIdx + 2] = Math.max(0, Math.min(255, Math.round(base * 1.08)));
      px[pIdx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const normalMap = heightToNormalTexture(height, size, 2.2);
  const roughnessMap = scalarToRoughnessTexture(rough, size);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose() {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Tejido de Terciopelo / Tela Pesada (128×128 normal + roughness) para capas, túnicas y alfombra.
 */
export function createClothWeaveMaps(): {
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
} {
  const size = 128;
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = Math.sin(u * Math.PI * 64) * 0.5 + 0.5;
      const weft = Math.sin(v * Math.PI * 64) * 0.5 + 0.5;
      const weave = ((x + y) & 1 ? warp : weft) * 0.35 + fbmTileable(u, v, 8, 2, 199) * 0.65;
      const idx = y * size + x;
      height[idx] = weave;
      rough[idx] = 0.72 + (1 - weave) * 0.22;
    }
  }

  const normalMap = heightToNormalTexture(height, size, 1.8, 3, 3);
  const roughnessMap = scalarToRoughnessTexture(rough, size, 3, 3);
  return {
    normalMap,
    roughnessMap,
    dispose() {
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Textura de Alfombra Real Carmesí con bordado gótico dorado para la nave central.
 */
export function createCathedralRunnerTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base crimson velvet gradient
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#2a090d');
  grad.addColorStop(0.12, '#4c1118');
  grad.addColorStop(0.5, '#5c151d');
  grad.addColorStop(0.88, '#4c1118');
  grad.addColorStop(1, '#2a090d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle weathered cloth wear & ash stains
  for (let i = 0; i < 600; i++) {
    const rx = hash2(i, 3, 997, 11) * w;
    const ry = hash2(i, 7, 997, 29) * h;
    const rad = 4 + hash2(i, 13, 997, 43) * 18;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(12, 8, 12, 0.08)' : 'rgba(130, 35, 42, 0.06)';
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold embroidered double border stripes
  ctx.fillStyle = '#b48a42';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);
  ctx.fillStyle = 'rgba(210, 168, 86, 0.55)';
  ctx.fillRect(20, 0, 2, h);
  ctx.fillRect(w - 22, 0, 2, h);

  // Repeating Gothic diamond filigree motif along center
  ctx.strokeStyle = 'rgba(198, 152, 74, 0.34)';
  ctx.lineWidth = 2.5;
  for (let y = 64; y < h; y += 128) {
    ctx.beginPath();
    ctx.moveTo(w * 0.5, y - 42);
    ctx.lineTo(w * 0.5 + 34, y);
    ctx.lineTo(w * 0.5, y + 42);
    ctx.lineTo(w * 0.5 - 34, y);
    ctx.closePath();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w * 0.5, y, 12, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Textura de proyección de vitral gótico (ventanal ojival con tracería oscura)
 * para proyectar haces de luz coloreada realistas sobre el suelo de la catedral.
 */
export function createStainedGlassTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size * 0.5;

  // Soft outer glow falloff
  const bg = ctx.createRadialGradient(cx, size * 0.52, 16, cx, size * 0.52, size * 0.48);
  bg.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  bg.addColorStop(0.55, 'rgba(255, 245, 225, 0.55)');
  bg.addColorStop(0.85, 'rgba(255, 230, 200, 0.14)');
  bg.addColorStop(1, 'rgba(255, 220, 180, 0)');
  ctx.fillStyle = bg;

  // Pointed Gothic lancet arch silhouette
  ctx.beginPath();
  ctx.moveTo(cx, 18);
  ctx.quadraticCurveTo(size * 0.86, size * 0.24, size * 0.82, size * 0.88);
  ctx.lineTo(size * 0.18, size * 0.88);
  ctx.quadraticCurveTo(size * 0.14, size * 0.24, cx, 18);
  ctx.closePath();
  ctx.fill();

  // Dark stone mullions (tracería) cut out using destination-out
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.lineWidth = 8;

  // Central vertical mullion + horizontal transoms
  ctx.beginPath();
  ctx.moveTo(cx, 24);
  ctx.lineTo(cx, size * 0.88);
  ctx.moveTo(size * 0.2, size * 0.52);
  ctx.lineTo(size * 0.8, size * 0.52);
  ctx.moveTo(size * 0.2, size * 0.72);
  ctx.lineTo(size * 0.8, size * 0.72);
  ctx.stroke();

  // Rose medallion ring in upper arch
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, size * 0.34, 28, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Sombra de contacto suave radial para anclar héroes y enemigos al suelo.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(4, 4, 8, 0.68)');
  g.addColorStop(0.55, 'rgba(4, 4, 8, 0.32)');
  g.addColorStop(1, 'rgba(4, 4, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

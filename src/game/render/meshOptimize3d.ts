import * as THREE from 'three';

/**
 * Utilidades de optimización de geometría 3D:
 * - Mesh Quantization: comprime normales a Int8 normalizado (75% menos VRAM),
 *   UVs [0..1] a Uint16 normalizado (50% menos VRAM) e índices a Uint16.
 * - Draw Call Batching: fusiona geometrías estáticas en un solo buffer.
 * - Trim Sheet UV remapping: asigna bandas horizontales de un atlas compartido.
 * - Light Baking por vértice: hornea oclusión ambiental vertical + rebote cálido estático.
 */

export function quantizeGeometry<T extends THREE.BufferGeometry>(geo: T): T {
  // 1. Cuantizar normales Float32 -> Int8 normalizado (12 bytes -> 3 bytes por vértice)
  const normalAttr = geo.getAttribute('normal');
  if (normalAttr && !(normalAttr.array instanceof Int8Array)) {
    const count = normalAttr.count;
    const packed = new Int8Array(count * 3);
    for (let i = 0; i < count; i++) {
      packed[i * 3] = Math.max(-127, Math.min(127, Math.round(normalAttr.getX(i) * 127)));
      packed[i * 3 + 1] = Math.max(-127, Math.min(127, Math.round(normalAttr.getY(i) * 127)));
      packed[i * 3 + 2] = Math.max(-127, Math.min(127, Math.round(normalAttr.getZ(i) * 127)));
    }
    geo.setAttribute('normal', new THREE.BufferAttribute(packed, 3, true));
  }

  // 2. Cuantizar UVs Float32 -> Uint16 normalizado solo si están dentro de [0, 1]
  const uvAttr = geo.getAttribute('uv');
  if (uvAttr && !(uvAttr.array instanceof Uint16Array)) {
    const count = uvAttr.count;
    let inUnitRange = true;
    for (let i = 0; i < count; i++) {
      const u = uvAttr.getX(i);
      const v = uvAttr.getY(i);
      if (u < -1e-4 || u > 1.0001 || v < -1e-4 || v > 1.0001) {
        inUnitRange = false;
        break;
      }
    }
    if (inUnitRange) {
      const packed = new Uint16Array(count * 2);
      for (let i = 0; i < count; i++) {
        const u = Math.max(0, Math.min(1, uvAttr.getX(i)));
        const v = Math.max(0, Math.min(1, uvAttr.getY(i)));
        packed[i * 2] = Math.round(u * 65535);
        packed[i * 2 + 1] = Math.round(v * 65535);
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(packed, 2, true));
    }
  }

  // 3. Reducir índices Uint32 -> Uint16 cuando la malla tiene <= 65535 vértices
  const index = geo.getIndex();
  const posAttr = geo.getAttribute('position');
  if (index && posAttr && posAttr.count <= 65535 && index.array instanceof Uint32Array) {
    const src = index.array;
    const dst = new Uint16Array(src.length);
    for (let i = 0; i < src.length; i++) dst[i] = src[i];
    geo.setIndex(new THREE.BufferAttribute(dst, 1));
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Remapea las coordenadas UV de una geometría a una banda horizontal de un Trim Sheet
 * (por ejemplo 4 bandas: 0=obsidiana, 1=bronce, 2=piedra estriada, 3=runas doradas).
 */
export function remapUvToTrimBand<T extends THREE.BufferGeometry>(
  geo: T,
  bandIndex: number,
  totalBands = 4
): T {
  const uv = geo.getAttribute('uv');
  if (!uv) return geo;
  const bandHeight = 1 / totalBands;
  const pad = bandHeight * 0.04;
  const vMin = bandIndex * bandHeight + pad;
  const vSpan = bandHeight - pad * 2;
  const out = new Float32Array(uv.count * 2);
  for (let i = 0; i < uv.count; i++) {
    const u = ((uv.getX(i) % 1) + 1) % 1;
    const v = ((uv.getY(i) % 1) + 1) % 1;
    out[i * 2] = u;
    out[i * 2 + 1] = vMin + v * vSpan;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  return geo;
}

/**
 * Light Baking estático en colores por vértice (Uint8 normalizado):
 * Hornea oclusión ambiental hacia la base + rebote cálido del eclipse hacia arriba
 * sin costo de luces dinámicas ni sombras adicionales.
 */
export function bakeVerticalLightAO<T extends THREE.BufferGeometry>(
  geo: T,
  minY: number,
  maxY: number,
  bottomShade = 0.56,
  topShade = 1.0,
  tintColor = 0xffffff
): T {
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  if (!pos) return geo;

  const baseR = ((tintColor >> 16) & 255) / 255;
  const baseG = ((tintColor >> 8) & 255) / 255;
  const baseB = (tintColor & 255) / 255;
  const invSpan = 1 / Math.max(0.001, maxY - minY);
  const colors = new Uint8Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, (y - minY) * invSpan));
    const smoothT = t * t * (3 - 2 * t);
    const ny = norm ? norm.getY(i) : 0;
    const hemi = 0.88 + 0.12 * Math.max(-1, Math.min(1, ny));
    const ao = (bottomShade + (topShade - bottomShade) * smoothT) * hemi;
    // Sutil rebote dorado de eclipse en caras superiores y altas
    const warmBoost = Math.max(0, ny) * smoothT * 0.14;
    const r = Math.min(1, baseR * ao + warmBoost * 0.96);
    const g = Math.min(1, baseG * ao + warmBoost * 0.78);
    const b = Math.min(1, baseB * ao + warmBoost * 0.42);
    colors[i * 3] = Math.round(r * 255);
    colors[i * 3 + 1] = Math.round(g * 255);
    colors[i * 3 + 2] = Math.round(b * 255);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  return geo;
}

/**
 * Fusiona múltiples geometrías estáticas (ya transformadas al espacio del grupo padre)
 * en una sola BufferGeometry cuantizada para Draw Call Batching.
 * Libera automáticamente las geometrías fuente.
 */
export function mergeBatchedGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasColor = false;

  for (const g of parts) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (g.getAttribute('color')) hasColor = true;
    const pos = g.getAttribute('position');
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const colors = hasColor ? new Uint8Array(totalVerts * 3) : null;
  const indices = totalVerts <= 65535 ? new Uint16Array(totalIndices) : new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of parts) {
    const pos = g.getAttribute('position');
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const col = g.getAttribute('color');
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      const vi3 = (vOffset + i) * 3;
      const vi2 = (vOffset + i) * 2;
      positions[vi3] = pos.getX(i);
      positions[vi3 + 1] = pos.getY(i);
      positions[vi3 + 2] = pos.getZ(i);

      normals[vi3] = norm.getX(i);
      normals[vi3 + 1] = norm.getY(i);
      normals[vi3 + 2] = norm.getZ(i);

      uvs[vi2] = uv ? uv.getX(i) : 0;
      uvs[vi2 + 1] = uv ? uv.getY(i) : 0;

      if (colors) {
        if (col) {
          const isNorm = col.normalized && col.array instanceof Uint8Array;
          const mul = isNorm ? 1 : 255;
          colors[vi3] = Math.round(col.getX(i) * mul);
          colors[vi3 + 1] = Math.round(col.getY(i) * mul);
          colors[vi3 + 2] = Math.round(col.getZ(i) * mul);
        } else {
          colors[vi3] = 255;
          colors[vi3 + 1] = 255;
          colors[vi3 + 2] = 255;
        }
      }
    }

    if (g.index) {
      const idxCount = g.index.count;
      for (let k = 0; k < idxCount; k++) {
        indices[iOffset + k] = g.index.getX(k) + vOffset;
      }
      iOffset += idxCount;
    } else {
      for (let k = 0; k < count; k++) {
        indices[iOffset + k] = vOffset + k;
      }
      iOffset += count;
    }

    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) {
    merged.setAttribute('color', new THREE.BufferAttribute(colors, 3, true));
  }
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return quantizeGeometry(merged);
}

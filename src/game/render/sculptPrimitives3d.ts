import * as THREE from 'three';

export interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  zOffset?: number;
  chestPinch?: number;
  ao?: number;
}

/** Normaliza UVs de ExtrudeGeometry en [0, 1] proporcionales a su bounding box para evitar estiramiento */
export function normalizePlanarUVs(geo: THREE.BufferGeometry): void {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) return;
  const sx = Math.max(0.001, bb.max.x - bb.min.x);
  const sy = Math.max(0.001, bb.max.y - bb.min.y);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  if (!uv) return;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, (pos.getY(i) - bb.min.y) / sy);
  }
  uv.needsUpdate = true;
}

/**
 * Construye anatomía elíptica no-circular (torsos, coraza, muslos, grebas, brazos)
 * mediante lofting multi-anillo con Ambient Occlusion horneado en vértices.
 */
export function buildLoftedAnatomy(
  rings: LoftRing[],
  radialSegs = 20,
  mat: THREE.Material
): THREE.Mesh {
  const rows = rings.length;
  const cols = radialSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const colors = new Float32Array(rows * cols * 3);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, rows - 1);
    const aoBase = ring.ao ?? 1.0;
    const zOff = ring.zOffset ?? 0;
    const pinch = ring.chestPinch ?? 0;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = u * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const contour = 1 + pinch * Math.cos(theta * 2) * (cosT > 0 ? 1 : -0.45);
      const x = sinT * ring.rx * contour;
      const z = cosT * ring.rz * contour + zOff;

      const idx = r * cols + c;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = ring.y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      const sideAo = aoBase * (0.88 + 0.12 * Math.max(0, cosT));
      colors[idx * 3] = sideAo;
      colors[idx * 3 + 1] = sideAo;
      colors[idx * 3 + 2] = sideAo;
    }
  }

  const upward = rings[rows - 1].y >= rings[0].y;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      if (upward) {
        indices.push(a, b, d, b, e, d);
      } else {
        indices.push(a, d, b, b, d, e);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Construye faldas/faldones de batalla plisados con abertura frontal opcional,
 * dobladillo desgarrado y Ambient Occlusion en valles de pliegues y cintura.
 */
export function buildPleatedSkirt(opts: {
  rTop: number;
  rBot: number;
  length: number;
  pleats?: number;
  pleatDepth?: number;
  tatterAmp?: number;
  thetaStart?: number;
  thetaLength?: number;
  radialSegs?: number;
  heightSegs?: number;
  mat: THREE.Material;
}): THREE.Mesh {
  const {
    rTop,
    rBot,
    length,
    pleats = 10,
    pleatDepth = 0.06,
    tatterAmp = 0.07,
    thetaStart = 0,
    thetaLength = Math.PI * 2,
    radialSegs = 28,
    heightSegs = 14,
    mat,
  } = opts;

  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const colors = new Float32Array(rows * cols * 3);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const t = Math.max(0, Math.min(1, r / heightSegs));
    const baseR = rTop + (rBot - rTop) * Math.pow(t, 0.88);
    const beltAo = 0.64 + 0.36 * Math.min(1, t / 0.28);
    const hemWear = t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.2 : 1;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = thetaStart + u * thetaLength;
      const pleatWave = Math.cos(theta * pleats);
      const rad = baseR + pleatWave * pleatDepth * Math.pow(t, 1.15);

      const tatter =
        t > 0.72
          ? ((t - 0.72) / 0.28) *
            (Math.sin(theta * (pleats * 0.6) + 1.1) * tatterAmp +
              Math.cos(theta * (pleats * 1.4)) * tatterAmp * 0.45)
          : 0;

      const idx = r * cols + c;
      positions[idx * 3] = Math.sin(theta) * rad;
      positions[idx * 3 + 1] = -t * length + tatter;
      positions[idx * 3 + 2] = Math.cos(theta) * rad;
      uvs[idx * 2] = u * 2;
      uvs[idx * 2 + 1] = t;

      const foldAo = 0.78 + 0.22 * (pleatWave * 0.5 + 0.5);
      const shade = beltAo * hemWear * foldAo;
      colors[idx * 3] = shade;
      colors[idx * 3 + 1] = shade;
      colors[idx * 3 + 2] = shade;
    }
  }

  for (let r = 0; r < heightSegs; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Construye una capa gótica amplia con pliegues tubulares profundos,
 * dobladillo desgarrado orgánico y Ambient Occlusion horneado en vértices.
 */
export function buildOrganicCapeAO(opts: {
  widthTop: number;
  widthBot: number;
  length: number;
  mat: THREE.Material;
  segX?: number;
  segY?: number;
}): THREE.Mesh {
  const { widthTop, widthBot, length, mat, segX = 22, segY = 26 } = opts;
  const geo = new THREE.PlaneGeometry(1, length, segX, segY);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i); // -0.5 .. 0.5
    const vy = pos.getY(i);
    const t = Math.max(0, Math.min(1, 0.5 - vy / length));
    const w = widthTop + (widthBot - widthTop) * Math.pow(t, 0.86);
    const x = ux * w;
    const wrapZ = -Math.cos(ux * Math.PI) * 0.24 * (0.42 + t * 0.58);
    const sagZ = -t * t * 0.32;
    const foldPrimary = Math.sin(ux * Math.PI * 5.0) * 0.105 * Math.pow(t, 1.2);
    const foldSecondary = Math.sin(ux * Math.PI * 11.0 + t * 1.9) * 0.03 * t;

    // Dobladillo desgarrado irregular estilo Dark Souls III
    const hemNotch =
      t > 0.74
        ? ((t - 0.74) / 0.26) *
          (Math.sin(ux * Math.PI * 9.0) * 0.065 +
            Math.cos(ux * Math.PI * 5.0) * 0.055 -
            Math.abs(ux) * 0.1)
        : 0;

    pos.setXYZ(i, x, -t * length + hemNotch, wrapZ + sagZ + foldPrimary + foldSecondary);

    const shoulderAo = 0.62 + 0.38 * Math.min(1, t / 0.22);
    const valleyAo = 0.8 + 0.2 * (Math.sin(ux * Math.PI * 5.0) * 0.5 + 0.5);
    const hemDust = t > 0.85 ? 1 - ((t - 0.85) / 0.15) * 0.18 : 1;
    const shade = shoulderAo * valleyAo * hemDust;
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}

/** Construye un cuerno curvo ahusado con TubeGeometry sobre CatmullRomCurve3 */
export function buildTaperedHorn(
  points: THREE.Vector3[],
  baseRadius: number,
  mat: THREE.Material,
  tubularSegs = 16,
  radialSegs = 8
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, baseRadius, radialSegs, false);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const ringVerts = radialSegs + 1;
  const center = new THREE.Vector3();

  for (let s = 0; s <= tubularSegs; s++) {
    const f = s / tubularSegs;
    curve.getPointAt(f, center);
    const taper = Math.max(0.05, 1 - Math.pow(f, 0.92) * 0.95);
    // Anillado sutil orgánico a lo largo del cuerno
    const ridge = 1 + Math.sin(f * Math.PI * 12) * 0.055 * (1 - f);
    const scale = taper * ridge;
    for (let r = 0; r < ringVerts; r++) {
      const idx = s * ringVerts + r;
      if (idx >= pos.count) break;
      pos.setXYZ(
        idx,
        center.x + (pos.getX(idx) - center.x) * scale,
        center.y + (pos.getY(idx) - center.y) * scale,
        center.z + (pos.getZ(idx) - center.z) * scale
      );
    }
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Cinta/banda textil rasgada sobre spline 3D para romper siluetas con AO horneado */
export function buildTatteredRibbon(
  points: THREE.Vector3[],
  widthStart: number,
  widthEnd: number,
  mat: THREE.Material,
  steps = 14
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const positions = new Float32Array((steps + 1) * 2 * 3);
  const uvs = new Float32Array((steps + 1) * 2 * 2);
  const colors = new Float32Array((steps + 1) * 2 * 3);
  const indices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const p = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    curve.getPointAt(t, p);
    curve.getTangentAt(t, tangent).normalize();
    side.crossVectors(tangent, up);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();

    const halfW = (widthStart + (widthEnd - widthStart) * t) * 0.5;
    const twist = Math.sin(t * Math.PI * 2.4) * 0.035;
    const ao = 0.62 + 0.38 * Math.sin(t * Math.PI * 0.85);

    for (let s = 0; s < 2; s++) {
      const sign = s === 0 ? -1 : 1;
      const idx = i * 2 + s;
      positions[idx * 3] = p.x + side.x * halfW * sign;
      positions[idx * 3 + 1] = p.y + side.y * halfW * sign + twist * sign;
      positions[idx * 3 + 2] = p.z + side.z * halfW * sign;
      uvs[idx * 2] = s;
      uvs[idx * 2 + 1] = t;
      colors[idx * 3] = ao;
      colors[idx * 3 + 1] = ao;
      colors[idx * 3 + 2] = ao;
    }

    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

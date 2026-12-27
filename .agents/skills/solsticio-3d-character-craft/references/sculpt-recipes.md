# Solsticio 3D Procedural Sculpting Recipes (Three.js)

Reusable, zero-GC-per-frame procedural geometry patterns to achieve 5,000–9,000-face sculpted dark-fantasy characters directly in Three.js without paid AI 3D generators.

---

## 1. Non-Circular Lofted Anatomy (`buildLoftedAnatomy`)
Creates smooth elliptical/anatomical torsos, corsets, muscular limbs, and tapered sleeves with baked vertical AO.

```ts
export interface LoftRing {
  y: number;
  rx: number;        // half-width (X)
  rz: number;        // half-depth (Z)
  zOffset?: number;  // spine/chest forward/back shift
  chestPinch?: number; // subtle pectoral/sternum contour
  ao?: number;       // vertex AO multiplier (0.55..1.05)
}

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
      // Subtle anatomical shaping (sternum/spine indentation)
      const contour = 1 + pinch * Math.cos(theta * 2) * (cosT > 0 ? 1 : -0.5);
      const x = sinT * ring.rx * contour;
      const z = cosT * ring.rz * contour + zOff;

      const idx = r * cols + c;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = ring.y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      // Subtle crevice darkening along back spine & under-arm flanks
      const sideAo = aoBase * (0.92 + 0.08 * Math.max(0, cosT));
      colors[idx * 3] = sideAo;
      colors[idx * 3 + 1] = sideAo;
      colors[idx * 3 + 2] = sideAo;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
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
```

---

## 2. Pleated Skirt / Hakama / Coat Tail with Vertex AO (`buildPleatedSkirt`)
Replaces blocky lower garments with rich, deeply folded dark-fantasy robes and tattered hems.

```ts
export function buildPleatedSkirt(opts: {
  rTop: number;
  rBot: number;
  length: number;
  pleats?: number;
  pleatDepth?: number;
  tatterAmp?: number;
  thetaStart?: number;
  thetaLength?: number;
  mat: THREE.Material;
}): THREE.Mesh {
  const {
    rTop,
    rBot,
    length,
    pleats = 10,
    pleatDepth = 0.075,
    tatterAmp = 0.08,
    thetaStart = 0,
    thetaLength = Math.PI * 2,
    mat,
  } = opts;

  const radialSegs = 32;
  const heightSegs = 16;
  const cols = radialSegs + 1;
  const rows = heightSegs + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const colors = new Float32Array(rows * cols * 3);
  const indices: number[] = [];

  for (let r = 0; r < rows; r++) {
    const t = Math.max(0, Math.min(1, r / heightSegs));
    const baseR = rTop + (rBot - rTop) * Math.pow(t, 0.88);
    // Belt shadow AO at top + soot darkening near bottom hem
    const beltAo = 0.62 + 0.38 * Math.min(1, t / 0.25);
    const hemWear = t > 0.82 ? 1 - ((t - 0.82) / 0.18) * 0.22 : 1;

    for (let c = 0; c <= radialSegs; c++) {
      const u = c / radialSegs;
      const theta = thetaStart + u * thetaLength;
      const pleatWave = Math.cos(theta * pleats);
      const rad = baseR + pleatWave * pleatDepth * Math.pow(t, 1.15);

      // Tattered / gothic uneven hem
      const tatter =
        t > 0.72
          ? ((t - 0.72) / 0.28) *
            (Math.sin(theta * (pleats * 0.5) + 1.1) * tatterAmp +
              Math.cos(theta * (pleats * 1.5)) * tatterAmp * 0.45)
          : 0;

      const idx = r * cols + c;
      positions[idx * 3] = Math.sin(theta) * rad;
      positions[idx * 3 + 1] = -t * length + tatter;
      positions[idx * 3 + 2] = Math.cos(theta) * rad;
      uvs[idx * 2] = u * 2;
      uvs[idx * 2 + 1] = t;

      // Deepen AO inside pleat valleys, brighten outer pleat crests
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
```

---

## 3. Wind-Swept Tattered Ribbon / Scarf (`buildTatteredRibbon`)
Adds high-craft silhouette-breaking secondary cloth tails along any 3D spline.

```ts
export function buildTatteredRibbon(
  points: THREE.Vector3[],
  widthStart: number,
  widthEnd: number,
  mat: THREE.Material,
  steps = 16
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
    const twist = Math.sin(t * Math.PI * 2.5) * 0.04;
    const ao = 0.65 + 0.35 * Math.sin(t * Math.PI * 0.8);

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
```

---

## 4. Usage Notes
- Always set `vertexColors: true` on materials used with `buildLoftedAnatomy`, `buildPleatedSkirt`, and `buildTatteredRibbon` so the baked AO renders automatically.
- Merge static meshes sharing a material inside the same bone/pivot using `BufferGeometryUtils.mergeGeometries()` at build time to keep draw calls low while pushing `5k–9k` sculpted faces at 60+ FPS.

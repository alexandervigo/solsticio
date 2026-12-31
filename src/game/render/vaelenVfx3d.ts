import * as THREE from 'three';

/**
 * Shaders GLSL HDR + Geometrías 3D para los ataques pesados de Vaelen (Inquisidor de Brasa).
 * Implementa el pipeline de 5 pasos (Arc Mesh + UV Slide + Noise Erosion + HDR Edge Highlight + Wind Wrap)
 * más Blade Fire sobre el filo de la guadaña y Light Streaks direccionales.
 * Estética Ash & Cinder: pergamino incandescente (#FFF4D6), brasa (#F6B84C / #C89B54) y sangre seca (#8F2426).
 * Cero alocaciones por frame: todos los materiales actualizan uniforms in-place.
 */

const GLSL_NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.08 + vec2(11.7, 6.3);
    a *= 0.5;
  }
  return v;
}
`;

/**
 * PASO 1 — Make the mesh:
 * Malla en arco con UVs cuadradas (UV.x = recorrido angular [0..1], UV.y = ancho radial [0..1]).
 * Incluye inclinación y comba sutil en 3D para lectura pesada desde cámara isométrica.
 */
export function createVaelenSlashArcGeometry(
  arcSpan = Math.PI * 1.18,
  innerR = 0.36,
  outerR = 1.04,
  radialSegs = 44,
  ringSegs = 8,
  tiltY = -0.28
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (radialSegs + 1) * (ringSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let i = 0; i <= radialSegs; i++) {
    const u = i / radialSegs;
    const angle = (u - 0.5) * arcSpan;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const sweepLift = (u - 0.5) * tiltY;

    for (let j = 0; j <= ringSegs; j++) {
      const v = j / ringSegs;
      const r = THREE.MathUtils.lerp(innerR, outerR, v);
      // Leve elevación en el filo exterior para volumen tridimensional
      const archY = Math.sin(v * Math.PI) * 0.12 + v * v * 0.08;
      positions[ptr++] = cosA * r;
      positions[ptr++] = sweepLift + archY;
      positions[ptr++] = sinA * r;
      uvs[uvPtr++] = u;
      uvs[uvPtr++] = v;
    }
  }

  const stride = ringSegs + 1;
  for (let i = 0; i < radialSegs; i++) {
    for (let j = 0; j < ringSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Variante 360° con UVs cuadradas para la Guadaña Evolucionada y el Torbellino de Vaelen.
 */
export function createVaelenWhirlwindArcGeometry(
  innerR = 0.34,
  outerR = 1.06,
  radialSegs = 56,
  ringSegs = 8
): THREE.BufferGeometry {
  return createVaelenSlashArcGeometry(Math.PI * 1.98, innerR, outerR, radialSegs, ringSegs, 0.14);
}

/**
 * PASOS 2, 3 y 4 — Slide the texture + Erode it with noise + Highlight the edge (HDR):
 * - UV.x desliza de 1 -> 0 en la primera mitad de la vida (uProgress 0 -> 0.5)
 * - Erosión por ruido: pixels donde noise < erosion mueren (erosion sube 0.3 -> 1.0)
 * - Highlight HDR en el borde líder y filo exterior (dispara bloom selectivo)
 */
export function createVaelenSlashMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
      uSeed: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xfff4d6) },
      uColorMid: { value: new THREE.Color(0xf6b84c) },
      uColorDeep: { value: new THREE.Color(0x8f2426) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      uniform float uOpacity;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        // PASO 2: Slide UV.x de 1 -> 0 durante la primera mitad de vida
        float slideOffset = mix(1.0, 0.0, clamp(uProgress * 2.0, 0.0, 1.0));
        float su = vUv.x + slideOffset;
        if (su < 0.0 || su > 1.0) discard;

        // Forma orgánica de la pincelada (más ancha en el frente líder, ahusada hacia la cola)
        float headCut = 1.0 - smoothstep(0.86, 1.0, su);
        float tailTaper = smoothstep(0.0, 0.32, su);
        // Perfil radial asimétrico: borde exterior afilado, borde interior con rasgados de pincel
        float brushRipple = (fbm(vec2(su * 6.5 + uSeed, 1.3)) - 0.5) * 0.24;
        float innerEdge = mix(0.68, 0.14, pow(su, 0.62)) + brushRipple * (1.0 - su * 0.45);
        float radialMask = smoothstep(innerEdge, innerEdge + 0.16, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
        float strokeTex = radialMask * headCut * tailTaper;

        // PASO 3: Erode it with noise (erosion sube 0.30 -> 1.0)
        float erosion = mix(0.28, 1.02, pow(clamp(uProgress, 0.0, 1.0), 1.15));
        // Ruido estirado a lo largo del barrido para filamentos de corte
        float n1 = fbm(vec2(su * 4.2 - uTime * 1.4 + uSeed, vUv.y * 8.5));
        float n2 = vnoise(vec2(su * 11.0 + uSeed * 2.1, vUv.y * 16.0));
        float noiseVal = mix(n1, n2, 0.35);

        // Multiplicar textura * (noise > erosion) con borde suave anti-aliased
        float erodedNoise = smoothstep(erosion - 0.07, erosion + 0.07, noiseVal + strokeTex * 0.34);
        float mainMask = strokeTex * erodedNoise;

        // PASO 4: Highlight the edge (capa HDR sobre el filo exterior y frente líder)
        float outerRim = smoothstep(0.76, 0.96, vUv.y) * (1.0 - smoothstep(0.95, 1.0, vUv.y));
        float leadArc = smoothstep(0.18, 0.92, su) * headCut;
        float edgeErode = smoothstep(erosion * 0.82 - 0.08, erosion * 0.82 + 0.08, noiseVal + 0.46);
        float edgeHighlight = outerRim * leadArc * edgeErode;

        // Composición de color Ash & Cinder con impulso HDR en el filo
        float heat = clamp(vUv.y * 0.72 + su * 0.38, 0.0, 1.0);
        vec3 baseCol = mix(uColorDeep, uColorMid, smoothstep(0.18, 0.68, heat));
        baseCol = mix(baseCol, uColorCore, smoothstep(0.65, 0.95, heat));

        // El edge highlight empuja el brillo por encima de 1.0 para activar UnrealBloomPass
        vec3 finalCol = baseCol * (1.15 + mainMask * 0.55) + uColorCore * edgeHighlight * 2.35;

        float fadeOut = 1.0 - smoothstep(0.72, 1.0, uProgress);
        float alpha = clamp(mainMask * 0.92 + edgeHighlight * 1.0, 0.0, 1.0) * fadeOut * uOpacity;
        if (alpha < 0.015) discard;

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * PASO 5 — Add wind:
 * Banda envolvente que rodea el tajo y se erosiona en su propia curva (0.45 -> 1.0).
 * Fórmula de referencia: band * stretched noise * soft edges.
 */
export function createVaelenWindMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
      uSeed: { value: 0.0 },
      uColorWind: { value: new THREE.Color(0xd8c3a5) },
      uColorEmber: { value: new THREE.Color(0xc89b54) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uColorWind;
      uniform vec3 uColorEmber;
      uniform float uOpacity;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        // Desliza ligeramente más rápido/amplio que el tajo principal
        float slideOffset = mix(0.85, -0.05, clamp(uProgress * 1.85, 0.0, 1.0));
        float su = vUv.x + slideOffset;
        if (su < 0.0 || su > 1.0) discard;

        // 1. band (dos bordes envolventes interior y exterior alrededor del trazo)
        float outerBand = smoothstep(0.62, 0.9, vUv.y) * (1.0 - smoothstep(0.92, 1.0, vUv.y));
        float innerBand = smoothstep(0.02, 0.24, vUv.y) * (1.0 - smoothstep(0.28, 0.52, vUv.y));
        float band = max(outerBand, innerBand * 0.72);

        // 2. stretched noise (ruido muy estirado a lo largo de la dirección del viento)
        float stretchedNoise = fbm(vec2(su * 2.8 - uTime * 2.4 + uSeed, vUv.y * 18.0));

        // 3. soft edges en las puntas del arco
        float softEdges = smoothstep(0.0, 0.22, su) * (1.0 - smoothstep(0.78, 1.0, su));

        // Curva propia de erosión del viento (0.45 -> 1.0)
        float windErosion = mix(0.42, 1.02, pow(clamp(uProgress, 0.0, 1.0), 0.92));
        float windMask = band * softEdges * smoothstep(windErosion - 0.1, windErosion + 0.1, stretchedNoise);

        vec3 col = mix(uColorEmber, uColorWind, smoothstep(0.2, 0.85, vUv.y)) * 0.95;
        float alpha = windMask * (1.0 - smoothstep(0.68, 1.0, uProgress)) * 0.62 * uOpacity;
        if (alpha < 0.01) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * + LIGHT STREAKS (Imagen 7):
 * Abanico de 5 trazos de luz direccionales finos y alargados a lo largo del frente del corte.
 */
export function createVaelenLightStreaksGeometry(count = 5): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let k = 0; k < count; k++) {
    const frac = count === 1 ? 0.5 : k / (count - 1);
    const angle = (frac - 0.5) * Math.PI * 0.86;
    const baseR = 0.62 + (k % 2) * 0.14;
    const len = 0.52 + ((k * 37) % 10) * 0.032;
    const halfW = 0.022 + (k % 2) * 0.008;
    const yOff = ((k % 3) - 1) * 0.12;

    // Dirección tangencial ligeramente inclinada hacia afuera (velocidad del tajo)
    const dirX = -Math.sin(angle) * 0.72 + Math.cos(angle) * 0.69;
    const dirZ = Math.cos(angle) * 0.72 + Math.sin(angle) * 0.69;
    const perpX = -dirZ;
    const perpZ = dirX;

    const cx = Math.cos(angle) * baseR;
    const cz = Math.sin(angle) * baseR;

    const baseIdx = k * 4;
    const x0 = cx - dirX * (len * 0.35);
    const z0 = cz - dirZ * (len * 0.35);
    const x1 = cx + dirX * (len * 0.65);
    const z1 = cz + dirZ * (len * 0.65);

    positions.push(
      x0 - perpX * halfW, yOff, z0 - perpZ * halfW,
      x1 - perpX * halfW, yOff + 0.06, z1 - perpZ * halfW,
      x1 + perpX * halfW, yOff + 0.06, z1 + perpZ * halfW,
      x0 + perpX * halfW, yOff, z0 + perpZ * halfW
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createVaelenLightStreaksMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uColor: { value: new THREE.Color(0xfff1cc) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        // Estallido veloz en la primera mitad del golpe
        float flash = smoothstep(0.0, 0.14, uProgress) * (1.0 - smoothstep(0.22, 0.72, uProgress));
        float along = sin(vUv.x * 3.14159);
        float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
        float core = pow(max(0.0, across), 1.8) * pow(max(0.0, along), 0.7);
        float alpha = core * flash * uOpacity;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor * 2.2, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * + BLADE FIRE (Imagen 7):
 * Cinta de fuego/brasa esculpida a lo largo de la curva del filo de la guadaña de Vaelen.
 * Se monta en `scythe` dentro de `heroes3d.ts` y aumenta su intensidad al atacar.
 */
export function createVaelenBladeFireGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, 0.05, 0),
    new THREE.Vector3(-1.02, -0.2, 0),
    new THREE.Vector3(-0.92, -0.52, 0),
    new THREE.Vector3(-0.48, -0.78, 0),
  ]);
  const segs = 22;
  const pts = curve.getPoints(segs);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = pts[i];
    const next = pts[Math.min(segs, i + 1)];
    const prev = pts[Math.max(0, i - 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    // Normal saliendo hacia afuera de la hoja
    const nx = -ty / len;
    const ny = tx / len;
    const width = 0.08 + Math.sin(u * Math.PI) * 0.14;

    // Dos planos cruzados (en XY y ligeramente oblicuo en Z) para leerse bien desde cualquier ángulo
    positions.push(p.x, p.y, 0.0);
    positions.push(p.x + nx * width, p.y + ny * width, 0.025);
    uvs.push(u, 0, u, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createVaelenBladeFireMaterial(accentHex = 0xf6b84c): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uIntensity: { value: 0.35 },
      uColorHot: { value: new THREE.Color(0xfff3d1) },
      uColorFlame: { value: new THREE.Color(accentHex) },
      uColorEmber: { value: new THREE.Color(0x8f2426) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColorHot;
      uniform vec3 uColorFlame;
      uniform vec3 uColorEmber;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        // Llamas erosionadas lamiendo el filo de la guadaña
        float edgeMask = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float n = fbm(vec2(vUv.x * 6.5 - uTime * 3.8, vUv.y * 4.2 - uTime * 5.2));
        float tongue = (1.0 - vUv.y) * 1.15 + (n - 0.5) * 0.85;
        float flameMask = smoothstep(0.32, 0.74, tongue) * edgeMask;

        vec3 col = mix(uColorEmber, uColorFlame, smoothstep(0.15, 0.65, 1.0 - vUv.y));
        col = mix(col, uColorHot, smoothstep(0.62, 0.96, 1.0 - vUv.y));

        float alpha = flameMask * clamp(uIntensity, 0.0, 1.8) * 0.78;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col * (1.2 + uIntensity * 0.75), min(1.0, alpha));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Charco / Zona Alquímica Erosionada HDR para Kael (Frasco Carmesí / Miasma):
 * Reemplaza el disco plano anterior con bordes erosionados por ruido FBM,
 * anillo exterior incandescente HDR y núcleo vivo en ebullición.
 */
export function createAlchemicalPoolMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uAlpha: { value: 1.0 },
      uColorCore: { value: new THREE.Color(0xffe0b8) },
      uColorMid: { value: new THREE.Color(0xe63c3e) },
      uColorDeep: { value: new THREE.Color(0x5c0f16) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float dist = length(p);
        if (dist > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Erosión orgánica en el perímetro + turbulencia interna
        float n = fbm(vec2(p.x * 3.4 + cos(uTime * 0.8) * 0.3, p.y * 3.4 - uTime * 0.7));
        float nRim = vnoise(vec2(ang * 3.5 + uTime * 1.4, dist * 6.0 - uTime * 1.8));
        float erosion = mix(0.24, 0.92, 1.0 - clamp(uAlpha, 0.0, 1.0));
        float radiusMask = 1.0 - smoothstep(0.62 + (n - 0.5) * 0.28, 0.98, dist);
        float erodedFill = radiusMask * smoothstep(erosion - 0.12, erosion + 0.12, n + 0.34);

        // Borde HDR hirviendo (highlight the edge)
        float ringDist = abs(dist - (0.74 + (n - 0.5) * 0.16));
        float hotRim = (1.0 - smoothstep(0.0, 0.14, ringDist)) * smoothstep(0.28, 0.72, nRim) * radiusMask;

        // Venas internas calientes
        float veins = smoothstep(0.56, 0.82, n) * (1.0 - dist * 0.75) * radiusMask;

        vec3 col = mix(uColorDeep, uColorMid, clamp(erodedFill * 0.8 + veins * 0.5, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(hotRim * 0.9 + veins * 0.45, 0.0, 1.0));
        vec3 hdrCol = col * (1.1 + veins * 0.6) + uColorCore * hotRim * 1.85;

        float finalA = clamp(erodedFill * 0.62 + hotRim * 0.95 + veins * 0.45, 0.0, 1.0) * clamp(uAlpha * 1.25, 0.0, 1.0);
        if (finalA < 0.015) discard;
        gl_FragColor = vec4(hdrCol, finalA);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Estela orbital erosionada HDR en arco para los Orbes de Eclipse de Lyra:
 * Cada orbe arrastra una pincelada curva erosionada en Jade Espectral + borde HDR.
 */
export function createOrbArcTrailMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uSeed: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xe8fff9) },
      uColorMid: { value: new THREE.Color(0x56f0d2) },
      uColorDeep: { value: new THREE.Color(0x1b5e54) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        // Cola corta y delicada estrictamente detrás del orbe (u=1 pegado al orbe -> u=0 se desvanece atrás)
        float along = pow(smoothstep(0.0, 0.96, vUv.x), 1.35) * (1.0 - smoothstep(0.95, 1.0, vUv.x));
        float across = smoothstep(0.15, 0.48, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float n = fbm(vec2(vUv.x * 5.5 - uTime * 3.8 + uSeed, vUv.y * 8.0));
        float erosion = mix(0.76, 0.18, vUv.x);
        float mask = along * across * smoothstep(erosion - 0.12, erosion + 0.12, n + 0.24);

        // Edge highlight sutil pegado al orbe
        float edge = smoothstep(0.55, 0.85, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y)) * pow(vUv.x, 1.8) * (1.0 - smoothstep(0.95, 1.0, vUv.x));

        vec3 col = mix(uColorDeep, uColorMid, smoothstep(0.2, 0.72, vUv.x));
        col = mix(col, uColorCore, smoothstep(0.72, 0.98, vUv.x));
        vec3 finalCol = col * 1.0 + uColorCore * edge * 1.35;

        float alpha = clamp(mask * 0.72 + edge * 0.65, 0.0, 1.0) * 0.78;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}



/**
 * Geometría vertical exacta del corte descendente de Tsuki (curva overhead) con UVs cuadradas:
 * UV.x = 0 (origen arriba-atrás) -> 1 (punta impactando al frente-suelo)
 * UV.y = 0 (borde interior tinta/carmesí) -> 1 (filo exterior lunar HDR)
 */
export function createTsukiVerticalSlashGeometry(widthExpand = 1.0, segs = 36, rings = 6): THREE.BufferGeometry {
  const outerCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-0.24, 2.24, 0),
    new THREE.Vector3(0.24, 3.02, 0),
    new THREE.Vector3(0.86, 2.44, 0),
    new THREE.Vector3(1.06, 0.12, 0)
  );
  const innerCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(-0.24, 2.22, 0),
    new THREE.Vector3(0.28, 2.28, 0),
    new THREE.Vector3(0.74, 1.76, 0),
    new THREE.Vector3(1.02, 0.14, 0)
  );

  const vertCount = (segs + 1) * (rings + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  const pIn = new THREE.Vector3();
  const pOut = new THREE.Vector3();
  let ptr = 0;
  let uvPtr = 0;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    innerCurve.getPoint(u, pIn);
    outerCurve.getPoint(u, pOut);
    const dx = pOut.x - pIn.x;
    const dy = pOut.y - pIn.y;
    const cx = (pIn.x + pOut.x) * 0.5;
    const cy = (pIn.y + pOut.y) * 0.5;

    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const offset = (v - 0.5) * widthExpand;
      positions[ptr++] = cx + dx * offset;
      positions[ptr++] = cy + dy * offset;
      positions[ptr++] = (v - 0.5) * 0.04;
      uvs[uvPtr++] = u;
      uvs[uvPtr++] = v;
    }
  }

  const stride = rings + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < rings; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shader 5-Step para el corte VERTICAL descendente de Tsuki:
 * Respeta su estética exacta de tinta sumi-e oscura (#0E1018) + laca carmesí (#A6242C) + filo plateado lunar HDR (#F4F9FF),
 * con barrido UV.x (1 -> 0), erosión orgánica por ruido FBM y edge highlight HDR en el filo superior.
 */
export function createTsukiVerticalSlashMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uTime: { value: 0.0 },
      uSeed: { value: 0.0 },
      uColorInk: { value: new THREE.Color(0x0e1018) },
      uColorCrimson: { value: new THREE.Color(0xa6242c) },
      uColorEdge: { value: new THREE.Color(0xf4f9ff) },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uColorInk;
      uniform vec3 uColorCrimson;
      uniform vec3 uColorEdge;
      uniform float uOpacity;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        // PASO 2: UV.x slide rápido de arriba-atrás hacia abajo-frente en la primera mitad
        float slideOffset = mix(0.85, 0.0, clamp(uProgress * 2.2, 0.0, 1.0));
        float su = vUv.x + slideOffset;
        if (su < 0.0 || su > 1.0) discard;

        float tipMask = smoothstep(0.0, 0.14, su) * (1.0 - smoothstep(0.92, 1.0, su));
        float bodyMask = smoothstep(0.04, 0.22, vUv.y) * (1.0 - smoothstep(0.96, 1.0, vUv.y));
        float strokeTex = tipMask * bodyMask;

        // PASO 3: Erosión sumi-e por ruido FBM (0.24 -> 1.02)
        float erosion = mix(0.24, 1.02, pow(clamp(uProgress, 0.0, 1.0), 1.15));
        float n = fbm(vec2(su * 5.2 - uTime * 1.8 + uSeed, vUv.y * 9.5));
        float eroded = smoothstep(erosion - 0.08, erosion + 0.08, n + strokeTex * 0.42);
        float mainMask = strokeTex * eroded;

        // Bandas de color fieles a Tsuki: tinta oscura abajo -> laca carmesí al medio -> filo lunar HDR arriba
        float crimsonBand = smoothstep(0.32, 0.56, vUv.y) * (1.0 - smoothstep(0.76, 0.9, vUv.y));
        float edgeRim = smoothstep(0.74, 0.95, vUv.y) * tipMask * smoothstep(erosion * 0.8 - 0.08, erosion * 0.8 + 0.08, n + 0.48);

        vec3 col = mix(uColorInk, uColorCrimson, crimsonBand * 0.92);
        col = mix(col, uColorEdge * 1.75, clamp(edgeRim * 1.1, 0.0, 1.0));

        float fade = 1.0 - smoothstep(0.7, 1.0, uProgress);
        float alpha = clamp(mainMask * 0.94 + edgeRim * 0.98, 0.0, 1.0) * fade * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Pilar de luz / brasa erosionada HDR para la Ultimate de Vaelen (Juicio Solar):
 * Reemplaza el cilindro plano de MeshBasicMaterial con un haz gótico-alquímico
 * de Pergamino Incandescente (#FFF4D6), Brasa (#C89B54) y Sangre Seca (#8F2426).
 */
export function createVaelenSolarBeaconMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uSeed: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xfff4d6) },
      uColorMid: { value: new THREE.Color(0xd99b43) },
      uColorDeep: { value: new THREE.Color(0x8f2426) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uSeed;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        if (uOpacity <= 0.01) discard;
        // Perfil radial suave del haz (más brillante en el núcleo)
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float verticalFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        // Filamentos descendentes de ceniza y brasa
        float n = fbm(vec2(vUv.x * 5.0 + uSeed, vUv.y * 4.5 + uTime * 3.8));
        float erosion = mix(0.22, 0.88, clamp(uProgress, 0.0, 1.0));
        float streaks = smoothstep(erosion - 0.14, erosion + 0.14, n + across * 0.42);

        float core = pow(max(0.0, across), 2.4) * verticalFade;
        float halo = pow(max(0.0, across), 1.1) * verticalFade * streaks;

        vec3 col = mix(uColorDeep, uColorMid, clamp(halo * 1.1, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(core * 1.25, 0.0, 1.0));
        vec3 hdrCol = col * 1.2 + uColorCore * core * 2.1;

        float alpha = clamp(halo * 0.65 + core * 0.9, 0.0, 1.0) * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Sello Alquímico Solar HDR en el suelo bajo Vaelen durante su Ultimate:
 * Anillos rúnicos concéntricos erosionados por FBM en paleta Ash & Cinder (0 GC).
 */
export function createVaelenUltimateSealMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xfff4d6) },
      uColorMid: { value: new THREE.Color(0xc89b54) },
      uColorDeep: { value: new THREE.Color(0x8f2426) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        if (uOpacity <= 0.01) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Anillos concéntricos góticos + 8 rayos solares
        float outerRing = 1.0 - smoothstep(0.0, 0.055, abs(r - 0.86));
        float midRing = 1.0 - smoothstep(0.0, 0.038, abs(r - 0.58));
        float innerRing = 1.0 - smoothstep(0.0, 0.032, abs(r - 0.30));
        float rays = pow(max(0.0, cos(ang * 8.0 - uTime * 1.6)), 10.0) * smoothstep(0.28, 0.56, r) * (1.0 - smoothstep(0.84, 0.92, r));
        float runeTicks = smoothstep(0.42, 0.65, sin(ang * 24.0 + uTime * 2.2)) * (1.0 - smoothstep(0.0, 0.065, abs(r - 0.72)));

        float n = fbm(vec2(p.x * 4.0 + uTime * 0.6, p.y * 4.0 - uTime * 0.5));
        float emberFloor = (1.0 - smoothstep(0.12, 0.92, r)) * smoothstep(0.32, 0.78, n) * 0.45;
        float erosion = mix(0.15, 0.95, smoothstep(0.62, 1.0, uProgress));
        float erodeMask = smoothstep(erosion - 0.1, erosion + 0.1, n + 0.38);

        float lineMask = clamp(outerRing * 1.15 + midRing * 0.9 + innerRing * 0.8 + rays * 0.85 + runeTicks * 0.7, 0.0, 1.0);
        vec3 col = mix(uColorDeep, uColorMid, clamp(emberFloor * 1.4 + lineMask * 0.7, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(outerRing * 0.85 + rays * 0.6, 0.0, 1.0));
        vec3 hdrCol = col * 1.1 + uColorCore * (outerRing + midRing * 0.6) * 1.65;

        float alpha = clamp((lineMask * 0.92 + emberFloor) * erodeMask, 0.0, 1.0) * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Sello Astrolabio Rúnico HDR para la Ultimate de Lyra (Tejedora Rúnica):
 * Paleta Jade Espectral (#1B5E54 -> #5B9A8B/#56F0D2 -> #E8FFF9) + Pergamino (#E6DFD3),
 * con 12 marcas astronómicas, anillos orbitales excéntricos y erosión FBM (0 GC).
 */
export function createLyraAstrolabeSealMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xe8fff9) },
      uColorMid: { value: new THREE.Color(0x56f0d2) },
      uColorDeep: { value: new THREE.Color(0x1b5e54) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        if (uOpacity <= 0.01) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Anillos de astrolabio + órbita excéntrica de eclipse
        float outerRing = 1.0 - smoothstep(0.0, 0.042, abs(r - 0.88));
        float midRing = 1.0 - smoothstep(0.0, 0.032, abs(r - 0.62));
        float innerRing = 1.0 - smoothstep(0.0, 0.026, abs(r - 0.34));
        vec2 eccP = p - vec2(cos(uTime * 1.1) * 0.12, sin(uTime * 1.1) * 0.12);
        float eccRing = 1.0 - smoothstep(0.0, 0.024, abs(length(eccP) - 0.52));

        // 12 divisiones astronómicas + runas giratorias
        float zodiacTicks = pow(max(0.0, cos(ang * 12.0 + uTime * 1.2)), 14.0) * smoothstep(0.58, 0.88, r) * (1.0 - smoothstep(0.88, 0.94, r));
        float starSpokes = pow(max(0.0, cos(ang * 6.0 - uTime * 0.8)), 18.0) * smoothstep(0.24, 0.62, r) * (1.0 - smoothstep(0.62, 0.72, r));
        float runeBand = smoothstep(0.35, 0.65, sin(ang * 36.0 - uTime * 2.4)) * (1.0 - smoothstep(0.0, 0.052, abs(r - 0.75)));

        float n = fbm(vec2(p.x * 4.2 + uTime * 0.5, p.y * 4.2 - uTime * 0.45));
        float mist = (1.0 - smoothstep(0.15, 0.95, r)) * smoothstep(0.36, 0.8, n) * 0.38;
        float erosion = mix(0.14, 0.96, smoothstep(0.65, 1.0, uProgress));
        float erodeMask = smoothstep(erosion - 0.1, erosion + 0.1, n + 0.4);

        float lines = clamp(outerRing * 1.15 + midRing * 0.95 + innerRing * 0.8 + eccRing * 0.85 + zodiacTicks + starSpokes * 0.85 + runeBand * 0.7, 0.0, 1.0);
        vec3 col = mix(uColorDeep, uColorMid, clamp(mist * 1.4 + lines * 0.75, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(outerRing * 0.8 + eccRing * 0.7 + zodiacTicks * 0.7, 0.0, 1.0));
        vec3 hdrCol = col * 1.1 + uColorCore * (outerRing + eccRing * 0.65) * 1.6;

        float alpha = clamp((lines * 0.92 + mist) * erodeMask, 0.0, 1.0) * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Onda expansiva rúnica HDR erosionada para la detonación de Lyra:
 * Reemplaza los planos MeshBasicMaterial con borde HDR en Jade Espectral y filamentos FBM.
 */
export function createLyraArcaneWaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xe8fff9) },
      uColorMid: { value: new THREE.Color(0x56f0d2) },
      uColorDeep: { value: new THREE.Color(0x1b5e54) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        if (uOpacity <= 0.01) discard;
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Banda expansiva con cola interior erosionada por ruido polar
        float band = smoothstep(0.56, 0.88, r) * (1.0 - smoothstep(0.92, 1.0, r));
        float leadingEdge = smoothstep(0.84, 0.94, r) * (1.0 - smoothstep(0.95, 1.0, r));
        float n = fbm(vec2(ang * 4.5 - uTime * 2.2, r * 9.0 - uTime * 3.0));
        float erosion = mix(0.24, 0.92, clamp(uProgress, 0.0, 1.0));
        float erodedBand = band * smoothstep(erosion - 0.12, erosion + 0.12, n + 0.36);

        // Destellos rúnicos a lo largo del frente de onda
        float runes = pow(max(0.0, sin(ang * 18.0 + uTime * 3.2)), 6.0) * leadingEdge;

        vec3 col = mix(uColorDeep, uColorMid, clamp(erodedBand * 1.15, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(leadingEdge * 0.85 + runes * 0.7, 0.0, 1.0));
        vec3 hdrCol = col * 1.15 + uColorCore * (leadingEdge * 1.65 + runes * 1.2);

        float alpha = clamp(erodedBand * 0.78 + leadingEdge * 0.95, 0.0, 1.0) * uOpacity;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

/**
 * Cúpula Fresnel de Eclipse HDR para Lyra:
 * Interior 100% limpio para visibilidad de combate, contorno Fresnel en Jade Espectral con venas FBM.
 */
export function createLyraEclipseDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uAlpha: { value: 0.0 },
      uColorCore: { value: new THREE.Color(0xe8fff9) },
      uColorMid: { value: new THREE.Color(0x56f0d2) },
      uColorDeep: { value: new THREE.Color(0x1b5e54) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uAlpha;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorDeep;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec2 vUv;
      ${GLSL_NOISE}

      void main() {
        if (uAlpha <= 0.01) discard;
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndv, 2.6);
        float n = fbm(vec2(vUv.x * 10.0 + uTime * 0.9, vUv.y * 6.0 - uTime * 1.4));
        float veins = smoothstep(0.46, 0.78, n) * fresnel;
        float baseRim = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.18, 0.42, vUv.y));

        vec3 col = mix(uColorDeep, uColorMid, clamp(fresnel * 1.2 + baseRim * 0.7, 0.0, 1.0));
        col = mix(col, uColorCore, clamp(veins * 0.85 + baseRim * 0.6, 0.0, 1.0));
        vec3 hdrCol = col * 1.15 + uColorCore * (veins * 1.4 + baseRim * 1.25);

        float alpha = clamp(fresnel * 0.62 + veins * 0.55 + baseRim * 0.75, 0.0, 1.0) * uAlpha;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(hdrCol, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}

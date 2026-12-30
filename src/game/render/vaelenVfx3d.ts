import * as THREE from 'three';
import { GLSL_NOISE_CHUNK as GLSL_NOISE } from './shaders/glslNoise';

/**
 * Shaders GLSL HDR + Geometrías 3D para los ataques pesados de Vaelen (Inquisidor de Brasa).
 * Implementa el pipeline de 5 pasos (Arc Mesh + UV Slide + Noise Erosion + HDR Edge Highlight + Wind Wrap)
 * más Blade Fire sobre el filo de la guadaña y Light Streaks direccionales.
 * Estética Ash & Cinder: pergamino incandescente (#FFF4D6), brasa (#F6B84C / #C89B54) y sangre seca (#8F2426).
 * Cero alocaciones por frame: todos los materiales actualizan uniforms in-place.
 */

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


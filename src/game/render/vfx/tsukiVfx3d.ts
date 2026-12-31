import * as THREE from 'three';
import { GLSL_NOISE_CHUNK as GLSL_NOISE } from '../shaders/glslNoise';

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

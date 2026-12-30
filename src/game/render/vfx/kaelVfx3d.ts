import * as THREE from 'three';
import { GLSL_NOISE_CHUNK as GLSL_NOISE } from '../shaders/glslNoise';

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

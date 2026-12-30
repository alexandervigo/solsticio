import * as THREE from 'three';
import { GLSL_NOISE_CHUNK as GLSL_NOISE } from '../shaders/glslNoise';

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



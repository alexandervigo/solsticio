import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality, GraphicsSettings, PerformanceTier } from '../types';
import { createGraphicsPreset } from '../storage';
import { buildChaoticBossArena, type BossArenaScene3D } from './bossArenaBuilder3d';
import { buildCathedralArchitecture, type CathedralScene3D } from './cathedralBuilder3d';
import { EntitySync3D } from './entitySync3d';
import { createCathedralEnvironment, createSharedMaterials } from './materials3d';
import { createCathedralFloorPBR, type PbrTextureSet } from './pbrTextures3d';
import { createAlchemySealTexture, createGlowTexture } from './proceduralAssets3d';
import { WORLD_SCALE, type RenderState3D } from './types';
import { VfxPools3D } from './vfxPools3d';

/** SSAO + DOF muy suave para el fondo lejano (solo tier 'high', 0 GC por frame, sin tocar bloom) */
const DepthAoDofShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uCameraNear: { value: 0.5 },
    uCameraFar: { value: 135.0 },
    uAoStrength: { value: 0.42 },
    uDofStart: { value: 21.5 },
    uDofEnd: { value: 35.0 },
    uDofMaxBlur: { value: 1.45 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uAoStrength;
    uniform float uDofStart;
    uniform float uDofEnd;
    uniform float uDofMaxBlur;
    varying vec2 vUv;

    float getLinearDepth(vec2 uv) {
      float fragCoordZ = texture2D(tDepth, clamp(uv, 0.001, 0.999)).x;
      float viewZ = perspectiveDepthToViewZ(fragCoordZ, uCameraNear, uCameraFar);
      return -viewZ;
    }

    void main() {
      vec4 baseTex = texture2D(tDiffuse, vUv);
      vec3 col = baseTex.rgb;
      float centerDepth = getLinearDepth(vUv);

      // 1. SSAO en espacio de pantalla (8 muestras Poisson sobre profundidad lineal)
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      float aoRadius = clamp(10.0 / max(centerDepth, 4.0), 0.35, 1.6) * 4.5;
      float occ = 0.0;
      vec2 offsets[8];
      offsets[0] = vec2( 0.85,  0.25);
      offsets[1] = vec2(-0.78,  0.42);
      offsets[2] = vec2( 0.32, -0.88);
      offsets[3] = vec2(-0.41, -0.76);
      offsets[4] = vec2( 0.55,  0.72);
      offsets[5] = vec2(-0.88, -0.22);
      offsets[6] = vec2( 0.14,  0.94);
      offsets[7] = vec2( 0.74, -0.52);

      for (int i = 0; i < 8; i++) {
        float sampleDepth = getLinearDepth(vUv + offsets[i] * texel * aoRadius);
        float diff = centerDepth - sampleDepth;
        float rangeCheck = smoothstep(2.4, 0.15, abs(diff));
        occ += step(0.06, diff) * smoothstep(0.06, 0.65, diff) * rangeCheck;
      }
      float ao = 1.0 - (occ / 8.0) * uAoStrength;
      col *= clamp(ao, 0.58, 1.0);

      // 2. DOF muy suave exclusivamente para el fondo lejano (mantiene al héroe 100% nítido)
      float coc = smoothstep(uDofStart, uDofEnd, centerDepth);
      if (coc > 0.02) {
        vec2 blurStep = texel * (coc * uDofMaxBlur);
        vec3 acc = col * 0.36;
        acc += texture2D(tDiffuse, clamp(vUv + vec2( blurStep.x,  blurStep.y), 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(vUv + vec2(-blurStep.x,  blurStep.y), 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(vUv + vec2( blurStep.x, -blurStep.y), 0.001, 0.999)).rgb * 0.16;
        acc += texture2D(tDiffuse, clamp(vUv + vec2(-blurStep.x, -blurStep.y), 0.001, 0.999)).rgb * 0.16;
        col = mix(col, acc, coc * 0.72);
      }

      gl_FragColor = vec4(col, baseTex.a);
    }
  `,
};

// Parche global de niebla con gradiente por distancia (perspectiva atmosférica Ash & Cinder):
// cerca neutro cálido sin perder al héroe, fondo más claro y azul-violeta (0 GC por frame).
let distanceFogPatched = false;
function ensureDistanceGradientFogChunk(): void {
  if (distanceFogPatched) return;
  distanceFogPatched = true;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        float nearOffset = max(0.0, vFogDepth - 11.5);
        float fogFactor = 1.0 - exp( - fogDensity * fogDensity * nearOffset * nearOffset );
        float farMix = smoothstep(14.5, 29.0, vFogDepth);
        vec3 nearWarmFog = vec3(0.055, 0.048, 0.044);
        vec3 gradFogColor = mix(nearWarmFog, fogColor, farMix);
        gl_FragColor.rgb = mix( gl_FragColor.rgb, gradFogColor, clamp(fogFactor, 0.0, 0.88) );
      #else
        float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
        gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
      #endif
    #endif
  `;
}

/** Post-proceso cinematográfico ligero: viñeteado gótico + etalonaje + aberración cromática + desenfoque direccional opcional */
const GothicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignetteDarkness: { value: 0.38 },
    uVignetteOffset: { value: 1.05 },
    uChromatic: { value: 0.0 },
    uGradingEnabled: { value: 1.0 },
    uMotionBlur: { value: 0.0 },
    uMotionDir: { value: new THREE.Vector2(1.0, 0.0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteDarkness;
    uniform float uVignetteOffset;
    uniform float uChromatic;
    uniform float uGradingEnabled;
    uniform float uMotionBlur;
    uniform vec2 uMotionDir;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Desenfoque de movimiento direccional sutil únicamente durante esquives (-15% calibrado para nitidez)
      if (uMotionBlur > 0.002) {
        vec2 stepUv = uMotionDir * uMotionBlur * 0.0102;
        vec3 acc = col * 0.44;
        acc += texture2D(tDiffuse, clamp(vUv + stepUv, 0.001, 0.999)).rgb * 0.22;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv, 0.001, 0.999)).rgb * 0.22;
        acc += texture2D(tDiffuse, clamp(vUv + stepUv * 2.0, 0.001, 0.999)).rgb * 0.06;
        acc += texture2D(tDiffuse, clamp(vUv - stepUv * 2.0, 0.001, 0.999)).rgb * 0.06;
        col = acc;
      }

      // Aberración cromática radial únicamente durante el Impact Frame de Ultimate
      if (uChromatic > 0.0005) {
        vec2 dir = (vUv - 0.5) * uChromatic;
        col.r = texture2D(tDiffuse, vUv + dir).r;
        col.b = texture2D(tDiffuse, vUv - dir).b;
      }

      if (uGradingEnabled > 0.5) {
        // Etalonaje cinematográfico Ash & Cinder (Dark Souls III × Metaphor: ReFantazio)
        // 1. Curva S fílmica segura para HDR (solo moldea [0..1] y preserva highlights > 1.0 sin invertir canales ni generar arcoíris iridiscente)
        vec3 safeCol = max(col, vec3(0.0));
        vec3 ldr = clamp(safeCol, 0.0, 1.0);
        vec3 hdrExcess = max(safeCol - vec3(1.0), vec3(0.0));
        vec3 sCurve = ldr * ldr * (3.0 - 2.0 * ldr);
        col = mix(ldr, sCurve, 0.18) + hdrExcess;

        // 2. Split-toning gótico-alquímico: sombras azul-obsidiana profundas, medios/altas luces bronce-vela cálidos
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 shadowTint = vec3(0.86, 0.90, 1.09);
        vec3 midTint = vec3(1.01, 0.99, 0.97);
        vec3 highlightTint = vec3(1.09, 1.01, 0.90);
        vec3 grade = mix(shadowTint, midTint, smoothstep(0.02, 0.36, luma));
        grade = mix(grade, highlightTint, smoothstep(0.36, 0.85, luma));
        col *= grade;

        // 3. Vibrancia contenida para que el bronce, carmesí y zafiro resalten sin saturación neón
        float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        col = max(mix(vec3(postLuma), col, 1.07), vec3(0.0));

        // 4. Viñeteado cinematográfico suave hacia los bordes
        vec2 uv = (vUv - 0.5) * uVignetteOffset;
        float vig = clamp(1.0 - dot(uv, uv) * uVignetteDarkness * 2.05, 0.52, 1.0);
        col *= vig;
      }

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/** Haz volumétrico aditivo de ventana gótica (gradiente hacia el origen + Fresnel suave, 1 draw call por haz, 0 GC) */
function createWindowBeamMaterial(colorHex: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uFade: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFade;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        // vUv.y = 1.0 en la ventana (origen), 0.0 en el piso
        float floorFade = smoothstep(0.0, 0.24, vUv.y);
        float originGrad = mix(0.28, 1.0, pow(clamp(vUv.y, 0.0, 1.0), 0.7));
        float topSoft = 1.0 - smoothstep(0.92, 1.0, vUv.y);
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewPos)));
        float edgeFade = pow(ndotv, 1.45);
        float alpha = floorFade * originGrad * topSoft * edgeFade * uOpacity * uFade;
        if (alpha < 0.002) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/** Estrato de niebla baja volumétrica atmosférica (shader FBM ligero de 1 draw call, 0 GC) */
function createVolumetricMistMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uOffset: { value: new THREE.Vector2(0, 0) },
      uColor: { value: new THREE.Color(0x5a6882) },
      uOpacity: { value: 0.2 },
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
      uniform vec2 uOffset;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        vec2 p = vUv * 4.5 + uOffset * 0.08;
        float n1 = noise(p + vec2(uTime * 0.08, -uTime * 0.05));
        float n2 = noise(p * 2.1 - vec2(uTime * 0.06, uTime * 0.09));
        float mist = smoothstep(0.32, 0.85, n1 * 0.65 + n2 * 0.35);
        float edgeFade = 1.0 - smoothstep(0.28, 0.5, length(vUv - 0.5));
        float alpha = mist * edgeFade * uOpacity;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/** Grieta dimensional de Victoria: rasga el fondo presente (Catedral o Arena) revelando el Solsticio */
function createVictorySolsticeRiftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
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
      uniform float uOpen;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.08 + vec2(1.7, -1.3);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        if (uOpen <= 0.002) discard;

        // Coordenadas centradas [-1, 1] con ligera inclinación dramática de fractura
        vec2 p = (vUv - 0.5) * 2.0;
        float openEase = smoothstep(0.0, 1.0, uOpen);

        // Eje irregular de la grieta (rasgadura orgánica de cristal/realidad)
        float jag1 = (fbm(vec2(p.y * 2.6, 1.4)) - 0.5) * 0.24;
        float jag2 = (fbm(vec2(p.y * 7.5, 4.2)) - 0.5) * 0.085;
        float spineX = p.y * 0.14 + jag1 + jag2;

        // Perfil vertical ahusado (puntas afiladas arriba y abajo, vientre ancho en el centro)
        float verticalSpan = smoothstep(0.94, 0.12, abs(p.y) / max(0.25, 0.35 + openEase * 0.65));
        float edgeNoise = (fbm(vec2(p.y * 5.2, sign(p.x - spineX) * 2.1 + 3.0)) - 0.5) * 0.16;
        float halfWidth = max(0.0, (0.015 + openEase * 0.66) * verticalSpan + edgeNoise * openEase * verticalSpan);

        float distFromSpine = abs(p.x - spineX);
        float signedDist = distFromSpine - halfWidth;

        // Ramas secundarias de fractura fina irradiando desde el borde de la grieta
        float branchNoise = abs(fbm(p * 6.5 + vec2(0.0, uTime * 0.02)) - 0.5);
        float branchZone = smoothstep(0.26, 0.0, signedDist) * step(0.0, signedDist) * verticalSpan;
        float hairlineCracks = smoothstep(0.026, 0.003, branchNoise) * branchZone * openEase;

        // Máscara interior de la grieta (ventana abierta al Solsticio)
        float inside = 1.0 - smoothstep(-0.022, 0.014, signedDist);
        // Borde incandescente rasgado
        float rim = exp(-abs(signedDist) * 26.0) * verticalSpan * (0.55 + 0.45 * openEase);
        float innerFlash = exp(-abs(signedDist) * 75.0) * verticalSpan;

        // --- ESCENA DEL SOLSTICIO DENTRO DE LA GRIETA ---
        vec2 sp = p - vec2(-0.02, 0.02); // Centro del Sol del Solsticio bien encuadrado dentro de la grieta
        float r = length(sp);
        float ang = atan(sp.y, sp.x);

        // Cielo crepuscular del Solsticio: cenit obsidiana, nubes de ceniza y horizonte carmesí-bronce
        float cloud = fbm(vec2(p.x * 2.2 + uTime * 0.03, p.y * 3.1 - uTime * 0.018));
        float horizon = exp(-abs(p.y + 0.38) * 3.6);
        vec3 skyTop = vec3(0.032, 0.024, 0.042);
        vec3 skyMid = vec3(0.14, 0.068, 0.062);
        vec3 skyHorizon = vec3(0.62, 0.34, 0.14);
        vec3 solsticeCol = mix(skyTop, skyMid, smoothstep(0.75, -0.35, p.y));
        solsticeCol = mix(solsticeCol, skyHorizon, clamp(horizon * 0.85 + cloud * 0.25, 0.0, 1.0));
        solsticeCol += vec3(0.22, 0.12, 0.07) * smoothstep(0.38, 0.82, cloud) * 0.55;

        // Rayos crepusculares volumétricos girando suavemente detrás del Solsticio
        float ray1 = pow(max(0.0, sin(ang * 7.0 + uTime * 0.16) * 0.5 + 0.5), 3.0);
        float ray2 = pow(max(0.0, cos(ang * 13.0 - uTime * 0.11) * 0.5 + 0.5), 4.0);
        float rays = (ray1 * 0.65 + ray2 * 0.35) * exp(-r * 1.65);
        solsticeCol += vec3(0.95, 0.72, 0.34) * rays * 0.58;

        // Halo y corona solar del Solsticio (disco eclipsado de obsidiana + corona dorada ardiente)
        float coronaWave = fbm(vec2(ang * 3.0, r * 6.0 - uTime * 0.35));
        float sunRadius = 0.20;
        float eclipseCore = smoothstep(sunRadius + 0.012, sunRadius - 0.014, r);
        float coronaTight = exp(-abs(r - sunRadius) * 28.0) * (0.95 + 0.35 * coronaWave);
        float coronaWide = exp(-abs(r - sunRadius * 1.08) * 6.5) * (0.42 + 0.25 * coronaWave);
        float crossFlare = exp(-abs(sp.y) * 26.0) * exp(-abs(sp.x) * 3.8) * 0.45;

        vec3 solarGold = vec3(0.94, 0.66, 0.24);
        vec3 ashParchment = vec3(0.96, 0.92, 0.84);

        solsticeCol += solarGold * coronaWide;
        solsticeCol = mix(solsticeCol, vec3(0.018, 0.014, 0.022), eclipseCore);
        solsticeCol += mix(solarGold, ashParchment, 0.55) * coronaTight * 1.15;
        solsticeCol += ashParchment * crossFlare * (1.0 - eclipseCore * 0.75);

        // Chispas de ceniza dorada flotando dentro del Solsticio
        vec2 sparkGrid = p * 18.0 + vec2(0.0, -uTime * 0.45);
        float spark = step(0.986, hash(floor(sparkGrid)));
        solsticeCol += ashParchment * spark * 0.7;

        // Composición final: interior del Solsticio + bordes incandescentes + grietas finas
        vec3 rimColor = mix(solarGold, ashParchment, 0.42);
        vec3 finalCol = solsticeCol * inside;
        finalCol += rimColor * rim * 1.15;
        finalCol += ashParchment * innerFlash * 0.85;
        finalCol += mix(solarGold, ashParchment, 0.3) * hairlineCracks * 1.25;

        // Destello inicial sutil al rasgarse la grieta (uOpen cerca de 0.15)
        float tearBurst = exp(-pow((uOpen - 0.16) * 5.5, 2.0)) * verticalSpan * exp(-distFromSpine * 10.0);
        finalCol += ashParchment * tearBurst * 0.75;

        float alpha = clamp(inside + rim * 0.9 + hairlineCracks * 0.85 + tearBurst * 0.65, 0.0, 1.0);
        // Desvanecimiento limpio hacia los límites del plano para evitar cualquier corte rectangular
        float boxFade = smoothstep(1.0, 0.84, max(abs(p.x), abs(p.y)));
        alpha *= boxFade;
        if (alpha < 0.004) discard;

        gl_FragColor = vec4(finalCol, alpha);
      }
    `,
  });
}

/** Cúpula celeste atmosférica del Eclipse (1 draw call, 0 texturas, elimina el fondo vacío) */
function createEclipseSkyDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vDir;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Gradiente gótico: horizonte brumoso índigo-ceniza -> cenit obsidiana profundo
        vec3 horizonCol = vec3(0.095, 0.098, 0.155);
        vec3 midCol = vec3(0.042, 0.048, 0.088);
        vec3 zenithCol = vec3(0.018, 0.020, 0.038);
        vec3 col = mix(horizonCol, midCol, smoothstep(0.0, 0.28, h));
        col = mix(col, zenithCol, smoothstep(0.24, 0.85, h));

        // Nubes altas de ceniza desplazándose lentamente por el cielo de la catedral
        vec2 cloudUv = d.xz / (h + 0.22) * 0.65;
        float c1 = noise(cloudUv + vec2(uTime * 0.012, -uTime * 0.008));
        float c2 = noise(cloudUv * 2.2 - vec2(uTime * 0.009, uTime * 0.014));
        float clouds = smoothstep(0.38, 0.84, c1 * 0.65 + c2 * 0.35) * smoothstep(0.02, 0.25, h) * (1.0 - smoothstep(0.55, 0.95, h));
        col += vec3(0.07, 0.065, 0.095) * clouds;

        // Halo lejano del Eclipse Solar en el horizonte norte (-Z)
        vec3 sunDir = normalize(vec3(0.08, 0.24, -0.96));
        float sunDot = max(0.0, dot(d, sunDir));
        float corona = pow(sunDot, 22.0) * 0.42 + pow(sunDot, 160.0) * 0.85;
        float eclipseCore = smoothstep(0.9965, 0.9985, sunDot);
        col += vec3(0.78, 0.42, 0.18) * corona * (1.0 - eclipseCore * 0.85);
        col = mix(col, vec3(0.012, 0.01, 0.016), eclipseCore);

        // Bruma cálida sutil justo en la línea del horizonte
        float lowGlow = exp(-abs(d.y) * 9.0) * 0.14;
        col += vec3(0.24, 0.16, 0.14) * lowGlow;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

const DEPTH_SKIP_LAYER = 1;

export class Renderer3D {
  public readonly domElement: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly materials = createSharedMaterials();

  private readonly floorPbr: PbrTextureSet;
  private readonly envRt: THREE.WebGLRenderTarget;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly alchemySealTex: THREE.CanvasTexture;

  private readonly floorMesh: THREE.Mesh;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly heroLight: THREE.PointLight;
  private readonly brazierLights: THREE.PointLight[] = [];
  private readonly windowSpotLights: THREE.SpotLight[] = [];
  private readonly windowBeamGeo: THREE.CylinderGeometry;
  private readonly windowBeamAmberMat: THREE.ShaderMaterial;
  private readonly windowBeamBlueMat: THREE.ShaderMaterial;
  private readonly windowBeamMeshes: THREE.Mesh[] = [];
  private readonly beamDir = new THREE.Vector3();
  private readonly beamMid = new THREE.Vector3();
  private readonly beamUp = new THREE.Vector3(0, 1, 0);
  private readonly cathedral: CathedralScene3D;
  private readonly bossArenaScene: BossArenaScene3D;
  private readonly bossAuraLight: THREE.PointLight;
  private readonly emberPoints: THREE.Points;
  private readonly emberMeta: Array<{ vx: number; vy: number; vz: number; phase: number; beamIdx: number; beamT: number; radialX: number; radialZ: number }> = [];
  private readonly volumetricMistMesh: THREE.Mesh;
  private readonly volumetricMistMat: THREE.ShaderMaterial;
  private readonly skyDomeMesh: THREE.Mesh;
  private readonly skyDomeMat: THREE.ShaderMaterial;
  private readonly victoryRiftMesh: THREE.Mesh;
  private readonly victoryRiftMat: THREE.ShaderMaterial;

  private readonly entitySync: EntitySync3D;
  private readonly vfxRoot = new THREE.Group();
  private readonly vfxPools: VfxPools3D;
  private readonly composer: EffectComposer;
  private readonly composerTarget: THREE.WebGLRenderTarget;
  private readonly depthTarget: THREE.WebGLRenderTarget;
  private readonly depthOverrideMat: THREE.MeshBasicMaterial;
  private readonly aoDofPass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;

  private graphicsQuality: GraphicsQuality = 'high';
  private graphicsSettings: GraphicsSettings = createGraphicsPreset('high');
  private readonly reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private lastWidth = window.innerWidth;
  private lastHeight = window.innerHeight;
  private lastTier: PerformanceTier = 2;
  private renderScale = 1;
  private liteMode = false;
  private readonly coarseDevice =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  private camX = 0;
  private camZ = 0;
  private currentFov = 38;
  private prevUltDetonated = false;
  private chromaticPulse = 0;
  private lastRenderTime = 0;
  private readonly tmpVec = new THREE.Vector3();
  private readonly ndcVec = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly frustum = new THREE.Frustum();
  private readonly projScreenMatrix = new THREE.Matrix4();
  private readonly worldAimOut = { x: 0, y: 0 };
  private readonly baseFogColor = new THREE.Color(0x465282);
  private readonly domainFogColor = new THREE.Color();

  constructor(container: HTMLElement) {
    ensureDistanceGradientFogChunk();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.coarseDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x090a0f, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.domElement = this.renderer.domElement;
    this.domElement.className = 'game-canvas-3d';
    this.domElement.style.position = 'absolute';
    this.domElement.style.inset = '0';
    this.domElement.style.width = '100%';
    this.domElement.style.height = '100%';
    this.domElement.style.zIndex = '0';
    this.domElement.style.pointerEvents = 'none';
    container.prepend(this.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x465282, 0.034);
    this.envRt = createCathedralEnvironment(this.renderer);
    this.scene.environment = this.envRt.texture;
    this.scene.environmentIntensity = 0.65;

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 135);
    this.camera.layers.enableAll();
    this.camera.position.set(0, 13.8, 11.6);
    this.camera.lookAt(0, 0.75, 0);

    // Cúpula celeste del Eclipse (elimina el vacío plano en horizonte y victorias)
    this.skyDomeMat = createEclipseSkyDomeMaterial();
    this.skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(76, 24, 16), this.skyDomeMat);
    this.skyDomeMesh.frustumCulled = false;
    this.skyDomeMesh.renderOrder = -10;
    this.skyDomeMesh.layers.set(DEPTH_SKIP_LAYER);
    this.scene.add(this.skyDomeMesh);

    // Iluminación cinematográfica gótica (luz lunar fría + contra cálido de bronce + antorchas físicas)
    this.hemiLight = new THREE.HemisphereLight(0x7c92c4, 0x16121b, 0.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xdde8ff, 1.55);
    this.sunLight.position.set(10, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    const d = 15;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xf0a04b, 1.85);
    this.rimLight.position.set(-10, 9.5, -18);
    this.scene.add(this.rimLight, this.rimLight.target);

    // Luces puntuales calibradas físicamente en candelas (decay = 2)
    this.heroLight = new THREE.PointLight(0xffb454, 12, 13, 2);
    this.heroLight.position.set(0, 3.0, 0);
    this.scene.add(this.heroLight);

    for (let i = 0; i < 2; i++) {
      const bl = new THREE.PointLight(0xff8429, 13, 12, 2);
      bl.position.set(0, -10, 0);
      this.scene.add(bl);
      this.brazierLights.push(bl);
    }

    // Ventanas reales de la catedral (azul 0x4a78d8 y ámbar 0xe8964a): 4 SpotLights, castShadow solo en las 2 más cercanas
    const windowLightColors = [0xe8964a, 0x4a78d8, 0xe8964a, 0x4a78d8];
    for (let i = 0; i < windowLightColors.length; i++) {
      const sl = new THREE.SpotLight(windowLightColors[i], 360, 42, 0.5, 0.8, 2);
      sl.position.set(0, 11, 0);
      sl.target.position.set(0, 0, 0);
      sl.castShadow = i < 2;
      if (sl.castShadow) {
        sl.shadow.mapSize.set(1024, 1024);
        sl.shadow.bias = -0.0004;
        sl.shadow.normalBias = 0.03;
        sl.shadow.camera.near = 2;
        sl.shadow.camera.far = 36;
      }
      this.scene.add(sl, sl.target);
      this.windowSpotLights.push(sl);
    }

    // Haces volumétricos aditivos (1 draw call por haz, geometría y materiales compartidos, 0 GC)
    this.windowBeamGeo = new THREE.CylinderGeometry(0.85, 4.1, 1, 20, 1, true);
    this.windowBeamAmberMat = createWindowBeamMaterial(0xe8964a, 0.10);
    this.windowBeamBlueMat = createWindowBeamMaterial(0x4a78d8, 0.11);
    for (let i = 0; i < windowLightColors.length; i++) {
      const mat = i % 2 === 0 ? this.windowBeamAmberMat : this.windowBeamBlueMat;
      const beam = new THREE.Mesh(this.windowBeamGeo, mat);
      beam.renderOrder = 3;
      beam.frustumCulled = false;
      beam.layers.set(DEPTH_SKIP_LAYER);
      this.scene.add(beam);
      this.windowBeamMeshes.push(beam);
    }

    this.glowTex = createGlowTexture();
    this.alchemySealTex = createAlchemySealTexture();

    // Suelo infinito PBR real (albedo + Sobel normalMap + roughnessMap de losas góticas)
    this.floorPbr = createCathedralFloorPBR(20);
    const floorGeo = new THREE.PlaneGeometry(130, 130);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorPbr.map,
      normalMap: this.floorPbr.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: this.floorPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.30,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI * 0.5;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Arquitectura de Catedral Gótica instanciada (~14 draw calls en lugar de ~300)
    this.cathedral = buildCathedralArchitecture(this.materials, this.glowTex);
    this.scene.add(this.cathedral.root);

    // Dimensión Caótica del Jefe Final (oculta fuera de la zona del jefe)
    this.bossArenaScene = buildChaoticBossArena(this.materials, this.glowTex);
    this.bossArenaScene.root.visible = false;
    this.scene.add(this.bossArenaScene.root);

    this.bossAuraLight = new THREE.PointLight(0xb026ff, 0, 26, 2);
    this.bossAuraLight.position.set(0, -10, 0);
    this.scene.add(this.bossAuraLight);

    // Brasas ambientales y estrato de bruma volumétrica atmosférica (1 draw call)
    this.emberPoints = this.buildEmberPoints();
    this.emberPoints.layers.set(DEPTH_SKIP_LAYER);
    this.scene.add(this.emberPoints);

    this.volumetricMistMat = createVolumetricMistMaterial();
    const mistGeo = new THREE.PlaneGeometry(44, 44);
    mistGeo.rotateX(-Math.PI * 0.5);
    this.volumetricMistMesh = new THREE.Mesh(mistGeo, this.volumetricMistMat);
    this.volumetricMistMesh.position.y = 0.58;
    this.volumetricMistMesh.renderOrder = 2;
    this.volumetricMistMesh.layers.set(DEPTH_SKIP_LAYER);
    this.scene.add(this.volumetricMistMesh);

    // Grieta dimensional de Victoria (oculta hasta derrotar al Jefe Final, 1 draw call, 0 GC)
    this.victoryRiftMat = createVictorySolsticeRiftMaterial();
    this.victoryRiftMesh = new THREE.Mesh(new THREE.PlaneGeometry(16.5, 11.2), this.victoryRiftMat);
    this.victoryRiftMesh.visible = false;
    this.victoryRiftMesh.frustumCulled = false;
    this.victoryRiftMesh.renderOrder = 4;
    this.victoryRiftMesh.layers.set(DEPTH_SKIP_LAYER);
    this.scene.add(this.victoryRiftMesh);

    // Subsistemas especializados
    this.entitySync = new EntitySync3D(this.scene, this.materials);
    this.scene.add(this.vfxRoot);
    this.vfxPools = new VfxPools3D(this.vfxRoot, this.materials, this.glowTex, this.alchemySealTex);

    // Post-procesado HDR: MSAA 4× en desktop WebGL2; en táctiles/WebGL1 usar UnsignedByteType seguro para nunca fallar al crear el renderer
    const isCoarseTouch =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    this.composerTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: isWebGL2 && !isCoarseTouch ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isWebGL2 && !isCoarseTouch ? 4 : 0,
    });
    this.composer = new EffectComposer(this.renderer, this.composerTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    // Pre-pase ligero de profundidad a media resolución para SSAO + DOF suave en tier 'high' (0 GC)
    const dw = Math.max(2, Math.floor(window.innerWidth * 0.5));
    const dh = Math.max(2, Math.floor(window.innerHeight * 0.5));
    const depthTex = new THREE.DepthTexture(dw, dh);
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;
    this.depthTarget = new THREE.WebGLRenderTarget(dw, dh, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: depthTex,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.depthOverrideMat = new THREE.MeshBasicMaterial({ colorWrite: false });
    this.aoDofPass = new ShaderPass(DepthAoDofShader);
    this.aoDofPass.uniforms.tDepth.value = depthTex;
    this.aoDofPass.uniforms.uCameraNear.value = this.camera.near;
    this.aoDofPass.uniforms.uCameraFar.value = this.camera.far;
    this.aoDofPass.enabled = isWebGL2 && !isCoarseTouch;
    this.composer.addPass(this.aoDofPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.18,
      0.22,
      0.96
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(GothicGradeShader);
    this.composer.addPass(this.gradePass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.setGraphicsQuality('high');

    // Precalentar rig del Jefe Final, Portal, Pilares Rituales y shaders/depth-pass de la Arena del Jefe
    // durante la precarga inicial (en portada) para eliminar el freeze al abrir o cruzar el portal
    const prewarmedBoss = this.entitySync.prewarmEnemyRig('boss');
    this.bossArenaScene.root.visible = true;
    this.victoryRiftMesh.visible = true;
    this.vfxPools.setBossPortalPrewarmVisible(true);
    this.renderer.compile(this.scene, this.camera);
    if (this.aoDofPass.enabled) {
      const prevOverride = this.scene.overrideMaterial;
      this.scene.overrideMaterial = this.depthOverrideMat;
      this.renderer.compile(this.scene, this.camera);
      this.scene.overrideMaterial = prevOverride;
    }
    this.bossArenaScene.root.visible = false;
    this.victoryRiftMesh.visible = false;
    this.vfxPools.setBossPortalPrewarmVisible(false);
    this.entitySync.releasePrewarmedRig('boss', prewarmedBoss);
  }

  private buildEmberPoints(): THREE.Points {
    const ambientCount = 56;
    const beamDustPerBeam = 16;
    const beamCount = 4;
    const emberCount = ambientCount + beamDustPerBeam * beamCount;
    const pos = new Float32Array(emberCount * 3);
    const col = new Float32Array(emberCount * 3);
    this.emberMeta.length = 0;

    const cAmbient = new THREE.Color(0xe6b86a);
    const cAmberDust = new THREE.Color(0xf6c982);
    const cBlueDust = new THREE.Color(0x90baf8);

    for (let i = 0; i < emberCount; i++) {
      const isBeamDust = i >= ambientCount;
      const beamIdx = isBeamDust ? Math.floor((i - ambientCount) / beamDustPerBeam) % beamCount : -1;
      const beamT = Math.random();
      const radialAngle = Math.random() * Math.PI * 2;
      const radialDist = Math.sqrt(Math.random()) * 2.1;

      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = 0.3 + Math.random() * 6.8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 34;

      const c = !isBeamDust ? cAmbient : beamIdx % 2 === 0 ? cAmberDust : cBlueDust;
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;

      this.emberMeta.push({
        vx: (Math.random() - 0.35) * 0.45,
        vy: isBeamDust ? 0.08 + Math.random() * 0.16 : 0.25 + Math.random() * 0.42,
        vz: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
        beamIdx,
        beamT,
        radialX: Math.cos(radialAngle) * radialDist,
        radialZ: Math.sin(radialAngle) * radialDist,
      });
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    emberGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const emberMat = new THREE.PointsMaterial({
      size: 0.105,
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Points(emberGeo, emberMat);
  }

  public setVisible(visible: boolean): void {
    this.domElement.style.display = visible ? 'block' : 'none';
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.setGraphicsSettings(createGraphicsPreset(quality));
  }

  public setGraphicsSettings(settings: GraphicsSettings): void {
    this.graphicsSettings = { ...settings };
    this.graphicsQuality = settings.baseTier;
    const tier = settings.baseTier;

    // 5. Sombras direccionales suaves (en móvil solo 1 shadow map direccional de 512/1024; sin sombras de SpotLights)
    const wantShadowSize = this.coarseDevice
      ? tier === 'high'
        ? 1024
        : 512
      : tier === 'high'
        ? 2048
        : 1024;
    if (this.sunLight.shadow.mapSize.x !== wantShadowSize) {
      this.sunLight.shadow.mapSize.set(wantShadowSize, wantShadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.sunLight.shadow.radius = this.coarseDevice ? 1.2 : tier === 'high' ? 2.8 : 1.6;
    this.sunLight.castShadow = settings.shadows;

    const wantSpotShadowSize = tier === 'high' ? 1024 : 512;
    for (let i = 0; i < this.windowSpotLights.length; i++) {
      const sl = this.windowSpotLights[i];
      if (i < 2 && !this.coarseDevice) {
        sl.castShadow = settings.shadows;
        if (sl.shadow.mapSize.x !== wantSpotShadowSize) {
          sl.shadow.mapSize.set(wantSpotShadowSize, wantSpotShadowSize);
          if (sl.shadow.map) {
            sl.shadow.map.dispose();
            sl.shadow.map = null;
          }
        }
      } else {
        sl.castShadow = false;
      }
    }

    // 2 & 3. Mapas de Normales y Rugosidad PBR (desactivados en tier 'low' para GPUs débiles)
    const pbrScale = tier === 'low' ? 0 : tier === 'medium' ? 0.8 : 1.15;
    const floorNormalScale = tier === 'low' ? 0 : tier === 'medium' ? 1.15 : 1.6;
    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    floorMat.normalScale.set(floorNormalScale, floorNormalScale);
    this.materials.steelDark.normalScale.set(pbrScale * 0.48, pbrScale * 0.48);
    this.materials.steelBright.normalScale.set(pbrScale * 0.32, pbrScale * 0.32);
    this.materials.bronze.normalScale.set(pbrScale * 0.35, pbrScale * 0.35);
    this.materials.crimsonCloth.normalScale.set(pbrScale * 0.4, pbrScale * 0.4);
    this.materials.ochreCloth.normalScale.set(pbrScale * 0.4, pbrScale * 0.4);
    this.materials.obsidian.normalScale.set(pbrScale * 0.45, pbrScale * 0.45);

    // 4 & 6. Oclusión ambiental de contacto + Malla de alta densidad (.glb HD vs procedural ligero)
    this.entitySync.setGraphicsOptions({
      highDensityMesh: settings.highDensityMesh,
      contactAo: tier !== 'low',
    });

    // 9. Niebla atmosférica (estratos volumétricos + brasas)
    this.emberPoints.visible = settings.volumetricFog;
    this.volumetricMistMesh.visible = settings.volumetricFog;

    // 11. Resplandor emisivo (Bloom HDR — sin modificar) + SSAO/DOF exclusivo de tier 'high'
    this.bloomPass.enabled = settings.bloom;
    this.bloomPass.strength = tier === 'high' ? 0.18 : 0.12;
    this.aoDofPass.enabled =
      tier === 'high' && !this.coarseDevice && this.renderer.capabilities.isWebGL2;

    // 12. Mapeo de tonos ACES (siempre activo) + Etalonaje cinematográfico (toggle personal)
    this.gradePass.uniforms.uGradingEnabled.value = settings.colorGrading ? 1.0 : 0.0;
    if (!settings.motionBlur || this.reducedMotion) {
      this.gradePass.uniforms.uMotionBlur.value = 0.0;
    }
    this.renderer.toneMappingExposure = tier === 'medium' ? 1.08 : 1.06;
    this.resize(this.lastWidth, this.lastHeight, this.lastTier);
  }

  /** Perfil dinámico del gobernador de rendimiento: escala de resolución y modo ligero (sin postprocesado). */
  public setPerfProfile(scale: number, lite: boolean, tier: PerformanceTier): void {
    this.renderScale = scale;
    this.liteMode = lite;
    this.resize(this.lastWidth, this.lastHeight, tier);
  }

  public resize(width: number, height: number, tier: PerformanceTier): void {
    this.lastWidth = width;
    this.lastHeight = height;
    this.lastTier = tier;

    // 6. DPR acoplado a Malla de alta densidad y perfil base
    const maxDpr = !this.graphicsSettings.highDensityMesh
      ? 1.0
      : this.graphicsQuality === 'low'
        ? 1.0
        : this.graphicsQuality === 'medium'
          ? 1.5
          : 2.0;
    let dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    if (this.coarseDevice) {
      // Presupuesto de píxeles en móviles: evita renderizar 3x en pantallas de alta densidad
      const budget =
        this.graphicsQuality === 'low' ? 0.72e6 : this.graphicsQuality === 'medium' ? 1.15e6 : 1.75e6;
      dpr = Math.min(dpr, Math.sqrt(budget / Math.max(1, width * height)));
    }
    dpr = Math.max(0.5, dpr * this.renderScale);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = this.graphicsSettings.shadows && tier >= 2 && !this.liteMode;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    const dw = Math.max(2, Math.floor(width * dpr * 0.5));
    const dh = Math.max(2, Math.floor(height * dpr * 0.5));
    this.depthTarget.setSize(dw, dh);
    this.aoDofPass.uniforms.uResolution.value.set(width * dpr, height * dpr);
  }

  public projectToScreen(wx2d: number, wy2d: number, height3d = 1.6): { x: number; y: number } {
    this.tmpVec.set(wx2d * WORLD_SCALE, height3d, wy2d * WORLD_SCALE);
    this.tmpVec.project(this.camera);
    let ndcX = this.tmpVec.x;
    let ndcY = this.tmpVec.y;
    // Si el punto está detrás del plano cercano de la cámara (z > 1), la proyección
    // perspectiva invierte X/Y 180°. Corregirlo y empujarlo fuera de pantalla.
    if (this.tmpVec.z > 1) {
      ndcX = -ndcX;
      ndcY = -ndcY;
      const mag = Math.hypot(ndcX, ndcY) || 1;
      ndcX = (ndcX / mag) * 2.2;
      ndcY = (ndcY / mag) * 2.2;
    }
    return {
      x: (ndcX * 0.5 + 0.5) * this.lastWidth,
      y: (-ndcY * 0.5 + 0.5) * this.lastHeight,
    };
  }

  /** Proyecta coordenadas de pantalla (mouse) sobre el plano del suelo y=0 en coordenadas 2D de simulación (0 GC) */
  public screenToWorld(screenX: number, screenY: number): { x: number; y: number } | null {
    const w = Math.max(1, this.lastWidth);
    const h = Math.max(1, this.lastHeight);
    this.ndcVec.set((screenX / w) * 2 - 1, -(screenY / h) * 2 + 1, 0.5);
    this.ndcVec.unproject(this.camera);
    this.rayDir.subVectors(this.ndcVec, this.camera.position);
    if (Math.abs(this.rayDir.y) < 1e-5) return null;
    const t = -this.camera.position.y / this.rayDir.y;
    if (t <= 0) return null;
    const hitX = this.camera.position.x + this.rayDir.x * t;
    const hitZ = this.camera.position.z + this.rayDir.z * t;
    this.worldAimOut.x = hitX / WORLD_SCALE;
    this.worldAimOut.y = hitZ / WORLD_SCALE;
    return this.worldAimOut;
  }

  public reset(startX = 0, startY = 0): void {
    this.camX = startX * WORLD_SCALE;
    this.camZ = startY * WORLD_SCALE;
    this.currentFov = 38;
    this.camera.fov = 38;
    this.camera.updateProjectionMatrix();
    this.prevUltDetonated = false;
    this.chromaticPulse = 0;
    this.lastRenderTime = 0;
    this.gradePass.uniforms.uChromatic.value = 0;
    this.gradePass.uniforms.uMotionBlur.value = 0;
    this.victoryRiftMesh.visible = false;
    this.entitySync.reset();
  }

  public render(state: RenderState3D): void {
    const px = state.player.x * WORLD_SCALE;
    const pz = state.player.y * WORLD_SCALE;
    const dt = Math.min(0.05, Math.max(0.001, state.elapsed - this.lastRenderTime));
    this.lastRenderTime = state.elapsed;

    this.updateCameraAndEnvironment(state, px, pz, dt);

    // Actualizar Frustum una sola vez por frame (0 GC) para Frustum Culling de entidades, gemas y arena del jefe
    this.camera.updateMatrixWorld();
    this.projScreenMatrix.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projScreenMatrix);

    if (state.bossArena?.active) {
      this.bossArenaScene.update(
        state.elapsed,
        state.bossArena.centerX * WORLD_SCALE,
        state.bossArena.centerY * WORLD_SCALE,
        state.bossArena.radius * WORLD_SCALE,
        this.frustum,
        this.lastTier
      );
    }

    if (this.skyDomeMesh.visible) {
      this.skyDomeMesh.position.copy(this.camera.position);
      this.skyDomeMat.uniforms.uTime.value = state.elapsed;
    }
    this.entitySync.sync(state, dt, this.frustum);
    this.vfxPools.sync(state, px, pz, this.frustum);

    const needComposer =
      !this.liteMode &&
      (this.aoDofPass.enabled ||
        this.graphicsSettings.bloom ||
        this.graphicsSettings.colorGrading ||
        (this.graphicsSettings.motionBlur && !this.reducedMotion) ||
        this.chromaticPulse > 0.005);

    if (needComposer) {
      if (this.aoDofPass.enabled) {
        // Aislar solo geometría opaca (capa 0) excluyendo niebla, haces, skydome, VFX y anillos transparentes
        const prevOverride = this.scene.overrideMaterial;
        const prevShadow = this.renderer.shadowMap.enabled;
        const prevVfxVisible = this.vfxRoot.visible;
        this.vfxRoot.visible = false;
        this.camera.layers.set(0);
        this.scene.overrideMaterial = this.depthOverrideMat;
        this.renderer.shadowMap.enabled = false;
        this.renderer.setRenderTarget(this.depthTarget);
        this.renderer.clear();
        this.renderer.render(this.scene, this.camera);
        this.renderer.setRenderTarget(null);
        this.scene.overrideMaterial = prevOverride;
        this.renderer.shadowMap.enabled = prevShadow;
        this.camera.layers.enableAll();
        this.vfxRoot.visible = prevVfxVisible;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateCameraAndEnvironment(
    state: RenderState3D,
    px: number,
    pz: number,
    dt: number
  ): void {
    const inBossArena = Boolean(state.bossArena?.active);

    // Occlusion Culling por zona: ocultar catedral, cielo exterior, polvo de vitrales y congelar sombras de ventana al entrar a la Arena del Jefe
    this.cathedral.root.visible = !inBossArena;
    this.floorMesh.visible = !inBossArena;
    this.skyDomeMesh.visible = !inBossArena;
    this.emberPoints.visible = this.graphicsSettings.volumetricFog && !inBossArena;
    this.bossArenaScene.root.visible = inBossArena;
    for (let i = 0; i < 2 && i < this.windowSpotLights.length; i++) {
      this.windowSpotLights[i].shadow.autoUpdate = !inBossArena;
    }

    // Cinemática de 4 actos del Jefe Final: Trono -> Hombro al héroe -> Caminata arrastrando hacha -> Empuñadura épica
    const intro = state.bossIntro;
    if (intro && intro.active) {
      const bx = intro.bossX * WORLD_SCALE;
      const bz = intro.bossY * WORLD_SCALE;
      const hx = intro.playerX * WORLD_SCALE;
      const hz = intro.playerY * WORLD_SCALE;
      const el = intro.elapsed;
      const dur = Math.max(10, intro.duration);
      const transDur = 1.2;
      const transStart = dur - transDur;

      let targetX = bx;
      let targetY = 2.6;
      let targetZ = bz;
      let posX = bx;
      let posY = 2.8;
      let posZ = bz + 8.4;
      let introFov = 36;

      if (el < 7.2) {
        // Acto 1: Ángulo 3/4 diagonal monumental que muestra claramente el Trono, los apoyabrazos, las rodillas flexionadas y el levantamiento articulado
        const t = el / 7.2;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 9.4 - ease * 2.6;
        posY = 3.1 + ease * 1.1;
        posZ = bz + 12.2 + ease * 0.8;
        targetX = bx - 0.2;
        targetY = 3.0 + ease * 0.75;
        targetZ = bz - 0.45;
        introFov = 45;
      } else if (el < 12.5) {
        // Acto 2: Cámara más alejada detrás del hombro derecho del Arconte para ver claramente a nuestro héroe en la arena
        const t = (el - 7.2) / 5.3;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 5.2 - ease * 0.6;
        posY = 6.2 - ease * 0.35;
        posZ = bz - 8.4 + ease * 0.8;
        targetX = hx;
        targetY = 1.15;
        targetZ = hz;
        introFov = 46;
      } else if (el < 20.4) {
        // Acto 3: Plano heroico 3/4 frontal-bajo amplio (cuerpo entero + cuernos sin recorte + Gran Hacha Solar y chispas en cuadro)
        const t = (el - 12.5) / 7.9;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 3.4 - ease * 0.6;
        posY = 2.15 + ease * 0.15;
        posZ = bz + 12.4 - ease * 0.8;
        targetX = bx + 1.55;
        targetY = 2.75 + ease * 0.1;
        targetZ = bz - 0.2;
        introFov = 48;
      } else if (el < transStart) {
        // Acto 4: Contrapicado pronunciado desde abajo mirando hacia arriba al coloso para máxima imponencia
        const t = (el - 20.4) / Math.max(0.1, transStart - 20.4);
        const ease = t * t * (3 - 2 * t);
        posX = bx - 2.4 + ease * 0.9;
        posY = 1.05 + ease * 0.25;
        posZ = bz + 9.8 + ease * 0.8;
        targetX = bx;
        targetY = 3.55 + ease * 0.25;
        targetZ = bz;
        introFov = 46 + ease * 4;
      } else {
        // Transición suave final a la cámara táctica de combate del Jefe
        const t = Math.min(1, (el - transStart) / transDur);
        const ease = 1 - Math.pow(1 - t, 3);
        const startX = bx - 1.5;
        const startY = 1.3;
        const startZ = bz + 10.6;
        const endX = px;
        const endY = 15.2;
        const endZ = pz + 12.8;
        posX = startX + (endX - startX) * ease;
        posY = startY + (endY - startY) * ease;
        posZ = startZ + (endZ - startZ) * ease;
        targetX = bx + (px - bx) * ease;
        targetY = 3.8 + (0.78 - 3.8) * ease;
        targetZ = bz + (pz - bz) * ease;
        introFov = 50 + (40 - 50) * ease;
      }

      const sx = state.shakeX * WORLD_SCALE * 0.9;
      const sz = state.shakeY * WORLD_SCALE * 0.9;
      this.camera.position.set(posX + sx, posY, posZ + sz);
      this.camera.lookAt(targetX, targetY, targetZ);
      this.camX = px;
      this.camZ = pz;

      this.currentFov += (introFov - this.currentFov) * (1 - Math.exp(-10 * dt));
      if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Atmósfera sombría y legible del Solsticio (brillo calibrado sin quemar la armadura)
      this.hemiLight.color.setHex(0xd6cfc2);
      this.hemiLight.groundColor.setHex(0x14110e);
      this.hemiLight.intensity = 0.54;
      this.sunLight.color.setHex(0xf6e6c8);
      this.sunLight.intensity = 1.08;
      this.rimLight.color.setHex(0xd49d4a);
      this.rimLight.intensity = 1.25;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.domainFogColor.setHex(0x0a090d);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.015;
      }
      this.heroLight.position.set(bx, 4.2, bz + 3.6);
      this.heroLight.color.setHex(0xf0dec0);
      this.heroLight.intensity = 8.5;

      if (el >= 12.5 && el < 20.4) {
        // Luz cálida parpadeante de las chispas iluminando el suelo y la hoja del hacha en Acto 3
        this.bossAuraLight.position.set(bx + 3.65, 0.55, bz - 0.85);
        this.bossAuraLight.color.setHex(0xff9d3b);
        this.bossAuraLight.intensity = 15 + Math.sin(state.elapsed * 28) * 4.5;
      } else {
        this.bossAuraLight.position.set(bx - 2.2, 3.6, bz - 2.2);
        this.bossAuraLight.color.setHex(0xd4963c);
        this.bossAuraLight.intensity = 10 + Math.sin(state.elapsed * 5) * 2.5;
      }
      this.victoryRiftMesh.visible = false;
      this.volumetricMistMesh.visible = false;
      if (this.chromaticPulse > 0.001) {
        this.chromaticPulse = Math.max(0, this.chromaticPulse - dt * 5.2);
      }
      this.gradePass.uniforms.uChromatic.value = this.chromaticPulse * 0.014;
      this.gradePass.uniforms.uMotionBlur.value = 0;
      this.sunLight.position.set(bx + 10, 22, bz + 12);
      this.sunLight.target.position.set(bx, 0, bz);
      this.rimLight.position.set(bx - 10, 9.5, bz - 18);
      this.rimLight.target.position.set(bx, 2.4, bz);
      for (let i = 0; i < this.windowSpotLights.length; i++) {
        this.windowSpotLights[i].intensity = 0;
        this.windowBeamMeshes[i].visible = false;
      }
      return;
    }

    // Cinemática de Victoria: cámara baja 3/4 mirando al héroe en primer plano con el Arconte caído atrás
    // y una Grieta del Solsticio rasgando el fondo presente (ya sea la Catedral o la Arena del Jefe)
    if (state.victoryCinematic && state.victoryCinematic.active) {
      const vc = state.victoryCinematic;
      const t = Math.min(1, vc.elapsed / Math.max(0.25, vc.duration));
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const startX = px;
      const startY = 14.5;
      const startZ = pz + 12.2;

      // Encuadre asimétrico (Alternativa A): héroe en tercio izquierdo-central, jefe tendido detrás-centro, aire derecho para el epílogo
      const drift = Math.sin(vc.elapsed * 0.45) * 0.22;
      const endX = px + 0.85 + drift;
      const endY = 2.05;
      const endZ = pz + 5.35;

      const posX = startX + (endX - startX) * ease;
      const posY = startY + (endY - startY) * ease;
      const posZ = startZ + (endZ - startZ) * ease;

      const lookX = px + 1.15 * ease;
      const lookY = 0.78 + (1.35 - 0.78) * ease;
      const lookZ = pz - 1.45 * ease;

      this.camera.position.set(posX, posY, posZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camX = px;
      this.camZ = pz;

      // Posicionar y abrir la Grieta del Solsticio detrás del héroe (hacia la izquierda, libre del cartel derecho y sin recortar el disco)
      const riftStart = 0.45;
      const riftOpen = Math.max(0, Math.min(1, (vc.elapsed - riftStart) / 1.85));
      this.victoryRiftMesh.visible = riftOpen > 0.002;
      if (this.victoryRiftMesh.visible) {
        const bz = vc.bossY * WORLD_SCALE;
        this.victoryRiftMesh.position.set(px + 0.15, 3.35, Math.min(bz - 5.4, pz - 10.6));
        this.victoryRiftMesh.lookAt(this.camera.position.x, 3.1, this.camera.position.z);
        this.victoryRiftMat.uniforms.uTime.value = state.elapsed;
        this.victoryRiftMat.uniforms.uOpen.value = riftOpen;
      }

      const targetVicFov = 42;
      this.currentFov += (targetVicFov - this.currentFov) * (1 - Math.exp(-8 * dt));
      if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Luz solemne de amanecer de ceniza sobre el héroe y brasas suaves sobre el Arconte caído
      this.hemiLight.color.setHex(0xe8dfd1);
      this.hemiLight.groundColor.setHex(0x16120e);
      this.hemiLight.intensity = 0.68;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 1.38;
      this.rimLight.color.setHex(0xe4a84e);
      this.rimLight.intensity = 1.65;
      this.heroLight.position.set(px - 0.8, 3.1, pz + 2.4);
      this.heroLight.color.setHex(0xf8e2bc);
      this.heroLight.intensity = 14;
      this.bossAuraLight.position.set(vc.bossX * WORLD_SCALE, 1.35, vc.bossY * WORLD_SCALE);
      this.bossAuraLight.color.setHex(0xc87432);
      this.bossAuraLight.intensity = 7 + Math.sin(state.elapsed * 3.5) * 1.8;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.domainFogColor.setHex(0x0b0a0e);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.014;
      }
      this.volumetricMistMesh.visible = false;
      if (this.chromaticPulse > 0.001) {
        this.chromaticPulse = Math.max(0, this.chromaticPulse - dt * 5.2);
      }
      this.gradePass.uniforms.uChromatic.value = this.chromaticPulse * 0.014;
      this.gradePass.uniforms.uMotionBlur.value = 0;
      this.sunLight.position.set(px + 10, 22, pz + 12);
      this.sunLight.target.position.set(px, 0, pz);
      this.rimLight.position.set(px - 10, 9.5, pz - 18);
      this.rimLight.target.position.set(px, 2.4, pz);
      for (let i = 0; i < this.windowSpotLights.length; i++) {
        this.windowSpotLights[i].intensity = 0;
        this.windowBeamMeshes[i].visible = false;
      }
      return;
    }

    this.victoryRiftMesh.visible = false;

    const ult = state.ultimate;
    const isPhonePortrait = this.lastWidth < 680 && this.lastHeight > this.lastWidth;
    const isPhoneLandscape = this.lastHeight < 540 && this.lastWidth >= this.lastHeight;
    const baseFov = isPhonePortrait ? 42 : isPhoneLandscape ? 40 : 38;
    const mobileZoomOut = isPhonePortrait ? 1.8 : isPhoneLandscape ? 1.2 : 0;

    let zoomFactor = 0;
    let widePullback = 0;
    let orbitAngle = 0;
    let targetFov = baseFov;
    let domainDim = 0;

    if (ult) {
      // Disparar pulso de aberración cromática exactamente al detonar
      if (ult.detonated && !this.prevUltDetonated) {
        this.chromaticPulse = 1.0;
      }
      this.prevUltDetonated = ult.detonated;

      if (!ult.detonated) {
        // 1) Cámara heroica: acercamiento + órbita suave de ~28° + cierre de lente (FOV 38 -> 31) + oscurecimiento de dominio
        const chargeT = Math.min(1, ult.progress / 0.3);
        const smoothCharge = Math.sin(chargeT * Math.PI * 0.5);
        zoomFactor = smoothCharge * (ult.characterId === 'vaelen' ? 0.56 : 0.72);
        orbitAngle = smoothCharge * (ult.characterId === 'lyra' ? -0.46 : 0.48);
        targetFov = 38 - smoothCharge * 6.5;
        domainDim = smoothCharge;
      } else if (ult.characterId === 'vaelen') {
        // 2) Detonación de Vaelen: FOV kick gran angular + pullback amplio para ver la lluvia de 8 guadañas doradas
        const postT = Math.min(1, Math.max(0, (ult.progress - 0.36) / 0.14));
        const settleT = ult.progress > 0.78 ? Math.min(1, (ult.progress - 0.78) / 0.22) : 0;
        const kick = Math.exp(-Math.max(0, ult.progress - 0.36) * 14);
        zoomFactor = 0.56 * (1 - postT);
        orbitAngle = 0.48 * (1 - postT);
        widePullback = Math.sin(postT * Math.PI * 0.5) * (1 - settleT);
        targetFov = 38 + kick * 7.5 + widePullback * 2.5;
        domainDim = (1 - postT) * 0.65;
      } else if (ult.characterId === 'tsuki') {
        // 2) Detonación de Tsuki (Corte Dimensional estilo Raiden): FOV kick extremo + retroceso amplio mostrando la brecha espacial
        const postT = Math.min(1, Math.max(0, (ult.progress - 0.34) / 0.14));
        const settleT = ult.progress > 0.72 ? Math.min(1, (ult.progress - 0.72) / 0.28) : 0;
        const kick = Math.exp(-Math.max(0, ult.progress - 0.34) * 12);
        zoomFactor = 0.72 * (1 - postT);
        orbitAngle = 0.48 * (1 - postT);
        widePullback = Math.sin(postT * Math.PI * 0.5) * (1 - settleT) * 1.15;
        targetFov = 38 + kick * 10.5 + widePullback * 3.0;
        domainDim = Math.max(0.25 * (1 - settleT), (1 - postT) * 0.85);
      } else {
        // 2) Detonación de Lyra / Kael: latigazo de FOV + retorno rápido a plano abierto
        const detAt = ult.characterId === 'lyra' ? 0.43 : 0.38;
        const postT = Math.min(1, Math.max(0, (ult.progress - detAt) / 0.16));
        const kick = Math.exp(-Math.max(0, ult.progress - detAt) * 13);
        zoomFactor = 0.72 * (1 - postT);
        orbitAngle = (ult.characterId === 'lyra' ? -0.46 : 0.48) * (1 - postT);
        targetFov = 38 + kick * 8.0;
        domainDim = (1 - postT) * 0.75;
      }
    } else {
      this.prevUltDetonated = false;
    }

    // Decaimiento suave de aberración cromática en el shader de post-procesado
    if (this.chromaticPulse > 0.001) {
      this.chromaticPulse = Math.max(0, this.chromaticPulse - dt * 5.2);
    }
    this.gradePass.uniforms.uChromatic.value = this.chromaticPulse * 0.014;

    if (inBossArena && !ult) {
      targetFov = baseFov + 3;
    }

    // Actualizar FOV solo si cambia significativamente
    const fovBlend = 1 - Math.exp(-14 * dt);
    this.currentFov += (targetFov - this.currentFov) * fovBlend;
    if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Iluminación y niebla diferenciadas: Catedral Gótica vs Santuario del Solsticio (Ash & Cinder: Obsidiana, Bronce y Sangre Seca)
    if (inBossArena) {
      this.hemiLight.color.setHex(0xb8a38c);
      this.hemiLight.groundColor.setHex(0x160e0b);
      this.sunLight.color.setHex(0xe8c48e);
      this.rimLight.color.setHex(0xd98a36);
      this.bossAuraLight.position.set(
        (state.bossArena?.centerX ?? state.player.x) * WORLD_SCALE,
        5.5,
        (state.bossArena?.centerY ?? state.player.y) * WORLD_SCALE
      );
      this.bossAuraLight.color.setHex(0xc86d28);
      this.bossAuraLight.intensity = (20 + Math.sin(state.elapsed * 4.4) * 5) * (1 - domainDim * 0.6);
    } else {
      this.hemiLight.color.setHex(0x7c92c4);
      this.hemiLight.groundColor.setHex(0x16121b);
      this.sunLight.color.setHex(0xdde8ff);
      this.rimLight.color.setHex(0xf0a04b);
      this.bossAuraLight.intensity = 0;
    }

    // Oscurecimiento dramático de "Dominio" durante la carga de Ultimate
    this.hemiLight.intensity = (inBossArena ? 0.54 : 0.35) * (1 - domainDim * 0.72);
    this.sunLight.intensity = (inBossArena ? 1.12 : 0.68) * (1 - domainDim * 0.74);
    this.rimLight.intensity = (inBossArena ? 2.15 : 1.85) * (1 - domainDim * 0.35);
    if (this.scene.fog instanceof THREE.FogExp2) {
      if (domainDim > 0.01 && ult) {
        const domainHex =
          ult.characterId === 'lyra'
            ? 0x051c16
            : ult.characterId === 'kael'
              ? 0x22070c
              : ult.characterId === 'tsuki'
                ? 0x060714
                : 0x1d1307;
        this.domainFogColor.setHex(domainHex);
        this.scene.fog.color.copy(this.baseFogColor).lerp(this.domainFogColor, domainDim * 0.85);
        this.scene.fog.density = 0.034 + domainDim * 0.014;
      } else if (inBossArena) {
        this.domainFogColor.setHex(0x0d090b);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.014;
      } else {
        this.scene.fog.color.copy(this.baseFogColor);
        this.scene.fog.density = this.graphicsSettings.volumetricFog ? 0.034 : 0.024;
      }
    }

    // 9. Actualizar estrato de niebla baja atmosférica (0 GC)
    this.volumetricMistMesh.visible = this.graphicsSettings.volumetricFog && !inBossArena;
    if (this.volumetricMistMesh.visible) {
      this.volumetricMistMesh.position.set(px, 0.58, pz);
      this.volumetricMistMat.uniforms.uTime.value = state.elapsed;
      this.volumetricMistMat.uniforms.uOffset.value.set(px, -pz);
    }

    // 10. Desenfoque de movimiento sutil únicamente en esquives (OFF por defecto, respeta reduced-motion)
    if (this.graphicsSettings.motionBlur && !this.reducedMotion) {
      const targetBlur = state.player.dodgeProgress > 0 ? Math.sin(state.player.dodgeProgress * Math.PI) : 0;
      const curBlur = this.gradePass.uniforms.uMotionBlur.value as number;
      this.gradePass.uniforms.uMotionBlur.value = curBlur + (targetBlur - curBlur) * Math.min(1, dt * 16);
      this.gradePass.uniforms.uMotionDir.value.set(state.player.facingX, -state.player.facingY);
    } else {
      this.gradePass.uniforms.uMotionBlur.value = 0;
    }

    const lookAhead = ult && !ult.detonated ? 0 : state.player.isMoving ? 0.62 : 0.34;
    const targetCamX = px + state.player.facingX * lookAhead;
    const targetCamZ = pz + state.player.facingY * lookAhead;
    const camBlend = 1 - Math.exp(-(ult ? 12 : 7.5) * dt);
    this.camX += (targetCamX - this.camX) * camBlend;
    this.camZ += (targetCamZ - this.camZ) * camBlend;

    const sx = state.shakeX * WORLD_SCALE * 1.3;
    const sz = state.shakeY * WORLD_SCALE * 1.3;
    const bossZoomOut = inBossArena && !ult ? 3.4 : 0;
    const camY = 13.8 + mobileZoomOut + bossZoomOut - zoomFactor * 7.6 + widePullback * 2.6;
    const camRadius = 11.6 + mobileZoomOut * 0.84 + bossZoomOut * 0.85 - zoomFactor * 5.0 + widePullback * 2.1;
    const camOffX = Math.sin(orbitAngle) * camRadius;
    const camOffZ = Math.cos(orbitAngle) * camRadius;
    this.camera.position.set(this.camX + camOffX + sx, camY, this.camZ + camOffZ + sz);
    this.camera.lookAt(this.camX + sx * 0.5, 0.78 + zoomFactor * 0.95, this.camZ + sz * 0.5);

    if (!inBossArena) {
      this.floorMesh.position.set(px, 0, pz);
      const uOff = px / (130 / 20);
      const vOff = -pz / (130 / 20);
      this.floorPbr.map.offset.set(uOff, vOff);
      this.floorPbr.normalMap.offset.set(uOff, vOff);
      this.floorPbr.roughnessMap.offset.set(uOff, vOff);

      const snapX = Math.round(px / 24) * 24;
      const snapZ = Math.round(pz / 24) * 24;
      this.cathedral.root.position.set(snapX, 0, snapZ);
      this.cathedral.setOcclusionTarget(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        px,
        1.05,
        pz
      );
      this.cathedral.update(state.elapsed);

      // Posicionar las 4 fuentes reales de ventana (ámbar/azul) ancladas al bay actual;
      // las 2 primeras (más cercanas a la cámara) proyectan sombras largas de pilares y bancos.
      const spotDim = 1 - domainDim * 0.75;
      // 0: Ventana Ámbar derecha-media (cercana, castShadow=true) -> proyecta sombra larga del pilar derecho (9.8, 0) y bancos
      this.windowSpotLights[0].position.set(snapX + 13.6, 8.8, snapZ - 0.8);
      this.windowSpotLights[0].target.position.set(snapX + 0.6, 0, snapZ - 2.0);
      this.windowSpotLights[0].intensity = 1550 * spotDim;
      // 1: Ventana Azul izquierda-frente (cercana, castShadow=true) -> proyecta sombra larga del pilar izquierdo (-9.8, 0) y bancos
      this.windowSpotLights[1].position.set(snapX - 13.6, 8.8, snapZ + 2.2);
      this.windowSpotLights[1].target.position.set(snapX - 1.2, 0, snapZ + 3.8);
      this.windowSpotLights[1].intensity = 1850 * spotDim;
      // 2: Ventana Ámbar derecha-fondo (lejana, sin sombra)
      this.windowSpotLights[2].position.set(snapX + 13.6, 9.6, snapZ - 10.5);
      this.windowSpotLights[2].target.position.set(snapX + 1.5, 0, snapZ - 8.8);
      this.windowSpotLights[2].intensity = 1250 * spotDim;
      // 3: Ventana Azul izquierda-fondo (lejana, sin sombra)
      this.windowSpotLights[3].position.set(snapX - 13.6, 9.6, snapZ - 7.8);
      this.windowSpotLights[3].target.position.set(snapX - 1.4, 0, snapZ - 6.8);
      this.windowSpotLights[3].intensity = 1450 * spotDim;

      // Alinear los 4 conos volumétricos aditivos desde cada ventana al piso (0 GC)
      const showBeams = this.graphicsSettings.volumetricFog;
      this.windowBeamAmberMat.uniforms.uFade.value = spotDim;
      this.windowBeamBlueMat.uniforms.uFade.value = spotDim;
      for (let i = 0; i < this.windowBeamMeshes.length; i++) {
        const beam = this.windowBeamMeshes[i];
        beam.visible = showBeams;
        if (!showBeams) continue;
        const sl = this.windowSpotLights[i];
        this.beamDir.subVectors(sl.target.position, sl.position);
        const len = this.beamDir.length();
        this.beamMid.addVectors(sl.position, sl.target.position).multiplyScalar(0.5);
        beam.position.copy(this.beamMid);
        this.beamDir.divideScalar(-(len || 1));
        beam.quaternion.setFromUnitVectors(this.beamUp, this.beamDir);
        beam.scale.set(1, len, 1);
      }
    } else {
      for (let i = 0; i < this.windowSpotLights.length; i++) {
        this.windowSpotLights[i].intensity = 0;
        this.windowBeamMeshes[i].visible = false;
      }
    }

    this.sunLight.position.set(px + 10, 22, pz + 12);
    this.sunLight.target.position.set(px, 0, pz);
    this.rimLight.position.set(px - 10, 9.5, pz - 18);
    this.rimLight.target.position.set(px, 2.4, pz);
    this.heroLight.position.set(px, 3.0 + Math.sin(state.elapsed * 9) * 0.12, pz);
    if (ult) {
      const uColor =
        ult.characterId === 'lyra'
          ? 0x34d399
          : ult.characterId === 'kael'
            ? 0xe63c3e
            : ult.characterId === 'tsuki'
              ? 0xdce4f2
              : 0xf6d38b;
      this.heroLight.color.setHex(uColor);
      this.heroLight.intensity = 28;
    } else {
      this.heroLight.color.setHex(0xffb454);
      this.heroLight.intensity = 12;
    }

    // Iluminar los 2 braseros más cercanos al jugador (0 GC — sin objetos ni arrays temporales)
    let ax = 0;
    let ay = 0;
    let ad = Infinity;
    let bx = 0;
    let by = 0;
    let bd = Infinity;
    for (let i = 0; i < state.braziers.length; i++) {
      const b = state.braziers[i];
      const dx = b.x - state.player.x;
      const dy = b.y - state.player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < ad) {
        bx = ax;
        by = ay;
        bd = ad;
        ax = b.x;
        ay = b.y;
        ad = d2;
      } else if (d2 < bd) {
        bx = b.x;
        by = b.y;
        bd = d2;
      }
    }
    if (this.brazierLights.length > 0) {
      if (ad < Infinity) {
        this.brazierLights[0].position.set(
          ax * WORLD_SCALE,
          1.45 + Math.sin(state.elapsed * 12) * 0.12,
          ay * WORLD_SCALE
        );
        this.brazierLights[0].intensity = 13 + Math.sin(state.elapsed * 15) * 2.2;
      } else {
        this.brazierLights[0].intensity = 0;
      }
    }
    if (this.brazierLights.length > 1) {
      if (bd < Infinity) {
        this.brazierLights[1].position.set(
          bx * WORLD_SCALE,
          1.45 + Math.sin(state.elapsed * 12 + 1) * 0.12,
          by * WORLD_SCALE
        );
        this.brazierLights[1].intensity = 13 + Math.sin(state.elapsed * 15 + 1) * 2.2;
      } else {
        this.brazierLights[1].intensity = 0;
      }
    }

    // Brasas ambientales + motas de polvo densificadas dentro de los haces volumétricos (0 GC)
    const emberPos = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const boxSize = 34;
    const halfBox = boxSize * 0.5;
    for (let i = 0; i < emberPos.count; i++) {
      const meta = this.emberMeta[i];
      if (meta.beamIdx >= 0 && !inBossArena) {
        meta.beamT += meta.vy * dt * 0.22;
        if (meta.beamT > 0.96) meta.beamT = 0.08 + (meta.phase % 0.15);
        const sl = this.windowSpotLights[meta.beamIdx];
        const t = meta.beamT;
        const radiusScale = 0.28 + t * 0.85;
        const driftX = Math.sin(state.elapsed * 0.7 + meta.phase) * 0.35;
        const driftZ = Math.cos(state.elapsed * 0.6 + meta.phase) * 0.35;
        const ex = sl.position.x + (sl.target.position.x - sl.position.x) * t + meta.radialX * radiusScale + driftX;
        const ey = sl.position.y + (sl.target.position.y - sl.position.y) * t + Math.sin(state.elapsed * 1.1 + meta.phase) * 0.22;
        const ez = sl.position.z + (sl.target.position.z - sl.position.z) * t + meta.radialZ * radiusScale + driftZ;
        emberPos.setXYZ(i, ex, Math.max(0.25, ey), ez);
        continue;
      }
      let ex = emberPos.getX(i) + (meta.vx + Math.sin(state.elapsed * 0.9 + meta.phase) * 0.22) * dt;
      let ey = emberPos.getY(i) + meta.vy * dt;
      let ez = emberPos.getZ(i) + (meta.vz + Math.cos(state.elapsed * 0.8 + meta.phase) * 0.22) * dt;
      if (ey > 7.4) {
        ey = 0.2 + Math.random() * 0.5;
        ex = px + (Math.random() - 0.5) * boxSize;
        ez = pz + (Math.random() - 0.5) * boxSize;
      }
      if (ex - px > halfBox) ex -= boxSize;
      else if (ex - px < -halfBox) ex += boxSize;
      if (ez - pz > halfBox) ez -= boxSize;
      else if (ez - pz < -halfBox) ez += boxSize;
      emberPos.setXYZ(i, ex, ey, ez);
    }
    emberPos.needsUpdate = true;
  }

  public dispose(): void {
    this.entitySync.dispose();
    this.vfxPools.dispose();
    this.materials.dispose();
    this.floorPbr.dispose();
    this.envRt.dispose();
    this.glowTex.dispose();
    this.alchemySealTex.dispose();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.cathedral.dispose();
    this.bossArenaScene.dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.windowBeamGeo.dispose();
    this.windowBeamAmberMat.dispose();
    this.windowBeamBlueMat.dispose();
    this.volumetricMistMesh.geometry.dispose();
    this.volumetricMistMat.dispose();
    this.skyDomeMesh.geometry.dispose();
    this.skyDomeMat.dispose();
    this.victoryRiftMesh.geometry.dispose();
    this.victoryRiftMat.dispose();
    this.sunLight.shadow.map?.dispose();
    this.sunLight.dispose();
    this.rimLight.dispose();
    this.hemiLight.dispose();
    this.heroLight.dispose();
    this.bossAuraLight.dispose();
    for (const bl of this.brazierLights) bl.dispose();
    for (const sl of this.windowSpotLights) {
      sl.shadow.map?.dispose();
      sl.dispose();
    }
    this.aoDofPass.dispose();
    this.depthTarget.depthTexture?.dispose();
    this.depthTarget.dispose();
    this.depthOverrideMat.dispose();
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.composerTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.domElement.remove();
  }
}

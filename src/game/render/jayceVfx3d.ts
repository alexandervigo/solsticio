import * as THREE from 'three';

/**
 * Shaders GLSL HDR + Geometrías 3D Esculpidas para el remake total de VFX de Jayce.
 * Estética Ash & Cinder (Athenian Storm): zafiro voltaico profundo, núcleo blanco-azulado HDR
 * que activa UnrealBloomPass selectivo, chispas de bronce ateniense y geometría volumétrica 3D.
 * Cero alocaciones por frame: todos los materiales actualizan uniforms in-place.
 */

const GLSL_NOISE_HELPERS = /* glsl */ `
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
    p = p * 2.07 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}
`;

/**
 * Geometría de cinta 3D curva y combada (cambered crescent ribbon) para el Arco Creciente Voltaico (Combo 2).
 * En lugar de un plano 2D chato, tiene curvatura vertical (elevándose en el filo exterior y combándose en 3D)
 * para leerse como una onda cortante tridimensional suspendida en el aire desde cámara isométrica.
 * UV.x = recorrido angular a lo largo del arco [0..1]
 * UV.y = radio interior (0) -> filo exterior (1)
 */
export function createJayceCrescentRibbonGeometry(
  arcSpan = Math.PI * 1.05,
  innerR = 0.34,
  outerR = 1.04,
  radialSegs = 40,
  ringSegs = 8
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
    // Perfil ahusado en las puntas del arco (0 en extremos, 1 en centro)
    const tipTaper = Math.sin(u * Math.PI);
    const localInner = THREE.MathUtils.lerp(outerR * 0.9, innerR, Math.pow(tipTaper, 0.55));
    // Inclinación diagonal en 3D (el corte barre de alto-izquierda a bajo-derecha)
    const sweepTiltY = (u - 0.5) * -0.42;

    for (let j = 0; j <= ringSegs; j++) {
      const v = j / ringSegs;
      const r = THREE.MathUtils.lerp(localInner, outerR, v);
      // Curvatura 3D en cúpula + labio cortante elevado en el borde exterior
      const archLift = Math.sin(v * Math.PI) * 0.22 * tipTaper + v * v * 0.14 * tipTaper;
      const x = cosA * r;
      const z = sinA * r;
      const y = sweepTiltY + archLift;

      positions[ptr++] = x;
      positions[ptr++] = y;
      positions[ptr++] = z;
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
 * Geometría de torbellino 3D helicoidal para el Giro de Lanza 720° (Combo 1):
 * cinta en espiral ascendente de 360° con espesor vertical real y doble hélice.
 */
export function createJayceVortexRibbonGeometry(
  turns = 1.15,
  innerR = 0.28,
  outerR = 1.02,
  heightSpan = 0.82,
  segs = 56,
  rings = 6
): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertCount = (segs + 1) * (rings + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let ptr = 0;
  let uvPtr = 0;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const angle = u * Math.PI * 2 * turns;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const taper = Math.sin(u * Math.PI);
    const baseY = (u - 0.5) * heightSpan;

    for (let j = 0; j <= rings; j++) {
      const v = j / rings;
      const r = THREE.MathUtils.lerp(innerR + (1 - taper) * 0.28, outerR, v);
      // Borde exterior se levanta en embudo tridimensional
      const y = baseY + (v - 0.5) * 0.32 * (0.4 + taper * 0.6);

      positions[ptr++] = cosA * r;
      positions[ptr++] = y;
      positions[ptr++] = sinA * r;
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

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Geometría de hélice eléctrica 3D que envuelve el arco exterior de los cortes o la estocada de lanza.
 */
export function createHelixArcTubeGeometry(
  arcSpan = Math.PI * 1.02,
  radius = 0.96,
  helicalTwists = 5.5,
  helixAmp = 0.085,
  segments = 48
): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const ang = (u - 0.5) * arcSpan;
    const taper = Math.sin(u * Math.PI);
    const twist = u * Math.PI * 2 * helicalTwists;
    // Pequeña perturbación angular determinista para lectura de rayo quebrado
    const jag = Math.sin(u * 37.0) * 0.04 * taper;
    const r = radius + (Math.cos(twist) * helixAmp + jag) * taper;
    const y = (u - 0.5) * -0.4 + Math.sin(twist) * helixAmp * 1.35 * taper + 0.14 * taper;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments, 0.024, 5, false);
}

/**
 * Geometría de cono supersónico (Mach Cone) esculpido para la Estocada Voltaica (Combo 0 / Dash Thrust).
 * Orientado a lo largo de +X en [0..1] con punta afilada en x=1 y base abierta en x=0.
 */
export function createSpearMachConeGeometry(radialSegs = 20, heightSegs = 12): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.02, 0.55, 1.0, radialSegs, heightSegs, true);
  // Orientar eje Y -> +X, centrando el rango en [-0.5 .. +0.5] con punta en +0.5
  geo.rotateZ(-Math.PI * 0.5);
  // Perfil parabólico ojival (más aerodinámico que un cono recto)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.5 (cola) .. +0.5 (punta)
    const t = x + 0.5; // 0 .. 1
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Ensanchar suavemente detrás de la punta y afinar hacia la cola
    const profile = Math.pow(Math.sin(Math.min(1, Math.pow(1 - t, 0.72)) * Math.PI * 0.85), 0.7);
    const scale = t > 0.96 ? 0.04 : 0.35 + profile * 0.95;
    pos.setY(i, y * scale);
    pos.setZ(i, z * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Geometría de hélice eléctrica longitudinal (a lo largo de X en [-0.5..+0.5]) para envolver la Estocada Voltaica.
 */
export function createThrustHelixGeometry(turns = 3.2, phase = 0, segments = 40): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = t - 0.5;
    const taper = Math.sin(t * Math.PI);
    const ang = t * Math.PI * 2 * turns + phase;
    const jag = Math.sin(t * 41.0 + phase * 3.0) * 0.08 * taper;
    const r = (0.14 + 0.38 * Math.pow(1 - t, 0.55) * taper) + jag;
    pts.push(new THREE.Vector3(x, Math.sin(ang) * r, Math.cos(ang) * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segments, 0.028, 5, false);
}

/**
 * Geometría de cinta cruzada 3D de alta subdivisión para Rayo Encadenado (Estocada en Cadena / Ascensión Voltaica).
 * Dos planos ortogonales a lo largo de X [-0.5..+0.5] para que el rayo sea siempre visible en 3D desde cualquier ángulo
 * y su Vertex Shader pueda desplazar los vértices en un relámpago quebrado real.
 */
export function createCrossedLightningRibbonGeometry(segments = 28): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const planes = 2;
  const vertsPerPlane = (segments + 1) * 2;
  const positions = new Float32Array(planes * vertsPerPlane * 3);
  const uvs = new Float32Array(planes * vertsPerPlane * 2);
  const indices: number[] = [];

  let pPtr = 0;
  let uvPtr = 0;
  for (let p = 0; p < planes; p++) {
    const baseVertex = p * vertsPerPlane;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const x = u - 0.5;
      for (let side = 0; side < 2; side++) {
        const s = side === 0 ? -0.5 : 0.5;
        positions[pPtr++] = x;
        positions[pPtr++] = p === 0 ? s : 0;
        positions[pPtr++] = p === 1 ? s : 0;
        uvs[uvPtr++] = u;
        uvs[uvPtr++] = side;
      }
    }
    for (let i = 0; i < segments; i++) {
      const a = baseVertex + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Geometría esculpida de Punta de Lanza Ateniense para los orbitales de Égida del Ego.
 * Punta facetada en +X (tangente a la órbita) + collar de bronce.
 */
export function createAthenianSpearTipGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.34, 0.0);
  shape.lineTo(-0.1, 0.14);
  shape.lineTo(0.46, 0.0);
  shape.lineTo(-0.1, -0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035,
  });
  geo.center();
  return geo;
}

/**
 * Shader GLSL HDR para los Cortes Voltaicos 3D de Jayce (Arco Creciente 180° y Torbellino 720°).
 * - Barrido animado cabeza->cola (no aparece como un bloque estático).
 * - Filo exterior incandescente HDR (>2.2 para activar UnrealBloomPass selectivo).
 * - Filamentos eléctricos quebrados crepitando sobre plasma turbulento FBM.
 * - Tintes Ash & Cinder: zafiro tormenta profundo + núcleo blanco-azulado + chispas de bronce ateniense.
 */
export function createJayceSlashMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 }, // 0 -> 1 a lo largo de la vida del tajo
      uAlpha: { value: 1 },
      uEvolved: { value: 0 },
      uColorOuter: { value: new THREE.Color(0x2563eb) },
      uColorMid: { value: new THREE.Color(0x60c2ff) },
      uColorCore: { value: new THREE.Color(0xf0faff) },
      uColorGold: { value: new THREE.Color(0xe6b868) },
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
      uniform float uAlpha;
      uniform float uEvolved;
      uniform vec3 uColorOuter;
      uniform vec3 uColorMid;
      uniform vec3 uColorCore;
      uniform vec3 uColorGold;
      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        float u = vUv.x; // 0..1 a lo largo del arco
        float v = vUv.y; // 0 (interior) .. 1 (filo exterior)

        // Barrido dinámico del filo: la cabeza avanza rápido y la cola se disuelve detrás
        float head = clamp(uProgress * 2.35, 0.0, 1.18);
        float tail = clamp((uProgress - 0.22) * 1.45, 0.0, 1.05);
        float headMask = 1.0 - smoothstep(head - 0.12, head + 0.02, u);
        float tailMask = smoothstep(tail - 0.18, tail + 0.14, u);
        float arcEnv = sin(clamp(u, 0.0, 1.0) * 3.14159265);
        float sweepMask = headMask * tailMask * pow(max(0.0, arcEnv), 0.42);
        if (sweepMask < 0.01) discard;

        // Plasma FBM turbulento fluyendo a lo largo de la trayectoria del golpe
        vec2 flowUv = vec2(u * 5.2 - uTime * 7.5, v * 3.8);
        float n1 = fbm(flowUv);
        float n2 = fbm(flowUv * 2.1 + vec2(uTime * 4.5, -uTime * 3.0));
        float plasma = smoothstep(0.18, 0.88, n1 * 0.65 + n2 * 0.35);

        // Relámpago quebrado corriendo cerca del filo exterior (v ~ 0.78..0.96)
        float stepT = floor(uTime * 24.0);
        float boltWave = 0.82
          + (vnoise(vec2(u * 14.0, stepT * 0.73)) - 0.5) * 0.24
          + (vnoise(vec2(u * 31.0, stepT * 1.37)) - 0.5) * 0.10;
        float boltDist = abs(v - boltWave);
        float lightning = exp(-boltDist * 34.0) * (1.25 + 0.65 * uEvolved);

        // Segundo micro-filamento más interno
        float boltWave2 = 0.56 + (vnoise(vec2(u * 18.0 + 4.2, stepT * 0.91)) - 0.5) * 0.26;
        float lightning2 = exp(-abs(v - boltWave2) * 38.0) * 0.72;

        // Filo cortante exterior razor-sharp (v -> 0.93)
        float outerBlade = exp(-pow((v - 0.93) * 14.0, 2.0)) * 1.65;
        // Estela energética interna erosionada por ruido FBM (nunca un degradado plano)
        float radialFade = smoothstep(0.04, 0.55, v) * smoothstep(1.0, 0.94, v);
        float bodyTrail = radialFade * (0.28 + 0.85 * plasma) * smoothstep(0.15, 0.85, n1 + v * 0.35);

        // Chispas doradas atenienses en la cresta del filo
        float goldGlint = smoothstep(0.76, 0.96, n2) * smoothstep(0.55, 0.95, v) * (0.55 + 0.65 * uEvolved);

        vec3 col = mix(uColorOuter, uColorMid, smoothstep(0.2, 0.85, v + plasma * 0.25)) * bodyTrail * 1.25;
        col += uColorMid * (lightning2 * 1.35 + outerBlade * 0.65);
        col += uColorCore * (outerBlade * 1.15 + lightning * 1.45);
        col += uColorGold * goldGlint * 1.45;

        float intensity = clamp(bodyTrail * 0.85 + outerBlade + lightning + lightning2 * 0.6, 0.0, 1.5);
        float finalAlpha = clamp(intensity * sweepMask * uAlpha, 0.0, 1.0);
        if (finalAlpha < 0.015) discard;

        gl_FragColor = vec4(col * sweepMask * uAlpha, finalAlpha);
      }
    `,
  });
}

/**
 * Shader GLSL HDR para el Cono Supersónico de Estocada Voltaica (Combo 0 & Dash Thrust).
 * Combina Fresnel 3D + ondas de choque supersónicas desplazándose hacia la punta + venas eléctricas.
 */
export function createJayceThrustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uAlpha: { value: 1 },
      uEvolved: { value: 0 },
      uColorOuter: { value: new THREE.Color(0x2563eb) },
      uColorCore: { value: new THREE.Color(0xf0faff) },
      uColorGold: { value: new THREE.Color(0xf6d38b) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform float uAlpha;
      uniform float uEvolved;
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      uniform vec3 uColorGold;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      ${GLSL_NOISE_HELPERS}

      void main() {
        // vUv.y = 0 (cola) .. 1 (punta de la lanza)
        float along = vUv.y;
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 1.7);

        // Estrías de energía supersónica fluyendo hacia la punta
        float streak = fbm(vec2(vUv.x * 8.0, along * 6.0 - uTime * 18.0));
        // Anillos de compresión Mach viajando a lo largo del cono
        float machWaves = pow(0.5 + 0.5 * sin(along * 22.0 - uTime * 28.0), 4.0) * smoothstep(0.1, 0.9, along);

        // Punta incandescente HDR + caída limpia en la cola
        float tipHot = smoothstep(0.55, 0.98, along) * 1.45;
        float tailFade = smoothstep(0.0, 0.25, along);
        float tipFade = 1.0 - smoothstep(0.95, 1.0, along);

        float energy = (fresnel * 1.15 + streak * 0.72 + machWaves * 0.65 + tipHot) * tailFade * tipFade;
        vec3 col = mix(uColorOuter, uColorCore, clamp(tipHot * 0.6 + fresnel * 0.45 + machWaves * 0.3, 0.0, 1.0));
        col += uColorGold * (machWaves * 0.45 * (0.5 + uEvolved));

        float a = clamp(energy * uAlpha, 0.0, 1.0);
        if (a < 0.015) discard;
        gl_FragColor = vec4(col * (1.2 + tipHot * 0.8) * uAlpha, a);
      }
    `,
  });
}

/**
 * Shader GLSL HDR con Vertex Displacement para Arcos de Relámpago Encadenados 3D (Estocada en Cadena / Ascensión).
 * Desplaza los vértices de la cinta cruzada en tiempo discreto (24 Hz) para generar rayos quebrados reales en 3D.
 */
export function createJayceChainLightningMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: 1.0 },
      uAlpha: { value: 1.0 },
      uEvolved: { value: 0.0 },
      uColorOuter: { value: new THREE.Color(0x3b82f6) },
      uColorCore: { value: new THREE.Color(0xf4fbff) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;

      float h1(float n) {
        return fract(sin(n) * 43758.5453123);
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Cuantizar el tiempo a ~24fps para el chasquido eléctrico auténtico
        float snap = floor(uTime * 24.0) * 1.73 + uSeed * 19.1;
        float u = uv.x;
        float env = sin(u * 3.14159265); // anclado exactamente en origen (0) y destino (1)

        // Desplazamiento quebrado multi-frecuencia en Y y Z
        float seg = floor(u * 11.0);
        float frac = fract(u * 11.0);
        float jy0 = h1(seg + snap) - 0.5;
        float jy1 = h1(seg + 1.0 + snap) - 0.5;
        float jz0 = h1(seg * 2.3 + snap + 11.7) - 0.5;
        float jz1 = h1(seg * 2.3 + 2.3 + snap + 11.7) - 0.5;

        float offsetY = mix(jy0, jy1, frac) * 0.42 * env;
        float offsetZ = mix(jz0, jz1, frac) * 0.42 * env;
        pos.y += offsetY;
        pos.z += offsetZ;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      uniform float uEvolved;
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      varying vec2 vUv;

      void main() {
        float distFromCenter = abs(vUv.y - 0.5) * 2.0; // 0 en centro, 1 en bordes
        float core = exp(-distFromCenter * 7.5) * 2.1;
        float corona = exp(-distFromCenter * 2.6) * 1.15;
        float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);

        // Pulso viajero de corriente desde el origen hacia el objetivo
        float surge = 0.78 + 0.42 * sin(vUv.x * 18.0 - uTime * 34.0);
        vec3 col = uColorOuter * corona + uColorCore * core;
        if (uEvolved > 0.5) {
          col += vec3(0.95, 0.78, 0.42) * corona * 0.28;
        }
        float a = clamp((corona + core) * endFade * uAlpha, 0.0, 1.0);
        if (a < 0.02) discard;
        gl_FragColor = vec4(col * surge * uAlpha, a);
      }
    `,
  });
}

/**
 * Shader GLSL HDR para Ondas de Choque / Pulsos Eléctricos 3D de Jayce (Ascensión Voltaica, Giro, Excelsior).
 * Reemplaza el círculo plano por venas de relámpago radiales + anillo de plasma HDR + runa ateniense sutil.
 */
export function createJayceElectricShockwaveMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uColorOuter: { value: new THREE.Color(0x3b82f6) },
      uColorCore: { value: new THREE.Color(0xeefaff) },
      uColorGold: { value: new THREE.Color(0xd8a856) },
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
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      uniform vec3 uColorGold;
      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.12) discard;

        float ang = atan(p.y, p.x);
        float stepT = floor(uTime * 20.0);

        // Anillo principal irregular con distorsión eléctrica
        float ringJitter = (vnoise(vec2(ang * 4.5, stepT * 0.61)) - 0.5) * 0.11;
        float ringDist = abs(r - (0.84 + ringJitter));
        float mainArc = exp(-ringDist * 26.0) * 1.9;
        float outerGlow = exp(-ringDist * 8.5) * 0.85;

        // Rayos radiales crepitando desde el interior hacia el anillo
        float spokes = abs(sin(ang * 9.0 + fbm(vec2(ang * 3.0, r * 6.0 - uTime * 8.0)) * 4.2));
        float veins = pow(1.0 - spokes, 6.0) * smoothstep(0.2, 0.82, r) * smoothstep(0.98, 0.82, r) * 1.35;

        // Doble anillo fino de bronce ateniense en el interior
        float goldRing = exp(-abs(r - 0.64) * 42.0) * 0.65;

        vec3 col = uColorOuter * (outerGlow + veins * 0.8)
                 + uColorCore * (mainArc + veins * 0.75)
                 + uColorGold * goldRing;

        float mask = clamp(mainArc + outerGlow * 0.75 + veins + goldRing, 0.0, 1.0);
        if (mask < 0.02) discard;
        gl_FragColor = vec4(col * uAlpha, mask * uAlpha);
      }
    `,
  });
}

/**
 * Shader GLSL HDR para la Cúpula de Tormenta Fresnel de la Ultimate "Excelsior" de Jayce.
 * Centro transparente (cero obstrucción de combate) con borde Fresnel eléctrico y relámpagos vivos recorriendo la cúpula.
 */
export function createJayceStormDomeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uColorOuter: { value: new THREE.Color(0x3b82f6) },
      uColorCore: { value: new THREE.Color(0xeefaff) },
      uColorGold: { value: new THREE.Color(0xe6b868) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      uniform vec3 uColorOuter;
      uniform vec3 uColorCore;
      uniform vec3 uColorGold;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      ${GLSL_NOISE_HELPERS}

      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
        float ang = atan(vLocalPos.z, vLocalPos.x);
        float elev = clamp(vLocalPos.y, 0.0, 1.0);

        // Venas de relámpago recorriendo la superficie de la cúpula
        float n = fbm(vec2(ang * 4.5 + uTime * 2.4, elev * 6.0 - uTime * 3.8));
        float bolt = smoothstep(0.47, 0.50, abs(n - 0.5)) * 0.0 + exp(-abs(n - 0.5) * 28.0);
        float horizonBand = exp(-elev * 5.0) * 0.9;

        vec3 col = uColorOuter * (fresnel * 1.45 + horizonBand * 0.85)
                 + uColorCore * (bolt * 1.9 + fresnel * 0.7)
                 + uColorGold * (horizonBand * 0.42);

        float alpha = clamp((fresnel * 0.9 + bolt * 0.85 + horizonBand * 0.55) * uAlpha, 0.0, 1.0);
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col * uAlpha, alpha);
      }
    `,
  });
}

/**
 * Shader GLSL para el Sello de Tormenta Ateniense de Excelsior (carga en el suelo) y Aura de Ascensión Voltaica.
 * Anillos geométricos griegos/alquímicos + descargas eléctricas giratorias en bronce y zafiro.
 */
export function createJayceAthenianSealMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uCharge: { value: 1 },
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
      uniform float uCharge;
      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float ang = atan(p.y, p.x);

        // Doble anillo exterior en bronce ateniense + dientes geométricos (meandro/sol)
        float outerRing = exp(-abs(r - 0.90) * 42.0);
        float innerRing = exp(-abs(r - 0.62) * 38.0);
        float ticks = smoothstep(0.6, 0.92, cos((ang + uTime * 0.9) * 16.0)) * smoothstep(0.74, 0.78, r) * smoothstep(0.89, 0.85, r);

        // Estrella de 8 puntas / rayos convergentes girando en sentido opuesto
        float star = pow(abs(cos((ang - uTime * 1.4) * 4.0)), 10.0) * smoothstep(0.15, 0.62, r) * smoothstep(0.92, 0.64, r);

        // Arco eléctrico crepitante alrededor del círculo interior
        float stepT = floor(uTime * 18.0);
        float jagR = 0.76 + (vnoise(vec2(ang * 5.0, stepT * 0.7)) - 0.5) * 0.14;
        float electricArc = exp(-abs(r - jagR) * 30.0) * (0.65 + 0.85 * uCharge);

        vec3 gold = vec3(0.92, 0.74, 0.42);
        vec3 blue = vec3(0.28, 0.68, 1.0);
        vec3 white = vec3(0.95, 0.99, 1.0);

        vec3 col = gold * (outerRing * 1.25 + innerRing * 0.95 + ticks * 0.9)
                 + blue * (star * 1.15 + electricArc * 1.1)
                 + white * (electricArc * 0.9 + outerRing * 0.35);

        float mask = clamp(outerRing + innerRing + ticks * 0.8 + star * 0.75 + electricArc, 0.0, 1.0);
        if (mask < 0.02) discard;
        gl_FragColor = vec4(col * uAlpha, mask * uAlpha);
      }
    `,
  });
}

/**
 * Manto volumétrico orgánico para Ascensión Voltaica:
 * Cilindro abierto con Fresnel suave (sin bordes geométricos visibles) donde crepitan
 * filamentos de rayo procedurales (ridge noise) + plasma ascendente azul tormenta y oro ateniense.
 */
export function createJayceVoltShroudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0.9 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uAlpha;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      ${GLSL_NOISE_HELPERS}

      void main() {
        // Desvanecimiento suave arriba y abajo + Fresnel para que NUNCA se vea el cilindro geométrico
        float vFade = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.68, vUv.y);
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnelSoft = smoothstep(0.04, 0.42, ndotv) * (1.0 - smoothstep(0.68, 1.0, ndotv) * 0.45);

        // Coordenadas espirales ascendentes (u repetible en ángulo)
        float angle = vUv.x * 6.2831853;
        vec2 swirlUv = vec2(vUv.x * 4.0 + vUv.y * 0.85 - uTime * 0.42, vUv.y * 2.8 - uTime * 1.45);
        float mist = fbm(swirlUv);

        // Dos capas de filamentos de rayo (ridge noise afilado que salta con micro-pasos eléctricos)
        float tickA = floor(uTime * 16.0) * 0.37;
        float tickB = floor(uTime * 22.0 + 3.1) * 0.51;
        vec2 boltUvA = vec2(vUv.x * 5.0 + vUv.y * 1.35 + tickA * 0.2, vUv.y * 4.2 - uTime * 2.2);
        vec2 boltUvB = vec2(vUv.x * 7.0 - vUv.y * 1.65 - tickB * 0.18, vUv.y * 5.6 - uTime * 2.9);

        float nA = fbm(boltUvA);
        float nB = fbm(boltUvB);
        float arcA = pow(1.0 - abs(nA * 2.0 - 1.0), 8.5);
        float arcB = pow(1.0 - abs(nB * 2.0 - 1.0), 10.5);
        float arcs = clamp(arcA * 1.25 + arcB * 1.1, 0.0, 1.4);

        // Chispas ascendentes sutiles en oro ateniense
        float sparkCell = hash21(floor(vec2(vUv.x * 26.0, vUv.y * 18.0 - uTime * 5.5)));
        float sparks = step(0.972, sparkCell) * (0.6 + 0.4 * sin(uTime * 24.0 + angle * 3.0));

        vec3 stormBlue = vec3(0.18, 0.62, 1.0);
        vec3 coreWhite = vec3(0.92, 0.98, 1.0);
        vec3 athenianGold = vec3(0.94, 0.75, 0.40);

        vec3 col = stormBlue * (mist * 0.36 + arcs * 0.95)
                 + coreWhite * (pow(arcs, 2.2) * 1.05)
                 + athenianGold * (sparks * 1.25 + arcB * 0.25);

        float alpha = clamp((mist * 0.24 + arcs * 0.82 + sparks * 0.75) * vFade * fresnelSoft * uAlpha, 0.0, 0.95);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Cinta helicoidal 3D ultra-fina y ahusada (ancho = 0 en ambos extremos) que envuelve a Jayce
 * con corrientes de plasma de alta tensión (reemplaza las estrellas poligonales planas).
 */
export function createJayceVoltHelixRibbonGeometry(
  radius = 0.72,
  height = 1.75,
  turns = 1.35,
  maxHalfWidth = 0.075,
  phaseOffset = 0
): THREE.BufferGeometry {
  const segs = 56;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = t * Math.PI * 2 * turns + phaseOffset;
    // Radio con ligera curva orgánica (más ceñido al torso, abre sutilmente arriba)
    const r = radius * (0.86 + Math.sin(t * Math.PI) * 0.22);
    const cx = Math.cos(ang) * r;
    const cz = Math.sin(ang) * r;
    const cy = 0.18 + t * height;

    // Ahusado suave a 0 en ambos extremos (sin cortes rectos)
    const taper = Math.sin(t * Math.PI);
    const hw = maxHalfWidth * taper;

    // Cinta inclinada siguiendo la tangente helicoidal para volumen 3D desde cámara isométrica
    const nx = Math.cos(ang) * 0.35;
    const nz = Math.sin(ang) * 0.35;
    const ny = 0.94;

    const v0 = i * 2;
    const v1 = v0 + 1;
    positions[v0 * 3] = cx - nx * hw;
    positions[v0 * 3 + 1] = cy - ny * hw;
    positions[v0 * 3 + 2] = cz - nz * hw;

    positions[v1 * 3] = cx + nx * hw;
    positions[v1 * 3 + 1] = cy + ny * hw;
    positions[v1 * 3 + 2] = cz + nz * hw;

    uvs[v0 * 2] = t;
    uvs[v0 * 2 + 1] = 0;
    uvs[v1 * 2] = t;
    uvs[v1 * 2 + 1] = 1;

    if (i < segs) {
      indices.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Shader de corriente eléctrica orgánica para las cintas helicoidales de Ascensión Voltaica */
export function createJayceVoltRibbonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 0.95 },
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
      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        float endFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float stepT = floor(uTime * 20.0) * 0.43;

        // Filamento principal serpenteando de forma eléctrica dentro del ancho de la cinta
        float jitter = (vnoise(vec2(vUv.x * 16.0 - uTime * 5.2, stepT)) - 0.5) * 0.55;
        float dist = abs((vUv.y - 0.5) * 2.0 - jitter);

        float core = exp(-dist * 7.5);
        float halo = exp(-dist * 2.6);
        float pulse = 0.72 + 0.28 * sin(vUv.x * 18.0 - uTime * 14.0);

        vec3 stormBlue = vec3(0.22, 0.68, 1.0);
        vec3 coreWhite = vec3(0.95, 0.99, 1.0);
        vec3 goldAccent = vec3(0.95, 0.76, 0.42);

        vec3 col = stormBlue * halo * 0.95 + coreWhite * core * 1.25 + goldAccent * pow(core, 3.0) * 0.35;
        float alpha = clamp((halo * 0.55 + core * 0.95) * endFade * pulse * uAlpha, 0.0, 1.0);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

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
        float core = exp(-distFromCenter * 8.5) * 1.05;
        float corona = exp(-distFromCenter * 3.0) * 0.72;
        float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);

        // Pulso viajero de corriente desde el origen hacia el objetivo (celeste nítido, sin quemar a blanco)
        float surge = 0.76 + 0.28 * sin(vUv.x * 18.0 - uTime * 34.0);
        vec3 skyCore = mix(uColorOuter, vec3(0.48, 0.85, 1.0), 0.75);
        vec3 col = uColorOuter * corona + skyCore * core;
        if (uEvolved > 0.5) {
          col += vec3(0.92, 0.74, 0.38) * corona * 0.28;
        }
        float a = clamp((corona + core) * endFade * uAlpha, 0.0, 0.88);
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
      uColorOuter: { value: new THREE.Color(0x2574e8) },
      uColorCore: { value: new THREE.Color(0x66ccff) },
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

        // Anillo principal irregular con distorsión eléctrica (celeste contenido para leer las venas)
        float ringJitter = (vnoise(vec2(ang * 4.5, stepT * 0.61)) - 0.5) * 0.11;
        float ringDist = abs(r - (0.84 + ringJitter));
        float mainArc = exp(-ringDist * 28.0) * 1.05;
        float outerGlow = exp(-ringDist * 9.5) * 0.58;

        // Rayos radiales crepitando desde el interior hacia el anillo
        float spokes = abs(sin(ang * 9.0 + fbm(vec2(ang * 3.0, r * 6.0 - uTime * 8.0)) * 4.2));
        float veins = pow(1.0 - spokes, 6.0) * smoothstep(0.2, 0.82, r) * smoothstep(0.98, 0.82, r) * 0.88;

        // Doble anillo fino de bronce ateniense en el interior
        float goldRing = exp(-abs(r - 0.64) * 42.0) * 0.62;

        vec3 col = uColorOuter * (outerGlow + veins * 0.65)
                 + uColorCore * (mainArc + veins * 0.55)
                 + uColorGold * goldRing;

        float mask = clamp(mainArc + outerGlow * 0.65 + veins + goldRing, 0.0, 0.86);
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

        vec3 col = uColorOuter * (fresnel * 1.05 + horizonBand * 0.65)
                 + vec3(0.45, 0.84, 1.0) * (bolt * 1.05 + fresnel * 0.45)
                 + uColorGold * (horizonBand * 0.4);

        float alpha = clamp((fresnel * 0.75 + bolt * 0.7 + horizonBand * 0.45) * uAlpha, 0.0, 0.85);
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

        // Anillos filigrana ultra-finos en bronce ateniense (elegantes, sin bloques gruesos)
        float outerHairline = exp(-abs(r - 0.93) * 85.0);
        float innerHairline = exp(-abs(r - 0.76) * 78.0);
        float microRing = exp(-abs(r - 0.845) * 95.0) * 0.35;

        // 4 marcadores cardinales en diamante + marcas finas de brújula girando despacio
        float rotAng = ang + uTime * 0.45;
        float cardinal = pow(max(0.0, cos(rotAng * 4.0)), 28.0) * smoothstep(0.70, 0.77, r) * smoothstep(0.96, 0.89, r);
        float fineTicks = pow(max(0.0, cos(rotAng * 24.0)), 18.0) * smoothstep(0.87, 0.89, r) * smoothstep(0.93, 0.91, r) * 0.55;

        // Dos filamentos eléctricos delgados crepitando irregularmente entre los anillos
        float stepA = floor(uTime * 19.0);
        float stepB = floor(uTime * 27.0 + 5.7);
        float jagA = 0.845 + (vnoise(vec2(ang * 7.5 + stepA * 0.31, stepA * 0.73)) - 0.5) * 0.13;
        float jagB = 0.845 + (vnoise(vec2(ang * 11.0 - stepB * 0.41, stepB * 0.61)) - 0.5) * 0.11;
        float arcMaskA = smoothstep(0.25, 0.85, sin(ang * 2.0 + stepA * 1.7));
        float arcMaskB = smoothstep(0.35, 0.92, cos(ang * 3.0 - stepB * 2.1));
        float boltA = exp(-abs(r - jagA) * 62.0) * arcMaskA;
        float boltB = exp(-abs(r - jagB) * 72.0) * arcMaskB * 0.85;
        float electric = (boltA + boltB) * (0.65 + 0.55 * uCharge);

        // Resplandor radial muy contenido sobre el borde del anillo (centro limpio y transparente)
        float ringGlow = exp(-abs(r - 0.845) * 14.0) * 0.24;

        vec3 antiqueGold = vec3(0.84, 0.64, 0.34);
        vec3 stormBlue = vec3(0.20, 0.62, 0.96);
        vec3 arcSky = vec3(0.48, 0.85, 1.0);

        vec3 col = antiqueGold * (outerHairline * 0.95 + innerHairline * 0.75 + microRing + cardinal * 1.1 + fineTicks)
                 + stormBlue * (ringGlow + electric * 0.85)
                 + arcSky * (pow(clamp(electric, 0.0, 1.1), 1.7) * 0.85);

        float mask = clamp(
          outerHairline * 0.9 + innerHairline * 0.75 + microRing * 0.5 + cardinal + fineTicks + ringGlow + electric,
          0.0,
          1.0
        );
        if (mask < 0.015) discard;
        gl_FragColor = vec4(col * uAlpha, mask * uAlpha);
      }
    `,
  });
}

/**
 * Cinta curva 3D corta y ceñida al cuerpo de Jayce (en cruz de 2 planos ortogonales para leerse
 * afilada desde cualquier ángulo de cámara) donde corre un único rayo irregular crepitante.
 */
export function createJayceBodyBoltGeometry(
  arcSpan = Math.PI * 0.72,
  radius = 0.44,
  verticalRise = 0.68,
  halfWidth = 0.12
): THREE.BufferGeometry {
  const segs = 22;
  const vertsPerRibbon = (segs + 1) * 2;
  const positions = new Float32Array(vertsPerRibbon * 2 * 3);
  const uvs = new Float32Array(vertsPerRibbon * 2 * 2);
  const indices: number[] = [];

  for (let plane = 0; plane < 2; plane++) {
    const baseVert = plane * vertsPerRibbon;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const ang = (t - 0.5) * arcSpan;
      // Curva ceñida alrededor de la silueta del cuerpo
      const r = radius * (0.94 + Math.sin(t * Math.PI) * 0.12);
      const cx = Math.cos(ang) * r;
      const cz = Math.sin(ang) * r;
      const cy = (t - 0.5) * verticalRise;

      const taper = Math.sin(t * Math.PI);
      const hw = halfWidth * (0.35 + 0.65 * taper);

      // Plano 0: normal radial (visible de frente/costado) | Plano 1: normal vertical (visible desde arriba)
      const ox = plane === 0 ? 0 : Math.cos(ang);
      const oy = plane === 0 ? 1 : 0;
      const oz = plane === 0 ? 0 : Math.sin(ang);

      const v0 = baseVert + i * 2;
      const v1 = v0 + 1;
      positions[v0 * 3] = cx - ox * hw;
      positions[v0 * 3 + 1] = cy - oy * hw;
      positions[v0 * 3 + 2] = cz - oz * hw;

      positions[v1 * 3] = cx + ox * hw;
      positions[v1 * 3 + 1] = cy + oy * hw;
      positions[v1 * 3 + 2] = cz + oz * hw;

      uvs[v0 * 2] = t;
      uvs[v0 * 2 + 1] = 0;
      uvs[v1 * 2] = t;
      uvs[v1 * 2 + 1] = 1;

      if (i < segs) {
        indices.push(v0, v1, v0 + 2, v1, v1 + 2, v0 + 2);
      }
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
 * Shader de rayo bio-eléctrico fino y quebrado (cero niebla / cero tornado):
 * Dibuja un filamento afilado que salta irregularmente con micro-ramificaciones sutiles
 * en azul tormenta + núcleo blanco + destello mínimo en oro ateniense.
 */
export function createJayceBodyBoltMaterial(seed = 0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1.0 },
      uSeed: { value: seed },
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
      uniform float uSeed;
      varying vec2 vUv;

      ${GLSL_NOISE_HELPERS}

      void main() {
        if (uAlpha <= 0.01) discard;

        // Extremos finos en punta (sin bordes rectangulares)
        float endFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

        // Pasos discretos rápidos (~22 Hz) para quiebres eléctricos auténticos
        float snap = floor(uTime * 22.0 + uSeed * 7.3) * 0.67 + uSeed * 13.1;
        float k1 = (vnoise(vec2(vUv.x * 11.0, snap)) - 0.5) * 0.92;
        float k2 = (vnoise(vec2(vUv.x * 27.0 + 4.1, snap * 1.37)) - 0.5) * 0.34;
        float path = (k1 + k2) * endFade;

        float vCentered = (vUv.y - 0.5) * 2.0;
        float dist = abs(vCentered - path);

        // Filamento principal ultra-afilado + halo eléctrico muy estrecho (sin nube/humo)
        float core = exp(-dist * 24.0);
        float glow = exp(-dist * 7.5) * 0.65;

        // Micro-rama secundaria esporádica
        float branchPath = path + (vnoise(vec2(vUv.x * 18.0 + 9.2, snap * 0.9)) - 0.5) * 0.75;
        float branchDist = abs(vCentered - branchPath);
        float branchMask = smoothstep(0.28, 0.55, vUv.x) * smoothstep(0.82, 0.58, vUv.x);
        float branch = exp(-branchDist * 30.0) * branchMask * 0.55;

        vec3 stormBlue = vec3(0.18, 0.62, 0.98);
        vec3 skyCore = vec3(0.52, 0.88, 1.0);
        vec3 goldSpark = vec3(0.92, 0.74, 0.40);

        vec3 col = stormBlue * (glow + branch * 0.75)
                 + skyCore * (core * 0.92 + branch * 0.55)
                 + goldSpark * pow(core, 3.0) * 0.25;

        float alpha = clamp((glow * 0.45 + core * 0.85 + branch * 0.55) * endFade * uAlpha, 0.0, 0.88);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}


// ============================================================================
// MATERIAL REFINADO "ATHENIAN TEMPEST" (1 sola silueta cohesiva + calce 1:1 hitbox)
// ============================================================================

/**
 * Malla en arco limpia con UVs cuadradas exactas y radio exterior <= 0.99 (calce 1:1 a hitbox).
 */
export function createJayceAthenianArcGeometry(
  arcSpan = Math.PI * 1.04,
  innerR = 0.34,
  outerR = 0.99,
  radialSegs = 44,
  ringSegs = 8,
  tiltY = -0.18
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
    const lift = (u - 0.5) * tiltY;

    for (let j = 0; j <= ringSegs; j++) {
      const v = j / ringSegs;
      const r = THREE.MathUtils.lerp(innerR, outerR, v);
      const archY = Math.sin(v * Math.PI) * 0.08 + v * v * 0.05;
      positions[ptr++] = cosA * r;
      positions[ptr++] = lift + archY;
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
 * Geometría de 2 planos cruzados limpios en X [-0.5..+0.5] para la Estocada Voltaica ojival (1 draw call).
 */
export function createJayceAthenianThrustGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array([
    // Plano horizontal (XZ)
    -0.5, 0, -0.5,   0.5, 0, -0.5,   0.5, 0, 0.5,   -0.5, 0, 0.5,
    // Plano vertical (XY)
    -0.5, -0.36, 0,  0.5, -0.36, 0,  0.5, 0.36, 0,  -0.5, 0.36, 0,
  ]);
  const uvs = new Float32Array([
    0, 0,  1, 0,  1, 1,  0, 1,
    0, 0,  1, 0,  1, 1,  0, 1,
  ]);
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Material GLSL "Athenian Tempest" (Barrido 180° y Giro 720°):
 * - Cero figuras geométricas sueltas: las venas de relámpago fractales viven dentro del shader.
 * - Acento de Bronce Ateniense (#C89B54 / #F6D38B) en el borde interior de erosión.
 * - Núcleo zafiro-blanco HDR (#F0FAFF) con filo nítido contenido 1:1 dentro de la hitbox.
 */
export function createJayceAthenianTempestMaterial(isSpin = false): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uSeed: { value: 0.0 },
      uEvolved: { value: 0.0 },
      uIsSpin: { value: isSpin ? 1.0 : 0.0 },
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
      uniform float uEvolved;
      uniform float uIsSpin;
      varying vec2 vUv;
      ${GLSL_NOISE_HELPERS}

      float lightningVein(vec2 p) {
        float n = fbm(p);
        float ridge = 1.0 - abs(n * 2.0 - 1.0);
        return pow(clamp(ridge, 0.0, 1.0), 6.2);
      }

      vec4 evalTempest(float u, float v, float progress, float evolved, float time, float seed) {
        float slide = mix(0.92, 0.0, clamp(progress * 2.1, 0.0, 1.0));
        float su = u + slide;
        if (su < 0.0 || su > 1.0) return vec4(0.0);

        float head = 1.0 - smoothstep(0.88, 1.0, su);
        float tail = smoothstep(0.0, 0.36, su);
        float innerEdge = mix(0.74, 0.15, pow(su, 0.65));
        float radial = smoothstep(innerEdge, innerEdge + 0.18, v) * (1.0 - smoothstep(0.93, 1.0, v));
        float shape = radial * head * tail;

        float erosion = mix(0.24, 1.02, pow(clamp(progress, 0.0, 1.0), 1.12));
        float plasmaNoise = fbm(vec2(su * 5.0 - time * 2.2 + seed, v * 10.0));
        float eroded = smoothstep(erosion - 0.08, erosion + 0.08, plasmaNoise + shape * 0.36);
        float bodyMask = shape * eroded;

        // Venas de relámpago fractales internas
        float veinA = lightningVein(vec2(su * 4.5 - time * 3.2 + seed, v * 4.2 + 1.1));
        float veinB = lightningVein(vec2(su * 8.2 + time * 2.4 - seed, v * 7.5 - 2.3));
        float veins = (veinA * 1.15 + veinB * 0.78) * shape * (1.0 - smoothstep(0.68, 1.0, progress));

        // Filo HDR ultranítido en el borde exterior
        float edgeRim = smoothstep(0.82, 0.96, v) * (1.0 - smoothstep(0.96, 1.0, v)) * smoothstep(0.15, 0.9, su) * head;
        float edgeErode = smoothstep(erosion * 0.78 - 0.08, erosion * 0.78 + 0.08, plasmaNoise + 0.5);
        float edgeHDR = edgeRim * edgeErode;

        // Chispas de Bronce Ateniense en el borde de erosión
        float erodeBorder = smoothstep(erosion - 0.12, erosion, plasmaNoise + shape * 0.36)
                          * (1.0 - smoothstep(erosion, erosion + 0.1, plasmaNoise + shape * 0.36));
        float bronzeSparks = erodeBorder * shape * (0.48 + 0.52 * evolved);

        // Paleta celeste voltaica calibrada para UnrealBloomPass: sin quemar a blanco para leer forma, venas y bronce
        vec3 deepStorm  = mix(vec3(0.05, 0.22, 0.58), vec3(0.12, 0.18, 0.64), evolved);
        vec3 voltSky    = mix(vec3(0.16, 0.64, 0.98), vec3(0.30, 0.74, 1.0),  evolved);
        vec3 brightCyan = vec3(0.52, 0.88, 1.0);
        vec3 bronzeGold = vec3(0.92, 0.74, 0.38);

        vec3 col = mix(deepStorm, voltSky, smoothstep(0.18, 0.76, v * 0.72 + su * 0.32));
        col = mix(col, brightCyan, smoothstep(0.76, 0.97, v) * 0.65);
        col = col * (0.72 + bodyMask * 0.38)
            + brightCyan * (edgeHDR * 0.82 + veins * 0.88)
            + bronzeGold * (bronzeSparks * 0.95);

        float fade = 1.0 - smoothstep(0.74, 1.0, progress);
        float alpha = clamp(bodyMask * 0.72 + edgeHDR * 0.85 + veins * 0.78 + bronzeSparks * 0.65, 0.0, 0.86) * fade;
        return vec4(col, alpha);
      }

      void main() {
        vec4 fx = evalTempest(vUv.x, vUv.y, uProgress, uEvolved, uTime, uSeed);
        if (uIsSpin > 0.5) {
          // Doble cola simétrica integrada en el mismo material para el Giro 720°
          vec4 fx2 = evalTempest(fract(vUv.x + 0.5), vUv.y, uProgress, uEvolved, uTime + 1.7, uSeed + 3.1);
          fx.rgb = fx.rgb * fx.a + fx2.rgb * fx2.a * 0.58;
          fx.a = clamp(fx.a + fx2.a * 0.58, 0.0, 0.86);
          if (fx.a < 0.015) discard;
          gl_FragColor = vec4(fx.rgb / max(0.12, fx.a), fx.a);
          return;
        }
        if (fx.a < 0.015) discard;
        gl_FragColor = fx;
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
}

/**
 * Material GLSL "Athenian Tempest" para la Estocada Voltaica (Combo 0):
 * Forma ojival de lanza limpia + venas fractales + haz central HDR + bronce ateniense.
 */
export function createJayceAthenianThrustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0.0 },
      uProgress: { value: 0.0 },
      uSeed: { value: 0.0 },
      uEvolved: { value: 0.0 },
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
      uniform float uEvolved;
      varying vec2 vUv;
      ${GLSL_NOISE_HELPERS}

      float lightningVein(vec2 p) {
        float n = fbm(p);
        float ridge = 1.0 - abs(n * 2.0 - 1.0);
        return pow(clamp(ridge, 0.0, 1.0), 6.0);
      }

      void main() {
        float u = vUv.x;
        float vDist = abs(vUv.y - 0.5) * 2.0; // 0 centro -> 1 borde

        // Perfil ojival afilado de lanza (calza exacto dentro de la hitbox rectangular)
        float spearTaper = mix(0.95, 0.06, pow(u, 1.55));
        if (vDist > spearTaper) discard;
        float v = 1.0 - clamp(vDist / max(0.06, spearTaper), 0.0, 1.0);

        float slide = mix(0.85, 0.0, clamp(uProgress * 2.3, 0.0, 1.0));
        float su = u + slide;
        if (su < 0.0 || su > 1.0) discard;

        float head = 1.0 - smoothstep(0.9, 1.0, su);
        float tail = smoothstep(0.0, 0.22, su);
        float shape = smoothstep(0.05, 0.35, v) * head * tail;

        float erosion = mix(0.22, 1.02, pow(clamp(uProgress, 0.0, 1.0), 1.1));
        float n = fbm(vec2(su * 5.2 - uTime * 3.4 + uSeed, v * 8.0));
        float eroded = smoothstep(erosion - 0.08, erosion + 0.08, n + shape * 0.42);
        float body = shape * eroded;

        float veins = lightningVein(vec2(su * 5.0 - uTime * 4.2 + uSeed, v * 4.8)) * shape;
        float coreBeam = (1.0 - smoothstep(0.0, 0.22 * spearTaper, vDist)) * tail * head * (1.0 - smoothstep(0.62, 1.0, uProgress));
        float erodeBorder = smoothstep(erosion - 0.12, erosion, n + shape * 0.42)
                          * (1.0 - smoothstep(erosion, erosion + 0.1, n + shape * 0.42));
        float bronze = erodeBorder * shape * (0.45 + 0.55 * uEvolved);

        vec3 deepStorm  = vec3(0.06, 0.24, 0.62);
        vec3 voltSky    = vec3(0.18, 0.66, 0.98);
        vec3 brightCyan = vec3(0.52, 0.88, 1.0);
        vec3 bronzeGold = vec3(0.92, 0.74, 0.38);

        vec3 col = mix(deepStorm, voltSky, smoothstep(0.15, 0.75, v)) * (0.72 + body * 0.36)
                 + brightCyan * (coreBeam * 0.82 + veins * 0.85)
                 + bronzeGold * (bronze * 0.9);

        float fade = 1.0 - smoothstep(0.7, 1.0, uProgress);
        float alpha = clamp(body * 0.72 + coreBeam * 0.85 + veins * 0.75 + bronze * 0.6, 0.0, 0.86) * fade;
        if (alpha < 0.015) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: true,
  });
}

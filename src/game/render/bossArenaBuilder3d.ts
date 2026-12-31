import * as THREE from 'three';
import type { SharedMaterials } from './materials3d';
import {
  bakeVerticalLightAO,
  mergeBatchedGeometries,
  quantizeGeometry,
  remapUvToTrimBand,
} from './meshOptimize3d';

export interface BossArenaScene3D {
  root: THREE.Group;
  update: (
    elapsed: number,
    centerX: number,
    centerZ: number,
    radius: number,
    frustum?: THREE.Frustum,
    perfTier?: number
  ) => void;
  dispose: () => void;
}

const SOLSTICE_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SOLSTICE_SKY_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    float a = 0.54;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec3(0.31, -0.27, 0.19);
      a *= 0.5;
    }
    return v;
  }

  float fbm2(vec3 p) {
    float v = 0.58 * noise(p);
    v += 0.34 * noise(p * 2.06 + vec3(0.31, -0.27, 0.19));
    return v;
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float ang = atan(d.z, d.x);
    float swirl = ang + d.y * 2.1 - uTime * 0.08;
    vec3 q = vec3(cos(swirl) * 2.2, d.y * 2.8 + uTime * 0.05, sin(swirl) * 2.2);

    float n1 = fbm3(q);
    float n2 = fbm2(q * 1.9 + vec3(n1 * 1.9, -uTime * 0.11, n1 * 1.4));
    float ridge = pow(1.0 - abs(n2 * 2.0 - 1.0), 3.6);

    // Paleta Solsticio Ash & Cinder: hollín profundo, ceniza ahumada, sangre seca y bronce brasa (cero blanco cegador)
    vec3 sootBlack = vec3(0.011, 0.010, 0.015);
    vec3 ashCloud = vec3(0.058, 0.044, 0.046);
    vec3 driedBlood = vec3(0.34, 0.075, 0.072);
    vec3 emberBronze = vec3(0.62, 0.36, 0.13);

    vec3 col = mix(sootBlack, ashCloud, smoothstep(0.22, 0.78, n1));
    col = mix(col, driedBlood * 0.55, smoothstep(0.48, 0.9, n2) * 0.52);
    col += mix(driedBlood, emberBronze, smoothstep(0.45, 0.92, ridge)) * ridge * 0.24 * (0.76 + 0.24 * sin(uTime * 1.6 + n1 * 5.0));

    // Sol Eclipsado del Solsticio al norte (corona carmesí-bronce sobria, sin deslumbramiento blanco)
    vec3 sunDir = normalize(vec3(0.0, 0.36, -0.93));
    float sunDot = dot(d, sunDir);
    float sunAngle = acos(clamp(sunDot, -1.0, 1.0));
    float eclipseDisc = smoothstep(0.16, 0.146, sunAngle);
    float coronaRing = exp(-abs(sunAngle - 0.165) * 26.0) * 0.78;
    float outerFlare = exp(-abs(sunAngle - 0.19) * 6.8) * (0.24 + 0.18 * n2);
    col = mix(col, vec3(0.006, 0.005, 0.008), eclipseDisc);
    col += mix(driedBlood, emberBronze, 0.68) * coronaRing;
    col += driedBlood * outerFlare * 0.42;

    // Resplandor crepuscular carmesí-bronce en el horizonte
    float horizon = exp(-abs(d.y + 0.04) * 5.2);
    col += mix(driedBlood, emberBronze, 0.42) * horizon * (0.18 + 0.12 * n1);

    // Chispas de ceniza apagada en el firmamento
    float star = step(0.995, hash(floor(d * 145.0)));
    col += emberBronze * star * 0.52 * smoothstep(0.04, 0.55, d.y);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const VORTEX_ABYSS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const VORTEX_ABYSS_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    float spiral1 = sin(a * 5.0 + r * 13.0 - uTime * 1.65);
    float spiral2 = cos(a * 3.0 - r * 8.5 + uTime * 1.15);
    float swirl = smoothstep(-0.2, 0.95, spiral1 * 0.6 + spiral2 * 0.4);

    float ringGlow = exp(-abs(r - 0.36) * 8.0) + exp(-abs(r - 0.64) * 6.5) * 0.55;
    float fade = smoothstep(1.0, 0.12, r);

    vec3 deepSoot = vec3(0.025, 0.015, 0.018);
    vec3 bloodEmber = vec3(0.42, 0.095, 0.085);
    vec3 bronzeGlow = vec3(0.68, 0.40, 0.14);

    vec3 col = mix(deepSoot, bloodEmber, swirl);
    col += bronzeGlow * ringGlow * 0.48;

    float alpha = clamp((swirl * 0.45 + ringGlow * 0.38) * fade, 0.0, 0.85);
    gl_FragColor = vec4(col, alpha);
  }
`;

const PLATFORM_FLOOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PLATFORM_FLOOR_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  float hash2(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash2(i);
    float b = hash2(i + vec2(1.0, 0.0));
    float c = hash2(i + vec2(0.0, 1.0));
    float d = hash2(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float ang = atan(p.y, p.x);

    // Borde circular tallado con leve erosión tectónica (santuario ancestral del Solsticio)
    float jag = 0.975 + 0.018 * sin(ang * 12.0) * cos(ang * 6.0 + 0.7) + 0.01 * sin(ang * 24.0);
    if (r > jag) discard;

    // 1. Losas radiales de basalto y obsidiana tallada (mampostería concéntrica de catedral)
    float ringFreq = 9.0;
    float ringPos = r * ringFreq;
    float ringIdx = floor(ringPos);
    float ringFrac = fract(ringPos);
    float segCount = max(8.0, floor(8.0 + ringIdx * 4.0));
    float angNorm = (ang + 3.14159265) / 6.2831853;
    float stagger = mod(ringIdx, 2.0) * 0.5;
    float segPos = angNorm * segCount + stagger;
    float segIdx = floor(segPos);
    float segFrac = fract(segPos);

    float tileRand = hash2(vec2(ringIdx * 13.7, segIdx * 7.3));
    float grainA = noise2(p * 11.0);
    float grainB = noise2(p * 26.0 + vec2(3.1, -2.4));
    float stoneGrain = grainA * 0.62 + grainB * 0.38;

    // Juntas de mortero entre losas de obsidiana
    float radialSeam = smoothstep(0.032, 0.008, min(ringFrac, 1.0 - ringFrac));
    float angularSeam = smoothstep(0.026 / max(0.3, r), 0.006 / max(0.3, r), min(segFrac, 1.0 - segFrac));
    float mortar = clamp(max(radialSeam, angularSeam * smoothstep(0.14, 0.24, r)), 0.0, 1.0);

    // Tono base de basalto/obsidiana (Ash & Cinder: oscuro con lectura pétrea clara, nunca negro plano)
    vec3 slabDark = vec3(0.030, 0.028, 0.034);
    vec3 slabMid = vec3(0.068, 0.062, 0.064);
    vec3 slabAsh = vec3(0.098, 0.088, 0.084);
    vec3 stoneCol = mix(slabDark, slabMid, stoneGrain * 0.72 + tileRand * 0.28);
    stoneCol = mix(stoneCol, slabAsh, smoothstep(0.55, 0.95, tileRand) * 0.26);
    stoneCol *= 1.0 - mortar * 0.52;

    // 2. Reloj Solar / Astrolabio del Solsticio incrustado en bronce bruñido y sangre seca
    float ringOuter = smoothstep(0.012, 0.003, abs(r - 0.935));
    float ringDial = smoothstep(0.010, 0.0025, abs(r - 0.845));
    float ringMid = smoothstep(0.010, 0.0025, abs(r - 0.57));
    float ringInner = smoothstep(0.013, 0.003, abs(r - 0.27));

    // 12 meridianos del Solsticio + 24 marcas finas de grado en el cuadrante exterior
    float meridians = smoothstep(0.014 / max(0.28, r), 0.0025 / max(0.28, r), abs(sin(ang * 6.0)))
      * smoothstep(0.26, 0.30, r) * smoothstep(0.855, 0.82, r);
    float ticks24 = smoothstep(0.030, 0.006, abs(sin(ang * 12.0)))
      * smoothstep(0.845, 0.865, r) * smoothstep(0.94, 0.915, r);

    // Sello central del Eclipse (núcleo de obsidiana + creciente solar de bronce + anillo carmesí)
    float coreDarken = smoothstep(0.265, 0.16, r);
    stoneCol *= mix(1.0, 0.58, coreDarken);
    float crescentDist = length(p - vec2(0.032, -0.022));
    float crescent = smoothstep(0.185, 0.172, r) * smoothstep(0.142, 0.165, crescentDist);
    float bloodSealRing = smoothstep(0.016, 0.003, abs(r - 0.215));

    // 3. Vetas de brasa profunda únicamente en fracturas tectónicas sutiles (sin blanco!)
    float f1 = abs(noise2(p * 6.8 + vec2(grainA * 0.95, -grainB * 0.95)) - 0.5);
    float crackLine = smoothstep(0.020, 0.0025, f1) * smoothstep(0.26, 0.42, r) * smoothstep(0.95, 0.84, r);
    float pulse = 0.78 + 0.22 * sin(uTime * 2.2 - r * 5.8);

    // Paleta metálica y alquímica calibrada (bronce bruñido #C89B54, brasa #A85B1E, sangre seca #8F2426)
    vec3 burnishedBronze = vec3(0.56, 0.39, 0.18);
    vec3 warmEmber = vec3(0.74, 0.44, 0.15);
    vec3 driedBlood = vec3(0.48, 0.10, 0.10);

    vec3 col = stoneCol;
    // Bronce incrustado en anillos, meridianos y marcas del reloj solar
    float bronzeInlay = clamp(ringOuter * 0.85 + ringDial * 0.7 + ringMid * 0.65 + ringInner * 0.9 + meridians * 0.45 + ticks24 * 0.65, 0.0, 1.0);
    col = mix(col, burnishedBronze * (0.78 + 0.22 * stoneGrain), bronzeInlay * 0.88);
    col += warmEmber * (ringInner * 0.28 + ringOuter * 0.22) * pulse;

    // Creciente del Solsticio y sello carmesí en el centro
    col += warmEmber * crescent * 0.42;
    col += driedBlood * bloodSealRing * 0.65 * pulse;

    // Brasas latentes en grietas y juntas cercanas al centro
    col += mix(driedBlood, warmEmber, smoothstep(0.3, 0.85, r)) * crackLine * 0.48 * pulse;
    col += driedBlood * mortar * smoothstep(0.45, 0.15, r) * 0.14 * pulse;

    // Borde perimetral oscuro con ribete cálido controlado (sin halo blanco quemado)
    float edgeGlow = smoothstep(jag - 0.065, jag, r);
    col += mix(driedBlood, warmEmber, 0.55) * edgeGlow * 0.34;

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface FloatingRockMeta {
  angle: number;
  orbitSpeed: number;
  radius: number;
  baseY: number;
  bobAmp: number;
  bobSpeed: number;
  phase: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

interface SolsticePillarMeta {
  angle: number;
  radius: number;
  scale: number;
  phase: number;
}

interface RiftMeta {
  angle: number;
  radius: number;
  baseY: number;
  scaleY: number;
  phase: number;
}

/**
 * Construye el Santuario del Solsticio del Jefe Final (estética Ash & Cinder — Dark Souls III × Metaphor):
 * - Cúpula celeste crepuscular del Eclipse (hollín, ceniza, sangre seca y corona bronce)
 * - Plataforma circular de losas de basalto/obsidiana con Reloj Solar / Astrolabio del Solsticio incrustado
 * - 8 Pilares-Obelisco del Solsticio con braseros encendidos en arco monumental (despejando el corredor sur de cámara)
 * - Trono colosal del Arconte con doble halo de Eclipse (bronce + sangre seca)
 * - Anillos astrolabios gigantes en bronce y carmesí girando en el firmamento
 * - Ruinas flotantes periféricas y cenizas/brasas ascendiendo desde el abismo
 * Cero alocaciones por frame en `update()`.
 */
export function buildChaoticBossArena(
  materials: SharedMaterials,
  glowTex: THREE.CanvasTexture
): BossArenaScene3D {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    quantizeGeometry(g);
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // 1. Cúpula del cielo del Solsticio (eclipse carmesí-bronce y nubes de ceniza)
  const skyUniforms = { uTime: { value: 0 } };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SOLSTICE_SKY_VERT,
      fragmentShader: SOLSTICE_SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(66, 28, 20)), skyMat);
  skyDome.frustumCulled = false;
  root.add(skyDome);

  // 2. Vórtice abisal de brasa y sangre seca girando debajo del santuario
  const vortexUniforms = { uTime: { value: 0 } };
  const vortexMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: vortexUniforms,
      vertexShader: VORTEX_ABYSS_VERT,
      fragmentShader: VORTEX_ABYSS_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
  );
  const vortexMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(76, 76)), vortexMat);
  vortexMesh.rotation.x = -Math.PI * 0.5;
  vortexMesh.position.y = -3.6;
  vortexMesh.frustumCulled = false;
  root.add(vortexMesh);

  // 3. Plataforma monumental del Reloj Solar del Solsticio (se escala al radio de la arena)
  const platformGroup = new THREE.Group();
  root.add(platformGroup);

  const floorUniforms = { uTime: { value: 0 } };
  const floorMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: floorUniforms,
      vertexShader: PLATFORM_FLOOR_VERT,
      fragmentShader: PLATFORM_FLOOR_FRAG,
    })
  );
  const platformTop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.04, 2.04)), floorMat);
  platformTop.rotation.x = -Math.PI * 0.5;
  platformTop.position.y = 0.01;
  platformGroup.add(platformTop);

  // Borde grueso biselado de obsidiana tallada + aro metálico de bronce envejecido
  const rimCrustGeo = trackGeo(new THREE.CylinderGeometry(1.03, 0.89, 1.9, 32, 1));
  const rimCrust = new THREE.Mesh(rimCrustGeo, materials.obsidian);
  rimCrust.position.y = -0.96;
  platformGroup.add(rimCrust);

  const bronzeTrimRingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7c5828,
      emissive: 0x3d220a,
      emissiveIntensity: 0.45,
      roughness: 0.36,
      metalness: 0.72,
    })
  );
  const bronzeCurb = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.995, 0.018, 8, 64)), bronzeTrimRingMat);
  bronzeCurb.rotation.x = Math.PI * 0.5;
  bronzeCurb.position.y = 0.04;
  platformGroup.add(bronzeCurb);

  // Halo perimetral sobrio en bronce cálido (sin deslumbrar en blanco)
  const borderRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xb8762c,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const borderRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.968, 1.005, 64)), borderRingMat);
  borderRing.rotation.x = -Math.PI * 0.5;
  borderRing.position.y = 0.045;
  platformGroup.add(borderRing);

  // 4. 32 Fragmentos de ruinas de obsidiana flotando en el abismo lejano (fuera del corredor de cámara)
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a171c,
      roughness: 0.78,
      metalness: 0.24,
      emissive: 0x220c0b,
      emissiveIntensity: 0.22,
      flatShading: true,
    })
  );
  const ROCK_COUNT = 32;
  const rockIM = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
  rockIM.frustumCulled = false;
  root.add(rockIM);

  const rockMeta: FloatingRockMeta[] = [];
  for (let i = 0; i < ROCK_COUNT; i++) {
    const t = i / ROCK_COUNT;
    const seed = Math.sin(i * 12.9898) * 43758.5453;
    const randA = seed - Math.floor(seed);
    const seed2 = Math.sin(i * 78.233 + 1.7) * 43758.5453;
    const randB = seed2 - Math.floor(seed2);
    const seed3 = Math.sin(i * 45.164 + 3.1) * 43758.5453;
    const randC = seed3 - Math.floor(seed3);

    rockMeta.push({
      angle: t * Math.PI * 2 + randA * 0.5,
      orbitSpeed: (0.035 + randB * 0.065) * (i % 2 === 0 ? 1 : -1),
      radius: 17.8 + randA * 12.5,
      baseY: -2.4 + randB * 9.5,
      bobAmp: 0.35 + randC * 0.75,
      bobSpeed: 0.7 + randA * 1.1,
      phase: randC * Math.PI * 2,
      rotX: randA * Math.PI,
      rotY: randB * Math.PI,
      rotZ: randC * Math.PI,
      spinX: (randA - 0.5) * 0.28,
      spinY: (randB - 0.5) * 0.36,
      scaleX: 0.8 + randA * 2.1,
      scaleY: 0.55 + randB * 1.45,
      scaleZ: 0.8 + randC * 1.85,
    });
  }

  // 5. 8 Pilares-Obelisco del Solsticio con Braseros Encendidos (Draw Call Batching + Trim Sheet)
  // Ubicados alrededor del perímetro dejando el corredor sur (+Z, hacia la cámara) 100% despejado
  const PILLAR_ANGLES = [-2.78, -2.32, -1.86, -1.28, -0.82, -0.36, 0.14, 3.0];
  const PILLAR_COUNT = PILLAR_ANGLES.length;

  const bakeMatrix = new THREE.Matrix4();
  const bakePos = new THREE.Vector3();
  const bakeQuat = new THREE.Quaternion();
  const bakeEuler = new THREE.Euler();
  const bakeScale = new THREE.Vector3();

  const pillarParts: THREE.BufferGeometry[] = [];
  const addPillarPart = (
    geo: THREE.BufferGeometry,
    band: number,
    px: number,
    py: number,
    pz: number,
    ry = 0,
    rx = 0,
    sc = 1
  ) => {
    remapUvToTrimBand(geo, band, 4);
    bakePos.set(px, py, pz);
    bakeEuler.set(rx, ry, 0);
    bakeQuat.setFromEuler(bakeEuler);
    bakeScale.set(sc, sc, sc);
    bakeMatrix.compose(bakePos, bakeQuat, bakeScale);
    geo.applyMatrix4(bakeMatrix);
    pillarParts.push(geo);
  };

  // Pedestal escalonado de obsidiana (Banda 0)
  addPillarPart(new THREE.CylinderGeometry(1.05, 1.28, 0.42, 8), 0, 0, 0.21, 0);
  addPillarPart(new THREE.CylinderGeometry(0.84, 1.0, 0.36, 8), 0, 0, 0.6, 0);
  // Fuste acanalado gótico (Banda 2)
  addPillarPart(new THREE.CylinderGeometry(0.54, 0.72, 4.4, 8), 2, 0, 2.98, 0);
  // Anillos de bronce alquímico (Banda 1)
  addPillarPart(new THREE.CylinderGeometry(0.76, 0.76, 0.18, 8), 1, 0, 1.12, 0);
  addPillarPart(new THREE.CylinderGeometry(0.64, 0.64, 0.16, 8), 1, 0, 4.95, 0);
  // Cuenco de brasero monumental en la cima (Banda 0 + ribete Banda 1)
  addPillarPart(new THREE.CylinderGeometry(1.02, 0.56, 0.58, 8), 0, 0, 5.42, 0);
  addPillarPart(new THREE.CylinderGeometry(1.08, 1.02, 0.14, 8), 1, 0, 5.74, 0);
  // 4 aguijones góticos rodeando el brasero (Banda 1: bronce)
  for (let s = 0; s < 4; s++) {
    const sa = (s / 4) * Math.PI * 2 + Math.PI * 0.25;
    addPillarPart(new THREE.ConeGeometry(0.14, 0.95, 4), 1, Math.cos(sa) * 0.94, 6.18, Math.sin(sa) * 0.94, sa);
  }

  const pillarBatchedGeo = mergeBatchedGeometries(pillarParts);
  bakeVerticalLightAO(pillarBatchedGeo, 0.0, 6.7, 0.54, 1.04, 0xffffff);
  geos.push(pillarBatchedGeo);

  const pillarIM = new THREE.InstancedMesh(pillarBatchedGeo, materials.gothicTrim, PILLAR_COUNT);
  pillarIM.frustumCulled = false;
  root.add(pillarIM);

  // Anillos astrolabios de bronce flotando alrededor de cada pilar del Solsticio
  const pillarRingGeo = trackGeo(new THREE.TorusGeometry(1.12, 0.055, 6, 20));
  pillarRingGeo.rotateX(Math.PI * 0.5);
  const pillarRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc88734,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const pillarRingIM = new THREE.InstancedMesh(pillarRingGeo, pillarRingMat, PILLAR_COUNT);
  pillarRingIM.frustumCulled = false;
  root.add(pillarRingIM);

  // Llamas vivas de los braseros en lo alto de los 8 pilares (2 planos cruzados por brasero -> InstancedMesh)
  const brazierFlameGeo = trackGeo(new THREE.ConeGeometry(0.58, 1.65, 6));
  const brazierFlameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd96822,
      transparent: true,
      opacity: 0.86,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const brazierFlameIM = new THREE.InstancedMesh(brazierFlameGeo, brazierFlameMat, PILLAR_COUNT);
  brazierFlameIM.frustumCulled = false;
  root.add(brazierFlameIM);

  const brazierGlowGeo = trackGeo(new THREE.PlaneGeometry(3.4, 3.4));
  const brazierGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xc8581c,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const brazierGlowIM = new THREE.InstancedMesh(brazierGlowGeo, brazierGlowMat, PILLAR_COUNT);
  brazierGlowIM.frustumCulled = false;
  root.add(brazierGlowIM);

  const pillarMeta: SolsticePillarMeta[] = PILLAR_ANGLES.map((angle, i) => ({
    angle,
    radius: 14.35,
    scale: i === 2 || i === 3 ? 1.12 : 0.96 + (i % 2) * 0.08,
    phase: i * 0.91,
  }));

  // 6. Anillos astrolabios monumentales del Solsticio en el cielo (Bronce Bruñido & Sangre Seca — cero blanco)
  const ringMatBronze = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc48b3b,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ringMatBlood = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x8f2426,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const giantRingA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(20.5, 0.22, 8, 56)), ringMatBronze);
  giantRingA.position.set(0, 5.6, -2.5);
  giantRingA.rotation.set(0.62, 0.3, 0.45);

  const giantRingB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(25.2, 0.19, 8, 56)), ringMatBlood);
  giantRingB.position.set(0, 7.0, -3.5);
  giantRingB.rotation.set(-0.54, 0.8, -0.38);

  root.add(giantRingA, giantRingB);

  // 7. 6 Brechas solares de ceniza y brasa en el perímetro lejano (lejos del frente de cámara)
  const RIFT_ANGLES = [-2.55, -2.05, -1.57, -1.08, -0.58, 0.05];
  const RIFT_COUNT = RIFT_ANGLES.length;
  const riftGeo = trackGeo(new THREE.PlaneGeometry(1.75, 5.8));
  const riftMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xb85822,
      transparent: true,
      opacity: 0.44,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const riftIM = new THREE.InstancedMesh(riftGeo, riftMat, RIFT_COUNT);
  riftIM.frustumCulled = false;
  root.add(riftIM);

  const riftMeta: RiftMeta[] = RIFT_ANGLES.map((angle, i) => ({
    angle,
    radius: 17.5 + (i % 2) * 3.2,
    baseY: 3.8 + (i % 3) * 1.1,
    scaleY: 0.85 + (i % 3) * 0.28,
    phase: i * 1.17,
  }));

  // 8. 6 Descargas lejanas de Solsticio (bronce y carmesí apagado, nunca blanco)
  const lightningGroup = new THREE.Group();
  const lightningMats: THREE.LineBasicMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -2.75 + (i / 5) * 2.5; // Arco norte/flancos detrás del trono
    const rBase = 19.0 + (i % 2) * 3.2;
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const jitterX = s === 0 || s === segs ? 0 : Math.sin(i * 7 + s * 5.3) * 1.25;
      const jitterZ = s === 0 || s === segs ? 0 : Math.cos(i * 11 + s * 4.1) * 1.25;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * rBase + jitterX,
          -1.2 + f * 15.0,
          Math.sin(a) * rBase + jitterZ
        )
      );
    }
    const lGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
    const lMat = trackMat(
      new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? 0xc87d28 : 0x9e2326,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
      })
    );
    lightningMats.push(lMat);
    const line = new THREE.Line(lGeo, lMat);
    line.frustumCulled = false;
    lightningGroup.add(line);
  }
  root.add(lightningGroup);

  // 9. 120 Brasas y cenizas del Solsticio ascendiendo en espiral alrededor del santuario
  const SPARK_COUNT = 120;
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkMeta: Array<{ angle: number; radius: number; speedY: number; swirl: number; phase: number }> = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    const a = (i / SPARK_COUNT) * Math.PI * 2;
    const r = 6.5 + (i % 15) * 1.3;
    const y = (i % 12) * 0.9;
    sparkPos[i * 3] = Math.cos(a) * r;
    sparkPos[i * 3 + 1] = y;
    sparkPos[i * 3 + 2] = Math.sin(a) * r;
    sparkMeta.push({
      angle: a,
      radius: r,
      speedY: 0.95 + (i % 7) * 0.24,
      swirl: 0.2 + (i % 5) * 0.08,
      phase: i * 0.73,
    });
  }
  const sparkGeo = trackGeo(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xd98634,
      size: 0.22,
      transparent: true,
      opacity: 0.74,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const chaosSparks = new THREE.Points(sparkGeo, sparkMat);
  chaosSparks.frustumCulled = false;
  root.add(chaosSparks);

  // =========================================================================
  // TRONO COLOSAL DEL ARCONTE DEL SOLSTICIO (Draw Call Batching + Trim Sheet + Light Baking)
  // =========================================================================
  const throneGroup = new THREE.Group();
  throneGroup.position.set(0, 0, -4.55);

  const throneOuterHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xc88d3a,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const throneBloodHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x8f2426,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const throneEclipseDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x0a080c,
      side: THREE.DoubleSide,
    })
  );

  const throneParts: THREE.BufferGeometry[] = [];
  const addThronePart = (
    geo: THREE.BufferGeometry,
    band: number,
    px: number,
    py: number,
    pz: number,
    ry = 0,
    sc = 1
  ) => {
    remapUvToTrimBand(geo, band, 4);
    bakePos.set(px, py, pz);
    bakeEuler.set(0, ry, 0);
    bakeQuat.setFromEuler(bakeEuler);
    bakeScale.set(sc, sc, sc);
    bakeMatrix.compose(bakePos, bakeQuat, bakeScale);
    geo.applyMatrix4(bakeMatrix);
    throneParts.push(geo);
  };

  // Estrado escalonado bajo y amplio (altura total 0.36u) — Banda 0: Obsidiana labrada
  addThronePart(new THREE.CylinderGeometry(4.5, 4.9, 0.12, 8), 0, 0, 0.06, 0.45);
  addThronePart(new THREE.CylinderGeometry(3.55, 3.9, 0.12, 8), 0, 0, 0.18, 0.15);
  addThronePart(new THREE.CylinderGeometry(2.75, 3.05, 0.12, 8), 0, 0, 0.3, -0.15);

  // Asiento monolítico + cenefa de bronce alquímico (Banda 1: Bronce martillado)
  addThronePart(new THREE.BoxGeometry(4.1, 1.12, 1.84), 0, 0, 0.92, -0.35);
  addThronePart(new THREE.BoxGeometry(4.26, 0.14, 1.94), 1, 0, 1.5, -0.35);

  // Apoyabrazos amplios exteriores (x = ±2.18)
  for (const side of [-1, 1]) {
    addThronePart(new THREE.BoxGeometry(0.62, 1.44, 2.05), 0, side * 2.18, 1.84, -0.28);
    addThronePart(new THREE.BoxGeometry(0.7, 0.14, 2.16), 1, side * 2.18, 2.58, -0.28);
    addThronePart(new THREE.OctahedronGeometry(0.34, 0), 3, side * 2.18, 2.72, 0.72);
  }

  // Respaldo catedralicio + 5 agujas góticas (Banda 2: Piedra acanalada, aguja central en Banda 1: Bronce)
  addThronePart(new THREE.BoxGeometry(4.2, 6.2, 0.58), 2, 0, 4.35, -1.25);
  const spireSpecs: Array<[number, number, number]> = [
    [0, 8.65, 1.38],
    [-1.18, 8.05, 1.1],
    [1.18, 8.05, 1.1],
    [-2.08, 7.25, 0.88],
    [2.08, 7.25, 0.88],
  ];
  for (const [sx, sy, sc] of spireSpecs) {
    addThronePart(new THREE.ConeGeometry(0.36, 2.6, 4), sx === 0 ? 1 : 2, sx, sy, -1.25, Math.PI * 0.25, sc);
  }

  // Columnas laterales del respaldo (Banda 1: Bronce)
  for (const side of [-1, 1]) {
    addThronePart(new THREE.CylinderGeometry(0.22, 0.26, 6.6, 8), 1, side * 2.12, 4.5, -1.08);
  }

  // Fusionar las piezas en 1 solo draw call + Light Baking vertical + Mesh Quantization
  const throneBatchedGeo = mergeBatchedGeometries(throneParts);
  bakeVerticalLightAO(throneBatchedGeo, 0.0, 9.6, 0.58, 1.04, 0xffffff);
  geos.push(throneBatchedGeo);

  const throneMesh = new THREE.Mesh(throneBatchedGeo, materials.gothicTrim);
  throneMesh.castShadow = true;
  throneMesh.receiveShadow = true;
  throneMesh.matrixAutoUpdate = false;
  throneMesh.updateMatrix();
  throneGroup.add(throneMesh);

  // Doble Halo de Eclipse detrás del Trono (disco negro de eclipse + corona carmesí + anillo solar bronce)
  const throneEclipseDisc = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.52, 32)), throneEclipseDiscMat);
  throneEclipseDisc.position.set(0, 5.75, -0.94);
  throneEclipseDisc.matrixAutoUpdate = false;
  throneEclipseDisc.updateMatrix();
  throneGroup.add(throneEclipseDisc);

  const throneBloodHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.48, 1.74, 40)), throneBloodHaloMat);
  throneBloodHalo.position.set(0, 5.75, -0.92);
  throneBloodHalo.matrixAutoUpdate = false;
  throneBloodHalo.updateMatrix();
  throneGroup.add(throneBloodHalo);

  const throneOuterHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.82, 2.04, 48)), throneOuterHaloMat);
  throneOuterHalo.position.set(0, 5.75, -0.90);
  throneOuterHalo.matrixAutoUpdate = false;
  throneOuterHalo.updateMatrix();
  throneGroup.add(throneOuterHalo);

  throneGroup.matrixAutoUpdate = false;
  throneGroup.updateMatrix();
  root.add(throneGroup);

  const dummy = new THREE.Object3D();
  const cullSphere = new THREE.Sphere();
  let frameCounter = 0;

  const update = (
    elapsed: number,
    centerX: number,
    centerZ: number,
    radius: number,
    frustum?: THREE.Frustum,
    perfTier = 2
  ) => {
    frameCounter++;
    root.position.set(centerX, 0, centerZ);
    platformGroup.scale.set(radius, 1, radius);

    skyUniforms.uTime.value = elapsed;
    vortexUniforms.uTime.value = elapsed;
    floorUniforms.uTime.value = elapsed;

    borderRingMat.opacity = 0.28 + Math.sin(elapsed * 3.2) * 0.1;

    // LOD temporal: en tiers bajos (< 2), actualizar matrices de entorno cada 2 frames
    const updateInstances = perfTier >= 2 || (frameCounter & 1) === 0;

    if (updateInstances) {
      // Ruinas flotantes lejanas (ocultando las que crucen el primer plano sur para no tapar la cámara)
      let visibleRocks = 0;
      for (let i = 0; i < ROCK_COUNT; i++) {
        const m = rockMeta[i];
        const ang = m.angle + elapsed * m.orbitSpeed;
        const lx = Math.cos(ang) * m.radius;
        const ly = m.baseY + Math.sin(elapsed * m.bobSpeed + m.phase) * m.bobAmp;
        const lz = Math.sin(ang) * m.radius;
        if (lz > 10.5 && Math.abs(lx) < 12.0 && ly > 0.5) continue;
        if (frustum) {
          cullSphere.center.set(centerX + lx, ly, centerZ + lz);
          cullSphere.radius = Math.max(m.scaleX, m.scaleY, m.scaleZ) * 1.35;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }
        dummy.position.set(lx, ly, lz);
        dummy.rotation.set(m.rotX + elapsed * m.spinX, m.rotY + elapsed * m.spinY, m.rotZ);
        dummy.scale.set(m.scaleX, m.scaleY, m.scaleZ);
        dummy.updateMatrix();
        rockIM.setMatrixAt(visibleRocks++, dummy.matrix);
      }
      rockIM.count = visibleRocks;
      rockIM.instanceMatrix.needsUpdate = true;

      // 8 Pilares-Obelisco del Solsticio con anillos astrolabios y llamas vivas en los braseros
      let visiblePillars = 0;
      for (let i = 0; i < PILLAR_COUNT; i++) {
        const m = pillarMeta[i];
        const pr = Math.max(radius + 0.55, m.radius);
        const mx = Math.cos(m.angle) * pr;
        const mz = Math.sin(m.angle) * pr;
        if (frustum) {
          cullSphere.center.set(centerX + mx, 3.2 * m.scale, centerZ + mz);
          cullSphere.radius = 4.6 * m.scale;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }
        dummy.position.set(mx, -0.15, mz);
        dummy.rotation.set(0, -m.angle + Math.PI * 0.5, 0);
        dummy.scale.set(m.scale, m.scale, m.scale);
        dummy.updateMatrix();
        pillarIM.setMatrixAt(visiblePillars, dummy.matrix);

        // Anillo astrolabio orbitando suavemente a media altura del pilar
        const ringY = (3.4 + Math.sin(elapsed * 1.7 + m.phase) * 0.35) * m.scale;
        dummy.position.set(mx, ringY, mz);
        dummy.rotation.set(0.22 * Math.sin(elapsed + m.phase), elapsed * 0.9 + m.phase, 0.18 * Math.cos(elapsed + m.phase));
        const rScale = m.scale * (0.96 + Math.sin(elapsed * 2.6 + m.phase) * 0.06);
        dummy.scale.set(rScale, rScale, rScale);
        dummy.updateMatrix();
        pillarRingIM.setMatrixAt(visiblePillars, dummy.matrix);

        // Llama viva del brasero
        const flameFlicker = 0.86 + Math.sin(elapsed * 13.5 + m.phase * 3.1) * 0.16 + Math.cos(elapsed * 21.0 + i) * 0.08;
        const flameY = 6.32 * m.scale;
        dummy.position.set(mx, flameY, mz);
        dummy.rotation.set(0, elapsed * 1.6 + m.phase, Math.sin(elapsed * 9.0 + m.phase) * 0.09);
        dummy.scale.set(m.scale * (0.9 + flameFlicker * 0.15), m.scale * flameFlicker, m.scale * (0.9 + flameFlicker * 0.15));
        dummy.updateMatrix();
        brazierFlameIM.setMatrixAt(visiblePillars, dummy.matrix);

        // Halo cálido del brasero orientado hacia la cámara isométrica
        dummy.position.set(mx, flameY + 0.15, mz);
        dummy.rotation.set(-0.68, 0, 0);
        const gScale = m.scale * (0.92 + flameFlicker * 0.18);
        dummy.scale.set(gScale, gScale, 1);
        dummy.updateMatrix();
        brazierGlowIM.setMatrixAt(visiblePillars, dummy.matrix);

        visiblePillars++;
      }
      pillarIM.count = visiblePillars;
      pillarRingIM.count = visiblePillars;
      brazierFlameIM.count = visiblePillars;
      brazierGlowIM.count = visiblePillars;
      pillarIM.instanceMatrix.needsUpdate = true;
      pillarRingIM.instanceMatrix.needsUpdate = true;
      brazierFlameIM.instanceMatrix.needsUpdate = true;
      brazierGlowIM.instanceMatrix.needsUpdate = true;

      // Brechas de ceniza y brasa en el horizonte lejano
      let visibleRifts = 0;
      for (let i = 0; i < RIFT_COUNT; i++) {
        const rm = riftMeta[i];
        const rx = Math.cos(rm.angle) * rm.radius;
        const ry = rm.baseY + Math.sin(elapsed * 1.3 + rm.phase) * 0.35;
        const rz = Math.sin(rm.angle) * rm.radius;
        if (frustum) {
          cullSphere.center.set(centerX + rx, ry, centerZ + rz);
          cullSphere.radius = 4.0 * rm.scaleY;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }
        const pulse = 0.8 + Math.sin(elapsed * 3.1 + rm.phase) * 0.2;
        dummy.position.set(rx, ry, rz);
        dummy.rotation.set(0, -rm.angle + Math.PI * 0.5, Math.sin(elapsed * 1.0 + rm.phase) * 0.1);
        dummy.scale.set(pulse, rm.scaleY * (0.9 + pulse * 0.12), 1);
        dummy.updateMatrix();
        riftIM.setMatrixAt(visibleRifts++, dummy.matrix);
      }
      riftIM.count = visibleRifts;
      riftIM.instanceMatrix.needsUpdate = true;
    }

    // Anillos astrolabios monumentales del Solsticio
    giantRingA.rotation.z = elapsed * 0.16;
    giantRingA.rotation.y = elapsed * 0.11;
    giantRingB.rotation.z = -elapsed * 0.13;
    giantRingB.rotation.x = -0.54 + Math.sin(elapsed * 0.35) * 0.1;

    // Descargas intermitentes en el horizonte
    for (let i = 0; i < lightningMats.length; i++) {
      const burst = Math.sin(elapsed * 6.5 + i * 2.9) * Math.sin(elapsed * 17.3 + i * 4.1);
      lightningMats[i].opacity = burst > 0.68 ? (burst - 0.68) * 1.9 : 0.0;
    }

    // Cenizas y brasas del Solsticio ascendiendo en espiral (LOD según tier)
    const activeSparks = perfTier >= 2 ? SPARK_COUNT : perfTier === 1 ? 72 : 40;
    sparkGeo.setDrawRange(0, activeSparks);
    const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeSparks; i++) {
      const sm = sparkMeta[i];
      const ang = sm.angle + elapsed * sm.swirl;
      const y = ((elapsed * sm.speedY + sm.phase * 2.0) % 13.5) - 1.5;
      const rad = sm.radius + Math.sin(elapsed * 1.3 + sm.phase) * 0.85;
      posAttr.setXYZ(i, Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    }
    posAttr.needsUpdate = true;
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
  };

  return { root, update, dispose };
}

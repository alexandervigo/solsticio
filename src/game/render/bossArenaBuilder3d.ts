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

const CHAOTIC_SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CHAOTIC_SKY_FRAG = /* glsl */ `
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
    float swirl = ang + d.y * 2.5 - uTime * 0.13;
    vec3 q = vec3(cos(swirl) * 2.3, d.y * 3.0 + uTime * 0.07, sin(swirl) * 2.3);

    float n1 = fbm3(q);
    float n2 = fbm2(q * 1.95 + vec3(n1 * 2.1, -uTime * 0.16, n1 * 1.5));
    float ridge = pow(1.0 - abs(n2 * 2.0 - 1.0), 3.4);

    // Paleta Solsticio sombría (Ash & Cinder — sin resplandor blanco cegador)
    vec3 voidBlack = vec3(0.014, 0.013, 0.018);
    vec3 ashCloud = vec3(0.068, 0.062, 0.058);
    vec3 solarGold = vec3(0.62, 0.4, 0.14);
    vec3 eclipseWhite = vec3(0.76, 0.72, 0.64);

    vec3 col = mix(voidBlack, ashCloud, smoothstep(0.24, 0.75, n1));
    col = mix(col, solarGold * 0.36, smoothstep(0.55, 0.92, n2) * 0.52);
    col += mix(solarGold, eclipseWhite, smoothstep(0.55, 0.95, ridge)) * ridge * 0.3 * (0.72 + 0.28 * sin(uTime * 2.0 + n1 * 6.0));

    // Sol Eclipsado monumental con corona controlada y legible
    vec3 sunDir = normalize(vec3(0.0, 0.38, -0.92));
    float sunDot = dot(d, sunDir);
    float sunAngle = acos(clamp(sunDot, -1.0, 1.0));
    float eclipseDisc = smoothstep(0.155, 0.142, sunAngle);
    float coronaRing = exp(-abs(sunAngle - 0.16) * 28.0) * 0.85;
    float outerFlare = exp(-abs(sunAngle - 0.18) * 7.5) * (0.22 + 0.18 * n2);
    col = mix(col, vec3(0.008, 0.008, 0.01), eclipseDisc);
    col += mix(solarGold, eclipseWhite, 0.35) * coronaRing;
    col += solarGold * outerFlare * 0.36;

    // Resplandor ámbar sobrio en el horizonte
    float horizon = exp(-abs(d.y + 0.05) * 5.4);
    col += mix(solarGold, eclipseWhite, 0.2) * horizon * (0.14 + 0.12 * n1);

    // Chispas de ceniza estelar sutiles
    float star = step(0.994, hash(floor(d * 140.0)));
    col += eclipseWhite * star * 0.65 * smoothstep(0.0, 0.5, d.y);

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

    float spiral1 = sin(a * 5.0 + r * 14.0 - uTime * 2.2);
    float spiral2 = cos(a * 3.0 - r * 9.0 + uTime * 1.45);
    float swirl = smoothstep(-0.2, 0.95, spiral1 * 0.6 + spiral2 * 0.4);

    float ringGlow = exp(-abs(r - 0.36) * 8.0) + exp(-abs(r - 0.64) * 6.0) * 0.6;
    float fade = smoothstep(1.0, 0.12, r);

    vec3 col = mix(vec3(0.04, 0.035, 0.03), vec3(0.78, 0.52, 0.16), swirl);
    col += vec3(0.96, 0.94, 0.88) * ringGlow * 0.65;

    float alpha = clamp((swirl * 0.5 + ringGlow * 0.45) * fade, 0.0, 0.9);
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

    // Borde fracturado irregular (isla rocosa quebrada flotando en el abismo)
    float jag = 0.96 + 0.045 * sin(ang * 11.0) * cos(ang * 5.0 + 1.2) + 0.025 * sin(ang * 19.0);
    if (r > jag) discard;

    // Piedra obsidiana oscura fracturada
    float nA = noise2(p * 9.0);
    float nB = noise2(p * 21.0 + vec2(3.1, -2.4));
    float stone = nA * 0.6 + nB * 0.4;

    // Grietas tectónicas afiladas y profundas (sin manchas pasteles)
    float f1 = abs(noise2(p * 7.5 + vec2(nA * 1.1, -nB * 1.1)) - 0.5);
    float f2 = abs(noise2(p * 14.0 - vec2(nB * 0.9, nA * 0.9)) - 0.5);
    float crackMain = smoothstep(0.026, 0.003, f1);
    float crackFine = smoothstep(0.018, 0.002, f2) * 0.65;
    float cracks = clamp(crackMain + crackFine, 0.0, 1.0);

    // Anillos rúnicos Darkus concéntricos y radios oscuros
    float ring1 = smoothstep(0.014, 0.003, abs(r - 0.91));
    float ring2 = smoothstep(0.011, 0.002, abs(r - 0.62));
    float ring3 = smoothstep(0.013, 0.003, abs(r - 0.28));
    float spokes = smoothstep(0.018, 0.002, abs(sin(ang * 4.0 + r * 2.4))) * smoothstep(0.26, 0.34, r) * smoothstep(0.92, 0.86, r);

    float pulse = 0.72 + 0.28 * sin(uTime * 3.1 - r * 7.5);
    float edgeGlow = smoothstep(jag - 0.14, jag, r);

    vec3 obsidian = mix(vec3(0.022, 0.022, 0.026), vec3(0.072, 0.068, 0.066), stone);
    vec3 solarGold = vec3(0.92, 0.64, 0.22);
    vec3 eclipseWhite = vec3(0.96, 0.94, 0.88);

    vec3 col = obsidian;
    col += mix(eclipseWhite, solarGold, smoothstep(0.2, 0.88, r)) * cracks * 1.15 * pulse;
    col += solarGold * (ring2 * 0.72 + spokes * 0.42);
    col += eclipseWhite * (ring1 * 1.05 + ring3 * 0.85) * pulse;
    col += solarGold * edgeGlow * 0.85;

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

interface MonolithMeta {
  angle: number;
  radius: number;
  baseY: number;
  tiltX: number;
  tiltZ: number;
  rotY: number;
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
 * Construye la Dimensión Caótica del Jefe Final (inspirada en el vacío Darkus / Doom Dimension):
 * - Cúpula celeste procedural de nebulosa púrpura/carmesí giratoria
 * - Plataforma circular fracturada de obsidiana con grietas luminosas flotando sobre un vórtice abisal
 * - 44 islotes y fragmentos rocosos flotantes en órbita (InstancedMesh)
 * - 14 monolitos góticos rotos e inclinados con anillos rúnicos (InstancedMesh)
 * - Anillos dimensionales gigantes inclinados, grietas de realidad y arcos de relámpago abisal
 * - 120 chispas/esporas del caos ascendiendo desde el abismo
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

  // 1. Cúpula del cielo caótico (swirling purple/crimson void nebula)
  const skyUniforms = { uTime: { value: 0 } };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: CHAOTIC_SKY_VERT,
      fragmentShader: CHAOTIC_SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(66, 28, 20)), skyMat);
  skyDome.frustumCulled = false;
  root.add(skyDome);

  // 2. Vórtice abisal girando debajo de la plataforma flotante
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
  vortexMesh.position.y = -3.4;
  vortexMesh.frustumCulled = false;
  root.add(vortexMesh);

  // 3. Plataforma de combate fracturada (se escala al radio de la arena)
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

  // Borde grueso de piedra obsidiana suspendida
  const rimCrustGeo = trackGeo(new THREE.CylinderGeometry(1.03, 0.88, 1.85, 24, 1));
  const rimCrust = new THREE.Mesh(rimCrustGeo, materials.obsidian);
  rimCrust.position.y = -0.94;
  platformGroup.add(rimCrust);

  // Corona solar rota alrededor del borde de la plataforma
  const borderRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6d38b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const borderRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.975, 1.015, 64)), borderRingMat);
  borderRing.rotation.x = -Math.PI * 0.5;
  borderRing.position.y = 0.05;
  platformGroup.add(borderRing);

  // 4. 44 Islas y rocas fracturadas flotando en el caos (InstancedMesh)
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.0, 0));
  const rockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1d22,
      roughness: 0.74,
      metalness: 0.28,
      emissive: 0x1c1408,
      emissiveIntensity: 0.25,
      flatShading: true,
    })
  );
  const ROCK_COUNT = 44;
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
      orbitSpeed: (0.05 + randB * 0.11) * (i % 2 === 0 ? 1 : -1),
      radius: 13.6 + randA * 14.5,
      baseY: -2.2 + randB * 11.5,
      bobAmp: 0.45 + randC * 0.95,
      bobSpeed: 0.8 + randA * 1.4,
      phase: randC * Math.PI * 2,
      rotX: randA * Math.PI,
      rotY: randB * Math.PI,
      rotZ: randC * Math.PI,
      spinX: (randA - 0.5) * 0.45,
      spinY: (randB - 0.5) * 0.55,
      scaleX: 0.8 + randA * 2.4,
      scaleY: 0.55 + randB * 1.7,
      scaleZ: 0.8 + randC * 2.1,
    });
  }

  // 5. 14 Monolitos góticos quebrados e inclinados con anillos luminosos (InstancedMesh)
  const MONOLITH_COUNT = 14;
  const monolithGeo = trackGeo(new THREE.CylinderGeometry(0.45, 0.92, 9.2, 6));
  const monolithMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222126,
      roughness: 0.56,
      metalness: 0.38,
      emissive: 0x1f1709,
      emissiveIntensity: 0.26,
      flatShading: true,
    })
  );
  const monolithIM = new THREE.InstancedMesh(monolithGeo, monolithMat, MONOLITH_COUNT);
  monolithIM.frustumCulled = false;
  root.add(monolithIM);

  const monolithRingGeo = trackGeo(new THREE.TorusGeometry(1.15, 0.08, 6, 18));
  monolithRingGeo.rotateX(Math.PI * 0.5);
  const monolithRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6d38b,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const monolithRingIM = new THREE.InstancedMesh(monolithRingGeo, monolithRingMat, MONOLITH_COUNT);
  monolithRingIM.frustumCulled = false;
  root.add(monolithRingIM);

  const monolithMeta: MonolithMeta[] = [];
  for (let i = 0; i < MONOLITH_COUNT; i++) {
    const a = (i / MONOLITH_COUNT) * Math.PI * 2 + (i % 2) * 0.14;
    const s = Math.sin(i * 91.7) * 43758.5453;
    const r = s - Math.floor(s);
    monolithMeta.push({
      angle: a,
      radius: 14.4 + (i % 3) * 2.4 + r * 1.4,
      baseY: 1.8 + (i % 4) * 1.2,
      tiltX: ((i % 2 === 0 ? 1 : -1) * (0.22 + r * 0.42)),
      tiltZ: ((i % 3 === 0 ? 1 : -1) * (0.18 + r * 0.38)),
      rotY: a + r * 1.2,
      scale: 0.78 + r * 0.68,
      phase: i * 0.83,
    });
  }

  // 6. Anillos astrolabios dimensionales gigantes inclinados girando en el cielo (Oro Solar & Blanco Eclipse)
  const ringMatViolet = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6d38b,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ringMatCrimson = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf5f2eb,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const giantRingA = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(20.5, 0.22, 8, 48)), ringMatViolet);
  giantRingA.position.y = 5.5;
  giantRingA.rotation.set(0.62, 0.3, 0.45);

  const giantRingB = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(25.5, 0.18, 8, 48)), ringMatCrimson);
  giantRingB.position.y = 7.2;
  giantRingB.rotation.set(-0.54, 0.8, -0.38);

  root.add(giantRingA, giantRingB);

  // 7. 8 Grietas dimensionales verticales (energía púrpura-carmesí) en el perímetro
  const RIFT_COUNT = 8;
  const riftGeo = trackGeo(new THREE.PlaneGeometry(1.9, 6.2));
  const riftMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xf6d38b,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const riftIM = new THREE.InstancedMesh(riftGeo, riftMat, RIFT_COUNT);
  riftIM.frustumCulled = false;
  root.add(riftIM);

  const riftMeta: RiftMeta[] = [];
  for (let i = 0; i < RIFT_COUNT; i++) {
    riftMeta.push({
      angle: (i / RIFT_COUNT) * Math.PI * 2 + 0.25,
      radius: 15.2 + (i % 2) * 3.8,
      baseY: 3.6 + (i % 3) * 1.3,
      scaleY: 0.85 + (i % 3) * 0.35,
      phase: i * 1.17,
    });
  }

  // 8. 6 Relámpagos abisales quebrados entre el cielo y los monolitos
  const lightningGroup = new THREE.Group();
  const lightningMats: THREE.LineBasicMaterial[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const rBase = 16.5 + (i % 2) * 3.5;
    const pts: THREE.Vector3[] = [];
    const segs = 7;
    for (let s = 0; s <= segs; s++) {
      const f = s / segs;
      const jitterX = s === 0 || s === segs ? 0 : Math.sin(i * 7 + s * 5.3) * 1.35;
      const jitterZ = s === 0 || s === segs ? 0 : Math.cos(i * 11 + s * 4.1) * 1.35;
      pts.push(
        new THREE.Vector3(
          Math.cos(a) * rBase + jitterX,
          -1.5 + f * 15.5,
          Math.sin(a) * rBase + jitterZ
        )
      );
    }
    const lGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
    const lMat = trackMat(
      new THREE.LineBasicMaterial({
        color: i % 2 === 0 ? 0xf6d38b : 0xf5f2eb,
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

  // 9. 120 Esporas / chispas del caos ascendiendo alrededor de la arena
  const SPARK_COUNT = 120;
  const sparkPos = new Float32Array(SPARK_COUNT * 3);
  const sparkMeta: Array<{ angle: number; radius: number; speedY: number; swirl: number; phase: number }> = [];
  for (let i = 0; i < SPARK_COUNT; i++) {
    const a = (i / SPARK_COUNT) * Math.PI * 2;
    const r = 6 + (i % 15) * 1.35;
    const y = (i % 12) * 0.9;
    sparkPos[i * 3] = Math.cos(a) * r;
    sparkPos[i * 3 + 1] = y;
    sparkPos[i * 3 + 2] = Math.sin(a) * r;
    sparkMeta.push({
      angle: a,
      radius: r,
      speedY: 1.1 + (i % 7) * 0.28,
      swirl: 0.25 + (i % 5) * 0.09,
      phase: i * 0.73,
    });
  }
  const sparkGeo = trackGeo(new THREE.BufferGeometry());
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = trackMat(
    new THREE.PointsMaterial({
      color: 0xf6d38b,
      size: 0.24,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const chaosSparks = new THREE.Points(sparkGeo, sparkMat);
  chaosSparks.frustumCulled = false;
  root.add(chaosSparks);

  // =========================================================================
  // TRONO COLOSAL DEL ARCONTE DEL SOLSTICIO (Draw Call Batching + Trim Sheet + Light Baking)
  // 19 mallas sólidas fusionadas en 1 sola geometría cuantizada con Trim Sheet PBR y AO horneado
  // =========================================================================
  const throneGroup = new THREE.Group();
  throneGroup.position.set(0, 0, -4.55);

  const throneGlowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf6d38b,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    })
  );

  const throneParts: THREE.BufferGeometry[] = [];
  const bakeMatrix = new THREE.Matrix4();
  const bakePos = new THREE.Vector3();
  const bakeQuat = new THREE.Quaternion();
  const bakeEuler = new THREE.Euler();
  const bakeScale = new THREE.Vector3();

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

  // Fusionar las 19 piezas en 1 solo draw call + Light Baking vertical + Mesh Quantization
  const throneBatchedGeo = mergeBatchedGeometries(throneParts);
  bakeVerticalLightAO(throneBatchedGeo, 0.0, 9.6, 0.58, 1.04, 0xffffff);
  geos.push(throneBatchedGeo);

  const throneMesh = new THREE.Mesh(throneBatchedGeo, materials.gothicTrim);
  throneMesh.castShadow = true;
  throneMesh.receiveShadow = true;
  throneMesh.matrixAutoUpdate = false;
  throneMesh.updateMatrix();
  throneGroup.add(throneMesh);

  const throneHalo = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.75, 1.98, 40)), throneGlowMat);
  throneHalo.position.set(0, 5.75, -0.92);
  throneHalo.matrixAutoUpdate = false;
  throneHalo.updateMatrix();
  throneGroup.add(throneHalo);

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

    borderRingMat.opacity = 0.58 + Math.sin(elapsed * 4.2) * 0.18;

    // LOD temporal: en tiers bajos (< 2), actualizar matrices de entorno cada 2 frames
    const updateInstances = perfTier >= 2 || (frameCounter & 1) === 0;

    if (updateInstances) {
      // Rocas e islas flotantes con Frustum Culling por instancia (cero draw para rocas fuera de cámara)
      let visibleRocks = 0;
      for (let i = 0; i < ROCK_COUNT; i++) {
        const m = rockMeta[i];
        const ang = m.angle + elapsed * m.orbitSpeed;
        const lx = Math.cos(ang) * m.radius;
        const ly = m.baseY + Math.sin(elapsed * m.bobSpeed + m.phase) * m.bobAmp;
        const lz = Math.sin(ang) * m.radius;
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

      // Monolitos inclinados + anillos rúnicos con Frustum Culling por instancia
      let visibleMonoliths = 0;
      for (let i = 0; i < MONOLITH_COUNT; i++) {
        const m = monolithMeta[i];
        const y = m.baseY + Math.sin(elapsed * 1.15 + m.phase) * 0.65;
        const mx = Math.cos(m.angle) * m.radius;
        const mz = Math.sin(m.angle) * m.radius;
        if (frustum) {
          cullSphere.center.set(centerX + mx, y, centerZ + mz);
          cullSphere.radius = 5.4 * m.scale;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }
        dummy.position.set(mx, y, mz);
        dummy.rotation.set(m.tiltX, m.rotY, m.tiltZ);
        dummy.scale.set(m.scale, m.scale, m.scale);
        dummy.updateMatrix();
        monolithIM.setMatrixAt(visibleMonoliths, dummy.matrix);

        dummy.position.set(mx, y + Math.sin(elapsed * 2.2 + m.phase) * 0.9, mz);
        dummy.rotation.set(m.tiltX * 0.7, elapsed * 1.4 + m.phase, m.tiltZ * 0.7);
        const rScale = m.scale * (1.0 + Math.sin(elapsed * 3.1 + m.phase) * 0.1);
        dummy.scale.set(rScale, rScale, rScale);
        dummy.updateMatrix();
        monolithRingIM.setMatrixAt(visibleMonoliths, dummy.matrix);
        visibleMonoliths++;
      }
      monolithIM.count = visibleMonoliths;
      monolithRingIM.count = visibleMonoliths;
      monolithIM.instanceMatrix.needsUpdate = true;
      monolithRingIM.instanceMatrix.needsUpdate = true;

      // Grietas de realidad con Frustum Culling por instancia
      let visibleRifts = 0;
      for (let i = 0; i < RIFT_COUNT; i++) {
        const rm = riftMeta[i];
        const rx = Math.cos(rm.angle) * rm.radius;
        const ry = rm.baseY + Math.sin(elapsed * 1.5 + rm.phase) * 0.4;
        const rz = Math.sin(rm.angle) * rm.radius;
        if (frustum) {
          cullSphere.center.set(centerX + rx, ry, centerZ + rz);
          cullSphere.radius = 4.0 * rm.scaleY;
          if (!frustum.intersectsSphere(cullSphere)) continue;
        }
        const pulse = 0.8 + Math.sin(elapsed * 3.8 + rm.phase) * 0.25;
        dummy.position.set(rx, ry, rz);
        dummy.rotation.set(0, -rm.angle + Math.PI * 0.5, Math.sin(elapsed * 1.2 + rm.phase) * 0.12);
        dummy.scale.set(pulse, rm.scaleY * (0.9 + pulse * 0.15), 1);
        dummy.updateMatrix();
        riftIM.setMatrixAt(visibleRifts++, dummy.matrix);
      }
      riftIM.count = visibleRifts;
      riftIM.instanceMatrix.needsUpdate = true;
    }

    // Anillos dimensionales gigantes
    giantRingA.rotation.z = elapsed * 0.22;
    giantRingA.rotation.y = elapsed * 0.14;
    giantRingB.rotation.z = -elapsed * 0.18;
    giantRingB.rotation.x = -0.54 + Math.sin(elapsed * 0.4) * 0.12;

    // Relámpagos abisales intermitentes
    for (let i = 0; i < lightningMats.length; i++) {
      const burst = Math.sin(elapsed * 7.3 + i * 2.9) * Math.sin(elapsed * 19.7 + i * 4.1);
      lightningMats[i].opacity = burst > 0.62 ? (burst - 0.62) * 2.5 : 0.0;
    }

    // Chispas del caos ascendiendo en espiral (LOD de cantidad según tier de rendimiento)
    const activeSparks = perfTier >= 2 ? SPARK_COUNT : perfTier === 1 ? 72 : 40;
    sparkGeo.setDrawRange(0, activeSparks);
    const posAttr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < activeSparks; i++) {
      const sm = sparkMeta[i];
      const ang = sm.angle + elapsed * sm.swirl;
      const y = ((elapsed * sm.speedY + sm.phase * 2.0) % 13.5) - 1.5;
      const rad = sm.radius + Math.sin(elapsed * 1.4 + sm.phase) * 0.9;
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

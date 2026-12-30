import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import {
  buildLoftedAnatomy,
  buildOrganicCapeAO,
  buildPleatedSkirt,
  buildTaperedHorn,
  buildTatteredRibbon,
  normalizePlanarUVs,
} from '../sculptPrimitives3d';
import { createHeroRoot } from './heroRigShared';
import { buildJayceAthenianSpear, createJaggedArc } from './jayceSpear3d';

/**
 * JAYCE — Soberano del Relámpago (Rework AAA — Estándar Solsticio 3D Character Craft).
 * - Cero z-fighting en pecho (túnica interior + banda diagonal drapeada con holgura explícita + cuello).
 * - Cabeza esculpida con mandíbula, ceño, puente nasal, cuencas oscuras, ojos eléctricos y melena ceniza anti-bloom.
 * - Anatomía lofted en torso, bíceps, antebrazos, muslos y pantorrillas (cero cilindros rígidos ni botas caja).
 * - Tela con weave normalMap/roughnessMap + AO horneado + cintas rasgadas al viento.
 * - Arcos eléctricos prealocados envolviendo brazos, piernas, torso y lanza para Ascensión Voltaica / Dash / Excelsior.
 */
export function buildJayceRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.96);

  // Materiales PBR nuevos exclusivos de Jayce (tela ateniense con greca de bronce + lino desgastado + acero cepillado)
  const chlamysMat = m.athenianCloth.clone();
  chlamysMat.color.setHex(0xe8ecf4); // Respeta el mapa PBR azul-obsidiana + meandro de bronce
  chlamysMat.roughness = 0.94;
  chlamysMat.metalness = 0.05;
  chlamysMat.side = THREE.DoubleSide;
  chlamysMat.vertexColors = true;

  const chlamysSolidMat = m.ashCloth.clone();
  chlamysSolidMat.color.setHex(0x1f2638);
  chlamysSolidMat.roughness = 0.92;
  chlamysSolidMat.metalness = 0.04;
  chlamysSolidMat.side = THREE.DoubleSide;

  const linenMat = m.weatheredLinen.clone();
  linenMat.color.setHex(0xe4ddd2); // Lino ceniza con trama PBR y anti-blowout
  linenMat.roughness = 0.95;
  linenMat.metalness = 0.02;
  linenMat.side = THREE.DoubleSide;
  linenMat.vertexColors = true;

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xb8937c,
    roughness: 0.72,
    metalness: 0.03,
    vertexColors: true,
  });

  const skinSmoothMat = new THREE.MeshStandardMaterial({
    color: 0xb8937c,
    roughness: 0.72,
    metalness: 0.03,
  });

  const hairMainMat = new THREE.MeshStandardMaterial({
    color: 0x9aa3b2, // Plata ceniza con volumen (anti-bloom)
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const hairShadowMat = new THREE.MeshStandardMaterial({
    color: 0x697283,
    roughness: 0.76,
    metalness: 0.06,
    side: THREE.DoubleSide,
    vertexColors: true,
  });

  const hairSolidMat = new THREE.MeshStandardMaterial({
    color: 0x7c8596,
    roughness: 0.68,
    metalness: 0.07,
  });

  const darkArmorMat = m.steelDark.clone();
  darkArmorMat.color.setHex(0x4b5163); // Acero pavonado legible en catedral oscura
  darkArmorMat.roughness = 0.34;
  darkArmorMat.metalness = 0.68;

  const bronzeMat = m.bronze.clone();
  bronzeMat.color.setHex(0xc4984e);
  bronzeMat.roughness = 0.32;
  bronzeMat.metalness = 0.7;

  const eyeSocketMat = new THREE.MeshStandardMaterial({
    color: 0x1a1922,
    roughness: 0.9,
    metalness: 0.02,
  });

  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0x8cd2ff,
    emissive: 0x3b95e8,
    emissiveIntensity: 1.35,
    roughness: 0.14,
    metalness: 0.1,
  });

  const voltCoreMat = new THREE.MeshStandardMaterial({
    color: 0xbfe8ff,
    emissive: 0x4ca4f0,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.12,
  });

  const bladeAuraMat = new THREE.MeshStandardMaterial({
    color: 0xa8e0ff,
    emissive: 0x4ea8ff,
    emissiveIntensity: 1.65,
    roughness: 0.1,
    metalness: 0.08,
    transparent: true,
    opacity: 0.85,
  });

  owned.push(
    chlamysMat,
    chlamysSolidMat,
    linenMat,
    skinMat,
    skinSmoothMat,
    hairMainMat,
    hairShadowMat,
    hairSolidMat,
    darkArmorMat,
    bronzeMat,
    eyeSocketMat,
    eyeGlowMat,
    voltCoreMat,
    bladeAuraMat
  );

  const voltAuraNodes: THREE.Object3D[] = [];

  // ==========================================================================
  // 1. TORSO ATLÉTICO SÓLIDO (HOMBRO A HOMBRO SIN HUECOS) + CLÁMIDE ESCULPIDA
  // ==========================================================================
  const torso = makePivot(0, 0.94, 0);
  body.add(torso);

  // Túnica interior de lino ceniza con volumen atlético ancho (conecta directo con los hombros en ±0.34)
  const tunicTorso = buildLoftedAnatomy(
    [
      { y: -0.02, rx: 0.23, rz: 0.16, ao: 0.65 },
      { y: 0.12, rx: 0.235, rz: 0.165, ao: 0.8 },
      { y: 0.28, rx: 0.3, rz: 0.195, chestPinch: 0.08, ao: 0.96 },
      { y: 0.44, rx: 0.35, rz: 0.21, chestPinch: 0.09, ao: 1.04 },
      { y: 0.54, rx: 0.24, rz: 0.16, ao: 0.88 },
    ],
    24,
    linenMat
  );
  torso.add(tunicTorso);

  // Hombros/deltoides esculpidos que cierran por completo la unión torso-brazo (0 huecos)
  const rightDeltoid = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), skinSmoothMat);
  rightDeltoid.scale.set(1.05, 0.92, 0.95);
  rightDeltoid.position.set(0.32, 0.44, 0.0);
  torso.add(rightDeltoid);

  // Clámide ateniense sobre el hombro izquierdo y espalda (sin intersecar la túnica frontal -> 0 z-fighting)
  const chlamysHalf = buildPleatedSkirt({
    rTop: 0.255,
    rBot: 0.275,
    length: 0.5,
    radialSegs: 20,
    heightSegs: 8,
    pleats: 6,
    pleatDepth: 0.014,
    thetaStart: Math.PI * 0.68,
    thetaLength: Math.PI * 1.18,
    tatterAmp: 0.0,
    mat: chlamysMat,
  });
  chlamysHalf.scale.set(1.36, 1.0, 0.88);
  chlamysHalf.position.set(0, 0.51, 0);
  torso.add(chlamysHalf);

  // Pliegue diagonal esculpido en relieve cruzando desde el broche solar hasta la cintura derecha
  const diagonalFold = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.22, 0.48, 0.205),
        new THREE.Vector3(-0.04, 0.34, 0.235),
        new THREE.Vector3(0.14, 0.18, 0.215),
        new THREE.Vector3(0.24, 0.05, 0.14),
      ]),
      14,
      0.048,
      10,
      false
    ),
    chlamysSolidMat
  );
  torso.add(diagonalFold);

  // Broche solar ateniense de bronce sobre el hombro izquierdo
  const broochGroup = new THREE.Group();
  broochGroup.position.set(-0.22, 0.47, 0.215);
  broochGroup.rotation.set(Math.PI * 0.42, 0.22, -0.18);
  torso.add(broochGroup);
  const broochRing = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 16), bronzeMat);
  const broochDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.016, 12), darkArmorMat);
  broochDisc.rotation.x = Math.PI * 0.5;
  const broochGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), voltCoreMat);
  broochGem.position.z = 0.014;
  broochGroup.add(broochRing, broochDisc, broochGem);

  // Cinturón ateniense multicapa con hebilla solar octogonal y cadena lateral
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.255, 0.11, 22), m.leatherDark);
  belt.scale.set(1.06, 1, 0.78);
  belt.position.y = 0.02;
  torso.add(belt);
  for (const by of [-0.035, 0.075]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.248, 0.011, 8, 24), bronzeMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.scale.set(1.06, 0.78, 1);
    rim.position.y = by;
    torso.add(rim);
  }
  const buckle = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.028, 8), bronzeMat);
  buckle.rotation.x = Math.PI * 0.5;
  buckle.position.set(0, 0.02, 0.2);
  torso.add(buckle);
  const buckleStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), bronzeMat);
  buckleStar.scale.set(1.2, 1.2, 0.4);
  buckleStar.position.set(0, 0.02, 0.215);
  torso.add(buckleStar);

  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.01, 0.2),
    new THREE.Vector3(-0.15, -0.095, 0.195),
    new THREE.Vector3(-0.24, -0.01, 0.13),
  ]);
  torso.add(new THREE.Mesh(new THREE.TubeGeometry(chainCurve, 12, 0.01, 6, false), bronzeMat));
  const beltRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 12), bronzeMat);
  beltRing.position.set(-0.16, -0.11, 0.195);
  torso.add(beltRing);

  // ==========================================================================
  // 2. HOMBRERA ATENIENSE ESCALONADA ASIMÉTRICA (Hombro Izquierdo)
  // ==========================================================================
  const pauldronGroup = new THREE.Group();
  pauldronGroup.position.set(-0.33, 0.46, 0.0);
  pauldronGroup.rotation.z = 0.28;
  torso.add(pauldronGroup);

  for (let tier = 0; tier < 3; tier++) {
    const r = 0.155 - tier * 0.012;
    const plate = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
      darkArmorMat
    );
    plate.position.set(-tier * 0.02, -tier * 0.052, 0);
    plate.scale.set(1.14, 0.72, 1.06);
    pauldronGroup.add(plate);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.011, 8, 22), bronzeMat);
    trim.rotation.x = Math.PI * 0.5;
    trim.position.set(-tier * 0.02, -tier * 0.052 - 0.008, 0);
    trim.scale.set(1.14, 1.06, 1);
    pauldronGroup.add(trim);
  }

  // ==========================================================================
  // 3. QUITÓN PLISADO + CINTAS RASGADAS + CLÁMIDE TRASERA
  // ==========================================================================
  const chitonOuter = buildPleatedSkirt({
    rTop: 0.225,
    rBot: 0.48,
    length: 0.68,
    radialSegs: 32,
    heightSegs: 14,
    pleats: 12,
    pleatDepth: 0.044,
    thetaStart: 0.28,
    thetaLength: Math.PI * 2 - 0.56,
    tatterAmp: 0.068,
    mat: chlamysMat,
  });
  chitonOuter.position.y = -0.02;
  torso.add(chitonOuter);

  const chitonInner = buildPleatedSkirt({
    rTop: 0.2,
    rBot: 0.36,
    length: 0.54,
    radialSegs: 22,
    heightSegs: 10,
    pleats: 8,
    pleatDepth: 0.028,
    tatterAmp: 0.04,
    mat: linenMat,
  });
  chitonInner.position.y = -0.03;
  chitonInner.rotation.y = 0.18;
  torso.add(chitonInner);

  // 2 cintas rasgadas cayendo desde el cinturón para romper la silueta frontal/lateral
  const hipRibbonL = buildTatteredRibbon(
    [
      new THREE.Vector3(-0.18, -0.02, 0.16),
      new THREE.Vector3(-0.24, -0.26, 0.2),
      new THREE.Vector3(-0.3, -0.56, 0.16),
    ],
    0.1,
    0.045,
    chlamysMat,
    12
  );
  const hipRibbonR = buildTatteredRibbon(
    [
      new THREE.Vector3(0.17, -0.02, 0.15),
      new THREE.Vector3(0.24, -0.28, 0.18),
      new THREE.Vector3(0.32, -0.62, 0.12),
    ],
    0.09,
    0.035,
    linenMat,
    12
  );
  torso.add(hipRibbonL, hipRibbonR);

  // Capa / Clámide larga rasgada con ondulación dinámica de tela por vértice (0 GC)
  const cape = makePivot(0, 0.51, -0.15);
  torso.add(cape);
  const capeMesh = buildOrganicCapeAO({
    widthTop: 0.44,
    widthBot: 0.96,
    length: 1.32,
    segX: 16,
    segY: 16,
    mat: chlamysMat,
  });
  cape.add(capeMesh);
  const capeGeo = capeMesh.geometry;
  const capeBasePos = new Float32Array((capeGeo.getAttribute('position') as THREE.BufferAttribute).array);

  // Micro-rayos irregulares saltando por hombros/pecho (NO espirales)
  const torsoArc1 = createJaggedArc(
    new THREE.Vector3(-0.34, 0.46, 0.08),
    new THREE.Vector3(0.06, 0.24, 0.24),
    6,
    0.055,
    0.011,
    bladeAuraMat,
    0.7
  );
  const torsoArc2 = createJaggedArc(
    new THREE.Vector3(0.32, 0.42, 0.05),
    new THREE.Vector3(-0.12, 0.12, -0.22),
    6,
    0.055,
    0.01,
    bladeAuraMat,
    2.4
  );
  torsoArc1.visible = false;
  torsoArc2.visible = false;
  torso.add(torsoArc1, torsoArc2);
  voltAuraNodes.push(torsoArc1, torsoArc2);

  // ==========================================================================
  // 4. CABEZA ESCULPIDA Y PEINADO COMPLETO DE ALTA CALIDAD (CERO CALVA CIRCULAR)
  // ==========================================================================
  const head = makePivot(0, 0.58, 0.01);
  torso.add(head);

  const neck = buildLoftedAnatomy(
    [
      { y: -0.02, rx: 0.084, rz: 0.086, ao: 0.72 },
      { y: 0.06, rx: 0.07, rz: 0.074, ao: 0.88 },
      { y: 0.12, rx: 0.076, rz: 0.078, ao: 0.8 },
    ],
    14,
    skinMat
  );
  head.add(neck);

  // Cabeza anatómica lofted con mandíbula definida
  const faceHead = buildLoftedAnatomy(
    [
      { y: 0.072, rx: 0.044, rz: 0.062, zOffset: 0.024, ao: 0.72 },
      { y: 0.112, rx: 0.088, rz: 0.104, zOffset: 0.018, ao: 0.88 },
      { y: 0.172, rx: 0.114, rz: 0.124, zOffset: 0.008, ao: 0.98 },
      { y: 0.224, rx: 0.12, rz: 0.13, zOffset: 0.002, ao: 1.0 },
      { y: 0.282, rx: 0.11, rz: 0.122, zOffset: -0.008, ao: 0.92 },
      { y: 0.315, rx: 0.05, rz: 0.06, zOffset: -0.012, ao: 0.85 },
    ],
    18,
    skinMat
  );
  head.add(faceHead);

  // Puente nasal esculpido, labios sutiles, cejas arqueadas con determinación y ojos azul zafiro
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.054, 5), skinSmoothMat);
  nose.scale.set(0.85, 1.0, 0.95);
  nose.rotation.x = 0.22;
  nose.position.set(0, 0.172, 0.128);
  head.add(nose);

  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x8f665a,
    roughness: 0.65,
    metalness: 0.02,
  });
  owned.push(lipMat);
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.024, 4, 8), lipMat);
  mouth.rotation.z = Math.PI * 0.5;
  mouth.scale.set(1, 1, 0.65);
  mouth.position.set(0, 0.126, 0.114);
  head.add(mouth);

  for (const sx of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.036, 4, 8), hairSolidMat);
    brow.rotation.z = Math.PI * 0.5 + sx * -0.16; // Ceño determinado y altivo
    brow.position.set(sx * 0.041, 0.214, 0.12);
    head.add(brow);

    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeSocketMat);
    socket.scale.set(1.22, 0.54, 0.52);
    socket.position.set(sx * 0.041, 0.193, 0.115);
    head.add(socket);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeGlowMat);
    eye.scale.set(1.36, 0.44, 0.58);
    eye.position.set(sx * 0.041, 0.193, 0.124);
    head.add(eye);
  }

  // PEINADO VOLUMÉTRICO EN 3 CAPAS (26 mechones planos superpuestos cubriendo 100% coronilla, frente, sienes y nuca)
  const hair = makePivot(0, 0.225, -0.008);
  head.add(hair);

  // Volumen interior esculpido en plata ceniza uniforme (sin manchas oscuras sobresaliendo arriba)
  const hairVolume = buildLoftedAnatomy(
    [
      { y: -0.11, rx: 0.124, rz: 0.112, zOffset: -0.055, ao: 0.62 },
      { y: -0.03, rx: 0.146, rz: 0.138, zOffset: -0.022, ao: 0.82 },
      { y: 0.045, rx: 0.154, rz: 0.152, zOffset: -0.012, ao: 0.96 },
      { y: 0.105, rx: 0.132, rz: 0.136, zOffset: -0.006, ao: 1.02 },
      { y: 0.142, rx: 0.068, rz: 0.078, zOffset: -0.004, ao: 0.96 },
    ],
    20,
    hairMainMat
  );
  hair.add(hairVolume);

  // Helper de mechón plano esculpido con caída natural desde la raya/coronilla
  const addHairStrand = (
    pts: [number, number, number][],
    wStart: number,
    wEnd: number,
    light: boolean
  ) => {
    const strand = buildTatteredRibbon(
      pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      wStart,
      wEnd,
      light ? hairMainMat : hairShadowMat,
      8
    );
    hair.add(strand);
  };

  // CAPA 1 — Flequillo partido en cortina sobre la frente y pómulos (como en jayce.webp)
  addHairStrand([[-0.03, 0.135, 0.04], [-0.07, 0.09, 0.135], [-0.11, -0.01, 0.155]], 0.072, 0.012, true);
  addHairStrand([[-0.02, 0.14, 0.05], [-0.035, 0.095, 0.15], [-0.045, 0.005, 0.162]], 0.062, 0.01, true);
  addHairStrand([[0.015, 0.14, 0.05], [0.05, 0.095, 0.148], [0.075, -0.005, 0.158]], 0.068, 0.012, true);
  addHairStrand([[0.03, 0.132, 0.03], [0.1, 0.075, 0.132], [0.135, -0.035, 0.138]], 0.074, 0.012, true);
  addHairStrand([[-0.05, 0.125, 0.02], [-0.125, 0.055, 0.105], [-0.15, -0.065, 0.11]], 0.078, 0.014, false);
  addHairStrand([[0.05, 0.125, 0.02], [0.13, 0.055, 0.105], [0.152, -0.065, 0.105]], 0.078, 0.014, false);

  // CAPA 2 — Coronilla y parte superior (cohesiva en plata ceniza, sin picos oscuros)
  const crownAngles = [-2.6, -2.1, -1.55, -1.0, -0.45, 0.15, 0.75, 1.35, 1.95, 2.55];
  for (let i = 0; i < crownAngles.length; i++) {
    const a = crownAngles[i];
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lift = i % 2 === 0 ? 0.018 : 0.008;
    addHairStrand(
      [
        [-0.015 + sa * 0.015, 0.146 + lift, -0.01 + ca * 0.015],
        [sa * 0.128, 0.122 + lift, ca * 0.13],
        [sa * 0.175, 0.01 - (i % 3) * 0.022, ca * 0.175],
      ],
      0.09,
      0.018,
      true
    );
  }

  // CAPA 3 — Laterales y nuca escalonada en cascada hacia atrás
  const backAngles = [-2.85, -2.4, -1.9, -1.35, 1.35, 1.9, 2.4, 2.85, Math.PI];
  for (let i = 0; i < backAngles.length; i++) {
    const a = backAngles[i];
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    addHairStrand(
      [
        [sa * 0.09, 0.075, ca * 0.095],
        [sa * 0.152, -0.02, ca * 0.155],
        [sa * 0.178, -0.145 - (i % 2) * 0.025, ca * 0.182],
      ],
      0.082,
      0.018,
      i % 2 === 1
    );
  }

  // 4 mechones despeinados suaves (sin puntas negras)
  for (const [sx, sz, tx, ty, tz] of [
    [-0.05, 0.02, -0.15, 0.14, -0.08],
    [0.05, 0.01, 0.15, 0.135, -0.09],
    [0.0, -0.02, 0.02, 0.15, -0.16],
    [-0.02, 0.04, -0.08, 0.145, 0.1],
  ]) {
    const tuft = buildTaperedHorn(
      [
        new THREE.Vector3(sx, 0.125, sz),
        new THREE.Vector3((sx + tx) * 0.5, 0.15, (sz + tz) * 0.5),
        new THREE.Vector3(tx, ty, tz),
      ],
      0.032,
      hairSolidMat,
      8,
      6
    );
    hair.add(tuft);
  }

  // Ornamentos por skin
  if (ornament === 'laurel_crown') {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.013, 8, 24, Math.PI * 1.65), bronzeMat);
    crown.rotation.x = Math.PI * 0.48;
    crown.rotation.z = -Math.PI * 0.32;
    crown.position.set(0, 0.015, 0.01);
    hair.add(crown);
  } else if (ornament === 'storm_halo') {
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.013, 8, 32), voltCoreMat);
    halo.position.set(0, 0.48, -0.22);
    torso.add(halo);
  }

  // ==========================================================================
  // 5. PIERNAS ESCULPIDAS, GREBAS ATENIENSES Y SABATONES CURVOS
  // ==========================================================================
  const buildLeg = (side: -1 | 1, seed: number) => {
    const leg = makePivot(side * 0.14, 0.9, 0);
    body.add(leg);

    const thigh = buildLoftedAnatomy(
      [
        { y: -0.44, rx: 0.082, rz: 0.088, ao: 0.78 },
        { y: -0.22, rx: 0.104, rz: 0.11, ao: 0.94 },
        { y: 0.0, rx: 0.112, rz: 0.114, ao: 0.7 },
      ],
      16,
      darkArmorMat
    );
    leg.add(thigh);

    const shin = makePivot(0, -0.44, 0);
    leg.add(shin);

    // Rodillera biselada en punta ateniense
    const kneeShape = new THREE.Shape();
    kneeShape.moveTo(0, 0.1);
    kneeShape.lineTo(0.068, 0.02);
    kneeShape.lineTo(0.045, -0.08);
    kneeShape.lineTo(0, -0.11);
    kneeShape.lineTo(-0.045, -0.08);
    kneeShape.lineTo(-0.068, 0.02);
    kneeShape.closePath();
    const kneeGeo = new THREE.ExtrudeGeometry(kneeShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    normalizePlanarUVs(kneeGeo);
    const kneeCop = new THREE.Mesh(kneeGeo, bronzeMat);
    kneeCop.position.set(0, 0.01, 0.072);
    shin.add(kneeCop);

    const greave = buildLoftedAnatomy(
      [
        { y: -0.42, rx: 0.064, rz: 0.072, ao: 0.8 },
        { y: -0.2, rx: 0.088, rz: 0.096, zOffset: -0.008, ao: 1.0 },
        { y: 0.0, rx: 0.084, rz: 0.088, ao: 0.9 },
      ],
      16,
      darkArmorMat
    );
    shin.add(greave);

    // Cresta frontal y ribete de bronce en la greba
    const shinRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.34, 6), bronzeMat);
    shinRidge.position.set(0, -0.21, 0.086);
    shin.add(shinRidge);

    // Sabatón / sandalia acorazada curva (reemplaza la caja plana)
    const footArch = buildLoftedAnatomy(
      [
        { y: -0.45, rx: 0.056, rz: 0.105, zOffset: 0.052, ao: 0.72 },
        { y: -0.41, rx: 0.062, rz: 0.115, zOffset: 0.045, ao: 0.92 },
        { y: -0.37, rx: 0.054, rz: 0.078, zOffset: 0.015, ao: 0.85 },
      ],
      14,
      darkArmorMat
    );
    shin.add(footArch);
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), bronzeMat);
    toeCap.scale.set(1.05, 0.75, 1.35);
    toeCap.position.set(0, -0.445, 0.135);
    shin.add(toeCap);

    // Micro-rayos irregulares quebrados saltando en la greba (NO espirales)
    const shinArc = createJaggedArc(
      new THREE.Vector3(side * 0.09, -0.02, 0.07),
      new THREE.Vector3(-side * 0.08, -0.38, -0.06),
      5,
      0.045,
      0.0085,
      bladeAuraMat,
      seed
    );
    shinArc.visible = false;
    shin.add(shinArc);
    voltAuraNodes.push(shinArc);

    return { leg, shin };
  };

  const { leg: leftLeg, shin: leftShin } = buildLeg(-1, 1.2);
  const { leg: rightLeg, shin: rightShin } = buildLeg(1, 3.7);

  // ==========================================================================
  // 6. BRAZOS MUSCULOSOS LOFTED, BRAZALES CON FILIGRANA Y LANZA DEL RELÁMPAGO
  // ==========================================================================
  const buildArm = (side: -1 | 1, seed: number) => {
    const arm = makePivot(side * 0.325, 0.45, 0);
    torso.add(arm);

    const upperArm = buildLoftedAnatomy(
      [
        { y: -0.28, rx: 0.054, rz: 0.056, ao: 0.84 },
        { y: -0.14, rx: 0.072, rz: 0.076, ao: 1.0 },
        { y: 0.0, rx: 0.076, rz: 0.078, ao: 0.88 },
      ],
      14,
      skinMat
    );
    arm.add(upperArm);

    const armlet = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.011, 8, 16), bronzeMat);
    armlet.rotation.x = Math.PI * 0.5;
    armlet.position.y = -0.13;
    arm.add(armlet);

    const forearm = makePivot(0, -0.28, 0);
    arm.add(forearm);

    const bracer = buildLoftedAnatomy(
      [
        { y: -0.25, rx: 0.044, rz: 0.048, ao: 0.85 },
        { y: -0.12, rx: 0.062, rz: 0.066, ao: 1.0 },
        { y: 0.0, rx: 0.058, rz: 0.062, ao: 0.9 },
      ],
      14,
      darkArmorMat
    );
    forearm.add(bracer);

    const cuffTop = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.01, 6, 16), bronzeMat);
    cuffTop.rotation.x = Math.PI * 0.5;
    cuffTop.position.y = -0.02;
    forearm.add(cuffTop);

    const cuffBot = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.009, 6, 16), bronzeMat);
    cuffBot.rotation.x = Math.PI * 0.5;
    cuffBot.position.y = -0.23;
    forearm.add(cuffBot);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), m.leatherDark);
    hand.scale.set(0.95, 1.15, 0.85);
    hand.position.y = -0.27;
    forearm.add(hand);

    // 2 micro-rayos irregulares crepitando en el antebrazo y hombro (NO espirales)
    const armArc1 = createJaggedArc(
      new THREE.Vector3(0.07, 0.0, 0.04),
      new THREE.Vector3(-0.07, -0.25, -0.05),
      5,
      0.042,
      0.0085,
      bladeAuraMat,
      seed
    );
    const armArc2 = createJaggedArc(
      new THREE.Vector3(-0.06, -0.04, 0.06),
      new THREE.Vector3(0.08, -0.24, 0.03),
      5,
      0.042,
      0.008,
      bladeAuraMat,
      seed + 3.1
    );
    armArc1.visible = false;
    armArc2.visible = false;
    forearm.add(armArc1, armArc2);
    voltAuraNodes.push(armArc1, armArc2);

    return { arm, forearm };
  };

  const { arm: leftArm, forearm: leftForearm } = buildArm(-1, 2.1);
  const { arm: rightArm, forearm: rightForearm } = buildArm(1, 4.9);

  // LANZA MONUMENTAL ATENIENSE DEL RELÁMPAGO (fuente única compartida `jayceSpear3d.ts`)
  const weaponPivot = makePivot(0, -0.27, 0.012);
  rightForearm.add(weaponPivot);

  const spearSlide = new THREE.Group();
  spearSlide.name = 'jayce_spear_slide';
  weaponPivot.add(spearSlide);

  const spear = buildJayceAthenianSpear(m, {
    shaftMat: darkArmorMat,
    leatherMat: m.leatherDark,
    bronzeMat,
    bladeSteelMat: m.steelBright,
    voltCoreMat,
    bladeAuraMat,
  });
  spearSlide.add(spear.spearPivot);
  for (let i = 0; i < spear.voltAuraNodes.length; i++) {
    voltAuraNodes.push(spear.voltAuraNodes[i]);
  }
  for (let i = 0; i < spear.ownedMaterials.length; i++) {
    owned.push(spear.ownedMaterials[i]);
  }

  return finalizeRig(
    root,
    body,
    {
      rollPivot,
      torso,
      head,
      leftLeg,
      rightLeg,
      leftShin,
      rightShin,
      leftArm,
      rightArm,
      leftForearm,
      rightForearm,
      weaponPivot,
      spearSlide,
      cape,
      hair,
      eyeGlowMat,
      bladeAuraMat,
      voltAuraNodes,
      capeGeo,
      capeBasePos,
    },
    owned
  );
}

import * as THREE from 'three';
import type { SkinDef } from '../../types';
import { finalizeRig, lathe, makeDrapedSheet, makePivot, type Rig3D, type SharedMaterials } from '../materials3d';
import { createHeroRoot } from './heroRigShared';

/** TSUKI — Ronin de Ceniza (kasa de bambú con máscara oni, manto de plumas de cuervo, farol ámbar y katana curva) */
export function buildTsukiRig(
  m: SharedMaterials,
  owned: THREE.Material[],
  ornament: SkinDef['ornament']
): Rig3D {
  const { root, rollPivot, body } = createHeroRoot(0.9);

  // Materiales propios PBR calibrados para leerse con nitidez sobre el suelo oscuro de la catedral
  const kimonoMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x303342), 0.42),
    normalMap: m.crimsonCloth.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.72,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const featherMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x282d3d), 0.38),
    roughness: 0.38,
    metalness: 0.36,
    emissive: 0x0c0f18,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const kasaMat = new THREE.MeshStandardMaterial({
    color: m.obsidian.color.clone().lerp(new THREE.Color(0x3b3532), 0.52),
    normalMap: m.crimsonCloth.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.58,
    metalness: 0.24,
    side: THREE.DoubleSide,
  });
  const hairDarkMat = new THREE.MeshStandardMaterial({
    color: 0x161720,
    roughness: 0.4,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: ornament === 'frost_bell' ? 0x9ed8ff : 0xffb84d,
    emissive: ornament === 'frost_bell' ? 0x4ca6e8 : 0xff8018,
    emissiveIntensity: 1.65,
    roughness: 0.18,
    metalness: 0.1,
  });
  const oniMaskMat = new THREE.MeshStandardMaterial({
    color: 0x261d22,
    roughness: 0.34,
    metalness: 0.35,
    emissive: 0x3b0c12,
    emissiveIntensity: 0.35,
  });
  const inkWispMat = new THREE.MeshBasicMaterial({
    color: 0x1a1e2e,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Material dinámico para los ojos bajo el kasa y la máscara oni (brillan rojo carmesí al cargar 100% Perihelio o Filo del Vacío)
  const eyeGlowMat = new THREE.MeshStandardMaterial({
    color: 0xdce4f2,
    emissive: 0x6b7c9e,
    emissiveIntensity: 0.65,
    roughness: 0.2,
    metalness: 0.2,
  });
  // Copia propia del acero de la katana para el resplandor índigo de "Filo del Vacío" sin afectar otros héroes
  const bladeAuraMat = m.steelBright.clone();
  owned.push(kimonoMat, featherMat, kasaMat, hairDarkMat, lanternGlowMat, oniMaskMat, inkWispMat, eyeGlowMat, bladeAuraMat);

  // Piernas ágiles de shinobi-ronin (muslo descubierto asimétrico + vendas negras + tabi)
  const makeRoninLeg = (x: number, bareThigh: boolean) => {
    const leg = makePivot(x, 0.86, 0);
    const thigh = lathe(
      [
        [0.064, -0.4],
        [0.082, -0.2],
        [0.09, 0.0],
      ],
      bareThigh ? m.skinPale : kimonoMat,
      16
    );
    leg.add(thigh);

    if (bareThigh) {
      // Venda cruzada en el muslo (fiel al retrato)
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.011, 6, 14), m.leatherDark);
      strap.rotation.x = Math.PI * 0.5 + 0.22;
      strap.position.y = -0.26;
      leg.add(strap);
    }

    const shin = makePivot(0, -0.4, 0);
    const wrapShin = lathe(
      [
        [0.048, -0.41],
        [0.064, -0.22],
        [0.072, 0.02],
      ],
      m.leatherDark,
      16
    );
    // Anillos de vendaje shinobi en la espinilla
    for (const wy of [-0.08, -0.18, -0.28]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.066 + wy * 0.04, 0.009, 6, 14), kimonoMat);
      band.rotation.x = Math.PI * 0.5 + 0.14;
      band.position.y = wy;
      shin.add(band);
    }
    const tabiFoot = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.2, 8), m.obsidian);
    tabiFoot.rotation.x = Math.PI * 0.5;
    tabiFoot.scale.set(0.95, 1.0, 0.58);
    tabiFoot.position.set(0, -0.42, 0.075);
    shin.add(wrapShin, tabiFoot);
    leg.add(shin);
    return { leg, shin };
  };
  const { leg: leftLeg, shin: leftShin } = makeRoninLeg(-0.125, true);
  const { leg: rightLeg, shin: rightShin } = makeRoninLeg(0.125, false);
  body.add(leftLeg, rightLeg);

  // Torso grácil envuelto en kimono cruzado asimétrico
  const torso = makePivot(0, 0.86, 0);
  body.add(torso);

  const kimonoCore = lathe(
    [
      [0.205, -0.05],
      [0.138, 0.16],
      [0.195, 0.38],
      [0.205, 0.48],
      [0.125, 0.57],
    ],
    kimonoMat,
    22
  );
  kimonoCore.scale.set(1.02, 1, 0.8);
  torso.add(kimonoCore);

  // Hombro derecho y clavícula pálidos expuestos (rasgo clave del retrato)
  const upperSkin = lathe(
    [
      [0.168, 0.47],
      [0.118, 0.62],
      [0.064, 0.72],
    ],
    m.skinPale,
    18
  );
  torso.add(upperSkin);

  // Solapa diagonal del kimono cruzando el pecho + ribete carmesí interior
  const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.19), kimonoMat);
  lapel.position.set(-0.02, 0.48, 0.04);
  lapel.rotation.z = 0.52;
  const crimsonCollar = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 8, 16), m.crimsonCloth);
  crimsonCollar.rotation.x = Math.PI * 0.5 + 0.12;
  crimsonCollar.position.set(0, 0.61, 0.015);
  torso.add(lapel, crimsonCollar);

  // Hombro izquierdo cubierto por caída rasgada de haori con forro carmesí
  const leftHaoriDrop = makeDrapedSheet(0.24, 0.34, 0.44, 0.09, 0.022, true, kimonoMat);
  leftHaoriDrop.position.set(-0.22, 0.52, -0.02);
  leftHaoriDrop.rotation.y = -1.15;
  leftHaoriDrop.rotation.z = 0.18;
  const leftHaoriLining = makeDrapedSheet(0.2, 0.3, 0.4, 0.07, 0.018, true, m.crimsonCloth);
  leftHaoriLining.position.set(-0.2, 0.51, -0.01);
  leftHaoriLining.rotation.y = -1.15;
  leftHaoriLining.rotation.z = 0.18;
  torso.add(leftHaoriDrop, leftHaoriLining);

  // Obi trenzado carmesí en la cintura + nudo central + borlas colgantes
  for (const [ry, tilt] of [
    [0.16, 0.06],
    [0.11, -0.08],
    [0.06, 0.05],
  ] as Array<[number, number]>) {
    const obiRope = new THREE.Mesh(new THREE.TorusGeometry(0.158, 0.02, 8, 22), m.crimsonCloth);
    obiRope.rotation.x = Math.PI * 0.5 + tilt;
    obiRope.scale.set(1.06, 0.84, 1);
    obiRope.position.y = ry;
    torso.add(obiRope);
  }
  const obiKnot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), m.crimsonCloth);
  obiKnot.scale.set(1.35, 0.85, 0.8);
  obiKnot.position.set(-0.04, 0.12, 0.145);
  torso.add(obiKnot);

  for (const tx of [-0.075, -0.015]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.32, 6), m.crimsonCloth);
    cord.position.set(tx, -0.04, 0.155);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.085, 8), m.crimsonCloth);
    tassel.position.set(tx, -0.22, 0.155);
    torso.add(cord, tassel);
  }

  // FAROL DE ÁNIMAS (colgante ámbar brillante en la cadera derecha — punto focal cálido del retrato)
  const lanternPivot = makePivot(0.145, 0.05, 0.155);
  const lanternChain = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), m.bronze);
  lanternChain.position.y = -0.05;
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.04, 6), m.bronze);
  lanternCap.position.y = -0.115;
  const lanternCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 1), lanternGlowMat);
  lanternCore.scale.set(0.88, 1.32, 0.88);
  lanternCore.position.y = -0.175;
  // 4 barritas de jaula de bronce alrededor del núcleo brillante
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 4), m.bronze);
    bar.position.set(Math.cos(a) * 0.045, -0.175, Math.sin(a) * 0.045);
    lanternPivot.add(bar);
  }
  const lanternBase = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.035, 6), m.bronze);
  lanternBase.rotation.x = Math.PI;
  lanternBase.position.y = -0.24;
  lanternPivot.add(lanternChain, lanternCap, lanternCore, lanternBase);
  torso.add(lanternPivot);

  // Falda de kimono rasgada articulada (izquierda y derecha reaccionan dinámicamente a cada paso)
  const skirtLeft = makePivot(-0.145, 0.04, 0.02);
  const skirtLeftMesh = makeDrapedSheet(0.24, 0.42, 0.88, 0.1, 0.032, true, kimonoMat);
  skirtLeftMesh.rotation.y = -0.65;
  const liningLeft = makeDrapedSheet(0.18, 0.34, 0.82, 0.08, 0.024, true, m.crimsonCloth);
  liningLeft.position.set(0.01, -0.01, -0.01);
  liningLeft.rotation.y = -0.65;
  skirtLeft.add(skirtLeftMesh, liningLeft);

  const skirtRight = makePivot(0.145, 0.04, 0.02);
  const skirtRightMesh = makeDrapedSheet(0.24, 0.42, 0.88, 0.1, 0.032, true, kimonoMat);
  skirtRightMesh.rotation.y = 0.65;
  const liningRight = makeDrapedSheet(0.18, 0.34, 0.82, 0.08, 0.024, true, m.crimsonCloth);
  liningRight.position.set(-0.01, -0.01, -0.01);
  liningRight.rotation.y = 0.65;
  skirtRight.add(skirtRightMesh, liningRight);
  torso.add(skirtLeft, skirtRight);

  // Vaina (Saya) articulada en la cadera izquierda (oscila al correr y se alinea al envainar!)
  const sayaPivot = makePivot(-0.22, 0.02, -0.04);
  sayaPivot.rotation.set(-0.56, 0.14, -0.24);
  const sayaBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 1.08, 8), m.obsidian);
  sayaBody.scale.set(0.75, 1.0, 1.25);
  sayaBody.position.y = -0.26;
  const sayaCap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.09, 8), m.bronze);
  sayaCap.position.y = 0.25;
  const sayaTip = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, 0.08, 8), m.bronze);
  sayaTip.position.y = -0.8;
  const sageo = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12), m.crimsonCloth);
  sageo.rotation.x = Math.PI * 0.5;
  sageo.position.y = 0.08;
  sayaPivot.add(sayaBody, sayaCap, sayaTip, sageo);
  torso.add(sayaPivot);

  // MANTO DE PLUMAS DE CUERVO (capa central + 2 abanicos articulados de plumas que se abren al cortar y esquivar!)
  const cape = makePivot(0, 0.58, -0.12);
  const cloakCore = makeDrapedSheet(0.56, 1.18, 1.46, 0.18, 0.052, false, kimonoMat);
  cloakCore.position.set(0.04, 0, -0.02);
  const cloakInner = makeDrapedSheet(0.46, 0.96, 1.32, 0.15, 0.04, false, m.crimsonCloth);
  cloakInner.position.set(0.04, -0.02, 0.01);
  cape.add(cloakCore, cloakInner);

  // Abanico esculpido de plumas largas dividido en 2 alas articuladas (izquierda y derecha)
  const featherShape = new THREE.Shape();
  featherShape.moveTo(0, 0);
  featherShape.quadraticCurveTo(0.065, -0.22, 0.032, -0.62);
  featherShape.lineTo(0, -0.86);
  featherShape.lineTo(-0.036, -0.58);
  featherShape.quadraticCurveTo(-0.058, -0.2, 0, 0);
  const featherGeo = new THREE.ExtrudeGeometry(featherShape, {
    depth: 0.01,
    bevelEnabled: false,
  });

  const leftWing = makePivot(-0.1, 0.58, -0.14);
  const rightWing = makePivot(0.14, 0.58, -0.14);

  const rightFeatherSpecs: Array<[number, number, number, number, number, number]> = [
    [0.1, 0.04, -0.02, 0.22, -0.42, 1.2],
    [0.2, -0.02, -0.05, 0.34, -0.72, 1.36],
    [0.14, -0.14, -0.08, 0.26, -0.56, 1.44],
    [0.02, 0.02, -0.06, 0.18, -0.18, 1.24],
    [0.24, -0.22, -0.06, 0.38, -0.92, 1.16],
    [0.06, -0.26, -0.1, 0.28, -0.34, 1.35],
  ];
  for (const [fx, fy, fz, rx, rz, sc] of rightFeatherSpecs) {
    const f = new THREE.Mesh(featherGeo, featherMat);
    f.position.set(fx, fy, fz);
    f.rotation.set(rx, 0, rz);
    f.scale.set(sc * 0.9, sc, 1);
    rightWing.add(f);
  }

  const leftFeatherSpecs: Array<[number, number, number, number, number, number]> = [
    [-0.04, 0.0, -0.06, 0.16, 0.12, 1.26],
    [-0.14, 0.02, -0.05, 0.22, 0.38, 1.18],
    [-0.22, -0.06, -0.04, 0.28, 0.64, 1.12],
    [-0.16, -0.18, -0.08, 0.24, 0.48, 1.24],
  ];
  for (const [fx, fy, fz, rx, rz, sc] of leftFeatherSpecs) {
    const f = new THREE.Mesh(featherGeo, featherMat);
    f.position.set(fx, fy, fz);
    f.rotation.set(rx, 0, rz);
    f.scale.set(sc * 0.9, sc, 1);
    leftWing.add(f);
  }
  torso.add(cape, leftWing, rightWing);

  // CABEZA: rostro sombreado bajo el kasa + media melena negra despeinada + SOMBRERO KASA + MÁSCARA ONI
  const head = makePivot(0, 0.82, 0.01);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.146, 18, 16), m.skinPale);
  face.scale.set(0.88, 1.04, 0.92);
  head.add(face);

  // Ojos sombreados con destello reactivo (plata lunar -> rojo carmesí al 100% de Ultimate / Filo del Vacío)
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.obsidian);
    socket.scale.set(1.25, 0.62, 0.55);
    socket.position.set(side * 0.048, 0.008, 0.13);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeGlowMat);
    glint.position.set(side * 0.048, 0.008, 0.141);
    head.add(socket, glint);
  }

  // Cabello bob corto oscuro despeinado
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairDarkMat
  );
  hairCap.position.set(0, 0.02, -0.025);
  head.add(hairCap);

  const hair = makePivot(0, 0.04, -0.14);
  const bobBack = makeDrapedSheet(0.32, 0.38, 0.28, 0.08, 0.024, false, hairDarkMat);
  hair.add(bobBack);
  head.add(hair);

  for (const side of [-1, 1]) {
    const strand = makeDrapedSheet(0.085, 0.045, 0.28, 0.025, 0.016, true, hairDarkMat);
    strand.position.set(side * 0.125, 0.03, 0.055);
    strand.rotation.y = side * 0.55;
    head.add(strand);
  }

  // SOMBRERO KASA CÓNICO ANCHO (silueta inviolable de Ronin desde vista isométrica!)
  const kasa = new THREE.Group();
  kasa.position.set(0, 0.105, -0.01);
  kasa.rotation.set(0.08, 0, -0.04);

  const kasaCone = lathe(
    [
      [0.015, 0.34],
      [0.18, 0.24],
      [0.42, 0.12],
      [0.64, 0.0],
      [0.68, -0.035],
    ],
    kasaMat,
    28
  );
  const kasaRim = new THREE.Mesh(new THREE.TorusGeometry(0.665, 0.016, 8, 28), m.obsidian);
  kasaRim.rotation.x = Math.PI * 0.5;
  kasaRim.position.y = -0.022;
  const kasaCrownRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 6, 20), m.bronze);
  kasaCrownRing.rotation.x = Math.PI * 0.5;
  kasaCrownRing.position.y = 0.24;
  kasa.add(kasaCone, kasaRim, kasaCrownRing);

  // Nervaduras radiales de bambú oscuro sobre el kasa (para máxima lectura 3D)
  for (let r = 0; r < 12; r++) {
    const a = (r / 12) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.66), m.obsidian);
    rib.position.set(Math.sin(a) * 0.33, 0.155, Math.cos(a) * 0.33);
    rib.rotation.y = a;
    rib.rotation.x = 0.48;
    kasa.add(rib);
  }

  // MÁSCARA ONI / TENGU en el flanco superior del sombrero + borlas carmesí articuladas con péndulo físico!
  let kasaTassels: THREE.Object3D | undefined;
  if (ornament === 'frost_bell') {
    kasaTassels = makePivot(-0.24, 0.2, 0.22);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), m.steelBright);
    const bellCord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.26, 6), m.steelBright);
    bellCord.position.set(-0.02, -0.15, 0.04);
    kasaTassels.add(bell, bellCord);
    kasa.add(kasaTassels);
  } else {
    const maskGroup = new THREE.Group();
    maskGroup.position.set(-0.18, 0.23, 0.2);
    maskGroup.rotation.set(-0.46, -0.58, 0.12);

    const maskFace = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), oniMaskMat);
    maskFace.scale.set(0.86, 1.15, 0.52);
    const maskBridge = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 6), m.crimsonCloth);
    maskBridge.rotation.x = Math.PI * 0.5;
    maskBridge.position.set(0, -0.005, 0.068);
    maskGroup.add(maskFace, maskBridge);

    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.095, 6), m.crimsonCloth);
      horn.position.set(side * 0.055, 0.115, 0.018);
      horn.rotation.z = -side * 0.34;
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.02), eyeGlowMat);
      eye.position.set(side * 0.036, 0.024, 0.056);
      eye.rotation.z = -side * 0.22;
      maskGroup.add(horn, eye);
    }

    // Borlas carmesí articuladas colgando desde la máscara por el borde del kasa
    kasaTassels = makePivot(0, -0.08, 0.03);
    for (const [bx, len] of [
      [-0.035, 0.34],
      [0.035, 0.28],
    ] as Array<[number, number]>) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, len, 6), m.crimsonCloth);
      cord.position.set(bx, -len * 0.5, 0);
      cord.rotation.x = 0.42;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.065, 6), m.crimsonCloth);
      tip.position.set(bx, -len, len * 0.4);
      kasaTassels.add(cord, tip);
    }
    maskGroup.add(kasaTassels);
    kasa.add(maskGroup);
  }

  head.add(kasa);
  torso.add(head);

  // BRAZOS: derecho desnudo en hombro con antebrazo vendado (empuña katana); izquierdo con manga rasgada
  const makeRoninArm = (side: -1 | 1) => {
    const arm = makePivot(side * 0.255, 0.52, 0);
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.046, 0.2, 8, 12),
      side === 1 ? m.skinPale : kimonoMat
    );
    upper.position.y = -0.13;
    arm.add(upper);

    if (side === -1) {
      // Manga corta rasgada en el brazo izquierdo
      const sleeveFlare = lathe(
        [
          [0.085, -0.24],
          [0.072, -0.12],
          [0.058, 0.0],
        ],
        kimonoMat,
        12
      );
      arm.add(sleeveFlare);
    }

    const forearm = makePivot(0, -0.27, 0);
    const wrapFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.24, 8, 12), m.leatherDark);
    wrapFore.position.y = -0.14;
    for (const wy of [-0.06, -0.14, -0.22]) {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.007, 6, 12), kimonoMat);
      b.rotation.x = Math.PI * 0.5 + 0.16;
      b.position.y = wy;
      forearm.add(b);
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), m.skinPale);
    hand.scale.set(0.9, 1.1, 0.85);
    hand.position.y = -0.28;
    forearm.add(wrapFore, hand);
    arm.add(forearm);
    return { arm, forearm };
  };
  const { arm: leftArm, forearm: leftForearm } = makeRoninArm(-1);
  const { arm: rightArm, forearm: rightForearm } = makeRoninArm(1);
  torso.add(leftArm, rightArm);

  // KATANA CURVA DE ACERO FORJADO EN LA MANO DERECHA (con pivote YXZ limpio + humo de tinta)
  const weaponPivot = makePivot(0, -0.28, 0.03);
  weaponPivot.rotation.order = 'YXZ';
  const katana = new THREE.Group();

  // Tsuka (empuñadura vendada con rombos carmesí y kashira de bronce)
  const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.34, 8), m.leatherDark);
  tsuka.rotation.x = Math.PI * 0.5;
  tsuka.position.z = -0.12;
  const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.035, 8), m.bronze);
  kashira.rotation.x = Math.PI * 0.5;
  kashira.position.z = -0.295;
  const tsukaWrap = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), m.crimsonCloth);
  tsukaWrap.position.z = -0.06;
  const tsukaWrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), m.crimsonCloth);
  tsukaWrap2.position.z = -0.18;

  // Tsuba (guarda circular de bronce) + Habaki
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.016, 16), m.bronze);
  tsuba.rotation.x = Math.PI * 0.5;
  tsuba.position.z = 0.05;
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.038, 0.05), m.bronze);
  habaki.position.z = 0.08;

  // Hoja curva (sori) esculpida en acero forjado brillante
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.06, -0.016);
  bladeShape.quadraticCurveTo(0.66, -0.006, 1.24, 0.095);
  bladeShape.lineTo(1.34, 0.132);
  bladeShape.quadraticCurveTo(0.68, 0.026, 0.06, 0.02);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.01,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.005);
  const katanaBlade = new THREE.Mesh(bladeGeo, bladeAuraMat);
  katanaBlade.rotation.y = -Math.PI * 0.5; // +X de la curva -> +Z (hacia adelante)

  // Sutil estela de tinta sumi-e adherida al filo de la katana
  const inkRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.14), inkWispMat);
  inkRibbon.rotation.y = Math.PI * 0.5;
  inkRibbon.position.set(0.012, 0.055, 0.72);

  katana.add(tsuka, kashira, tsukaWrap, tsukaWrap2, tsuba, habaki, katanaBlade, inkRibbon);
  weaponPivot.add(katana);
  rightForearm.add(weaponPivot);

  // Estela de corte prealocada para vista previa (0 GC)
  const slashMat = new THREE.MeshBasicMaterial({
    color: ornament === 'frost_bell' ? 0xb8e4ff : 0xe8f0ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  owned.push(slashMat);
  const slashTrail = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1.38, 24, 1, -Math.PI * 0.45, Math.PI * 0.9),
    slashMat
  );
  slashTrail.rotation.x = -Math.PI * 0.5;
  slashTrail.position.set(0, 1.05, 0.25);
  slashTrail.visible = false;
  root.add(slashTrail);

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
      offhandPivot: lanternPivot,
      cape,
      hair,
      leftWing,
      rightWing,
      sayaPivot,
      kasaTassels,
      skirtLeft,
      skirtRight,
      slashTrail,
      eyeGlowMat,
      bladeAuraMat,
      animState: {
        moveBlend: 0,
        prevYaw: 0,
        turnVel: 0,
        prevVoidActive: false,
        sheatheTimer: 0,
        backBlend: 0,
        strafeBlend: 0,
        lanternSway: 0,
        tasselSway: 0,
      },
    },
    owned
  );
}

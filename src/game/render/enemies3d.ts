import * as THREE from 'three';
import type { EnemyKind } from '../core/entities';
import {
  finalizeRig,
  lathe,
  makeDrapedSheet,
  makePivot,
  type Rig3D,
  type SharedMaterials,
} from './materials3d';
import {
  buildLoftedAnatomy,
  buildOrganicCapeAO,
  buildPleatedSkirt,
  buildTaperedHorn,
  normalizePlanarUVs,
} from './sculptPrimitives3d';
import { attachGlbWeapon, attachModularHeroGlb } from './weaponGlb3d';

/** Cráneo esquelético esculpido (hueso envejecido, pómulos, cuencas oscuras, ojos emisivos y mandíbula) */
function buildSculptedSkull(
  boneMat: THREE.Material,
  socketMat: THREE.Material,
  eyeGlowMat: THREE.Material,
  scale = 1
): THREE.Group {
  const skull = new THREE.Group();
  skull.scale.setScalar(scale);

  // Cráneo superior elíptico
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), boneMat);
  cranium.scale.set(0.92, 1.04, 1.05);
  cranium.position.set(0, 0.06, -0.01);

  // Arco superciliar (ceño)
  const brow = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.21, 8), boneMat);
  brow.rotation.z = Math.PI * 0.5;
  brow.position.set(0, 0.075, 0.135);

  // Pómulos + maxilar superior
  const maxilla = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.088, 0.12, 10), boneMat);
  maxilla.scale.set(1.05, 1, 0.92);
  maxilla.position.set(0, -0.03, 0.055);

  // Mandíbula articulada + mentón
  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.064, 0.09, 10), boneMat);
  jaw.scale.set(0.98, 1, 0.95);
  jaw.position.set(0, -0.12, 0.052);

  // Cuencas oculares hundidas + brillo interior
  const socketGeo = new THREE.SphereGeometry(0.044, 8, 8);
  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 8);
  for (const s of [-1, 1]) {
    const sock = new THREE.Mesh(socketGeo, socketMat);
    sock.scale.set(1.08, 0.95, 0.65);
    sock.position.set(s * 0.056, 0.028, 0.136);
    const eye = new THREE.Mesh(eyeGeo, eyeGlowMat);
    eye.position.set(s * 0.056, 0.028, 0.152);
    skull.add(sock, eye);
  }

  // Cavidad nasal triangular
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.048, 3), socketMat);
  nose.position.set(0, -0.025, 0.154);

  // Dientes / surco mandibular oscuro
  const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.03), socketMat);
  mouthLine.position.set(0, -0.082, 0.128);

  skull.add(cranium, brow, maxilla, jaw, nose, mouthLine);
  return skull;
}

export function buildEnemyRig(kind: EnemyKind, m: SharedMaterials): Rig3D {
  if (kind === 'miniboss') {
    // =========================================================================
    // ARCHIMAGO OSARIO — Gran Esqueleto en Túnica Morada con Cabeza Incendiada
    // =========================================================================
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);
    root.scale.setScalar(1.48);

    const ownedMats: THREE.Material[] = [];
    const trackMat = <T extends THREE.Material>(mat: T): T => {
      ownedMats.push(mat);
      return mat;
    };

    const purpleRobeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x48226b,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.9,
        metalness: 0.04,
        side: THREE.DoubleSide,
        vertexColors: true,
        flatShading: false,
      })
    );
    const purpleCapeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x30144a,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.94,
        metalness: 0.03,
        side: THREE.DoubleSide,
        vertexColors: true,
        flatShading: false,
      })
    );
    const boneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8ceb8,
        roughness: 0.62,
        metalness: 0.06,
      })
    );
    const flameOuterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6218,
        emissive: 0xff4500,
        emissiveIntensity: 1.45,
        roughness: 0.25,
        metalness: 0.0,
        transparent: true,
        opacity: 0.88,
      })
    );
    const flameCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe48a,
        emissive: 0xffa824,
        emissiveIntensity: 1.55,
        roughness: 0.2,
        metalness: 0.0,
      })
    );

    // 1. Túnica morada plisada larga con Vertex AO
    const lowerRobe = buildPleatedSkirt({
      rTop: 0.27,
      rBot: 0.54,
      length: 0.98,
      pleats: 10,
      pleatDepth: 0.038,
      radialSegs: 28,
      heightSegs: 12,
      tatterAmp: 0.045,
      mat: purpleRobeMat,
    });
    lowerRobe.position.y = 1.02;
    body.add(lowerRobe);

    // 2. Torso esculpido en túnica morada + estola dorada litúrgica + costillas visibles
    const torso = makePivot(0, 1.02, 0);
    const upperRobe = buildLoftedAnatomy(
      [
        { y: 0.0, rx: 0.27, rz: 0.23, ao: 0.62 },
        { y: 0.22, rx: 0.34, rz: 0.26, ao: 0.88 },
        { y: 0.44, rx: 0.4, rz: 0.28, ao: 0.96 },
        { y: 0.54, rx: 0.24, rz: 0.2, ao: 0.72 },
      ],
      18,
      purpleRobeMat
    );
    // Estola dorada frontal + cordón de cintura
    const stole = makeDrapedSheet(0.18, 0.22, 1.08, 0.03, 0.012, false, m.bronze);
    stole.position.set(0, 0.52, 0.24);
    const waistCord = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 8, 20), m.bronze);
    waistCord.rotation.x = Math.PI * 0.5;
    waistCord.position.y = 0.04;
    // Collar / gola de bronce
    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 20), m.bronze);
    gorget.rotation.x = Math.PI * 0.5;
    gorget.position.y = 0.54;
    // Vértebras del cuello + costillas superiores asomando por el escote
    const neckBone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.18, 8), boneMat);
    neckBone.position.y = 0.6;
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.12 - r * 0.012, 0.015, 6, 12, Math.PI), boneMat);
      rib.rotation.x = Math.PI * 0.5;
      rib.position.set(0, 0.46 - r * 0.06, 0.16);
      torso.add(rib);
    }
    torso.add(upperRobe, stole, waistCord, gorget, neckBone);
    body.add(torso);

    // 3. Capa morada desgarrada con AO
    const cape = makePivot(0, 1.54, -0.18);
    const capeMesh = buildOrganicCapeAO({
      widthTop: 0.62,
      widthBot: 1.08,
      length: 1.38,
      mat: purpleCapeMat,
      segX: 16,
      segY: 16,
    });
    cape.add(capeMesh);
    body.add(cape);

    // 4. Gran cráneo esquelético + cabeza incendiada en llamas vivas
    const head = makePivot(0, 1.72, 0.02);
    const skull = buildSculptedSkull(boneMat, m.obsidian, flameCoreMat, 1.28);
    head.add(skull);

    // Corona de llamas esculpidas envolviendo todo el cráneo
    const flameGroup = new THREE.Group();
    const centralFlame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.58, 9), flameCoreMat);
    centralFlame.position.set(0, 0.34, -0.01);
    flameGroup.add(centralFlame);

    const tongueCount = 8;
    const tongueGeo = new THREE.ConeGeometry(0.11, 0.48, 7);
    for (let t = 0; t < tongueCount; t++) {
      const a = (Math.PI * 2 * t) / tongueCount;
      const rad = 0.145;
      const isTall = t % 2 === 0;
      const tongue = new THREE.Mesh(tongueGeo, isTall ? flameOuterMat : flameCoreMat);
      tongue.position.set(Math.cos(a) * rad, isTall ? 0.28 : 0.22, Math.sin(a) * rad);
      tongue.scale.set(isTall ? 1.05 : 0.82, isTall ? 1.18 : 0.85, isTall ? 1.05 : 0.82);
      tongue.rotation.z = -Math.cos(a) * 0.24;
      tongue.rotation.x = Math.sin(a) * 0.24;
      flameGroup.add(tongue);
    }
    head.add(flameGroup);
    body.add(head);

    // 5. Brazos con mangas moradas amplias + antebrazos óseos + báculo de fuego
    const makeSkeletonArm = (side: number) => {
      const arm = makePivot(side * 0.42, 1.48, 0);
      const sleeve = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.48, 10, 1, true), purpleRobeMat);
      sleeve.position.set(side * 0.03, -0.18, 0);
      sleeve.rotation.z = side * 0.15;
      const humerus = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.38, 7), boneMat);
      humerus.position.y = -0.2;
      const forearm = makePivot(0, -0.38, 0);
      const radiusBone = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.36, 7), boneMat);
      radiusBone.position.y = -0.18;
      const bonyHand = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), boneMat);
      bonyHand.position.y = -0.37;
      forearm.add(radiusBone, bonyHand);
      arm.add(sleeve, humerus, forearm);
      return { arm, forearm };
    };
    const leftArmRig = makeSkeletonArm(-1);
    const rightArmRig = makeSkeletonArm(1);
    body.add(leftArmRig.arm, rightArmRig.arm);

    // Báculo ceremonial con gran orbe incendiado en la mano derecha
    const staffPivot = makePivot(0, -0.36, 0.08);
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 2.05, 8), m.obsidian);
    staffShaft.position.y = 0.22;
    const staffRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 8, 16), m.bronze);
    staffRing.position.y = 1.24;
    const fireOrbCore = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), flameCoreMat);
    fireOrbCore.position.y = 1.24;
    const fireOrbFlame = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 8), flameOuterMat);
    fireOrbFlame.position.y = 1.38;
    staffPivot.add(staffShaft, staffRing, fireOrbCore, fireOrbFlame);
    rightArmRig.forearm.add(staffPivot);

    return finalizeRig(
      root,
      body,
      {
        torso,
        head,
        cape,
        leftArm: leftArmRig.arm,
        rightArm: rightArmRig.arm,
        leftForearm: leftArmRig.forearm,
        rightForearm: rightArmRig.forearm,
        weaponPivot: staffPivot,
      },
      ownedMats
    );
  }

  if (kind === 'boss') {
    // =========================================================================
    // ARCONTE DEL SOLSTICIO — Fiel al Concept Art (solsticio-3d-character-craft)
    // Yelmo de 4 cuernos, hombreras-ala altas, medallón solar de 12 rayos en pecho,
    // faldón dividido negro-oro + tabardo solar estrecho, capa negra desgarrada con AO,
    // brazal izquierdo en diamante y Gran Hacha Solar de hoja única con rayos dorados.
    // =========================================================================
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const ownedMats: THREE.Material[] = [];
    const trackMat = <T extends THREE.Material>(mat: T): T => {
      ownedMats.push(mat);
      return mat;
    };

    // 1. Materiales PBR calibrados (Hierro forjado negro + Oro envejecido + Acero bruñido + Lana mate con Vertex AO)
    const armorIronMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x262830,
        normalMap: m.steelDark.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: m.steelDark.roughnessMap,
        roughness: 0.36,
        metalness: 0.68,
        flatShading: false,
      })
    );
    const armorIronAoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2c2f38,
        normalMap: m.steelDark.normalMap,
        normalScale: new THREE.Vector2(0.48, 0.48),
        roughnessMap: m.steelDark.roughnessMap,
        roughness: 0.36,
        metalness: 0.68,
        vertexColors: true,
        flatShading: false,
      })
    );
    const gambesonAoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x201e24,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.38, 0.38),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.78,
        metalness: 0.06,
        vertexColors: true,
        flatShading: false,
      })
    );
    const cloakAoMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x19181d,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.44, 0.44),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.94,
        metalness: 0.03,
        side: THREE.DoubleSide,
        vertexColors: true,
        flatShading: false,
      })
    );
    const agedGoldMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc89b54,
        normalMap: m.steelDark.normalMap,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: m.steelDark.roughnessMap,
        roughness: 0.34,
        metalness: 0.74,
        flatShading: false,
      })
    );
    const honedEdgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x9ea5b2,
        normalMap: m.steelDark.normalMap,
        normalScale: new THREE.Vector2(0.34, 0.34),
        roughnessMap: m.steelDark.roughnessMap,
        roughness: 0.24,
        metalness: 0.76,
        flatShading: false,
      })
    );
    const visorEmberMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf0be6a,
        emissive: 0xc88224,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.2,
      })
    );
    const celestialHaloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc89b54,
        emissive: 0x8f6b32,
        emissiveIntensity: 0.42,
        roughness: 0.3,
        metalness: 0.55,
      })
    );

    // Helper: medallón solar esculpido (disco central + N rayos cónicos afilados)
    const buildSunburstMedallion = (radius: number, rayCount: number, rayLen: number): THREE.Group => {
      const grp = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 10), agedGoldMat);
      disc.scale.set(1, 1, 0.42);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.08, radius * 0.14, 6, 18), agedGoldMat);
      grp.add(disc, ring);

      const rayGeo = new THREE.ConeGeometry(radius * 0.22, rayLen, 4);
      for (let i = 0; i < rayCount; i++) {
        const a = (Math.PI * 2 * i) / rayCount;
        const isCardinal = i % 3 === 0;
        const rMesh = new THREE.Mesh(rayGeo, agedGoldMat);
        const lenScale = isCardinal ? 1.28 : 0.92;
        rMesh.scale.set(1, lenScale, 0.45);
        const dist = radius + (rayLen * lenScale) * 0.45;
        rMesh.position.set(Math.sin(a) * dist, Math.cos(a) * dist, 0);
        rMesh.rotation.z = -a;
        grp.add(rMesh);
      }
      return grp;
    };

    // --- 2. PIERNAS ESCULPIDAS (LOFTED ANATOMY + RODILLERAS DIAMANTE + ESCARPES ACAMPANADOS) ---
    const makeBossLeg = (side: number) => {
      const leg = makePivot(side * 0.27, 0.92, 0);
      const legFallback = new THREE.Group();
      leg.add(legFallback);

      // Muslera elíptica anatómica (buildLoftedAnatomy con AO)
      const thigh = buildLoftedAnatomy(
        [
          { y: 0.02, rx: 0.16, rz: 0.17, ao: 0.65 },
          { y: -0.14, rx: 0.185, rz: 0.195, zOffset: 0.015, ao: 0.92 },
          { y: -0.3, rx: 0.165, rz: 0.175, ao: 0.98 },
          { y: -0.46, rx: 0.13, rz: 0.14, ao: 0.85 },
        ],
        16,
        armorIronAoMat
      );

      // Rodillera gótica puntiaguda con ribete dorado en V (fiel al concept art)
      const kneeShape = new THREE.Shape();
      kneeShape.moveTo(0, 0.16);
      kneeShape.lineTo(0.12, 0.04);
      kneeShape.lineTo(0.09, -0.1);
      kneeShape.lineTo(0, -0.16);
      kneeShape.lineTo(-0.09, -0.1);
      kneeShape.lineTo(-0.12, 0.04);
      kneeShape.closePath();
      const kneeGeo = new THREE.ExtrudeGeometry(kneeShape, {
        depth: 0.048,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.016,
        bevelSegments: 2,
      });
      normalizePlanarUVs(kneeGeo);
      const kneeGuard = new THREE.Mesh(kneeGeo, armorIronMat);
      kneeGuard.position.set(0, -0.45, 0.11);
      const kneeRim = new THREE.Mesh(kneeGeo, agedGoldMat);
      kneeRim.scale.set(1.08, 1.06, 0.72);
      kneeRim.position.set(0, -0.45, 0.098);

      const shin = makePivot(0, -0.46, 0);
      const shinFallback = new THREE.Group();
      shin.add(shinFallback);
      // Greba esculpida con ensanchamiento de pantorrilla
      const greave = buildLoftedAnatomy(
        [
          { y: 0.02, rx: 0.13, rz: 0.14, ao: 0.78 },
          { y: -0.14, rx: 0.155, rz: 0.165, zOffset: -0.01, ao: 0.96 },
          { y: -0.3, rx: 0.14, rz: 0.15, ao: 0.92 },
          { y: -0.43, rx: 0.175, rz: 0.19, zOffset: 0.03, ao: 0.84 },
        ],
        16,
        armorIronAoMat
      );

      // Escarpe / guardatobillo acampanado gótico con cresta triangular dorada (firma del concept art)
      const cuffShape = new THREE.Shape();
      cuffShape.moveTo(0, 0.18);
      cuffShape.lineTo(0.18, -0.08);
      cuffShape.lineTo(0.14, -0.12);
      cuffShape.lineTo(-0.14, -0.12);
      cuffShape.lineTo(-0.18, -0.08);
      cuffShape.closePath();
      const cuffGeo = new THREE.ExtrudeGeometry(cuffShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.016,
        bevelSegments: 2,
      });
      normalizePlanarUVs(cuffGeo);
      const frontAnkleCrest = new THREE.Mesh(cuffGeo, agedGoldMat);
      frontAnkleCrest.position.set(0, -0.36, 0.16);
      frontAnkleCrest.rotation.x = -0.36;

      const sabatonShape = new THREE.Shape();
      sabatonShape.moveTo(-0.13, -0.13);
      sabatonShape.lineTo(0.13, -0.13);
      sabatonShape.quadraticCurveTo(0.16, 0.08, 0.1, 0.25);
      sabatonShape.quadraticCurveTo(0, 0.34, -0.1, 0.25);
      sabatonShape.quadraticCurveTo(-0.16, 0.08, -0.13, -0.13);
      const sabatonGeo = new THREE.ExtrudeGeometry(sabatonShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.024,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      sabatonGeo.rotateX(Math.PI * 0.5);
      normalizePlanarUVs(sabatonGeo);
      const sabaton = new THREE.Mesh(sabatonGeo, armorIronMat);
      sabaton.position.set(0, -0.39, 0.07);

      const sabatonRim = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 14, Math.PI), agedGoldMat);
      sabatonRim.position.set(0, -0.41, 0.16);
      sabatonRim.rotation.x = 0.32;

      shinFallback.add(greave, frontAnkleCrest, sabaton, sabatonRim);
      legFallback.add(thigh, kneeGuard, kneeRim);
      leg.add(shin);
      return { leg, shin, legFallback, shinFallback };
    };
    const leftLegRig = makeBossLeg(-1);
    const rightLegRig = makeBossLeg(1);
    body.add(leftLegRig.leg, rightLegRig.leg);

    // --- 3. TORSO ANATÓMICO LOFTED + MEDALLÓN SOLAR 12 RAYOS + FALDÓN DIVIDIDO + TABARDO NEGRO-ORO ---
    const torso = makePivot(0, 0.92, 0);
    const torsoFallback = new THREE.Group();
    torso.add(torsoFallback);
    body.add(torso);

    // Coraza pectoral elíptica en V (buildLoftedAnatomy con AO)
    const cuirass = buildLoftedAnatomy(
      [
        { y: -0.04, rx: 0.3, rz: 0.25, ao: 0.65 },
        { y: 0.14, rx: 0.33, rz: 0.28, ao: 0.8 },
        { y: 0.34, rx: 0.4, rz: 0.33, zOffset: 0.02, ao: 0.92 },
        { y: 0.58, rx: 0.53, rz: 0.4, zOffset: 0.04, chestPinch: 0.06, ao: 1.0 },
        { y: 0.8, rx: 0.58, rz: 0.41, zOffset: 0.02, chestPinch: 0.05, ao: 1.02 },
        { y: 0.96, rx: 0.42, rz: 0.32, ao: 0.88 },
        { y: 1.07, rx: 0.28, rz: 0.25, ao: 0.72 },
      ],
      22,
      armorIronAoMat
    );
    torsoFallback.add(cuirass);

    // Peto frontal esculpido en punta + Medallón Solar de 12 rayos en el pecho (centro visual del concept art)
    const breastplateShape = new THREE.Shape();
    breastplateShape.moveTo(0, 0.36);
    breastplateShape.quadraticCurveTo(0.28, 0.24, 0.32, 0.04);
    breastplateShape.quadraticCurveTo(0.18, -0.22, 0, -0.36);
    breastplateShape.quadraticCurveTo(-0.18, -0.22, -0.32, 0.04);
    breastplateShape.quadraticCurveTo(-0.28, 0.24, 0, 0.36);
    const bpGeo = new THREE.ExtrudeGeometry(breastplateShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    normalizePlanarUVs(bpGeo);
    const breastplate = new THREE.Mesh(bpGeo, armorIronMat);
    breastplate.position.set(0, 0.68, 0.38);
    const breastplateRim = new THREE.Mesh(bpGeo, agedGoldMat);
    breastplateRim.scale.set(1.04, 1.03, 0.68);
    breastplateRim.position.set(0, 0.68, 0.368);
    torsoFallback.add(breastplate, breastplateRim);

    const chestSun = buildSunburstMedallion(0.115, 12, 0.16);
    chestSun.position.set(0, 0.72, 0.465);
    torsoFallback.add(chestSun);

    // Cinturón blindado multipieza con hebilla dorada grabada
    const beltBand = buildLoftedAnatomy(
      [
        { y: -0.07, rx: 0.36, rz: 0.31, ao: 0.78 },
        { y: 0.02, rx: 0.37, rz: 0.32, ao: 0.96 },
        { y: 0.1, rx: 0.35, rz: 0.3, ao: 0.85 },
      ],
      20,
      armorIronAoMat
    );
    const beltGoldTop = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.02, 8, 22), agedGoldMat);
    beltGoldTop.rotation.x = Math.PI * 0.5;
    beltGoldTop.scale.set(1.03, 0.88, 1);
    beltGoldTop.position.y = 0.095;
    const beltGoldBot = beltGoldTop.clone();
    beltGoldBot.position.y = -0.055;
    const beltBuckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), agedGoldMat);
    beltBuckle.scale.set(1.25, 0.82, 0.42);
    beltBuckle.position.set(0, 0.02, 0.34);
    torsoFallback.add(beltBand, beltGoldTop, beltGoldBot, beltBuckle);

    // Faldón de batalla dividido (split pleated battle skirt) abriéndose al frente sobre los muslos
    for (const side of [-1, 1]) {
      const skirtPanel = buildPleatedSkirt({
        rTop: 0.36,
        rBot: 0.58,
        length: 0.68,
        pleats: 8,
        pleatDepth: 0.032,
        tatterAmp: 0.045,
        thetaStart: side > 0 ? Math.PI * 0.14 : Math.PI * 1.16,
        thetaLength: Math.PI * 0.7,
        radialSegs: 16,
        heightSegs: 12,
        mat: cloakAoMat,
      });
      skirtPanel.position.y = -0.02;
      torsoFallback.add(skirtPanel);

      // Ribete dorado curvo en el borde del faldón
      const skirtTrim = new THREE.Mesh(
        new THREE.TorusGeometry(0.49, 0.015, 6, 16, Math.PI * 0.68),
        agedGoldMat
      );
      skirtTrim.rotation.x = Math.PI * 0.5;
      skirtTrim.rotation.z = side > 0 ? -Math.PI * 0.34 : Math.PI * 0.68;
      skirtTrim.position.y = -0.52;
      torsoFallback.add(skirtTrim);
    }

    // Tabardo frontal estrecho NEGRO-ORO con emblema solar en miniatura y punta en V (idéntico al concept art)
    const tabardShape = new THREE.Shape();
    tabardShape.moveTo(-0.115, 0);
    tabardShape.lineTo(0.115, 0);
    tabardShape.lineTo(0.125, -0.66);
    tabardShape.lineTo(0, -0.84);
    tabardShape.lineTo(-0.125, -0.66);
    tabardShape.closePath();
    const tabardGeo = new THREE.ExtrudeGeometry(tabardShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    normalizePlanarUVs(tabardGeo);
    const frontTabard = new THREE.Mesh(tabardGeo, armorIronMat);
    frontTabard.position.set(0, -0.02, 0.33);
    frontTabard.rotation.x = -0.08;
    const tabardBorder = new THREE.Mesh(tabardGeo, agedGoldMat);
    tabardBorder.scale.set(1.12, 1.02, 0.65);
    tabardBorder.position.set(0, -0.02, 0.322);
    tabardBorder.rotation.x = -0.08;
    const miniSun = buildSunburstMedallion(0.036, 8, 0.055);
    miniSun.position.set(0, -0.44, 0.39);
    miniSun.rotation.x = -0.08;
    torsoFallback.add(frontTabard, tabardBorder, miniSun);

    // --- 4. CAPA MONUMENTAL DESGARRADA DE LANA OBSIDIANA CON VERTEX AO ---
    const cape = makePivot(0, 0.98, -0.32);
    const capeFallback = new THREE.Group();
    const capeOuter = buildOrganicCapeAO({
      widthTop: 1.15,
      widthBot: 2.08,
      length: 1.88,
      mat: cloakAoMat,
    });
    capeFallback.add(capeOuter);
    cape.add(capeFallback);
    torso.add(cape);

    // --- 5. HOMBRERAS-ALA GÓTICAS ALTAS (High Upturned Wing Pauldrons del Concept Art) ---
    for (const side of [-1, 1]) {
      const pauldronGrp = new THREE.Group();
      pauldronGrp.position.set(side * 0.58, 0.88, 0.02);

      // Gran ala gótica curva elevándose a ambos lados del yelmo
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, -0.14);
      wingShape.quadraticCurveTo(0.32 * side, -0.16, 0.44 * side, 0.08);
      wingShape.quadraticCurveTo(0.42 * side, 0.38, 0.28 * side, 0.62);
      wingShape.quadraticCurveTo(0.16 * side, 0.36, 0.04 * side, 0.16);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.022,
        bevelSegments: 2,
        curveSegments: 16,
      });
      wingGeo.translate(0, 0, -0.14);
      normalizePlanarUVs(wingGeo);
      const wingPlate = new THREE.Mesh(wingGeo, armorIronMat);
      wingPlate.rotation.y = -side * 0.28;
      const wingRim = new THREE.Mesh(wingGeo, agedGoldMat);
      wingRim.scale.set(1.04, 1.03, 0.88);
      wingRim.rotation.y = -side * 0.28;
      wingRim.position.y = 0.012;

      // Lama inferior articulada cubriendo el hombro
      const lowerBell = lathe(
        [
          [0.08, 0.14],
          [0.24, 0.06],
          [0.32, -0.08],
          [0.28, -0.2],
        ],
        armorIronMat,
        14
      );
      lowerBell.position.set(side * 0.14, -0.08, 0);
      lowerBell.rotation.z = -side * 0.32;

      const bellTrim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 16), agedGoldMat);
      bellTrim.rotation.x = Math.PI * 0.5;
      bellTrim.rotation.y = -side * 0.32;
      bellTrim.position.set(side * 0.16, -0.16, 0);

      pauldronGrp.add(wingPlate, wingRim, lowerBell, bellTrim);
      torsoFallback.add(pauldronGrp);
    }

    // --- 6. YELMO GÓTICO CON CORONA DE 4 CUERNOS (2 interiores altos + 2 exteriores curvos) ---
    const head = makePivot(0, 1.14, 0.05);
    const headFallback = new THREE.Group();
    head.add(headFallback);

    const helm = buildLoftedAnatomy(
      [
        { y: -0.18, rx: 0.13, rz: 0.14, ao: 0.68 },
        { y: -0.04, rx: 0.175, rz: 0.19, ao: 0.88 },
        { y: 0.1, rx: 0.195, rz: 0.21, zOffset: 0.01, ao: 0.98 },
        { y: 0.24, rx: 0.16, rz: 0.17, ao: 1.0 },
        { y: 0.38, rx: 0.05, rz: 0.06, ao: 0.96 },
      ],
      16,
      armorIronAoMat
    );

    // Cresta nasal dorada vertical + ceja gótica + visor T oscuro con brasa sutil
    const nasalCrest = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.44, 4), agedGoldMat);
    nasalCrest.position.set(0, 0.12, 0.2);
    nasalCrest.scale.set(0.65, 1, 0.9);
    const browArc = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.02, 6, 14, Math.PI * 0.72), agedGoldMat);
    browArc.rotation.x = Math.PI * 0.5;
    browArc.rotation.z = Math.PI * 0.14;
    browArc.position.set(0, 0.08, 0.04);
    const visorSlit = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.013, 6, 14, Math.PI * 0.48), visorEmberMat);
    visorSlit.rotation.x = Math.PI * 0.5;
    visorSlit.rotation.z = Math.PI * 0.26;
    visorSlit.position.set(0, 0.03, 0.045);

    headFallback.add(helm, nasalCrest, browArc, visorSlit);

    // 4 CUERNOS DE LA CORONA (2 agujas internas altas + 2 cuernos externos abiertos, fieles al concept art)
    for (const side of [-1, 1]) {
      // Cuerno interno alto casi vertical ligeramente curvado hacia adentro
      const innerHorn = buildTaperedHorn(
        [
          new THREE.Vector3(side * 0.09, 0.18, 0.04),
          new THREE.Vector3(side * 0.14, 0.48, 0.06),
          new THREE.Vector3(side * 0.18, 0.78, 0.02),
          new THREE.Vector3(side * 0.15, 1.06, -0.02),
        ],
        0.044,
        agedGoldMat
      );
      // Cuerno externo amplio barriendo hacia afuera y arriba
      const outerHorn = buildTaperedHorn(
        [
          new THREE.Vector3(side * 0.15, 0.14, 0.02),
          new THREE.Vector3(side * 0.34, 0.28, 0.04),
          new THREE.Vector3(side * 0.48, 0.54, -0.02),
          new THREE.Vector3(side * 0.5, 0.82, -0.06),
        ],
        0.042,
        agedGoldMat
      );
      headFallback.add(innerHorn, outerHorn);
    }
    torso.add(head);

    // Halo celestial ultrafino de latón con meridiano vertical (exacto al fondo del concept art)
    const halo = new THREE.Group();
    halo.position.set(0, 1.18, -0.46);
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.011, 8, 48), celestialHaloMat);
    const meridianLine = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 2.5, 6), celestialHaloMat);
    halo.add(outerHalo, meridianLine);
    torso.add(halo);

    // --- 7. BRAZO DERECHO + GRAN HACHA SOLAR DE HOJA ÚNICA CON RAYOS DORADOS (Fiel al Concept Art) ---
    const rightArm = makePivot(0.72, 0.72, 0.04);
    const armRFallback = new THREE.Group();
    const rUpper = buildLoftedAnatomy(
      [
        { y: 0.02, rx: 0.135, rz: 0.14, ao: 0.72 },
        { y: -0.22, rx: 0.15, rz: 0.155, ao: 0.94 },
        { y: -0.5, rx: 0.12, rz: 0.125, ao: 0.85 },
      ],
      14,
      gambesonAoMat
    );
    const rElbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 1), agedGoldMat);
    rElbow.position.set(0.03, -0.52, -0.03);
    armRFallback.add(rUpper, rElbow);
    rightArm.add(armRFallback);
    const rightForearm = makePivot(0, -0.54, 0);
    const forearmRFallback = new THREE.Group();
    const rGauntlet = buildLoftedAnatomy(
      [
        { y: 0.02, rx: 0.13, rz: 0.135, ao: 0.82 },
        { y: -0.2, rx: 0.145, rz: 0.15, ao: 0.98 },
        { y: -0.46, rx: 0.115, rz: 0.12, ao: 0.88 },
      ],
      14,
      armorIronAoMat
    );
    const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.02, 8, 14), agedGoldMat);
    rCuff.rotation.x = Math.PI * 0.5;
    rCuff.position.y = -0.44;
    const rFist = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 1), armorIronMat);
    rFist.position.set(0, -0.5, 0.04);
    forearmRFallback.add(rGauntlet, rCuff, rFist);

    // GRAN HACHA SOLAR DE HOJA ÚNICA (Blender CLI GLB con fallback procedural instantáneo)
    const weaponPivot = makePivot(0, -0.48, 0.1);
    const axeFallback = new THREE.Group();
    const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 2.86, 12), armorIronMat);
    axeShaft.position.y = 0.66;

    // 3 collares esculpidos de bronce + pomo diamante abajo + punta piramidal arriba
    for (const gy of [-0.62, -0.18, 0.22, 1.18, 1.54, 1.94]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.018, 8, 14), agedGoldMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.y = gy;
      axeFallback.add(collar);
    }
    const axePommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), agedGoldMat);
    axePommel.scale.set(0.95, 1.55, 0.95);
    axePommel.position.y = -0.82;
    const axeTopSpike = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.42, 4), agedGoldMat);
    axeTopSpike.position.set(0, 2.24, 0);
    axeTopSpike.rotation.y = Math.PI * 0.25;

    // Hoja ÚNICA monumental en media luna (+X) con cuerpo obsidiana, filo plateado bruñido y 9 rayos solares dorados
    const bladeBodyShape = new THREE.Shape();
    bladeBodyShape.moveTo(0.05, 0.44);
    bladeBodyShape.quadraticCurveTo(0.46, 0.48, 0.78, 0.76);
    bladeBodyShape.quadraticCurveTo(1.06, 0.36, 1.12, 0.0);
    bladeBodyShape.quadraticCurveTo(1.06, -0.38, 0.76, -0.78);
    bladeBodyShape.quadraticCurveTo(0.46, -0.48, 0.05, -0.44);
    bladeBodyShape.closePath();

    const bladeBodyGeo = new THREE.ExtrudeGeometry(bladeBodyShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 18,
    });
    bladeBodyGeo.translate(0, 0, -0.022);
    normalizePlanarUVs(bladeBodyGeo);
    const axeBladeBody = new THREE.Mesh(bladeBodyGeo, armorIronMat);
    axeBladeBody.position.set(0, 1.56, 0);

    // Filo curvo de acero bruñido más ancho en el borde cortante exterior
    const edgeShape = new THREE.Shape();
    edgeShape.moveTo(0.72, 0.72);
    edgeShape.quadraticCurveTo(1.06, 0.36, 1.14, 0.0);
    edgeShape.quadraticCurveTo(1.06, -0.38, 0.7, -0.74);
    edgeShape.lineTo(0.84, -0.86);
    edgeShape.quadraticCurveTo(1.24, -0.42, 1.32, 0.0);
    edgeShape.quadraticCurveTo(1.24, 0.42, 0.86, 0.84);
    edgeShape.closePath();
    const edgeGeo = new THREE.ExtrudeGeometry(edgeShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 18,
    });
    edgeGeo.translate(0, 0, -0.012);
    normalizePlanarUVs(edgeGeo);
    const axeCuttingEdge = new THREE.Mesh(edgeGeo, honedEdgeMat);
    axeCuttingEdge.position.set(0, 1.56, 0);

    // Doble arco de bronce separando el filo del cuerpo de la hoja
    const grooveArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.02, 6, 22, Math.PI * 0.68),
      agedGoldMat
    );
    grooveArc.position.set(0.18, 1.56, 0);
    grooveArc.rotation.z = -Math.PI * 0.34;

    // Medio-Sol dorado con 9 rayos afilados en alto relieve sobre AMBAS caras de la hoja
    const halfSunHub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.115, 16), agedGoldMat);
    halfSunHub.rotation.x = Math.PI * 0.5;
    halfSunHub.position.set(0.08, 1.56, 0);
    axeFallback.add(halfSunHub);

    const sunRayGeo = new THREE.ConeGeometry(0.036, 0.68, 4);
    for (let i = 0; i < 9; i++) {
      const f = i / 8; // 0..1
      const ang = -Math.PI * 0.36 + f * Math.PI * 0.72;
      const isCenter = i === 4;
      const dist = 0.46 + (isCenter ? 0.08 : 0);
      for (const zSide of [-1, 1]) {
        const ray = new THREE.Mesh(sunRayGeo, agedGoldMat);
        ray.scale.set(1, isCenter ? 1.24 : 0.96, 0.52);
        ray.position.set(0.08 + Math.cos(ang) * dist, 1.56 + Math.sin(ang) * dist, zSide * 0.044);
        ray.rotation.z = ang - Math.PI * 0.5;
        axeFallback.add(ray);
      }
    }

    axeFallback.add(axeShaft, axePommel, axeTopSpike, axeBladeBody, axeCuttingEdge, grooveArc);
    weaponPivot.add(axeFallback);
    rightForearm.add(forearmRFallback, weaponPivot);
    rightArm.add(rightForearm);
    torso.add(rightArm);

    // --- 8. BRAZO IZQUIERDO + BRAZAL GÓTICO ESCULPIDO EN DIAMANTE (fiel al concept art) ---
    const leftArm = makePivot(-0.72, 0.72, 0.04);
    const armLFallback = new THREE.Group();
    const lUpper = buildLoftedAnatomy(
      [
        { y: 0.02, rx: 0.135, rz: 0.14, ao: 0.72 },
        { y: -0.22, rx: 0.15, rz: 0.155, ao: 0.94 },
        { y: -0.5, rx: 0.12, rz: 0.125, ao: 0.85 },
      ],
      14,
      gambesonAoMat
    );
    const lElbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 1), agedGoldMat);
    lElbow.position.set(-0.03, -0.52, -0.03);
    armLFallback.add(lUpper, lElbow);
    leftArm.add(armLFallback);
    const leftForearm = makePivot(0, -0.54, 0);
    const forearmLFallback = new THREE.Group();
    const lGauntlet = buildLoftedAnatomy(
      [
        { y: 0.02, rx: 0.13, rz: 0.135, ao: 0.82 },
        { y: -0.2, rx: 0.15, rz: 0.155, ao: 0.98 },
        { y: -0.46, rx: 0.115, rz: 0.12, ao: 0.88 },
      ],
      14,
      armorIronAoMat
    );
    // Escudo-brazal gótico en diamante con ribete dorado en el antebrazo izquierdo (exacto al concept art)
    const vambraceShape = new THREE.Shape();
    vambraceShape.moveTo(0, 0.24);
    vambraceShape.lineTo(0.16, 0.08);
    vambraceShape.lineTo(0.13, -0.14);
    vambraceShape.lineTo(0, -0.24);
    vambraceShape.lineTo(-0.13, -0.14);
    vambraceShape.lineTo(-0.16, 0.08);
    vambraceShape.closePath();
    const vambraceGeo = new THREE.ExtrudeGeometry(vambraceShape, {
      depth: 0.048,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    normalizePlanarUVs(vambraceGeo);
    const lVambracePlate = new THREE.Mesh(vambraceGeo, armorIronMat);
    lVambracePlate.position.set(-0.13, -0.2, 0.02);
    lVambracePlate.rotation.y = -Math.PI * 0.48;
    const lVambraceRim = new THREE.Mesh(vambraceGeo, agedGoldMat);
    lVambraceRim.scale.set(1.08, 1.05, 0.72);
    lVambraceRim.position.set(-0.12, -0.2, 0.02);
    lVambraceRim.rotation.y = -Math.PI * 0.48;

    const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.02, 8, 14), agedGoldMat);
    lCuff.rotation.x = Math.PI * 0.5;
    lCuff.position.y = -0.44;
    const lFist = new THREE.Mesh(new THREE.OctahedronGeometry(0.115, 1), armorIronMat);
    lFist.scale.set(0.95, 1.15, 1.05);
    lFist.position.set(0, -0.52, 0.02);

    forearmLFallback.add(lGauntlet, lVambracePlate, lVambraceRim, lCuff, lFist);
    leftForearm.add(forearmLFallback);
    leftArm.add(leftForearm);
    torso.add(leftArm);

    root.scale.setScalar(2.25);

    const bossRig = finalizeRig(
      root,
      body,
      {
        torso,
        head,
        leftLeg: leftLegRig.leg,
        rightLeg: rightLegRig.leg,
        leftShin: leftLegRig.shin,
        rightShin: rightLegRig.shin,
        leftArm,
        rightArm,
        leftForearm,
        rightForearm,
        weaponPivot,
        cape,
        halo,
      },
      ownedMats
    );
    attachGlbWeapon('/models/archon_solar_axe.glb', weaponPivot, axeFallback, bossRig);
    attachModularHeroGlb(
      '/models/archon_boss.glb',
      {
        Archon_Torso: { pivot: torso, fallback: torsoFallback },
        Archon_Head: { pivot: head, fallback: headFallback },
        Archon_Cape: { pivot: cape, fallback: capeFallback },
        Archon_ArmL: { pivot: leftArm, fallback: armLFallback },
        Archon_ForearmL: { pivot: leftForearm, fallback: forearmLFallback },
        Archon_ArmR: { pivot: rightArm, fallback: armRFallback },
        Archon_ForearmR: { pivot: rightForearm, fallback: forearmRFallback },
        Archon_LegL: { pivot: leftLegRig.leg, fallback: leftLegRig.legFallback },
        Archon_ShinL: { pivot: leftLegRig.shin, fallback: leftLegRig.shinFallback },
        Archon_LegR: { pivot: rightLegRig.leg, fallback: rightLegRig.legFallback },
        Archon_ShinR: { pivot: rightLegRig.shin, fallback: rightLegRig.shinFallback },
      },
      bossRig
    );
    return bossRig;
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (kind === 'wisp' || kind === 'wraith') {
    // Espectro de Hollín/Brasa (wisp) y Espectro de Ceniza/Jade (wraith) — Blender CLI GLB + fallback procedural
    const isWraith = kind === 'wraith';
    const robeMat = isWraith ? m.ashCloth : m.obsidian;
    const eyeMat = isWraith ? m.jadeGlow : m.crimsonGlow;

    const bodyFallback = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.9, 6), robeMat);
    torso.position.y = 1.05;
    torso.rotation.x = Math.PI;
    const shroud = makeDrapedSheet(0.56, 0.34, 1.15, 0.16, 0.05, true, robeMat);
    shroud.position.set(0, 1.48, -0.08);
    const cowl = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 6), robeMat);
    cowl.position.set(0, 1.62, 0.04);
    cowl.rotation.x = 0.24;
    const voidFace = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), m.obsidian);
    voidFace.position.set(0, 1.46, 0.1);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eyeL.position.set(-0.06, 1.47, 0.22);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    bodyFallback.add(torso, shroud, cowl, voidFace, eyeL, eyeR);

    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), robeMat);
      sh.position.set(side * 0.34, 1.38, 0);
      sh.rotation.z = -side * 1.1;
      bodyFallback.add(sh);
    }
    body.add(bodyFallback);

    const leftArm = makePivot(-0.34, 1.24, 0.06);
    const armLFallback = new THREE.Group();
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.46, 5), m.bone);
    claw.rotation.x = Math.PI * 0.45;
    claw.position.set(0, -0.08, 0.22);
    armLFallback.add(claw);
    leftArm.add(armLFallback);

    const rightArm = makePivot(0.34, 1.24, 0.06);
    const armRFallback = new THREE.Group();
    armRFallback.add(claw.clone());
    rightArm.add(armRFallback);
    body.add(leftArm, rightArm);

    const spectralRig = finalizeRig(root, body, { leftArm, rightArm });
    const prefix = isWraith ? 'Wraith' : 'Wisp';
    attachModularHeroGlb(
      isWraith ? '/models/wraith_enemy.glb' : '/models/wisp_enemy.glb',
      {
        [`${prefix}_Body`]: { pivot: body, fallback: bodyFallback },
        [`${prefix}_ArmL`]: { pivot: leftArm, fallback: armLFallback },
        [`${prefix}_ArmR`]: { pivot: rightArm, fallback: armRFallback },
      },
      spectralRig
    );
    return spectralRig;
  }

  if (kind === 'acolyte') {
    // Acólito Fanático (Blender CLI GLB con fallback procedural instantáneo)
    const leftLeg = makePivot(-0.14, 0.66, 0);
    const legLFallback = new THREE.Group();
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.64, 8), m.obsidian);
    ll.position.y = -0.32;
    legLFallback.add(ll);
    leftLeg.add(legLFallback);

    const rightLeg = makePivot(0.14, 0.66, 0);
    const legRFallback = new THREE.Group();
    legRFallback.add(ll.clone());
    rightLeg.add(legRFallback);
    body.add(leftLeg, rightLeg);

    const bodyFallback = new THREE.Group();
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.92, 8), m.obsidian);
    tunic.position.y = 0.94;
    const mantle = makeDrapedSheet(0.56, 0.62, 0.95, 0.16, 0.03, false, m.ashCloth);
    mantle.position.set(0, 1.42, -0.06);
    const stole = makeDrapedSheet(0.16, 0.14, 0.72, 0.02, 0.01, true, m.crimsonCloth);
    stole.position.set(0, 1.34, 0.24);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.48, 7), m.ashCloth);
    hood.position.set(0, 1.64, 0.05);
    hood.rotation.x = 0.3;
    const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), m.bone);
    skull.position.set(0, 1.46, 0.14);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), m.crimsonGlow);
    eyeL.position.set(-0.045, 1.47, 0.25);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.045;
    bodyFallback.add(tunic, mantle, stole, hood, skull, eyeL, eyeR);
    body.add(bodyFallback);

    const leftArm = makePivot(-0.32, 1.28, 0.04);
    const armLFallback = new THREE.Group();
    leftArm.add(armLFallback);

    const rightArm = makePivot(0.32, 1.28, 0.04);
    const armRFallback = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.44, 6), m.ashCloth);
    arm.position.y = -0.22;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.09), m.steelBright);
    blade.rotation.x = Math.PI * 0.42;
    blade.position.set(0, -0.44, 0.22);
    armRFallback.add(arm, blade);
    rightArm.add(armRFallback);
    body.add(leftArm, rightArm);

    const acolyteRig = finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm });
    attachModularHeroGlb(
      '/models/acolyte_enemy.glb',
      {
        Acolyte_Body: { pivot: body, fallback: bodyFallback },
        Acolyte_LegL: { pivot: leftLeg, fallback: legLFallback },
        Acolyte_LegR: { pivot: rightLeg, fallback: legRFallback },
        Acolyte_ArmL: { pivot: leftArm, fallback: armLFallback },
        Acolyte_ArmR: { pivot: rightArm, fallback: armRFallback },
      },
      acolyteRig
    );
    return acolyteRig;
  }

  if (kind === 'cultist') {
    // =========================================================================
    // MONJE ESQUELETO — Túnica monástica con capucha, cráneo óseo y orbe lento
    // =========================================================================
    const ownedMats: THREE.Material[] = [];
    const trackMat = <T extends THREE.Material>(mat: T): T => {
      ownedMats.push(mat);
      return mat;
    };

    const monkRobeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x352e28,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.44, 0.44),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.92,
        metalness: 0.03,
        side: THREE.DoubleSide,
        vertexColors: true,
        flatShading: false,
      })
    );
    const monkHoodMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x26211d,
        normalMap: m.ashCloth.normalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: m.ashCloth.roughnessMap,
        roughness: 0.94,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const boneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9d0bc,
        roughness: 0.64,
        metalness: 0.05,
      })
    );
    const ropeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8a7554,
        roughness: 0.85,
        metalness: 0.04,
      })
    );
    const evilPurpleMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x6b21a8,
        emissive: 0x9333ea,
        emissiveIntensity: 1.45,
        roughness: 0.25,
        metalness: 0.1,
      })
    );

    // Túnica de monje plisada hasta el suelo
    const robe = buildPleatedSkirt({
      rTop: 0.24,
      rBot: 0.46,
      length: 1.33,
      pleats: 8,
      pleatDepth: 0.028,
      radialSegs: 22,
      heightSegs: 10,
      tatterAmp: 0.032,
      mat: monkRobeMat,
    });
    robe.position.y = 1.38;
    // Cordón de monje en la cintura + faja colgante
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 6, 18), ropeMat);
    belt.rotation.x = Math.PI * 0.5;
    belt.position.y = 0.94;
    const sash = makeDrapedSheet(0.08, 0.1, 0.55, 0.02, 0.01, false, ropeMat);
    sash.position.set(-0.1, 0.92, 0.26);

    // Escapulario / manto corto de hombros
    const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.42, 0.36, 14, 1, true), monkHoodMat);
    cowl.position.y = 1.34;
    body.add(robe, belt, sash, cowl);

    // Cabeza: Cráneo esquelético asomando bajo capucha de monje
    const head = makePivot(0, 1.56, 0.02);
    const skull = buildSculptedSkull(boneMat, m.obsidian, evilPurpleMat, 0.92);
    // Capucha profunda cubriendo parte trasera y superior del cráneo
    const hoodBack = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
      monkHoodMat
    );
    hoodBack.rotation.x = -0.35;
    hoodBack.position.set(0, 0.05, -0.04);
    const hoodPeak = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.28, 8), monkHoodMat);
    hoodPeak.position.set(0, 0.17, -0.17);
    hoodPeak.rotation.x = -0.95;
    head.add(skull, hoodBack, hoodPeak);
    body.add(head);

    // Brazos con mangas anchas de monje + manos óseas
    const leftArm = makePivot(-0.34, 1.32, 0);
    const lSleeve = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 9, 1, true), monkRobeMat);
    lSleeve.position.y = -0.18;
    const lBone = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.42, 6), boneMat);
    lBone.position.y = -0.22;
    leftArm.add(lSleeve, lBone);

    const rightArm = makePivot(0.34, 1.32, 0);
    const rSleeve = lSleeve.clone();
    const rBone = lBone.clone();
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 1.85, 7), ropeMat);
    staff.position.set(0, -0.05, 0.16);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), evilPurpleMat);
    orb.position.set(0, 0.92, 0.16);
    rightArm.add(rSleeve, rBone, staff, orb);
    body.add(leftArm, rightArm);

    return finalizeRig(root, body, { head, leftArm, rightArm }, ownedMats);
  }

  // golem — Centinela de Ceniza y Obsidiana (Blender CLI GLB con fallback procedural instantáneo)
  root.scale.setScalar(1.38);
  const leftLeg = makePivot(-0.3, 0.82, 0);
  const legLFallback = new THREE.Group();
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.76, 0.3), m.slateStone);
  ll.position.y = -0.38;
  const lFoot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), m.obsidian);
  lFoot.position.set(0, -0.74, 0.06);
  legLFallback.add(ll, lFoot);
  leftLeg.add(legLFallback);

  const rightLeg = makePivot(0.3, 0.82, 0);
  const legRFallback = new THREE.Group();
  legRFallback.add(ll.clone(), lFoot.clone());
  rightLeg.add(legRFallback);
  body.add(leftLeg, rightLeg);

  const bodyFallback = new THREE.Group();
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), m.slateStone);
  torso.position.y = 1.32;
  torso.scale.set(1.22, 1.05, 0.82);
  const slabL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.44), m.slateStone);
  slabL.position.set(-0.52, 1.62, 0);
  slabL.rotation.z = 0.25;
  const slabR = slabL.clone();
  slabR.position.x = 0.52;
  slabR.rotation.z = -0.25;
  const runeCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), m.goldGlow);
  runeCore.position.set(0, 1.32, 0.42);
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), m.obsidian);
  head.position.set(0, 1.86, 0.1);
  const eyeBar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.08), m.goldGlow);
  eyeBar.position.set(0, 1.88, 0.28);
  bodyFallback.add(torso, slabL, slabR, runeCore, head, eyeBar);
  body.add(bodyFallback);

  const makeStoneArm = (x: number) => {
    const arm = makePivot(x, 1.54, 0);
    const armFallback = new THREE.Group();
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.24), m.slateStone);
    upper.position.y = -0.24;
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), m.slateStone);
    fist.position.y = -0.64;
    armFallback.add(upper, fist);
    arm.add(armFallback);
    return { arm, armFallback };
  };
  const leftArmRig = makeStoneArm(-0.74);
  const rightArmRig = makeStoneArm(0.74);
  body.add(leftArmRig.arm, rightArmRig.arm);

  const golemRig = finalizeRig(root, body, {
    leftLeg,
    rightLeg,
    leftArm: leftArmRig.arm,
    rightArm: rightArmRig.arm,
  });
  attachModularHeroGlb(
    '/models/golem_enemy.glb',
    {
      Golem_Body: { pivot: body, fallback: bodyFallback },
      Golem_LegL: { pivot: leftLeg, fallback: legLFallback },
      Golem_LegR: { pivot: rightLeg, fallback: legRFallback },
      Golem_ArmL: { pivot: leftArmRig.arm, fallback: leftArmRig.armFallback },
      Golem_ArmR: { pivot: rightArmRig.arm, fallback: rightArmRig.armFallback },
    },
    golemRig
  );
  return golemRig;
}

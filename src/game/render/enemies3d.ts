import * as THREE from 'three';
import type { EnemyKind } from '../core/entities';
import { buildVaelenRig } from './heroes3d';
import {
  finalizeRig,
  lathe,
  makeDrapedSheet,
  makePivot,
  type Rig3D,
  type SharedMaterials,
} from './materials3d';

export function buildEnemyRig(kind: EnemyKind, m: SharedMaterials): Rig3D {
  if (kind === 'miniboss') {
    const rig = buildVaelenRig(m);
    rig.root.scale.setScalar(1.55);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 10, 18), m.goldGlow);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 0.18;
    (rig.head ?? rig.body).add(crown);
    return finalizeRig(rig.root, rig.body, {
      rollPivot: rig.rollPivot,
      torso: rig.torso,
      head: rig.head,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftShin: rig.leftShin,
      rightShin: rig.rightShin,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      leftForearm: rig.leftForearm,
      rightForearm: rig.rightForearm,
      weaponPivot: rig.weaponPivot,
      cape: rig.cape,
    });
  }

  if (kind === 'boss') {
    // Arconte del Solsticio — Soberano del Último Eclipse (silueta colosal Battle Axe + paleta Solsticio Oro/Negro/Blanco)
    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const ownedMats: THREE.Material[] = [];
    const trackMat = <T extends THREE.Material>(mat: T): T => {
      ownedMats.push(mat);
      return mat;
    };

    // Paleta PBR del Solsticio: Obsidiana forjada negra + Alabastro/Blanco Eclipse + Oro Solar incandescente
    const darkusPlate = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2a33,
        normalMap: m.steelDark.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: m.steelDark.roughnessMap,
        roughness: 0.34,
        metalness: 0.68,
      })
    );
    const darkusViolet = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6dfd3,
        emissive: 0x3b362e,
        emissiveIntensity: 0.22,
        roughness: 0.38,
        metalness: 0.28,
      })
    );
    const hornCrimson = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xebcb86,
        emissive: 0x5c3c0e,
        emissiveIntensity: 0.38,
        roughness: 0.28,
        metalness: 0.62,
      })
    );
    const rubyCoreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8e6,
        emissive: 0xf5b342,
        emissiveIntensity: 1.48,
        roughness: 0.14,
        metalness: 0.2,
      })
    );
    const violetGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf7f5f0,
        emissive: 0xe6dfd3,
        emissiveIntensity: 1.25,
        roughness: 0.18,
        metalness: 0.15,
      })
    );
    const trimGold = m.bronze;

    // --- PIERNAS ACORAZADAS DE COLOSO ---
    const makeBossLeg = (side: number) => {
      const leg = makePivot(side * 0.26, 0.88, 0);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.48, 8), darkusPlate);
      thigh.position.y = -0.22;
      const knee = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), trimGold);
      knee.scale.set(1.0, 1.15, 0.9);
      knee.position.set(0, -0.46, 0.08);
      const shin = makePivot(0, -0.46, 0);
      const greave = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.46, 8), darkusPlate);
      greave.position.y = -0.23;
      const greaveFin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 4), hornCrimson);
      greaveFin.position.set(side * 0.14, -0.2, -0.02);
      greaveFin.rotation.z = -side * 0.65;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.36), m.obsidian);
      boot.position.set(0, -0.45, 0.06);
      const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.38), trimGold);
      bootTrim.position.set(0, -0.41, 0.06);
      shin.add(greave, greaveFin, boot, bootTrim);
      leg.add(thigh, knee, shin);
      return { leg, shin };
    };
    const leftLegRig = makeBossLeg(-1);
    const rightLegRig = makeBossLeg(1);
    body.add(leftLegRig.leg, rightLegRig.leg);

    // --- TORSO COLOSAL CON NÚCLEO RUBÍ, COSTILLAS DARKUS Y FALDONES DORADOS ---
    const torso = makePivot(0, 0.92, 0);
    body.add(torso);

    // Cintura blindada + faldón central y tassets laterales con bordes dorados (firma de Vladitor)
    const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.34, 8), darkusViolet);
    waistCore.position.y = 0.08;
    const beltBand = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.42, 0.16, 8), darkusPlate);
    beltBand.position.y = 0.02;
    const beltGoldTop = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.028, 6, 16), trimGold);
    beltGoldTop.rotation.x = Math.PI * 0.5;
    beltGoldTop.position.y = 0.1;
    const beltGoldBot = beltGoldTop.clone();
    beltGoldBot.position.y = -0.06;
    torso.add(waistCore, beltBand, beltGoldTop, beltGoldBot);

    // Faldón frontal acorazado (panel oscuro + tiras moradas + bordes dorados gruesos)
    const frontTabard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.78, 0.07), darkusPlate);
    frontTabard.position.set(0, -0.42, 0.36);
    frontTabard.rotation.x = -0.14;
    const frontTabardCenter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.74, 0.082), darkusViolet);
    frontTabardCenter.position.set(0, -0.42, 0.365);
    frontTabardCenter.rotation.x = -0.14;
    for (const side of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.8, 0.085), trimGold);
      trim.position.set(side * 0.175, -0.42, 0.365);
      trim.rotation.x = -0.14;
      torso.add(trim);
    }
    torso.add(frontTabard, frontTabardCenter);

    // Tassets laterales acorazados con borde dorado
    for (const side of [-1, 1]) {
      const tasset = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 0.38), darkusPlate);
      tasset.position.set(side * 0.38, -0.34, 0.02);
      tasset.rotation.z = side * 0.24;
      const tassetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.055, 0.4), trimGold);
      tassetTrim.position.set(side * 0.43, -0.62, 0.02);
      tassetTrim.rotation.z = side * 0.24;
      torso.add(tasset, tassetTrim);
    }

    // Abdomen acanalado con costillas oscuras sobre energía violeta (exacto a la referencia)
    const midriff = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.34, 8), darkusViolet);
    midriff.position.y = 0.3;
    torso.add(midriff);
    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.26, 0.14), m.obsidian);
      rib.position.set(r * 0.105, 0.31, 0.33 - Math.abs(r) * 0.03);
      torso.add(rib);
    }

    // Coraza pectoral masiva en V + bordes dorados + gran gema rubí carmesí en el pecho
    const chestMain = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.56, 8), darkusPlate);
    chestMain.scale.set(1.12, 1.0, 0.86);
    chestMain.position.set(0, 0.68, 0.02);
    torso.add(chestMain);

    // Filigrana dorada en V en el pecho
    for (const side of [-1, 1]) {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.44, 0.08), trimGold);
      vBar.position.set(side * 0.22, 0.64, 0.42);
      vBar.rotation.z = side * 0.68;
      const upperCollar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.12), trimGold);
      upperCollar.position.set(side * 0.26, 0.9, 0.34);
      upperCollar.rotation.z = -side * 0.24;
      torso.add(vBar, upperCollar);
    }

    // Gran Gema Rubí Carmesí en el centro del pecho (icónica de Battle Axe Vladitor)
    const rubyBezel = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.036, 8, 18), trimGold);
    rubyBezel.scale.set(1.25, 0.88, 1.0);
    rubyBezel.position.set(0, 0.78, 0.44);
    const rubyCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), rubyCoreMat);
    rubyCore.scale.set(1.22, 0.82, 0.62);
    rubyCore.position.set(0, 0.78, 0.48);
    torso.add(rubyBezel, rubyCore);

    // Capa trasera oscura con caída majestuosa
    const cape = makePivot(0, 0.9, -0.34);
    const capeSheet = makeDrapedSheet(0.95, 1.42, 1.65, 0.22, 0.06, true, m.obsidian);
    cape.add(capeSheet);
    torso.add(cape);

    // --- HOMBRERAS COLOSALES DE VLADITOR (púrpura + placas negras + crestas carmesí) ---
    for (const side of [-1, 1]) {
      const pauldronGrp = new THREE.Group();
      pauldronGrp.position.set(side * 0.72, 0.86, 0);

      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), darkusViolet);
      dome.scale.set(1.18, 0.92, 1.08);
      const outerPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.26, 0.56), darkusPlate);
      outerPlate.position.set(side * 0.1, 0.12, 0);
      outerPlate.rotation.z = -side * 0.34;
      const plateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.58), trimGold);
      plateTrim.position.set(side * 0.12, -0.02, 0);
      plateTrim.rotation.z = -side * 0.34;

      // Crestas rojas arqueadas sobre la hombrera (como en la imagen de referencia)
      const crestMain = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 6, 14, Math.PI * 0.85), hornCrimson);
      crestMain.position.set(side * 0.06, 0.16, 0);
      crestMain.rotation.z = side > 0 ? -0.45 : Math.PI - 0.9;
      crestMain.rotation.y = Math.PI * 0.5;

      const shoulderSpike = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.52, 5), hornCrimson);
      shoulderSpike.position.set(side * 0.28, 0.36, -0.04);
      shoulderSpike.rotation.z = -side * 0.58;

      const backFin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.08), hornCrimson);
      backFin.position.set(side * 0.18, 0.34, -0.22);
      backFin.rotation.z = -side * 0.35;

      pauldronGrp.add(dome, outerPlate, plateTrim, crestMain, shoulderSpike, backFin);
      torso.add(pauldronGrp);
    }

    // --- YELMO CON CUERNOS SEGMENTADOS GIGANTES CARMESÍ (firma visual de Vladitor) ---
    const head = makePivot(0, 1.08, 0.06);

    const helmBase = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), darkusPlate);
    helmBase.scale.set(0.96, 1.06, 1.05);
    const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.26), darkusPlate);
    browRidge.position.set(0, 0.07, 0.14);
    const jawGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.18, 6), m.obsidian);
    jawGuard.position.set(0, -0.1, 0.08);
    // Cresta metálica central plateada/bronce entre los cuernos
    const centerCrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.14), m.steelBright);
    centerCrest.position.set(0, 0.22, 0.08);
    // Visor rojo ardiente amenazante
    const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.08), rubyCoreMat);
    visorSlit.position.set(0, 0.01, 0.23);
    head.add(helmBase, browRidge, jawGuard, centerCrest, visorSlit);

    // Cuernos principales gigantes curvos y segmentados en carmesí (curva continua sin huecos)
    for (const side of [-1, 1]) {
      const hornSegs = 8;
      let prevX = side * 0.14;
      let prevY = 0.14;
      let prevZ = 0.02;
      for (let s = 1; s <= hornSegs; s++) {
        const f = s / hornSegs;
        const hx = side * (0.14 + Math.sin(f * Math.PI * 0.72) * 0.36);
        const hy = 0.14 + f * 0.92;
        const hz = 0.02 + Math.sin(f * Math.PI * 0.55) * 0.1 - f * 0.08;

        const dx = hx - prevX;
        const dy = hy - prevY;
        const dz = hz - prevZ;
        const segLen = Math.hypot(dx, dy, dz) * 1.18; // solapamiento para curva continua sin huecos
        const radBot = 0.082 * (1 - ((s - 1) / hornSegs) * 0.78);
        const radTop = Math.max(0.008, 0.082 * (1 - f * 0.82));

        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(radTop, radBot, segLen, 8),
          hornCrimson
        );
        seg.position.set((prevX + hx) * 0.5, (prevY + hy) * 0.5, (prevZ + hz) * 0.5);
        seg.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(dx, dy, dz).normalize()
        );
        head.add(seg);

        // Aro oscuro de segmentación ceñido alrededor del cuerno
        if (s < hornSegs) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(radTop * 1.03, 0.011, 5, 10), m.obsidian);
          ring.position.set(hx, hy, hz);
          ring.quaternion.copy(seg.quaternion);
          ring.rotateX(Math.PI * 0.5);
          head.add(ring);
        }

        prevX = hx;
        prevY = hy;
        prevZ = hz;
      }

      // Cuernos secundarios inferiores (flancos de las mejillas, tal como en la referencia)
      const lowerHorn = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.42, 7), hornCrimson);
      lowerHorn.position.set(side * 0.32, 0.08, 0.02);
      lowerHorn.rotation.z = -side * 1.18;
      lowerHorn.rotation.y = side * 0.22;
      head.add(lowerHorn);
    }
    torso.add(head);

    // Halo rúnico Darkus giratorio detrás de la espalda (más sutil, dejando protagonismo a los cuernos)
    const halo = new THREE.Group();
    halo.position.set(0, 1.18, -0.44);
    const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.028, 8, 32), violetGlowMat);
    const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.022, 8, 28), trimGold);
    halo.add(outerHalo, innerHalo);
    for (let s = 0; s < 6; s++) {
      const a = (Math.PI * 2 * s) / 6;
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), rubyCoreMat);
      shard.position.set(Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0);
      halo.add(shard);
    }
    torso.add(halo);

    // --- BRAZO DERECHO + COLOSAL HACHA DE BATALLA (BATTLE AXE VLADITOR) ---
    const rightArm = makePivot(0.74, 0.72, 0.04);
    const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.56, 8), darkusViolet);
    rUpper.position.y = -0.26;
    const rightForearm = makePivot(0, -0.54, 0);
    const rGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.54, 8), darkusPlate);
    rGauntlet.position.y = -0.24;
    const rCuff = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 6, 12), trimGold);
    rCuff.rotation.x = Math.PI * 0.5;
    rCuff.position.y = -0.46;
    // 3 púas/aletas carmesí en el guantelete (visibles en la referencia)
    for (let f = 0; f < 3; f++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24 - f * 0.03, 4), hornCrimson);
      fin.position.set(0.18, -0.14 - f * 0.13, -0.02);
      fin.rotation.z = -1.2;
      rightForearm.add(fin);
    }

    // Hacha de Batalla Monumental (Battle Axe)
    const weaponPivot = makePivot(0, -0.48, 0.1);
    const axeShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 2.55, 10), m.obsidian);
    axeShaft.position.y = 0.65;
    const axePommel = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 5), trimGold);
    axePommel.position.y = -0.72;
    axePommel.rotation.x = Math.PI;
    const axeCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.26, 8), trimGold);
    axeCollar.position.y = 1.62;
    const axeHubCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), rubyCoreMat);
    axeHubCore.position.set(0, 1.64, 0);

    // Doble hoja gigante en media luna de obsidiana + filo carmesí + ribete dorado
    for (const side of [-1, 1]) {
      const bladeScale = side > 0 ? 1.0 : 0.78;
      const axeBlade = new THREE.Mesh(
        new THREE.BoxGeometry(0.74 * bladeScale, 0.96 * bladeScale, 0.055),
        darkusPlate
      );
      axeBlade.position.set(side * 0.42 * bladeScale, 1.66, 0);
      axeBlade.rotation.z = -side * 0.16;

      const axeEdge = new THREE.Mesh(
        new THREE.TorusGeometry(0.56 * bladeScale, 0.048, 6, 16, Math.PI * 0.85),
        hornCrimson
      );
      axeEdge.position.set(side * 0.34 * bladeScale, 1.66, 0);
      axeEdge.rotation.z = side > 0 ? -Math.PI * 0.42 : Math.PI * 0.58;

      const axeTrim = new THREE.Mesh(
        new THREE.BoxGeometry(0.68 * bladeScale, 0.06, 0.075),
        trimGold
      );
      axeTrim.position.set(side * 0.38 * bladeScale, 1.66, 0);
      weaponPivot.add(axeBlade, axeEdge, axeTrim);
    }
    const axeTopSpike = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.54, 4), m.steelBright);
    axeTopSpike.position.set(0, 2.16, 0);
    axeTopSpike.rotation.y = Math.PI * 0.25;

    weaponPivot.add(axeShaft, axePommel, axeCollar, axeHubCore, axeTopSpike);
    rightForearm.add(rGauntlet, rCuff, weaponPivot);
    rightArm.add(rUpper, rightForearm);
    torso.add(rightArm);

    // --- BRAZO IZQUIERDO + GUANTELETE CON PÚAS CARMESÍ Y SELLO DARKUS ---
    const leftArm = makePivot(-0.74, 0.72, 0.04);
    const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.56, 8), darkusViolet);
    lUpper.position.y = -0.26;
    const leftForearm = makePivot(0, -0.54, 0);
    const lGauntlet = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.54, 8), darkusPlate);
    lGauntlet.position.y = -0.24;
    const lCuff = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 6, 12), trimGold);
    lCuff.rotation.x = Math.PI * 0.5;
    lCuff.position.y = -0.46;
    for (let f = 0; f < 3; f++) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24 - f * 0.03, 4), hornCrimson);
      fin.position.set(-0.18, -0.14 - f * 0.13, -0.02);
      fin.rotation.z = 1.2;
      leftForearm.add(fin);
    }
    const darkusOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 1), violetGlowMat);
    darkusOrb.position.set(0, -0.58, 0.22);
    const darkusRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.024, 8, 18), rubyCoreMat);
    darkusRing.position.set(0, -0.58, 0.22);
    darkusRing.rotation.x = Math.PI * 0.42;
    leftForearm.add(lGauntlet, lCuff, darkusOrb, darkusRing);
    leftArm.add(lUpper, leftForearm);
    torso.add(leftArm);

    root.scale.setScalar(2.25);

    return finalizeRig(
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
  }

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (kind === 'wisp' || kind === 'wraith') {
    const robeMat = kind === 'wraith' ? m.ashCloth : m.obsidian;
    const eyeMat = kind === 'wraith' ? m.jadeGlow : m.crimsonGlow;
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
    body.add(torso, shroud, cowl, voidFace, eyeL, eyeR);

    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 4), robeMat);
      sh.position.set(side * 0.34, 1.38, 0);
      sh.rotation.z = -side * 1.1;
      body.add(sh);
    }
    const leftArm = makePivot(-0.34, 1.24, 0.06);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.46, 5), m.bone);
    claw.rotation.x = Math.PI * 0.45;
    claw.position.set(0, -0.08, 0.22);
    leftArm.add(claw);
    const rightArm = makePivot(0.34, 1.24, 0.06);
    rightArm.add(claw.clone());
    body.add(leftArm, rightArm);

    return finalizeRig(root, body, { leftArm, rightArm });
  }

  if (kind === 'acolyte') {
    const leftLeg = makePivot(-0.14, 0.66, 0);
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.64, 8), m.obsidian);
    ll.position.y = -0.32;
    leftLeg.add(ll);
    const rightLeg = makePivot(0.14, 0.66, 0);
    rightLeg.add(ll.clone());
    body.add(leftLeg, rightLeg);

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
    body.add(tunic, mantle, stole, hood, skull, eyeL, eyeR);

    const rightArm = makePivot(0.32, 1.28, 0.04);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.44, 6), m.ashCloth);
    arm.position.y = -0.22;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.09), m.steelBright);
    blade.rotation.x = Math.PI * 0.42;
    blade.position.set(0, -0.44, 0.22);
    rightArm.add(arm, blade);
    body.add(rightArm);

    return finalizeRig(root, body, { leftLeg, rightLeg, rightArm });
  }

  if (kind === 'cultist') {
    const robe = lathe(
      [
        [0.44, 0.08],
        [0.28, 0.85],
        [0.32, 1.36],
        [0.18, 1.54],
      ],
      m.crimsonCloth,
      14
    );
    const cloak = makeDrapedSheet(0.58, 0.72, 1.15, 0.15, 0.03, false, m.burgundy);
    cloak.position.set(0, 1.44, -0.1);
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), m.obsidian);
    head.position.y = 1.56;
    body.add(robe, cloak, head);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.44, 6), m.bronze);
      horn.position.set(side * 0.14, 1.84, 0);
      horn.rotation.z = -side * 0.26;
      body.add(horn);
    }

    const rightArm = makePivot(0.38, 1.3, 0);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 8), m.obsidian);
    staff.position.set(0, -0.05, 0.16);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), m.crimsonGlow);
    orb.position.set(0, 0.94, 0.16);
    rightArm.add(staff, orb);
    body.add(rightArm);

    return finalizeRig(root, body, { rightArm });
  }

  // golem
  root.scale.setScalar(1.38);
  const leftLeg = makePivot(-0.3, 0.82, 0);
  const ll = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.76, 0.3), m.slateStone);
  ll.position.y = -0.38;
  const lFoot = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), m.obsidian);
  lFoot.position.set(0, -0.74, 0.06);
  leftLeg.add(ll, lFoot);
  const rightLeg = makePivot(0.3, 0.82, 0);
  rightLeg.add(ll.clone(), lFoot.clone());
  body.add(leftLeg, rightLeg);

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
  body.add(torso, slabL, slabR, runeCore, head, eyeBar);

  const makeStoneArm = (x: number) => {
    const arm = makePivot(x, 1.54, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.24), m.slateStone);
    upper.position.y = -0.24;
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), m.slateStone);
    fist.position.y = -0.64;
    arm.add(upper, fist);
    return arm;
  };
  const leftArm = makeStoneArm(-0.74);
  const rightArm = makeStoneArm(0.74);
  body.add(leftArm, rightArm);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm });
}

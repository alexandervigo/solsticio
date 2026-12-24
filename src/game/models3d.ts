import * as THREE from 'three';
import type { CharacterId } from './types';

export interface Rig3D {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  cape?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  halo?: THREE.Object3D;
  spinner?: THREE.Object3D;
  meshes: THREE.Mesh[];
  origMaterials: THREE.Material[];
}

export interface SharedMaterials {
  steelDark: THREE.MeshStandardMaterial;
  steelBright: THREE.MeshStandardMaterial;
  bronze: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  crimsonCloth: THREE.MeshStandardMaterial;
  ochreCloth: THREE.MeshStandardMaterial;
  crimsonGlow: THREE.MeshStandardMaterial;
  obsidian: THREE.MeshStandardMaterial;
  slateStone: THREE.MeshStandardMaterial;
  jadeCloth: THREE.MeshStandardMaterial;
  jadeGlow: THREE.MeshStandardMaterial;
  silverHair: THREE.MeshStandardMaterial;
  skinPale: THREE.MeshStandardMaterial;
  burgundy: THREE.MeshStandardMaterial;
  ashCloth: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  leatherDark: THREE.MeshStandardMaterial;
  hitFlash: THREE.MeshBasicMaterial;
  dispose: () => void;
}

function createForgedSteelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#7c8390');
  g.addColorStop(0.5, '#646b78');
  g.addColorStop(1, '#858d9c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Rayas finas de acero cepillado y desgaste forjado
  for (let i = 0; i < 240; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const w = 14 + (i % 38);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(220,230,245,0.12)' : 'rgba(20,24,32,0.18)';
    ctx.fillRect(x, y, w, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedMaterials(): SharedMaterials {
  const steelTex = createForgedSteelTexture();
  const smooth = (
    color: number,
    roughness = 0.65,
    metalness = 0.15,
    emissive = 0x000000,
    emissiveIntensity = 0
  ) =>
    new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      flatShading: false,
    });

  const m: SharedMaterials = {
    // Acero gris forjado realista (metalness calibrado + textura cepillada para brillar gris, nunca negro)
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x9aa2b2,
      map: steelTex,
      bumpMap: steelTex,
      bumpScale: 0.03,
      roughness: 0.36,
      metalness: 0.64,
    }),
    steelBright: new THREE.MeshStandardMaterial({
      color: 0xd4dce8,
      map: steelTex,
      roughness: 0.24,
      metalness: 0.72,
    }),
    bronze: smooth(0xc99f54, 0.32, 0.68),
    goldGlow: smooth(0xf6d38b, 0.2, 0.5, 0xe59834, 1.25),
    crimsonCloth: new THREE.MeshStandardMaterial({ color: 0x821c22, roughness: 0.82, metalness: 0.06, side: THREE.DoubleSide }),
    ochreCloth: new THREE.MeshStandardMaterial({ color: 0xb59142, roughness: 0.84, metalness: 0.06, side: THREE.DoubleSide }),
    crimsonGlow: smooth(0xe63c3e, 0.22, 0.12, 0xd4262a, 1.4),
    obsidian: new THREE.MeshStandardMaterial({ color: 0x1c1d27, roughness: 0.48, metalness: 0.35, side: THREE.DoubleSide }),
    slateStone: new THREE.MeshStandardMaterial({ color: 0x3b3e4a, roughness: 0.92, metalness: 0.14, flatShading: true }),
    jadeCloth: new THREE.MeshStandardMaterial({ color: 0x1f524a, roughness: 0.72, metalness: 0.14, side: THREE.DoubleSide }),
    jadeGlow: smooth(0x74dec8, 0.16, 0.2, 0x3ec4aa, 1.45),
    silverHair: new THREE.MeshStandardMaterial({
      color: 0xe6ebf5,
      roughness: 0.34,
      metalness: 0.25,
      emissive: 0x343d52,
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    }),
    skinPale: smooth(0xebd8cb, 0.58, 0.04),
    burgundy: smooth(0x571a2a, 0.74, 0.12),
    ashCloth: smooth(0x5c5854, 0.86, 0.05),
    bone: smooth(0xdfd6c7, 0.62, 0.06),
    leatherDark: smooth(0x221c20, 0.54, 0.24),
    hitFlash: new THREE.MeshBasicMaterial({ color: 0xf6f0e6 }),
    dispose() {
      steelTex.dispose();
      Object.values(this).forEach((v) => {
        if (v instanceof THREE.Material) v.dispose();
      });
    },
  };
  return m;
}

function finalizeRig(
  root: THREE.Group,
  body: THREE.Group,
  parts: Partial<Omit<Rig3D, 'root' | 'body' | 'meshes' | 'origMaterials'>>
): Rig3D {
  const meshes: THREE.Mesh[] = [];
  const origMaterials: THREE.Material[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      meshes.push(obj);
      origMaterials.push(obj.material as THREE.Material);
    }
  });
  return { root, body, ...parts, meshes, origMaterials };
}

function makePivot(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

function lathe(points: Array<[number, number]>, mat: THREE.Material, segs = 20): THREE.Mesh {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// ============================================================================
// HÉROES ESCULPIDOS 3D DE ALTA CALIDAD (Smooth Shading + Lathe + Curves)
// ============================================================================

/** Genera un mapa de entorno PBR 360° luminoso para que el acero gris refleje luz en todas las caras */
export function createCathedralEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x3a4052);

  const panels: Array<[number, number, number, number, number, number]> = [
    [0, 9, 2, 16, 16, 0xf2f6ff],    // Ventanal superior lunar
    [0, 3, 9, 14, 10, 0xd8e0f0],    // Luz frontal suave (ilumina el pecho)
    [-8, 4, -4, 10, 8, 0xffc67a],   // Brasa lateral izquierda
    [8, 4, 4, 10, 8, 0xa8bcd8],     // Contraluz acero derecha
  ];
  const created: THREE.Mesh[] = [];
  for (const [x, y, z, w, h, col] of panels) {
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    envScene.add(p);
    created.push(p);
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  created.forEach((p) => {
    p.geometry.dispose();
    (p.material as THREE.Material).dispose();
  });
  return rt.texture;
}

export function buildHeroRig(id: CharacterId, m: SharedMaterials): Rig3D {
  if (id === 'lyra') return buildLyraRig(m);
  if (id === 'kael') return buildKaelRig(m);
  return buildVaelenRig(m);
}

/** Crea una lámina de tela o cabello curvada y ahusada (cero tubos ni conos rígidos) */
function makeDrapedSheet(
  widthTop: number,
  widthBottom: number,
  length: number,
  curveDepth: number,
  waveAmp: number,
  taperPoint: boolean,
  mat: THREE.Material
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(1, length, 12, 14);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i); // -0.5 .. 0.5
    const vy = pos.getY(i); // -length/2 .. +length/2
    const t = 0.5 - vy / length; // 0 en tope, 1 en base
    let w = widthTop + (widthBottom - widthTop) * t;
    if (taperPoint && t > 0.55) {
      const tp = (t - 0.55) / 0.45;
      w *= 1 - tp * 0.78;
    }
    const x = ux * w;
    // Curvatura envolvente suave + caída hacia atrás + ondas sedosas
    const wrapZ = -Math.cos(ux * Math.PI) * curveDepth * (0.4 + t * 0.6);
    const flareZ = -t * t * 0.16;
    const waveZ = Math.sin(ux * Math.PI * 3.5 + t * 2.5) * waveAmp * t;
    pos.setXYZ(i, x, -t * length, wrapZ + flareZ + waveZ);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * VAELEN — Reconstrucción fiel a su ilustración oficial:
 * Armadura gótica de acero gris forjado con filigrana dorada, hombreras curvas en cúpula
 * con 3 láminas de brazo, bufanda/capucha ocre-dorada en el cuello, yelmo gótico con cresta
 * central y visera T oscura, capa ocre amplia ondeando y GUADAÑA CRECIENTE MONUMENTAL.
 */
function buildVaelenRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // 1. Piernas blindadas esbeltas de caballero (musleras, rodilleras doradas, grebas y escarpes)
  const makeKnightLeg = (x: number) => {
    const leg = makePivot(x, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.25, 8, 16), m.steelDark);
    thigh.position.y = -0.2;
    const poleyn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.16, 6), m.steelBright);
    poleyn.rotation.x = Math.PI * 0.5;
    poleyn.position.set(0, -0.4, 0.08);
    const poleynTrim = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 14), m.bronze);
    poleynTrim.position.set(0, -0.4, 0.03);
    const greave = lathe(
      [
        [0.078, -0.74],
        [0.105, -0.54],
        [0.095, -0.4],
      ],
      m.steelDark,
      16
    );
    const sabaton = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.14, 6, 12), m.steelBright);
    sabaton.rotation.x = Math.PI * 0.5;
    sabaton.position.set(0, -0.77, 0.07);
    leg.add(thigh, poleyn, poleynTrim, greave, sabaton);
    return leg;
  };
  const leftLeg = makeKnightLeg(-0.17);
  const rightLeg = makeKnightLeg(0.17);
  body.add(leftLeg, rightLeg);

  // 2. Coraza esculpida anatómica de acero gris (curva en pecho + cintura entallada + filigrana dorada)
  const cuirass = lathe(
    [
      [0.21, 0.82],
      [0.195, 0.96],
      [0.27, 1.18],
      [0.33, 1.38],
      [0.24, 1.5],
      [0.14, 1.54],
    ],
    m.steelDark,
    24
  );
  cuirass.scale.set(1.1, 1, 0.82);
  body.add(cuirass);

  // Cresta central de acero pulido + blasón de filigrana dorada en el peto
  const sternumRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.56, 8), m.steelBright);
  sternumRidge.position.set(0, 1.2, 0.25);
  sternumRidge.rotation.x = -0.14;
  const chestFiligree = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m.bronze);
  chestFiligree.scale.set(1.0, 1.45, 0.32);
  chestFiligree.position.set(0, 1.24, 0.26);
  body.add(sternumRidge, chestFiligree);

  // Bufanda / cuello de tela ocre-dorada enrollada bajo el yelmo (detalle icónico de la foto)
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.068, 12, 24), m.ochreCloth);
  scarf.rotation.x = Math.PI * 0.5 + 0.14;
  scarf.position.set(0, 1.52, 0.02);
  body.add(scarf);

  // Cinturón blindado + hebilla romboidal dorada + escarcelas curvas de acero con borde dorado
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.036, 10, 22), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.88;
  const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), m.bronze);
  buckle.scale.set(1.1, 1.1, 0.45);
  buckle.position.set(0, 0.88, 0.24);
  body.add(belt, buckle);

  // Escarcelas curvadas (izquierda y derecha) + faldón oscuro desgarrado
  for (const side of [-1, 1]) {
    const tasset = makeDrapedSheet(0.24, 0.28, 0.4, 0.07, 0.008, true, m.steelDark);
    tasset.position.set(side * 0.22, 0.88, 0.06);
    tasset.rotation.y = side * 0.95;
    const tassetTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), m.bronze);
    tassetTrim.position.set(side * 0.26, 0.72, 0.12);
    tassetTrim.rotation.z = side * 0.15;
    body.add(tasset, tassetTrim);
  }
  const darkSkirt = makeDrapedSheet(0.28, 0.34, 0.54, 0.05, 0.015, true, m.obsidian);
  darkSkirt.position.set(0, 0.86, 0.14);
  body.add(darkSkirt);

  // 3. Hombreras curvas de caballero en acero gris con ribete dorado + 3 láminas curvas de brazo
  for (const side of [-1, 1]) {
    const pauldronGrp = new THREE.Group();
    pauldronGrp.position.set(side * 0.38, 1.44, 0);
    pauldronGrp.rotation.z = -side * 0.42;

    // Cúpula principal de acero gris
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      m.steelDark
    );
    dome.scale.set(1.05, 0.92, 1.15);
    // Ribete dorado alrededor del borde de la hombrera
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 10, 22), m.bronze);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = -0.04;
    rim.scale.set(1.04, 1.12, 1);
    pauldronGrp.add(dome, rim);

    // 3 láminas curvas metálicas bajando por el bíceps
    for (let l = 1; l <= 3; l++) {
      const lame = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155 - l * 0.012, 0.17 - l * 0.012, 0.075, 16, 1, true),
        l % 2 === 1 ? m.steelBright : m.steelDark
      );
      lame.position.set(side * 0.02, -0.06 - l * 0.075, 0);
      pauldronGrp.add(lame);
    }
    body.add(pauldronGrp);
  }

  // 4. Yelmo Gótico de Caballero (cresta vertical fina + placas faciales en ángulo + visera T oscura)
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);

  // Casco craneal esculpido
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.195, 20, 16), m.steelDark);
  cranium.scale.set(0.92, 1.14, 1.08);
  head.add(cranium);

  // Cresta vertical puntiaguda recorriendo el yelmo (idéntica a la fotografía)
  const crestShape = new THREE.Shape();
  crestShape.moveTo(0, -0.02);
  crestShape.quadraticCurveTo(0.24, 0.12, 0.04, 0.32);
  crestShape.quadraticCurveTo(-0.18, 0.22, -0.22, -0.02);
  crestShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(crestShape, { depth: 0.026, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008 });
  crestGeo.center();
  const crest = new THREE.Mesh(crestGeo, m.steelBright);
  crest.rotation.y = Math.PI * 0.5;
  crest.position.set(0, 0.14, -0.02);
  head.add(crest);

  // Visera frontal angular con rendija T oscura (sin bloque marrón)
  const visorBase = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.145, 0.26, 6), m.steelDark);
  visorBase.position.set(0, -0.04, 0.06);
  const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.24, 0.08), m.steelBright);
  noseBridge.position.set(0, -0.03, 0.19);
  const browRim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 18, Math.PI * 0.85), m.bronze);
  browRim.rotation.x = Math.PI * 0.5;
  browRim.rotation.z = -Math.PI * 0.42;
  browRim.position.set(0, 0.05, 0.03);
  const darkSlitH = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.03, 0.05), m.obsidian);
  darkSlitH.position.set(0, 0.02, 0.185);
  const darkSlitV = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.16, 0.05), m.obsidian);
  darkSlitV.position.set(0, -0.06, 0.185);
  head.add(visorBase, noseBridge, browRim, darkSlitH, darkSlitV);
  body.add(head);

  // 5. Capa ocre-dorada amplia y ondeante (visible a los lados desde cámara isométrica!)
  const cape = makePivot(0, 1.48, -0.18);
  const capeMesh = makeDrapedSheet(0.68, 1.38, 1.42, 0.22, 0.055, false, m.ochreCloth);
  capeMesh.position.set(-0.08, 0, -0.02);
  cape.add(capeMesh);
  body.add(cape);

  // 6. Brazos blindados + GUADAÑA MONUMENTAL ORNAMENTADA (sostenida en diagonal sobre el hombro)
  const makeKnightArm = (x: number) => {
    const arm = makePivot(x, 1.38, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.22, 8, 12), m.steelDark);
    upper.position.y = -0.18;
    const elbow = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), m.steelBright);
    elbow.position.y = -0.35;
    const vambrace = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.065, 0.26, 12), m.steelDark);
    vambrace.position.y = -0.5;
    const gauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), m.bronze);
    gauntlet.position.y = -0.64;
    arm.add(upper, elbow, vambrace, gauntlet);
    return arm;
  };
  const leftArm = makeKnightArm(-0.42);
  const rightArm = makeKnightArm(0.42);
  body.add(leftArm, rightArm);

  // GUADAÑA MONUMENTAL con agarre natural de caballero (inclinada sobre el costado derecho, lista para tajar)
  const scythe = new THREE.Group();
  scythe.position.set(0.06, -0.58, 0.08);
  scythe.rotation.set(-0.28, 0.25, -0.22);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 2.65, 12), m.obsidian);
  shaft.position.y = 0.65;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.22, 12), m.bronze);
  collar.position.y = 1.92;

  // Hoja creciente ancha y afilada apuntando hacia adelante/afuera
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0.08, 0.06);
  bladeShape.bezierCurveTo(-0.45, 0.28, -1.08, 0.08, -1.48, -0.58);
  bladeShape.bezierCurveTo(-1.05, -0.18, -0.48, -0.02, -0.02, -0.08);
  bladeShape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.016);
  const blade = new THREE.Mesh(bladeGeo, m.steelBright);
  blade.position.set(0, 1.92, 0);
  blade.rotation.y = Math.PI * 0.5;

  const filigreeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.96, 0.02),
    new THREE.Vector3(0, 2.08, 0.46),
    new THREE.Vector3(0, 1.88, 0.98),
    new THREE.Vector3(0, 1.42, 1.38),
  ]);
  const filigree = new THREE.Mesh(new THREE.TubeGeometry(filigreeCurve, 18, 0.024, 8, false), m.bronze);

  scythe.add(shaft, collar, blade, filigree);
  rightArm.add(scythe);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm, cape });
}

/**
 * LYRA — Tejedora Rúnica (Rediseño de alta calidad):
 * Melena plateada sedosa en lámina curva ondulada (cero rastas/tubos) +
 * atuendo de bruja gótica entallado con corsé, escote en V, falda abierta asimétrica
 * con cola trasera y botas altas de cuero con hebillas doradas.
 */
function buildLyraRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Piernas estilizadas con botas altas hasta el muslo y ligas/hebillas de bronce
  const makeWitchLeg = (x: number) => {
    const leg = makePivot(x, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 8, 14), m.skinPale);
    thigh.position.y = -0.18;
    const garter = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.015, 8, 16), m.bronze);
    garter.rotation.x = Math.PI * 0.5;
    garter.position.y = -0.32;
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 8, 14), m.leatherDark);
    boot.position.y = -0.56;
    const heel = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), m.leatherDark);
    heel.scale.set(0.84, 0.65, 1.5);
    heel.position.set(0, -0.78, 0.05);
    leg.add(thigh, garter, boot, heel);
    return leg;
  };
  const leftLeg = makeWitchLeg(-0.135);
  const rightLeg = makeWitchLeg(0.135);
  body.add(leftLeg, rightLeg);

  // Corsé gótico entallado de reloj de arena + ribetes de bronce + escote en V limpio
  const corset = lathe(
    [
      [0.24, 0.76],
      [0.145, 0.98],
      [0.225, 1.2],
      [0.235, 1.32],
      [0.16, 1.38],
    ],
    m.obsidian,
    24
  );
  body.add(corset);

  const upperSkin = lathe(
    [
      [0.185, 1.3],
      [0.13, 1.46],
      [0.075, 1.57],
    ],
    m.skinPale,
    18
  );
  body.add(upperSkin);

  // Ribete dorado en cintura y escote
  const waistBelt = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 10, 22), m.bronze);
  waistBelt.rotation.x = Math.PI * 0.5;
  waistBelt.position.y = 0.96;
  const collarChoker = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.014, 8, 18), m.bronze);
  collarChoker.rotation.x = Math.PI * 0.5;
  collarChoker.position.y = 1.5;
  body.add(waistBelt, collarChoker);

  // Capa larga de bruja verde-bosque oscuro cayendo desde los hombros (fiel al concept art)
  const cape = makePivot(0, 1.44, -0.1);
  const cloakBack = makeDrapedSheet(0.5, 0.84, 1.38, 0.18, 0.035, false, m.jadeCloth);
  cloakBack.position.set(0, 0, -0.06);
  cape.add(cloakBack);
  body.add(cape);

  // Cinturón de cadenas doradas sobre la cadera del body negro
  const hipBelt = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.02, 8, 22), m.bronze);
  hipBelt.rotation.x = Math.PI * 0.5 + 0.12;
  hipBelt.position.y = 0.82;
  body.add(hipBelt);

  // Cabeza + CABELLO PLATEADO SEDOSO EN VELO CONTINUO (cero rastas) + Sombrero de bruja
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), m.skinPale);
  face.scale.set(0.92, 1.05, 0.96);
  head.add(face);

  // Casquete de cabello plateado liso cubriendo el cráneo
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.184, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.64),
    m.silverHair
  );
  hairCap.position.set(0, 0.02, -0.02);
  head.add(hairCap);

  // Melena plateada sedosa hasta los hombros (fiel al concept art de Lyra)
  const hairVeil = makeDrapedSheet(0.42, 0.5, 0.48, 0.12, 0.025, false, m.silverHair);
  hairVeil.position.set(0, 0.06, -0.12);
  head.add(hairVeil);

  // Dos mechones finos enmarcando el rostro
  for (const side of [-1, 1]) {
    const bang = makeDrapedSheet(0.08, 0.05, 0.36, 0.02, 0.008, true, m.silverHair);
    bang.position.set(side * 0.145, 0.05, 0.07);
    bang.rotation.y = side * 0.55;
    head.add(bang);
  }

  // Ojos jade brillantes
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), m.jadeGlow);
  eyeL.position.set(-0.058, 0.01, 0.154);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.058;
  head.add(eyeL, eyeR);

  // Sombrero de bruja gótico ladeado con ala ondulada
  const hat = new THREE.Group();
  hat.position.set(0, 0.13, -0.02);
  hat.rotation.set(-0.08, 0, -0.14);
  const brim = lathe(
    [
      [0.16, 0.04],
      [0.36, 0.01],
      [0.54, -0.04],
    ],
    m.obsidian,
    26
  );
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 22), m.bronze);
  band.rotation.x = Math.PI * 0.5;
  band.position.y = 0.06;
  const hatCrown = lathe(
    [
      [0.185, 0.04],
      [0.15, 0.22],
      [0.09, 0.42],
      [0.015, 0.58],
    ],
    m.obsidian,
    20
  );
  hatCrown.rotation.z = -0.18;
  hatCrown.position.x = 0.04;
  hat.add(brim, band, hatCrown);
  head.add(hat);

  body.add(head);

  // Brazos con guantes largos oscuros
  const makeWitchArm = (x: number) => {
    const arm = makePivot(x, 1.34, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.18, 8, 12), m.skinPale);
    upper.position.y = -0.14;
    const glove = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.26, 8, 12), m.leatherDark);
    glove.position.y = -0.4;
    arm.add(upper, glove);
    return arm;
  };
  const leftArm = makeWitchArm(-0.29);
  const rightArm = makeWitchArm(0.29);
  body.add(leftArm, rightArm);

  // Báculo Astrolabio giratorio con orbe jade
  const staff = new THREE.Group();
  staff.position.set(0, -0.5, 0.14);
  staff.rotation.x = Math.PI * 0.22;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 1.95, 12), m.bronze);
  rod.position.y = 0.44;
  staff.add(rod);

  const spinner = new THREE.Group();
  spinner.position.y = 1.48;
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 10, 22), m.bronze);
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.018, 10, 20), m.goldGlow);
  r2.rotation.y = Math.PI * 0.5;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), m.jadeGlow);
  spinner.add(r1, r2, orb);
  staff.add(spinner);

  rightArm.add(staff);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm, cape, spinner });
}

/** KAEL — Alquimista Carmesí (abrigo acampanado esculpido, máscara de peste curva y frascos) */
function buildKaelRig(m: SharedMaterials): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const leftLeg = makePivot(-0.16, 0.74, 0);
  const lLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.48, 6, 12), m.leatherDark);
  lLeg.position.y = -0.36;
  leftLeg.add(lLeg);
  const rightLeg = makePivot(0.16, 0.74, 0);
  const rLeg = lLeg.clone();
  rightLeg.add(rLeg);
  body.add(leftLeg, rightLeg);

  // Abrigo burdeos esculpido con cuello alto
  const coat = lathe(
    [
      [0.4, 0.45],
      [0.24, 0.86],
      [0.29, 1.24],
      [0.24, 1.44],
      [0.18, 1.56],
    ],
    m.burgundy,
    22
  );
  body.add(coat);

  // Cinturón con frascos carmesí brillantes (fiel al concept art de Kael)
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 8, 20), m.leatherDark);
  belt.rotation.x = Math.PI * 0.5;
  belt.position.y = 0.88;
  body.add(belt);
  for (const x of [-0.2, 0, 0.2]) {
    const vial = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.09, 6, 10), m.crimsonGlow);
    vial.position.set(x, 0.84, 0.25 - Math.abs(x) * 0.2);
    body.add(vial);
  }

  // Capucha carmesí + Máscara picuda plateada desgastada + Sombrero ancho oscuro
  const head = new THREE.Group();
  head.position.set(0, 1.66, 0);
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 14), m.crimsonCloth);
  const beakCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, 0.14),
    new THREE.Vector3(0, -0.03, 0.35),
    new THREE.Vector3(0, -0.12, 0.46),
  ]);
  const beak = new THREE.Mesh(new THREE.TubeGeometry(beakCurve, 10, 0.056, 10, false), m.steelBright);
  const goggleL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), m.obsidian);
  goggleL.position.set(-0.08, 0.04, 0.16);
  const goggleR = goggleL.clone();
  goggleR.position.x = 0.08;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.035, 22), m.leatherDark);
  brim.position.y = 0.14;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.24, 18), m.burgundy);
  crown.position.y = 0.27;
  head.add(mask, beak, goggleL, goggleR, brim, crown);
  body.add(head);

  const leftArm = makePivot(-0.36, 1.34, 0);
  const lA = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.42, 6, 12), m.burgundy);
  lA.position.y = -0.28;
  const handFlask = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.1, 8, 10), m.crimsonGlow);
  handFlask.position.set(0, -0.52, 0.16);
  leftArm.add(lA, handFlask);
  body.add(leftArm);

  const rightArm = makePivot(0.36, 1.34, 0);
  const rA = lA.clone();
  rightArm.add(rA);
  const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.5, 8), m.goldGlow);
  dagger.rotation.x = Math.PI * 0.5;
  dagger.position.set(0, -0.52, 0.24);
  rightArm.add(dagger);
  body.add(rightArm);

  return finalizeRig(root, body, { leftLeg, rightLeg, leftArm, rightArm });
}

// ============================================================================
// ENEMIGOS Y JEFES ESCULPIDOS 3D
// ============================================================================

export function buildEnemyRig(
  kind: 'wisp' | 'acolyte' | 'wraith' | 'golem' | 'cultist' | 'miniboss' | 'boss',
  m: SharedMaterials
): Rig3D {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  if (kind === 'wisp' || kind === 'wraith') {
    const robeMat = kind === 'wraith' ? m.ashCloth : m.obsidian;
    const eyeMat = kind === 'wraith' ? m.jadeGlow : m.crimsonGlow;
    // Espectro segador con hombros rasgados, capucha puntiaguda y sudario flotante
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

    // Hombreras espectrales angulosas + garras largas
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
    // Acólito encorvado de catedral (capucha oscura, rostro calavérico hundido, estola carmesí y hoz oxidada)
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

  if (kind === 'golem') {
    // GÓLEM DE PIZARRA: Coloso de piedra volcánica angulosa con grietas incandescentes (cero globos!)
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

    // Torso monolítico de roca facetada + hombreras de losas rotas + núcleo de magma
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

    // Brazos pesados de roca angulosa con puños monolíticos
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

  if (kind === 'miniboss') {
    const rig = buildVaelenRig(m);
    rig.root.scale.setScalar(1.55);
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.036, 10, 18), m.goldGlow);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.y = 1.9;
    rig.body.add(crown);
    return rig;
  }

  // JEFE FINAL: ARCONTE DEL SOLSTICIO (Esculpido con alas emplumadas y halo solar)
  root.scale.setScalar(2.2);
  const base = buildVaelenRig(m);
  // Reemplazar arma por espadón solar + agregar halo eclipsado + alas esculpidas
  const halo = new THREE.Group();
  halo.position.set(0, 2.02, -0.2);
  const eclipseCore = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24), m.obsidian);
  const eclipseRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 28), m.goldGlow);
  halo.add(eclipseCore, eclipseRing);
  base.body.add(halo);

  const makeWing = (side: number) => {
    const wing = makePivot(side * 0.24, 1.48, -0.22);
    for (let f = 0; f < 4; f++) {
      const feather = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.95 - f * 0.14, 6, 10), m.obsidian);
      feather.position.set(side * (0.55 + f * 0.14), 0.24 - f * 0.18, -0.05);
      feather.rotation.z = side * (1.18 + f * 0.16);
      wing.add(feather);
    }
    return wing;
  };
  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  base.body.add(leftWing, rightWing);
  base.root.scale.setScalar(2.15);

  return finalizeRig(base.root, base.body, {
    leftLeg: base.leftLeg,
    rightLeg: base.rightLeg,
    leftArm: base.leftArm,
    rightArm: base.rightArm,
    leftWing,
    rightWing,
    halo,
  });
}

// ============================================================================
// ANIMACIÓN PROCEDURAL ARTICULADA (60 FPS)
// ============================================================================

export function animateRig(
  rig: Rig3D,
  opts: {
    time: number;
    walkPhase: number;
    isMoving: boolean;
    attackProgress: number;
    spinProgress?: number;
    dodgeProgress?: number;
    characterId?: CharacterId;
    hitFlash: boolean;
    flashMat: THREE.Material;
    isFloating?: boolean;
  }
): void {
  const {
    time,
    walkPhase,
    isMoving,
    attackProgress,
    spinProgress = 0,
    dodgeProgress = 0,
    characterId,
    hitFlash,
    flashMat,
    isFloating,
  } = opts;

  for (let i = 0; i < rig.meshes.length; i++) {
    const targetMat = hitFlash ? flashMat : rig.origMaterials[i];
    if (rig.meshes[i].material !== targetMat) {
      rig.meshes[i].material = targetMat;
    }
  }

  // Animaciones de Esquive ultra veloces y diferenciadas por personaje
  if (dodgeProgress > 0) {
    const t = 1 - dodgeProgress; // 0 -> 1
    const snap = Math.sin(Math.min(1, t * 1.15) * Math.PI);
    // Ligero estiramiento direccional para comunicar alta velocidad
    rig.body.scale.set(0.92, 0.94, 1.18);
    if (characterId === 'lyra') {
      // Lyra: Desfase Arcano veloz (Blink-Glide rasante hacia adelante)
      rig.body.position.y = 0.24 * snap;
      rig.body.rotation.x = 0.42 * snap;
      rig.body.rotation.y = 0.18 * snap;
      rig.body.rotation.z = 0;
      if (rig.leftLeg) rig.leftLeg.rotation.x = 0.65 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.35 * snap;
      if (rig.leftArm) { rig.leftArm.rotation.x = 0.75 * snap; rig.leftArm.rotation.z = 0.48 * snap; }
      if (rig.rightArm) { rig.rightArm.rotation.x = 0.55 * snap; rig.rightArm.rotation.z = -0.45 * snap; }
      if (rig.cape) rig.cape.rotation.x = 1.25 * snap;
    } else if (characterId === 'kael') {
      // Kael: Quickstep relámpago estilo Bloodborne
      rig.body.position.y = -0.26 * snap;
      rig.body.rotation.x = 0.78 * snap;
      rig.body.rotation.z = -0.22 * snap;
      rig.body.rotation.y = -0.25 * snap;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.78 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.85 * snap;
      if (rig.leftArm) rig.leftArm.rotation.x = 0.95 * snap;
      if (rig.rightArm) rig.rightArm.rotation.x = 0.82 * snap;
      if (rig.cape) rig.cape.rotation.x = 1.3 * snap;
    } else {
      // Vaelen: Embestida relámpago acorazada con hombro adelantado
      rig.body.position.y = -0.22 * snap;
      rig.body.rotation.x = 0.82 * snap;
      rig.body.rotation.y = 0.55 * snap;
      rig.body.rotation.z = 0.14 * snap;
      if (rig.leftLeg) rig.leftLeg.rotation.x = -0.82 * snap;
      if (rig.rightLeg) rig.rightLeg.rotation.x = 0.88 * snap;
      if (rig.leftArm) { rig.leftArm.rotation.x = -0.95 * snap; rig.leftArm.rotation.z = 0.25 * snap; }
      if (rig.rightArm) { rig.rightArm.rotation.x = 0.78 * snap; rig.rightArm.rotation.z = -0.3 * snap; }
      if (rig.cape) rig.cape.rotation.x = 1.35 * snap;
    }
    return;
  }
  rig.body.scale.set(1, 1, 1);
  rig.body.rotation.z *= 0.75;

  if (isFloating) {
    rig.body.position.y = 0.24 + Math.sin(time * 4.5 + walkPhase) * 0.14;
    rig.body.rotation.x = 0.1;
  } else if (isMoving) {
    const stride = Math.sin(walkPhase);
    rig.body.position.y = Math.abs(stride) * 0.11;
    rig.body.rotation.x = 0.08;
    if (rig.leftLeg) rig.leftLeg.rotation.x = stride * 0.68;
    if (rig.rightLeg) rig.rightLeg.rotation.x = -stride * 0.68;
    if (rig.leftArm) rig.leftArm.rotation.x = -stride * 0.45;
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) rig.rightArm.rotation.x = stride * 0.35;
    if (rig.cape) rig.cape.rotation.x = 0.26 + Math.abs(stride) * 0.2;
  } else {
    rig.body.position.y = Math.sin(time * 2.5) * 0.025;
    rig.body.rotation.x = 0;
    if (rig.leftLeg) rig.leftLeg.rotation.x *= 0.82;
    if (rig.rightLeg) rig.rightLeg.rotation.x *= 0.82;
    if (rig.leftArm) rig.leftArm.rotation.x *= 0.82;
    if (rig.rightArm && attackProgress <= 0 && spinProgress <= 0) rig.rightArm.rotation.x *= 0.82;
    if (rig.cape) rig.cape.rotation.x = 0.1 + Math.sin(time * 2.1) * 0.04;
  }

  // Giro 360° real (Torbellino 360°)
  if (spinProgress > 0) {
    const t = 1 - spinProgress;
    rig.body.rotation.y = t * Math.PI * 2;
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -1.15;
      rig.rightArm.rotation.z = -1.25;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.z = 0.7;
    }
    if (rig.cape) {
      rig.cape.rotation.x = 0.58;
    }
  } else if (attackProgress > 0) {
    // Barrido horizontal natural de hoz / lanzamiento
    const t = 1 - attackProgress;
    const ease = 1 - Math.pow(1 - t, 3);
    rig.body.rotation.y = -0.75 + ease * 1.65;
    if (rig.rightArm) {
      rig.rightArm.rotation.x = -1.25 * Math.sin(t * Math.PI);
      rig.rightArm.rotation.z = -0.35 - Math.sin(t * Math.PI) * 0.85;
    }
    if (rig.leftArm) {
      rig.leftArm.rotation.x = -0.45 * Math.sin(t * Math.PI);
    }
  } else {
    rig.body.rotation.y *= 0.78;
    if (rig.rightArm) rig.rightArm.rotation.z *= 0.78;
    if (rig.leftArm) rig.leftArm.rotation.z *= 0.78;
  }

  if (rig.spinner) {
    rig.spinner.rotation.y = time * 2.6;
    rig.spinner.rotation.x = Math.sin(time * 1.8) * 0.35;
  }
  if (rig.leftWing && rig.rightWing) {
    const flap = Math.sin(time * 3.8) * 0.3;
    rig.leftWing.rotation.y = 0.22 + flap;
    rig.rightWing.rotation.y = -0.22 - flap;
  }
  if (rig.halo) {
    rig.halo.rotation.z = time * 0.85;
  }
}

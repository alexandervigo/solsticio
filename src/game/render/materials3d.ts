import * as THREE from 'three';
import type { MotionCraftState } from './motionCraft3d';
import {
  createAthenianClothPBR,
  createCarvedStonePBR,
  createClothWeaveMaps,
  createForgedSteelPBR,
  createGothicTrimSheetPBR,
  createWeatheredLinenPBR,
} from './pbrTextures3d';

export interface ExternalSkinnedBone {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  parentRestWorldQuat: THREE.Quaternion;
  parentRestWorldQuatInv: THREE.Quaternion;
}

export interface ExternalSkinnedPose {
  hips?: ExternalSkinnedBone;
  spine?: ExternalSkinnedBone;
  chest?: ExternalSkinnedBone;
  upperChest?: ExternalSkinnedBone;
  head?: ExternalSkinnedBone;
  leftShoulder?: ExternalSkinnedBone;
  leftArm?: ExternalSkinnedBone;
  leftForearm?: ExternalSkinnedBone;
  leftHand?: ExternalSkinnedBone;
  rightShoulder?: ExternalSkinnedBone;
  rightArm?: ExternalSkinnedBone;
  rightForearm?: ExternalSkinnedBone;
  rightHand?: ExternalSkinnedBone;
  leftThigh?: ExternalSkinnedBone;
  leftShin?: ExternalSkinnedBone;
  rightThigh?: ExternalSkinnedBone;
  rightShin?: ExternalSkinnedBone;
  /** Grupo hijo del hueso de mano derecha pre-alineado al espacio del personaje (+Y arriba, +Z frente) */
  weaponMount?: THREE.Object3D;
}

export interface Rig3D {
  root: THREE.Group;
  /** Centro de masa para rolls y volteretas realistas sin hundirse en el suelo */
  rollPivot?: THREE.Group;
  body: THREE.Group;
  /** Esqueleto skinned de modelo .glb externo (UniRig / Mixamo) para animación procedural 0 GC */
  skinnedPose?: ExternalSkinnedPose;
  torso?: THREE.Object3D;
  head?: THREE.Object3D;
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftShin?: THREE.Object3D;
  rightShin?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftForearm?: THREE.Object3D;
  rightForearm?: THREE.Object3D;
  weaponPivot?: THREE.Object3D;
  /** Subgrupo deslizante del asta de la lanza de Jayce (se desliza por la empuñadura sin despegarse jamás de la mano) */
  spearSlide?: THREE.Object3D;
  offhandPivot?: THREE.Object3D;
  cape?: THREE.Object3D;
  hair?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  sayaPivot?: THREE.Object3D;
  kasaTassels?: THREE.Object3D;
  skirtLeft?: THREE.Object3D;
  skirtRight?: THREE.Object3D;
  halo?: THREE.Object3D;
  spinner?: THREE.Object3D;
  /** Efectos ligeros prealocados para ataques en vista previa (0 GC) */
  slashTrail?: THREE.Mesh;
  thrownBottle?: THREE.Group;
  thrownSplash?: THREE.Mesh;
  castPulse?: THREE.Mesh;
  /** Materiales dinámicos propios (0 GC) para estados reactivos de Tsuki, Jayce y Vaelen */
  eyeGlowMat?: THREE.MeshStandardMaterial;
  bladeAuraMat?: THREE.MeshStandardMaterial;
  bladeFireMat?: THREE.ShaderMaterial;
  /** Arcos eléctricos irregulares prealocados alrededor de extremidades/lanza de Jayce (0 GC por frame) */
  voltAuraNodes?: THREE.Object3D[];
  /** Geometría y posiciones base de la capa para ondulación de tela en tiempo real (0 GC por frame) */
  capeGeo?: THREE.BufferGeometry;
  capeBasePos?: Float32Array;
  /** Estado de inercia/transiciones prealocado por rig (0 GC por frame) */
  animState?: {
    moveBlend: number;
    prevYaw: number;
    turnVel: number;
    prevVoidActive: boolean;
    sheatheTimer: number;
    backBlend: number;
    strafeBlend: number;
    lanternSway: number;
    tasselSway: number;
  };
  /** Estado biomecánico 0 GC (Inertialization, Overlapping Action, Additive Lean, Foot Lock, Active Ragdoll) */
  motionCraft?: MotionCraftState;
  meshes: THREE.Mesh[];
  origMaterials: THREE.Material[];
  /** Hook opcional para rigs externos (.glb) con AnimationMixer */
  mixer?: THREE.AnimationMixer;
  externalActions?: Partial<Record<'idle' | 'run' | 'roll' | 'attack', THREE.AnimationAction>>;
  dispose?: () => void;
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
  athenianCloth: THREE.MeshStandardMaterial;
  weatheredLinen: THREE.MeshStandardMaterial;
  bone: THREE.MeshStandardMaterial;
  leatherDark: THREE.MeshStandardMaterial;
  gothicTrim: THREE.MeshStandardMaterial;
  hitFlash: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createSharedMaterials(): SharedMaterials {
  const steelPbr = createForgedSteelPBR();
  const stonePbr = createCarvedStonePBR();
  const clothMaps = createClothWeaveMaps();
  const athenianPbr = createAthenianClothPBR();
  const linenPbr = createWeatheredLinenPBR();
  const trimPbr = createGothicTrimSheetPBR();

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

  return {
    steelDark: new THREE.MeshStandardMaterial({
      color: 0x9aa6ba,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: steelPbr.roughnessMap,
      roughness: 0.92,
      metalness: 0.74,
    }),
    steelBright: new THREE.MeshStandardMaterial({
      color: 0xdce4f0,
      map: steelPbr.map,
      normalMap: steelPbr.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: steelPbr.roughnessMap,
      roughness: 0.65,
      metalness: 0.75,
    }),
    bronze: new THREE.MeshStandardMaterial({
      color: 0xd4a656,
      normalMap: steelPbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: steelPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.74,
    }),
    goldGlow: smooth(0xf6d38b, 0.24, 0.72, 0xd48a28, 0.52),
    crimsonCloth: new THREE.MeshStandardMaterial({
      color: 0x861b22,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: clothMaps.roughnessMap,
      roughness: 0.95,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
    ochreCloth: new THREE.MeshStandardMaterial({
      color: 0xba9242,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: clothMaps.roughnessMap,
      roughness: 0.95,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
    crimsonGlow: smooth(0xe63c3e, 0.22, 0.12, 0xd4262a, 1.05),
    obsidian: new THREE.MeshStandardMaterial({
      color: 0x1e202c,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.58,
      metalness: 0.42,
      side: THREE.DoubleSide,
    }),
    slateStone: new THREE.MeshStandardMaterial({
      color: 0x9aa0b0,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.95,
      metalness: 0.12,
      flatShading: false,
    }),
    jadeCloth: new THREE.MeshStandardMaterial({
      color: 0x1e564e,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: clothMaps.roughnessMap,
      roughness: 0.88,
      metalness: 0.12,
      side: THREE.DoubleSide,
    }),
    jadeGlow: smooth(0x74dec8, 0.2, 0.2, 0x3ec4aa, 0.92),
    silverHair: new THREE.MeshStandardMaterial({
      color: 0xe6ebf5,
      roughness: 0.3,
      metalness: 0.28,
      emissive: 0x343d52,
      emissiveIntensity: 0.24,
      side: THREE.DoubleSide,
    }),
    skinPale: smooth(0xebd8cb, 0.56, 0.04),
    burgundy: new THREE.MeshStandardMaterial({
      color: 0x5c1a2c,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: clothMaps.roughnessMap,
      roughness: 0.9,
      metalness: 0.08,
    }),
    ashCloth: new THREE.MeshStandardMaterial({
      color: 0x5e5a56,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: clothMaps.roughnessMap,
      roughness: 0.96,
      metalness: 0.04,
    }),
    athenianCloth: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: athenianPbr.map,
      normalMap: athenianPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: athenianPbr.roughnessMap,
      roughness: 0.94,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
    weatheredLinen: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: linenPbr.map,
      normalMap: linenPbr.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: linenPbr.roughnessMap,
      roughness: 0.95,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    bone: smooth(0xdfd6c7, 0.62, 0.06),
    leatherDark: new THREE.MeshStandardMaterial({
      color: 0x261f23,
      normalMap: clothMaps.normalMap,
      normalScale: new THREE.Vector2(0.3, 0.3),
      roughness: 0.52,
      metalness: 0.22,
    }),
    gothicTrim: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: trimPbr.map,
      normalMap: trimPbr.normalMap,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: trimPbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.48,
      vertexColors: true,
    }),
    hitFlash: new THREE.MeshBasicMaterial({ color: 0xf6f0e6 }),
    dispose() {
      steelPbr.dispose();
      stonePbr.dispose();
      clothMaps.dispose();
      athenianPbr.dispose();
      linenPbr.dispose();
      trimPbr.dispose();
      Object.values(this).forEach((v) => {
        if (v instanceof THREE.Material) v.dispose();
      });
    },
  };
}

export function finalizeRig(
  root: THREE.Group,
  body: THREE.Group,
  parts: Partial<Omit<Rig3D, 'root' | 'body' | 'meshes' | 'origMaterials'>>,
  ownedMaterials?: THREE.Material[]
): Rig3D {
  const meshes: THREE.Mesh[] = [];
  const origMaterials: THREE.Material[] = [];
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const isAdditiveVfx =
        Boolean(obj.userData.isVfx) ||
        (Boolean(mat) && mat.transparent && mat.blending === THREE.AdditiveBlending);
      if (isAdditiveVfx) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }
      obj.castShadow = true;
      obj.receiveShadow = true;
      meshes.push(obj);
      origMaterials.push(obj.material as THREE.Material);
    }
  });
  const dispose = () => {
    if (ownedMaterials) {
      for (const mat of ownedMaterials) mat.dispose();
    }
  };
  return { root, body, ...parts, meshes, origMaterials, dispose };
}

export function makePivot(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

export function lathe(points: Array<[number, number]>, mat: THREE.Material, segs = 20): THREE.Mesh {
  const pts = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, segs);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/** Crea una lámina de tela o cabello curvada y ahusada */
export function makeDrapedSheet(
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
    const ux = pos.getX(i);
    const vy = pos.getY(i);
    const t = 0.5 - vy / length;
    let w = widthTop + (widthBottom - widthTop) * t;
    if (taperPoint && t > 0.55) {
      const tp = (t - 0.55) / 0.45;
      w *= 1 - tp * 0.78;
    }
    const x = ux * w;
    const wrapZ = -Math.cos(ux * Math.PI) * curveDepth * (0.4 + t * 0.6);
    const flareZ = -t * t * 0.16;
    const waveZ = Math.sin(ux * Math.PI * 3.5 + t * 2.5) * waveAmp * t;
    pos.setXYZ(i, x, -t * length, wrapZ + flareZ + waveZ);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Genera un mapa de entorno PBR 360° de catedral gótica de alto contraste:
 * claristorio frío de luz de luna arriba + reflejos cálidos de braseros en los flancos
 * + bóveda de obsidiana profunda para que el acero y bronce destellen con realismo.
 */
export function createCathedralEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x181c29);

  // [x, y, z, w, h, color, intensityMultiplier]
  const panels: Array<[number, number, number, number, number, number, number]> = [
    // Claristorio superior lunar (reflejo frío nítido en hombreras y yelmos)
    [0, 10, 2, 14, 10, 0xdce8ff, 2.2],
    [4, 9, -6, 8, 8, 0xa8c4f0, 1.5],
    // Ventanal frontal sutil
    [0, 3.5, 10, 12, 7, 0xcbd6eb, 1.15],
    // Braseros cálidos laterales (rebote ámbar/oro en el acero)
    [-9, 2.5, -2, 7, 5, 0xffad52, 2.4],
    [9, 2.2, 3, 7, 5, 0xff9438, 2.0],
    // Acentos de vitral carmesí y jade para profundidad cromática en metales
    [-6, 6, 7, 4.5, 6, 0xb8293d, 1.2],
    [7, 6, -6, 4.5, 6, 0x2f9e8c, 1.1],
    // Suelo oscuro absorbente
    [0, -8, 0, 24, 24, 0x0b0c12, 0.6],
  ];
  const created: THREE.Mesh[] = [];
  for (const [x, y, z, w, h, hex, mult] of panels) {
    const col = new THREE.Color(hex).multiplyScalar(mult);
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })
    );
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    envScene.add(p);
    created.push(p);
  }
  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  created.forEach((p) => {
    p.geometry.dispose();
    (p.material as THREE.Material).dispose();
  });
  return rt;
}

/** Libera todas las geometrías únicas y materiales propios (skins/glb) de un Rig3D */
export function disposeRigGeometries(rig: Rig3D): void {
  rig.dispose?.();
  const disposed = new Set<THREE.BufferGeometry>();
  for (const mesh of rig.meshes) {
    if (!disposed.has(mesh.geometry)) {
      disposed.add(mesh.geometry);
      mesh.geometry.dispose();
    }
  }
}

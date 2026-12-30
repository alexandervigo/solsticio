import * as THREE from 'three';
import type { SharedMaterials } from '../materials3d';
import { normalizePlanarUVs } from '../sculptPrimitives3d';

/**
 * Crea un micro-arco eléctrico quebrado (TubeGeometry) entre dos puntos.
 * Compartido entre el rig procedural de Jayce y su montaje `.glb` (DRY).
 */
export function createJaggedArc(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  segs: number,
  jitter: number,
  tubeR: number,
  mat: THREE.Material,
  seed: number
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = THREE.MathUtils.lerp(p0.x, p1.x, t);
    const y = THREE.MathUtils.lerp(p0.y, p1.y, t);
    const z = THREE.MathUtils.lerp(p0.z, p1.z, t);
    const env = i === 0 || i === segs ? 0 : 1;
    const jx = Math.sin(i * 5.7 + seed * 3.1) * jitter * env;
    const jy = Math.cos(i * 4.3 + seed * 2.7) * jitter * 0.65 * env;
    const jz = Math.sin(i * 7.1 + seed * 5.3) * jitter * env;
    pts.push(new THREE.Vector3(x + jx, y + jy, z + jz));
  }
  return new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs * 2, tubeR, 4, false),
    mat
  );
}

export interface JayceSpearMaterialsOverride {
  shaftMat?: THREE.Material;
  leatherMat?: THREE.Material;
  bronzeMat?: THREE.Material;
  bladeSteelMat?: THREE.Material;
  voltCoreMat?: THREE.Material;
  bladeAuraMat?: THREE.MeshStandardMaterial;
}

/**
 * Construye la Lanza Monumental Ateniense de Jayce (fuente única compartida por `glbLoader.ts` y `heroes3d.ts`):
 * asta oscura con anillos de bronce, regatón gótico (sauroter), doble guarda alada creciente,
 * doble núcleo cristalino zafiro y micro-rayos irregulares prealocados (0 GC por frame).
 */
export function buildJayceAthenianSpear(
  materials?: SharedMaterials,
  override?: JayceSpearMaterialsOverride
): {
  spearPivot: THREE.Group;
  bladeAuraMat: THREE.MeshStandardMaterial;
  voltAuraNodes: THREE.Object3D[];
  ownedMaterials: THREE.Material[];
} {
  const ownedMaterials: THREE.Material[] = [];
  const voltAuraNodes: THREE.Object3D[] = [];

  let shaftMat = override?.shaftMat;
  if (!shaftMat) {
    const mat = materials
      ? materials.steelDark.clone()
      : new THREE.MeshStandardMaterial({ color: 0x2d323e, roughness: 0.42, metalness: 0.62 });
    mat.color.setHex(0x2e3442);
    mat.roughness = 0.42;
    mat.metalness = 0.62;
    ownedMaterials.push(mat);
    shaftMat = mat;
  }

  let leatherMat = override?.leatherMat;
  if (!leatherMat) {
    const mat = materials
      ? materials.leatherDark.clone()
      : new THREE.MeshStandardMaterial({ color: 0x1b1817, roughness: 0.85, metalness: 0.08 });
    ownedMaterials.push(mat);
    leatherMat = mat;
  }

  let bronzeMat = override?.bronzeMat;
  if (!bronzeMat) {
    const mat = materials
      ? materials.bronze.clone()
      : new THREE.MeshStandardMaterial({ color: 0xa47f42, roughness: 0.36, metalness: 0.72 });
    mat.color.setHex(0xa47f42);
    mat.roughness = 0.36;
    mat.metalness = 0.72;
    ownedMaterials.push(mat);
    bronzeMat = mat;
  }

  let bladeSteelMat = override?.bladeSteelMat;
  if (!bladeSteelMat) {
    const mat = materials
      ? materials.steelDark.clone()
      : new THREE.MeshStandardMaterial({ color: 0x626e82, roughness: 0.32, metalness: 0.72 });
    mat.color.setHex(0x687488);
    mat.roughness = 0.3;
    mat.metalness = 0.72;
    ownedMaterials.push(mat);
    bladeSteelMat = mat;
  }

  let voltCoreMat = override?.voltCoreMat;
  if (!voltCoreMat) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6ad0ff,
      emissive: 0x248eff,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.12,
    });
    ownedMaterials.push(mat);
    voltCoreMat = mat;
  }

  let bladeAuraMat = override?.bladeAuraMat;
  if (!bladeAuraMat) {
    bladeAuraMat = new THREE.MeshStandardMaterial({
      color: 0x7fd8ff,
      emissive: 0x3298ff,
      emissiveIntensity: 1.25,
      roughness: 0.12,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
    });
    ownedMaterials.push(bladeAuraMat);
  }

  const spearPivot = new THREE.Group();
  spearPivot.name = 'jayce_spear_pivot';

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.017, 2.18, 14), shaftMat);
  shaft.position.y = 0.04;
  spearPivot.add(shaft);

  const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.025, 0.36, 14), leatherMat);
  gripWrap.position.y = 0.0;
  spearPivot.add(gripWrap);

  for (const ry of [-0.9, -0.82, -0.19, 0.19, 0.88, 0.98, 1.08]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0075, 8, 16), bronzeMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    spearPivot.add(ring);
  }

  const buttSpike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.28, 6), shaftMat);
  buttSpike.rotation.x = Math.PI;
  buttSpike.position.y = -1.1;
  spearPivot.add(buttSpike);

  const buttCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 8), bronzeMat);
  buttCollar.position.y = -0.94;
  spearPivot.add(buttCollar);

  const buttGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), voltCoreMat);
  buttGem.scale.set(0.65, 1.7, 0.65);
  buttGem.position.y = -1.0;
  spearPivot.add(buttGem);

  const socketNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.022, 0.24, 8), bronzeMat);
  socketNeck.position.y = 1.06;
  spearPivot.add(socketNeck);

  for (const side of [-1, 1] as const) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.03, 1.18, 0),
      new THREE.Vector3(side * 0.105, 1.26, 0),
      new THREE.Vector3(side * 0.145, 1.16, 0),
      new THREE.Vector3(side * 0.118, 1.04, 0),
      new THREE.Vector3(side * 0.082, 0.99, 0),
    ]);
    spearPivot.add(new THREE.Mesh(new THREE.TubeGeometry(wingCurve, 18, 0.012, 7, false), bronzeMat));

    const innerProng = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.026, 1.22, 0),
      new THREE.Vector3(side * 0.072, 1.32, 0),
      new THREE.Vector3(side * 0.052, 1.4, 0),
    ]);
    spearPivot.add(new THREE.Mesh(new THREE.TubeGeometry(innerProng, 10, 0.0085, 6, false), bronzeMat));
  }

  const tipShape = new THREE.Shape();
  tipShape.moveTo(0, 0);
  tipShape.lineTo(0.068, 0.11);
  tipShape.lineTo(0.048, 0.19);
  tipShape.lineTo(0.082, 0.3);
  tipShape.lineTo(0.048, 0.48);
  tipShape.lineTo(0, 0.78);
  tipShape.lineTo(-0.048, 0.48);
  tipShape.lineTo(-0.082, 0.3);
  tipShape.lineTo(-0.048, 0.19);
  tipShape.lineTo(-0.068, 0.11);
  tipShape.closePath();

  const tipGeo = new THREE.ExtrudeGeometry(tipShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  tipGeo.translate(0, 0, -0.008);
  normalizePlanarUVs(tipGeo);
  const spearHead = new THREE.Mesh(tipGeo, bladeSteelMat);
  spearHead.position.y = 1.15;
  spearPivot.add(spearHead);

  const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.54, 4), shaftMat);
  ridge.scale.set(0.85, 1, 0.65);
  ridge.position.y = 1.5;
  spearPivot.add(ridge);

  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), voltCoreMat);
  mainCrystal.scale.set(0.62, 1.85, 0.62);
  mainCrystal.position.y = 1.24;
  spearPivot.add(mainCrystal);

  const lowerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), voltCoreMat);
  lowerCrystal.scale.set(0.6, 1.7, 0.6);
  lowerCrystal.position.y = 1.03;
  spearPivot.add(lowerCrystal);

  const arc1 = createJaggedArc(
    new THREE.Vector3(-0.09, 1.16, 0.03),
    new THREE.Vector3(0.04, 1.92, -0.03),
    7,
    0.052,
    0.009,
    bladeAuraMat,
    2.4
  );
  const arc2 = createJaggedArc(
    new THREE.Vector3(0.09, 1.18, -0.03),
    new THREE.Vector3(-0.05, 1.86, 0.04),
    7,
    0.052,
    0.0085,
    bladeAuraMat,
    5.7
  );
  const shaftArc = createJaggedArc(
    new THREE.Vector3(0.04, 0.15, 0.03),
    new THREE.Vector3(-0.04, 1.05, -0.03),
    6,
    0.045,
    0.0065,
    bladeAuraMat,
    8.3
  );
  arc1.visible = false;
  arc2.visible = false;
  shaftArc.visible = false;
  arc1.userData.isVfx = true;
  arc2.userData.isVfx = true;
  shaftArc.userData.isVfx = true;
  spearPivot.add(arc1, arc2, shaftArc);
  voltAuraNodes.push(arc1, arc2, shaftArc);

  return { spearPivot, bladeAuraMat, voltAuraNodes, ownedMaterials };
}

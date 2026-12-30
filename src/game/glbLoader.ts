import * as THREE from 'three';
import type {
  ExternalSkinnedBone,
  ExternalSkinnedPose,
  Rig3D,
  SharedMaterials,
} from './render/materials3d';
import type { CharacterId } from './types';

interface ModelsManifest {
  heroes?: Record<string, string>;
}

let manifestPromise: Promise<ModelsManifest> | null = null;

function loadManifest(): Promise<ModelsManifest> {
  if (!manifestPromise) {
    manifestPromise = fetch('/models/manifest.json')
      .then((res) => (res.ok ? (res.json() as Promise<ModelsManifest>) : {}))
      .catch(() => ({}));
  }
  return manifestPromise;
}

function matchClip(
  clips: THREE.AnimationClip[],
  patterns: RegExp[]
): THREE.AnimationClip | undefined {
  for (const rx of patterns) {
    const found = clips.find((c) => rx.test(c.name));
    if (found) return found;
  }
  return undefined;
}

/**
 * Registra un hueso de un esqueleto externo guardando su rotación local de reposo
 * y la rotación mundial de reposo de su padre en espacio del modelo (para aplicar
 * deltas limpios en espacio del personaje sin deformar el skinning y con 0 GC).
 */
function captureBone(
  bone: THREE.Object3D | undefined,
  modelInvWorldQuat: THREE.Quaternion
): ExternalSkinnedBone | undefined {
  if (!bone || !bone.parent) return undefined;
  const parentWorldQ = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(parentWorldQ);
  // Convertir rotación mundial del padre al espacio local del `model`
  const parentRestWorldQuat = modelInvWorldQuat.clone().multiply(parentWorldQ);
  const parentRestWorldQuatInv = parentRestWorldQuat.clone().invert();
  return {
    bone,
    restLocalQuat: bone.quaternion.clone(),
    parentRestWorldQuat,
    parentRestWorldQuatInv,
  };
}

function createJaggedArc(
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

/**
 * Construye la Lanza Monumental Ateniense de Jayce fiel a su portada y render objetivo:
 * asta oscura con anillos de bronce, regatón gótico (sauroter), doble guarda alada
 * creciente de bronce, núcleo cristalino eléctrico azul y punta de acero biselada con
 * micro-rayos irregulares prealocados (0 GC por frame).
 */
function buildJayceAthenianSpear(materials?: SharedMaterials): {
  spearPivot: THREE.Group;
  bladeAuraMat: THREE.MeshStandardMaterial;
  voltAuraNodes: THREE.Object3D[];
  ownedMaterials: THREE.Material[];
} {
  const ownedMaterials: THREE.Material[] = [];
  const voltAuraNodes: THREE.Object3D[] = [];

  const shaftMat = materials
    ? materials.steelDark.clone()
    : new THREE.MeshStandardMaterial({ color: 0x2d323e, roughness: 0.42, metalness: 0.62 });
  shaftMat.color.setHex(0x2e3442);
  shaftMat.roughness = 0.42;
  shaftMat.metalness = 0.62;

  const leatherMat = materials
    ? materials.leatherDark.clone()
    : new THREE.MeshStandardMaterial({ color: 0x1b1817, roughness: 0.85, metalness: 0.08 });

  const bronzeMat = materials
    ? materials.bronze.clone()
    : new THREE.MeshStandardMaterial({ color: 0xa47f42, roughness: 0.36, metalness: 0.72 });
  bronzeMat.color.setHex(0xa47f42);
  bronzeMat.roughness = 0.36;
  bronzeMat.metalness = 0.72;

  const bladeSteelMat = materials
    ? materials.steelDark.clone()
    : new THREE.MeshStandardMaterial({ color: 0x626e82, roughness: 0.32, metalness: 0.72 });
  bladeSteelMat.color.setHex(0x687488);
  bladeSteelMat.roughness = 0.3;
  bladeSteelMat.metalness = 0.72;

  const voltCoreMat = new THREE.MeshStandardMaterial({
    color: 0x6ad0ff,
    emissive: 0x248eff,
    emissiveIntensity: 1.05,
    roughness: 0.18,
    metalness: 0.12,
  });

  const bladeAuraMat = new THREE.MeshStandardMaterial({
    color: 0x7fd8ff,
    emissive: 0x3298ff,
    emissiveIntensity: 1.25,
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
  });

  ownedMaterials.push(shaftMat, leatherMat, bronzeMat, bladeSteelMat, voltCoreMat, bladeAuraMat);

  const spearPivot = new THREE.Group();
  spearPivot.name = 'jayce_spear_pivot';

  // Asta monumental oscura de 2.38 m (empuñadura en y = 0, punta corona en y ~ 1.72, regatón en y ~ -1.10)
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.017, 2.18, 14), shaftMat);
  shaft.position.y = 0.04;
  spearPivot.add(shaft);

  // Empuñadura de cuero trenzado y collares de bronce envejecido
  const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.025, 0.36, 14), leatherMat);
  gripWrap.position.y = 0.0;
  spearPivot.add(gripWrap);

  for (const ry of [-0.9, -0.82, -0.19, 0.19, 0.88, 0.98, 1.08]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0075, 8, 16), bronzeMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ry;
    spearPivot.add(ring);
  }

  // Regatón gótico (sauroter) en la base con cuello de bronce y micro-cristal zafiro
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

  // Cuello ornamentado gótico bajo la hoja
  const socketNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.022, 0.24, 8), bronzeMat);
  socketNeck.position.y = 1.06;
  spearPivot.add(socketNeck);

  // Doble guarda alada creciente de bronce envejecido (perfil cerrado y afilado fiel al arte oficial)
  for (const side of [-1, 1] as const) {
    const wingCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.03, 1.18, 0),
      new THREE.Vector3(side * 0.105, 1.26, 0),
      new THREE.Vector3(side * 0.145, 1.16, 0),
      new THREE.Vector3(side * 0.118, 1.04, 0),
      new THREE.Vector3(side * 0.082, 0.99, 0),
    ]);
    const wing = new THREE.Mesh(new THREE.TubeGeometry(wingCurve, 18, 0.012, 7, false), bronzeMat);
    spearPivot.add(wing);

    // Púa superior curva interna flanqueando el núcleo azul
    const innerProng = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.026, 1.22, 0),
      new THREE.Vector3(side * 0.072, 1.32, 0),
      new THREE.Vector3(side * 0.052, 1.4, 0),
    ]);
    const prongMesh = new THREE.Mesh(new THREE.TubeGeometry(innerProng, 10, 0.0085, 6, false), bronzeMat);
    spearPivot.add(prongMesh);
  }

  // Punta monumental gótica de acero pavonado biselada (esbelta y agresiva)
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
  const spearHead = new THREE.Mesh(tipGeo, bladeSteelMat);
  spearHead.position.y = 1.15;
  spearPivot.add(spearHead);

  // Cresta central forjada oscura y filo eléctrico sutil
  const ridge = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.54, 4), shaftMat);
  ridge.scale.set(0.85, 1, 0.65);
  ridge.position.y = 1.5;
  spearPivot.add(ridge);

  // Dos cristales zafiro eléctricos (sin sobreexposición blanca)
  const mainCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), voltCoreMat);
  mainCrystal.scale.set(0.62, 1.85, 0.62);
  mainCrystal.position.y = 1.24;
  spearPivot.add(mainCrystal);

  const lowerCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), voltCoreMat);
  lowerCrystal.scale.set(0.6, 1.7, 0.6);
  lowerCrystal.position.y = 1.03;
  spearPivot.add(lowerCrystal);

  // Micro-rayos irregulares crepitando alrededor de la punta y asta (activados en Dash/Ascensión/Excelsior)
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
  spearPivot.add(arc1, arc2, shaftArc);
  voltAuraNodes.push(arc1, arc2, shaftArc);

  return { spearPivot, bladeAuraMat, voltAuraNodes, ownedMaterials };
}

/**
 * Ajusta proporciones heroicas una sola vez al cargar sobre los huesos UniRig de Jayce (0 GC por frame).
 * Estiliza hombros/cintura, alarga piernas y compensa manos/pies para evitar deformaciones de skinning.
 */
function applyJayceUniRigProportions(model: THREE.Object3D): void {
  const byName = new Map<string, THREE.Object3D>();
  model.traverse((obj) => {
    if (obj.name) byName.set(obj.name, obj);
  });

  const b1 = byName.get('bone_1');   // cintura (padre de bone_2, bone_48, bone_52)
  const b2 = byName.get('bone_2');   // torso medio
  const b3 = byName.get('bone_3');   // torso alto / cabeza (vértices y > 0.62 skineados aquí)
  const b4 = byName.get('bone_4');   // hombro izquierdo (localY = mundo +X)
  const b26 = byName.get('bone_26'); // hombro derecho (localY = mundo -X)
  const b7 = byName.get('bone_7');   // mano izquierda
  const b29 = byName.get('bone_29'); // mano derecha
  const b47 = byName.get('bone_47'); // cabeza (leaf)
  const b48 = byName.get('bone_48'); // muslo izquierdo (localY = mundo -Y)
  const b49 = byName.get('bone_49'); // pierna izquierda (localY = mundo -Y)
  const b50 = byName.get('bone_50'); // pie izquierdo
  const b52 = byName.get('bone_52'); // muslo derecho (localY = mundo -Y)
  const b53 = byName.get('bone_53'); // pierna derecha (localY = mundo -Y)
  const b54 = byName.get('bone_54'); // pie derecho

  if (!b1 || !b2 || !b3) return;

  // Cintura y torso estilizados (máx ±12% por parámetro)
  b1.scale.set(0.94, 1.0, 0.97);
  b2.scale.set(0.95, 1.0, 0.97);
  // Mantener X/Z de bone_3 en 1.0 para no estrechar la cabeza; +8% en Y lleva altura/cabeza a ~7.98
  b3.scale.set(1.0, 1.08, 1.0);

  // Hombros: en UniRig localY corre a lo largo del eje X mundial (ancho de clavícula)
  b4?.scale.set(1.0, 0.9, 1.0);
  b26?.scale.set(1.0, 0.9, 1.0);

  b47?.scale.set(1.0, 1.0, 1.0);

  // Piernas más estilizadas (+3% por segmento => +6.1% total) con compensación inversa en pies
  const legSegY = 1.03;
  const invFootY = 1 / (legSegY * legSegY);
  b48?.scale.set(1.0, legSegY, 1.0);
  b49?.scale.set(1.0, legSegY, 1.0);
  b50?.scale.set(1.0, invFootY, 1.0);
  b52?.scale.set(1.0, legSegY, 1.0);
  b53?.scale.set(1.0, legSegY, 1.0);
  b54?.scale.set(1.0, invFootY, 1.0);

  // Compensación inversa en manos (bone_7 y bone_29) para que mantengan tamaño natural sin estirarse
  model.updateMatrixWorld(true);
  const parentWorldScale = new THREE.Vector3();
  for (const hand of [b7, b29]) {
    if (!hand || !hand.parent) continue;
    hand.parent.getWorldScale(parentWorldScale);
    const avg = (parentWorldScale.x + parentWorldScale.y + parentWorldScale.z) / 3;
    if (avg > 0.01) {
      hand.scale.setScalar(1 / avg);
    }
  }
}

/**
 * Calcula el Box3 real tras aplicar skinning (para apoyar los pies exactamente en y = 0 al cargar).
 */
function computeSkinnedBox3(root: THREE.Object3D): THREE.Box3 {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  let hasSkinned = false;

  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      hasSkinned = true;
      obj.skeleton.update();
      const pos = obj.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        obj.applyBoneTransform(i, v);
        v.applyMatrix4(obj.matrixWorld);
        box.expandByPoint(v);
      }
    }
  });

  if (!hasSkinned || box.isEmpty()) {
    box.setFromObject(root);
  }
  return box;
}

/**
 * Mapea un esqueleto humanoide externo (UniRig `bone_0..55` o Mixamo `mixamorig...`)
 * a los slots biomecánicos de Solsticio con cuaterniones de reposo cacheados.
 */
function mapExternalSkeleton(
  model: THREE.Object3D,
  charId: CharacterId,
  modelScale: number,
  materials?: SharedMaterials
): {
  skinnedPose?: ExternalSkinnedPose;
  weaponPivot?: THREE.Object3D;
  bladeAuraMat?: THREE.MeshStandardMaterial;
  voltAuraNodes: THREE.Object3D[];
  extraOwnedMaterials: THREE.Material[];
} {
  model.updateMatrixWorld(true);
  const byName = new Map<string, THREE.Object3D>();
  model.traverse((obj) => {
    if (obj.name) byName.set(obj.name, obj);
  });

  const modelWorldQ = new THREE.Quaternion();
  model.getWorldQuaternion(modelWorldQ);
  const modelInvWorldQ = modelWorldQ.clone().invert();

  const isUniRig = byName.has('bone_0') && byName.has('bone_5') && byName.has('bone_27');
  const find = (...names: string[]) => {
    for (const n of names) {
      const hit = byName.get(n);
      if (hit) return hit;
    }
    return undefined;
  };

  let pose: ExternalSkinnedPose | undefined;
  if (isUniRig) {
    // En UniRig (+Z frente, +Y arriba): +X es lado IZQUIERDO anatómico (hombrera de Jayce), -X es lado DERECHO (mano de lanza)
    pose = {
      hips: captureBone(find('bone_0'), modelInvWorldQ),
      spine: captureBone(find('bone_1'), modelInvWorldQ),
      chest: captureBone(find('bone_2'), modelInvWorldQ),
      upperChest: captureBone(find('bone_3'), modelInvWorldQ),
      head: captureBone(find('bone_47'), modelInvWorldQ),
      leftShoulder: captureBone(find('bone_4'), modelInvWorldQ),
      leftArm: captureBone(find('bone_5'), modelInvWorldQ),
      leftForearm: captureBone(find('bone_6'), modelInvWorldQ),
      leftHand: captureBone(find('bone_7'), modelInvWorldQ),
      rightShoulder: captureBone(find('bone_26'), modelInvWorldQ),
      rightArm: captureBone(find('bone_27'), modelInvWorldQ),
      rightForearm: captureBone(find('bone_28'), modelInvWorldQ),
      rightHand: captureBone(find('bone_29'), modelInvWorldQ),
      leftThigh: captureBone(find('bone_48'), modelInvWorldQ),
      leftShin: captureBone(find('bone_49'), modelInvWorldQ),
      rightThigh: captureBone(find('bone_52'), modelInvWorldQ),
      rightShin: captureBone(find('bone_53'), modelInvWorldQ),
    };
  } else if (find('mixamorigHips', 'Hips')) {
    pose = {
      hips: captureBone(find('mixamorigHips', 'Hips'), modelInvWorldQ),
      spine: captureBone(find('mixamorigSpine', 'Spine'), modelInvWorldQ),
      chest: captureBone(find('mixamorigSpine1', 'Spine1'), modelInvWorldQ),
      upperChest: captureBone(find('mixamorigSpine2', 'Spine2'), modelInvWorldQ),
      head: captureBone(find('mixamorigHead', 'Head'), modelInvWorldQ),
      leftShoulder: captureBone(find('mixamorigLeftShoulder', 'LeftShoulder'), modelInvWorldQ),
      leftArm: captureBone(find('mixamorigLeftArm', 'LeftArm'), modelInvWorldQ),
      leftForearm: captureBone(find('mixamorigLeftForeArm', 'LeftForeArm'), modelInvWorldQ),
      leftHand: captureBone(find('mixamorigLeftHand', 'LeftHand'), modelInvWorldQ),
      rightShoulder: captureBone(find('mixamorigRightShoulder', 'RightShoulder'), modelInvWorldQ),
      rightArm: captureBone(find('mixamorigRightArm', 'RightArm'), modelInvWorldQ),
      rightForearm: captureBone(find('mixamorigRightForeArm', 'RightForeArm'), modelInvWorldQ),
      rightHand: captureBone(find('mixamorigRightHand', 'RightHand'), modelInvWorldQ),
      leftThigh: captureBone(find('mixamorigLeftUpLeg', 'LeftUpLeg'), modelInvWorldQ),
      leftShin: captureBone(find('mixamorigLeftLeg', 'LeftLeg'), modelInvWorldQ),
      rightThigh: captureBone(find('mixamorigRightUpLeg', 'RightUpLeg'), modelInvWorldQ),
      rightShin: captureBone(find('mixamorigRightLeg', 'RightLeg'), modelInvWorldQ),
    };
  }

  const voltAuraNodes: THREE.Object3D[] = [];
  const extraOwnedMaterials: THREE.Material[] = [];
  let weaponPivot: THREE.Object3D | undefined;
  let bladeAuraMat: THREE.MeshStandardMaterial | undefined;

  // Adjuntar arma y micro-rayos de Ascensión Voltaica en el hueso de la mano derecha de Jayce
  if (pose && charId === 'jayce' && pose.rightHand) {
    const handBone = pose.rightHand.bone;
    const handWorldQ = new THREE.Quaternion();
    handBone.getWorldQuaternion(handWorldQ);
    const handModelQ = modelInvWorldQ.clone().multiply(handWorldQ);

    const weaponMount = new THREE.Group();
    weaponMount.name = 'external_weapon_mount';
    // Contrarrotar la orientación del hueso para que +Y del arma sea vertical arriba y +Z al frente
    weaponMount.quaternion.copy(handModelQ).invert();
    // Compensar escala mundial real del hueso de la mano para que la lanza esté en metros reales 1:1 sin estirarse
    const handWorldScale = new THREE.Vector3();
    handBone.getWorldScale(handWorldScale);
    const avgHandScale = (handWorldScale.x + handWorldScale.y + handWorldScale.z) / 3;
    const invScale = avgHandScale > 0.01 ? 1 / avgHandScale : modelScale > 0.01 ? 1 / modelScale : 1;
    weaponMount.scale.setScalar(invScale);
    // Desplazar exactamente al hueco interior de la palma cerrada de la mano derecha (+X local = interior palma)
    weaponMount.position.set(0.048, 0.092, -0.008);
    handBone.add(weaponMount);

    // Cerrar firmemente los dedos de la mano derecha (bone_30..44) alrededor del asta de la lanza
    // En bone_29: +X apunta hacia la palma, +Y hacia las puntas -> rotación negativa en Z (-Z) cierra los dedos hacia la palma
    const curlBone = (name: string, rx: number, rz: number) => {
      const fb = byName.get(name);
      if (!fb) return;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'XYZ'));
      fb.quaternion.multiply(q);
    };
    const curlFingerChain = (p: string, m: string, d: string, baseRz: number) => {
      curlBone(p, 0.03, baseRz);
      curlBone(m, 0.03, baseRz * 1.15);
      curlBone(d, 0.0, baseRz * 0.78);
    };
    // 4 dedos principales cerrados en puño firme abrazando el asta
    curlFingerChain('bone_33', 'bone_34', 'bone_35', -0.92);
    curlFingerChain('bone_36', 'bone_37', 'bone_38', -0.96);
    curlFingerChain('bone_39', 'bone_40', 'bone_41', -0.98);
    curlFingerChain('bone_42', 'bone_43', 'bone_44', -0.98);
    // Pulgar recogido por delante cerrando la pinza sobre el asta
    curlBone('bone_30', -0.24, -0.32);
    curlBone('bone_31', -0.18, -0.62);
    curlBone('bone_32', -0.08, -0.52);

    const spear = buildJayceAthenianSpear(materials);
    weaponMount.add(spear.spearPivot);
    pose.weaponMount = weaponMount;
    weaponPivot = spear.spearPivot;
    bladeAuraMat = spear.bladeAuraMat;
    voltAuraNodes.push(...spear.voltAuraNodes);
    extraOwnedMaterials.push(...spear.ownedMaterials);

    // Micro-rayos irregulares en extremidades para Ascensión Voltaica / Dash Relámpago
    const addLimbArc = (slot: ExternalSkinnedBone | undefined, seed: number) => {
      if (!slot) return;
      const mount = new THREE.Group();
      mount.scale.setScalar(invScale);
      const arc = createJaggedArc(
        new THREE.Vector3(0.08, 0.0, 0.05),
        new THREE.Vector3(-0.08, 0.32, -0.05),
        5,
        0.048,
        0.0085,
        spear.bladeAuraMat,
        seed
      );
      arc.visible = false;
      mount.add(arc);
      slot.bone.add(mount);
      voltAuraNodes.push(arc);
    };
    addLimbArc(pose.leftForearm, 1.3);
    addLimbArc(pose.rightForearm, 4.1);
    addLimbArc(pose.leftShin, 6.7);
    addLimbArc(pose.rightShin, 9.2);
  }

  return {
    skinnedPose: pose,
    weaponPivot,
    bladeAuraMat,
    voltAuraNodes,
    extraOwnedMaterials,
  };
}

const glbBufferCache = new Map<string, Promise<ArrayBuffer>>();

function fetchGlbBuffer(url: string): Promise<ArrayBuffer> {
  let pending = glbBufferCache.get(url);
  if (!pending) {
    pending = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
      return res.arrayBuffer();
    });
    pending.catch(() => {
      glbBufferCache.delete(url);
    });
    glbBufferCache.set(url, pending);
  }
  return pending;
}

/**
 * Hook opcional y no bloqueante para cargar modelos 3D externos (.glb)
 * declarados en `public/models/manifest.json` (esculpidos PBR + auto-rig).
 * Si no hay entrada para el héroe/skin, devuelve `null` al instante sin errores 404.
 */
export async function tryLoadExternalHeroRig(
  charId: CharacterId,
  skinId: string,
  materials?: SharedMaterials
): Promise<Rig3D | null> {
  const manifest = await loadManifest();
  const heroes = manifest.heroes;
  if (!heroes) return null;

  const url = heroes[skinId] ?? heroes[charId];
  if (!url) return null;

  try {
    const [{ GLTFLoader }, rawBuf] = await Promise.all([
      import('three/examples/jsm/loaders/GLTFLoader.js'),
      fetchGlbBuffer(url),
    ]);
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(rawBuf.slice(0), '');

    const comY = 0.96;
    const root = new THREE.Group();
    const rollPivot = new THREE.Group();
    rollPivot.position.y = comY;
    root.add(rollPivot);

    const body = new THREE.Group();
    body.position.y = -comY;
    rollPivot.add(body);

    const model = gltf.scene;
    if (charId === 'jayce') {
      applyJayceUniRigProportions(model);
    }
    // Normalizar altura a proporciones heroicas de Solsticio (+4.9% para lectura clara en cámara isométrica, <= +6%) y apoyar pies en y = 0
    const targetHeight = charId === 'jayce' ? 2.14 : 1.96;
    const box = computeSkinnedBox3(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = size.y > 0.01 ? targetHeight / size.y : 1;
    model.scale.setScalar(scale);

    const scaledBox = computeSkinnedBox3(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    model.position.set(-center.x, -scaledBox.min.y, -center.z);
    body.add(model);

    // Calibrar PBR del GLB y registrar SOLO las texturas propias del GLB antes de adjuntar armas procedurales
    // (evita que dispose() destruya texturas compartidas de SharedMaterials clonadas en la lanza de Jayce)
    const glbOwnedTextures = new Set<THREE.Texture>();
    model.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        // Evitar que el frustum culling estático oculte al héroe cuando los huesos se mueven en dash/ataque
        obj.frustumCulled = false;
      }
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial) {
            // Calibrar al tono gótico-alquímico Ash & Cinder sin reemplazar texturas del GLB
            m.color.setHex(0xd8d3cc);
            m.metalness = Math.min(m.metalness, 0.72);
            m.roughness = Math.max(m.roughness, 0.38);
            m.envMapIntensity = 0.96;
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.anisotropy = 8;
              glbOwnedTextures.add(m.map);
            }
            if (m.normalMap) {
              m.normalMap.colorSpace = THREE.NoColorSpace;
              m.normalMap.anisotropy = 8;
              m.normalScale.set(1.2, 1.2);
              glbOwnedTextures.add(m.normalMap);
            }
            if (m.roughnessMap) {
              m.roughnessMap.colorSpace = THREE.NoColorSpace;
              m.roughnessMap.anisotropy = 8;
              glbOwnedTextures.add(m.roughnessMap);
            }
            if (m.metalnessMap) {
              m.metalnessMap.colorSpace = THREE.NoColorSpace;
              m.metalnessMap.anisotropy = 8;
              glbOwnedTextures.add(m.metalnessMap);
            }
            if (m.emissiveMap) {
              m.emissiveMap.colorSpace = THREE.SRGBColorSpace;
              m.emissiveMap.anisotropy = 8;
              m.emissiveIntensity = 1.35;
              glbOwnedTextures.add(m.emissiveMap);
            }
            m.needsUpdate = true;
          }
        }
      }
    });

    // Mapear esqueleto skinned (UniRig / Mixamo) y adjuntar armas/efectos 0 GC
    const {
      skinnedPose,
      weaponPivot,
      bladeAuraMat,
      voltAuraNodes,
      extraOwnedMaterials,
    } = mapExternalSkeleton(model, charId, scale, materials);

    const meshes: THREE.Mesh[] = [];
    const origMaterials: THREE.Material[] = [];
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        // Evitar shadow-acne en el rostro de mallas SkinnedMesh de alta densidad durante primeros planos
        obj.receiveShadow = !(obj instanceof THREE.SkinnedMesh);
        // No incluir los micro-rayos transparentes ni la punta emisiva en hitFlash si se prefiere, pero sí el cuerpo y arma
        if (!voltAuraNodes.includes(obj)) {
          meshes.push(obj);
          origMaterials.push(obj.material as THREE.Material);
        }
      }
    });

    let mixer: THREE.AnimationMixer | undefined;
    let externalActions: Rig3D['externalActions'];

    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(model);
      const idleClip = matchClip(gltf.animations, [/idle/i, /stand/i, /breath/i]) ?? gltf.animations[0];
      const runClip = matchClip(gltf.animations, [/run/i, /walk/i, /sprint/i, /move/i]);
      const rollClip = matchClip(gltf.animations, [/roll/i, /dodge/i, /dash/i, /evade/i]);
      const attackClip = matchClip(gltf.animations, [/attack/i, /slash/i, /cast/i, /swing/i, /throw/i]);

      externalActions = {};
      if (idleClip) externalActions.idle = mixer.clipAction(idleClip);
      if (runClip) externalActions.run = mixer.clipAction(runClip);
      if (rollClip) {
        externalActions.roll = mixer.clipAction(rollClip);
        externalActions.roll.setLoop(THREE.LoopOnce, 1);
      }
      if (attackClip) {
        externalActions.attack = mixer.clipAction(attackClip);
        externalActions.attack.setLoop(THREE.LoopOnce, 1);
      }
      externalActions.idle?.play();
    }

    const dispose = () => {
      mixer?.stopAllAction();
      const disposedMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (disposedMats.has(m)) continue;
            disposedMats.add(m);
            m.dispose();
          }
        }
      });
      for (const m of extraOwnedMaterials) {
        if (disposedMats.has(m)) continue;
        disposedMats.add(m);
        m.dispose();
      }
      for (const tex of glbOwnedTextures) {
        tex.dispose();
      }
      glbOwnedTextures.clear();
    };

    return {
      root,
      rollPivot,
      body,
      skinnedPose,
      weaponPivot,
      bladeAuraMat,
      voltAuraNodes,
      meshes,
      origMaterials,
      mixer,
      externalActions,
      dispose,
    };
  } catch (err) {
    console.warn('[glbLoader] No se pudo cargar el modelo externo:', url, err);
    return null;
  }
}

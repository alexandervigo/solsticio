import * as THREE from 'three';

export interface Rig3D {
  root: THREE.Group;
  /** Centro de masa para rolls y volteretas realistas sin hundirse en el suelo */
  rollPivot?: THREE.Group;
  body: THREE.Group;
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
  offhandPivot?: THREE.Object3D;
  cape?: THREE.Object3D;
  hair?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  halo?: THREE.Object3D;
  spinner?: THREE.Object3D;
  /** Efectos ligeros prealocados para ataques en vista previa (0 GC) */
  slashTrail?: THREE.Mesh;
  thrownBottle?: THREE.Group;
  thrownSplash?: THREE.Mesh;
  castPulse?: THREE.Mesh;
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

  return {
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
    crimsonCloth: new THREE.MeshStandardMaterial({
      color: 0x821c22,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
    ochreCloth: new THREE.MeshStandardMaterial({
      color: 0xb59142,
      roughness: 0.84,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
    crimsonGlow: smooth(0xe63c3e, 0.22, 0.12, 0xd4262a, 1.4),
    obsidian: new THREE.MeshStandardMaterial({
      color: 0x1c1d27,
      roughness: 0.48,
      metalness: 0.35,
      side: THREE.DoubleSide,
    }),
    slateStone: new THREE.MeshStandardMaterial({
      color: 0x3b3e4a,
      roughness: 0.92,
      metalness: 0.14,
      flatShading: true,
    }),
    jadeCloth: new THREE.MeshStandardMaterial({
      color: 0x1f524a,
      roughness: 0.72,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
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

/** Genera un mapa de entorno PBR 360° luminoso para reflejos metálicos */
export function createCathedralEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x3a4052);

  const panels: Array<[number, number, number, number, number, number]> = [
    [0, 9, 2, 16, 16, 0xf2f6ff],
    [0, 3, 9, 14, 10, 0xd8e0f0],
    [-8, 4, -4, 10, 8, 0xffc67a],
    [8, 4, 4, 10, 8, 0xa8bcd8],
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

import * as THREE from 'three';
import type { Rig3D } from './render/materials3d';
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
 * Hook opcional y no bloqueante para cargar modelos 3D externos (.glb)
 * declarados en `public/models/manifest.json` (por ejemplo, exportados desde Tripo 3D).
 * Si no hay entrada para el héroe/skin, devuelve `null` al instante sin errores 404.
 */
export async function tryLoadExternalHeroRig(
  charId: CharacterId,
  skinId: string
): Promise<Rig3D | null> {
  const manifest = await loadManifest();
  const heroes = manifest.heroes;
  if (!heroes) return null;

  const url = heroes[skinId] ?? heroes[charId];
  if (!url) return null;

  try {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();
    const gltf = await loader.loadAsync(url);

    const root = new THREE.Group();
    const body = new THREE.Group();
    root.add(body);

    const model = gltf.scene;
    // Normalizar altura a ~1.95 unidades de Solsticio y apoyar pies en y = 0
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const scale = size.y > 0.01 ? 1.95 / size.y : 1;
    model.scale.setScalar(scale);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    model.position.set(-center.x, -scaledBox.min.y, -center.z);
    body.add(model);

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
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    };

    return { root, body, meshes, origMaterials, mixer, externalActions, dispose };
  } catch {
    return null;
  }
}

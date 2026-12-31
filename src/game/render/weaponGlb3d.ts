import * as THREE from 'three';
import type { Rig3D } from './materials3d';

const weaponCache = new Map<string, Promise<THREE.Group | null>>();

function loadWeaponTemplate(url: string): Promise<THREE.Group | null> {
  const existing = weaponCache.get(url);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const group = new THREE.Group();
      group.name = `WeaponGLB_${url}`;
      group.add(gltf.scene);

      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat instanceof THREE.MeshStandardMaterial) {
              mat.envMapIntensity = mat.metalness > 0.35 ? 1.25 : 0.85;
            }
          }
        }
      });

      return group;
    } catch (err) {
      console.warn(`[weaponGlb3d] Failed to load ${url}, keeping procedural fallback.`, err);
      return null;
    }
  })();

  weaponCache.set(url, promise);
  return promise;
}

/**
 * Adjunta un arma .glb generada con Blender CLI dentro de `weaponPivot`,
 * reemplazando `fallbackGroup` apenas se resuelve el asset cacheado.
 * Registra los meshes en `rig.meshes` / `rig.origMaterials` para hit-flash (0 GC por frame).
 */
export function attachGlbWeapon(
  url: string,
  weaponPivot: THREE.Group,
  fallbackGroup: THREE.Group,
  rig: Rig3D
): void {
  void loadWeaponTemplate(url).then((template) => {
    if (!template || !weaponPivot.parent) return;

    const instance = template.clone(true);
    fallbackGroup.visible = false;
    weaponPivot.remove(fallbackGroup);
    weaponPivot.add(instance);

    // Remover meshes del fallback de las listas de hit-flash y registrar los del GLB
    const fallbackMeshes = new Set<THREE.Mesh>();
    fallbackGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) fallbackMeshes.add(obj);
    });
    for (let i = rig.meshes.length - 1; i >= 0; i--) {
      if (fallbackMeshes.has(rig.meshes[i])) {
        rig.meshes.splice(i, 1);
        rig.origMaterials.splice(i, 1);
      }
    }

    instance.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        rig.meshes.push(obj);
        rig.origMaterials.push(obj.material as THREE.Material);
      }
    });
  });
}

export interface ModularPartSlot {
  pivot: THREE.Group;
  fallback: THREE.Group;
}

/**
 * Adjunta un héroe modular .glb generado con Blender CLI a los pivotes exactos de `Rig3D`.
 * Cada nodo nombrado (ej. `Vaelen_Torso`, `Vaelen_Head`, `Vaelen_ArmL`) transfiere sus mallas
 * hijas directas al pivote correspondiente sin tocar armas, VFX ni ornamentos de skins.
 */
export function attachModularHeroGlb(
  url: string,
  slots: Record<string, ModularPartSlot>,
  rig: Rig3D
): void {
  void loadWeaponTemplate(url).then((template) => {
    if (!template || !rig.root.parent) return;

    const instance = template.clone(true);
    const fallbackMeshes = new Set<THREE.Mesh>();

    for (const [nodeName, { pivot, fallback }] of Object.entries(slots)) {
      const glbNode = instance.getObjectByName(nodeName);
      if (!glbNode) continue;

      // Recolectar únicamente los meshes hijos directos del pivote (no sub-pivotes como Head dentro de Torso)
      const directMeshes: THREE.Object3D[] = [];
      for (const child of glbNode.children) {
        if (child instanceof THREE.Mesh) {
          directMeshes.push(child);
        }
      }
      if (directMeshes.length === 0) continue;

      fallback.traverse((obj) => {
        if (obj instanceof THREE.Mesh) fallbackMeshes.add(obj);
      });
      fallback.visible = false;
      pivot.remove(fallback);

      const partGroup = new THREE.Group();
      partGroup.name = `GLBPart_${nodeName}`;
      for (const mesh of directMeshes) {
        partGroup.add(mesh);
      }
      pivot.add(partGroup);

      partGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          rig.meshes.push(obj);
          rig.origMaterials.push(obj.material as THREE.Material);
        }
      });
    }

    if (fallbackMeshes.size > 0) {
      for (let i = rig.meshes.length - 1; i >= 0; i--) {
        if (fallbackMeshes.has(rig.meshes[i])) {
          rig.meshes.splice(i, 1);
          rig.origMaterials.splice(i, 1);
        }
      }
    }
  });
}

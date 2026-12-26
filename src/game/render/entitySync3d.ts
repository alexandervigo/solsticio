import * as THREE from 'three';
import { getSkinDef } from '../catalog';
import type { EnemyKind } from '../core/entities';
import { tryLoadExternalHeroRig } from '../glbLoader';
import type { CharacterId } from '../types';
import { animateRig } from './animator3d';
import { buildEnemyRig } from './enemies3d';
import { buildHeroRig } from './heroes3d';
import { disposeRigGeometries, type Rig3D, type SharedMaterials } from './materials3d';
import { createContactShadowTexture } from './pbrTextures3d';
import { WORLD_SCALE, type RenderState3D } from './types';

/**
 * Sincroniza el rig del héroe y un pool reutilizable de rigs de enemigos por tipo (`EnemyKind`),
 * eliminando fugas de BufferGeometry y evitando picos de GC al aparecer/morir oleadas.
 */
export class EntitySync3D {
  private readonly scene: THREE.Scene;
  private readonly materials: SharedMaterials;
  private readonly heroRing: THREE.Mesh;
  private readonly contactShadowTex: THREE.CanvasTexture;
  private readonly contactShadowIM: THREE.InstancedMesh;
  private readonly shadowDummy = new THREE.Object3D();

  private heroRig: Rig3D | null = null;
  private heroCharId: CharacterId | null = null;
  private heroSkinId: string | null = null;
  private heroLoadSeq = 0;
  private heroAngle = 0;

  private readonly activeEnemies = new Map<number, { rig: Rig3D; kind: EnemyKind }>();
  private readonly freeEnemyPools = new Map<EnemyKind, Rig3D[]>();
  private readonly aliveIds = new Set<number>();

  constructor(scene: THREE.Scene, materials: SharedMaterials) {
    this.scene = scene;
    this.materials = materials;

    const ringGeo = new THREE.RingGeometry(0.62, 0.72, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc89b54,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    this.heroRing = new THREE.Mesh(ringGeo, ringMat);
    this.heroRing.rotation.x = -Math.PI * 0.5;
    this.heroRing.position.y = 0.03;
    this.scene.add(this.heroRing);

    // Sombras de contacto suaves instanciadas (1 draw call para héroe + todos los enemigos)
    this.contactShadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    shadowGeo.rotateX(-Math.PI * 0.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
    });
    this.contactShadowIM = new THREE.InstancedMesh(shadowGeo, shadowMat, 160);
    this.contactShadowIM.count = 0;
    this.contactShadowIM.frustumCulled = false;
    this.scene.add(this.contactShadowIM);
  }

  public sync(state: RenderState3D, dt: number): void {
    const px = state.player.x * WORLD_SCALE;
    const pz = state.player.y * WORLD_SCALE;

    this.syncHero(state, px, pz, dt);
    this.syncEnemies(state, px, pz);
    this.syncContactShadows(state, px, pz);
  }

  private syncContactShadows(state: RenderState3D, px: number, pz: number): void {
    let idx = 0;
    // Hero contact shadow
    this.shadowDummy.position.set(px, 0.025, pz);
    this.shadowDummy.rotation.set(0, 0, 0);
    this.shadowDummy.scale.set(1.15, 1, 1.15);
    this.shadowDummy.updateMatrix();
    this.contactShadowIM.setMatrixAt(idx++, this.shadowDummy.matrix);

    const maxEnemies = Math.min(state.enemies.length, 159);
    for (let i = 0; i < maxEnemies; i++) {
      const e = state.enemies[i];
      const sc = e.kind === 'boss' ? 2.4 : e.kind === 'miniboss' ? 1.65 : e.kind === 'golem' ? 1.35 : 0.95;
      this.shadowDummy.position.set(e.x * WORLD_SCALE, 0.022, e.y * WORLD_SCALE);
      this.shadowDummy.scale.set(sc, 1, sc);
      this.shadowDummy.updateMatrix();
      this.contactShadowIM.setMatrixAt(idx++, this.shadowDummy.matrix);
    }
    this.contactShadowIM.count = idx;
    this.contactShadowIM.instanceMatrix.needsUpdate = true;
  }

  private syncHero(state: RenderState3D, px: number, pz: number, dt: number): void {
    const activeSkin = getSkinDef(state.player.characterId, state.player.skinId);
    if (
      this.heroCharId !== state.player.characterId ||
      this.heroSkinId !== activeSkin.id ||
      !this.heroRig
    ) {
      if (this.heroRig) {
        this.scene.remove(this.heroRig.root);
        disposeRigGeometries(this.heroRig);
      }
      this.heroRig = buildHeroRig(state.player.characterId, this.materials, activeSkin);
      this.heroCharId = state.player.characterId;
      this.heroSkinId = activeSkin.id;
      this.scene.add(this.heroRig.root);

      // Hook opcional: si hay un .glb registrado en public/models/manifest.json, cargarlo sin bloquear
      const seq = ++this.heroLoadSeq;
      void tryLoadExternalHeroRig(state.player.characterId, activeSkin.id).then((extRig) => {
        if (!extRig || seq !== this.heroLoadSeq) {
          extRig?.dispose?.();
          return;
        }
        if (this.heroRig) {
          this.scene.remove(this.heroRig.root);
          disposeRigGeometries(this.heroRig);
        }
        this.heroRig = extRig;
        this.scene.add(extRig.root);
      });
    }

    const targetAngle = Math.atan2(state.player.facingX, state.player.facingY);
    let diff = targetAngle - this.heroAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heroAngle += diff * (1 - Math.exp(-15 * dt));

    const inBossIntro = Boolean(state.bossIntro?.active);
    this.heroRig.root.position.set(px, 0, pz);
    this.heroRig.root.rotation.y = this.heroAngle;
    animateRig(this.heroRig, {
      time: state.elapsed,
      walkPhase: inBossIntro ? 0 : state.player.walkPhase,
      isMoving: inBossIntro ? false : state.player.isMoving,
      attackProgress: inBossIntro ? 0 : state.player.attackProgress,
      spinProgress: inBossIntro ? 0 : state.player.spinProgress,
      dodgeProgress: inBossIntro ? 0 : state.player.dodgeProgress,
      ultProgress: inBossIntro ? 0 : state.player.ultProgress,
      characterId: state.player.characterId,
      hitFlash: inBossIntro ? false : state.player.hurtFlash,
      flashMat: this.materials.hitFlash,
      dt,
    });

    this.heroRing.position.set(px, 0.04, pz);
    (this.heroRing.material as THREE.MeshBasicMaterial).color.set(activeSkin.accentColor);
  }

  private syncEnemies(state: RenderState3D, px: number, pz: number): void {
    this.aliveIds.clear();

    for (const e of state.enemies) {
      this.aliveIds.add(e.id);
      let entry = this.activeEnemies.get(e.id);
      if (!entry) {
        const rig = this.acquireEnemyRig(e.kind);
        entry = { rig, kind: e.kind };
        this.activeEnemies.set(e.id, entry);
      }
      const ex = e.x * WORLD_SCALE;
      const ez = e.y * WORLD_SCALE;
      entry.rig.root.position.set(ex, 0, ez);
      const inIntroBoss = e.kind === 'boss' && Boolean(state.bossIntro?.active);
      if (inIntroBoss) {
        entry.rig.root.rotation.y = 0; // Mirando directo hacia el sur (+Z) donde está el héroe
      } else if (e.kind === 'boss' && (e.bossDashing || e.bossAnimKind === 'dash_charge') && e.bossDashDirX !== undefined && e.bossDashDirY !== undefined) {
        entry.rig.root.rotation.y = Math.atan2(e.bossDashDirX, e.bossDashDirY);
      } else {
        entry.rig.root.rotation.y = Math.atan2(px - ex, pz - ez);
      }
      animateRig(entry.rig, {
        time: state.elapsed,
        walkPhase: inIntroBoss ? 0 : state.elapsed * 7.5 + e.id * 1.7,
        isMoving: inIntroBoss ? e.bossAnimKind === 'intro_walk_drag' : true,
        attackProgress: 0,
        hitFlash: e.hitFlash,
        flashMat: this.materials.hitFlash,
        isFloating: e.kind === 'wisp' || e.kind === 'wraith',
        isBoss: e.kind === 'boss',
        bossAnimKind: e.bossAnimKind,
        bossAnimProgress: e.bossAnimProgress,
      });
    }

    for (const [id, entry] of this.activeEnemies.entries()) {
      if (!this.aliveIds.has(id)) {
        this.releaseEnemyRig(entry.kind, entry.rig);
        this.activeEnemies.delete(id);
      }
    }
  }

  private acquireEnemyRig(kind: EnemyKind): Rig3D {
    const pool = this.freeEnemyPools.get(kind);
    if (pool && pool.length > 0) {
      const rig = pool.pop()!;
      rig.root.visible = true;
      return rig;
    }
    const rig = buildEnemyRig(kind, this.materials);
    this.scene.add(rig.root);
    return rig;
  }

  private releaseEnemyRig(kind: EnemyKind, rig: Rig3D): void {
    rig.root.visible = false;
    // Restaurar materiales originales si estaba en hitFlash
    for (let i = 0; i < rig.meshes.length; i++) {
      rig.meshes[i].material = rig.origMaterials[i];
    }
    let pool = this.freeEnemyPools.get(kind);
    if (!pool) {
      pool = [];
      this.freeEnemyPools.set(kind, pool);
    }
    pool.push(rig);
  }

  public dispose(): void {
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
      disposeRigGeometries(this.heroRig);
      this.heroRig = null;
    }
    for (const entry of this.activeEnemies.values()) {
      this.scene.remove(entry.rig.root);
      disposeRigGeometries(entry.rig);
    }
    this.activeEnemies.clear();

    for (const pool of this.freeEnemyPools.values()) {
      for (const rig of pool) {
        this.scene.remove(rig.root);
        disposeRigGeometries(rig);
      }
    }
    this.freeEnemyPools.clear();

    this.scene.remove(this.heroRing);
    this.heroRing.geometry.dispose();
    (this.heroRing.material as THREE.Material).dispose();

    this.scene.remove(this.contactShadowIM);
    this.contactShadowIM.geometry.dispose();
    (this.contactShadowIM.material as THREE.Material).dispose();
    this.contactShadowTex.dispose();
  }
}

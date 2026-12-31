import * as THREE from 'three';
import { getSkinDef } from '../catalog';
import type { EnemyKind } from '../core/entities';
import { tryLoadExternalHeroRig } from '../glbLoader';
import type { CharacterId } from '../types';
import { animateRig } from './animator3d';
import { buildEnemyRig } from './enemies3d';
import { buildHeroRig } from './heroes3d';
import { disposeRigGeometries, type Rig3D, type SharedMaterials } from './materials3d';
import {
  ensureMotionCraftState,
  resetMotionCraftState,
  updateWorldFootLock,
} from './motionCraft3d';
import { createContactShadowTexture } from './pbrTextures3d';
import { WORLD_SCALE, type RenderState3D } from './types';

/**
 * Sincroniza el rig del héroe y un pool reutilizable de rigs de enemigos por tipo (`EnemyKind`),
 * eliminando fugas de BufferGeometry y evitando picos de GC al aparecer/morir oleadas.
 */
export class EntitySync3D {
  private readonly scene: THREE.Scene;
  private readonly materials: SharedMaterials;
  private readonly heroRingGroup: THREE.Group;
  private readonly heroRing: THREE.Mesh;
  private readonly heroAimArrow: THREE.Mesh;
  private readonly voidArcMesh: THREE.Mesh;
  private readonly voidArcMat: THREE.ShaderMaterial;
  private readonly contactShadowTex: THREE.CanvasTexture;
  private readonly contactShadowIM: THREE.InstancedMesh;
  private readonly shadowDummy = new THREE.Object3D();

  private heroRig: Rig3D | null = null;
  private heroCharId: CharacterId | null = null;
  private heroSkinId: string | null = null;
  private heroLoadSeq = 0;
  private heroAngle = 0;
  private fallenBossRig: Rig3D | null = null;
  private highDensityMesh = true;
  private contactAoEnabled = true;

  private readonly activeEnemies = new Map<number, { rig: Rig3D; kind: EnemyKind; shadowActive: boolean }>();
  private readonly freeEnemyPools = new Map<EnemyKind, Rig3D[]>();
  private readonly aliveIds = new Set<number>();
  private readonly deadEnemyIds: number[] = [];
  private readonly cullSphere = new THREE.Sphere();
  private frameCounter = 0;
  private disposed = false;
  private heroAccentColor = new THREE.Color(0xc89b54);
  private readonly heroAnimOpts: Parameters<typeof animateRig>[1];
  private readonly enemyAnimOpts: Parameters<typeof animateRig>[1];

  constructor(scene: THREE.Scene, materials: SharedMaterials) {
    this.scene = scene;
    this.materials = materials;
    this.heroAnimOpts = {
      time: 0,
      walkPhase: 0,
      isMoving: false,
      attackProgress: 0,
      attackAnimKind: 'normal',
      attackComboStep: 0,
      spinProgress: 0,
      dodgeProgress: 0,
      ultProgress: 0,
      ultReady: false,
      voidBladeActive: false,
      voltBodyActive: false,
      moveForwardDot: 1,
      moveRightDot: 0,
      rootYaw: 0,
      characterId: 'vaelen',
      hitFlash: false,
      flashMat: materials.hitFlash,
      dt: 0.016,
    };
    this.enemyAnimOpts = {
      time: 0,
      walkPhase: 0,
      isMoving: true,
      attackProgress: 0,
      hitFlash: false,
      flashMat: materials.hitFlash,
      isFloating: false,
      isBoss: false,
      bossAnimKind: undefined,
      bossAnimProgress: 0,
    };

    this.heroRingGroup = new THREE.Group();
    this.heroRingGroup.position.y = 0.04;

    const ringGeo = new THREE.RingGeometry(0.62, 0.72, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xc89b54,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this.heroRing = new THREE.Mesh(ringGeo, ringMat);
    this.heroRing.rotation.x = -Math.PI * 0.5;
    this.heroRing.layers.set(1);

    // Puntero direccional estilo Hades integrado al anillo del héroe (muestra hacia dónde apuntás)
    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, 0.24);
    arrowShape.lineTo(0.14, 0);
    arrowShape.lineTo(0, 0.06);
    arrowShape.lineTo(-0.14, 0);
    arrowShape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xc89b54,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.heroAimArrow = new THREE.Mesh(arrowGeo, arrowMat);
    this.heroAimArrow.rotation.x = Math.PI * 0.5;
    this.heroAimArrow.position.set(0, 0.005, 0.78);
    this.heroAimArrow.layers.set(1);

    // Arco radial diegético de 5s para "Filo del Vacío" (se vacía limpiamente alrededor del anillo del héroe, 0 GC)
    const voidArcGeo = new THREE.PlaneGeometry(1.92, 1.92);
    this.voidArcMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uProgress;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          if (uProgress <= 0.005) discard;
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float band = smoothstep(0.76, 0.81, r) * (1.0 - smoothstep(0.91, 0.96, r));
          if (band < 0.01) discard;
          // Ángulo normalizado [0..1] empezando desde el frente (+Y en plano rotado)
          float ang = atan(p.x, -p.y); // [-PI, PI]
          float norm = (ang + 3.14159265) / 6.2831853;
          float arcMask = step(norm, uProgress);
          if (arcMask < 0.5) discard;
          float pulse = 0.82 + 0.18 * sin(uTime * 12.0);
          vec3 col = mix(vec3(0.45, 0.42, 1.0), vec3(0.92, 0.96, 1.0), smoothstep(0.82, 0.9, r));
          gl_FragColor = vec4(col * 1.25 * pulse, band * 0.92);
        }
      `,
    });
    this.voidArcMesh = new THREE.Mesh(voidArcGeo, this.voidArcMat);
    this.voidArcMesh.rotation.x = -Math.PI * 0.5;
    this.voidArcMesh.position.y = 0.012;
    this.voidArcMesh.visible = false;
    this.voidArcMesh.layers.set(1);

    this.heroRingGroup.add(this.heroRing, this.heroAimArrow, this.voidArcMesh);
    this.scene.add(this.heroRingGroup);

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
    this.contactShadowIM.layers.set(1);
    this.scene.add(this.contactShadowIM);
  }

  public setGraphicsOptions(opts: { highDensityMesh: boolean; contactAo: boolean }): void {
    this.contactAoEnabled = opts.contactAo;
    this.contactShadowIM.visible = opts.contactAo;
    if (this.highDensityMesh !== opts.highDensityMesh) {
      this.highDensityMesh = opts.highDensityMesh;
      // Forzar reconstrucción limpia del rig del héroe en el siguiente frame (GLB HD vs procedural ligero)
      this.heroCharId = null;
    }
  }

  public sync(state: RenderState3D, dt: number, frustum?: THREE.Frustum): void {
    this.frameCounter++;
    const px = state.player.x * WORLD_SCALE;
    const pz = state.player.y * WORLD_SCALE;

    this.syncHero(state, px, pz, dt);
    this.syncEnemies(state, px, pz, dt, frustum);
    if (this.contactAoEnabled) {
      this.syncContactShadows(state, px, pz, frustum);
    }
  }

  private syncContactShadows(
    state: RenderState3D,
    px: number,
    pz: number,
    frustum?: THREE.Frustum
  ): void {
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
      const ex = e.x * WORLD_SCALE;
      const ez = e.y * WORLD_SCALE;
      if (frustum && e.kind !== 'boss') {
        this.cullSphere.center.set(ex, 0.4, ez);
        this.cullSphere.radius = 1.6;
        if (!frustum.intersectsSphere(this.cullSphere)) continue;
      }
      const sc = e.kind === 'boss' ? 2.4 : e.kind === 'miniboss' ? 1.65 : e.kind === 'golem' ? 1.35 : 0.95;
      this.shadowDummy.position.set(ex, 0.022, ez);
      this.shadowDummy.scale.set(sc, 1, sc);
      this.shadowDummy.updateMatrix();
      this.contactShadowIM.setMatrixAt(idx++, this.shadowDummy.matrix);
    }
    this.contactShadowIM.count = idx;
    this.contactShadowIM.instanceMatrix.needsUpdate = true;
  }

  private syncHero(state: RenderState3D, px: number, pz: number, dt: number): void {
    if (
      this.heroCharId !== state.player.characterId ||
      this.heroSkinId !== state.player.skinId ||
      !this.heroRig
    ) {
      const activeSkin = getSkinDef(state.player.characterId, state.player.skinId);
      if (this.heroRig) {
        this.scene.remove(this.heroRig.root);
        disposeRigGeometries(this.heroRig);
      }
      this.heroCharId = state.player.characterId;
      this.heroSkinId = activeSkin.id;
      this.heroAccentColor.set(activeSkin.accentColor);

      // Cuando Modelos HD está activo para Jayce, no construir ni mostrar el rig procedural;
      // mantener un contenedor vacío hasta que cargue jayce.glb (fallback procedural solo si falla).
      const preferGlbOnly = this.highDensityMesh && state.player.characterId === 'jayce';
      if (preferGlbOnly) {
        const root = new THREE.Group();
        const body = new THREE.Group();
        root.add(body);
        this.heroRig = { root, body, meshes: [], origMaterials: [] };
      } else {
        this.heroRig = buildHeroRig(state.player.characterId, this.materials, activeSkin);
      }
      this.scene.add(this.heroRig.root);

      // Hook opcional: si Modelos HD está activo y hay un .glb registrado en manifest.json, cargarlo sin bloquear
      const seq = ++this.heroLoadSeq;
      if (this.highDensityMesh) {
        void tryLoadExternalHeroRig(state.player.characterId, activeSkin.id, this.materials).then((extRig) => {
          if (this.disposed || seq !== this.heroLoadSeq || !this.highDensityMesh) {
            extRig?.dispose?.();
            return;
          }
          if (!extRig) {
            // Fallback procedural únicamente si no se pudo cargar el GLB
            if (preferGlbOnly && this.heroCharId === state.player.characterId) {
              if (this.heroRig) {
                this.scene.remove(this.heroRig.root);
                disposeRigGeometries(this.heroRig);
              }
              this.heroRig = buildHeroRig(state.player.characterId, this.materials, activeSkin);
              this.scene.add(this.heroRig.root);
            }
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
    }

    const targetAngle = Math.atan2(state.player.facingX, state.player.facingY);
    let diff = targetAngle - this.heroAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heroAngle += diff * (1 - Math.exp(-24 * dt));

    const inBossIntro = Boolean(state.bossIntro?.active);
    const inVictory = Boolean(state.victoryCinematic?.active);
    const inCinematic = inBossIntro || inVictory;
    this.heroRig.root.position.set(px, 0, pz);
    this.heroRig.root.rotation.y = this.heroAngle;
    const hOpts = this.heroAnimOpts;
    hOpts.time = state.elapsed;
    hOpts.walkPhase = inCinematic ? 0 : state.player.walkPhase;
    hOpts.isMoving = inCinematic ? false : state.player.isMoving;
    hOpts.attackProgress = inCinematic ? 0 : state.player.attackProgress;
    hOpts.attackAnimKind = inCinematic ? 'normal' : state.player.attackAnimKind;
    hOpts.attackComboStep = inCinematic ? 0 : state.player.attackComboStep;
    hOpts.spinProgress = inCinematic ? 0 : state.player.spinProgress;
    hOpts.dodgeProgress = inCinematic ? 0 : state.player.dodgeProgress;
    hOpts.ultProgress = inCinematic ? 0 : state.player.ultProgress;
    hOpts.ultReady = inCinematic ? false : state.player.ultReady;
    hOpts.voidBladeActive = inCinematic ? false : state.player.voidBladeActive;
    hOpts.voltBodyActive = inCinematic ? false : state.player.voltBodyActive;
    hOpts.moveForwardDot = inCinematic ? 1 : state.player.moveForwardDot;
    hOpts.moveRightDot = inCinematic ? 0 : state.player.moveRightDot;
    hOpts.speedRatio = inCinematic ? 0 : state.player.moveSpeedRatio;
    hOpts.targetDist = inCinematic ? 0 : state.player.targetDist;
    hOpts.hitDirLocalX = inCinematic ? 0 : state.player.hitDirLocalX;
    hOpts.hitDirLocalZ = inCinematic ? -1 : state.player.hitDirLocalZ;
    hOpts.rootYaw = this.heroAngle;
    hOpts.characterId = state.player.characterId;
    hOpts.hitFlash = inCinematic ? false : state.player.hurtFlash;
    hOpts.dt = dt;
    animateRig(this.heroRig, hOpts);

    this.heroRingGroup.visible = !inVictory;
    this.heroRingGroup.position.set(px, 0.04, pz);
    this.heroRingGroup.rotation.y = this.heroAngle;
    const ringMat = this.heroRing.material as THREE.MeshBasicMaterial;
    const arrowMat = this.heroAimArrow.material as THREE.MeshBasicMaterial;

    if (state.player.voidBladeActive) {
      ringMat.color.setHex(0x818cf8);
    } else {
      ringMat.color.copy(this.heroAccentColor);
    }

    // Lectura diegética del puntero direccional: carmesí si tenés Crítico Garantizado (Paso del Cuervo), blanco brillante si Desenvaine está listo
    if (state.player.guaranteedCrit) {
      arrowMat.color.setHex(0xff3b52);
      const pulse = 1.28 + Math.sin(state.elapsed * 16) * 0.12;
      this.heroAimArrow.scale.setScalar(pulse);
    } else if (state.player.dashSlashReady) {
      arrowMat.color.setHex(0xffffff);
      this.heroAimArrow.scale.setScalar(1.2);
    } else if (state.player.voidBladeActive) {
      arrowMat.color.setHex(0xc7d2fe);
      this.heroAimArrow.scale.setScalar(1.12);
    } else {
      arrowMat.color.copy(this.heroAccentColor);
      this.heroAimArrow.scale.setScalar(1.0);
    }

    // Arco radial diegético de 5s para Filo del Vacío
    const vp = state.player.voidBladeProgress;
    this.voidArcMesh.visible = vp > 0.005;
    if (this.voidArcMesh.visible) {
      this.voidArcMat.uniforms.uProgress.value = vp;
      this.voidArcMat.uniforms.uTime.value = state.elapsed;
    }
  }

  private syncEnemies(state: RenderState3D, px: number, pz: number, dt: number, frustum?: THREE.Frustum): void {
    this.syncFallenBoss(state);
    this.aliveIds.clear();

    for (const e of state.enemies) {
      this.aliveIds.add(e.id);
      let entry = this.activeEnemies.get(e.id);
      if (!entry) {
        const rig = this.acquireEnemyRig(e.kind);
        entry = { rig, kind: e.kind, shadowActive: true };
        this.activeEnemies.set(e.id, entry);
      }
      const ex = e.x * WORLD_SCALE;
      const ez = e.y * WORLD_SCALE;
      const isBossOrMini = e.kind === 'boss' || e.kind === 'miniboss';

      // 1. Frustum Culling para enemigos fuera de cámara (omite draw calls y animación CPU)
      if (frustum && !isBossOrMini) {
        this.cullSphere.center.set(ex, 1.1, ez);
        this.cullSphere.radius = e.kind === 'golem' ? 2.4 : 1.75;
        if (!frustum.intersectsSphere(this.cullSphere)) {
          entry.rig.root.visible = false;
          continue;
        }
      }
      entry.rig.root.visible = true;
      entry.rig.root.position.set(ex, 0, ez);

      const inIntroBoss = e.kind === 'boss' && Boolean(state.bossIntro?.active);
      let targetYaw: number;
      if (inIntroBoss) {
        targetYaw = 0; // Mirando directo hacia el sur (+Z) donde está el héroe
      } else if (e.kind === 'boss' && (e.bossDashing || e.bossAnimKind === 'dash_charge') && e.bossDashDirX !== undefined && e.bossDashDirY !== undefined) {
        targetYaw = Math.atan2(e.bossDashDirX, e.bossDashDirY);
      } else {
        targetYaw = Math.atan2(px - ex, pz - ez);
      }
      // Suavizar giro del Arconte para que #5 Additive Lean y #4 Overlapping Action lean el torque real
      if (e.kind === 'boss' && !inIntroBoss) {
        let dYaw = targetYaw - entry.rig.root.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        entry.rig.root.rotation.y += dYaw * (1 - Math.exp(-10 * dt));
      } else {
        entry.rig.root.rotation.y = targetYaw;
      }

      // 2. Level of Detail (LOD) por distancia: sombras y frecuencia de animación de extremidades
      const dx = ex - px;
      const dz = ez - pz;
      const distSq = dx * dx + dz * dz;
      const wantShadow = isBossOrMini || distSq < 196; // < 14u proyecta sombra
      if (entry.shadowActive !== wantShadow) {
        entry.shadowActive = wantShadow;
        const meshes = entry.rig.meshes;
        for (let m = 0; m < meshes.length; m++) {
          meshes[m].castShadow = wantShadow;
        }
      }

      // LOD de animación: LOD 0 (<14u) 60Hz, LOD 1 (14..22u) 30Hz, LOD 2 (>22u) 15Hz
      const shouldAnimate =
        isBossOrMini ||
        e.hitFlash ||
        distSq < 196 ||
        (distSq < 484 ? ((this.frameCounter + e.id) & 1) === 0 : ((this.frameCounter + e.id) & 3) === 0);

      if (shouldAnimate) {
        // #2 Foot Locking & #6 Stride Warping: integrar walkPhase según distancia REAL recorrida en mundo
        const mc = ensureMotionCraftState(entry.rig);
        const strideLen = e.kind === 'boss' ? 2.55 : e.kind === 'miniboss' || e.kind === 'golem' ? 1.85 : 1.3;
        const baseSpd = e.kind === 'boss' ? 3.2 : e.kind === 'golem' ? 2.1 : 3.4;
        const lock = updateWorldFootLock(mc, ex, ez, strideLen, baseSpd, dt);

        // #13 Active Ragdoll: dirección del golpe desde el jugador hacia el enemigo en espacio local del enemigo
        const distToPlayer = Math.sqrt(distSq);
        let hitLocalX = 0;
        let hitLocalZ = -1;
        if (distToPlayer > 0.01) {
          const pushX = dx / distToPlayer;
          const pushZ = dz / distToPlayer;
          const yaw = entry.rig.root.rotation.y;
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          // +Z local = (sinY, cosY), +X local = (cosY, -sinY)
          hitLocalZ = pushX * sinY + pushZ * cosY;
          hitLocalX = pushX * cosY - pushZ * sinY;
        }

        const eOpts = this.enemyAnimOpts;
        eOpts.time = state.elapsed;
        eOpts.walkPhase = inIntroBoss ? 0 : lock.walkPhase + e.id * 1.1;
        eOpts.isMoving = inIntroBoss ? e.bossAnimKind === 'intro_walk_drag' : lock.isMoving;
        eOpts.speedRatio = inIntroBoss ? (e.bossAnimKind === 'intro_walk_drag' ? 0.55 : 0) : lock.speedRatio;
        eOpts.targetDist = distToPlayer;
        eOpts.hitDirLocalX = hitLocalX;
        eOpts.hitDirLocalZ = hitLocalZ;
        eOpts.rootYaw = entry.rig.root.rotation.y;
        eOpts.hitFlash = e.hitFlash;
        eOpts.isFloating = e.kind === 'wisp' || e.kind === 'wraith';
        eOpts.isBoss = e.kind === 'boss';
        eOpts.bossAnimKind = e.bossAnimKind;
        eOpts.bossAnimProgress = e.bossAnimProgress;
        eOpts.dt = dt;
        animateRig(entry.rig, eOpts);
      }
    }

    this.deadEnemyIds.length = 0;
    for (const id of this.activeEnemies.keys()) {
      if (!this.aliveIds.has(id)) {
        this.deadEnemyIds.push(id);
      }
    }
    for (let i = 0; i < this.deadEnemyIds.length; i++) {
      const id = this.deadEnemyIds[i];
      const entry = this.activeEnemies.get(id);
      if (entry) {
        this.releaseEnemyRig(entry.kind, entry.rig);
        this.activeEnemies.delete(id);
      }
    }
  }

  public reset(): void {
    this.heroAngle = 0;
    if (this.fallenBossRig) {
      this.fallenBossRig.root.visible = false;
    }
  }

  /** Preconstruye un rig (ej. Jefe Final) en escena para compilar sus shaders antes del portal */
  public prewarmEnemyRig(kind: EnemyKind): Rig3D {
    const rig = this.acquireEnemyRig(kind);
    rig.root.position.set(0, 0, 0);
    rig.root.visible = true;
    return rig;
  }

  public releasePrewarmedRig(kind: EnemyKind, rig: Rig3D): void {
    this.releaseEnemyRig(kind, rig);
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
    resetMotionCraftState(rig);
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

  private syncFallenBoss(state: RenderState3D): void {
    const vc = state.victoryCinematic;
    if (!vc || !vc.active) {
      if (this.fallenBossRig) {
        this.fallenBossRig.root.visible = false;
      }
      return;
    }

    if (!this.fallenBossRig) {
      // Reutilizar el rig del jefe del pool en lugar de construir uno nuevo al morir (Object Pooling)
      this.fallenBossRig = this.acquireEnemyRig('boss');
    }

    const rig = this.fallenBossRig;
    rig.root.visible = true;
    const t = Math.min(1, vc.elapsed / 1.15);
    const bx = vc.bossX * WORLD_SCALE;
    const bz = vc.bossY * WORLD_SCALE;

    // #13 Active Ragdoll progresivo:
    // Fase 1 (0.00..0.34): Las rodillas ceden y el torso se pliega alrededor del golpe final (tensión muscular residual)
    // Fase 2 (0.34..0.78): Colapso por gravedad de espaldas/costado con latigazo de cabeza y caída escalonada del hacha
    // Fase 3 (0.78..1.00): Asentamiento amortiguado sobre las losas de obsidiana + capa reposando
    const kneeT = Math.min(1, t / 0.34);
    const kneeEase = 1 - Math.pow(1 - kneeT, 3);
    const fallT = Math.max(0, Math.min(1, (t - 0.28) / 0.56));
    const fallEase = fallT * fallT * (3 - 2 * fallT);
    const settleBounce = t > 0.78 ? Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.045 * (1 - (t - 0.78) / 0.22) : 0;

    const dropY = -0.34 * kneeEase * (1 - fallEase) + (0.32 + settleBounce) * fallEase;
    rig.root.position.set(bx, Math.max(0.02, dropY), bz);
    rig.root.rotation.set(
      0.16 * kneeEase * (1 - fallEase) - Math.PI * 0.46 * fallEase,
      vc.bossAngle + 0.14 * fallEase,
      0.28 * fallEase
    );

    if (rig.torso) {
      // Pliegue inicial hacia adelante alrededor del golpe, luego se abre al golpear el suelo
      rig.torso.rotation.set(
        0.48 * kneeEase * (1 - fallEase) + 0.1 * fallEase,
        -0.22 * kneeEase + 0.3 * fallEase,
        0.16 * fallEase
      );
    }
    if (rig.head) {
      // Cabeza cae con retraso de inercia (overlapping action)
      const headLag = Math.max(0, Math.min(1, (t - 0.12) / 0.72));
      rig.head.rotation.set(
        0.38 * kneeEase * (1 - headLag) + 0.26 * headLag,
        -0.36 * headLag,
        0.18 * headLag
      );
    }
    if (rig.leftLeg) rig.leftLeg.rotation.set(-0.62 * kneeEase * (1 - fallEase * 0.7) + 0.16 * fallEase, 0, 0.18 * fallEase);
    if (rig.leftShin) rig.leftShin.rotation.set(1.05 * kneeEase * (1 - fallEase * 0.65) + 0.24 * fallEase, 0, 0);
    if (rig.rightLeg) rig.rightLeg.rotation.set(-0.48 * kneeEase * (1 - fallEase * 0.75) - 0.12 * fallEase, 0, -0.2 * fallEase);
    if (rig.rightShin) rig.rightShin.rotation.set(0.88 * kneeEase * (1 - fallEase * 0.65) + 0.18 * fallEase, 0, 0);

    // Brazos y hacha solar pierden tono muscular escalonadamente
    const armLag = Math.max(0, Math.min(1, (t - 0.18) / 0.72));
    if (rig.rightArm) rig.rightArm.rotation.set(-0.32 * armLag, 0, -0.92 * armLag + 0.34 * (1 - armLag));
    if (rig.rightForearm) rig.rightForearm.rotation.set(-0.45 * (1 - armLag) - 0.12 * armLag, 0, 0);
    if (rig.leftArm) rig.leftArm.rotation.set(-0.24 * armLag, 0, 0.84 * armLag - 0.28 * (1 - armLag));
    if (rig.leftForearm) rig.leftForearm.rotation.set(-0.52 * (1 - armLag) - 0.14 * armLag, 0, 0);
    if (rig.weaponPivot) rig.weaponPivot.rotation.set(0.72 * (1 - armLag) + 1.38 * armLag, 0.12, -0.26 - 0.4 * armLag);
    if (rig.cape) rig.cape.rotation.x = 0.22 * (1 - fallEase) + 0.06 * fallEase + Math.sin(state.elapsed * 1.5) * 0.025;
  }

  public dispose(): void {
    this.disposed = true;
    this.heroLoadSeq++;
    if (this.heroRig) {
      this.scene.remove(this.heroRig.root);
      disposeRigGeometries(this.heroRig);
      this.heroRig = null;
    }
    if (this.fallenBossRig) {
      this.scene.remove(this.fallenBossRig.root);
      disposeRigGeometries(this.fallenBossRig);
      this.fallenBossRig = null;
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

    this.scene.remove(this.heroRingGroup);
    this.heroRing.geometry.dispose();
    (this.heroRing.material as THREE.Material).dispose();
    this.heroAimArrow.geometry.dispose();
    (this.heroAimArrow.material as THREE.Material).dispose();
    this.voidArcMesh.geometry.dispose();
    this.voidArcMat.dispose();

    this.scene.remove(this.contactShadowIM);
    this.contactShadowIM.geometry.dispose();
    (this.contactShadowIM.material as THREE.Material).dispose();
    this.contactShadowIM.dispose();
    this.contactShadowTex.dispose();
  }
}

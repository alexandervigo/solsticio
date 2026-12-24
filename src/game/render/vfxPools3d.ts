import * as THREE from 'three';
import type { SharedMaterials } from './materials3d';
import {
  createCrystalHeartGeometry,
  createEventHorizonRimMaterial,
  createFlameWispTexture,
  createGothicCoinGeometry,
  createShockwaveTexture,
  createSlashArcTexture,
  createTrailStreakTexture,
  createVortexAccretionMaterial,
} from './proceduralAssets3d';
import { WORLD_SCALE, type RenderState3D } from './types';

/**
 * Gestiona todos los pools de VFX, proyectiles, gemas, pickups y braseros 3D.
 * Incluye limpieza completa de geometrías y materiales en `dispose()`.
 */
export class VfxPools3D {
  private readonly scene: THREE.Scene;
  private readonly materials: SharedMaterials;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly alchemySealTex: THREE.CanvasTexture;
  private readonly slashArcTex = createSlashArcTexture(false);
  private readonly slashFullTex = createSlashArcTexture(true);
  private readonly shockwaveTex = createShockwaveTexture();
  private readonly flameWispTex = createFlameWispTexture();
  private readonly trailStreakTex = createTrailStreakTexture();

  private readonly orbLights: THREE.PointLight[] = [];
  private readonly fxLight: THREE.PointLight;

  // Geometrías compartidas por los pools
  private readonly gemGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly gemRingGeo = new THREE.TorusGeometry(0.24, 0.018, 6, 16);
  private readonly dashStreakGeo = new THREE.PlaneGeometry(1, 0.24);
  private readonly alchemySealGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private readonly trailPlaneGeo = new THREE.PlaneGeometry(1.15, 0.34);
  private readonly projGeo = new THREE.ConeGeometry(0.1, 0.56, 4);
  private readonly spearGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.05, 6);
  private readonly energyOrbGeo = new THREE.SphereGeometry(0.16, 12, 12);
  private readonly enemyProjGeo = new THREE.SphereGeometry(0.16, 10, 10);
  private readonly brazierBaseGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.72, 6);
  private readonly brazierFlameGeo = new THREE.ConeGeometry(0.24, 0.52, 5);
  private readonly pickupCoinGeo = createGothicCoinGeometry();
  private readonly pickupHeartGeo = createCrystalHeartGeometry();
  private readonly pickupChestGeo = new THREE.BoxGeometry(0.46, 0.32, 0.34);
  private readonly flaskBulbGeo = new THREE.SphereGeometry(0.19, 12, 12);
  private readonly flaskNeckGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.18, 8);
  private readonly fireRingGeo = new THREE.PlaneGeometry(2.2, 2.2);
  private readonly waveGeo = new THREE.PlaneGeometry(2.05, 2.05);
  private readonly slashPlaneGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private readonly telegraphBorderGeo = new THREE.RingGeometry(0.92, 1.0, 32);
  private readonly telegraphFillGeo = new THREE.CircleGeometry(1.0, 32);
  private readonly altarBaseGeo = new THREE.CylinderGeometry(0.55, 0.72, 0.9, 6);
  private readonly altarCrystalGeo = new THREE.OctahedronGeometry(0.32, 0);
  private readonly altarRingGeo = new THREE.RingGeometry(0.95, 1.0, 32);
  private readonly altarDiscGeo = new THREE.CircleGeometry(0.95, 32);
  private readonly slashFullGeo = new THREE.RingGeometry(0.76, 1.0, 28);
  private readonly slashInnerGeo = new THREE.RingGeometry(0.84, 1.0, 24, 1, -Math.PI * 0.44, Math.PI * 0.88);
  private readonly slashOuterGeo = new THREE.RingGeometry(0.56, 0.96, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
  private readonly orbCoreGeo = new THREE.SphereGeometry(0.16, 14, 14);
  private readonly orbHaloGeo = new THREE.TorusGeometry(0.36, 0.026, 8, 22);
  private readonly orbHalo2Geo = new THREE.TorusGeometry(0.28, 0.02, 8, 20);
  private readonly vortexCoreGeo = new THREE.SphereGeometry(0.46, 20, 20);
  private readonly vortexRimGeo = new THREE.SphereGeometry(0.54, 20, 20);
  private readonly vortexDiskGeo = new THREE.PlaneGeometry(4.2, 4.2);
  private readonly vortexRingGeo = new THREE.TorusGeometry(0.95, 0.04, 8, 28);
  private readonly beamCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true);
  private readonly goldenWaveGeo = new THREE.RingGeometry(0.55, 1.0, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);

  private readonly crystalHeartMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xc81432,
    emissiveIntensity: 0.68,
    roughness: 0.14,
    metalness: 0.28,
    flatShading: true,
  });

  private readonly gothicCoinMat = new THREE.MeshStandardMaterial({
    color: 0xffd25a,
    emissive: 0xb87614,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.88,
    flatShading: true,
  });

  // Pools reutilizables
  private readonly projPool: THREE.Group[] = [];
  private readonly energyOrbPool: THREE.Group[] = [];
  private readonly waveProjPool: THREE.Group[] = [];
  private readonly telegraphPool: THREE.Group[] = [];
  private readonly altarPool: THREE.Group[] = [];
  private readonly beamPool: THREE.Group[] = [];
  private readonly vortexPool: THREE.Group[] = [];
  private readonly alchemySealPool: THREE.Mesh[] = [];
  private readonly dashStreakPool: THREE.Mesh[] = [];
  private readonly orbPool: THREE.Group[] = [];
  private readonly flaskPool: THREE.Group[] = [];
  private readonly brazierPool: THREE.Group[] = [];
  private readonly pickupPool: THREE.Group[] = [];
  private readonly firePool: THREE.Group[] = [];
  private readonly wavePool: THREE.Mesh[] = [];
  private readonly boltPool: THREE.Group[] = [];
  private readonly slashPool: THREE.Group[] = [];

  // InstancedMeshes de alto rendimiento para gemas XP y chispas (3 + 1 draw calls en vez de 200+)
  private readonly gemShardIM: THREE.InstancedMesh;
  private readonly gemRingIM: THREE.InstancedMesh;
  private readonly gemGlowIM: THREE.InstancedMesh;
  private readonly sparkIM: THREE.InstancedMesh;
  private readonly instDummy = new THREE.Object3D();
  private readonly instColor = new THREE.Color();

  // VFX Cinematográficos de Ultimates
  private readonly ultAuraGroup: THREE.Group;
  private readonly ultScytheGroup: THREE.Group;
  private readonly ultAtomicGroup: THREE.Group;
  private readonly ultAlchemyMesh: THREE.Mesh;
  private readonly heavenlyScythePool: THREE.Group[] = [];
  private readonly sacredScytheGeos: {
    shaft: THREE.BufferGeometry;
    collar: THREE.BufferGeometry;
    crossbar: THREE.BufferGeometry;
    pommel: THREE.BufferGeometry;
    blade: THREE.BufferGeometry;
    filigree: THREE.BufferGeometry;
    halo: THREE.BufferGeometry;
    swipeArc: THREE.BufferGeometry;
  };

  // Materiales y geometrías dinámicas propias para liberarlos en dispose
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  // Buffers reutilizables para separar proyectiles sin asignar arrays por frame
  private readonly normalProjs: RenderState3D['projectiles'] = [];
  private readonly energyProjs: RenderState3D['projectiles'] = [];
  private readonly waveProjs: RenderState3D['projectiles'] = [];

  constructor(
    scene: THREE.Scene,
    materials: SharedMaterials,
    glowTex: THREE.CanvasTexture,
    alchemySealTex: THREE.CanvasTexture
  ) {
    this.scene = scene;
    this.materials = materials;
    this.glowTex = glowTex;
    this.alchemySealTex = alchemySealTex;

    this.fxLight = new THREE.PointLight(0xffd28a, 0, 14, 2);
    this.scene.add(this.fxLight);

    for (let i = 0; i < 2; i++) {
      const ol = new THREE.PointLight(0x5ef0d4, 0, 10, 2);
      ol.position.set(0, -10, 0);
      this.scene.add(ol);
      this.orbLights.push(ol);
    }

    // InstancedMeshes para gemas XP (hasta 256 gemas simultáneas en solo 3 draw calls)
    const maxGems = 256;
    const gemShardMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x2a7a6c,
        emissiveIntensity: 0.62,
        roughness: 0.18,
        metalness: 0.25,
        flatShading: true,
      })
    );
    this.gemShardIM = new THREE.InstancedMesh(this.gemGeo, gemShardMat, maxGems);
    this.gemShardIM.count = 0;
    this.gemShardIM.frustumCulled = false;
    this.scene.add(this.gemShardIM);

    const gemRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.gemRingIM = new THREE.InstancedMesh(this.gemRingGeo, gemRingMat, maxGems);
    this.gemRingIM.count = 0;
    this.gemRingIM.frustumCulled = false;
    this.scene.add(this.gemRingIM);

    const gemGlowGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    gemGlowGeo.rotateX(-Math.PI * 0.5);
    const gemGlowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.gemGlowIM = new THREE.InstancedMesh(gemGlowGeo, gemGlowMat, maxGems);
    this.gemGlowIM.count = 0;
    this.gemGlowIM.frustumCulled = false;
    this.scene.add(this.gemGlowIM);

    // InstancedMesh para chispas de impacto (1 draw call para hasta 64 chispas)
    const sparkGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    sparkGeo.rotateX(-Math.PI * 0.32);
    const sparkMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.sparkIM = new THREE.InstancedMesh(sparkGeo, sparkMat, 64);
    this.sparkIM.count = 0;
    this.sparkIM.frustumCulled = false;
    this.scene.add(this.sparkIM);

    this.sacredScytheGeos = this.createSacredScytheGeometries();

    this.ultAuraGroup = this.createUltAuraGroup();
    this.ultAuraGroup.visible = false;
    this.scene.add(this.ultAuraGroup);

    this.ultScytheGroup = this.createGiantScytheGroup();
    this.ultScytheGroup.visible = false;
    this.scene.add(this.ultScytheGroup);

    this.ultAtomicGroup = this.createAtomicDomeGroup();
    this.ultAtomicGroup.visible = false;
    this.scene.add(this.ultAtomicGroup);

    const ultAlchemyGeo = this.trackGeo(new THREE.PlaneGeometry(2.2, 2.2));
    this.ultAlchemyMesh = new THREE.Mesh(
      ultAlchemyGeo,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.alchemySealTex,
          color: 0xff6b3d,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      )
    );
    this.ultAlchemyMesh.rotation.x = -Math.PI * 0.5;
    this.ultAlchemyMesh.position.y = 0.08;
    this.ultAlchemyMesh.visible = false;
    this.scene.add(this.ultAlchemyMesh);
  }

  public sync(state: RenderState3D, px: number, pz: number): void {
    this.syncUltimates(state, px, pz);
    this.syncHeavenlyScythes(state);
    this.syncOrbs(state, px, pz);
    this.syncSlashes(state);
    this.syncFxLight(state);
    this.syncProjectiles(state);
    this.syncBeams(state);
    this.syncFlasks(state);
    this.syncGems(state);
    this.syncBraziers(state);
    this.syncPickups(state);
    this.syncFireZones(state);
    this.syncTelegraphs(state);
    this.syncAltars(state);
    this.syncShockwaves(state);
    this.syncBolts(state);
    this.syncVortices(state);
    this.syncAlchemySeals(state);
    this.syncDashStreaks(state);
    this.syncSparks(state);
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.ownedMaterials.push(mat);
    return mat;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private syncPool<T extends THREE.Object3D>(pool: T[], needed: number, factory: () => T): void {
    while (pool.length < needed) {
      pool.push(factory());
    }
    for (let i = 0; i < pool.length; i++) {
      pool[i].visible = i < needed;
    }
  }

  private syncOrbs(state: RenderState3D, px: number, pz: number): void {
    this.syncPool(this.orbPool, state.orbs.length, () => {
      const grp = new THREE.Group();
      const core = new THREE.Mesh(
        this.orbCoreGeo,
        this.trackMat(new THREE.MeshBasicMaterial({ color: 0xd2fff6 }))
      );
      const ring1 = new THREE.Mesh(this.orbHaloGeo, this.materials.jadeGlow);
      const ring2 = new THREE.Mesh(this.orbHalo2Geo, this.materials.bronze);
      const glowSprite = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x56f0d2,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glowSprite.scale.set(1.18, 1.18, 1);
      const trailSprite = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x3ec4aa,
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      trailSprite.scale.set(0.78, 0.78, 1);
      grp.add(core, ring1, ring2, glowSprite, trailSprite);
      this.scene.add(grp);
      return grp;
    });

    state.orbs.forEach((o, i) => {
      const grp = this.orbPool[i];
      const ox = o.x * WORLD_SCALE;
      const oz = o.y * WORLD_SCALE;
      grp.position.set(ox, 1.12 + Math.sin(state.elapsed * 6 + i) * 0.08, oz);
      grp.scale.setScalar(o.evolved ? 1.28 : 1.0);

      const core = grp.children[0] as THREE.Mesh;
      const ring1 = grp.children[1] as THREE.Mesh;
      const ring2 = grp.children[2] as THREE.Mesh;
      const glow = grp.children[3] as THREE.Sprite;
      const trail = grp.children[4] as THREE.Sprite;

      ring1.rotation.set(state.elapsed * 4.2 + i, state.elapsed * 3.1, 0);
      ring2.rotation.set(-state.elapsed * 3.5, state.elapsed * 4.8 + i, Math.PI * 0.35);
      ring1.material = o.evolved ? this.materials.goldGlow : this.materials.jadeGlow;
      (core.material as THREE.MeshBasicMaterial).color.setHex(o.evolved ? 0xffe4a0 : 0x9cf0e0);
      const pulse = 1.14 + Math.sin(state.elapsed * 10 + i * 2) * 0.1;
      glow.scale.set(pulse, pulse, 1);
      (glow.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xe5aa44 : 0x45bfa8);

      const dx = ox - px;
      const dz = oz - pz;
      const d = Math.hypot(dx, dz) || 1;
      trail.position.set((dz / d) * 0.38, 0, (-dx / d) * 0.38);
      (trail.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xe59834 : 0x3ec4aa);
    });

    for (let i = 0; i < this.orbLights.length; i++) {
      const o = state.orbs[i];
      if (o) {
        this.orbLights[i].position.set(o.x * WORLD_SCALE, 1.25, o.y * WORLD_SCALE);
        this.orbLights[i].color.setHex(o.evolved ? 0xffc857 : 0x56f0d2);
        this.orbLights[i].intensity = o.evolved ? 5.4 : 4.2;
      } else {
        this.orbLights[i].intensity = 0;
      }
    }
  }

  private syncSlashes(state: RenderState3D): void {
    this.syncPool(this.slashPool, state.slashes.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.slashPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.slashArcTex,
            color: 0xf0a838,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      outer.rotation.x = -Math.PI * 0.5;
      const inner = new THREE.Mesh(
        this.slashPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.slashArcTex,
            color: 0xfff8eb,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      inner.rotation.x = -Math.PI * 0.5;
      inner.position.y = 0.06;
      inner.scale.setScalar(0.92);
      grp.add(outer, inner);
      this.scene.add(grp);
      return grp;
    });

    state.slashes.forEach((s, i) => {
      const grp = this.slashPool[i];
      const outer = grp.children[0] as THREE.Mesh;
      const inner = grp.children[1] as THREE.Mesh;
      const oMat = outer.material as THREE.MeshBasicMaterial;
      const iMat = inner.material as THREE.MeshBasicMaterial;
      const targetTex = s.evolved ? this.slashFullTex : this.slashArcTex;
      if (oMat.map !== targetTex) {
        oMat.map = targetTex;
        iMat.map = targetTex;
      }
      grp.position.set(s.x * WORLD_SCALE, 1.05, s.y * WORLD_SCALE);
      const expand = 0.86 + (1 - s.alpha) * 0.28;
      const r = s.radius * WORLD_SCALE * expand;
      grp.scale.set(r, 1, r);
      grp.rotation.y = -s.angle;
      oMat.opacity = Math.max(0, s.alpha * 0.88);
      oMat.color.setHex(s.evolved ? 0xffbf52 : 0xd99034);
      iMat.opacity = Math.max(0, s.alpha * 0.96);
    });
  }

  private syncFxLight(state: RenderState3D): void {
    if (state.bolts.length > 0) {
      const b = state.bolts[0];
      this.fxLight.position.set(b.x * WORLD_SCALE, 3.2, b.y * WORLD_SCALE);
      this.fxLight.color.setHex(0xcbe6ff);
      this.fxLight.intensity = b.alpha * 55;
    } else if (state.slashes.length > 0) {
      const s = state.slashes[0];
      this.fxLight.position.set(s.x * WORLD_SCALE, 1.8, s.y * WORLD_SCALE);
      this.fxLight.color.setHex(0xf0a848);
      this.fxLight.intensity = s.alpha * 18;
    } else if (state.shockwaves.length > 0) {
      const w = state.shockwaves[0];
      this.fxLight.position.set(w.x * WORLD_SCALE, 1.5, w.y * WORLD_SCALE);
      this.fxLight.color.set(w.color);
      this.fxLight.intensity = w.alpha * 22;
    } else {
      this.fxLight.intensity = 0;
    }
  }

  private syncProjectiles(state: RenderState3D): void {
    this.normalProjs.length = 0;
    this.energyProjs.length = 0;
    this.waveProjs.length = 0;
    for (const p of state.projectiles) {
      if (p.isWave) this.waveProjs.push(p);
      else if (!p.fromEnemy && (p.visual === 'energy_orb' || p.visual === 'acid')) this.energyProjs.push(p);
      else this.normalProjs.push(p);
    }

    this.syncPool(this.projPool, this.normalProjs.length, () => {
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(this.projGeo, this.materials.steelBright);
      const trail = new THREE.Mesh(
        this.trailPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.trailStreakTex,
            color: 0xdbeafe,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.82,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      trail.rotation.x = -Math.PI * 0.5;
      trail.position.x = -0.46;
      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xff3b5c,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(0.85, 0.85, 1);
      grp.add(mesh, trail, halo);
      this.scene.add(grp);
      return grp;
    });
    this.normalProjs.forEach((p, i) => {
      const grp = this.projPool[i];
      const m = grp.children[0] as THREE.Mesh;
      const trail = grp.children[1] as THREE.Mesh;
      const halo = grp.children[2] as THREE.Sprite;
      const tMat = trail.material as THREE.MeshBasicMaterial;
      const hMat = halo.material as THREE.SpriteMaterial;
      const ang = Math.atan2(p.vy, p.vx);

      grp.position.set(p.x * WORLD_SCALE, 1.02, p.y * WORLD_SCALE);
      grp.rotation.y = -ang;

      if (p.fromEnemy) {
        m.geometry = this.enemyProjGeo;
        m.material = this.materials.obsidian;
        m.rotation.set(0, 0, 0);
        m.scale.setScalar(1.0);
        trail.visible = false;
        halo.visible = true;
        hMat.color.setHex(0xff2b4a);
        hMat.opacity = 0.88;
        halo.scale.set(0.95, 0.95, 1);
      } else if (p.visual === 'spear') {
        m.geometry = this.spearGeo;
        m.material = this.materials.goldGlow;
        m.rotation.set(0, 0, -Math.PI * 0.5);
        m.scale.set(1, 1.15, 1);
        trail.visible = true;
        trail.scale.set(1.5, 1.1, 1);
        tMat.color.setHex(0xffb84d);
        tMat.opacity = 0.9;
        halo.visible = true;
        hMat.color.setHex(0xffd27d);
        hMat.opacity = 0.62;
        halo.scale.set(0.75, 0.75, 1);
      } else {
        // Daga de acero afilada + estela metálica
        m.geometry = this.projGeo;
        m.material = this.materials.steelBright;
        m.rotation.set(0, 0, -Math.PI * 0.5);
        m.scale.set(1.0, 1.15, 0.35);
        trail.visible = true;
        trail.scale.set(1.05, 0.8, 1);
        tMat.color.setHex(0xd8e4f8);
        tMat.opacity = 0.75;
        halo.visible = false;
      }
    });

    this.syncPool(this.energyOrbPool, this.energyProjs.length, () => {
      const grp = new THREE.Group();
      const core = new THREE.Mesh(this.energyOrbGeo, this.trackMat(new THREE.MeshBasicMaterial({ color: 0xf4ffff })));
      core.scale.setScalar(0.58);
      const shell = new THREE.Mesh(
        this.energyOrbGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x56f0d2,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      const trail = new THREE.Mesh(
        this.trailPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.trailStreakTex,
            color: 0x56f0d2,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      trail.rotation.x = -Math.PI * 0.5;
      trail.position.x = -0.52;
      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x56f0d2,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(1.25, 1.25, 1);
      grp.add(core, shell, halo, trail);
      this.scene.add(grp);
      return grp;
    });
    this.energyProjs.forEach((p, i) => {
      const grp = this.energyOrbPool[i];
      grp.position.set(p.x * WORLD_SCALE, 1.08, p.y * WORLD_SCALE);
      grp.rotation.y = -Math.atan2(p.vy, p.vx);
      const pulse = 0.92 + Math.sin(state.elapsed * 18 + i * 1.7) * 0.14;
      grp.scale.setScalar((p.radius / 7.5) * pulse);
      const shell = grp.children[1] as THREE.Mesh;
      const halo = grp.children[2] as THREE.Sprite;
      const trail = grp.children[3] as THREE.Mesh;
      (shell.material as THREE.MeshBasicMaterial).color.set(p.color);
      (halo.material as THREE.SpriteMaterial).color.set(p.color);
      (trail.material as THREE.MeshBasicMaterial).color.set(p.color);
    });

    this.syncPool(this.waveProjPool, this.waveProjs.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.slashPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.slashArcTex,
            color: 0xf5a623,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.92,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      outer.rotation.x = -Math.PI * 0.5;
      const inner = new THREE.Mesh(
        this.slashPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.slashArcTex,
            color: 0xfff8e1,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.98,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      inner.rotation.x = -Math.PI * 0.5;
      inner.position.y = 0.06;
      inner.scale.setScalar(0.88);
      grp.add(outer, inner);
      this.scene.add(grp);
      return grp;
    });
    this.waveProjs.forEach((p, i) => {
      const grp = this.waveProjPool[i];
      grp.position.set(p.x * WORLD_SCALE, 0.95, p.y * WORLD_SCALE);
      const r = p.radius * WORLD_SCALE * 1.45;
      grp.scale.set(r, 1, r);
      grp.rotation.y = -Math.atan2(p.vy, p.vx);
    });
  }

  private syncBeams(state: RenderState3D): void {
    this.syncPool(this.beamPool, state.beams.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.beamCylGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x56f0d2,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.62,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      outer.rotation.z = Math.PI * 0.5;
      const core = new THREE.Mesh(
        this.beamCylGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xf2fffb,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.96,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      core.rotation.z = Math.PI * 0.5;
      core.scale.set(0.36, 1, 0.36);
      grp.add(outer, core);
      this.scene.add(grp);
      return grp;
    });

    state.beams.forEach((b, i) => {
      const grp = this.beamPool[i];
      const len3d = b.length * WORLD_SCALE;
      const w3d = b.width * WORLD_SCALE * 0.72 * b.alpha;
      const midX = (b.x + Math.cos(b.angle) * (b.length * 0.5)) * WORLD_SCALE;
      const midZ = (b.y + Math.sin(b.angle) * (b.length * 0.5)) * WORLD_SCALE;
      grp.position.set(midX, 1.15, midZ);
      grp.rotation.y = -b.angle;
      grp.scale.set(len3d, Math.max(0.08, w3d), Math.max(0.08, w3d));
      const outer = grp.children[0] as THREE.Mesh;
      const core = grp.children[1] as THREE.Mesh;
      (outer.material as THREE.MeshBasicMaterial).color.setHex(b.evolved ? 0xffcf60 : 0x56f0d2);
      (outer.material as THREE.MeshBasicMaterial).opacity = b.alpha * 0.68;
      (core.material as THREE.MeshBasicMaterial).opacity = b.alpha;
    });
  }

  private syncFlasks(state: RenderState3D): void {
    this.syncPool(this.flaskPool, state.thrownFlasks.length, () => {
      const grp = new THREE.Group();
      const bulb = new THREE.Mesh(this.flaskBulbGeo, this.materials.crimsonGlow);
      const neck = new THREE.Mesh(this.flaskNeckGeo, this.materials.bronze);
      neck.position.y = 0.2;
      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xff3b3b,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(1.1, 1.1, 1);
      grp.add(bulb, neck, halo);
      this.scene.add(grp);
      return grp;
    });
    state.thrownFlasks.forEach((fl, i) => {
      const grp = this.flaskPool[i];
      grp.position.set(fl.x * WORLD_SCALE, 0.35 + fl.height, fl.y * WORLD_SCALE);
      grp.rotation.set(fl.progress * Math.PI * 4, fl.progress * Math.PI * 2, fl.progress * Math.PI * 3);
    });
  }

  private syncGems(state: RenderState3D): void {
    const count = Math.min(state.gems.length, 256);
    this.gemShardIM.count = count;
    this.gemGlowIM.count = count;
    let ringCount = 0;

    for (let i = 0; i < count; i++) {
      const g = state.gems[i];
      const gx = g.x * WORLD_SCALE;
      const gz = g.y * WORLD_SCALE;
      const bob = Math.sin(state.elapsed * 4.5 + i * 0.9) * 0.1;
      const isLarge = g.tier === 'large';
      const isMed = g.tier === 'med';
      const baseScale = isLarge ? 1.38 : isMed ? 1.06 : 0.82;

      // Crystal shard
      this.instDummy.position.set(gx, 0.48 + bob, gz);
      this.instDummy.rotation.set(0, state.elapsed * 2.8 + i, 0);
      this.instDummy.scale.set(0.75 * baseScale, 1.65 * baseScale, 0.75 * baseScale);
      this.instDummy.updateMatrix();
      this.gemShardIM.setMatrixAt(i, this.instDummy.matrix);
      this.instColor.setHex(isLarge ? 0xffd46b : isMed ? 0x7cf7e4 : 0x52e0c4);
      this.gemShardIM.setColorAt(i, this.instColor);

      // Ground glow pool
      const glowScale = isLarge ? 1.35 : isMed ? 1.05 : 0.8;
      this.instDummy.position.set(gx, 0.04, gz);
      this.instDummy.rotation.set(0, 0, 0);
      this.instDummy.scale.set(glowScale, 1, glowScale);
      this.instDummy.updateMatrix();
      this.gemGlowIM.setMatrixAt(i, this.instDummy.matrix);
      this.gemGlowIM.setColorAt(i, this.instColor);

      // Orbiting halo ring for med & large gems
      if (!isLarge && !isMed) continue;
      this.instDummy.position.set(gx, 0.48 + bob, gz);
      this.instDummy.rotation.set(Math.PI * 0.36, 0, -state.elapsed * 3.4 + i);
      this.instDummy.scale.setScalar(baseScale);
      this.instDummy.updateMatrix();
      this.gemRingIM.setMatrixAt(ringCount, this.instDummy.matrix);
      this.gemRingIM.setColorAt(ringCount, this.instColor);
      ringCount++;
    }

    this.gemRingIM.count = ringCount;
    if (count > 0) {
      this.gemShardIM.instanceMatrix.needsUpdate = true;
      if (this.gemShardIM.instanceColor) this.gemShardIM.instanceColor.needsUpdate = true;
      this.gemGlowIM.instanceMatrix.needsUpdate = true;
      if (this.gemGlowIM.instanceColor) this.gemGlowIM.instanceColor.needsUpdate = true;
    }
    if (ringCount > 0) {
      this.gemRingIM.instanceMatrix.needsUpdate = true;
      if (this.gemRingIM.instanceColor) this.gemRingIM.instanceColor.needsUpdate = true;
    }
  }

  private syncBraziers(state: RenderState3D): void {
    this.syncPool(this.brazierPool, state.braziers.length, () => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(this.brazierBaseGeo, this.materials.steelDark);
      base.position.y = 0.36;
      const flame = new THREE.Mesh(this.brazierFlameGeo, this.materials.goldGlow);
      flame.position.y = 0.92;
      grp.add(base, flame);
      this.scene.add(grp);
      return grp;
    });
    state.braziers.forEach((b, i) => {
      const grp = this.brazierPool[i];
      grp.position.set(b.x * WORLD_SCALE, 0, b.y * WORLD_SCALE);
      const flame = grp.children[1];
      flame.scale.set(1, 0.85 + Math.sin(state.elapsed * 14 + i) * 0.25, 1);
    });
  }

  private syncPickups(state: RenderState3D): void {
    this.syncPool(this.pickupPool, state.pickups.length, () => {
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(this.pickupCoinGeo, this.materials.goldGlow);
      const glow = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xff3656,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glow.scale.set(1.05, 1.05, 1);
      grp.add(mesh, glow);
      this.scene.add(grp);
      return grp;
    });

    state.pickups.forEach((p, i) => {
      const grp = this.pickupPool[i];
      const m = grp.children[0] as THREE.Mesh;
      const glow = grp.children[1] as THREE.Sprite;
      const glowMat = glow.material as THREE.SpriteMaterial;
      grp.position.set(p.x * WORLD_SCALE, 0.52 + Math.sin(p.bob) * 0.14, p.y * WORLD_SCALE);
      if (p.kind === 'gold') {
        m.geometry = this.pickupCoinGeo;
        m.material = this.gothicCoinMat;
        m.rotation.set(0.18, state.elapsed * 2.8 + i, 0);
        const coinPulse = 1.06 + Math.sin(state.elapsed * 5 + i) * 0.06;
        m.scale.setScalar(coinPulse);
        glowMat.color.setHex(0xffd76a);
        glowMat.opacity = 0.72;
        glow.scale.set(1.18 * coinPulse, 1.18 * coinPulse, 1);
      } else if (p.kind === 'heal') {
        m.geometry = this.pickupHeartGeo;
        m.material = this.crystalHeartMat;
        m.rotation.set(0, state.elapsed * 2.1 + i, 0);
        const pulse = 1.0 + Math.sin(state.elapsed * 5.2 + i) * 0.08;
        m.scale.setScalar(pulse);
        glowMat.color.setHex(0xff3355);
        glowMat.opacity = 0.78;
        glow.scale.set(1.25 * pulse, 1.25 * pulse, 1);
      } else if (p.kind === 'magnet') {
        m.geometry = this.gemGeo;
        m.material = this.materials.jadeGlow;
        m.rotation.set(0, state.elapsed * 3.5, 0);
        m.scale.setScalar(1.35);
        glowMat.color.setHex(0x56f0d2);
        glowMat.opacity = 0.75;
        glow.scale.set(1.15, 1.15, 1);
      } else {
        m.geometry = this.pickupChestGeo;
        m.material = this.materials.bronze;
        m.rotation.set(0, state.elapsed * 1.4, 0);
        m.scale.setScalar(1.25);
        glowMat.color.setHex(0xf6d38b);
        glowMat.opacity = 0.65;
        glow.scale.set(1.2, 1.2, 1);
      }
    });
  }

  private syncFireZones(state: RenderState3D): void {
    this.syncPool(this.firePool, state.fireZones.length, () => {
      const grp = new THREE.Group();
      const emberPool = new THREE.Mesh(
        this.fireRingGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.glowTex,
            color: 0xff4518,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      emberPool.rotation.x = -Math.PI * 0.5;
      grp.add(emberPool);

      for (let k = 0; k < 6; k++) {
        const flame = new THREE.Sprite(
          this.trackMat(
            new THREE.SpriteMaterial({
              map: this.flameWispTex,
              color: k % 2 === 0 ? 0xff7b24 : 0xffd066,
              transparent: true,
              opacity: 0.82,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          )
        );
        const a = (k / 6) * Math.PI * 2;
        flame.position.set(Math.cos(a) * 0.42, 0.38, Math.sin(a) * 0.42);
        grp.add(flame);
      }
      this.scene.add(grp);
      return grp;
    });

    state.fireZones.forEach((f, i) => {
      const grp = this.firePool[i];
      grp.position.set(f.x * WORLD_SCALE, 0.04, f.y * WORLD_SCALE);
      const r = f.radius * WORLD_SCALE;
      grp.scale.set(r, 1, r);
      const isAcid = f.color === '#34D399';
      const emberPool = grp.children[0] as THREE.Mesh;
      const poolMat = emberPool.material as THREE.MeshBasicMaterial;
      poolMat.color.setHex(isAcid ? 0x22c55e : 0xff4518);
      poolMat.opacity = Math.min(0.75, f.alpha * 0.85);
      for (let k = 1; k < grp.children.length; k++) {
        const fl = grp.children[k] as THREE.Sprite;
        const flicker = 0.72 + Math.sin(state.elapsed * 14 + i * 3 + k * 2.1) * 0.34;
        const w = (0.72 / Math.max(0.6, r)) * (0.9 + Math.cos(state.elapsed * 9 + k) * 0.14);
        fl.scale.set(w, flicker * 0.95 * Math.min(1, f.alpha * 1.4), 1);
        fl.position.y = 0.34 * flicker;
        const fMat = fl.material as THREE.SpriteMaterial;
        fMat.color.setHex(isAcid ? (k % 2 === 0 ? 0x34d399 : 0x86efac) : (k % 2 === 0 ? 0xff7b24 : 0xffd066));
        fMat.opacity = Math.min(0.86, f.alpha * 0.92);
      }
    });
  }

  private syncTelegraphs(state: RenderState3D): void {
    this.syncPool(this.telegraphPool, state.telegraphs.length, () => {
      const grp = new THREE.Group();
      const border = new THREE.Mesh(
        this.telegraphBorderGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xff2b4a,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      border.rotation.x = -Math.PI * 0.5;
      const fill = new THREE.Mesh(
        this.telegraphFillGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xe11d48,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      fill.rotation.x = -Math.PI * 0.5;
      grp.add(border, fill);
      this.scene.add(grp);
      return grp;
    });
    state.telegraphs.forEach((tg, i) => {
      const grp = this.telegraphPool[i];
      grp.position.set(tg.x * WORLD_SCALE, 0.06, tg.y * WORLD_SCALE);
      const r = tg.radius * WORLD_SCALE;
      grp.scale.set(r, 1, r);
      const fill = grp.children[1] as THREE.Mesh;
      const p = Math.max(0.05, Math.min(1, tg.progress));
      fill.scale.set(p, p, 1);
      (fill.material as THREE.MeshBasicMaterial).opacity = 0.22 + p * 0.42;
    });
  }

  private syncAltars(state: RenderState3D): void {
    this.syncPool(this.altarPool, state.altars.length, () => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(this.altarBaseGeo, this.materials.slateStone);
      base.position.y = 0.45;
      const crystal = new THREE.Mesh(this.altarCrystalGeo, this.materials.goldGlow);
      crystal.position.y = 1.45;
      const outerRing = new THREE.Mesh(
        this.altarRingGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xf6d38b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      outerRing.rotation.x = -Math.PI * 0.5;
      outerRing.position.y = 0.05;
      const progDisc = new THREE.Mesh(
        this.altarDiscGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xf6d38b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.25,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      progDisc.rotation.x = -Math.PI * 0.5;
      progDisc.position.y = 0.04;
      grp.add(base, crystal, outerRing, progDisc);
      this.scene.add(grp);
      return grp;
    });
    state.altars.forEach((a, i) => {
      const grp = this.altarPool[i];
      grp.position.set(a.x * WORLD_SCALE, 0, a.y * WORLD_SCALE);
      const r = a.radius * WORLD_SCALE;
      const crystal = grp.children[1] as THREE.Mesh;
      const outerRing = grp.children[2] as THREE.Mesh;
      const progDisc = grp.children[3] as THREE.Mesh;
      crystal.rotation.y = state.elapsed * 2.5;
      crystal.position.y = 1.45 + Math.sin(state.elapsed * 4) * 0.14;
      outerRing.scale.set(r, r, 1);
      const p = Math.max(0.08, a.progress);
      progDisc.scale.set(r * p, r * p, 1);
      (progDisc.material as THREE.MeshBasicMaterial).opacity = 0.14 + a.progress * 0.42;
    });
  }

  private syncUltimates(state: RenderState3D, px: number, pz: number): void {
    const ult = state.ultimate;
    if (!ult) {
      this.ultAuraGroup.visible = false;
      this.ultScytheGroup.visible = false;
      this.ultAtomicGroup.visible = false;
      this.ultAlchemyMesh.visible = false;
      return;
    }
    const uColor = ult.characterId === 'lyra' ? 0x34d399 : ult.characterId === 'kael' ? 0xe63c3e : 0xfde68a;
    const auraAlpha = !ult.detonated ? Math.sin(Math.min(1, ult.progress / 0.44) * Math.PI) : Math.max(0, 1 - (ult.progress - 0.44) / 0.24);
    this.ultAuraGroup.visible = auraAlpha > 0.02;
    if (this.ultAuraGroup.visible) {
      this.ultAuraGroup.position.set(px, 0.05, pz);
      this.ultAuraGroup.rotation.y = state.elapsed * 2.8;
      const outerMat = this.ultAuraGroup.userData.outerMat as THREE.MeshBasicMaterial;
      const ringMat = this.ultAuraGroup.userData.ringMat as THREE.MeshBasicMaterial;
      const flareMat = this.ultAuraGroup.userData.flareMat as THREE.SpriteMaterial;
      outerMat.color.setHex(uColor);
      outerMat.opacity = auraAlpha * 0.58;
      ringMat.color.setHex(uColor);
      ringMat.opacity = auraAlpha * 0.85;
      flareMat.color.setHex(uColor);
      flareMat.opacity = auraAlpha * 0.45;
      const s = ult.characterId === 'vaelen' ? 1.15 + ult.progress * 0.65 : Math.max(0.6, 1.55 - ult.progress * 1.2);
      this.ultAuraGroup.scale.set(s, 1, s);
    }

    // Vaelen: Hoz milagrosa dorada que se eleva desde su mano, crece de forma majestuosa y asciende al cielo al convocar
    this.ultScytheGroup.visible = ult.characterId === 'vaelen' && ult.progress > 0 && ult.progress < 0.48;
    if (this.ultScytheGroup.visible) {
      const haloMesh = this.ultScytheGroup.userData.haloMesh as THREE.Mesh;
      const flare = this.ultScytheGroup.userData.flare as THREE.Sprite;
      const bladeMat = this.ultScytheGroup.userData.bladeMat as THREE.MeshStandardMaterial;
      const edgeMat = this.ultScytheGroup.userData.edgeMat as THREE.MeshBasicMaterial;
      const haloMat = this.ultScytheGroup.userData.haloMat as THREE.MeshBasicMaterial;

      if (!ult.detonated) {
        // Crecimiento notorio de tamaño pequeño (0.55) a inmensidad milagrosa dorada (1.92)
        const chargeT = Math.min(1, ult.progress / 0.36);
        const easeGrow = chargeT * chargeT * (3 - 2 * chargeT);
        const miracleSurge = chargeT > 0.62 ? Math.pow((chargeT - 0.62) / 0.38, 1.8) * 0.55 : 0;
        const scale = 0.55 + easeGrow * 0.92 + miracleSurge;
        this.ultScytheGroup.position.set(px + 0.35 * (1 - easeGrow * 0.4), 1.65 + easeGrow * 2.15, pz);
        this.ultScytheGroup.scale.setScalar(scale);
        this.ultScytheGroup.rotation.set(0, state.elapsed * 1.45, Math.sin(state.elapsed * 6) * 0.04);
        haloMesh.rotation.z = state.elapsed * 2.4;
        bladeMat.emissiveIntensity = 0.45 + easeGrow * 1.15;
        edgeMat.opacity = 0.65 + easeGrow * 0.35;
        haloMat.opacity = 0.25 + easeGrow * 0.65;
        (flare.material as THREE.SpriteMaterial).opacity = 0.28 + easeGrow * 0.52;
        flare.scale.setScalar(1.8 + easeGrow * 2.2);
      } else {
        // Al extender la mano al cielo y detonar, la hoz milagrosa asciende en luz hacia los cielos
        const ascendT = Math.min(1, Math.max(0, (ult.progress - 0.36) / 0.12));
        const fade = 1 - ascendT;
        this.ultScytheGroup.position.set(px, 3.8 + ascendT * 9.5, pz);
        this.ultScytheGroup.scale.setScalar(2.02 + ascendT * 0.5);
        this.ultScytheGroup.rotation.y = state.elapsed * 3.8;
        bladeMat.emissiveIntensity = 1.6 * fade;
        edgeMat.opacity = fade;
        haloMat.opacity = fade * 0.8;
        (flare.material as THREE.SpriteMaterial).opacity = fade * 0.7;
      }
    }

    this.ultAtomicGroup.visible = ult.characterId === 'lyra' && ult.detonated;
    if (this.ultAtomicGroup.visible) {
      const lyraRel = Math.max(0, Math.min(1, (ult.progress - 0.49) / 0.51));
      this.ultAtomicGroup.position.set(px, 0.22, pz);
      const ease = 1 - Math.pow(1 - lyraRel, 2.3);
      const radiusScale = 1.2 + ease * 17.5;
      const fade = lyraRel > 0.5 ? Math.max(0, 1 - (lyraRel - 0.5) / 0.5) : 1;

      const rimShell = this.ultAtomicGroup.children[0] as THREE.Mesh;
      const groundRing = this.ultAtomicGroup.children[1] as THREE.Mesh;
      const innerRing = this.ultAtomicGroup.children[2] as THREE.Mesh;
      const flash = this.ultAtomicGroup.children[3] as THREE.Sprite;

      // Cúpula Fresnel hueca en el centro (solo brilla el contorno esmeralda, cero obstrucción)
      rimShell.scale.set(radiusScale, radiusScale * 0.42, radiusScale);
      const rimMat = this.ultAtomicGroup.userData.rimMat as THREE.ShaderMaterial;
      rimMat.uniforms.uAlpha.value = fade * 0.68;

      // Doble onda expansiva esmeralda a ras de suelo
      groundRing.scale.set(radiusScale * 2.1, radiusScale * 2.1, 1);
      groundRing.rotation.z = state.elapsed * 0.85;
      (this.ultAtomicGroup.userData.ringMat as THREE.MeshBasicMaterial).opacity = fade * 0.78;

      innerRing.scale.set(radiusScale * 1.45, radiusScale * 1.45, 1);
      innerRing.rotation.z = -state.elapsed * 1.25;
      (this.ultAtomicGroup.userData.innerRingMat as THREE.MeshBasicMaterial).opacity = fade * 0.52;

      // Destello inicial compacto que se disipa rápido para dejar ver el combate
      const flashFade = Math.max(0, 1 - lyraRel * 3.2);
      flash.scale.setScalar(2.4 + ease * 4.5);
      (flash.material as THREE.SpriteMaterial).opacity = flashFade * 0.55;
    }

    this.ultAlchemyMesh.visible = ult.characterId === 'kael' && ult.progress > 0.15;
    if (this.ultAlchemyMesh.visible) {
      const kaelRel = ult.detonated ? Math.max(0, Math.min(1, (ult.progress - 0.38) / 0.62)) : 0;
      this.ultAlchemyMesh.position.set(px, 0.08, pz);
      const expand = ult.detonated ? 1 + kaelRel * 1.4 : 0.25 + (ult.progress / 0.42) * 0.75;
      const r = 10.5 * expand;
      this.ultAlchemyMesh.scale.set(r, r, 1);
      this.ultAlchemyMesh.rotation.z = state.elapsed * 0.9;
      const fade = kaelRel > 0.6 ? Math.max(0, 1 - (kaelRel - 0.6) / 0.4) : 1;
      (this.ultAlchemyMesh.material as THREE.MeshBasicMaterial).opacity = fade * 0.92;
    }
  }

  private syncHeavenlyScythes(state: RenderState3D): void {
    this.syncPool(this.heavenlyScythePool, state.heavenlyScythes.length, () => {
      const grp = new THREE.Group();
      const pivot = new THREE.Group();

      const bladeMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffdf85,
          emissive: 0xd98a1c,
          emissiveIntensity: 1.05,
          roughness: 0.18,
          metalness: 0.85,
          transparent: true,
          opacity: 0.98,
        })
      );
      const edgeMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfff8dc,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const swipeMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.slashArcTex,
          color: 0xffd269,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );

      // Guadaña dorada esculpida orientada horizontalmente para hacer el swipe sagrado
      const scytheBody = this.buildSacredScytheAssembly(bladeMat, edgeMat, false);
      scytheBody.rotation.z = -Math.PI * 0.5;
      scytheBody.position.set(0.6, 0, 0);
      pivot.add(scytheBody);

      const swipePlane = new THREE.Mesh(this.sacredScytheGeos.swipeArc, swipeMat);
      swipePlane.rotation.x = -Math.PI * 0.5;
      swipePlane.position.y = -0.05;
      grp.add(pivot, swipePlane);
      grp.userData = { pivot, bladeMat, edgeMat, swipeMat };
      this.scene.add(grp);
      return grp;
    });

    state.heavenlyScythes.forEach((hs, i) => {
      const grp = this.heavenlyScythePool[i];
      const pivot = grp.userData.pivot as THREE.Group;
      const bladeMat = grp.userData.bladeMat as THREE.MeshStandardMaterial;
      const edgeMat = grp.userData.edgeMat as THREE.MeshBasicMaterial;
      const swipeMat = grp.userData.swipeMat as THREE.MeshBasicMaterial;
      const p = hs.progress;

      grp.position.set(hs.x * WORLD_SCALE, 0, hs.y * WORLD_SCALE);
      grp.rotation.y = -hs.angle;

      if (p < 0.34) {
        // Descenso celeste desde el cielo hacia el enemigo
        const diveT = p / 0.34;
        const easeIn = diveT * diveT;
        pivot.position.set(0, 12.5 * (1 - easeIn) + 1.15, 0);
        pivot.rotation.set(0.35 * (1 - easeIn), -1.35, 0.28 * (1 - easeIn));
        pivot.scale.setScalar(1.15 + easeIn * 0.35);
        bladeMat.opacity = Math.min(1, diveT * 2.2);
        edgeMat.opacity = Math.min(0.95, diveT * 2.2);
        swipeMat.opacity = 0;
      } else if (p < 0.74) {
        // Swipe sagrado veloz de 155° barriendo a los enemigos
        const swipeT = (p - 0.34) / 0.4;
        const easeOut = 1 - Math.pow(1 - swipeT, 3);
        pivot.position.set(0, 1.15, 0);
        pivot.rotation.set(0, -1.35 + easeOut * 2.75, 0);
        pivot.scale.setScalar(1.55);
        bladeMat.opacity = 1;
        edgeMat.opacity = 0.95;
        swipeMat.opacity = Math.sin(swipeT * Math.PI) * 0.88;
      } else {
        // Desvanecimiento dorado ascendente
        const fadeT = (p - 0.74) / 0.26;
        const fade = 1 - fadeT;
        pivot.position.set(0, 1.15 + fadeT * 2.2, 0);
        pivot.rotation.set(0, 1.4 + fadeT * 0.3, 0);
        pivot.scale.setScalar(1.55 * (1 - fadeT * 0.2));
        bladeMat.opacity = fade;
        edgeMat.opacity = fade * 0.9;
        swipeMat.opacity = fade * 0.3;
      }
    });
  }

  private syncShockwaves(state: RenderState3D): void {
    this.syncPool(this.wavePool, state.shockwaves.length, () => {
      const m = new THREE.Mesh(
        this.waveGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.shockwaveTex,
            color: 0xe63c3e,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      m.rotation.x = -Math.PI * 0.5;
      this.scene.add(m);
      return m;
    });
    state.shockwaves.forEach((w, i) => {
      const m = this.wavePool[i];
      m.position.set(w.x * WORLD_SCALE, 0.14, w.y * WORLD_SCALE);
      const r = Math.max(0.2, w.radius * WORLD_SCALE);
      m.scale.set(r, r, 1);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(w.color);
      mat.opacity = Math.max(0, w.alpha * 0.9);
    });
  }

  private syncBolts(state: RenderState3D): void {
    this.syncPool(this.boltPool, state.bolts.length, () => {
      const grp = this.createThunderboltGroup();
      this.scene.add(grp);
      return grp;
    });
    state.bolts.forEach((b, i) => {
      const grp = this.boltPool[i];
      grp.position.set(b.x * WORLD_SCALE, 0, b.y * WORLD_SCALE);
      const a = b.alpha;
      const flicker = a > 0.74 ? 1.0 : a > 0.58 ? 0.35 : a > 0.42 ? 0.96 : a * 2.2;
      const intensity = Math.max(0, Math.min(1, flicker));
      const widthScale = 0.65 + intensity * 0.55;
      grp.scale.set(widthScale, 1, widthScale);
      grp.rotation.y = (b.seed % 6.283) + Math.floor(a * 12) * 0.08;

      const coreMat = grp.userData.coreMat as THREE.MeshBasicMaterial;
      const glowMat = grp.userData.glowMat as THREE.MeshBasicMaterial;
      const flashMat = grp.userData.flashMat as THREE.SpriteMaterial;
      const flashSprite = grp.userData.flashSprite as THREE.Sprite;
      coreMat.opacity = intensity;
      glowMat.opacity = intensity * 0.58;
      flashMat.opacity = intensity * 0.95;
      const fs = 2.6 + (1 - a) * 2.2;
      flashSprite.scale.set(fs, fs, 1);
    });
  }

  private createThunderboltGroup(): THREE.Group {
    const grp = new THREE.Group();
    const coreMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf4fbff,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const glowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );

    const addSegment = (a: THREE.Vector3, b: THREE.Vector3, rCore: number, rGlow: number) => {
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.001) return;
      const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      const core = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(rCore * 0.8, rCore, len, 5)), coreMat);
      core.position.copy(mid);
      core.quaternion.copy(quat);
      const glow = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(rGlow * 0.85, rGlow, len * 1.02, 6)), glowMat);
      glow.position.copy(mid);
      glow.quaternion.copy(quat);
      grp.add(glow, core);
    };

    const offsets: Array<[number, number, number]> = [
      [0.55, 14.5, -0.3],
      [-0.38, 12.6, 0.28],
      [0.46, 10.7, -0.22],
      [-0.52, 8.8, 0.34],
      [0.34, 6.9, -0.26],
      [-0.42, 5.1, 0.2],
      [0.28, 3.3, -0.15],
      [-0.18, 1.6, 0.12],
      [0.0, 0.05, 0.0],
    ];
    const pts = offsets.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    for (let i = 0; i < pts.length - 1; i++) {
      const t = i / (pts.length - 1);
      addSegment(pts[i], pts[i + 1], 0.095 - t * 0.025, 0.28 - t * 0.05);
    }
    const branches: Array<[number, THREE.Vector3, THREE.Vector3]> = [
      [2, new THREE.Vector3(1.35, 8.7, 0.65), new THREE.Vector3(2.05, 6.9, 1.05)],
      [4, new THREE.Vector3(-1.25, 5.1, -0.75), new THREE.Vector3(-1.85, 3.4, -1.1)],
      [5, new THREE.Vector3(0.95, 3.4, -0.65), new THREE.Vector3(1.45, 2.0, -0.95)],
    ];
    for (const [idx, p1, p2] of branches) {
      addSegment(pts[idx], p1, 0.045, 0.13);
      addSegment(p1, p2, 0.025, 0.08);
    }

    const flashMat = this.trackMat(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xbfe4ff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flashSprite = new THREE.Sprite(flashMat);
    flashSprite.position.set(0, 0.45, 0);
    flashSprite.scale.set(2.8, 2.8, 1);
    grp.add(flashSprite);
    grp.userData = { coreMat, glowMat, flashMat, flashSprite };
    return grp;
  }

  private createUltAuraGroup(): THREE.Group {
    // Doble anillo de convergencia a ras de suelo (sin tubo vertical artificial)
    const grp = new THREE.Group();
    const outerMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.shockwaveTex,
        color: 0xf6d38b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerDisc = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(4.4, 4.4)), outerMat);
    outerDisc.rotation.x = -Math.PI * 0.5;
    outerDisc.position.y = 0.06;

    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf6d38b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(1.15, 1.38, 32)), ringMat);
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.09;

    const flareMat = this.trackMat(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xf6d38b,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const flare = new THREE.Sprite(flareMat);
    flare.position.y = 1.1;
    flare.scale.set(2.4, 2.4, 1);

    grp.add(outerDisc, ring, flare);
    grp.userData = { outerMat, ringMat, flareMat };
    return grp;
  }

  private createSacredScytheGeometries() {
    const shaft = this.trackGeo(new THREE.CylinderGeometry(0.055, 0.068, 3.2, 12));
    const collar = this.trackGeo(new THREE.TorusGeometry(0.11, 0.032, 8, 16));
    collar.rotateX(Math.PI * 0.5);
    const crossbar = this.trackGeo(new THREE.OctahedronGeometry(0.19, 0));
    crossbar.scale(1.9, 0.45, 0.55);
    const pommel = this.trackGeo(new THREE.OctahedronGeometry(0.14, 0));
    pommel.scale(0.85, 1.45, 0.85);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0.08, 0.08);
    bladeShape.bezierCurveTo(-0.55, 0.42, -1.45, 0.18, -2.05, -0.78);
    bladeShape.bezierCurveTo(-1.42, -0.22, -0.62, -0.02, -0.02, -0.1);
    bladeShape.closePath();
    const blade = this.trackGeo(
      new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.048,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.015,
        bevelSegments: 2,
      })
    );
    blade.translate(0, 0, -0.024);

    const filigreeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.06, 0.08, 0),
      new THREE.Vector3(-0.62, 0.28, 0),
      new THREE.Vector3(-1.38, 0.02, 0),
      new THREE.Vector3(-2.02, -0.74, 0),
    ]);
    const filigree = this.trackGeo(new THREE.TubeGeometry(filigreeCurve, 22, 0.032, 8, false));
    const halo = this.trackGeo(new THREE.TorusGeometry(0.68, 0.035, 10, 28));
    const swipeArc = this.trackGeo(new THREE.PlaneGeometry(8.2, 8.2));

    return { shaft, collar, crossbar, pommel, blade, filigree, halo, swipeArc };
  }

  private buildSacredScytheAssembly(
    bladeMat: THREE.Material,
    edgeMat: THREE.Material,
    includeHalo: boolean
  ): THREE.Group {
    const g = this.sacredScytheGeos;
    const grp = new THREE.Group();

    const shaft = new THREE.Mesh(g.shaft, this.materials.bronze);
    shaft.position.y = 0.6;
    const c1 = new THREE.Mesh(g.collar, bladeMat);
    c1.position.y = 2.08;
    const c2 = new THREE.Mesh(g.collar, bladeMat);
    c2.position.y = 1.82;
    const cross = new THREE.Mesh(g.crossbar, bladeMat);
    cross.position.y = 2.18;
    const pommel = new THREE.Mesh(g.pommel, bladeMat);
    pommel.position.y = -1.06;

    const blade = new THREE.Mesh(g.blade, bladeMat);
    blade.position.set(0, 2.12, 0);
    const edge = new THREE.Mesh(g.filigree, edgeMat);
    edge.position.set(0, 2.12, 0);

    grp.add(shaft, c1, c2, cross, pommel, blade, edge);
    if (includeHalo) {
      const haloMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffdf80,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const haloMesh = new THREE.Mesh(g.halo, haloMat);
      haloMesh.position.set(-0.28, 2.02, 0);
      grp.add(haloMesh);
      grp.userData.haloMesh = haloMesh;
      grp.userData.haloMat = haloMat;
    }
    return grp;
  }

  private createGiantScytheGroup(): THREE.Group {
    const bladeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffe494,
        emissive: 0xe69a24,
        emissiveIntensity: 0.9,
        roughness: 0.16,
        metalness: 0.88,
      })
    );
    const edgeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfffbe6,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const grp = this.buildSacredScytheAssembly(bladeMat, edgeMat, true);

    const flare = new THREE.Sprite(
      this.trackMat(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xffd269,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    flare.position.set(-0.35, 2.05, 0);
    flare.scale.set(2.8, 2.8, 1);
    grp.add(flare);

    grp.userData.bladeMat = bladeMat;
    grp.userData.edgeMat = edgeMat;
    grp.userData.flare = flare;
    return grp;
  }

  private createAtomicDomeGroup(): THREE.Group {
    const grp = new THREE.Group();
    // Cúpula Fresnel hueca esmeralda: el interior es transparente para nunca obstruir la arena
    const rimMat = this.trackMat(createEventHorizonRimMaterial());
    rimMat.uniforms.uColor.value.setHex(0x34d399);
    rimMat.uniforms.uAlpha.value = 0;
    const rimShell = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      rimMat
    );

    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.shockwaveTex,
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const groundRing = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1, 1)), ringMat);
    groundRing.rotation.x = -Math.PI * 0.5;
    groundRing.position.y = 0.06;

    const innerRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.shockwaveTex,
        color: 0xa7f3d0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const innerRing = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1, 1)), innerRingMat);
    innerRing.rotation.x = -Math.PI * 0.5;
    innerRing.position.y = 0.1;

    const flash = new THREE.Sprite(
      this.trackMat(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0x6ee7b7,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    flash.position.y = 0.6;
    flash.scale.set(2.4, 2.4, 1);

    grp.add(rimShell, groundRing, innerRing, flash);
    grp.userData = { rimMat, ringMat, innerRingMat };
    return grp;
  }

  private syncVortices(state: RenderState3D): void {
    this.syncPool(this.vortexPool, state.vortices.length, () => {
      const grp = new THREE.Group();
      // 1. Horizonte de eventos negro absoluto (absorbe luz)
      const voidCore = new THREE.Mesh(
        this.vortexCoreGeo,
        this.trackMat(new THREE.MeshBasicMaterial({ color: 0x020106 }))
      );
      voidCore.position.y = 0.72;

      // 2. Anillo de fotones Fresnel estilo agujero negro
      const rimMat = this.trackMat(createEventHorizonRimMaterial());
      const rimShell = new THREE.Mesh(this.vortexRimGeo, rimMat);
      rimShell.position.y = 0.72;

      // 3. Disco de acreción espiral GLSL principal en el suelo
      const diskMat = this.trackMat(createVortexAccretionMaterial());
      const disk = new THREE.Mesh(this.vortexDiskGeo, diskMat);
      disk.rotation.x = -Math.PI * 0.5;
      disk.position.y = 0.09;

      // 4. Lente gravitatoria inclinada (segundo disco rotando en contrafase)
      const tiltMat = this.trackMat(createVortexAccretionMaterial());
      const tiltDisk = new THREE.Mesh(this.vortexDiskGeo, tiltMat);
      tiltDisk.rotation.set(-Math.PI * 0.34, 0, 0.25);
      tiltDisk.scale.setScalar(0.68);
      tiltDisk.position.y = 0.68;

      // 5. Resplandor cósmico sutil alrededor de la singularidad
      const flare = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x7c3aed,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      flare.position.y = 0.72;
      flare.scale.set(2.4, 2.4, 1);

      grp.add(voidCore, rimShell, disk, tiltDisk, flare);
      grp.userData = { rimMat, diskMat, tiltMat, flare };
      this.scene.add(grp);
      return grp;
    });

    state.vortices.forEach((v, i) => {
      const grp = this.vortexPool[i];
      grp.position.set(v.x * WORLD_SCALE, 0, v.y * WORLD_SCALE);
      const r = v.radius * WORLD_SCALE * 0.54;
      const pulse = 1.0 + Math.sin(state.elapsed * 9 + i) * 0.04;
      grp.scale.set(r * v.alpha * pulse, Math.max(0.2, v.alpha), r * v.alpha * pulse);

      const rimMat = grp.userData.rimMat as THREE.ShaderMaterial;
      const diskMat = grp.userData.diskMat as THREE.ShaderMaterial;
      const tiltMat = grp.userData.tiltMat as THREE.ShaderMaterial;
      const flare = grp.userData.flare as THREE.Sprite;
      const tiltDisk = grp.children[3] as THREE.Mesh;

      tiltDisk.rotation.z = -state.elapsed * 2.4 + i;
      diskMat.uniforms.uTime.value = state.elapsed + i * 1.3;
      diskMat.uniforms.uAlpha.value = v.alpha;
      tiltMat.uniforms.uTime.value = state.elapsed * 1.35 + i * 2.1;
      tiltMat.uniforms.uAlpha.value = v.alpha * 0.72;
      rimMat.uniforms.uAlpha.value = v.alpha;

      const innerHex = v.evolved ? 0xfde68a : 0x56f0d2;
      const outerHex = v.evolved ? 0xe11d48 : 0x7c3aed;
      diskMat.uniforms.uColorInner.value.setHex(innerHex);
      diskMat.uniforms.uColorOuter.value.setHex(outerHex);
      tiltMat.uniforms.uColorInner.value.setHex(innerHex);
      tiltMat.uniforms.uColorOuter.value.setHex(outerHex);
      rimMat.uniforms.uColor.value.setHex(innerHex);
      (flare.material as THREE.SpriteMaterial).color.setHex(outerHex);
      (flare.material as THREE.SpriteMaterial).opacity = v.alpha * 0.42;
    });
  }

  private syncAlchemySeals(state: RenderState3D): void {
    this.syncPool(this.alchemySealPool, state.alchemySeals.length, () => {
      const m = new THREE.Mesh(
        this.alchemySealGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.alchemySealTex,
            color: 0xff5a3c,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      m.rotation.x = -Math.PI * 0.5;
      this.scene.add(m);
      return m;
    });
    state.alchemySeals.forEach((seal, i) => {
      const m = this.alchemySealPool[i];
      m.position.set(seal.x * WORLD_SCALE, 0.06, seal.y * WORLD_SCALE);
      const r = seal.radius * WORLD_SCALE;
      m.scale.set(r, r, 1);
      m.rotation.z = state.elapsed * 0.55 + i;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(seal.evolved ? 0xffc864 : 0xff4c38);
      mat.opacity = Math.min(0.95, seal.alpha * 1.15);
    });
  }

  private syncDashStreaks(state: RenderState3D): void {
    this.syncPool(this.dashStreakPool, state.dashStreaks.length, () => {
      const m = new THREE.Mesh(
        this.dashStreakGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.glowTex,
            color: 0xf0c878,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        )
      );
      m.rotation.x = -Math.PI * 0.5;
      this.scene.add(m);
      return m;
    });
    state.dashStreaks.forEach((st, i) => {
      const m = this.dashStreakPool[i];
      m.position.set(st.x * WORLD_SCALE, 0.85, st.y * WORLD_SCALE);
      m.rotation.z = -st.angle;
      const len3d = st.length * WORLD_SCALE;
      m.scale.set(len3d, Math.max(0.25, st.alpha * 1.3), 1);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(st.color);
      mat.opacity = Math.max(0, st.alpha * 0.92);
    });
  }

  private syncSparks(state: RenderState3D): void {
    const maxSparks = Math.min(state.particles.length, 64);
    this.sparkIM.count = maxSparks;
    for (let i = 0; i < maxSparks; i++) {
      const pt = state.particles[i];
      const s = (0.24 + pt.size * 0.08) * Math.max(0.15, pt.alpha);
      this.instDummy.position.set(pt.x * WORLD_SCALE, 0.75 + (1 - pt.alpha) * 0.6, pt.y * WORLD_SCALE);
      this.instDummy.rotation.set(0, 0, 0);
      this.instDummy.scale.set(s, s, s);
      this.instDummy.updateMatrix();
      this.sparkIM.setMatrixAt(i, this.instDummy.matrix);
      this.instColor.set(pt.color).multiplyScalar(Math.max(0.1, pt.alpha));
      this.sparkIM.setColorAt(i, this.instColor);
    }
    if (maxSparks > 0) {
      this.sparkIM.instanceMatrix.needsUpdate = true;
      if (this.sparkIM.instanceColor) this.sparkIM.instanceColor.needsUpdate = true;
    }
  }

  public dispose(): void {
    const geometries: THREE.BufferGeometry[] = [
      this.gemGeo,
      this.gemRingGeo,
      this.dashStreakGeo,
      this.alchemySealGeo,
      this.trailPlaneGeo,
      this.projGeo,
      this.spearGeo,
      this.energyOrbGeo,
      this.enemyProjGeo,
      this.brazierBaseGeo,
      this.brazierFlameGeo,
      this.pickupCoinGeo,
      this.pickupHeartGeo,
      this.pickupChestGeo,
      this.flaskBulbGeo,
      this.flaskNeckGeo,
      this.fireRingGeo,
      this.waveGeo,
      this.slashPlaneGeo,
      this.telegraphBorderGeo,
      this.telegraphFillGeo,
      this.altarBaseGeo,
      this.altarCrystalGeo,
      this.altarRingGeo,
      this.altarDiscGeo,
      this.slashFullGeo,
      this.slashInnerGeo,
      this.slashOuterGeo,
      this.orbCoreGeo,
      this.orbHaloGeo,
      this.orbHalo2Geo,
      this.vortexCoreGeo,
      this.vortexRimGeo,
      this.vortexDiskGeo,
      this.vortexRingGeo,
      this.beamCylGeo,
      this.goldenWaveGeo,
    ];
    for (const g of geometries) g.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    this.ownedGeometries.length = 0;

    this.slashArcTex.dispose();
    this.slashFullTex.dispose();
    this.shockwaveTex.dispose();
    this.flameWispTex.dispose();
    this.trailStreakTex.dispose();

    this.crystalHeartMat.dispose();
    this.gothicCoinMat.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials.length = 0;
  }
}

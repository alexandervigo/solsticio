import * as THREE from 'three';
import type { SharedMaterials } from './materials3d';
import { createCrystalHeartGeometry } from './proceduralAssets3d';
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

  private readonly orbLights: THREE.PointLight[] = [];
  private readonly fxLight: THREE.PointLight;

  // Geometrías compartidas por los pools
  private readonly gemGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly gemRingGeo = new THREE.TorusGeometry(0.24, 0.018, 6, 16);
  private readonly dashStreakGeo = new THREE.PlaneGeometry(1, 0.24);
  private readonly alchemySealGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private readonly projGeo = new THREE.ConeGeometry(0.14, 0.55, 5);
  private readonly enemyProjGeo = new THREE.OctahedronGeometry(0.22, 0);
  private readonly brazierBaseGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.72, 6);
  private readonly brazierFlameGeo = new THREE.ConeGeometry(0.24, 0.52, 5);
  private readonly pickupCoinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16);
  private readonly pickupHeartGeo = createCrystalHeartGeometry();
  private readonly pickupChestGeo = new THREE.BoxGeometry(0.46, 0.32, 0.34);
  private readonly flaskBulbGeo = new THREE.SphereGeometry(0.19, 12, 12);
  private readonly flaskNeckGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.18, 8);
  private readonly fireRingGeo = new THREE.PlaneGeometry(2.2, 2.2);
  private readonly flameTongueGeo = new THREE.ConeGeometry(0.16, 0.65, 5);
  private readonly waveGeo = new THREE.RingGeometry(0.86, 1.0, 24);
  private readonly boltGeo = new THREE.CylinderGeometry(0.08, 0.14, 11, 5);
  private readonly slashFullGeo = new THREE.RingGeometry(0.76, 1.0, 28);
  private readonly slashInnerGeo = new THREE.RingGeometry(0.84, 1.0, 24, 1, -Math.PI * 0.44, Math.PI * 0.88);
  private readonly slashOuterGeo = new THREE.RingGeometry(0.56, 0.96, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
  private readonly orbCoreGeo = new THREE.SphereGeometry(0.16, 14, 14);
  private readonly orbHaloGeo = new THREE.TorusGeometry(0.36, 0.026, 8, 22);
  private readonly orbHalo2Geo = new THREE.TorusGeometry(0.28, 0.02, 8, 20);
  private readonly vortexCoreGeo = new THREE.SphereGeometry(0.45, 16, 16);
  private readonly vortexRingGeo = new THREE.TorusGeometry(0.95, 0.04, 8, 28);
  private readonly beamCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true);
  private readonly goldenWaveGeo = new THREE.RingGeometry(0.55, 1.0, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);

  private readonly crystalHeartMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xc81432,
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.28,
    flatShading: true,
  });

  // Pools reutilizables
  private readonly gemPool: THREE.Group[] = [];
  private readonly projPool: THREE.Mesh[] = [];
  private readonly waveProjPool: THREE.Group[] = [];
  private readonly beamPool: THREE.Group[] = [];
  private readonly vortexPool: THREE.Group[] = [];
  private readonly alchemySealPool: THREE.Mesh[] = [];
  private readonly dashStreakPool: THREE.Mesh[] = [];
  private readonly sparkPool: THREE.Sprite[] = [];
  private readonly orbPool: THREE.Group[] = [];
  private readonly flaskPool: THREE.Group[] = [];
  private readonly brazierPool: THREE.Group[] = [];
  private readonly pickupPool: THREE.Group[] = [];
  private readonly firePool: THREE.Group[] = [];
  private readonly wavePool: THREE.Mesh[] = [];
  private readonly boltPool: THREE.Group[] = [];
  private readonly slashPool: THREE.Group[] = [];

  // Materiales propios instanciados dentro de pools para liberarlos al hacer dispose
  private readonly ownedMaterials: THREE.Material[] = [];

  // Buffers reutilizables para separar proyectiles sin asignar arrays por frame
  private readonly normalProjs: RenderState3D['projectiles'] = [];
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

    this.fxLight = new THREE.PointLight(0xffd28a, 0, 12, 1.5);
    this.scene.add(this.fxLight);

    for (let i = 0; i < 2; i++) {
      const ol = new THREE.PointLight(0x5ef0d4, 0, 9.5, 1.5);
      ol.position.set(0, -10, 0);
      this.scene.add(ol);
      this.orbLights.push(ol);
    }
  }

  public sync(state: RenderState3D, px: number, pz: number): void {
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
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glowSprite.scale.set(1.65, 1.65, 1);
      const trailSprite = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x3ec4aa,
            transparent: true,
            opacity: 0.45,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      trailSprite.scale.set(1.05, 1.05, 1);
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
      (core.material as THREE.MeshBasicMaterial).color.setHex(o.evolved ? 0xfff5cf : 0xd8fff7);
      const pulse = 1.55 + Math.sin(state.elapsed * 10 + i * 2) * 0.18;
      glow.scale.set(pulse, pulse, 1);
      (glow.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xffc857 : 0x56f0d2);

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
        this.orbLights[i].intensity = o.evolved ? 4.2 : 3.4;
      } else {
        this.orbLights[i].intensity = 0;
      }
    }
  }

  private syncSlashes(state: RenderState3D): void {
    this.syncPool(this.slashPool, state.slashes.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.slashOuterGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xd98a2b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      outer.rotation.x = -Math.PI * 0.5;
      const inner = new THREE.Mesh(
        this.slashInnerGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xfff4de,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      inner.rotation.x = -Math.PI * 0.5;
      inner.position.y = 0.05;
      grp.add(outer, inner);
      this.scene.add(grp);
      return grp;
    });

    state.slashes.forEach((s, i) => {
      const grp = this.slashPool[i];
      const outer = grp.children[0] as THREE.Mesh;
      const inner = grp.children[1] as THREE.Mesh;
      outer.geometry = s.evolved ? this.slashFullGeo : this.slashOuterGeo;
      inner.geometry = s.evolved ? this.slashFullGeo : this.slashInnerGeo;
      grp.position.set(s.x * WORLD_SCALE, 1.05, s.y * WORLD_SCALE);
      const expand = 0.85 + (1 - s.alpha) * 0.25;
      const r = s.radius * WORLD_SCALE * expand;
      grp.scale.set(r, 1, r);
      grp.rotation.y = -s.angle;
      (outer.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.alpha * 0.68);
      (outer.material as THREE.MeshBasicMaterial).color.setHex(s.evolved ? 0xffb347 : 0xc88432);
      (inner.material as THREE.MeshBasicMaterial).opacity = Math.max(0, s.alpha * 0.95);
    });
  }

  private syncFxLight(state: RenderState3D): void {
    if (state.bolts.length > 0) {
      const b = state.bolts[0];
      this.fxLight.position.set(b.x * WORLD_SCALE, 2.5, b.y * WORLD_SCALE);
      this.fxLight.color.setHex(0xfff0c2);
      this.fxLight.intensity = b.alpha * 8;
    } else if (state.slashes.length > 0) {
      const s = state.slashes[0];
      this.fxLight.position.set(s.x * WORLD_SCALE, 1.8, s.y * WORLD_SCALE);
      this.fxLight.color.setHex(0xf0a848);
      this.fxLight.intensity = s.alpha * 4.5;
    } else if (state.shockwaves.length > 0) {
      const w = state.shockwaves[0];
      this.fxLight.position.set(w.x * WORLD_SCALE, 1.5, w.y * WORLD_SCALE);
      this.fxLight.color.set(w.color);
      this.fxLight.intensity = w.alpha * 5;
    } else {
      this.fxLight.intensity = 0;
    }
  }

  private syncProjectiles(state: RenderState3D): void {
    this.normalProjs.length = 0;
    this.waveProjs.length = 0;
    for (const p of state.projectiles) {
      if (p.isWave) this.waveProjs.push(p);
      else this.normalProjs.push(p);
    }

    this.syncPool(this.projPool, this.normalProjs.length, () => {
      const m = new THREE.Mesh(this.projGeo, this.materials.goldGlow);
      this.scene.add(m);
      return m;
    });
    this.normalProjs.forEach((p, i) => {
      const m = this.projPool[i];
      m.geometry = p.fromEnemy ? this.enemyProjGeo : this.projGeo;
      m.material = p.fromEnemy ? this.materials.crimsonGlow : this.materials.goldGlow;
      m.position.set(p.x * WORLD_SCALE, 1.0, p.y * WORLD_SCALE);
      if (!p.fromEnemy) {
        m.rotation.set(Math.PI * 0.5, 0, -Math.atan2(p.vy, p.vx) - Math.PI * 0.5);
      } else {
        m.rotation.set(state.elapsed * 5, state.elapsed * 4, 0);
      }
    });

    this.syncPool(this.waveProjPool, this.waveProjs.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.goldenWaveGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xf0a830,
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
        this.goldenWaveGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xfff6d6,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.96,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      inner.rotation.x = -Math.PI * 0.5;
      inner.position.y = 0.06;
      inner.scale.setScalar(0.86);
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
    this.syncPool(this.gemPool, state.gems.length, () => {
      const grp = new THREE.Group();
      const shard = new THREE.Mesh(this.gemGeo, this.materials.jadeGlow);
      shard.scale.set(0.75, 1.65, 0.75);
      const ring = new THREE.Mesh(this.gemRingGeo, this.materials.goldGlow);
      ring.rotation.x = Math.PI * 0.36;
      const glow = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x56f0d2,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      glow.scale.set(0.85, 0.85, 1);
      grp.add(shard, ring, glow);
      this.scene.add(grp);
      return grp;
    });

    state.gems.forEach((g, i) => {
      const grp = this.gemPool[i];
      const bob = Math.sin(state.elapsed * 4.5 + i * 0.9) * 0.1;
      grp.position.set(g.x * WORLD_SCALE, 0.48 + bob, g.y * WORLD_SCALE);
      const shard = grp.children[0] as THREE.Mesh;
      const ring = grp.children[1] as THREE.Mesh;
      const glow = grp.children[2] as THREE.Sprite;
      shard.rotation.y = state.elapsed * 2.8 + i;
      ring.rotation.z = -state.elapsed * 3.4 + i;
      ring.visible = g.tier !== 'small';

      if (g.tier === 'large') {
        grp.scale.setScalar(1.38);
        shard.material = this.materials.goldGlow;
        ring.material = this.materials.goldGlow;
        (glow.material as THREE.SpriteMaterial).color.setHex(0xffd269);
        (glow.material as THREE.SpriteMaterial).opacity = 0.9;
        glow.scale.set(1.25, 1.25, 1);
      } else if (g.tier === 'med') {
        grp.scale.setScalar(1.06);
        shard.material = this.materials.jadeGlow;
        ring.material = this.materials.jadeGlow;
        (glow.material as THREE.SpriteMaterial).color.setHex(0x7cf7e4);
        (glow.material as THREE.SpriteMaterial).opacity = 0.78;
        glow.scale.set(1.0, 1.0, 1);
      } else {
        grp.scale.setScalar(0.82);
        shard.material = this.materials.jadeGlow;
        (glow.material as THREE.SpriteMaterial).color.setHex(0x4be0c4);
        (glow.material as THREE.SpriteMaterial).opacity = 0.62;
        glow.scale.set(0.76, 0.76, 1);
      }
    });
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
        m.material = this.materials.goldGlow;
        m.rotation.set(Math.PI * 0.5, state.elapsed * 3.2, 0);
        m.scale.setScalar(1.0);
        glowMat.color.setHex(0xffcf64);
        glowMat.opacity = 0.55;
        glow.scale.set(0.95, 0.95, 1);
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

      for (let k = 0; k < 5; k++) {
        const flame = new THREE.Mesh(
          this.flameTongueGeo,
          this.trackMat(
            new THREE.MeshBasicMaterial({
              color: k % 2 === 0 ? 0xff7b24 : 0xffd066,
              transparent: true,
              opacity: 0.8,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          )
        );
        const a = (k / 5) * Math.PI * 2;
        flame.position.set(Math.cos(a) * 0.45, 0.3, Math.sin(a) * 0.45);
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
      const emberPool = grp.children[0] as THREE.Mesh;
      (emberPool.material as THREE.MeshBasicMaterial).opacity = Math.min(0.75, f.alpha * 0.85);
      for (let k = 1; k < grp.children.length; k++) {
        const fl = grp.children[k] as THREE.Mesh;
        const flicker = 0.65 + Math.sin(state.elapsed * 16 + i * 3 + k * 2) * 0.4;
        fl.scale.set(1 / Math.max(0.6, r), flicker * Math.min(1, f.alpha * 1.4), 1 / Math.max(0.6, r));
        fl.position.y = 0.22 * flicker;
        (fl.material as THREE.MeshBasicMaterial).opacity = Math.min(0.85, f.alpha * 0.9);
      }
    });
  }

  private syncShockwaves(state: RenderState3D): void {
    this.syncPool(this.wavePool, state.shockwaves.length, () => {
      const m = new THREE.Mesh(
        this.waveGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xe63c3e,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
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
      const grp = new THREE.Group();
      const seg1 = new THREE.Mesh(this.boltGeo, this.materials.goldGlow);
      seg1.position.set(0.2, 5.5, 0);
      seg1.rotation.z = 0.08;
      const seg2 = new THREE.Mesh(this.boltGeo, this.materials.hitFlash);
      seg2.scale.set(0.55, 1, 0.55);
      seg2.position.set(-0.12, 5.5, 0.08);
      seg2.rotation.z = -0.07;
      grp.add(seg1, seg2);
      this.scene.add(grp);
      return grp;
    });
    state.bolts.forEach((b, i) => {
      const grp = this.boltPool[i];
      grp.position.set(b.x * WORLD_SCALE, 0, b.y * WORLD_SCALE);
      grp.scale.set(b.alpha, 1, b.alpha);
      grp.rotation.y = i * 1.4;
    });
  }

  private syncVortices(state: RenderState3D): void {
    this.syncPool(this.vortexPool, state.vortices.length, () => {
      const grp = new THREE.Group();
      const core = new THREE.Mesh(this.vortexCoreGeo, this.materials.obsidian);
      core.position.y = 0.7;
      const ring1 = new THREE.Mesh(this.vortexRingGeo, this.materials.jadeGlow);
      ring1.rotation.x = Math.PI * 0.5;
      ring1.position.y = 0.35;
      const ring2 = new THREE.Mesh(this.vortexRingGeo, this.materials.goldGlow);
      ring2.rotation.x = Math.PI * 0.38;
      ring2.scale.setScalar(0.68);
      ring2.position.y = 0.65;
      const groundGlow = new THREE.Mesh(
        this.fireRingGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.glowTex,
            color: 0x3ec4aa,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      groundGlow.rotation.x = -Math.PI * 0.5;
      groundGlow.position.y = 0.05;
      grp.add(core, ring1, ring2, groundGlow);
      this.scene.add(grp);
      return grp;
    });
    state.vortices.forEach((v, i) => {
      const grp = this.vortexPool[i];
      grp.position.set(v.x * WORLD_SCALE, 0, v.y * WORLD_SCALE);
      const r = v.radius * WORLD_SCALE * 0.55;
      grp.scale.set(r * v.alpha, Math.max(0.2, v.alpha), r * v.alpha);
      const ring1 = grp.children[1] as THREE.Mesh;
      const ring2 = grp.children[2] as THREE.Mesh;
      const glow = grp.children[3] as THREE.Mesh;
      ring1.rotation.z = state.elapsed * 5.2;
      ring2.rotation.y = -state.elapsed * 4.4;
      ring2.rotation.z = state.elapsed * 3.1;
      (glow.material as THREE.MeshBasicMaterial).color.setHex(v.evolved ? 0xf6d38b : 0x56f0d2);
      (glow.material as THREE.MeshBasicMaterial).opacity = v.alpha * 0.58;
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
    const maxSparks = Math.min(state.particles.length, 48);
    this.syncPool(this.sparkPool, maxSparks, () => {
      const sp = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xffd066,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      this.scene.add(sp);
      return sp;
    });
    for (let i = 0; i < maxSparks; i++) {
      const pt = state.particles[i];
      const sp = this.sparkPool[i];
      sp.position.set(pt.x * WORLD_SCALE, 0.75 + (1 - pt.alpha) * 0.6, pt.y * WORLD_SCALE);
      const s = 0.22 + pt.size * 0.08;
      sp.scale.set(s, s, 1);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.color.set(pt.color);
      mat.opacity = Math.max(0, pt.alpha * 0.9);
    }
  }

  public dispose(): void {
    const geometries: THREE.BufferGeometry[] = [
      this.gemGeo,
      this.gemRingGeo,
      this.dashStreakGeo,
      this.alchemySealGeo,
      this.projGeo,
      this.enemyProjGeo,
      this.brazierBaseGeo,
      this.brazierFlameGeo,
      this.pickupCoinGeo,
      this.pickupHeartGeo,
      this.pickupChestGeo,
      this.flaskBulbGeo,
      this.flaskNeckGeo,
      this.fireRingGeo,
      this.flameTongueGeo,
      this.waveGeo,
      this.boltGeo,
      this.slashFullGeo,
      this.slashInnerGeo,
      this.slashOuterGeo,
      this.orbCoreGeo,
      this.orbHaloGeo,
      this.orbHalo2Geo,
      this.vortexCoreGeo,
      this.vortexRingGeo,
      this.beamCylGeo,
      this.goldenWaveGeo,
    ];
    for (const g of geometries) g.dispose();

    this.crystalHeartMat.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials.length = 0;
  }
}

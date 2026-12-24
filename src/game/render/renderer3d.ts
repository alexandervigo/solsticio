import * as THREE from 'three';
import { buildGothicFloorTile } from '../sprites';
import type { PerformanceTier } from '../types';
import { EntitySync3D } from './entitySync3d';
import { createCathedralEnvironment, createSharedMaterials } from './materials3d';
import { createAlchemySealTexture, createGlowTexture } from './proceduralAssets3d';
import { WORLD_SCALE, type RenderState3D } from './types';
import { VfxPools3D } from './vfxPools3d';

export class Renderer3D {
  public readonly domElement: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly materials = createSharedMaterials();

  private readonly floorTex: THREE.CanvasTexture;
  private readonly envTex: THREE.Texture;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly alchemySealTex: THREE.CanvasTexture;

  private readonly floorMesh: THREE.Mesh;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly heroLight: THREE.PointLight;
  private readonly brazierLights: THREE.PointLight[] = [];
  private readonly pillarsGroup: THREE.Group;
  private readonly pillarGeos: THREE.BufferGeometry[] = [];
  private readonly pillarMats: THREE.Material[] = [];
  private readonly emberPoints: THREE.Points;
  private readonly emberMeta: Array<{ vx: number; vy: number; vz: number; phase: number }> = [];

  private readonly entitySync: EntitySync3D;
  private readonly vfxPools: VfxPools3D;

  private camX = 0;
  private camZ = 0;
  private lastRenderTime = 0;
  private readonly tmpVec = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x0a0a0e, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.domElement = this.renderer.domElement;
    this.domElement.className = 'game-canvas-3d';
    this.domElement.style.position = 'absolute';
    this.domElement.style.inset = '0';
    this.domElement.style.width = '100%';
    this.domElement.style.height = '100%';
    this.domElement.style.zIndex = '0';
    this.domElement.style.pointerEvents = 'none';
    container.prepend(this.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0a0a0e, 0.024);
    this.envTex = createCathedralEnvironment(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 95);
    this.camera.position.set(0, 13.8, 11.6);
    this.camera.lookAt(0, 0.75, 0);

    // Iluminación de 3 puntos
    this.scene.add(new THREE.HemisphereLight(0x8894b8, 0x18151d, 1.05));

    this.sunLight = new THREE.DirectionalLight(0xeef2ff, 1.45);
    this.sunLight.position.set(10, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    const d = 17;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xd99443, 0.95);
    this.rimLight.position.set(-12, 10, -14);
    this.scene.add(this.rimLight, this.rimLight.target);

    this.heroLight = new THREE.PointLight(0xe5a44e, 3.4, 13, 1.5);
    this.heroLight.position.set(0, 3.0, 0);
    this.scene.add(this.heroLight);

    for (let i = 0; i < 2; i++) {
      const bl = new THREE.PointLight(0xe07b28, 3.2, 11, 1.6);
      bl.position.set(0, -10, 0);
      this.scene.add(bl);
      this.brazierLights.push(bl);
    }

    this.glowTex = createGlowTexture();
    this.alchemySealTex = createAlchemySealTexture();

    // Suelo infinito PBR
    const floorCanvas = buildGothicFloorTile();
    this.floorTex = new THREE.CanvasTexture(floorCanvas);
    this.floorTex.wrapS = THREE.RepeatWrapping;
    this.floorTex.wrapT = THREE.RepeatWrapping;
    this.floorTex.repeat.set(14, 14);
    this.floorTex.colorSpace = THREE.SRGBColorSpace;

    const floorGeo = new THREE.PlaneGeometry(90, 90);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      bumpMap: this.floorTex,
      bumpScale: 0.14,
      roughness: 0.78,
      metalness: 0.18,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI * 0.5;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Pilares góticos en grilla infinita
    this.pillarsGroup = this.buildPillars();
    this.scene.add(this.pillarsGroup);

    // Brasas ambientales
    this.emberPoints = this.buildEmberPoints();
    this.scene.add(this.emberPoints);

    // Subsistemas especializados
    this.entitySync = new EntitySync3D(this.scene, this.materials);
    this.vfxPools = new VfxPools3D(this.scene, this.materials, this.glowTex, this.alchemySealTex);

    this.resize(window.innerWidth, window.innerHeight, 2);
  }

  private buildPillars(): THREE.Group {
    const group = new THREE.Group();

    // Alfombra central carmesí de la nave con bordes dorados
    const runnerGeo = new THREE.PlaneGeometry(3.4, 24);
    const trimGeo = new THREE.PlaneGeometry(0.14, 24);
    const runnerMat = new THREE.MeshStandardMaterial({ color: 0x3b1116, roughness: 0.92, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x9c783c, roughness: 0.6, metalness: 0.45 });
    this.pillarGeos.push(runnerGeo, trimGeo);
    this.pillarMats.push(runnerMat, trimMat);

    const runner = new THREE.Mesh(runnerGeo, runnerMat);
    runner.rotation.x = -Math.PI * 0.5;
    runner.position.set(0, 0.015, 0);
    runner.receiveShadow = true;
    group.add(runner);

    for (const tx of [-1.78, 1.78]) {
      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.rotation.x = -Math.PI * 0.5;
      trim.position.set(tx, 0.018, 0);
      group.add(trim);
    }

    // Columnas góticas monumentales + anillos de bronce + candelabros
    const baseGeo = new THREE.BoxGeometry(1.9, 0.65, 1.9);
    const shaftGeo = new THREE.CylinderGeometry(0.6, 0.68, 7.6, 12);
    const ringGeo = new THREE.TorusGeometry(0.66, 0.08, 6, 12);
    const capGeo = new THREE.BoxGeometry(1.65, 0.48, 1.65);
    const archBeamGeo = new THREE.BoxGeometry(0.65, 0.55, 24);
    const standGeo = new THREE.CylinderGeometry(0.06, 0.16, 2.2, 6);
    const pewGeo = new THREE.BoxGeometry(3.2, 0.55, 0.72);
    const stainGeo = new THREE.PlaneGeometry(5.6, 4.2);
    this.pillarGeos.push(baseGeo, shaftGeo, ringGeo, capGeo, archBeamGeo, standGeo, pewGeo, stainGeo);

    const flameMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffa84c,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.pillarMats.push(flameMat);

    const gridCoords: Array<[number, number]> = [
      [-9.5, -12],
      [9.5, -12],
      [-9.5, 12],
      [9.5, 12],
    ];
    for (const [gx, gz] of gridCoords) {
      const p = new THREE.Group();
      const base = new THREE.Mesh(baseGeo, this.materials.slateStone);
      base.position.y = 0.325;
      base.castShadow = true;
      base.receiveShadow = true;
      const shaft = new THREE.Mesh(shaftGeo, this.materials.slateStone);
      shaft.position.y = 4.2;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const ring = new THREE.Mesh(ringGeo, this.materials.bronze);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = 1.6;
      const cap = new THREE.Mesh(capGeo, this.materials.obsidian);
      cap.position.y = 8.1;
      p.add(base, shaft, ring, cap);
      p.position.set(gx, 0, gz);
      group.add(p);

      const sx = gx > 0 ? gx - 1.55 : gx + 1.55;
      const stand = new THREE.Mesh(standGeo, this.materials.steelDark);
      stand.position.set(sx, 1.1, gz);
      const flame = new THREE.Sprite(flameMat);
      flame.position.set(sx, 2.35, gz);
      flame.scale.set(1.3, 1.3, 1);
      group.add(stand, flame);
    }

    for (const ax of [-9.5, 9.5]) {
      const beam = new THREE.Mesh(archBeamGeo, this.materials.obsidian);
      beam.position.set(ax, 8.2, 0);
      group.add(beam);
    }

    // Bancos de catedral de piedra (en ruinas)
    const pewPositions: Array<[number, number, number]> = [
      [-5.4, -6.5, 0.02],
      [-5.4, 0, -0.04],
      [-5.4, 6.5, 0.06],
      [5.4, -6.5, -0.05],
      [5.4, 0, 0.03],
      [5.4, 6.5, -0.08],
    ];
    for (const [bx, bz, rot] of pewPositions) {
      const pew = new THREE.Mesh(pewGeo, this.materials.slateStone);
      pew.position.set(bx, 0.28, bz);
      pew.rotation.y = rot;
      pew.castShadow = true;
      pew.receiveShadow = true;
      group.add(pew);
    }

    // Proyecciones luminosas de vitrales góticos en el suelo
    const stainConfigs: Array<[number, number, number]> = [
      [0, -6, 0xd97706],
      [0, 6, 0x9f1239],
      [-4.8, 3.2, 0x0f766e],
      [4.8, -3.2, 0xb45309],
    ];
    for (const [lx, lz, col] of stainConfigs) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: col,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.pillarMats.push(mat);
      const pool = new THREE.Mesh(stainGeo, mat);
      pool.rotation.x = -Math.PI * 0.5;
      pool.position.set(lx, 0.024, lz);
      group.add(pool);
    }

    return group;
  }

  private buildEmberPoints(): THREE.Points {
    const emberCount = 56;
    const pos = new Float32Array(emberCount * 3);
    this.emberMeta.length = 0;
    for (let i = 0; i < emberCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = 0.3 + Math.random() * 6.8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 34;
      this.emberMeta.push({
        vx: (Math.random() - 0.35) * 0.45,
        vy: 0.25 + Math.random() * 0.42,
        vz: (Math.random() - 0.5) * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xe6b86a,
      size: 0.085,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    return new THREE.Points(emberGeo, emberMat);
  }

  public setVisible(visible: boolean): void {
    this.domElement.style.display = visible ? 'block' : 'none';
  }

  public resize(width: number, height: number, tier: PerformanceTier): void {
    const maxDpr = tier >= 2 ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = tier >= 2;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public projectToScreen(wx2d: number, wy2d: number, height3d = 1.6): { x: number; y: number } {
    this.tmpVec.set(wx2d * WORLD_SCALE, height3d, wy2d * WORLD_SCALE);
    this.tmpVec.project(this.camera);
    return {
      x: (this.tmpVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.tmpVec.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  public render(state: RenderState3D): void {
    const px = state.player.x * WORLD_SCALE;
    const pz = state.player.y * WORLD_SCALE;
    const dt = Math.min(0.05, Math.max(0.001, state.elapsed - this.lastRenderTime));
    this.lastRenderTime = state.elapsed;

    this.updateCameraAndEnvironment(state, px, pz, dt);
    this.entitySync.sync(state, dt);
    this.vfxPools.sync(state, px, pz);

    this.renderer.render(this.scene, this.camera);
  }

  private updateCameraAndEnvironment(
    state: RenderState3D,
    px: number,
    pz: number,
    dt: number
  ): void {
    const ult = state.ultimate;
    const zoomFactor = ult
      ? ult.progress < 0.48
        ? Math.sin(Math.min(1, ult.progress / 0.36) * Math.PI * 0.5)
        : Math.max(0, 1 - (ult.progress - 0.48) / 0.25)
      : 0;
    const lookAhead = ult ? 0 : state.player.isMoving ? 0.95 : 0.25;
    const targetCamX = px + state.player.facingX * lookAhead;
    const targetCamZ = pz + state.player.facingY * lookAhead;
    const camBlend = 1 - Math.exp(-(ult ? 14 : 7.5) * dt);
    this.camX += (targetCamX - this.camX) * camBlend;
    this.camZ += (targetCamZ - this.camZ) * camBlend;

    const sx = state.shakeX * WORLD_SCALE * 1.3;
    const sz = state.shakeY * WORLD_SCALE * 1.3;
    const camY = 13.8 - zoomFactor * 8.6 + (ult && ult.detonated ? 1.4 : 0);
    const camZOff = 11.6 - zoomFactor * 6.8 + (ult && ult.detonated ? 1.2 : 0);
    this.camera.position.set(this.camX + sx, camY, this.camZ + camZOff + sz);
    this.camera.lookAt(this.camX + sx * 0.5, 0.78 + zoomFactor * 0.45, this.camZ + sz * 0.5);

    this.floorMesh.position.set(px, 0, pz);
    this.floorTex.offset.set(px / (90 / 14), -pz / (90 / 14));

    const snapX = Math.round(px / 24) * 24;
    const snapZ = Math.round(pz / 24) * 24;
    this.pillarsGroup.position.set(snapX, 0, snapZ);

    this.sunLight.position.set(px + 10, 22, pz + 12);
    this.sunLight.target.position.set(px, 0, pz);
    this.rimLight.position.set(px - 12, 10, pz - 14);
    this.rimLight.target.position.set(px, 0.8, pz);
    this.heroLight.position.set(px, 3.0 + Math.sin(state.elapsed * 9) * 0.12, pz);
    if (ult) {
      const uColor = ult.characterId === 'lyra' ? 0xa855f7 : ult.characterId === 'kael' ? 0xff5a36 : 0xf6d38b;
      this.heroLight.color.setHex(uColor);
      this.heroLight.intensity = 9.5;
    } else {
      this.heroLight.color.setHex(0xe5a44e);
      this.heroLight.intensity = 3.4;
    }

    // Iluminar los 2 braseros más cercanos al jugador
    let closestA: { x: number; y: number; d: number } | null = null;
    let closestB: { x: number; y: number; d: number } | null = null;
    for (const b of state.braziers) {
      const dx = b.x - state.player.x;
      const dy = b.y - state.player.y;
      const d2 = dx * dx + dy * dy;
      if (!closestA || d2 < closestA.d) {
        closestB = closestA;
        closestA = { x: b.x, y: b.y, d: d2 };
      } else if (!closestB || d2 < closestB.d) {
        closestB = { x: b.x, y: b.y, d: d2 };
      }
    }
    const chosen = [closestA, closestB];
    for (let i = 0; i < this.brazierLights.length; i++) {
      const b = chosen[i];
      if (b) {
        this.brazierLights[i].position.set(
          b.x * WORLD_SCALE,
          1.4 + Math.sin(state.elapsed * 12 + i) * 0.12,
          b.y * WORLD_SCALE
        );
        this.brazierLights[i].intensity = 3.2 + Math.sin(state.elapsed * 15 + i) * 0.4;
      } else {
        this.brazierLights[i].intensity = 0;
      }
    }

    // Brasas ambientales en coordenadas reales del mundo (nunca fijas al jugador)
    const emberPos = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const boxSize = 34;
    const halfBox = boxSize * 0.5;
    for (let i = 0; i < emberPos.count; i++) {
      const meta = this.emberMeta[i];
      let ex = emberPos.getX(i) + (meta.vx + Math.sin(state.elapsed * 0.9 + meta.phase) * 0.22) * dt;
      let ey = emberPos.getY(i) + meta.vy * dt;
      let ez = emberPos.getZ(i) + (meta.vz + Math.cos(state.elapsed * 0.8 + meta.phase) * 0.22) * dt;
      if (ey > 7.4) {
        ey = 0.2 + Math.random() * 0.5;
        ex = px + (Math.random() - 0.5) * boxSize;
        ez = pz + (Math.random() - 0.5) * boxSize;
      }
      if (ex - px > halfBox) ex -= boxSize;
      else if (ex - px < -halfBox) ex += boxSize;
      if (ez - pz > halfBox) ez -= boxSize;
      else if (ez - pz < -halfBox) ez += boxSize;
      emberPos.setXYZ(i, ex, ey, ez);
    }
    emberPos.needsUpdate = true;
  }

  public dispose(): void {
    this.entitySync.dispose();
    this.vfxPools.dispose();
    this.materials.dispose();
    this.floorTex.dispose();
    this.envTex.dispose();
    this.glowTex.dispose();
    this.alchemySealTex.dispose();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    for (const g of this.pillarGeos) g.dispose();
    for (const m of this.pillarMats) m.dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.domElement.remove();
  }
}

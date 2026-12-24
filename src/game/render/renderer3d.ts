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
  private readonly emberPoints: THREE.Points;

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
    const baseGeo = new THREE.BoxGeometry(1.7, 0.55, 1.7);
    const shaftGeo = new THREE.CylinderGeometry(0.56, 0.64, 5.2, 12);
    const capGeo = new THREE.BoxGeometry(1.45, 0.42, 1.45);
    this.pillarGeos.push(baseGeo, shaftGeo, capGeo);

    const gridCoords: Array<[number, number]> = [
      [-12, -12],
      [12, -12],
      [-12, 12],
      [12, 12],
    ];
    for (const [gx, gz] of gridCoords) {
      const p = new THREE.Group();
      const base = new THREE.Mesh(baseGeo, this.materials.slateStone);
      base.position.y = 0.275;
      base.castShadow = true;
      base.receiveShadow = true;
      const shaft = new THREE.Mesh(shaftGeo, this.materials.slateStone);
      shaft.position.y = 3.0;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const cap = new THREE.Mesh(capGeo, this.materials.obsidian);
      cap.position.y = 5.6;
      p.add(base, shaft, cap);
      p.position.set(gx, 0, gz);
      group.add(p);
    }
    return group;
  }

  private buildEmberPoints(): THREE.Points {
    const emberCount = 70;
    const pos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 1] = Math.random() * 7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xf0c878,
      size: 0.12,
      transparent: true,
      opacity: 0.6,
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
    const lookAhead = state.player.isMoving ? 0.95 : 0.25;
    const targetCamX = px + state.player.facingX * lookAhead;
    const targetCamZ = pz + state.player.facingY * lookAhead;
    const camBlend = 1 - Math.exp(-7.5 * dt);
    this.camX += (targetCamX - this.camX) * camBlend;
    this.camZ += (targetCamZ - this.camZ) * camBlend;

    const sx = state.shakeX * WORLD_SCALE * 1.3;
    const sz = state.shakeY * WORLD_SCALE * 1.3;
    this.camera.position.set(this.camX + sx, 13.8, this.camZ + 11.6 + sz);
    this.camera.lookAt(this.camX + sx * 0.5, 0.78, this.camZ + sz * 0.5);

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

    const emberPos = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.emberPoints.position.set(px, 0, pz);
    for (let i = 0; i < emberPos.count; i++) {
      let y = emberPos.getY(i) + 0.015;
      if (y > 7.5) y = 0.2;
      emberPos.setY(i, y);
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
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.domElement.remove();
  }
}

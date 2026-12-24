import * as THREE from 'three';
import {
  animateRig,
  buildEnemyRig,
  buildHeroRig,
  createCathedralEnvironment,
  createSharedMaterials,
  type Rig3D,
} from './models3d';
import { buildGothicFloorTile } from './sprites';
import type { CharacterId, PerformanceTier } from './types';

export const WORLD_SCALE = 0.025; // 40px = 1 unidad 3D

export interface RenderState3D {
  elapsed: number;
  tier: PerformanceTier;
  shakeX: number;
  shakeY: number;
  player: {
    characterId: CharacterId;
    x: number;
    y: number;
    facingX: number;
    facingY: number;
    walkPhase: number;
    isMoving: boolean;
    attackProgress: number;
    spinProgress: number;
    dodgeProgress: number;
    hurtFlash: boolean;
    accentColor: string;
  };
  orbs: Array<{ x: number; y: number; evolved: boolean }>;
  thrownFlasks: Array<{ x: number; y: number; height: number; progress: number }>;
  beams: Array<{ x: number; y: number; angle: number; length: number; width: number; alpha: number; evolved: boolean }>;
  vortices: Array<{ x: number; y: number; radius: number; alpha: number; evolved: boolean }>;
  alchemySeals: Array<{ x: number; y: number; radius: number; alpha: number; evolved: boolean }>;
  dashStreaks: Array<{ x: number; y: number; angle: number; length: number; color: string; alpha: number }>;
  particles: Array<{ x: number; y: number; color: string; size: number; alpha: number }>;
  enemies: Array<{
    id: number;
    kind: 'wisp' | 'acolyte' | 'wraith' | 'golem' | 'cultist' | 'miniboss' | 'boss';
    x: number;
    y: number;
    hitFlash: boolean;
  }>;
  projectiles: Array<{ x: number; y: number; vx: number; vy: number; radius: number; color: string; fromEnemy: boolean; isWave?: boolean }>;
  slashes: Array<{ x: number; y: number; angle: number; radius: number; arc: number; alpha: number; evolved: boolean }>;
  fireZones: Array<{ x: number; y: number; radius: number; alpha: number }>;
  shockwaves: Array<{ x: number; y: number; radius: number; alpha: number; color: string }>;
  bolts: Array<{ x: number; y: number; alpha: number }>;
  gems: Array<{ x: number; y: number; tier: 'small' | 'med' | 'large' }>;
  pickups: Array<{ x: number; y: number; kind: 'heal' | 'magnet' | 'gold' | 'chest'; bob: number }>;
  braziers: Array<{ x: number; y: number; hitFlash: boolean }>;
}

/**
 * Detección obligatoria de GPU real (cumple 3d-sin-gpu.md).
 */
export function isWebGLHardwareSupported(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2', { failIfMajorPerformanceCaveat: true })
      || probe.getContext('webgl', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(renderer)) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export class Renderer3D {
  public readonly domElement: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private materials = createSharedMaterials();

  private floorTex: THREE.CanvasTexture;
  private envTex: THREE.Texture;
  private floorMesh: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private heroLight: THREE.PointLight;
  private brazierLights: THREE.PointLight[] = [];
  private orbLights: THREE.PointLight[] = [];
  private glowTex: THREE.CanvasTexture;
  private alchemySealTex: THREE.CanvasTexture;
  private pillarsGroup: THREE.Group;
  private emberPoints: THREE.Points;

  private heroRig: Rig3D | null = null;
  private heroCharId: CharacterId | null = null;
  private heroRing: THREE.Mesh;
  private heroAngle = 0;
  private camX = 0;
  private camZ = 0;
  private lastRenderTime = 0;
  private enemyRigs = new Map<number, { rig: Rig3D; kind: string }>();

  // Pools reutilizables para cero GC en combate
  private gemGeo = new THREE.OctahedronGeometry(0.18, 0);
  private gemRingGeo = new THREE.TorusGeometry(0.24, 0.018, 6, 16);
  private dashStreakGeo = new THREE.PlaneGeometry(1, 0.24);
  private alchemySealGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private projGeo = new THREE.ConeGeometry(0.14, 0.55, 5);
  private enemyProjGeo = new THREE.OctahedronGeometry(0.22, 0);
  private brazierBaseGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.72, 6);
  private brazierFlameGeo = new THREE.ConeGeometry(0.24, 0.52, 5);
  private pickupCoinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16);
  private pickupHeartGeo = createCrystalHeartGeometry();
  private pickupChestGeo = new THREE.BoxGeometry(0.46, 0.32, 0.34);
  private crystalHeartMat = new THREE.MeshStandardMaterial({
    color: 0xff2b4a,
    emissive: 0xc81432,
    emissiveIntensity: 0.95,
    roughness: 0.14,
    metalness: 0.28,
    flatShading: true,
  });
  private flaskBulbGeo = new THREE.SphereGeometry(0.19, 12, 12);
  private flaskNeckGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.18, 8);
  private fireRingGeo = new THREE.PlaneGeometry(2.2, 2.2);
  private flameTongueGeo = new THREE.ConeGeometry(0.16, 0.65, 5);
  private waveGeo = new THREE.RingGeometry(0.86, 1.0, 24);
  private boltGeo = new THREE.CylinderGeometry(0.08, 0.14, 11, 5);
  private slashFullGeo = new THREE.RingGeometry(0.76, 1.0, 28);

  private gemPool: THREE.Group[] = [];
  private projPool: THREE.Mesh[] = [];
  private waveProjPool: THREE.Group[] = [];
  private beamPool: THREE.Group[] = [];
  private vortexPool: THREE.Group[] = [];
  private alchemySealPool: THREE.Mesh[] = [];
  private dashStreakPool: THREE.Mesh[] = [];
  private sparkPool: THREE.Sprite[] = [];
  private orbPool: THREE.Group[] = [];
  private vortexCoreGeo = new THREE.SphereGeometry(0.45, 16, 16);
  private vortexRingGeo = new THREE.TorusGeometry(0.95, 0.04, 8, 28);
  private beamCylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, true);
  private goldenWaveGeo = new THREE.RingGeometry(0.55, 1.0, 20, 1, -Math.PI * 0.42, Math.PI * 0.84);
  private flaskPool: THREE.Group[] = [];
  private brazierPool: THREE.Group[] = [];
  private pickupPool: THREE.Group[] = [];
  private firePool: THREE.Group[] = [];
  private wavePool: THREE.Mesh[] = [];
  private boltPool: THREE.Group[] = [];
  private slashPool: THREE.Group[] = [];
  private slashInnerGeo = new THREE.RingGeometry(0.84, 1.0, 24, 1, -Math.PI * 0.44, Math.PI * 0.88);
  private slashOuterGeo = new THREE.RingGeometry(0.56, 0.96, 24, 1, -Math.PI * 0.48, Math.PI * 0.96);
  private orbCoreGeo = new THREE.SphereGeometry(0.16, 14, 14);
  private orbHaloGeo = new THREE.TorusGeometry(0.36, 0.026, 8, 22);
  private orbHalo2Geo = new THREE.TorusGeometry(0.28, 0.02, 8, 20);
  private fxLight: THREE.PointLight;

  private tmpVec = new THREE.Vector3();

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

    this.fxLight = new THREE.PointLight(0xffd28a, 0, 12, 1.5);
    this.scene.add(this.fxLight);

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 95);
    this.camera.position.set(0, 13.8, 11.6);
    this.camera.lookAt(0, 0.75, 0);

    // Iluminación cinematográfica de 3 puntos (Dark Souls III)
    const hemi = new THREE.HemisphereLight(0x8894b8, 0x18151d, 1.05);
    this.scene.add(hemi);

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
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Luz de contorno (Rim Light) cálida de eclipse desde atrás
    this.rimLight = new THREE.DirectionalLight(0xd99443, 0.95);
    this.rimLight.position.set(-12, 10, -14);
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    this.heroLight = new THREE.PointLight(0xe5a44e, 3.4, 13, 1.5);
    this.heroLight.position.set(0, 3.0, 0);
    this.scene.add(this.heroLight);

    // 2 luces dinámicas para los braseros más cercanos
    for (let i = 0; i < 2; i++) {
      const bl = new THREE.PointLight(0xe07b28, 3.2, 11, 1.6);
      bl.position.set(0, -10, 0);
      this.scene.add(bl);
      this.brazierLights.push(bl);
    }

    // 2 luces dinámicas propias para los Orbes de Eclipse de Lyra (iluminan suelo y enemigos)
    for (let i = 0; i < 2; i++) {
      const ol = new THREE.PointLight(0x5ef0d4, 0, 9.5, 1.5);
      ol.position.set(0, -10, 0);
      this.scene.add(ol);
      this.orbLights.push(ol);
    }

    // Textura radial suave para halos volumétricos aditivos
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const gctx = glowCanvas.getContext('2d')!;
    const grad = gctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 128, 128);
    this.glowTex = new THREE.CanvasTexture(glowCanvas);
    this.alchemySealTex = createAlchemySealTexture();

    // Suelo infinito de losas de catedral con bumpMap PBR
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

    // Pilares góticos en ruinas sobre grilla de catedral (paralaje 3D real)
    this.pillarsGroup = new THREE.Group();
    const pillarBaseGeo = new THREE.BoxGeometry(1.7, 0.55, 1.7);
    const pillarShaftGeo = new THREE.CylinderGeometry(0.56, 0.64, 5.2, 12);
    const pillarCapGeo = new THREE.BoxGeometry(1.45, 0.42, 1.45);
    const gridCoords = [
      [-12, -12],
      [12, -12],
      [-12, 12],
      [12, 12],
    ];
    for (const [gx, gz] of gridCoords) {
      const p = new THREE.Group();
      const base = new THREE.Mesh(pillarBaseGeo, this.materials.slateStone);
      base.position.y = 0.275;
      base.castShadow = true;
      base.receiveShadow = true;
      const shaft = new THREE.Mesh(pillarShaftGeo, this.materials.slateStone);
      shaft.position.y = 3.0;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      const cap = new THREE.Mesh(pillarCapGeo, this.materials.obsidian);
      cap.position.y = 5.6;
      p.add(base, shaft, cap);
      p.position.set(gx, 0, gz);
      this.pillarsGroup.add(p);
    }
    this.scene.add(this.pillarsGroup);

    // Anillo rúnico bajo los pies del héroe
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

    // Brasas flotando en el ambiente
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
    this.emberPoints = new THREE.Points(emberGeo, emberMat);
    this.scene.add(this.emberPoints);

    this.resize(window.innerWidth, window.innerHeight, 2);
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

    // 1. Cámara isométrica 3/4 con amortiguación suave + ligero look-ahead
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

    // Suelo, pilares de catedral en grilla infinita y luces siguiendo al héroe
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

    // Asignar luces dinámicas a los 2 braseros más cercanos
    for (let i = 0; i < this.brazierLights.length; i++) {
      const b = state.braziers[i];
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

    // Brasas ambientales
    const emberPos = this.emberPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.emberPoints.position.set(px, 0, pz);
    for (let i = 0; i < emberPos.count; i++) {
      let y = emberPos.getY(i) + 0.015;
      if (y > 7.5) y = 0.2;
      emberPos.setY(i, y);
    }
    emberPos.needsUpdate = true;

    // 2. Héroe articulado
    if (this.heroCharId !== state.player.characterId || !this.heroRig) {
      if (this.heroRig) this.scene.remove(this.heroRig.root);
      this.heroRig = buildHeroRig(state.player.characterId, this.materials);
      this.heroCharId = state.player.characterId;
      this.scene.add(this.heroRig.root);
    }

    const targetAngle = Math.atan2(state.player.facingX, state.player.facingY);
    let diff = targetAngle - this.heroAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heroAngle += diff * (1 - Math.exp(-15 * dt));

    this.heroRig.root.position.set(px, 0, pz);
    this.heroRig.root.rotation.y = this.heroAngle;
    animateRig(this.heroRig, {
      time: state.elapsed,
      walkPhase: state.player.walkPhase,
      isMoving: state.player.isMoving,
      attackProgress: state.player.attackProgress,
      spinProgress: state.player.spinProgress,
      dodgeProgress: state.player.dodgeProgress,
      characterId: state.player.characterId,
      hitFlash: state.player.hurtFlash,
      flashMat: this.materials.hitFlash,
    });

    this.heroRing.position.set(px, 0.04, pz);
    (this.heroRing.material as THREE.MeshBasicMaterial).color.set(state.player.accentColor);

    // 3. Enemigos articulados
    const aliveIds = new Set<number>();
    for (const e of state.enemies) {
      aliveIds.add(e.id);
      let entry = this.enemyRigs.get(e.id);
      if (!entry) {
        const rig = buildEnemyRig(e.kind, this.materials);
        this.scene.add(rig.root);
        entry = { rig, kind: e.kind };
        this.enemyRigs.set(e.id, entry);
      }
      const ex = e.x * WORLD_SCALE;
      const ez = e.y * WORLD_SCALE;
      entry.rig.root.position.set(ex, 0, ez);
      entry.rig.root.rotation.y = Math.atan2(px - ex, pz - ez);
      animateRig(entry.rig, {
        time: state.elapsed,
        walkPhase: state.elapsed * 7.5 + e.id * 1.7,
        isMoving: true,
        attackProgress: 0,
        hitFlash: e.hitFlash,
        flashMat: this.materials.hitFlash,
        isFloating: e.kind === 'wisp' || e.kind === 'wraith',
      });
    }
    for (const [id, entry] of this.enemyRigs.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(entry.rig.root);
        this.enemyRigs.delete(id);
      }
    }

    // 4. Orbes de Eclipse (núcleo plasmático + doble anillo giroscópico + halo aditivo + luz dinámica propia)
    this.syncPool(this.orbPool, state.orbs.length, () => {
      const grp = new THREE.Group();
      const core = new THREE.Mesh(
        this.orbCoreGeo,
        new THREE.MeshBasicMaterial({ color: 0xd2fff6 })
      );
      const ring1 = new THREE.Mesh(this.orbHaloGeo, this.materials.jadeGlow);
      const ring2 = new THREE.Mesh(this.orbHalo2Geo, this.materials.bronze);
      const glowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0x56f0d2,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      glowSprite.scale.set(1.65, 1.65, 1);
      const trailSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0x3ec4aa,
          transparent: true,
          opacity: 0.45,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

      // Estela desplazada ligeramente detrás en la órbita tangencial
      const dx = ox - px;
      const dz = oz - pz;
      const d = Math.hypot(dx, dz) || 1;
      trail.position.set((dz / d) * 0.38, 0, (-dx / d) * 0.38);
      (trail.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xe59834 : 0x3ec4aa);
    });

    // Luces dinámicas propias de los orbes proyectadas sobre la catedral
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

    // 5. Cortes de hoz (doble estela 3D: filo blanco-acero + halo de brasa + destello dinámico)
    this.syncPool(this.slashPool, state.slashes.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.slashOuterGeo,
        new THREE.MeshBasicMaterial({
          color: 0xd98a2b,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      outer.rotation.x = -Math.PI * 0.5;
      const inner = new THREE.Mesh(
        this.slashInnerGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfff4de,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // Luz dinámica de combate en destellos de rayo / tajo / nova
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

    // 6. Proyectiles regulares + Ondas Áureas de Vaelen (media luna dorada cortante)
    const normalProjs = state.projectiles.filter((p) => !p.isWave);
    const waveProjs = state.projectiles.filter((p) => p.isWave);

    this.syncPool(this.projPool, normalProjs.length, () => {
      const m = new THREE.Mesh(this.projGeo, this.materials.goldGlow);
      this.scene.add(m);
      return m;
    });
    normalProjs.forEach((p, i) => {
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

    this.syncPool(this.waveProjPool, waveProjs.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.goldenWaveGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf0a830,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      outer.rotation.x = -Math.PI * 0.5;
      const inner = new THREE.Mesh(
        this.goldenWaveGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfff6d6,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      inner.rotation.x = -Math.PI * 0.5;
      inner.position.y = 0.06;
      inner.scale.setScalar(0.86);
      grp.add(outer, inner);
      this.scene.add(grp);
      return grp;
    });
    waveProjs.forEach((p, i) => {
      const grp = this.waveProjPool[i];
      grp.position.set(p.x * WORLD_SCALE, 0.95, p.y * WORLD_SCALE);
      const r = p.radius * WORLD_SCALE * 1.45;
      grp.scale.set(r, 1, r);
      grp.rotation.y = -Math.atan2(p.vy, p.vx);
    });

    // 6c. Rayos Direccionales de Eclipse (Lyra)
    this.syncPool(this.beamPool, state.beams.length, () => {
      const grp = new THREE.Group();
      const outer = new THREE.Mesh(
        this.beamCylGeo,
        new THREE.MeshBasicMaterial({
          color: 0x56f0d2,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      outer.rotation.z = Math.PI * 0.5;
      const core = new THREE.Mesh(
        this.beamCylGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf2fffb,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 6b. Frascos rojos arrojados en parábola (Kael)
    this.syncPool(this.flaskPool, state.thrownFlasks.length, () => {
      const grp = new THREE.Group();
      const bulb = new THREE.Mesh(this.flaskBulbGeo, this.materials.crimsonGlow);
      const neck = new THREE.Mesh(this.flaskNeckGeo, this.materials.bronze);
      neck.position.y = 0.2;
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xff3b3b,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 7. Esquirlas de Alma (XP Rework: cristal alargado + halo aditivo + aro rúnico)
    this.syncPool(this.gemPool, state.gems.length, () => {
      const grp = new THREE.Group();
      const shard = new THREE.Mesh(this.gemGeo, this.materials.jadeGlow);
      shard.scale.set(0.75, 1.65, 0.75);
      const ring = new THREE.Mesh(this.gemRingGeo, this.materials.goldGlow);
      ring.rotation.x = Math.PI * 0.36;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0x56f0d2,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 8. Braseros 3D con llama animada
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

    // 9. Pickups reconocibles (moneda dorada, corazón cristalizado de salud, imán jade, cofre)
    this.syncPool(this.pickupPool, state.pickups.length, () => {
      const grp = new THREE.Group();
      const mesh = new THREE.Mesh(this.pickupCoinGeo, this.materials.goldGlow);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xff3656,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 10. Zonas de fuego alquímico (halo radial ardiente sin bordes duros + 5 lenguas de fuego 3D!)
    this.syncPool(this.firePool, state.fireZones.length, () => {
      const grp = new THREE.Group();
      const emberPool = new THREE.Mesh(
        this.fireRingGeo,
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0xff4518,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      emberPool.rotation.x = -Math.PI * 0.5;
      grp.add(emberPool);

      for (let k = 0; k < 5; k++) {
        const flame = new THREE.Mesh(
          this.flameTongueGeo,
          new THREE.MeshBasicMaterial({
            color: k % 2 === 0 ? 0xff7b24 : 0xffd066,
            transparent: true,
            opacity: 0.8,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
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

    // 11. Ondas expansivas (Nova / Relámpago con brillo aditivo)
    this.syncPool(this.wavePool, state.shockwaves.length, () => {
      const m = new THREE.Mesh(
        this.waveGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe63c3e,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 12. Rayos cenitales bifurcados 3D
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

    // 12b. Vórtices Gravitatorios (Lyra — pozo oscuro + anillos de acreción + halo)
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
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0x3ec4aa,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    // 12c. Círculos de Transmutación Alquímica en el suelo (Estallido de Kael)
    this.syncPool(this.alchemySealPool, state.alchemySeals.length, () => {
      const m = new THREE.Mesh(
        this.alchemySealGeo,
        new THREE.MeshBasicMaterial({
          map: this.alchemySealTex,
          color: 0xff5a3c,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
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

    // 12d. Estelas cortantes de velocidad del Dash (líneas direccionales rápidas)
    this.syncPool(this.dashStreakPool, state.dashStreaks.length, () => {
      const m = new THREE.Mesh(
        this.dashStreakGeo,
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0xf0c878,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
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

    // 13. Chispas de combate 3D (impactos, esquives, explosiones)
    const maxSparks = Math.min(state.particles.length, 48);
    this.syncPool(this.sparkPool, maxSparks, () => {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xffd066,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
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

    this.renderer.render(this.scene, this.camera);
  }

  private syncPool<T extends THREE.Object3D>(pool: T[], needed: number, factory: () => T): void {
    while (pool.length < needed) {
      pool.push(factory());
    }
    for (let i = 0; i < pool.length; i++) {
      pool[i].visible = i < needed;
    }
  }

  public dispose(): void {
    this.materials.dispose();
    this.crystalHeartMat.dispose();
    this.pickupHeartGeo.dispose();
    this.floorTex.dispose();
    this.envTex.dispose();
    this.glowTex.dispose();
    this.alchemySealTex.dispose();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.heroRing.geometry.dispose();
    (this.heroRing.material as THREE.Material).dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.domElement.remove();
  }
}

/**
 * Genera una textura procedural nítida de Círculo de Transmutación Alquímica
 * (doble anillo rúnico, hexagrama entrelazado, círculo interno y glifos) para el Estallido de Kael.
 */
function createAlchemySealTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Resplandor base muy sutil en el centro
  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
  bg.addColorStop(0, 'rgba(255, 190, 110, 0.28)');
  bg.addColorStop(0.55, 'rgba(230, 62, 54, 0.14)');
  bg.addColorStop(1, 'rgba(230, 62, 54, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#fff0d4';
  ctx.shadowColor = '#ff5436';
  ctx.shadowBlur = 12;

  // Doble anillo exterior
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 204, 0, Math.PI * 2);
  ctx.stroke();

  // 12 marcas rúnicas en la banda exterior
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * 204;
    const y1 = cy + Math.sin(a) * 204;
    const x2 = cx + Math.cos(a) * 232;
    const y2 = cy + Math.sin(a) * 232;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Pequeño rombo alquímico entre marcas
    const midA = a + Math.PI / 12;
    const rx = cx + Math.cos(midA) * 218;
    const ry = cy + Math.sin(midA) * 218;
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.arc(rx, ry, i % 2 === 0 ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hexagrama alquímico (dos triángulos equiláteros entrelazados)
  ctx.lineWidth = 4.5;
  for (let offset = 0; offset < 2; offset++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (offset * Math.PI) / 3 - Math.PI / 2;
      const vx = cx + Math.cos(a) * 198;
      const vy = cy + Math.sin(a) * 198;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.stroke();
  }

  // Nodos circulares en los 6 vértices del hexagrama
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    const vx = cx + Math.cos(a) * 198;
    const vy = cy + Math.sin(a) * 198;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(vx, vy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Círculo interior + glifo solar central
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();

  // Cruz alquímica central
  ctx.beginPath();
  ctx.moveTo(cx - 64, cy);
  ctx.lineTo(cx + 64, cy);
  ctx.moveTo(cx, cy - 64);
  ctx.lineTo(cx, cy + 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construye una geometría 3D de corazón cristalizado facetado (rubí gótico)
 * para los pickups de curación en el suelo.
 */
function createCrystalHeartGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  // Punta inferior en (0, -0.30) y dos lóbulos cristalinos facetados arriba
  s.moveTo(0, -0.30);
  s.lineTo(-0.24, -0.02);
  s.lineTo(-0.27, 0.14);
  s.lineTo(-0.14, 0.26);
  s.lineTo(0, 0.14);
  s.lineTo(0.14, 0.26);
  s.lineTo(0.27, 0.14);
  s.lineTo(0.24, -0.02);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.065,
  });
  geo.center();
  return geo;
}

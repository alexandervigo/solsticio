import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { createCathedralEnvironment } from './render/materials3d';
import {
  createCandleFlameMaterial,
  createEmberDustMaterial,
  createGrimoirePageTexture,
  createOakWoodPBR,
  createParchmentMapPBR,
  createZoneSigilMaterial,
  HubTableGradeShader,
  type TablePbrSet,
} from './render/hubTableAssets3d';
import {
  createCarvedStonePBR,
  createContactShadowTexture,
  createForgedSteelPBR,
  type PbrTextureSet,
} from './render/pbrTextures3d';
import { createGlowTexture, createGothicCoinGeometry } from './render/proceduralAssets3d';
import { isWebGLHardwareSupported } from './perf';
import type { CharacterId, GraphicsSettings } from './types';
import { createGraphicsPreset } from './storage';

export type HubTableZone = 'table' | 'expedition' | 'sanctuary' | 'settings';

export interface HubTableCallbacks {
  onSelectZone: (zone: Exclude<HubTableZone, 'table'>) => void;
  onProjectAnchors?: (
    positions: Record<Exclude<HubTableZone, 'table'>, { x: number; y: number; visible: boolean }>
  ) => void;
}

interface CameraPreset {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

interface CandleRig {
  flame: THREE.Mesh;
  flameMat: THREE.ShaderMaterial;
  halo: THREE.Sprite;
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

const CAMERA_PRESETS: Record<HubTableZone, CameraPreset> = {
  table: {
    pos: new THREE.Vector3(0, 3.05, 3.75),
    look: new THREE.Vector3(0, 0.08, -0.08),
  },
  expedition: {
    pos: new THREE.Vector3(-1.42, 1.98, 2.08),
    look: new THREE.Vector3(-1.42, 0.14, 0.12),
  },
  sanctuary: {
    pos: new THREE.Vector3(0.1, 1.92, 1.62),
    look: new THREE.Vector3(0.1, 0.22, -0.32),
  },
  settings: {
    pos: new THREE.Vector3(1.56, 1.88, 1.96),
    look: new THREE.Vector3(1.56, 0.16, 0.16),
  },
};

const HERO_ACCENT_HEX: Record<CharacterId | 'none', number> = {
  none: 0xc89b54,
  vaelen: 0xd9a44c,
  lyra: 0x45b596,
  kael: 0xc9353c,
  tsuki: 0x9cb1d4,
  jayce: 0x5fa8e8,
};

/**
 * Entorno 3D interactivo AAA de la Mesa de Planeación Medieval del Hub.
 * - Texturas PBR multicapa (Normal + Roughness + Albedo) para roble envejecido, pergamino cartográfico, piedra tallada y acero forjado.
 * - Shaders GLSL personalizados: llamas de vela volumétricas, sigilos alquímicos giratorios, brasas bokeh y etalonaje fílmico + UnrealBloomPass.
 * - Objetos esculpidos con físicas de vidrio (`MeshPhysicalMaterial`), grimorio iluminado curvo, reliquia gótica, yelmo, monedas y astrolabio armilar de 3 ejes.
 * - Cero alocaciones por frame y pausa automática al entrar a combate.
 */
const HUB_ZONES: ReadonlyArray<Exclude<HubTableZone, 'table'>> = [
  'expedition',
  'sanctuary',
  'settings',
];

export class HubTable3D {
  private readonly container: HTMLElement;
  private readonly callbacks: HubTableCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private readonly moonKey: THREE.DirectionalLight;
  private readonly dustPoints: THREE.Points;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envRt: THREE.WebGLRenderTarget;
  private graphicsSettings: GraphicsSettings = createGraphicsPreset('high');
  private maxDpr = 1.5;
  private viewW = 1280;
  private viewH = 720;
  private resizeObserver: ResizeObserver | null = null;

  private readonly woodPbr: TablePbrSet;
  private readonly mapPbr: TablePbrSet;
  private readonly stonePbr: PbrTextureSet;
  private readonly steelPbr: PbrTextureSet;
  private readonly grimoireTex: THREE.CanvasTexture;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly shadowTex: THREE.CanvasTexture;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly candles: CandleRig[] = [];
  private readonly interactiveMeshes: THREE.Object3D[] = [];
  private readonly zoneSigils = new Map<Exclude<HubTableZone, 'table'>, THREE.ShaderMaterial>();
  private readonly zoneAnchors = new Map<Exclude<HubTableZone, 'table'>, THREE.Vector3>();
  private readonly astrolabeRings: THREE.Mesh[] = [];
  private sanctuaryCrystal: THREE.Mesh | null = null;
  private readonly heroAccentLight: THREE.PointLight;
  private readonly hearthLight: THREE.PointLight;
  private hearthHalo: THREE.Sprite | null = null;
  private readonly dustMat: THREE.ShaderMaterial;

  // Campos prealocados (cero alocaciones por frame)
  private readonly currentPos = new THREE.Vector3().copy(CAMERA_PRESETS.table.pos);
  private readonly currentLook = new THREE.Vector3().copy(CAMERA_PRESETS.table.look);
  private readonly targetPos = new THREE.Vector3().copy(CAMERA_PRESETS.table.pos);
  private readonly targetLook = new THREE.Vector3().copy(CAMERA_PRESETS.table.look);
  private readonly parallaxOffset = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly projVec = new THREE.Vector3();
  private readonly accentColorTarget = new THREE.Color(HERO_ACCENT_HEX.none);
  private readonly projectedOut: Record<
    Exclude<HubTableZone, 'table'>,
    { x: number; y: number; visible: boolean }
  > = {
    expedition: { x: 0, y: 0, visible: false },
    sanctuary: { x: 0, y: 0, visible: false },
    settings: { x: 0, y: 0, visible: false },
  };

  private activeZone: HubTableZone = 'table';
  private hoveredZone: Exclude<HubTableZone, 'table'> | null = null;
  private pointerX = 0;
  private pointerY = 0;
  private active = false;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly coarseDevice =
    typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onClickBound: (e: MouseEvent) => void;
  private readonly onPointerLeaveBound: () => void;
  private readonly loopBound: (t: number) => void;

  public static isSupported(): boolean {
    return isWebGLHardwareSupported();
  }

  constructor(container: HTMLElement, callbacks: HubTableCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: !this.coarseDevice,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x070609, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.coarseDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

    const el = this.renderer.domElement;
    el.className = 'hub-table-canvas';
    el.setAttribute('aria-hidden', 'true');
    container.appendChild(el);

    this.scene = new THREE.Scene();
    // Usar THREE.Fog lineal en la Mesa 3D para que el parche FOG_EXP2 de la catedral nunca anule su niebla
    this.scene.fog = new THREE.Fog(0x09080c, 4.2, 13.5);
    this.envRt = createCathedralEnvironment(this.renderer);
    this.scene.environment = this.envRt.texture;

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 30);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    // Post-procesado: RenderPass + UnrealBloomPass calibrado + Etalonaje Gótico + OutputPass
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.38, 0.58, 0.72);
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(HubTableGradeShader);
    this.composer.addPass(this.gradePass);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Sets PBR procedurales
    this.woodPbr = createOakWoodPBR();
    this.mapPbr = createParchmentMapPBR();
    this.stonePbr = createCarvedStonePBR();
    this.steelPbr = createForgedSteelPBR();
    this.grimoireTex = createGrimoirePageTexture();
    this.glowTex = createGlowTexture();
    this.shadowTex = createContactShadowTexture();
    this.disposables.push(
      this.woodPbr,
      this.mapPbr,
      this.stonePbr,
      this.steelPbr,
      this.grimoireTex,
      this.glowTex,
      this.shadowTex,
      this.envRt
    );
    this.loopBound = (t: number) => this.loop(t);

    // Iluminación gótica de cámara de guerra (contraste claroscuro luna fría vs. velas/chimenea cálidas)
    const hemi = new THREE.HemisphereLight(0x6e85b0, 0x1a100a, 0.42);
    this.scene.add(hemi);

    const moonKey = new THREE.DirectionalLight(0xaec4eb, 0.92);
    moonKey.position.set(2.2, 5.4, -3.4);
    moonKey.castShadow = true;
    moonKey.shadow.mapSize.set(2048, 2048);
    moonKey.shadow.camera.near = 1.0;
    moonKey.shadow.camera.far = 13.5;
    moonKey.shadow.camera.left = -3.6;
    moonKey.shadow.camera.right = 3.6;
    moonKey.shadow.camera.top = 2.6;
    moonKey.shadow.camera.bottom = -2.6;
    moonKey.shadow.bias = -0.0008;
    moonKey.shadow.normalBias = 0.015;
    this.moonKey = moonKey;
    this.scene.add(moonKey);

    // Chimenea medieval cálida a la izquierda
    this.hearthLight = new THREE.PointLight(0xff6e26, 7.2, 11.5, 1.45);
    this.hearthLight.position.set(-3.6, 1.45, -2.55);
    this.scene.add(this.hearthLight);

    // Luz cenital reactiva al arquetipo activo
    this.heroAccentLight = new THREE.PointLight(HERO_ACCENT_HEX.none, 2.4, 7.5, 1.55);
    this.heroAccentLight.position.set(0, 2.25, 0.25);
    this.scene.add(this.heroAccentLight);

    this.buildRoom();
    this.buildTable();
    this.buildArchetypesZone();
    this.buildSanctuaryZone();
    this.buildSettingsZone();
    this.buildCandles();

    // Motas de polvo dorado y brasas flotantes con shader GLSL bokeh suave
    const count = 64;
    const posArr = new Float32Array(count * 3);
    const phaseArr = new Float32Array(count);
    const sizeArr = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 6.4;
      posArr[i * 3 + 1] = 0.15 + Math.random() * 2.1;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
      phaseArr[i] = Math.random() * 10.0;
      sizeArr[i] = 1.2 + Math.random() * 2.4;
    }
    const dustGeo = this.track(new THREE.BufferGeometry());
    dustGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(phaseArr, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizeArr, 1));
    this.dustMat = this.track(createEmberDustMaterial());
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onClickBound = (e) => this.handleClick(e);
    this.onPointerLeaveBound = () => {
      this.hoveredZone = null;
      this.renderer.domElement.style.cursor = 'default';
    };
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver((entries) => {
        const cr = entries[0]?.contentRect;
        if (cr) this.syncViewportSize(cr.width, cr.height);
      });
      this.resizeObserver.observe(this.container);
    }
    const initRect = this.container.getBoundingClientRect();
    this.syncViewportSize(initRect.width, initRect.height);

    el.addEventListener('pointermove', this.onPointerMoveBound);
    el.addEventListener('click', this.onClickBound);
    el.addEventListener('pointerleave', this.onPointerLeaveBound);
  }

  private track<T extends { dispose: () => void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  /** Agrega una sombra de contacto suave bajo cada objeto apoyado en la mesa */
  private addContactShadow(parent: THREE.Object3D, x: number, z: number, rx: number, rz = rx, opacity = 0.58): void {
    const mat = this.track(
      new THREE.MeshBasicMaterial({
        map: this.shadowTex,
        transparent: true,
        opacity,
        depthWrite: false,
      })
    );
    const mesh = new THREE.Mesh(this.track(new THREE.PlaneGeometry(rx * 2, rz * 2)), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.019, z);
    parent.add(mesh);
  }

  private buildRoom(): void {
    const stoneMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x26252f,
        map: this.stonePbr.map,
        normalMap: this.stonePbr.normalMap,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: this.stonePbr.roughnessMap,
        roughness: 0.92,
        metalness: 0.06,
      })
    );
    const floorMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x181519,
        map: this.stonePbr.map,
        normalMap: this.stonePbr.normalMap,
        roughness: 0.88,
        metalness: 0.06,
      })
    );

    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(18, 14)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.35;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(this.track(new THREE.PlaneGeometry(16, 8)), stoneMat);
    backWall.position.set(0, 2.2, -3.45);
    this.scene.add(backWall);

    // Columnas góticas acanaladas con arcos ojivales al fondo
    const colGeo = this.track(new THREE.CylinderGeometry(0.28, 0.34, 6.2, 8));
    const capGeo = this.track(new THREE.CylinderGeometry(0.42, 0.3, 0.28, 8));
    for (const x of [-4.6, -1.75, 1.75, 4.6]) {
      const col = new THREE.Mesh(colGeo, stoneMat);
      col.position.set(x, 1.6, -3.15);
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.set(x, 3.2, -3.15);
      this.scene.add(col, cap);
    }

    // Chimenea medieval esculpida al fondo izquierdo con brasas vivas y halo volumétrico
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(-3.25, 0.1, -3.18);
    const pillarGeo = this.track(new THREE.BoxGeometry(0.32, 1.4, 0.46));
    const leftPillar = new THREE.Mesh(pillarGeo, stoneMat);
    leftPillar.position.set(-0.72, 0.45, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, stoneMat);
    rightPillar.position.set(0.72, 0.45, 0);
    const mantel = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.98, 0.26, 0.58)), stoneMat);
    mantel.position.set(0, 1.22, 0.04);

    const logMat = this.track(new THREE.MeshStandardMaterial({ color: 0x22130b, roughness: 0.96 }));
    const log1 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.065, 0.075, 0.78, 8)), logMat);
    log1.rotation.z = Math.PI / 2 - 0.14;
    log1.position.set(0, -0.02, 0.04);
    const log2 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.055, 0.065, 0.66, 8)), logMat);
    log2.rotation.z = Math.PI / 2 + 0.2;
    log2.position.set(0.06, 0.04, 0.02);

    const emberMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xff5e1a,
        emissive: 0xff4c12,
        emissiveIntensity: 2.4,
        roughness: 0.75,
      })
    );
    const embers = new THREE.Mesh(this.track(new THREE.DodecahedronGeometry(0.24, 1)), emberMat);
    embers.scale.set(1.85, 0.42, 0.85);
    embers.position.set(0, -0.04, 0.03);

    const haloMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xff6e24,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.hearthHalo = new THREE.Sprite(haloMat);
    this.hearthHalo.scale.set(2.4, 1.6, 1);
    this.hearthHalo.position.set(0, 0.25, 0.12);

    hearthGroup.add(leftPillar, rightPillar, mantel, log1, log2, embers, this.hearthHalo);
    this.scene.add(hearthGroup);
  }

  private buildTable(): void {
    const woodMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.woodPbr.map,
        normalMap: this.woodPbr.normalMap,
        normalScale: new THREE.Vector2(1.35, 1.35),
        roughnessMap: this.woodPbr.roughnessMap,
        roughness: 0.95,
        metalness: 0.05,
      })
    );
    const ironMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x565966,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughnessMap: this.steelPbr.roughnessMap,
        roughness: 0.52,
        metalness: 0.78,
      })
    );

    // Tablero principal de roble medieval con moldura perimetral biselada
    const tableTop = new THREE.Mesh(this.track(new THREE.BoxGeometry(5.65, 0.18, 3.15)), woodMat);
    tableTop.position.set(0, -0.09, 0);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.scene.add(tableTop);

    const apron = new THREE.Mesh(this.track(new THREE.BoxGeometry(5.32, 0.16, 2.84)), woodMat);
    apron.position.set(0, -0.24, 0);
    this.scene.add(apron);

    // Patas robustas
    const legGeo = this.track(new THREE.BoxGeometry(0.24, 1.35, 0.24));
    for (const [lx, lz] of [
      [-2.45, -1.25],
      [2.45, -1.25],
      [-2.45, 1.25],
      [2.45, 1.25],
    ]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, -0.78, lz);
      this.scene.add(leg);
    }

    // Herrajes forjados con remaches en las 4 esquinas
    const bracketGeo = this.track(new THREE.BoxGeometry(0.32, 0.2, 0.32));
    const studGeo = this.track(new THREE.SphereGeometry(0.022, 8, 6));
    for (const [bx, bz] of [
      [-2.7, -1.45],
      [2.7, -1.45],
      [-2.7, 1.45],
      [2.7, 1.45],
    ]) {
      const b = new THREE.Mesh(bracketGeo, ironMat);
      b.position.set(bx, -0.085, bz);
      this.scene.add(b);
      const stud = new THREE.Mesh(studGeo, ironMat);
      stud.position.set(bx * 0.96, 0.015, bz * 0.96);
      this.scene.add(stud);
    }

    // Mapa de pergamino con ondulación orgánica sutil y esquinas levemente curvadas (no calcomanía plana)
    const mapGeo = this.track(new THREE.PlaneGeometry(3.88, 2.28, 28, 18));
    const mPos = mapGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < mPos.count; i++) {
      const x = mPos.getX(i);
      const y = mPos.getY(i);
      const nx = x / 1.94;
      const ny = y / 1.14;
      const edgeCurl = Math.pow(Math.max(0, Math.hypot(nx, ny) - 0.85), 2) * 0.055;
      const ripple = Math.sin(x * 2.4 + y * 1.9) * 0.0055 + Math.cos(x * 4.1 - y * 2.6) * 0.003;
      mPos.setZ(i, edgeCurl + ripple);
    }
    mapGeo.computeVertexNormals();

    const mapMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.mapPbr.map,
        normalMap: this.mapPbr.normalMap,
        normalScale: new THREE.Vector2(0.75, 0.75),
        roughnessMap: this.mapPbr.roughnessMap,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const mapMesh = new THREE.Mesh(mapGeo, mapMat);
    mapMesh.rotation.x = -Math.PI / 2;
    mapMesh.rotation.z = -0.022;
    mapMesh.position.set(-0.06, 0.015, 0.02);
    mapMesh.receiveShadow = true;
    this.scene.add(mapMesh);

    // Rollo de pergamino hueco con cincha de cuero en el borde derecho
    const rollMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xc2a97e,
        normalMap: this.mapPbr.normalMap,
        roughness: 0.88,
        metalness: 0.02,
        side: THREE.DoubleSide,
      })
    );
    const roll = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.082, 0.088, 2.34, 20, 1, true)), rollMat);
    roll.rotation.x = Math.PI / 2;
    roll.rotation.z = 0.035;
    roll.position.set(1.88, 0.085, -0.01);
    roll.castShadow = true;
    roll.receiveShadow = true;
    this.scene.add(roll);
    this.addContactShadow(this.scene, 1.88, -0.01, 0.2, 1.22, 0.42);
  }

  private addZoneHitboxAndSigil(
    zone: Exclude<HubTableZone, 'table'>,
    x: number,
    z: number,
    radius: number,
    colorHex: number
  ): void {
    const sigilMat = this.track(createZoneSigilMaterial(colorHex));
    const sigil = new THREE.Mesh(this.track(new THREE.PlaneGeometry(radius * 1.9, radius * 1.9)), sigilMat);
    sigil.rotation.x = -Math.PI / 2;
    sigil.position.set(x, 0.024, z);
    this.scene.add(sigil);
    this.zoneSigils.set(zone, sigilMat);

    const hitGeo = this.track(new THREE.CylinderGeometry(radius, radius, 0.78, 16));
    const hitMat = this.track(new THREE.MeshBasicMaterial({ visible: false }));
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.set(x, 0.32, z);
    hit.userData.hubZone = zone;
    this.scene.add(hit);
    this.interactiveMeshes.push(hit);

    this.zoneAnchors.set(zone, new THREE.Vector3(x, 0.64, z));
  }

  private buildArchetypesZone(): void {
    const gx = -1.42;
    const gz = 0.14;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    const bronzeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xc49a52,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughness: 0.32,
        metalness: 0.76,
      })
    );
    const steelMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x8b93a4,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughness: 0.34,
        metalness: 0.76,
      })
    );
    const leatherMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x381d13,
        normalMap: this.woodPbr.normalMap,
        roughness: 0.84,
        metalness: 0.06,
      })
    );
    const pageMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.grimoireTex,
        normalMap: this.mapPbr.normalMap,
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    const silkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x8f1e24, roughness: 0.78 }));

    // 1. GRIMORIO ABIERTO CURVADO CON PÁGINAS ILUMINADAS Y CINTA CARMESÍ
    const bookGrp = new THREE.Group();
    bookGrp.position.set(-0.26, 0.015, 0.34);
    bookGrp.rotation.y = 0.24;
    const cover = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.78, 0.036, 0.56)), leatherMat);
    cover.castShadow = true;
    cover.receiveShadow = true;
    bookGrp.add(cover);

    // Esquinas metálicas de bronce en la tapa
    for (const [cx, cz] of [
      [-0.36, -0.25],
      [0.36, -0.25],
      [-0.36, 0.25],
      [0.36, 0.25],
    ]) {
      const clasp = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.065, 0.044, 0.065)), bronzeMat);
      clasp.position.set(cx, 0.004, cz);
      bookGrp.add(clasp);
    }

    // Hoja abierta arqueada con texto iluminado
    const pageGeo = this.track(new THREE.PlaneGeometry(0.72, 0.5, 24, 4));
    const pPos = pageGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const arch = Math.sin((Math.abs(px) / 0.36) * Math.PI) * 0.042;
      pPos.setZ(i, arch);
    }
    pageGeo.computeVertexNormals();
    const pages = new THREE.Mesh(pageGeo, pageMat);
    pages.rotation.x = -Math.PI / 2;
    pages.position.y = 0.032;
    pages.castShadow = true;
    pages.receiveShadow = true;
    bookGrp.add(pages);

    // Cinta separadora de seda carmesí
    const ribbon = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.032, 0.008, 0.64)), silkMat);
    ribbon.position.set(0.02, 0.03, 0.08);
    ribbon.rotation.y = 0.14;
    bookGrp.add(ribbon);
    group.add(bookGrp);
    this.addContactShadow(group, -0.26, 0.34, 0.46, 0.34, 0.52);

    // 2. BUSTO DE YELMO GÓTICO ESCULPIDO SOBRE PEDESTAL TORNEADO
    const helmGrp = new THREE.Group();
    helmGrp.position.set(0.14, 0.01, -0.14);
    const pedPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.21, 0.0),
      new THREE.Vector2(0.19, 0.035),
      new THREE.Vector2(0.13, 0.06),
      new THREE.Vector2(0.15, 0.095),
      new THREE.Vector2(0.0, 0.095),
    ];
    const pedestal = new THREE.Mesh(this.track(new THREE.LatheGeometry(pedPts, 24)), bronzeMat);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;

    const helmPts = [
      new THREE.Vector2(0.0, 0.09),
      new THREE.Vector2(0.14, 0.1),
      new THREE.Vector2(0.155, 0.19),
      new THREE.Vector2(0.135, 0.31),
      new THREE.Vector2(0.085, 0.38),
      new THREE.Vector2(0.0, 0.41),
    ];
    const helmDome = new THREE.Mesh(this.track(new THREE.LatheGeometry(helmPts, 20)), steelMat);
    helmDome.castShadow = true;
    const visorBand = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.142, 0.014, 8, 24)), bronzeMat);
    visorBand.rotation.x = Math.PI / 2;
    visorBand.position.y = 0.22;
    const crestShape = new THREE.Shape();
    crestShape.moveTo(0, 0);
    crestShape.quadraticCurveTo(0.14, 0.06, 0.12, 0.18);
    crestShape.quadraticCurveTo(0.04, 0.22, -0.09, 0.15);
    crestShape.closePath();
    const crestGeo = this.track(
      new THREE.ExtrudeGeometry(crestShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005 })
    );
    crestGeo.translate(0, 0, -0.011);
    const crest = new THREE.Mesh(crestGeo, bronzeMat);
    crest.rotation.y = Math.PI / 2;
    crest.position.set(0, 0.29, -0.02);
    crest.castShadow = true;
    helmGrp.add(pedestal, helmDome, visorBand, crest);
    group.add(helmGrp);
    this.addContactShadow(group, 0.14, -0.14, 0.27, 0.27, 0.56);

    // 3. FICHAS TÁCTICAS TORNEADAS DE BRONCE (LatheGeometry estilo peones de guerra)
    const pawnPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.072, 0),
      new THREE.Vector2(0.064, 0.025),
      new THREE.Vector2(0.036, 0.055),
      new THREE.Vector2(0.028, 0.12),
      new THREE.Vector2(0.046, 0.145),
      new THREE.Vector2(0.042, 0.18),
      new THREE.Vector2(0, 0.2),
    ];
    const pawnGeo = this.track(new THREE.LatheGeometry(pawnPts, 18));
    for (const [px, pz] of [
      [-0.22, -0.25],
      [0.36, 0.18],
    ]) {
      const pawn = new THREE.Mesh(pawnGeo, bronzeMat);
      pawn.position.set(px, 0.01, pz);
      pawn.castShadow = true;
      group.add(pawn);
      this.addContactShadow(group, px, pz, 0.1, 0.1, 0.48);
    }

    this.scene.add(group);
    this.addZoneHitboxAndSigil('expedition', gx, gz, 0.68, 0xd9a44c);
  }

  private buildSanctuaryZone(): void {
    const gx = 0.1;
    const gz = -0.32;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    // Vidrio soplado físico realista para los frascos alquímicos
    const glassMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.02,
        transmission: 0.78,
        ior: 1.5,
        thickness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.92,
      })
    );
    const crimsonLiquidMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xc21e28,
        emissive: 0x8a0d16,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.08,
      })
    );
    const jadeLiquidMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x35c29f,
        emissive: 0x167860,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.08,
      })
    );
    const corkMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x7d5838, normalMap: this.woodPbr.normalMap, roughness: 0.92 })
    );
    const brassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xc49a52, map: this.steelPbr.map, roughness: 0.3, metalness: 0.78 })
    );
    const stoneAltarMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x4b4855,
        map: this.stonePbr.map,
        normalMap: this.stonePbr.normalMap,
        roughness: 0.84,
        metalness: 0.14,
      })
    );

    const buildFlask = (x: number, z: number, scale: number, liquidMat: THREE.Material) => {
      const f = new THREE.Group();
      f.position.set(x, 0.01, z);
      f.scale.setScalar(scale);

      const glassPts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.11, 0.0),
        new THREE.Vector2(0.165, 0.08),
        new THREE.Vector2(0.155, 0.19),
        new THREE.Vector2(0.055, 0.28),
        new THREE.Vector2(0.048, 0.36),
        new THREE.Vector2(0.068, 0.38),
      ];
      const bottle = new THREE.Mesh(this.track(new THREE.LatheGeometry(glassPts, 24)), glassMat);
      bottle.castShadow = true;

      const liquid = new THREE.Mesh(
        this.track(new THREE.SphereGeometry(0.132, 18, 14, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72)),
        liquidMat
      );
      liquid.position.y = 0.135;

      const collar = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.054, 0.01, 8, 16)), brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.31;

      const cork = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.048, 0.038, 0.07, 12)), corkMat);
      cork.position.y = 0.39;

      f.add(liquid, bottle, collar, cork);
      group.add(f);
      this.addContactShadow(group, x, z, 0.2 * scale, 0.2 * scale, 0.54);
    };

    buildFlask(-0.34, 0.08, 1.0, crimsonLiquidMat);
    buildFlask(-0.08, -0.18, 0.84, jadeLiquidMat);

    // Relicario gótico de piedra tallada con chapitel de bronce y cristal solar flotante
    const shrineGrp = new THREE.Group();
    shrineGrp.position.set(0.24, 0.01, 0.02);
    const plinth = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.38, 0.08, 0.34)), stoneAltarMat);
    plinth.position.y = 0.04;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    const step2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.28, 0.08, 0.26)), stoneAltarMat);
    step2.position.y = 0.12;
    step2.castShadow = true;
    const pillarGeo = this.track(new THREE.CylinderGeometry(0.024, 0.028, 0.24, 8));
    for (const [px, pz] of [
      [-0.09, -0.08],
      [0.09, -0.08],
      [-0.09, 0.08],
      [0.09, 0.08],
    ]) {
      const p = new THREE.Mesh(pillarGeo, stoneAltarMat);
      p.position.set(px, 0.28, pz);
      p.castShadow = true;
      shrineGrp.add(p);
    }
    const roof = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.18, 0.16, 4)), stoneAltarMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.48;
    roof.castShadow = true;
    const finial = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.022, 0.12, 6)), brassMat);
    finial.position.y = 0.6;

    const crystalMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: 0xf5a638,
        emissiveIntensity: 2.2,
        roughness: 0.12,
        metalness: 0.2,
      })
    );
    this.sanctuaryCrystal = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.062, 0)), crystalMat);
    this.sanctuaryCrystal.position.y = 0.28;
    shrineGrp.add(plinth, step2, roof, finial, this.sanctuaryCrystal);
    group.add(shrineGrp);
    this.addContactShadow(group, 0.24, 0.02, 0.28, 0.25, 0.58);

    // Monedas de oro góticas biseladas
    const coinGeo = this.track(createGothicCoinGeometry());
    for (let i = 0; i < 7; i++) {
      const coin = new THREE.Mesh(coinGeo, brassMat);
      coin.rotation.x = Math.PI / 2;
      coin.scale.setScalar(0.26);
      coin.position.set(-0.16 + (i % 3) * 0.085, 0.015 + Math.floor(i / 3) * 0.017, 0.24 + (i % 2) * 0.065);
      coin.castShadow = true;
      group.add(coin);
    }

    this.scene.add(group);
    this.addZoneHitboxAndSigil('sanctuary', gx, gz, 0.66, 0x45b596);
  }

  private buildSettingsZone(): void {
    const gx = 1.56;
    const gz = 0.16;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    const brassMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xd0a458,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughness: 0.26,
        metalness: 0.82,
      })
    );
    const steelMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xa4acb8,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughness: 0.26,
        metalness: 0.82,
      })
    );
    const waxMat = this.track(new THREE.MeshStandardMaterial({ color: 0x9c1b22, roughness: 0.42, metalness: 0.06 }));
    const scrollMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xd4be95, normalMap: this.mapPbr.normalMap, roughness: 0.88 })
    );
    const leatherMat = this.track(new THREE.MeshStandardMaterial({ color: 0x361e12, roughness: 0.86 }));

    // 1. ASTROLABIO ARMILAR DE 3 EJES CON PEDESTAL TORNEADO Y SOL CENTRAL
    const astroPedPts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.19, 0),
      new THREE.Vector2(0.17, 0.03),
      new THREE.Vector2(0.06, 0.055),
      new THREE.Vector2(0.045, 0.11),
      new THREE.Vector2(0.085, 0.13),
      new THREE.Vector2(0, 0.13),
    ];
    const astroBase = new THREE.Mesh(this.track(new THREE.LatheGeometry(astroPedPts, 24)), brassMat);
    astroBase.position.set(-0.08, 0.01, 0.05);
    astroBase.castShadow = true;
    group.add(astroBase);

    const outerRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.23, 0.017, 12, 36)), brassMat);
    outerRing.position.set(-0.08, 0.34, 0.05);
    outerRing.castShadow = true;
    const midRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.175, 0.013, 10, 32)), brassMat);
    midRing.position.set(-0.08, 0.34, 0.05);
    midRing.rotation.x = Math.PI / 3;
    const innerRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.115, 0.01, 10, 28)), brassMat);
    innerRing.position.set(-0.08, 0.34, 0.05);
    innerRing.rotation.y = Math.PI / 4;
    const sunCore = new THREE.Mesh(
      this.track(new THREE.SphereGeometry(0.042, 16, 14)),
      this.track(new THREE.MeshStandardMaterial({ color: 0xffe29a, emissive: 0xd9922b, emissiveIntensity: 1.5, roughness: 0.2 }))
    );
    sunCore.position.set(-0.08, 0.34, 0.05);
    group.add(outerRing, midRing, innerRing, sunCore);
    this.astrolabeRings.push(outerRing, midRing, innerRing);
    this.addContactShadow(group, -0.08, 0.05, 0.26, 0.26, 0.54);

    // 2. PERGAMINO ATADO CON SELLO DE LACRE CARMESÍ EN RELIEVE
    const s1 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.046, 0.048, 0.46, 16)), scrollMat);
    s1.rotation.z = Math.PI / 2;
    s1.rotation.y = -0.35;
    s1.position.set(0.26, 0.052, 0.28);
    s1.castShadow = true;
    const tie = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.049, 0.008, 6, 16)), leatherMat);
    tie.rotation.y = Math.PI / 2 - 0.35;
    tie.position.set(0.26, 0.052, 0.28);
    const seal = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.052, 0.058, 0.022, 16)), waxMat);
    seal.position.set(0.26, 0.1, 0.28);
    group.add(s1, tie, seal);
    this.addContactShadow(group, 0.26, 0.28, 0.26, 0.12, 0.44);

    // 3. DAGA MEDIEVAL BISELADA CLAVADA EN LA MADERA
    const daggerGrp = new THREE.Group();
    daggerGrp.position.set(0.28, 0.01, -0.26);
    daggerGrp.rotation.z = -0.15;
    const blade = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.032, 0.29, 4)), steelMat);
    blade.rotation.x = Math.PI;
    blade.scale.set(1.0, 1.0, 0.38);
    blade.position.y = 0.13;
    blade.castShadow = true;
    const guard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, 0.026, 0.032)), brassMat);
    guard.position.y = 0.28;
    const grip = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.021, 0.024, 0.16, 10)), leatherMat);
    grip.position.y = 0.37;
    const pommel = new THREE.Mesh(this.track(new THREE.OctahedronGeometry(0.034, 0)), brassMat);
    pommel.position.y = 0.47;
    daggerGrp.add(blade, guard, grip, pommel);
    group.add(daggerGrp);

    this.scene.add(group);
    this.addZoneHitboxAndSigil('settings', gx, gz, 0.64, 0xc89b54);
  }

  private buildCandles(): void {
    const holderMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3b3842,
        map: this.steelPbr.map,
        normalMap: this.steelPbr.normalMap,
        roughness: 0.45,
        metalness: 0.72,
      })
    );
    const wickMat = this.track(new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.95 }));

    const spots: Array<[number, number, number, number]> = [
      [-2.35, -0.82, 0.44, 2.8],
      [-2.18, 0.68, 0.3, 1.9],
      [2.12, -0.88, 0.4, 2.7],
      [2.32, 0.52, 0.32, 2.1],
    ];

    spots.forEach(([x, z, h, intensity], idx) => {
      // Candelero de hierro forjado torneado
      const holderPts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.15, 0),
        new THREE.Vector2(0.13, 0.024),
        new THREE.Vector2(0.085, 0.035),
        new THREE.Vector2(0.095, 0.05),
        new THREE.Vector2(0.068, 0.045),
      ];
      const saucer = new THREE.Mesh(this.track(new THREE.LatheGeometry(holderPts, 20)), holderMat);
      saucer.position.set(x, 0.005, z);
      saucer.castShadow = true;
      saucer.receiveShadow = true;
      this.scene.add(saucer);
      this.addContactShadow(this.scene, x, z, 0.2, 0.2, 0.56);

      // Cera translúcida con resplandor ámbar cálido en el extremo superior (efecto subsurface scattering)
      const waxMat = this.track(
        new THREE.MeshPhysicalMaterial({
          color: 0xe6d4b0,
          emissive: 0xff8c2e,
          emissiveIntensity: 0.22,
          roughness: 0.52,
          metalness: 0.0,
          sheen: 0.45,
          sheenColor: new THREE.Color(0xffcfa0),
        })
      );
      const wax = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.052, 0.062, h, 16)), waxMat);
      wax.position.set(x, 0.035 + h * 0.5, z);
      wax.castShadow = true;
      wax.receiveShadow = true;

      // Gotas de cera derretida escurriendo por el borde
      for (let d = 0; d < 3; d++) {
        const ang = idx * 1.4 + d * 2.1;
        const dripLen = 0.06 + (d % 2) * 0.055;
        const drip = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.011, dripLen, 4, 8)), waxMat);
        drip.position.set(x + Math.cos(ang) * 0.053, 0.035 + h - dripLen * 0.65, z + Math.sin(ang) * 0.053);
        this.scene.add(drip);
      }

      // Mecha carbonizada
      const wick = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.004, 0.005, 0.03, 6)), wickMat);
      wick.position.set(x, 0.045 + h, z);

      // Llama volumétrica con shader GLSL animado
      const flameMat = this.track(createCandleFlameMaterial(idx * 2.1));
      const flameGeo = this.track(new THREE.ConeGeometry(0.028, 0.11, 12, 6));
      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(x, 0.095 + h, z);

      // Halo suave aditivo alrededor de la llama
      const haloMat = this.track(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xff9e3d,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(0.42, 0.42, 1);
      halo.position.set(x, 0.095 + h, z);

      const light = new THREE.PointLight(0xffa64a, intensity, 5.6, 1.7);
      light.position.set(x, 0.2 + h, z);

      this.scene.add(wax, wick, flame, halo, light);
      this.candles.push({ flame, flameMat, halo, light, baseIntensity: intensity, phase: idx * 1.9 });
    });
  }

  public setZone(zone: HubTableZone): void {
    this.activeZone = zone;
    const preset = CAMERA_PRESETS[zone];
    this.targetPos.copy(preset.pos);
    this.targetLook.copy(preset.look);
    if (this.reducedMotion) {
      this.currentPos.copy(preset.pos);
      this.currentLook.copy(preset.look);
    }
  }

  public setHeroAccent(charId: CharacterId | null): void {
    this.accentColorTarget.setHex(HERO_ACCENT_HEX[charId ?? 'none']);
  }

  public setActive(active: boolean): void {
    this.active = active;
    this.renderer.domElement.style.display = active ? 'block' : 'none';
    if (active && this.rafId === null) {
      const r = this.container.getBoundingClientRect();
      this.syncViewportSize(r.width, r.height);
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame(this.loopBound);
    } else if (!active && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private raycastZone(clientX: number, clientY: number): Exclude<HubTableZone, 'table'> | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
    if (hits.length > 0) {
      return (hits[0].object.userData.hubZone as Exclude<HubTableZone, 'table'>) ?? null;
    }
    return null;
  }

  private handlePointerMove(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.pointerX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    }
    if (this.activeZone !== 'table') {
      this.hoveredZone = null;
      this.renderer.domElement.style.cursor = 'default';
      return;
    }
    const hit = this.raycastZone(e.clientX, e.clientY);
    this.hoveredZone = hit;
    this.renderer.domElement.style.cursor = hit ? 'pointer' : 'default';
  }

  private handleClick(e: MouseEvent): void {
    if (this.activeZone !== 'table') return;
    const hit = this.raycastZone(e.clientX, e.clientY);
    if (hit) {
      this.callbacks.onSelectZone(hit);
    }
  }

  private syncViewportSize(w: number, h: number): void {
    const iw = Math.floor(w);
    const ih = Math.floor(h);
    if (iw < 10 || ih < 10) return;
    this.viewW = iw;
    this.viewH = ih;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(iw, ih, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(iw, ih);
    this.bloomPass.setSize(iw, ih);
    this.dustMat.uniforms.uPixelRatio.value = dpr;
    this.camera.aspect = iw / ih;
    this.camera.updateProjectionMatrix();
  }

  private loop(now: number): void {
    if (!this.active) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(this.loopBound);

    const dt = Math.max(0, Math.min(0.05, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.viewW < 10 || this.viewH < 10) {
      const rect = this.container.getBoundingClientRect();
      this.syncViewportSize(rect.width, rect.height);
      if (this.viewW < 10 || this.viewH < 10) return;
    }
    const w = this.viewW;
    const h = this.viewH;

    const lerpAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-5.4 * dt);
    this.currentPos.lerp(this.targetPos, lerpAlpha);
    this.currentLook.lerp(this.targetLook, lerpAlpha);

    if (!this.reducedMotion && this.activeZone === 'table') {
      this.parallaxOffset.set(this.pointerX * 0.16, -this.pointerY * 0.08, 0);
    } else {
      this.parallaxOffset.set(0, 0, 0);
    }

    this.camera.position.copy(this.currentPos).add(this.parallaxOffset);
    this.camera.lookAt(this.currentLook);

    this.heroAccentLight.color.lerp(this.accentColorTarget, Math.min(1, dt * 4));

    if (!this.reducedMotion) {
      const t = this.elapsed;
      this.dustMat.uniforms.uTime.value = t;
      const hearthFlick = Math.sin(t * 7.1) * 0.55 + Math.cos(t * 11.3) * 0.3;
      this.hearthLight.intensity = 7.0 + hearthFlick;
      if (this.hearthHalo) {
        (this.hearthHalo.material as THREE.SpriteMaterial).opacity = 0.46 + hearthFlick * 0.06;
      }

      for (const c of this.candles) {
        const flick = Math.sin(t * 9.5 + c.phase) * 0.13 + Math.cos(t * 14.2 + c.phase * 1.7) * 0.08;
        c.light.intensity = c.baseIntensity * (1 + flick);
        c.flameMat.uniforms.uTime.value = t;
        const hs = 0.4 + flick * 0.08;
        c.halo.scale.set(hs, hs, 1);
      }

      if (this.astrolabeRings.length === 3) {
        this.astrolabeRings[0].rotation.y += dt * 0.26;
        this.astrolabeRings[1].rotation.z -= dt * 0.4;
        this.astrolabeRings[2].rotation.x += dt * 0.55;
      }

      if (this.sanctuaryCrystal) {
        this.sanctuaryCrystal.rotation.y = t * 1.25;
        this.sanctuaryCrystal.position.y = 0.28 + Math.sin(t * 2.8) * 0.018;
      }
    }

    for (let i = 0; i < HUB_ZONES.length; i++) {
      const zone = HUB_ZONES[i];
      const mat = this.zoneSigils.get(zone);
      if (!mat) continue;
      mat.uniforms.uTime.value = this.elapsed;
      const isHighlight = this.hoveredZone === zone || this.activeZone === zone;
      const targetIntensity =
        this.activeZone === 'table' ? (isHighlight ? 0.92 : 0.36) : this.activeZone === zone ? 0.72 : 0.08;
      mat.uniforms.uIntensity.value += (targetIntensity - mat.uniforms.uIntensity.value) * Math.min(1, dt * 8);
    }

    if (!this.coarseDevice && (this.graphicsSettings.bloom || this.graphicsSettings.colorGrading)) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.callbacks.onProjectAnchors) {
      for (let i = 0; i < HUB_ZONES.length; i++) {
        const z = HUB_ZONES[i];
        const anchor = this.zoneAnchors.get(z);
        if (!anchor) continue;
        this.projVec.copy(anchor).project(this.camera);
        const out = this.projectedOut[z];
        out.visible = this.projVec.z < 1 && this.activeZone === 'table';
        const rawX = (this.projVec.x * 0.5 + 0.5) * w;
        const rawY = (-this.projVec.y * 0.5 + 0.5) * h;
        out.x = Math.max(96, Math.min(w - 96, rawX));
        out.y = Math.max(92, Math.min(h - 135, rawY));
      }
      this.callbacks.onProjectAnchors(this.projectedOut);
    }
  }

  /** Sincroniza en vivo los ajustes gráficos del Códice de Calibración sobre la Mesa 3D */
  public setGraphicsSettings(settings: GraphicsSettings): void {
    this.graphicsSettings = { ...settings };
    const tier = settings.baseTier;
    const shadowSize = this.coarseDevice ? 512 : tier === 'high' ? 2048 : 1024;
    if (this.moonKey.shadow.mapSize.x !== shadowSize) {
      this.moonKey.shadow.mapSize.set(shadowSize, shadowSize);
      if (this.moonKey.shadow.map) {
        this.moonKey.shadow.map.dispose();
        this.moonKey.shadow.map = null;
      }
    }
    this.renderer.shadowMap.enabled = settings.shadows;
    this.moonKey.castShadow = settings.shadows;

    this.bloomPass.enabled = settings.bloom && !this.coarseDevice;
    this.bloomPass.strength = tier === 'high' ? 0.38 : 0.24;
    this.gradePass.enabled = settings.colorGrading && !this.coarseDevice;
    this.dustPoints.visible = settings.volumetricFog && !this.coarseDevice;

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = settings.volumetricFog ? 4.2 : 5.6;
      this.scene.fog.far = settings.volumetricFog ? 13.5 : 18.5;
    }

    // 2, 3 y 7: Mapas PBR (normales) y barniz transparente selectivo en frascos de vidrio (solo en Altos)
    const pbrScale = tier === 'low' ? 0 : tier === 'medium' ? 0.75 : 1.1;
    const useClearcoat = tier === 'high';
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshPhysicalMaterial && m.transmission > 0.1) {
          m.clearcoat = useClearcoat ? 0.95 : 0;
          m.needsUpdate = true;
        }
        if (m instanceof THREE.MeshStandardMaterial && m.normalMap) {
          m.normalScale.set(pbrScale, pbrScale);
        }
      }
    });

    this.maxDpr = this.coarseDevice
      ? 1.15
      : !settings.highDensityMesh
        ? 1
        : tier === 'high'
          ? 2
          : tier === 'medium'
            ? 1.5
            : 1;
    this.syncViewportSize(this.viewW, this.viewH);
  }

  public dispose(): void {
    this.setActive(false);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMoveBound);
    el.removeEventListener('click', this.onClickBound);
    el.removeEventListener('pointerleave', this.onPointerLeaveBound);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.moonKey.shadow.map?.dispose();
    this.moonKey.dispose();
    this.hearthLight.dispose();
    this.heroAccentLight.dispose();
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    el.remove();
  }
}

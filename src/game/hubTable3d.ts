import * as THREE from 'three';
import { createCathedralEnvironment } from './models3d';
import { isWebGLHardwareSupported } from './renderer3d';
import type { CharacterId } from './types';

export type HubTableZone = 'table' | 'expedition' | 'sanctuary' | 'settings';

export interface HubTableCallbacks {
  onSelectZone: (zone: Exclude<HubTableZone, 'table'>) => void;
  onProjectAnchors?: (positions: Record<Exclude<HubTableZone, 'table'>, { x: number; y: number; visible: boolean }>) => void;
}

interface CameraPreset {
  pos: THREE.Vector3;
  look: THREE.Vector3;
}

interface CandleRig {
  flame: THREE.Mesh;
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
};

function createOakWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(0, 0, 512, 512);

  // Tablones horizontales envejecidos
  const planks = 6;
  const plankH = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = 32 + ((i * 17) % 14);
    ctx.fillStyle = `rgb(${tone + 14}, ${tone + 2}, ${tone - 6})`;
    ctx.fillRect(0, y, 512, plankH - 2);

    // Vetas de madera
    for (let g = 0; g < 26; g++) {
      const gy = y + 3 + (g / 26) * (plankH - 6);
      ctx.strokeStyle = g % 2 === 0 ? 'rgba(14, 8, 5, 0.24)' : 'rgba(92, 62, 38, 0.14)';
      ctx.lineWidth = 1 + (g % 2);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + Math.sin(g + i) * 3, 340, gy - Math.cos(g) * 3, 512, gy);
      ctx.stroke();
    }

    // Junta oscura entre tablones
    ctx.fillStyle = '#110a06';
    ctx.fillRect(0, y + plankH - 2, 512, 2.5);
  }

  // Viñeteado sutil en bordes
  const rad = ctx.createRadialGradient(256, 256, 80, 256, 256, 360);
  rad.addColorStop(0, 'rgba(255, 220, 170, 0.06)');
  rad.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.5, 1);
  return tex;
}

function createParchmentMapTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d')!;

  // Base pergamino envejecido
  const grad = ctx.createRadialGradient(512, 320, 60, 512, 320, 560);
  grad.addColorStop(0, '#d8c59e');
  grad.addColorStop(0.68, '#bda479');
  grad.addColorStop(1, '#8c724c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 640);

  // Marco cartográfico doble
  ctx.strokeStyle = 'rgba(56, 38, 22, 0.65)';
  ctx.lineWidth = 5;
  ctx.strokeRect(24, 24, 976, 592);
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 952, 568);

  // Rosa de los vientos / Eclipse central
  ctx.save();
  ctx.translate(512, 315);
  ctx.strokeStyle = 'rgba(72, 46, 24, 0.32)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 165, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, 220, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang) * 230, Math.sin(ang) * 230);
    ctx.stroke();
  }
  ctx.restore();

  // Costas y regiones dibujadas a tinta
  ctx.strokeStyle = 'rgba(46, 31, 18, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(95, 160);
  ctx.bezierCurveTo(210, 95, 360, 125, 470, 108);
  ctx.bezierCurveTo(610, 86, 760, 128, 910, 185);
  ctx.bezierCurveTo(935, 320, 880, 475, 765, 520);
  ctx.bezierCurveTo(605, 565, 420, 510, 270, 535);
  ctx.bezierCurveTo(145, 540, 82, 405, 95, 160);
  ctx.stroke();

  // Ruta punteada de la expedición entre los 3 nodos
  ctx.strokeStyle = 'rgba(138, 34, 34, 0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(220, 365);
  ctx.quadraticCurveTo(380, 250, 525, 255);
  ctx.quadraticCurveTo(680, 265, 795, 365);
  ctx.stroke();
  ctx.setLineDash([]);

  // Sellos / nodos en el mapa
  const nodes = [
    { x: 220, y: 365, r: 18 },
    { x: 525, y: 255, r: 22 },
    { x: 795, y: 365, r: 18 },
  ];
  for (const n of nodes) {
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(143, 36, 38, 0.25)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(64, 34, 22, 0.78)';
    ctx.stroke();
  }

  // Montañas estilizadas
  ctx.strokeStyle = 'rgba(54, 38, 22, 0.55)';
  ctx.lineWidth = 2.5;
  const peaks = [
    [290, 210],
    [325, 198],
    [360, 214],
    [660, 190],
    [700, 178],
    [738, 196],
    [435, 435],
    [475, 422],
  ];
  for (const [px, py] of peaks) {
    ctx.beginPath();
    ctx.moveTo(px - 22, py + 16);
    ctx.lineTo(px, py - 14);
    ctx.lineTo(px + 22, py + 16);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Entorno 3D interactivo de la Mesa de Planeación Medieval del Hub.
 * - Renderiza una mesa de roble envejecido con mapa de pergamino, velas parpadeantes,
 *   frascos alquímicos, altar reliquia, monedas de oro y astrolabio de bronce.
 * - Soporta desplazamiento suave de cámara sobre la mesa hacia cada sección
 *   (Mesa general, Arquetipos, Santuario, Ajustes) y raycasting directo sobre los objetos.
 * - Cero alocaciones por frame y pausa automática al entrar a combate.
 */
export class HubTable3D {
  private readonly container: HTMLElement;
  private readonly callbacks: HubTableCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly envTex: THREE.Texture;

  private readonly woodTex: THREE.CanvasTexture;
  private readonly mapTex: THREE.CanvasTexture;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private readonly candles: CandleRig[] = [];
  private readonly interactiveMeshes: THREE.Object3D[] = [];
  private readonly zoneRings = new Map<Exclude<HubTableZone, 'table'>, THREE.Mesh>();
  private readonly zoneAnchors = new Map<Exclude<HubTableZone, 'table'>, THREE.Vector3>();
  private readonly astrolabeRings: THREE.Mesh[] = [];
  private readonly heroAccentLight: THREE.PointLight;
  private readonly hearthLight: THREE.PointLight;
  private readonly dustPoints: THREE.Points;
  private readonly dustBaseY: Float32Array;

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
  private readonly projectedOut: Record<Exclude<HubTableZone, 'table'>, { x: number; y: number; visible: boolean }> = {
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

  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onClickBound: (e: MouseEvent) => void;
  private readonly onPointerLeaveBound: () => void;

  public static isSupported(): boolean {
    return isWebGLHardwareSupported();
  }

  constructor(container: HTMLElement, callbacks: HubTableCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x09080b, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const el = this.renderer.domElement;
    el.className = 'hub-table-canvas';
    el.setAttribute('aria-hidden', 'true');
    container.appendChild(el);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0b0a0e, 0.085);
    this.envTex = createCathedralEnvironment(this.renderer);
    this.scene.environment = this.envTex;

    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 30);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);

    this.woodTex = createOakWoodTexture();
    this.mapTex = createParchmentMapTexture();
    this.disposables.push(this.woodTex, this.mapTex, this.envTex);

    // Iluminación gótica de cámara de guerra medieval
    const hemi = new THREE.HemisphereLight(0x8fa4c8, 0x1d130d, 0.62);
    this.scene.add(hemi);

    const moonKey = new THREE.DirectionalLight(0xc9d7f0, 0.85);
    moonKey.position.set(2.4, 5.2, -3.2);
    moonKey.castShadow = true;
    moonKey.shadow.mapSize.set(1024, 1024);
    moonKey.shadow.camera.near = 1;
    moonKey.shadow.camera.far = 14;
    moonKey.shadow.camera.left = -4;
    moonKey.shadow.camera.right = 4;
    moonKey.shadow.camera.top = 3;
    moonKey.shadow.camera.bottom = -3;
    moonKey.shadow.bias = -0.0012;
    this.scene.add(moonKey);

    // Resplandor cálido de chimenea a la izquierda (referencia visual medieval)
    this.hearthLight = new THREE.PointLight(0xff7b2e, 5.5, 11, 1.5);
    this.hearthLight.position.set(-4.1, 1.65, -2.4);
    this.scene.add(this.hearthLight);

    // Luz cenital reactiva al héroe seleccionado
    this.heroAccentLight = new THREE.PointLight(HERO_ACCENT_HEX.none, 2.2, 7.5, 1.6);
    this.heroAccentLight.position.set(0, 2.2, 0.2);
    this.scene.add(this.heroAccentLight);

    this.buildRoom();
    this.buildTable();
    this.buildArchetypesZone();
    this.buildSanctuaryZone();
    this.buildSettingsZone();
    this.buildCandles();

    // Motas de polvo / brasas flotantes sobre la mesa
    const count = 48;
    const posArr = new Float32Array(count * 3);
    this.dustBaseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 6.2;
      const y = 0.25 + Math.random() * 2.2;
      posArr[i * 3 + 1] = y;
      this.dustBaseY[i] = y;
      posArr[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xf4c882,
      size: 0.032,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.disposables.push(dustGeo, dustMat);
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);

    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onClickBound = (e) => this.handleClick(e);
    this.onPointerLeaveBound = () => {
      this.hoveredZone = null;
      this.renderer.domElement.style.cursor = 'default';
    };

    el.addEventListener('pointermove', this.onPointerMoveBound);
    el.addEventListener('click', this.onClickBound);
    el.addEventListener('pointerleave', this.onPointerLeaveBound);
  }

  private track<T extends { dispose: () => void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  private buildRoom(): void {
    const stoneMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x1a1920, roughness: 0.92, metalness: 0.08 })
    );
    const floorMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.88, metalness: 0.06 })
    );

    const floor = new THREE.Mesh(this.track(new THREE.PlaneGeometry(18, 14)), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.35;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const backWall = new THREE.Mesh(this.track(new THREE.PlaneGeometry(16, 8)), stoneMat);
    backWall.position.set(0, 2.2, -3.4);
    this.scene.add(backWall);

    // Arcos/columnas góticas al fondo
    const colGeo = this.track(new THREE.BoxGeometry(0.55, 6.2, 0.55));
    for (const x of [-4.6, -1.7, 1.7, 4.6]) {
      const col = new THREE.Mesh(colGeo, stoneMat);
      col.position.set(x, 1.6, -3.15);
      this.scene.add(col);
    }

    // Chimenea medieval de piedra al fondo izquierdo (marco de piedra + resplandor suave de brasas)
    const archMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x26232b, roughness: 0.9, metalness: 0.1 })
    );
    const hearthGroup = new THREE.Group();
    hearthGroup.position.set(-3.35, 0.1, -3.18);
    const pillarGeo = this.track(new THREE.BoxGeometry(0.28, 1.35, 0.42));
    const leftPillar = new THREE.Mesh(pillarGeo, archMat);
    leftPillar.position.set(-0.68, 0.45, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, archMat);
    rightPillar.position.set(0.68, 0.45, 0);
    const mantel = new THREE.Mesh(this.track(new THREE.BoxGeometry(1.85, 0.24, 0.54)), archMat);
    mantel.position.set(0, 1.18, 0.04);
    const logMat = this.track(new THREE.MeshStandardMaterial({ color: 0x24150d, roughness: 0.95 }));
    const log1 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.06, 0.07, 0.72, 8)), logMat);
    log1.rotation.z = Math.PI / 2 - 0.12;
    log1.position.set(0, -0.05, 0.04);
    const emberMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xd94b16,
        emissive: 0xff5a1a,
        emissiveIntensity: 1.6,
        roughness: 0.85,
      })
    );
    const embers = new THREE.Mesh(this.track(new THREE.DodecahedronGeometry(0.22, 1)), emberMat);
    embers.scale.set(1.6, 0.45, 0.8);
    embers.position.set(0, -0.02, 0.02);
    hearthGroup.add(leftPillar, rightPillar, mantel, log1, embers);
    this.scene.add(hearthGroup);
  }

  private buildTable(): void {
    const woodMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.woodTex,
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    const ironMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x4b4a52,
        roughness: 0.45,
        metalness: 0.72,
      })
    );

    // Tablero principal de roble medieval
    const topGeo = this.track(new THREE.BoxGeometry(5.6, 0.18, 3.1));
    const tableTop = new THREE.Mesh(topGeo, woodMat);
    tableTop.position.set(0, -0.09, 0);
    tableTop.receiveShadow = true;
    tableTop.castShadow = true;
    this.scene.add(tableTop);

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

    // Herrajes de hierro en las esquinas de la mesa
    const bracketGeo = this.track(new THREE.BoxGeometry(0.28, 0.2, 0.28));
    for (const [bx, bz] of [
      [-2.72, -1.46],
      [2.72, -1.46],
      [-2.72, 1.46],
      [2.72, 1.46],
    ]) {
      const b = new THREE.Mesh(bracketGeo, ironMat);
      b.position.set(bx, -0.085, bz);
      this.scene.add(b);
    }

    // Mapa de pergamino desplegado en el centro
    const mapMat = this.track(
      new THREE.MeshStandardMaterial({
        map: this.mapTex,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const mapMesh = new THREE.Mesh(this.track(new THREE.PlaneGeometry(3.85, 2.25)), mapMat);
    mapMesh.rotation.x = -Math.PI / 2;
    mapMesh.rotation.z = -0.025;
    mapMesh.position.set(-0.08, 0.006, 0.02);
    mapMesh.receiveShadow = true;
    this.scene.add(mapMesh);

    // Rollo de pergamino en el borde derecho del mapa
    const rollMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xc2ab82, roughness: 0.85, metalness: 0.04 })
    );
    const roll = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.085, 0.085, 2.32, 18)), rollMat);
    roll.rotation.x = Math.PI / 2;
    roll.rotation.z = 0.04;
    roll.position.set(1.86, 0.085, -0.02);
    roll.castShadow = true;
    this.scene.add(roll);
  }

  private addZoneHitboxAndRing(
    zone: Exclude<HubTableZone, 'table'>,
    x: number,
    z: number,
    radius: number,
    colorHex: number
  ): void {
    const ringGeo = this.track(new THREE.RingGeometry(radius * 0.72, radius * 0.82, 36));
    const ringMat = this.track(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.012, z);
    this.scene.add(ring);
    this.zoneRings.set(zone, ring);

    const hitGeo = this.track(new THREE.CylinderGeometry(radius, radius, 0.75, 16));
    const hitMat = this.track(new THREE.MeshBasicMaterial({ visible: false }));
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.set(x, 0.32, z);
    hit.userData.hubZone = zone;
    this.scene.add(hit);
    this.interactiveMeshes.push(hit);

    this.zoneAnchors.set(zone, new THREE.Vector3(x, 0.62, z));
  }

  private buildArchetypesZone(): void {
    // Zona izquierda: Códice abierto + figura/yelmo de bronce + piezas de tablero
    const gx = -1.42;
    const gz = 0.14;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    const bronzeMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xb88f4c, roughness: 0.34, metalness: 0.72 })
    );
    const steelMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x8a909c, roughness: 0.36, metalness: 0.74 })
    );
    const leatherMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x3b2217, roughness: 0.85, metalness: 0.05 })
    );
    const pageMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xe2d5b8, roughness: 0.9, metalness: 0.02 })
    );

    // Libro / Códice de Arquetipos abierto
    const cover = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.76, 0.04, 0.56)), leatherMat);
    cover.position.set(-0.24, 0.02, 0.34);
    cover.rotation.y = 0.24;
    cover.castShadow = true;
    const pages = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.7, 0.045, 0.5)), pageMat);
    pages.position.set(-0.24, 0.045, 0.34);
    pages.rotation.y = 0.24;
    group.add(cover, pages);

    // Pedestal + Yelmo gótico en miniatura (símbolo de Arquetipos)
    const base = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.18, 0.22, 0.1, 16)), bronzeMat);
    base.position.set(0.12, 0.05, -0.14);
    base.castShadow = true;
    const helm = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.12, 0.15, 0.26, 12)), steelMat);
    helm.position.set(0.12, 0.23, -0.14);
    helm.castShadow = true;
    const crest = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.03, 0.16, 0.22)), bronzeMat);
    crest.position.set(0.12, 0.36, -0.14);
    group.add(base, helm, crest);

    // Dos fichas tácticas de bronce sobre el mapa
    for (const [px, pz] of [
      [-0.22, -0.25],
      [0.36, 0.18],
    ]) {
      const pawn = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.045, 0.075, 0.18, 12)), bronzeMat);
      pawn.position.set(px, 0.09, pz);
      pawn.castShadow = true;
      group.add(pawn);
    }

    this.scene.add(group);
    this.addZoneHitboxAndRing('expedition', gx, gz, 0.68, 0xd9a44c);
  }

  private buildSanctuaryZone(): void {
    // Zona centro-fondo: Frascos alquímicos (carmesí y jade), altar en miniatura y pila de monedas
    const gx = 0.1;
    const gz = -0.32;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    const crimsonMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xb8242b,
        emissive: 0x540a0e,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.88,
      })
    );
    const jadeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x3ba88d,
        emissive: 0x0d4537,
        emissiveIntensity: 0.65,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.86,
      })
    );
    const corkMat = this.track(new THREE.MeshStandardMaterial({ color: 0x7d5738, roughness: 0.9 }));
    const stoneAltarMat = this.track(new THREE.MeshStandardMaterial({ color: 0x45424d, roughness: 0.78, metalness: 0.18 }));
    const goldMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd9aa4c, roughness: 0.28, metalness: 0.74 }));

    // Frasco carmesí
    const f1 = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.16, 18, 16)), crimsonMat);
    f1.position.set(-0.34, 0.16, 0.08);
    f1.castShadow = true;
    const f1Neck = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.05, 0.06, 0.12, 12)), crimsonMat);
    f1Neck.position.set(-0.34, 0.34, 0.08);
    const f1Cork = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.048, 0.042, 0.06, 10)), corkMat);
    f1Cork.position.set(-0.34, 0.42, 0.08);
    group.add(f1, f1Neck, f1Cork);

    // Frasco jade
    const f2 = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.13, 18, 16)), jadeMat);
    f2.position.set(-0.08, 0.13, -0.18);
    f2.castShadow = true;
    const f2Neck = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.042, 0.05, 0.1, 12)), jadeMat);
    f2Neck.position.set(-0.08, 0.28, -0.18);
    const f2Cork = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.04, 0.036, 0.05, 10)), corkMat);
    f2Cork.position.set(-0.08, 0.35, -0.18);
    group.add(f2, f2Neck, f2Cork);

    // Miniatura de fortaleza / altar del Santuario
    const altarBase = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.36, 0.16, 0.32)), stoneAltarMat);
    altarBase.position.set(0.24, 0.08, 0.02);
    altarBase.castShadow = true;
    const tower = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.18, 0.32, 0.18)), stoneAltarMat);
    tower.position.set(0.24, 0.26, 0.02);
    tower.castShadow = true;
    const brazier = new THREE.Mesh(
      this.track(new THREE.OctahedronGeometry(0.075, 0)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xf4bd6a }))
    );
    brazier.position.set(0.24, 0.5, 0.02);
    group.add(altarBase, tower, brazier);

    // Pilas de monedas de oro
    for (let i = 0; i < 6; i++) {
      const coin = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.045, 0.045, 0.016, 12)), goldMat);
      coin.position.set(-0.14 + (i % 3) * 0.085, 0.01 + Math.floor(i / 3) * 0.018, 0.24 + (i % 2) * 0.06);
      group.add(coin);
    }

    this.scene.add(group);
    this.addZoneHitboxAndRing('sanctuary', gx, gz, 0.66, 0x45b596);
  }

  private buildSettingsZone(): void {
    // Zona derecha: Astrolabio giratorio de bronce + pergaminos con sello de lacre + daga clavada
    const gx = 1.56;
    const gz = 0.16;
    const group = new THREE.Group();
    group.position.set(gx, 0, gz);

    const brassMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xc89d54, roughness: 0.32, metalness: 0.74 })
    );
    const steelMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x9ca4b0, roughness: 0.3, metalness: 0.75 })
    );
    const waxMat = this.track(new THREE.MeshStandardMaterial({ color: 0x9a1e24, roughness: 0.55 }));
    const scrollMat = this.track(new THREE.MeshStandardMaterial({ color: 0xd4be95, roughness: 0.86 }));

    // Astrolabio de bronce (anillos giratorios en el loop)
    const astroBase = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.16, 0.2, 0.06, 18)), brassMat);
    astroBase.position.set(-0.08, 0.03, 0.05);
    group.add(astroBase);

    const outerRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.22, 0.018, 10, 28)), brassMat);
    outerRing.position.set(-0.08, 0.29, 0.05);
    const innerRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(0.15, 0.014, 10, 24)), brassMat);
    innerRing.position.set(-0.08, 0.29, 0.05);
    innerRing.rotation.x = Math.PI / 3;
    group.add(outerRing, innerRing);
    this.astrolabeRings.push(outerRing, innerRing);

    // Pergaminos sellados con lacre carmesí
    const s1 = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.048, 0.048, 0.44, 14)), scrollMat);
    s1.rotation.z = Math.PI / 2;
    s1.rotation.y = -0.35;
    s1.position.set(0.26, 0.048, 0.28);
    const seal = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 12)), waxMat);
    seal.position.set(0.26, 0.095, 0.28);
    group.add(s1, seal);

    // Daga medieval clavada en la madera
    const blade = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.036, 0.28, 4)), steelMat);
    blade.rotation.x = Math.PI;
    blade.rotation.z = -0.16;
    blade.position.set(0.28, 0.12, -0.26);
    const guard = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.16, 0.028, 0.036)), brassMat);
    guard.rotation.z = -0.16;
    guard.position.set(0.31, 0.26, -0.26);
    const grip = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.022, 0.025, 0.16, 10)),
      this.track(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.85 }))
    );
    grip.rotation.z = -0.16;
    grip.position.set(0.33, 0.35, -0.26);
    group.add(blade, guard, grip);

    this.scene.add(group);
    this.addZoneHitboxAndRing('settings', gx, gz, 0.64, 0xc89b54);
  }

  private buildCandles(): void {
    const waxMat = this.track(new THREE.MeshStandardMaterial({ color: 0xe8ddc2, roughness: 0.78 }));
    const holderMat = this.track(new THREE.MeshStandardMaterial({ color: 0x3f3c42, roughness: 0.5, metalness: 0.65 }));
    const flameMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffd27a }));

    const spots: Array<[number, number, number, number]> = [
      [-2.35, -0.82, 0.42, 2.2],
      [-2.18, 0.68, 0.28, 1.4],
      [2.12, -0.88, 0.38, 2.1],
      [2.32, 0.52, 0.3, 1.6],
    ];

    spots.forEach(([x, z, h, intensity], idx) => {
      const saucer = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.12, 0.14, 0.03, 14)), holderMat);
      saucer.position.set(x, 0.015, z);
      const wax = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.055, 0.062, h, 12)), waxMat);
      wax.position.set(x, 0.03 + h * 0.5, z);
      wax.castShadow = true;
      const flame = new THREE.Mesh(this.track(new THREE.ConeGeometry(0.028, 0.095, 8)), flameMat);
      flame.position.set(x, 0.08 + h, z);
      const light = new THREE.PointLight(0xffb55c, intensity, 5.2, 1.8);
      light.position.set(x, 0.18 + h, z);
      this.scene.add(saucer, wax, flame, light);
      this.candles.push({ flame, light, baseIntensity: intensity, phase: idx * 1.9 });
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
      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame((t) => this.loop(t));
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

  private loop(now: number): void {
    if (!this.active) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame((t) => this.loop(t));

    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.elapsed += dt;

    const rect = this.container.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (
      this.renderer.domElement.width !== Math.floor(w * dpr) ||
      this.renderer.domElement.height !== Math.floor(h * dpr)
    ) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }

    // Desplazamiento suave de la cámara sobre la mesa
    const lerpAlpha = this.reducedMotion ? 1 : 1 - Math.exp(-5.4 * dt);
    this.currentPos.lerp(this.targetPos, lerpAlpha);
    this.currentLook.lerp(this.targetLook, lerpAlpha);

    // Parallax leve con el mouse solo en vista general de la mesa
    if (!this.reducedMotion && this.activeZone === 'table') {
      this.parallaxOffset.set(this.pointerX * 0.16, -this.pointerY * 0.08, 0);
    } else {
      this.parallaxOffset.set(0, 0, 0);
    }

    this.camera.position.copy(this.currentPos).add(this.parallaxOffset);
    this.camera.lookAt(this.currentLook);

    // Transición suave del color de acento del héroe
    this.heroAccentLight.color.lerp(this.accentColorTarget, Math.min(1, dt * 4));

    // Parpadeo orgánico de velas y chimenea
    if (!this.reducedMotion) {
      const t = this.elapsed;
      this.hearthLight.intensity = 5.2 + Math.sin(t * 7.1) * 0.45 + Math.cos(t * 11.3) * 0.25;
      for (const c of this.candles) {
        const flick = Math.sin(t * 9.5 + c.phase) * 0.12 + Math.cos(t * 14.2 + c.phase * 1.7) * 0.08;
        c.light.intensity = c.baseIntensity * (1 + flick);
        c.flame.scale.set(1 + flick * 0.35, 1 + flick * 0.85, 1 + flick * 0.35);
      }
      if (this.astrolabeRings.length === 2) {
        this.astrolabeRings[0].rotation.y += dt * 0.28;
        this.astrolabeRings[1].rotation.z -= dt * 0.42;
      }

      // Motas flotantes
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setY(i, this.dustBaseY[i] + Math.sin(t * 0.8 + i * 0.7) * 0.12);
      }
      posAttr.needsUpdate = true;
    }

    // Halos interactivos sobre la mesa
    this.zoneRings.forEach((ring, zone) => {
      const mat = ring.material as THREE.MeshBasicMaterial;
      const isHighlight = this.hoveredZone === zone || this.activeZone === zone;
      const targetOp = this.activeZone === 'table' ? (isHighlight ? 0.85 : 0.26) : this.activeZone === zone ? 0.65 : 0.06;
      mat.opacity += (targetOp - mat.opacity) * Math.min(1, dt * 8);
      const s = isHighlight ? 1.08 : 1.0;
      ring.scale.set(s, s, 1);
    });

    this.renderer.render(this.scene, this.camera);

    // Proyectar anclas 3D para los pins interactivos del DOM
    if (this.callbacks.onProjectAnchors) {
      const zones: Array<Exclude<HubTableZone, 'table'>> = ['expedition', 'sanctuary', 'settings'];
      for (const z of zones) {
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

  public dispose(): void {
    this.setActive(false);
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMoveBound);
    el.removeEventListener('click', this.onClickBound);
    el.removeEventListener('pointerleave', this.onPointerLeaveBound);
    for (const d of this.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
    el.remove();
  }
}

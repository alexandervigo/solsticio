import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality, PerformanceTier } from '../types';
import { buildChaoticBossArena, type BossArenaScene3D } from './bossArenaBuilder3d';
import { buildCathedralArchitecture, type CathedralScene3D } from './cathedralBuilder3d';
import { EntitySync3D } from './entitySync3d';
import { createCathedralEnvironment, createSharedMaterials } from './materials3d';
import { createCathedralFloorPBR, type PbrTextureSet } from './pbrTextures3d';
import { createAlchemySealTexture, createGlowTexture } from './proceduralAssets3d';
import { WORLD_SCALE, type RenderState3D } from './types';
import { VfxPools3D } from './vfxPools3d';

/** Post-proceso cinematográfico ligero: viñeteado gótico + etalonaje + aberración cromática en Impact Frame */
const GothicGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignetteDarkness: { value: 0.38 },
    uVignetteOffset: { value: 1.05 },
    uChromatic: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignetteDarkness;
    uniform float uVignetteOffset;
    uniform float uChromatic;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Aberración cromática radial únicamente durante el Impact Frame de Ultimate
      if (uChromatic > 0.0005) {
        vec2 dir = (vUv - 0.5) * uChromatic;
        col.r = texture2D(tDiffuse, vUv + dir).r;
        col.b = texture2D(tDiffuse, vUv - dir).b;
      }

      // Sutil contraste gótico + tinte frío en sombras profundas y cálido en altas luces
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.94, 0.96, 1.06);
      vec3 highlightTint = vec3(1.04, 1.01, 0.96);
      col *= mix(shadowTint, highlightTint, smoothstep(0.05, 0.75, luma));

      // Viñeteado suave hacia las esquinas
      vec2 uv = (vUv - 0.5) * uVignetteOffset;
      float vig = clamp(1.0 - dot(uv, uv) * uVignetteDarkness * 2.2, 0.48, 1.0);
      col *= vig;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export class Renderer3D {
  public readonly domElement: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly materials = createSharedMaterials();

  private readonly floorPbr: PbrTextureSet;
  private readonly envTex: THREE.Texture;
  private readonly glowTex: THREE.CanvasTexture;
  private readonly alchemySealTex: THREE.CanvasTexture;

  private readonly floorMesh: THREE.Mesh;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly heroLight: THREE.PointLight;
  private readonly brazierLights: THREE.PointLight[] = [];
  private readonly cathedral: CathedralScene3D;
  private readonly bossArenaScene: BossArenaScene3D;
  private readonly bossAuraLight: THREE.PointLight;
  private readonly emberPoints: THREE.Points;
  private readonly emberMeta: Array<{ vx: number; vy: number; vz: number; phase: number }> = [];

  private readonly entitySync: EntitySync3D;
  private readonly vfxPools: VfxPools3D;
  private readonly composer: EffectComposer;
  private readonly composerTarget: THREE.WebGLRenderTarget;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;

  private graphicsQuality: GraphicsQuality = 'high';
  private lastWidth = window.innerWidth;
  private lastHeight = window.innerHeight;
  private lastTier: PerformanceTier = 2;

  private camX = 0;
  private camZ = 0;
  private currentFov = 38;
  private prevUltDetonated = false;
  private chromaticPulse = 0;
  private lastRenderTime = 0;
  private readonly tmpVec = new THREE.Vector3();
  private readonly ndcVec = new THREE.Vector3();
  private readonly rayDir = new THREE.Vector3();
  private readonly worldAimOut = { x: 0, y: 0 };
  private readonly baseFogColor = new THREE.Color(0x090a0f);
  private readonly domainFogColor = new THREE.Color();

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x090a0f, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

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
    this.scene.fog = new THREE.FogExp2(0x090a0f, 0.025);
    this.envTex = createCathedralEnvironment(this.renderer);
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 1.05;

    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.5, 95);
    this.camera.position.set(0, 13.8, 11.6);
    this.camera.lookAt(0, 0.75, 0);

    // Iluminación cinematográfica gótica (luz lunar fría + contra cálido de bronce + antorchas físicas)
    this.hemiLight = new THREE.HemisphereLight(0x7c92c4, 0x16121b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xdde8ff, 1.55);
    this.sunLight.position.set(10, 22, 12);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.radius = 2.4;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.025;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 52;
    const d = 15;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0xe6953e, 1.15);
    this.rimLight.position.set(-12, 10, -14);
    this.scene.add(this.rimLight, this.rimLight.target);

    // Luces puntuales calibradas físicamente en candelas (decay = 2)
    this.heroLight = new THREE.PointLight(0xffb454, 12, 13, 2);
    this.heroLight.position.set(0, 3.0, 0);
    this.scene.add(this.heroLight);

    for (let i = 0; i < 2; i++) {
      const bl = new THREE.PointLight(0xff8429, 13, 12, 2);
      bl.position.set(0, -10, 0);
      this.scene.add(bl);
      this.brazierLights.push(bl);
    }

    this.glowTex = createGlowTexture();
    this.alchemySealTex = createAlchemySealTexture();

    // Suelo infinito PBR real (albedo + Sobel normalMap + roughnessMap de losas góticas)
    this.floorPbr = createCathedralFloorPBR(14);
    const floorGeo = new THREE.PlaneGeometry(90, 90);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.floorPbr.map,
      normalMap: this.floorPbr.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: this.floorPbr.roughnessMap,
      roughness: 1.0,
      metalness: 0.14,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI * 0.5;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // Arquitectura de Catedral Gótica instanciada (~14 draw calls en lugar de ~300)
    this.cathedral = buildCathedralArchitecture(this.materials, this.glowTex);
    this.scene.add(this.cathedral.root);

    // Dimensión Caótica del Jefe Final (oculta fuera de la zona del jefe)
    this.bossArenaScene = buildChaoticBossArena(this.materials, this.glowTex);
    this.bossArenaScene.root.visible = false;
    this.scene.add(this.bossArenaScene.root);

    this.bossAuraLight = new THREE.PointLight(0xb026ff, 0, 26, 2);
    this.bossAuraLight.position.set(0, -10, 0);
    this.scene.add(this.bossAuraLight);

    // Brasas ambientales
    this.emberPoints = this.buildEmberPoints();
    this.scene.add(this.emberPoints);

    // Subsistemas especializados
    this.entitySync = new EntitySync3D(this.scene, this.materials);
    this.vfxPools = new VfxPools3D(this.scene, this.materials, this.glowTex, this.alchemySealTex);

    // Post-procesado HDR: MSAA 4× en desktop WebGL2; en táctiles/WebGL1 usar UnsignedByteType seguro para nunca fallar al crear el renderer
    const isCoarseTouch =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    const isWebGL2 = this.renderer.capabilities.isWebGL2;
    this.composerTarget = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
      type: isWebGL2 && !isCoarseTouch ? THREE.HalfFloatType : THREE.UnsignedByteType,
      samples: isWebGL2 && !isCoarseTouch ? 4 : 0,
    });
    this.composer = new EffectComposer(this.renderer, this.composerTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.18,
      0.22,
      0.96
    );
    this.composer.addPass(this.bloomPass);
    this.gradePass = new ShaderPass(GothicGradeShader);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(new OutputPass());

    this.setGraphicsQuality('high');

    // Precalentar rig del Jefe Final y shaders/texturas de la Arena del Jefe en GPU
    // durante la precarga inicial para eliminar el freeze al cruzar el portal
    const prewarmedBoss = this.entitySync.prewarmEnemyRig('boss');
    this.bossArenaScene.root.visible = true;
    this.renderer.compile(this.scene, this.camera);
    this.bossArenaScene.root.visible = false;
    this.entitySync.releasePrewarmedRig('boss', prewarmedBoss);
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

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    const wantShadowSize = quality === 'high' ? 2048 : 1024;
    if (this.sunLight.shadow.mapSize.x !== wantShadowSize) {
      this.sunLight.shadow.mapSize.set(wantShadowSize, wantShadowSize);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    this.sunLight.castShadow = quality !== 'low';
    this.emberPoints.visible = quality !== 'low';
    this.renderer.toneMappingExposure = quality === 'medium' ? 1.08 : 1.06;
    this.resize(this.lastWidth, this.lastHeight, this.lastTier);
  }

  public resize(width: number, height: number, tier: PerformanceTier): void {
    this.lastWidth = width;
    this.lastHeight = height;
    this.lastTier = tier;

    // En pantallas Retina (iOS/móvil) usar 2.0 entero en calidad alta para máxima nitidez sin blur fraccional
    const maxDpr =
      this.graphicsQuality === 'low' ? 1 : this.graphicsQuality === 'medium' ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = this.graphicsQuality !== 'low' && tier >= 2;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();

    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
  }

  public projectToScreen(wx2d: number, wy2d: number, height3d = 1.6): { x: number; y: number } {
    this.tmpVec.set(wx2d * WORLD_SCALE, height3d, wy2d * WORLD_SCALE);
    this.tmpVec.project(this.camera);
    let ndcX = this.tmpVec.x;
    let ndcY = this.tmpVec.y;
    // Si el punto está detrás del plano cercano de la cámara (z > 1), la proyección
    // perspectiva invierte X/Y 180°. Corregirlo y empujarlo fuera de pantalla.
    if (this.tmpVec.z > 1) {
      ndcX = -ndcX;
      ndcY = -ndcY;
      const mag = Math.hypot(ndcX, ndcY) || 1;
      ndcX = (ndcX / mag) * 2.2;
      ndcY = (ndcY / mag) * 2.2;
    }
    return {
      x: (ndcX * 0.5 + 0.5) * this.lastWidth,
      y: (-ndcY * 0.5 + 0.5) * this.lastHeight,
    };
  }

  /** Proyecta coordenadas de pantalla (mouse) sobre el plano del suelo y=0 en coordenadas 2D de simulación (0 GC) */
  public screenToWorld(screenX: number, screenY: number): { x: number; y: number } | null {
    const w = Math.max(1, this.lastWidth);
    const h = Math.max(1, this.lastHeight);
    this.ndcVec.set((screenX / w) * 2 - 1, -(screenY / h) * 2 + 1, 0.5);
    this.ndcVec.unproject(this.camera);
    this.rayDir.subVectors(this.ndcVec, this.camera.position);
    if (Math.abs(this.rayDir.y) < 1e-5) return null;
    const t = -this.camera.position.y / this.rayDir.y;
    if (t <= 0) return null;
    const hitX = this.camera.position.x + this.rayDir.x * t;
    const hitZ = this.camera.position.z + this.rayDir.z * t;
    this.worldAimOut.x = hitX / WORLD_SCALE;
    this.worldAimOut.y = hitZ / WORLD_SCALE;
    return this.worldAimOut;
  }

  public render(state: RenderState3D): void {
    const px = state.player.x * WORLD_SCALE;
    const pz = state.player.y * WORLD_SCALE;
    const dt = Math.min(0.05, Math.max(0.001, state.elapsed - this.lastRenderTime));
    this.lastRenderTime = state.elapsed;

    this.updateCameraAndEnvironment(state, px, pz, dt);
    this.entitySync.sync(state, dt);
    this.vfxPools.sync(state, px, pz);

    if (this.graphicsQuality === 'high') {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private updateCameraAndEnvironment(
    state: RenderState3D,
    px: number,
    pz: number,
    dt: number
  ): void {
    const inBossArena = Boolean(state.bossArena?.active);

    // Alternar entre la Catedral Gótica y la Dimensión Caótica del Jefe
    this.cathedral.root.visible = !inBossArena;
    this.floorMesh.visible = !inBossArena;
    this.bossArenaScene.root.visible = inBossArena;
    if (inBossArena && state.bossArena) {
      this.bossArenaScene.update(
        state.elapsed,
        state.bossArena.centerX * WORLD_SCALE,
        state.bossArena.centerY * WORLD_SCALE,
        state.bossArena.radius * WORLD_SCALE
      );
    }

    // Cinemática de 4 actos del Jefe Final: Trono -> Hombro al héroe -> Caminata arrastrando hacha -> Empuñadura épica
    const intro = state.bossIntro;
    if (intro && intro.active) {
      const bx = intro.bossX * WORLD_SCALE;
      const bz = intro.bossY * WORLD_SCALE;
      const hx = intro.playerX * WORLD_SCALE;
      const hz = intro.playerY * WORLD_SCALE;
      const el = intro.elapsed;
      const dur = Math.max(10, intro.duration);
      const transDur = 1.2;
      const transStart = dur - transDur;

      let targetX = bx;
      let targetY = 2.6;
      let targetZ = bz;
      let posX = bx;
      let posY = 2.8;
      let posZ = bz + 8.4;
      let introFov = 36;

      if (el < 7.2) {
        // Acto 1: Ángulo 3/4 diagonal monumental que muestra claramente el Trono, los apoyabrazos, las rodillas flexionadas y el levantamiento articulado
        const t = el / 7.2;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 9.4 - ease * 2.6;
        posY = 3.1 + ease * 1.1;
        posZ = bz + 12.2 + ease * 0.8;
        targetX = bx - 0.2;
        targetY = 3.0 + ease * 0.75;
        targetZ = bz - 0.45;
        introFov = 45;
      } else if (el < 12.5) {
        // Acto 2: Cámara más alejada detrás del hombro derecho del Arconte para ver claramente a nuestro héroe en la arena
        const t = (el - 7.2) / 5.3;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 5.2 - ease * 0.6;
        posY = 6.2 - ease * 0.35;
        posZ = bz - 8.4 + ease * 0.8;
        targetX = hx;
        targetY = 1.15;
        targetZ = hz;
        introFov = 46;
      } else if (el < 20.4) {
        // Acto 3: Plano heroico 3/4 frontal-bajo amplio (cuerpo entero + cuernos sin recorte + Gran Hacha Solar y chispas en cuadro)
        const t = (el - 12.5) / 7.9;
        const ease = t * t * (3 - 2 * t);
        posX = bx + 3.4 - ease * 0.6;
        posY = 2.15 + ease * 0.15;
        posZ = bz + 12.4 - ease * 0.8;
        targetX = bx + 1.55;
        targetY = 2.75 + ease * 0.1;
        targetZ = bz - 0.2;
        introFov = 48;
      } else if (el < transStart) {
        // Acto 4: Contrapicado pronunciado desde abajo mirando hacia arriba al coloso para máxima imponencia
        const t = (el - 20.4) / Math.max(0.1, transStart - 20.4);
        const ease = t * t * (3 - 2 * t);
        posX = bx - 2.4 + ease * 0.9;
        posY = 1.05 + ease * 0.25;
        posZ = bz + 9.8 + ease * 0.8;
        targetX = bx;
        targetY = 3.55 + ease * 0.25;
        targetZ = bz;
        introFov = 46 + ease * 4;
      } else {
        // Transición suave final a la cámara táctica de combate del Jefe
        const t = Math.min(1, (el - transStart) / transDur);
        const ease = 1 - Math.pow(1 - t, 3);
        const startX = bx - 1.5;
        const startY = 1.3;
        const startZ = bz + 10.6;
        const endX = px;
        const endY = 15.2;
        const endZ = pz + 12.8;
        posX = startX + (endX - startX) * ease;
        posY = startY + (endY - startY) * ease;
        posZ = startZ + (endZ - startZ) * ease;
        targetX = bx + (px - bx) * ease;
        targetY = 3.8 + (0.78 - 3.8) * ease;
        targetZ = bz + (pz - bz) * ease;
        introFov = 50 + (40 - 50) * ease;
      }

      const sx = state.shakeX * WORLD_SCALE * 0.9;
      const sz = state.shakeY * WORLD_SCALE * 0.9;
      this.camera.position.set(posX + sx, posY, posZ + sz);
      this.camera.lookAt(targetX, targetY, targetZ);
      this.camX = px;
      this.camZ = pz;

      this.currentFov += (introFov - this.currentFov) * (1 - Math.exp(-10 * dt));
      if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Atmósfera sombría y legible del Solsticio (brillo calibrado sin quemar la armadura)
      this.hemiLight.color.setHex(0xd6cfc2);
      this.hemiLight.groundColor.setHex(0x14110e);
      this.hemiLight.intensity = 0.54;
      this.sunLight.color.setHex(0xf6e6c8);
      this.sunLight.intensity = 1.08;
      this.rimLight.color.setHex(0xd49d4a);
      this.rimLight.intensity = 1.25;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.domainFogColor.setHex(0x0a090d);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.015;
      }
      this.heroLight.position.set(bx, 4.2, bz + 3.6);
      this.heroLight.color.setHex(0xf0dec0);
      this.heroLight.intensity = 8.5;

      if (el >= 12.5 && el < 20.4) {
        // Luz cálida parpadeante de las chispas iluminando el suelo y la hoja del hacha en Acto 3
        this.bossAuraLight.position.set(bx + 3.65, 0.55, bz - 0.85);
        this.bossAuraLight.color.setHex(0xff9d3b);
        this.bossAuraLight.intensity = 15 + Math.sin(state.elapsed * 28) * 4.5;
      } else {
        this.bossAuraLight.position.set(bx - 2.2, 3.6, bz - 2.2);
        this.bossAuraLight.color.setHex(0xd4963c);
        this.bossAuraLight.intensity = 10 + Math.sin(state.elapsed * 5) * 2.5;
      }
      return;
    }

    // Cinemática de Victoria: cámara baja 3/4 mirando al héroe en primer plano con el Arconte caído atrás
    if (state.victoryCinematic && state.victoryCinematic.active) {
      const vc = state.victoryCinematic;
      const t = Math.min(1, vc.elapsed / Math.max(0.25, vc.duration));
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const startX = px;
      const startY = 14.5;
      const startZ = pz + 12.2;

      // Encuadre asimétrico (Alternativa A): héroe en tercio izquierdo-central, jefe tendido detrás-centro, aire derecho para el epílogo
      const drift = Math.sin(vc.elapsed * 0.45) * 0.22;
      const endX = px + 0.85 + drift;
      const endY = 2.05;
      const endZ = pz + 5.35;

      const posX = startX + (endX - startX) * ease;
      const posY = startY + (endY - startY) * ease;
      const posZ = startZ + (endZ - startZ) * ease;

      const lookX = px + 1.15 * ease;
      const lookY = 0.78 + (1.35 - 0.78) * ease;
      const lookZ = pz - 1.45 * ease;

      this.camera.position.set(posX, posY, posZ);
      this.camera.lookAt(lookX, lookY, lookZ);
      this.camX = px;
      this.camZ = pz;

      const targetVicFov = 42;
      this.currentFov += (targetVicFov - this.currentFov) * (1 - Math.exp(-8 * dt));
      if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
        this.camera.fov = this.currentFov;
        this.camera.updateProjectionMatrix();
      }

      // Luz solemne de amanecer de ceniza sobre el héroe y brasas suaves sobre el Arconte caído
      this.hemiLight.color.setHex(0xe8dfd1);
      this.hemiLight.groundColor.setHex(0x16120e);
      this.hemiLight.intensity = 0.68;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 1.38;
      this.rimLight.color.setHex(0xe4a84e);
      this.rimLight.intensity = 1.65;
      this.heroLight.position.set(px - 0.8, 3.1, pz + 2.4);
      this.heroLight.color.setHex(0xf8e2bc);
      this.heroLight.intensity = 14;
      this.bossAuraLight.position.set(vc.bossX * WORLD_SCALE, 1.35, vc.bossY * WORLD_SCALE);
      this.bossAuraLight.color.setHex(0xc87432);
      this.bossAuraLight.intensity = 7 + Math.sin(state.elapsed * 3.5) * 1.8;
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.domainFogColor.setHex(0x0b0a0e);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.014;
      }
      return;
    }

    const ult = state.ultimate;
    const isPhonePortrait = this.lastWidth < 680 && this.lastHeight > this.lastWidth;
    const isPhoneLandscape = this.lastHeight < 540 && this.lastWidth >= this.lastHeight;
    const baseFov = isPhonePortrait ? 42 : isPhoneLandscape ? 40 : 38;
    const mobileZoomOut = isPhonePortrait ? 1.8 : isPhoneLandscape ? 1.2 : 0;

    let zoomFactor = 0;
    let widePullback = 0;
    let orbitAngle = 0;
    let targetFov = baseFov;
    let domainDim = 0;

    if (ult) {
      // Disparar pulso de aberración cromática exactamente al detonar
      if (ult.detonated && !this.prevUltDetonated) {
        this.chromaticPulse = 1.0;
      }
      this.prevUltDetonated = ult.detonated;

      if (!ult.detonated) {
        // 1) Cámara heroica: acercamiento + órbita suave de ~28° + cierre de lente (FOV 38 -> 31) + oscurecimiento de dominio
        const chargeT = Math.min(1, ult.progress / 0.3);
        const smoothCharge = Math.sin(chargeT * Math.PI * 0.5);
        zoomFactor = smoothCharge * (ult.characterId === 'vaelen' ? 0.56 : 0.72);
        orbitAngle = smoothCharge * (ult.characterId === 'lyra' ? -0.46 : 0.48);
        targetFov = 38 - smoothCharge * 6.5;
        domainDim = smoothCharge;
      } else if (ult.characterId === 'vaelen') {
        // 2) Detonación de Vaelen: FOV kick gran angular + pullback amplio para ver la lluvia de 8 guadañas doradas
        const postT = Math.min(1, Math.max(0, (ult.progress - 0.36) / 0.14));
        const settleT = ult.progress > 0.78 ? Math.min(1, (ult.progress - 0.78) / 0.22) : 0;
        const kick = Math.exp(-Math.max(0, ult.progress - 0.36) * 14);
        zoomFactor = 0.56 * (1 - postT);
        orbitAngle = 0.48 * (1 - postT);
        widePullback = Math.sin(postT * Math.PI * 0.5) * (1 - settleT);
        targetFov = 38 + kick * 7.5 + widePullback * 2.5;
        domainDim = (1 - postT) * 0.65;
      } else if (ult.characterId === 'tsuki') {
        // 2) Detonación de Tsuki (Corte Dimensional estilo Raiden): FOV kick extremo + retroceso amplio mostrando la brecha espacial
        const postT = Math.min(1, Math.max(0, (ult.progress - 0.34) / 0.14));
        const settleT = ult.progress > 0.72 ? Math.min(1, (ult.progress - 0.72) / 0.28) : 0;
        const kick = Math.exp(-Math.max(0, ult.progress - 0.34) * 12);
        zoomFactor = 0.72 * (1 - postT);
        orbitAngle = 0.48 * (1 - postT);
        widePullback = Math.sin(postT * Math.PI * 0.5) * (1 - settleT) * 1.15;
        targetFov = 38 + kick * 10.5 + widePullback * 3.0;
        domainDim = Math.max(0.25 * (1 - settleT), (1 - postT) * 0.85);
      } else {
        // 2) Detonación de Lyra / Kael: latigazo de FOV + retorno rápido a plano abierto
        const detAt = ult.characterId === 'lyra' ? 0.43 : 0.38;
        const postT = Math.min(1, Math.max(0, (ult.progress - detAt) / 0.16));
        const kick = Math.exp(-Math.max(0, ult.progress - detAt) * 13);
        zoomFactor = 0.72 * (1 - postT);
        orbitAngle = (ult.characterId === 'lyra' ? -0.46 : 0.48) * (1 - postT);
        targetFov = 38 + kick * 8.0;
        domainDim = (1 - postT) * 0.75;
      }
    } else {
      this.prevUltDetonated = false;
    }

    // Decaimiento suave de aberración cromática en el shader de post-procesado
    if (this.chromaticPulse > 0.001) {
      this.chromaticPulse = Math.max(0, this.chromaticPulse - dt * 5.2);
    }
    this.gradePass.uniforms.uChromatic.value = this.chromaticPulse * 0.014;

    // Actualizar FOV solo si cambia significativamente
    const fovBlend = 1 - Math.exp(-14 * dt);
    this.currentFov += (targetFov - this.currentFov) * fovBlend;
    if (Math.abs(this.camera.fov - this.currentFov) > 0.03) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    if (inBossArena && !ult) {
      targetFov = baseFov + 3;
    }

    // Iluminación y niebla diferenciadas: Catedral Gótica vs Dimensión del Solsticio (Negro/Oro/Blanco)
    if (inBossArena) {
      this.hemiLight.color.setHex(0xece7dc);
      this.hemiLight.groundColor.setHex(0x16120c);
      this.sunLight.color.setHex(0xfff4dd);
      this.rimLight.color.setHex(0xf6be58);
      this.bossAuraLight.position.set(
        (state.bossArena?.centerX ?? state.player.x) * WORLD_SCALE,
        5.5,
        (state.bossArena?.centerY ?? state.player.y) * WORLD_SCALE
      );
      this.bossAuraLight.color.setHex(0xf6b94c);
      this.bossAuraLight.intensity = (28 + Math.sin(state.elapsed * 5.2) * 8) * (1 - domainDim * 0.6);
    } else {
      this.hemiLight.color.setHex(0x7c92c4);
      this.hemiLight.groundColor.setHex(0x16121b);
      this.sunLight.color.setHex(0xdde8ff);
      this.rimLight.color.setHex(0xe6953e);
      this.bossAuraLight.intensity = 0;
    }

    // Oscurecimiento dramático de "Dominio" durante la carga de Ultimate
    this.hemiLight.intensity = (inBossArena ? 0.78 : 0.72) * (1 - domainDim * 0.72);
    this.sunLight.intensity = (inBossArena ? 1.52 : 1.55) * (1 - domainDim * 0.74);
    this.rimLight.intensity = (inBossArena ? 2.25 : 1.15) * (1 - domainDim * 0.35);
    if (this.scene.fog instanceof THREE.FogExp2) {
      if (domainDim > 0.01 && ult) {
        const domainHex =
          ult.characterId === 'lyra'
            ? 0x051c16
            : ult.characterId === 'kael'
              ? 0x22070c
              : ult.characterId === 'tsuki'
                ? 0x060714
                : 0x1d1307;
        this.domainFogColor.setHex(domainHex);
        this.scene.fog.color.copy(this.baseFogColor).lerp(this.domainFogColor, domainDim * 0.85);
        this.scene.fog.density = 0.025 + domainDim * 0.016;
      } else if (inBossArena) {
        this.domainFogColor.setHex(0x0b0a0d);
        this.scene.fog.color.copy(this.domainFogColor);
        this.scene.fog.density = 0.013;
      } else {
        this.scene.fog.color.copy(this.baseFogColor);
        this.scene.fog.density = 0.025;
      }
    }

    const lookAhead = ult && !ult.detonated ? 0 : state.player.isMoving ? 0.62 : 0.34;
    const targetCamX = px + state.player.facingX * lookAhead;
    const targetCamZ = pz + state.player.facingY * lookAhead;
    const camBlend = 1 - Math.exp(-(ult ? 12 : 7.5) * dt);
    this.camX += (targetCamX - this.camX) * camBlend;
    this.camZ += (targetCamZ - this.camZ) * camBlend;

    const sx = state.shakeX * WORLD_SCALE * 1.3;
    const sz = state.shakeY * WORLD_SCALE * 1.3;
    const bossZoomOut = inBossArena && !ult ? 3.4 : 0;
    const camY = 13.8 + mobileZoomOut + bossZoomOut - zoomFactor * 7.6 + widePullback * 2.6;
    const camRadius = 11.6 + mobileZoomOut * 0.84 + bossZoomOut * 0.85 - zoomFactor * 5.0 + widePullback * 2.1;
    const camOffX = Math.sin(orbitAngle) * camRadius;
    const camOffZ = Math.cos(orbitAngle) * camRadius;
    this.camera.position.set(this.camX + camOffX + sx, camY, this.camZ + camOffZ + sz);
    this.camera.lookAt(this.camX + sx * 0.5, 0.78 + zoomFactor * 0.95, this.camZ + sz * 0.5);

    if (!inBossArena) {
      this.floorMesh.position.set(px, 0, pz);
      const uOff = px / (90 / 14);
      const vOff = -pz / (90 / 14);
      this.floorPbr.map.offset.set(uOff, vOff);
      this.floorPbr.normalMap.offset.set(uOff, vOff);
      this.floorPbr.roughnessMap.offset.set(uOff, vOff);

      const snapX = Math.round(px / 24) * 24;
      const snapZ = Math.round(pz / 24) * 24;
      this.cathedral.root.position.set(snapX, 0, snapZ);
      this.cathedral.setOcclusionTarget(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        px,
        1.05,
        pz
      );
      this.cathedral.update(state.elapsed);
    }

    this.sunLight.position.set(px + 10, 22, pz + 12);
    this.sunLight.target.position.set(px, 0, pz);
    this.rimLight.position.set(px - 12, 10, pz - 14);
    this.rimLight.target.position.set(px, 0.8, pz);
    this.heroLight.position.set(px, 3.0 + Math.sin(state.elapsed * 9) * 0.12, pz);
    if (ult) {
      const uColor =
        ult.characterId === 'lyra'
          ? 0x34d399
          : ult.characterId === 'kael'
            ? 0xe63c3e
            : ult.characterId === 'tsuki'
              ? 0xdce4f2
              : 0xf6d38b;
      this.heroLight.color.setHex(uColor);
      this.heroLight.intensity = 28;
    } else {
      this.heroLight.color.setHex(0xffb454);
      this.heroLight.intensity = 12;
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
          1.45 + Math.sin(state.elapsed * 12 + i) * 0.12,
          b.y * WORLD_SCALE
        );
        this.brazierLights[i].intensity = 13 + Math.sin(state.elapsed * 15 + i) * 2.2;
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
    this.floorPbr.dispose();
    this.envTex.dispose();
    this.glowTex.dispose();
    this.alchemySealTex.dispose();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.cathedral.dispose();
    this.bossArenaScene.dispose();
    this.emberPoints.geometry.dispose();
    (this.emberPoints.material as THREE.Material).dispose();
    this.bloomPass.dispose();
    this.gradePass.dispose();
    this.composerTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.domElement.remove();
  }
}

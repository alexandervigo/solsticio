import * as THREE from 'three';
import {
  animateRig,
  buildHeroRig,
  createCathedralEnvironment,
  createSharedMaterials,
  type Rig3D,
} from './models3d';
import { disposeRigGeometries } from './render/materials3d';
import { isWebGLHardwareSupported } from './renderer3d';
import type { CharacterId } from './types';

interface SlotEntry {
  id: CharacterId;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  rig: Rig3D;
  gestureTimer: number;
  rotY: number;
}

/**
 * Renderizador 3D en vivo para el tríptico de selección de personajes.
 * Usa un único WebGLRenderer compartido con setScissor para las 3 columnas
 * y dispara un gesto característico al seleccionar cada arquetipo.
 */
export class CharacterPreview3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private materials = createSharedMaterials();
  private envTex: THREE.Texture;
  private slots = new Map<CharacterId, SlotEntry>();
  private selectedId: CharacterId = 'vaelen';
  private hoveredId: CharacterId | null = null;
  private active = false;
  private rafId: number | null = null;
  private lastTime = 0;
  private elapsed = 0;

  public static isSupported(): boolean {
    return isWebGLHardwareSupported();
  }

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;

    const el = this.renderer.domElement;
    el.className = 'triptych-3d-canvas';
    el.style.position = 'absolute';
    el.style.inset = '0';
    el.style.width = '100%';
    el.style.height = '100%';
    el.style.pointerEvents = 'none';
    el.style.zIndex = '1';
    container.appendChild(el);

    this.envTex = createCathedralEnvironment(this.renderer);

    const ids: CharacterId[] = ['vaelen', 'lyra', 'kael', 'tsuki', 'jayce'];
    const accentLights: Record<CharacterId, number> = {
      vaelen: 0xe5a44e,
      lyra: 0x6ad6c0,
      kael: 0xe05258,
      tsuki: 0x9ba8c2,
      jayce: 0x5fa8e8,
    };

    for (const id of ids) {
      const scene = new THREE.Scene();
      scene.environment = this.envTex;

      const hemi = new THREE.HemisphereLight(0xdce4ff, 0x1a1820, 1.15);
      const key = new THREE.DirectionalLight(0xfff4e2, 1.75);
      key.position.set(2.5, 4.5, 4.0);
      const rim = new THREE.DirectionalLight(accentLights[id], 1.35);
      rim.position.set(-3.0, 2.8, -2.5);
      scene.add(hemi, key, rim);

      const rig = buildHeroRig(id, this.materials);
      rig.root.position.set(0, -0.92, 0);
      scene.add(rig.root);

      const camera = new THREE.PerspectiveCamera(34, 1, 0.2, 20);
      camera.position.set(0, 0.38, 4.15);
      camera.lookAt(0, 0.14, 0);

      this.slots.set(id, { id, scene, camera, rig, gestureTimer: 0, rotY: 0.22 });
    }
  }

  public setSelected(id: CharacterId, playGesture: boolean): void {
    this.selectedId = id;
    if (playGesture) {
      const slot = this.slots.get(id);
      if (slot) slot.gestureTimer = 0.72;
    }
  }

  public setHovered(id: CharacterId | null): void {
    this.hoveredId = id;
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
    if (this.renderer.domElement.width !== Math.floor(w * dpr) || this.renderer.domElement.height !== Math.floor(h * dpr)) {
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
    }

    this.renderer.setScissorTest(false);
    this.renderer.clear();
    this.renderer.setScissorTest(true);

    const colButtons = this.container.querySelectorAll<HTMLElement>('.archetype-col');
    colButtons.forEach((btn) => {
      const id = btn.dataset.char as CharacterId | undefined;
      if (!id) return;
      const slot = this.slots.get(id);
      if (!slot) return;

      const bRect = btn.getBoundingClientRect();
      const left = Math.max(0, bRect.left - rect.left);
      const bottom = Math.max(0, rect.bottom - bRect.bottom);
      // Encuadre superior de la columna (por encima del scrim de texto)
      const viewW = Math.max(1, bRect.width);
      const viewH = Math.max(1, bRect.height * 0.72);
      const viewBottom = bottom + bRect.height * 0.28;

      slot.camera.aspect = viewW / viewH;
      const isFocus = id === this.selectedId || id === this.hoveredId;
      const targetZ = isFocus ? 3.55 : 4.05;
      slot.camera.position.z += (targetZ - slot.camera.position.z) * (1 - Math.exp(-8 * dt));
      slot.camera.updateProjectionMatrix();

      // Rotación sutil de presentación + gesto al hacer click
      const targetRot = isFocus ? Math.sin(this.elapsed * 1.1) * 0.28 : 0.24;
      slot.rotY += (targetRot - slot.rotY) * (1 - Math.exp(-7 * dt));
      slot.rig.root.rotation.y = slot.rotY;

      if (slot.gestureTimer > 0) {
        slot.gestureTimer = Math.max(0, slot.gestureTimer - dt);
      }
      const gestureProgress = slot.gestureTimer / 0.72;

      animateRig(slot.rig, {
        time: this.elapsed,
        walkPhase: 0,
        isMoving: false,
        attackProgress: gestureProgress,
        hitFlash: false,
        flashMat: this.materials.hitFlash,
      });

      this.renderer.setViewport(left, viewBottom, viewW, viewH);
      this.renderer.setScissor(left, viewBottom, viewW, viewH);
      this.renderer.render(slot.scene, slot.camera);
    });
  }

  public dispose(): void {
    this.setActive(false);
    for (const slot of this.slots.values()) {
      disposeRigGeometries(slot.rig);
    }
    this.slots.clear();
    this.materials.dispose();
    this.envTex.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

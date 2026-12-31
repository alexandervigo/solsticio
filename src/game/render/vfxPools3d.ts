import * as THREE from 'three';
import {
  createAthenianSpearTipGeometry,
  createCrossedLightningRibbonGeometry,
  createHelixArcTubeGeometry,
  createJayceAthenianArcGeometry,
  createJayceAthenianSealMaterial,
  createJayceAthenianTempestMaterial,
  createJayceAthenianThrustGeometry,
  createJayceAthenianThrustMaterial,
  createJayceBodyBoltGeometry,
  createJayceBodyBoltMaterial,
  createJayceChainLightningMaterial,
  createJayceCrescentRibbonGeometry,
  createJayceElectricShockwaveMaterial,
  createJayceSlashMaterial,
  createJayceStormDomeMaterial,
  createJayceVortexRibbonGeometry,
  createSpearMachConeGeometry,
  createThrustHelixGeometry,
} from './jayceVfx3d';
import type { SharedMaterials } from './materials3d';
import { applyHangTimeCurve } from './motionCraft3d';
import {
  bakeVerticalLightAO,
  mergeBatchedGeometries,
  quantizeGeometry,
  remapUvToTrimBand,
} from './meshOptimize3d';
import {
  createCrystalHeartGeometry,
  createDimensionalRiftMaterial,
  createEventHorizonRimMaterial,
  createFlameWispTexture,
  createGothicCoinGeometry,
  createOverheadCrescentGeometries,
  createShockwaveTexture,
  createSlashArcTexture,
  createTrailStreakTexture,
  createVortexAccretionMaterial,
} from './proceduralAssets3d';
import { WORLD_SCALE, type RenderState3D } from './types';
import { createAlchemicalPoolMaterial } from './vfx/kaelVfx3d';
import { createOrbArcTrailMaterial } from './vfx/lyraVfx3d';
import {
  createTsukiVerticalSlashGeometry,
  createTsukiVerticalSlashMaterial,
} from './vfx/tsukiVfx3d';
import {
  createLyraArcaneWaveMaterial,
  createLyraAstrolabeSealMaterial,
  createLyraEclipseDomeMaterial,
  createVaelenBladeFireGeometry,
  createVaelenBladeFireMaterial,
  createVaelenLightStreaksGeometry,
  createVaelenLightStreaksMaterial,
  createVaelenSlashArcGeometry,
  createVaelenSlashMaterial,
  createVaelenSolarBeaconMaterial,
  createVaelenUltimateSealMaterial,
  createVaelenWhirlwindArcGeometry,
  createVaelenWindMaterial,
} from './vaelenVfx3d';

const RITUAL_PILLAR_COLORS = { green: 0x34d399, purple: 0xa855f7, red: 0xe11d48 } as const;

const colorHexCache = new Map<string, number>();
function parseHexColor(color: string, fallback = 0xffffff): number {
  const cached = colorHexCache.get(color);
  if (cached !== undefined) return cached;
  let hex = fallback;
  if (color.length === 7 && color.charCodeAt(0) === 35) {
    const parsed = parseInt(color.slice(1), 16);
    if (Number.isFinite(parsed)) hex = parsed;
  } else if (color.length === 4 && color.charCodeAt(0) === 35) {
    const r = color[1];
    const g = color[2];
    const b = color[3];
    const parsed = parseInt(r + r + g + g + b + b, 16);
    if (Number.isFinite(parsed)) hex = parsed;
  }
  colorHexCache.set(color, hex);
  return hex;
}

function createSharedCrowFeatherGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.22, 0);
  shape.quadraticCurveTo(0, 0.065, 0.24, 0);
  shape.quadraticCurveTo(0, -0.055, -0.22, 0);
  return new THREE.ShapeGeometry(shape, 8);
}

/**
 * Gestiona todos los pools de VFX, proyectiles, gemas, pickups y braseros 3D.
 * Incluye limpieza completa de geometrías y materiales en `dispose()`.
 */
export class VfxPools3D {
  private readonly scene: THREE.Object3D;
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
  private readonly portalLight: THREE.PointLight;
  private readonly cullSphere = new THREE.Sphere();
  private readonly ritualPillarGeoBase: THREE.BufferGeometry;
  private readonly ritualPillarGeoShaft: THREE.BufferGeometry;
  private readonly ritualPillarGeoBowl: THREE.BufferGeometry;
  private readonly ritualPillarGeoRim: THREE.BufferGeometry;
  private readonly ritualPillarGeoCrystal: THREE.BufferGeometry;
  private readonly ritualPillarGeoFlame: THREE.BufferGeometry;
  private readonly ritualPillarGeoTether: THREE.BufferGeometry;
  private readonly portalFlameMeta: Array<{ x: number; y: number; z: number; rotY: number }> = [];

  // Geometrías compartidas por los pools
  private readonly gemGeo = new THREE.OctahedronGeometry(0.18, 0);
  private readonly gemRingGeo = new THREE.TorusGeometry(0.24, 0.018, 6, 16);
  private readonly dashStreakGeo = new THREE.PlaneGeometry(1, 0.24);
  private readonly alchemySealGeo = new THREE.PlaneGeometry(2.1, 2.1);
  private readonly trailPlaneGeo = new THREE.PlaneGeometry(1.15, 0.34);
  private readonly projGeo = new THREE.ConeGeometry(0.1, 0.56, 4);
  private readonly spearGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.05, 6);
  private readonly miniBoltGeo: THREE.TubeGeometry;
  private readonly voltOrbShardGeo = new THREE.OctahedronGeometry(0.17, 0);
  private readonly voltOrbArcGeo: THREE.TubeGeometry;
  private readonly voltCoreMat = new THREE.MeshBasicMaterial({ color: 0x6cd0ff });
  private readonly voltArcMat = new THREE.MeshBasicMaterial({
    color: 0x38a8ff,
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  private readonly energyOrbGeo = new THREE.SphereGeometry(0.16, 12, 12);
  private readonly enemyProjGeo = new THREE.SphereGeometry(0.16, 10, 10);
  private readonly enemyEvilCoreMat = new THREE.MeshStandardMaterial({
    color: 0x24073d,
    emissive: 0x7e22ce,
    emissiveIntensity: 1.35,
    roughness: 0.25,
    metalness: 0.15,
  });
  private readonly enemyEvilFireCoreMat = new THREE.MeshStandardMaterial({
    color: 0x3b0764,
    emissive: 0xa855f7,
    emissiveIntensity: 1.65,
    roughness: 0.2,
    metalness: 0.1,
  });
  // Proyectiles bélicos oscuros del Jefe Final (Arconte del Solsticio): ojiva de hierro/obsidiana + anillo acorazado + brasa carmesí
  private readonly bossOrdnanceCoreGeo = new THREE.OctahedronGeometry(0.24, 0);
  private readonly bossOrdnanceNoseGeo = new THREE.ConeGeometry(0.16, 0.56, 6);
  private readonly bossOrdnanceRingGeo = new THREE.TorusGeometry(0.28, 0.048, 5, 6);
  private readonly bossOrdnanceIronMat = new THREE.MeshStandardMaterial({
    color: 0x221d20,
    emissive: 0x3d090b,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.72,
    flatShading: true,
  });
  private readonly bossOrdnanceRimMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a1e,
    emissive: 0xb91c1c,
    emissiveIntensity: 1.35,
    roughness: 0.3,
    metalness: 0.68,
    flatShading: true,
  });
  private readonly bossOrdnanceEmberMat = new THREE.MeshBasicMaterial({
    color: 0xe85d26,
  });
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
  private readonly overheadCrescentGeos = createOverheadCrescentGeometries();
  // Geometrías 3D volumétricas exclusivas para el remake de VFX de Jayce
  private readonly jayceCrescentGeo = createJayceCrescentRibbonGeometry();
  private readonly jayceCrescentHelixGeo = createHelixArcTubeGeometry();
  private readonly jayceVortexGeo = createJayceVortexRibbonGeometry();
  private readonly jayceMachConeGeo = createSpearMachConeGeometry();
  private readonly jayceThrustHelixA = createThrustHelixGeometry(3.2, 0);
  private readonly jayceThrustHelixB = createThrustHelixGeometry(3.2, Math.PI);
  private readonly jayceChainGeo = createCrossedLightningRibbonGeometry(28);
  private readonly jayceSpearTipGeo = createAthenianSpearTipGeometry();
  private readonly jayceShockRingGeo = new THREE.TorusGeometry(0.42, 0.024, 8, 24);
  // Geometrías refinadas "Athenian Tempest" de Jayce: 1 sola malla cohesiva, calce 1:1 a la hitbox real
  private readonly jayceAthenianSweepGeo = createJayceAthenianArcGeometry(Math.PI * 1.04, 0.34, 0.99, 44, 8, -0.18);
  private readonly jayceAthenianSpinGeo = createJayceAthenianArcGeometry(Math.PI * 1.98, 0.38, 0.99, 56, 8, 0.08);
  private readonly jayceAthenianThrustGeo = createJayceAthenianThrustGeometry();
  // Geometrías 3D del pipeline de 5 pasos + light streaks para los tajos pesados de Vaelen
  private readonly vaelenSlashArcGeo = createVaelenSlashArcGeometry(Math.PI * 1.18, 0.34, 1.04, 44, 8, -0.26);
  private readonly vaelenWindArcGeo = createVaelenSlashArcGeometry(Math.PI * 1.32, 0.24, 1.18, 44, 6, -0.22);
  private readonly vaelenWhirlwindArcGeo = createVaelenWhirlwindArcGeometry(0.32, 1.05, 56, 8);
  private readonly vaelenWhirlwindWindGeo = createVaelenWhirlwindArcGeometry(0.22, 1.2, 56, 6);
  private readonly vaelenLightStreaksGeo = createVaelenLightStreaksGeometry(6);
  private readonly vaelenBladeFireGeo = createVaelenBladeFireGeometry();
  // Arco de estela erosionada corta y fina estrictamente detrás de los Orbes de Eclipse de Lyra
  private readonly orbTrailArcGeo = createVaelenSlashArcGeometry(Math.PI * 0.28, 0.9, 1.06, 18, 4, 0.0);
  // Geometrías verticales exactas del corte descendente de Tsuki (cuerpo 5-step + viento vertical)
  private readonly tsukiVertSlashGeo = createTsukiVerticalSlashGeometry(1.08, 36, 6);
  private readonly tsukiVertWindGeo = createTsukiVerticalSlashGeometry(1.52, 32, 5);
  private readonly boltUnitCylGeo = new THREE.CylinderGeometry(0.82, 1.0, 1.0, 6);
  private readonly ashFlameOuterGeo = new THREE.ConeGeometry(0.18, 0.52, 7);
  private readonly ashFlameBulbGeo = new THREE.SphereGeometry(0.16, 10, 8);
  private readonly ashFlameCoreGeo = new THREE.ConeGeometry(0.095, 0.34, 6);
  private readonly oniRingAGeo = new THREE.RingGeometry(0.56, 0.68, 16, 1, 0, Math.PI * 0.78);
  private readonly oniRingBGeo = new THREE.RingGeometry(0.56, 0.68, 16, 1, Math.PI, Math.PI * 0.78);
  private readonly oniCrossGeo = new THREE.PlaneGeometry(1.45, 0.08);
  private readonly voidCutLineGeo = new THREE.PlaneGeometry(1.75, 0.14);
  private readonly scarDarkGeo = new THREE.PlaneGeometry(1, 0.22);
  private readonly scarGlintGeo = new THREE.PlaneGeometry(1, 0.12);
  private readonly crowFeatherGeo = createSharedCrowFeatherGeometry();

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
    metalness: 0.74,
    flatShading: true,
  });

  // Pools reutilizables
  private readonly projPool: THREE.Group[] = [];
  private readonly bossOrdnancePool: THREE.Group[] = [];
  private readonly energyOrbPool: THREE.Group[] = [];
  private readonly waveProjPool: THREE.Group[] = [];
  private readonly telegraphPool: THREE.Group[] = [];
  private readonly altarPool: THREE.Group[] = [];
  private readonly ritualPillarPool: THREE.Group[] = [];
  private readonly bossPortalGroup: THREE.Group;
  private readonly bossArenaRingGroup: THREE.Group;
  private readonly beamPool: THREE.Group[] = [];
  private readonly vortexPool: THREE.Group[] = [];
  private readonly alchemySealPool: THREE.Mesh[] = [];
  private readonly shadowClonePool: THREE.Group[] = [];
  private readonly ashFlamePool: THREE.Group[] = [];
  private readonly oniExposedPool: THREE.Group[] = [];
  private readonly voidCutPool: THREE.Group[] = [];
  private readonly dashStreakPool: THREE.Mesh[] = [];
  private readonly groundScarPool: THREE.Group[] = [];
  private readonly crowFeatherPool: THREE.Mesh[] = [];
  private readonly lanternWispGroup: THREE.Group;
  private readonly orbPool: THREE.Group[] = [];
  private readonly flaskPool: THREE.Group[] = [];
  private readonly brazierPool: THREE.Group[] = [];
  private readonly pickupPool: THREE.Group[] = [];
  private readonly firePool: THREE.Group[] = [];
  private readonly wavePool: THREE.Mesh[] = [];
  private readonly boltPool: THREE.Group[] = [];
  private readonly slashPool: THREE.Group[] = [];
  private readonly tsukiDownPool: THREE.Group[] = [];
  private readonly jayceSweepPool: THREE.Group[] = [];
  private readonly jayceSpinPool: THREE.Group[] = [];
  private readonly jayceThrustPool: THREE.Group[] = [];
  private readonly jayceChainPool: THREE.Group[] = [];
  private readonly jaycePulsePool: THREE.Group[] = [];
  private readonly vaelenScythePool: THREE.Group[] = [];
  private readonly vaelenWhirlwindPool: THREE.Group[] = [];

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
  private readonly ultVaelenSealMesh: THREE.Mesh;
  private readonly ultAtomicGroup: THREE.Group;
  private readonly ultDimensionGroup: THREE.Group;
  private readonly ultJayceGroup: THREE.Group;
  private readonly jayceVoltAuraGroup: THREE.Group;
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
    beacon: THREE.BufferGeometry;
  };

  // Materiales y geometrías dinámicas propias para liberarlos en dispose
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];

  // Buffers reutilizables para separar proyectiles, tajos, haces y ondas sin asignar arrays por frame
  private readonly normalProjs: RenderState3D['projectiles'] = [];
  private readonly bossOrdnanceProjs: RenderState3D['projectiles'] = [];
  private readonly energyProjs: RenderState3D['projectiles'] = [];
  private readonly waveProjs: RenderState3D['projectiles'] = [];
  private readonly normalSlashes: RenderState3D['slashes'] = [];
  private readonly downSlashes: RenderState3D['slashes'] = [];
  private readonly jayceSweepSlashes: RenderState3D['slashes'] = [];
  private readonly jayceSpinSlashes: RenderState3D['slashes'] = [];
  private readonly vaelenScytheSlashes: RenderState3D['slashes'] = [];
  private readonly vaelenWhirlwindSlashes: RenderState3D['slashes'] = [];
  private readonly normalBeams: RenderState3D['beams'] = [];
  private readonly jayceThrustBeams: RenderState3D['beams'] = [];
  private readonly jayceChainBeams: RenderState3D['beams'] = [];
  private readonly normalWaves: RenderState3D['shockwaves'] = [];
  private readonly jaycePulseWaves: RenderState3D['shockwaves'] = [];

  constructor(
    scene: THREE.Object3D,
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

    // Luz del Portal del Jefe siempre montada en la escena (intensity=0 cuando cerrado)
    // para que NUM_POINT_LIGHTS jamás cambie y no recompilen los shaders al abrir/cruzar el portal
    this.portalLight = new THREE.PointLight(0xff6b1a, 0, 16, 2);
    this.portalLight.position.set(0, -20, 0);
    this.scene.add(this.portalLight);

    // Geometrías compartidas y cuantizadas para los 3 Pilares Rituales (Object Pooling + Mesh Quantization)
    this.ritualPillarGeoBase = this.trackGeo(quantizeGeometry(new THREE.CylinderGeometry(0.68, 0.88, 0.34, 6)));
    this.ritualPillarGeoShaft = this.trackGeo(quantizeGeometry(new THREE.CylinderGeometry(0.36, 0.5, 2.35, 6)));
    this.ritualPillarGeoBowl = this.trackGeo(quantizeGeometry(new THREE.CylinderGeometry(0.56, 0.34, 0.32, 8)));
    this.ritualPillarGeoRim = this.trackGeo(quantizeGeometry(new THREE.TorusGeometry(0.54, 0.04, 8, 20)));
    this.ritualPillarGeoCrystal = this.trackGeo(quantizeGeometry(new THREE.OctahedronGeometry(0.32, 0)));
    this.ritualPillarGeoFlame = this.trackGeo(quantizeGeometry(new THREE.PlaneGeometry(1.15, 2.2)));
    this.ritualPillarGeoTether = this.trackGeo(quantizeGeometry(new THREE.CylinderGeometry(0.07, 0.07, 1, 8, 1, true)));

    // Geometrías eléctricas únicas de Jayce (mini rayo zig-zag para Saetas de Relámpago + anillo quebrado para Égida del Ego)
    this.miniBoltGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.62, 0.0, 0.0),
        new THREE.Vector3(-0.36, 0.06, 0.11),
        new THREE.Vector3(-0.12, -0.05, -0.1),
        new THREE.Vector3(0.14, 0.07, 0.09),
        new THREE.Vector3(0.38, -0.04, -0.08),
        new THREE.Vector3(0.68, 0.0, 0.0),
      ]),
      18,
      0.036,
      5,
      false
    );
    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 0.34 + (i % 2 === 0 ? 0.075 : -0.055);
      arcPts.push(new THREE.Vector3(Math.cos(a) * r, (i % 3 - 1) * 0.045, Math.sin(a) * r));
    }
    this.voltOrbArcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts, true), 24, 0.02, 5, true);
    this.ownedGeometries.push(this.miniBoltGeo, this.voltOrbShardGeo, this.voltOrbArcGeo);
    this.ownedMaterials.push(this.voltCoreMat, this.voltArcMat);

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

    const vaelenSealMat = this.trackMat(createVaelenUltimateSealMaterial());
    this.ultVaelenSealMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(7.2, 7.2)), vaelenSealMat);
    this.ultVaelenSealMesh.rotation.x = -Math.PI * 0.5;
    this.ultVaelenSealMesh.position.y = 0.06;
    this.ultVaelenSealMesh.visible = false;
    this.scene.add(this.ultVaelenSealMesh);

    this.ultAtomicGroup = this.createAtomicDomeGroup();
    this.ultAtomicGroup.visible = false;
    this.scene.add(this.ultAtomicGroup);

    this.ultDimensionGroup = this.createDimensionalRiftGroup();
    this.ultDimensionGroup.visible = false;
    this.scene.add(this.ultDimensionGroup);

    this.ultJayceGroup = this.createJayceExcelsiorGroup();
    this.ultJayceGroup.visible = false;
    this.scene.add(this.ultJayceGroup);

    this.jayceVoltAuraGroup = this.createJayceVoltAuraGroup();
    this.jayceVoltAuraGroup.visible = false;
    this.scene.add(this.jayceVoltAuraGroup);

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

    this.bossPortalGroup = this.buildBossPortalGroup();
    this.bossPortalGroup.visible = false;
    this.scene.add(this.bossPortalGroup);

    this.bossArenaRingGroup = this.buildBossArenaRingGroup();
    this.bossArenaRingGroup.visible = false;
    this.scene.add(this.bossArenaRingGroup);

    // Pre-calentar pool de los 3 Pilares Rituales en el arranque (0 picos de asignación al invocarse el ritual)
    for (let i = 0; i < 3; i++) {
      const p = this.createRitualPillarGroup();
      p.visible = false;
      this.ritualPillarPool.push(p);
    }

    // Brasas ámbar orbitando a Tsuki cuando Farol de Ánimas está equipado (progresión visual en la silueta)
    this.lanternWispGroup = this.buildLanternWispGroup();
    this.lanternWispGroup.visible = false;
    this.scene.add(this.lanternWispGroup);
  }

  /** Muestra temporalmente el portal y anillo del jefe durante el precalentamiento de shaders al inicio */
  public setBossPortalPrewarmVisible(visible: boolean): void {
    this.bossPortalGroup.visible = visible;
    this.bossArenaRingGroup.visible = visible;
    if (this.ritualPillarPool.length > 0) {
      this.ritualPillarPool[0].visible = visible;
    }
  }

  public sync(state: RenderState3D, px: number, pz: number, frustum?: THREE.Frustum): void {
    this.syncUltimates(state, px, pz);
    this.syncHeavenlyScythes(state);
    this.syncOrbs(state, px, pz);
    this.syncSlashes(state);
    this.syncFxLight(state);
    this.syncProjectiles(state);
    this.syncBeams(state);
    this.syncFlasks(state);
    this.syncGems(state, frustum);
    this.syncBraziers(state);
    this.syncPickups(state);
    this.syncFireZones(state);
    this.syncTelegraphs(state);
    this.syncAltars(state);
    this.syncRitualPillars(state);
    this.syncBossPortal(state);
    this.syncBossArena(state);
    this.syncShockwaves(state);
    this.syncBolts(state);
    this.syncVortices(state);
    this.syncAlchemySeals(state);
    this.syncShadowClones(state);
    this.syncAshFlames(state);
    this.syncOniExposed(state);
    this.syncVoidCutThreads(state);
    this.syncLanternWisps(state, px, pz);
    this.syncJayceVoltAura(state, px, pz);
    this.syncDashStreaks(state);
    this.syncGroundScars(state);
    this.syncCrowFeathers(state);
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
      const orbArcMat = this.trackMat(createOrbArcTrailMaterial());
      const orbArcMesh = new THREE.Mesh(this.orbTrailArcGeo, orbArcMat);
      orbArcMesh.renderOrder = 3;
      grp.add(core, ring1, ring2, glowSprite, trailSprite, orbArcMesh);
      grp.userData = { orbArcMat, orbArcMesh };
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
      const orbArcMesh = grp.userData.orbArcMesh as THREE.Mesh;
      const orbArcMat = grp.userData.orbArcMat as THREE.ShaderMaterial;

      if (o.kind === 'electric') {
        orbArcMesh.visible = false;
        // Égida del Ego (Jayce): Punta de Lanza Ateniense 3D orientada tangencialmente + doble arco voltaico + aura HDR
        if (core.geometry !== this.jayceSpearTipGeo) core.geometry = this.jayceSpearTipGeo;
        if (ring1.geometry !== this.voltOrbArcGeo) ring1.geometry = this.voltOrbArcGeo;
        if (ring2.geometry !== this.voltOrbArcGeo) ring2.geometry = this.voltOrbArcGeo;
        const dx = ox - px;
        const dz = oz - pz;
        const d = Math.hypot(dx, dz) || 1;
        // Orientar la punta de lanza siguiendo la tangente exacta de su órbita
        const tangentYaw = Math.atan2(-dx, dz);
        core.scale.set(1.25, 1.15, 1.15);
        core.rotation.set(0.28, tangentYaw, Math.sin(state.elapsed * 14 + i) * 0.14);
        ring1.rotation.set(state.elapsed * 9.5 + i * 1.4, state.elapsed * 6.2, 0);
        ring2.rotation.set(-state.elapsed * 7.8, state.elapsed * 10.4 + i, Math.PI * 0.45);
        ring1.material = this.voltArcMat;
        ring2.material = o.evolved ? this.materials.goldGlow : this.voltCoreMat;
        (core.material as THREE.MeshBasicMaterial).color.setHex(o.evolved ? 0x8ad8ff : 0x5cc4ff);
        const pulse = (o.evolved ? 1.35 : 1.15) + Math.sin(state.elapsed * 22 + i * 2.5) * 0.14;
        glow.scale.set(pulse, pulse, 1);
        (glow.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0x64c4ff : 0x3498f0);
        trail.position.set((dz / d) * 0.52, 0, (-dx / d) * 0.52);
        trail.scale.set(1.05, 1.05, 1);
        (trail.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xf6d38b : 0x6cc8ff);
      } else {
        // Orbes de Eclipse (Lyra)
        if (core.geometry !== this.orbCoreGeo) core.geometry = this.orbCoreGeo;
        if (ring1.geometry !== this.orbHaloGeo) ring1.geometry = this.orbHaloGeo;
        if (ring2.geometry !== this.orbHalo2Geo) ring2.geometry = this.orbHalo2Geo;
        core.scale.setScalar(1);
        core.rotation.set(0, 0, 0);
        ring1.rotation.set(state.elapsed * 4.2 + i, state.elapsed * 3.1, 0);
        ring2.rotation.set(-state.elapsed * 3.5, state.elapsed * 4.8 + i, Math.PI * 0.35);
        ring1.material = o.evolved ? this.materials.goldGlow : this.materials.jadeGlow;
        ring2.material = this.materials.bronze;
        (core.material as THREE.MeshBasicMaterial).color.setHex(o.evolved ? 0xffe4a0 : 0x9cf0e0);
        const pulse = 1.14 + Math.sin(state.elapsed * 10 + i * 2) * 0.1;
        glow.scale.set(pulse, pulse, 1);
        (glow.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xe5aa44 : 0x45bfa8);

        const dx = ox - px;
        const dz = oz - pz;
        const d = Math.hypot(dx, dz) || 1;
        trail.position.set((dz / d) * 0.38, 0, (-dx / d) * 0.38);
        (trail.material as THREE.SpriteMaterial).color.setHex(o.evolved ? 0xe59834 : 0x3ec4aa);

        // Estela orbital corta y delicada estrictamente DETRÁS del orbe, persiguiéndolo en su órbita
        orbArcMesh.visible = true;
        const orbitAngle = Math.atan2(dz, dx);
        const orbitScale = Math.max(0.75, d);
        orbArcMesh.position.set(-dx, 0, -dz);
        // u=1 en createVaelenSlashArcGeometry está en +0.5*arcSpan; con rotY = 0.5*arcSpan - orbitAngle, u=1 cae exacto en el orbe y u=0 detrás
        orbArcMesh.rotation.set(0, Math.PI * 0.14 - orbitAngle, 0);
        orbArcMesh.scale.set(orbitScale, 1, orbitScale);
        orbArcMat.uniforms.uTime.value = state.elapsed;
        orbArcMat.uniforms.uSeed.value = i * 2.17;
        orbArcMat.uniforms.uColorCore.value.setHex(o.evolved ? 0xfff5d4 : 0xe8fff9);
        orbArcMat.uniforms.uColorMid.value.setHex(o.evolved ? 0xf6c358 : 0x56f0d2);
        orbArcMat.uniforms.uColorDeep.value.setHex(o.evolved ? 0x8f5218 : 0x1b5e54);
      }
    });

    for (let i = 0; i < this.orbLights.length; i++) {
      const o = state.orbs[i];
      if (o) {
        this.orbLights[i].position.set(o.x * WORLD_SCALE, 1.25, o.y * WORLD_SCALE);
        this.orbLights[i].color.setHex(
          o.kind === 'electric' ? (o.evolved ? 0xa8e0ff : 0x4ca8ff) : o.evolved ? 0xffc857 : 0x56f0d2
        );
        this.orbLights[i].intensity = o.kind === 'electric' ? (o.evolved ? 6.4 : 5.2) : o.evolved ? 5.4 : 4.2;
      } else {
        this.orbLights[i].intensity = 0;
      }
    }
  }

  private syncSlashes(state: RenderState3D): void {
    this.normalSlashes.length = 0;
    this.downSlashes.length = 0;
    this.jayceSweepSlashes.length = 0;
    this.jayceSpinSlashes.length = 0;
    this.vaelenScytheSlashes.length = 0;
    this.vaelenWhirlwindSlashes.length = 0;
    for (let i = 0; i < state.slashes.length; i++) {
      const sl = state.slashes[i];
      if (sl.style === 'tsuki_down') this.downSlashes.push(sl);
      else if (sl.style === 'jayce_sweep') this.jayceSweepSlashes.push(sl);
      else if (sl.style === 'jayce_spin') this.jayceSpinSlashes.push(sl);
      else if (
        sl.style === 'vaelen_whirlwind' ||
        sl.style === 'tsuki_spin' ||
        sl.style === 'lyra_runic' ||
        sl.style === 'kael_blast' ||
        (sl.style === 'vaelen_scythe' && sl.evolved)
      ) {
        this.vaelenWhirlwindSlashes.push(sl);
      } else if (sl.style === 'vaelen_scythe' || sl.style === 'tsuki_dash') {
        this.vaelenScytheSlashes.push(sl);
      } else this.normalSlashes.push(sl);
    }

    // 0V. Vaelen — Tajo de Guadaña en 5 Pasos (Arc Mesh + UV Slide + Noise Erosion + HDR Edge + Wind Wrap + Light Streaks)
    this.syncPool(this.vaelenScythePool, this.vaelenScytheSlashes.length, () => {
      const grp = new THREE.Group();
      const slashMat = this.trackMat(createVaelenSlashMaterial());
      const windMat = this.trackMat(createVaelenWindMaterial());
      const streakMat = this.trackMat(createVaelenLightStreaksMaterial());
      const mainMesh = new THREE.Mesh(this.vaelenSlashArcGeo, slashMat);
      mainMesh.renderOrder = 4;
      const windMesh = new THREE.Mesh(this.vaelenWindArcGeo, windMat);
      windMesh.position.y = -0.04;
      windMesh.renderOrder = 3;
      const streaksMesh = new THREE.Mesh(this.vaelenLightStreaksGeo, streakMat);
      streaksMesh.position.y = 0.08;
      streaksMesh.renderOrder = 5;
      grp.add(mainMesh, windMesh, streaksMesh);
      this.scene.add(grp);
      return grp;
    });

    this.vaelenScytheSlashes.forEach((s, i) => {
      const grp = this.vaelenScythePool[i];
      const mainMesh = grp.children[0] as THREE.Mesh;
      const windMesh = grp.children[1] as THREE.Mesh;
      const streaksMesh = grp.children[2] as THREE.Mesh;
      const slashMat = mainMesh.material as THREE.ShaderMaterial;
      const windMat = windMesh.material as THREE.ShaderMaterial;
      const streakMat = streaksMesh.material as THREE.ShaderMaterial;

      const progress = Math.max(0, Math.min(1, 1 - s.alpha));
      const expand = 0.92 + progress * 0.18;
      const r = s.radius * WORLD_SCALE * expand;
      grp.position.set(s.x * WORLD_SCALE, 1.08, s.y * WORLD_SCALE);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(0, -s.angle, 0);
      grp.scale.set(r, 1.05, r);

      const seed = (i * 1.73 + Math.abs(s.angle)) % 17.0;
      slashMat.uniforms.uProgress.value = progress;
      slashMat.uniforms.uTime.value = state.elapsed;
      slashMat.uniforms.uSeed.value = seed;
      slashMat.uniforms.uOpacity.value = 1.0;
      const isTsukiDash = s.style === 'tsuki_dash';
      if (s.outerColor) slashMat.uniforms.uColorMid.value.set(s.outerColor);
      else slashMat.uniforms.uColorMid.value.setHex(isTsukiDash ? 0xb8c8e8 : 0xf6b84c);
      if (s.innerColor) slashMat.uniforms.uColorCore.value.set(s.innerColor);
      else slashMat.uniforms.uColorCore.value.setHex(isTsukiDash ? 0xf4f9ff : 0xfff4d6);
      slashMat.uniforms.uColorDeep.value.setHex(isTsukiDash ? 0x8f1f26 : 0x8f2426);

      windMat.uniforms.uProgress.value = progress;
      windMat.uniforms.uTime.value = state.elapsed;
      windMat.uniforms.uSeed.value = seed + 3.1;
      windMat.uniforms.uOpacity.value = 0.95;
      windMat.uniforms.uColorWind.value.setHex(isTsukiDash ? 0xdce8ff : 0xd8c3a5);
      windMat.uniforms.uColorEmber.value.setHex(isTsukiDash ? 0x8f1f26 : 0xc89b54);

      streakMat.uniforms.uProgress.value = progress;
      streakMat.uniforms.uOpacity.value = 0.92;
      streakMat.uniforms.uColor.value.setHex(isTsukiDash ? 0xeef6ff : 0xfff1cc);
      streaksMesh.scale.setScalar(0.85 + progress * 0.35);
      if (isTsukiDash) {
        grp.scale.set(r * 1.12, 0.9, r * 0.62);
      }
    });

    // 0W. Vaelen — Guadaña Evolucionada / Torbellino 360° (5 Pasos en anillo completo + viento + light streaks)
    this.syncPool(this.vaelenWhirlwindPool, this.vaelenWhirlwindSlashes.length, () => {
      const grp = new THREE.Group();
      const slashMat = this.trackMat(createVaelenSlashMaterial());
      const windMat = this.trackMat(createVaelenWindMaterial());
      const streakMat = this.trackMat(createVaelenLightStreaksMaterial());
      const mainMesh = new THREE.Mesh(this.vaelenWhirlwindArcGeo, slashMat);
      mainMesh.renderOrder = 4;
      const windMesh = new THREE.Mesh(this.vaelenWhirlwindWindGeo, windMat);
      windMesh.position.y = -0.05;
      windMesh.renderOrder = 3;
      const streaksMesh = new THREE.Mesh(this.vaelenLightStreaksGeo, streakMat);
      streaksMesh.position.y = 0.1;
      streaksMesh.renderOrder = 5;
      grp.add(mainMesh, windMesh, streaksMesh);
      this.scene.add(grp);
      return grp;
    });

    this.vaelenWhirlwindSlashes.forEach((s, i) => {
      const grp = this.vaelenWhirlwindPool[i];
      const mainMesh = grp.children[0] as THREE.Mesh;
      const windMesh = grp.children[1] as THREE.Mesh;
      const streaksMesh = grp.children[2] as THREE.Mesh;
      const slashMat = mainMesh.material as THREE.ShaderMaterial;
      const windMat = windMesh.material as THREE.ShaderMaterial;
      const streakMat = streaksMesh.material as THREE.ShaderMaterial;

      const progress = Math.max(0, Math.min(1, 1 - s.alpha));
      const expand = 0.88 + progress * 0.22;
      const r = s.radius * WORLD_SCALE * expand;
      grp.position.set(s.x * WORLD_SCALE, 1.02, s.y * WORLD_SCALE);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(0, -s.angle - progress * 2.8, 0);
      grp.scale.set(r, 1.15, r);

      const seed = (i * 2.31 + Math.abs(s.angle)) % 19.0;
      slashMat.uniforms.uProgress.value = progress;
      slashMat.uniforms.uTime.value = state.elapsed;
      slashMat.uniforms.uSeed.value = seed;
      slashMat.uniforms.uOpacity.value = 1.0;
      const isLyra = s.style === 'lyra_runic';
      const isKael = s.style === 'kael_blast';
      const isTsukiSpin = s.style === 'tsuki_spin';
      if (s.outerColor) slashMat.uniforms.uColorMid.value.set(s.outerColor);
      else slashMat.uniforms.uColorMid.value.setHex(isLyra ? 0x56f0d2 : isKael ? 0xe63c3e : isTsukiSpin ? 0xc9d4e8 : 0xffc358);
      if (s.innerColor) slashMat.uniforms.uColorCore.value.set(s.innerColor);
      else slashMat.uniforms.uColorCore.value.setHex(isLyra ? 0xe8fff9 : isKael ? 0xffe6d5 : isTsukiSpin ? 0xf4f9ff : 0xfff6dd);
      slashMat.uniforms.uColorDeep.value.setHex(isLyra ? 0x1b5e54 : isKael ? 0x6b1218 : isTsukiSpin ? 0x8f1f26 : 0x8f2426);

      windMat.uniforms.uProgress.value = progress;
      windMat.uniforms.uTime.value = state.elapsed;
      windMat.uniforms.uSeed.value = seed + 4.7;
      windMat.uniforms.uOpacity.value = 1.0;
      windMat.uniforms.uColorWind.value.setHex(isLyra ? 0x74dec8 : isKael ? 0xff7848 : isTsukiSpin ? 0xdce8ff : 0xd8c3a5);
      windMat.uniforms.uColorEmber.value.setHex(isLyra ? 0x2b8a7a : isKael ? 0x8f2426 : isTsukiSpin ? 0x8f1f26 : 0xc89b54);

      streakMat.uniforms.uProgress.value = progress;
      streakMat.uniforms.uOpacity.value = 1.0;
      streakMat.uniforms.uColor.value.setHex(isLyra ? 0xd8fff6 : isKael ? 0xffd6b0 : isTsukiSpin ? 0xf0f6ff : 0xfff1cc);
      streaksMesh.rotation.y = progress * 3.4;
      streaksMesh.scale.setScalar(0.92 + progress * 0.32);
    });

    // 0A. Jayce Combo 2 — Barrido 180° "Athenian Tempest" (1 sola malla cohesiva, calce 1:1 a la hitbox real)
    this.syncPool(this.jayceSweepPool, this.jayceSweepSlashes.length, () => {
      const grp = new THREE.Group();
      const tempestMat = this.trackMat(createJayceAthenianTempestMaterial(false));
      const sweepMesh = new THREE.Mesh(this.jayceAthenianSweepGeo, tempestMat);
      sweepMesh.renderOrder = 4;
      grp.add(sweepMesh);
      grp.userData = { tempestMat };
      this.scene.add(grp);
      return grp;
    });

    this.jayceSweepSlashes.forEach((s, i) => {
      const grp = this.jayceSweepPool[i];
      const tempestMat = grp.userData.tempestMat as THREE.ShaderMaterial;

      const prog = Math.max(0, Math.min(1, 1 - s.alpha));
      // Calce exacto 1:1 a la hitbox real (sin sobre-expansión)
      const r = s.radius * WORLD_SCALE;
      grp.position.set(s.x * WORLD_SCALE, 1.06, s.y * WORLD_SCALE);
      grp.rotation.order = 'YXZ';
      grp.rotation.set(0.08, -s.angle, 0.04);
      grp.scale.set(r, 1.0, r);

      tempestMat.uniforms.uTime.value = state.elapsed;
      tempestMat.uniforms.uProgress.value = prog;
      tempestMat.uniforms.uSeed.value = (i * 2.13 + Math.abs(s.angle)) % 17.0;
      tempestMat.uniforms.uEvolved.value = s.evolved ? 1.0 : 0.0;
    });

    // 0B. Jayce Combo 1 — Giro 720° "Athenian Tempest" (1 sola malla 360° con doble cola integrada, calce 1:1 a la hitbox)
    this.syncPool(this.jayceSpinPool, this.jayceSpinSlashes.length, () => {
      const grp = new THREE.Group();
      const tempestMat = this.trackMat(createJayceAthenianTempestMaterial(true));
      const spinMesh = new THREE.Mesh(this.jayceAthenianSpinGeo, tempestMat);
      spinMesh.renderOrder = 4;
      grp.add(spinMesh);
      grp.userData = { tempestMat };
      this.scene.add(grp);
      return grp;
    });

    this.jayceSpinSlashes.forEach((s, i) => {
      const grp = this.jayceSpinPool[i];
      const tempestMat = grp.userData.tempestMat as THREE.ShaderMaterial;

      const prog = Math.max(0, Math.min(1, 1 - s.alpha));
      // Calce exacto 1:1 a spinR (cero desborde fuera de la hitbox)
      const r = s.radius * WORLD_SCALE;
      grp.position.set(s.x * WORLD_SCALE, 1.04, s.y * WORLD_SCALE);
      grp.rotation.set(0.06, -s.angle - prog * 4.5, 0);
      grp.scale.set(r, 1.0, r);

      tempestMat.uniforms.uTime.value = state.elapsed;
      tempestMat.uniforms.uProgress.value = prog;
      tempestMat.uniforms.uSeed.value = (i * 1.91 + Math.abs(s.angle)) % 19.0;
      tempestMat.uniforms.uEvolved.value = s.evolved ? 1.0 : 0.0;
    });

    // 1. Media luna VERTICAL aérea dedicada para el corte descendente de Tsuki (5-Step Shader vertical fiel a su tinta + carmesí + filo lunar)
    this.syncPool(this.tsukiDownPool, this.downSlashes.length, () => {
      const grp = new THREE.Group();
      const pivot = new THREE.Group();

      const vertSlashMat = this.trackMat(createTsukiVerticalSlashMaterial());
      const vertWindMat = this.trackMat(createVaelenWindMaterial());
      vertWindMat.uniforms.uColorWind.value.setHex(0xdce8ff);
      vertWindMat.uniforms.uColorEmber.value.setHex(0x8f1f26);

      const slashMesh = new THREE.Mesh(this.tsukiVertSlashGeo, vertSlashMat);
      slashMesh.renderOrder = 4;
      const windMesh = new THREE.Mesh(this.tsukiVertWindGeo, vertWindMat);
      windMesh.position.z = -0.02;
      windMesh.renderOrder = 3;

      pivot.add(slashMesh, windMesh);
      grp.add(pivot);
      grp.userData = { pivot, vertSlashMat, vertWindMat };
      this.scene.add(grp);
      return grp;
    });

    this.downSlashes.forEach((s, i) => {
      const grp = this.tsukiDownPool[i];
      const pivot = grp.userData.pivot as THREE.Group;
      const vertSlashMat = grp.userData.vertSlashMat as THREE.ShaderMaterial;
      const vertWindMat = grp.userData.vertWindMat as THREE.ShaderMaterial;

      const t = 1 - s.alpha;
      const whip = 1 - Math.pow(1 - Math.min(1, t * 1.45), 3);
      const reach3d = Math.max(2.4, s.radius * WORLD_SCALE);

      grp.position.set(s.x * WORLD_SCALE, 0, s.y * WORLD_SCALE);
      grp.rotation.set(0, -s.angle, 0);
      // Inclinación ligera (13°) para leerse siempre nítida desde cámara isométrica, y latigazo rápido hacia abajo
      pivot.rotation.set(0.23, 0, 0.28 - whip * 0.36);
      const stretchX = reach3d * (0.9 + whip * 0.14);
      const heightY = Math.max(0.95, Math.min(1.24, reach3d * 0.33));
      pivot.scale.set(stretchX, heightY, 1);

      const isVoid = s.outerColor === '#4338CA';
      const seed = (i * 1.87 + Math.abs(s.angle)) % 17.0;
      vertSlashMat.uniforms.uProgress.value = t;
      vertSlashMat.uniforms.uTime.value = state.elapsed;
      vertSlashMat.uniforms.uSeed.value = seed;
      vertSlashMat.uniforms.uColorInk.value.setHex(isVoid ? 0x161430 : 0x0e1018);
      vertSlashMat.uniforms.uColorCrimson.value.setHex(isVoid ? 0x6366f1 : 0xa6242c);
      vertSlashMat.uniforms.uColorEdge.value.setHex(isVoid ? 0xe0e7ff : 0xf4f9ff);
      vertSlashMat.uniforms.uOpacity.value = 1.0;

      vertWindMat.uniforms.uProgress.value = t;
      vertWindMat.uniforms.uTime.value = state.elapsed;
      vertWindMat.uniforms.uSeed.value = seed + 2.9;
      vertWindMat.uniforms.uColorWind.value.setHex(isVoid ? 0xa5b4fc : 0xdce8ff);
      vertWindMat.uniforms.uColorEmber.value.setHex(isVoid ? 0x4338ca : 0x8f1f26);
      vertWindMat.uniforms.uOpacity.value = 0.72;
    });

    // 2. Tajos horizontales / circulares (Vaelen, dash horizontal de Tsuki, giro 360° de Sombra del Ronin)
    this.syncPool(this.slashPool, this.normalSlashes.length, () => {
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

    this.normalSlashes.forEach((s, i) => {
      const grp = this.slashPool[i];
      const outer = grp.children[0] as THREE.Mesh;
      const inner = grp.children[1] as THREE.Mesh;
      const oMat = outer.material as THREE.MeshBasicMaterial;
      const iMat = inner.material as THREE.MeshBasicMaterial;
      const targetTex = s.evolved || s.style === 'tsuki_spin' ? this.slashFullTex : this.slashArcTex;
      if (oMat.map !== targetTex) {
        oMat.map = targetTex;
        iMat.map = targetTex;
      }
      grp.position.set(s.x * WORLD_SCALE, 1.05, s.y * WORLD_SCALE);
      const expand = 0.88 + (1 - s.alpha) * 0.22;
      const r = s.radius * WORLD_SCALE * expand;
      grp.rotation.order = 'YXZ';
      grp.rotation.set(0, -s.angle, 0);
      if (s.style === 'tsuki_dash') {
        grp.position.y = 0.96;
        grp.scale.set(r * 1.04, 1, r * 0.56);
      } else if (s.style === 'tsuki_spin') {
        grp.position.y = 0.92;
        grp.rotation.y = -s.angle + (1 - s.alpha) * 5.2;
        grp.scale.set(r * 0.96, 1, r * 0.96);
      } else {
        grp.scale.set(r, 1, r);
      }
      oMat.opacity = Math.max(0, s.alpha * 0.92);
      if (s.outerColor) {
        oMat.color.set(s.outerColor);
      } else {
        oMat.color.setHex(s.evolved ? 0xffbf52 : 0xd99034);
      }
      if (s.innerColor) {
        iMat.color.set(s.innerColor);
      } else {
        iMat.color.setHex(0xfff8eb);
      }
      iMat.opacity = Math.max(0, s.alpha * 0.98);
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
      if (s.innerColor) this.fxLight.color.set(s.innerColor);
      else this.fxLight.color.setHex(0xf0a848);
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
    this.bossOrdnanceProjs.length = 0;
    this.energyProjs.length = 0;
    this.waveProjs.length = 0;
    for (const p of state.projectiles) {
      if (p.isWave) this.waveProjs.push(p);
      else if (p.fromEnemy && p.visual === 'boss_ordnance') this.bossOrdnanceProjs.push(p);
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
        const isFireball = p.radius >= 12;
        const rScale = Math.max(0.95, p.radius / 6.5);
        const pulse = isFireball ? 1 + Math.sin(state.elapsed * 18 + i * 1.9) * 0.12 : 1;
        m.geometry = this.enemyProjGeo;
        m.material = isFireball ? this.enemyEvilFireCoreMat : this.enemyEvilCoreMat;
        m.rotation.set(state.elapsed * (isFireball ? 6 : 3), state.elapsed * 4, 0);
        m.scale.setScalar(rScale * pulse);
        if (isFireball) {
          trail.visible = true;
          trail.scale.set(2.25, 1.6, 1);
          tMat.color.setHex(0x6b21a8);
          tMat.opacity = 0.92;
        } else {
          trail.visible = false;
        }
        halo.visible = true;
        hMat.color.set(p.color || '#7e22ce');
        hMat.opacity = isFireball ? 0.96 : 0.88;
        const hScale = isFireball ? 2.75 * pulse : 1.34;
        halo.scale.set(hScale, hScale, 1);
      } else if (p.visual === 'lightning_bolt') {
        // Saetas de Relámpago (Jayce): punta de lanza voltaica 3D + rayo zig-zag envolvente + estela supersónica HDR
        m.geometry = this.jayceSpearTipGeo;
        m.material = this.voltCoreMat;
        m.rotation.set(state.elapsed * 22 + i * 2.1, 0, 0);
        m.scale.set(1.65, 1.18, 1.18);
        trail.visible = true;
        trail.scale.set(2.35, 1.42, 1);
        tMat.color.setHex(0x60c2ff);
        tMat.opacity = 0.96;
        halo.visible = true;
        hMat.color.setHex(0x88dcff);
        hMat.opacity = 0.92;
        halo.scale.set(1.38, 1.38, 1);
        if (i === 0) {
          this.fxLight.position.set(p.x * WORLD_SCALE, 1.4, p.y * WORLD_SCALE);
          this.fxLight.color.setHex(0x5eb8ff);
          this.fxLight.intensity = 7.2;
        }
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

    // Proyectiles bélicos oscuros del Jefe Final: ojiva blindada de obsidiana + anillo bélico giratorio + humo de pólvora/hollín + estela de brasa
    this.syncPool(this.bossOrdnancePool, this.bossOrdnanceProjs.length, () => {
      const grp = new THREE.Group();
      const warhead = new THREE.Mesh(this.bossOrdnanceNoseGeo, this.bossOrdnanceIronMat);
      warhead.rotation.z = -Math.PI * 0.5;
      warhead.position.x = 0.12;

      const core = new THREE.Mesh(this.bossOrdnanceCoreGeo, this.bossOrdnanceEmberMat);
      core.scale.set(0.62, 0.62, 0.62);
      core.position.x = -0.05;

      const ring = new THREE.Mesh(this.bossOrdnanceRingGeo, this.bossOrdnanceRimMat);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.x = -0.04;

      // Estela oscura de humo bélico / ceniza (NormalBlending para silueta pesada)
      const darkSmoke = new THREE.Mesh(
        this.trailPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.trailStreakTex,
            color: 0x120608,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.82,
            depthWrite: false,
          })
        )
      );
      darkSmoke.rotation.x = -Math.PI * 0.5;
      darkSmoke.position.set(-0.78, -0.02, 0);
      darkSmoke.scale.set(1.85, 1.55, 1);

      // Núcleo incandescente de brasa carmesí/bronce cortando el humo oscuro
      const emberTrail = new THREE.Mesh(
        this.trailPlaneGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            map: this.trailStreakTex,
            color: 0xc2410c,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      emberTrail.rotation.x = -Math.PI * 0.5;
      emberTrail.position.set(-0.66, 0.02, 0);
      emberTrail.scale.set(1.5, 0.72, 1);

      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x991b1b,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(1.45, 1.45, 1);

      grp.add(warhead, core, ring, darkSmoke, emberTrail, halo);
      this.scene.add(grp);
      return grp;
    });
    this.bossOrdnanceProjs.forEach((p, i) => {
      const grp = this.bossOrdnancePool[i];
      const warhead = grp.children[0] as THREE.Mesh;
      const core = grp.children[1] as THREE.Mesh;
      const ring = grp.children[2] as THREE.Mesh;
      const emberTrail = grp.children[4] as THREE.Mesh;
      const halo = grp.children[5] as THREE.Sprite;

      const ang = Math.atan2(p.vy, p.vx);
      const pulse = 1 + Math.sin(state.elapsed * 16 + i * 2.1) * 0.1;
      const rScale = Math.max(1.05, p.radius / 8.5);
      grp.position.set(p.x * WORLD_SCALE, 1.06, p.y * WORLD_SCALE);
      grp.rotation.y = -ang;
      grp.scale.setScalar(rScale);

      warhead.rotation.x = state.elapsed * 9 + i;
      core.scale.setScalar(0.58 * pulse);
      ring.rotation.x = state.elapsed * 11 + i * 1.4;
      ring.rotation.z = state.elapsed * 4.5;

      const isCrimson = p.color === '#B91C1C';
      (emberTrail.material as THREE.MeshBasicMaterial).color.setHex(isCrimson ? 0xb91c1c : 0xc87d28);
      (halo.material as THREE.SpriteMaterial).color.setHex(isCrimson ? 0x8f1d1f : 0xa15a1c);
      halo.scale.set(1.42 * pulse, 1.42 * pulse, 1);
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
    this.normalBeams.length = 0;
    this.jayceThrustBeams.length = 0;
    this.jayceChainBeams.length = 0;
    for (let i = 0; i < state.beams.length; i++) {
      const b = state.beams[i];
      if (b.style === 'jayce_thrust') this.jayceThrustBeams.push(b);
      else if (b.style === 'jayce_chain') this.jayceChainBeams.push(b);
      else this.normalBeams.push(b);
    }

    // 1. Estocada Voltaica "Athenian Tempest" de Jayce: 1 sola malla cruzada ojival limpia, calce 1:1 a la hitbox real
    this.syncPool(this.jayceThrustPool, this.jayceThrustBeams.length, () => {
      const grp = new THREE.Group();
      const thrustMat = this.trackMat(createJayceAthenianThrustMaterial());
      const thrustMesh = new THREE.Mesh(this.jayceAthenianThrustGeo, thrustMat);
      thrustMesh.renderOrder = 4;
      grp.add(thrustMesh);
      grp.userData = { thrustMat };
      this.scene.add(grp);
      return grp;
    });

    this.jayceThrustBeams.forEach((b, i) => {
      const grp = this.jayceThrustPool[i];
      const prog = Math.max(0, Math.min(1, 1 - b.alpha));
      // Calce exacto 1:1 con length y ancho real de la estocada
      const len3d = b.length * WORLD_SCALE;
      const w3d = Math.max(0.42, b.width * WORLD_SCALE * 1.55);
      const midX = (b.x + Math.cos(b.angle) * (b.length * 0.5)) * WORLD_SCALE;
      const midZ = (b.y + Math.sin(b.angle) * (b.length * 0.5)) * WORLD_SCALE;

      grp.position.set(midX, 1.12, midZ);
      grp.rotation.y = -b.angle;
      grp.scale.set(len3d, w3d, w3d);

      const thrustMat = grp.userData.thrustMat as THREE.ShaderMaterial;
      thrustMat.uniforms.uTime.value = state.elapsed;
      thrustMat.uniforms.uProgress.value = prog;
      thrustMat.uniforms.uSeed.value = (i * 2.37 + Math.abs(b.angle)) % 17.0;
      thrustMat.uniforms.uEvolved.value = b.evolved ? 1.0 : 0.0;
    });

    // 2. Arcos de Relámpago Encadenado 3D (Estocada en Cadena / Ascensión Voltaica): cinta cruzada 3D con Vertex Displacement quebrado
    this.syncPool(this.jayceChainPool, this.jayceChainBeams.length, () => {
      const grp = new THREE.Group();
      const arcMat = this.trackMat(createJayceChainLightningMaterial());
      const arcMesh = new THREE.Mesh(this.jayceChainGeo, arcMat);
      const secondaryMat = this.trackMat(createJayceChainLightningMaterial());
      const secondaryArc = new THREE.Mesh(this.jayceChainGeo, secondaryMat);
      secondaryArc.scale.set(1, 0.7, 0.7);
      const endBurst = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x9cdbff,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      endBurst.position.x = 0.5;
      grp.add(arcMesh, secondaryArc, endBurst);
      grp.userData = { arcMat, secondaryMat, endBurst };
      this.scene.add(grp);
      return grp;
    });

    this.jayceChainBeams.forEach((b, i) => {
      const grp = this.jayceChainPool[i];
      const len3d = Math.max(0.2, b.length * WORLD_SCALE);
      const w3d = Math.max(0.24, b.width * WORLD_SCALE * 1.15);
      const midX = (b.x + Math.cos(b.angle) * (b.length * 0.5)) * WORLD_SCALE;
      const midZ = (b.y + Math.sin(b.angle) * (b.length * 0.5)) * WORLD_SCALE;

      grp.position.set(midX, 1.16, midZ);
      grp.rotation.y = -b.angle;
      grp.scale.set(len3d, w3d, w3d);

      const arcMat = grp.userData.arcMat as THREE.ShaderMaterial;
      const secondaryMat = grp.userData.secondaryMat as THREE.ShaderMaterial;
      const endBurst = grp.userData.endBurst as THREE.Sprite;

      arcMat.uniforms.uTime.value = state.elapsed;
      arcMat.uniforms.uSeed.value = (i + 1) * 3.71;
      arcMat.uniforms.uAlpha.value = Math.min(1, b.alpha * 1.35);
      arcMat.uniforms.uEvolved.value = b.evolved ? 1.0 : 0.0;

      secondaryMat.uniforms.uTime.value = state.elapsed * 1.15;
      secondaryMat.uniforms.uSeed.value = (i + 1) * 9.17 + 4.2;
      secondaryMat.uniforms.uAlpha.value = Math.min(1, b.alpha * 1.1) * 0.72;
      secondaryMat.uniforms.uEvolved.value = b.evolved ? 1.0 : 0.0;

      const invX = 1 / Math.max(0.25, len3d);
      const invY = 1 / Math.max(0.25, w3d);
      const burstS = (0.95 + (1 - b.alpha) * 0.7) * b.alpha;
      endBurst.scale.set(burstS * invX, burstS * invY, 1);
      (endBurst.material as THREE.SpriteMaterial).opacity = b.alpha * 0.92;
    });

    // 3. Haces estándar (Lyra, etc.)
    this.syncPool(this.beamPool, this.normalBeams.length, () => {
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

    this.normalBeams.forEach((b, i) => {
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
      if (b.colorOuter) {
        (outer.material as THREE.MeshBasicMaterial).color.set(b.colorOuter);
      } else {
        (outer.material as THREE.MeshBasicMaterial).color.setHex(b.evolved ? 0xffcf60 : 0x56f0d2);
      }
      if (b.colorCore) {
        (core.material as THREE.MeshBasicMaterial).color.set(b.colorCore);
      } else {
        (core.material as THREE.MeshBasicMaterial).color.setHex(0xf2fffb);
      }
      (outer.material as THREE.MeshBasicMaterial).opacity = b.alpha * 0.72;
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

  private syncGems(state: RenderState3D, frustum?: THREE.Frustum): void {
    const rawCount = Math.min(state.gems.length, 256);
    let visibleCount = 0;
    let ringCount = 0;

    for (let i = 0; i < rawCount; i++) {
      const g = state.gems[i];
      const gx = g.x * WORLD_SCALE;
      const gz = g.y * WORLD_SCALE;
      if (frustum) {
        this.cullSphere.center.set(gx, 0.5, gz);
        this.cullSphere.radius = 1.25;
        if (!frustum.intersectsSphere(this.cullSphere)) continue;
      }
      const bob = Math.sin(state.elapsed * 4.5 + i * 0.9) * 0.1;
      const isLarge = g.tier === 'large';
      const isMed = g.tier === 'med';
      const baseScale = isLarge ? 1.38 : isMed ? 1.06 : 0.82;

      // Crystal shard
      this.instDummy.position.set(gx, 0.48 + bob, gz);
      this.instDummy.rotation.set(0, state.elapsed * 2.8 + i, 0);
      this.instDummy.scale.set(0.75 * baseScale, 1.65 * baseScale, 0.75 * baseScale);
      this.instDummy.updateMatrix();
      this.gemShardIM.setMatrixAt(visibleCount, this.instDummy.matrix);
      this.instColor.setHex(isLarge ? 0xffd46b : isMed ? 0x7cf7e4 : 0x52e0c4);
      this.gemShardIM.setColorAt(visibleCount, this.instColor);

      // Ground glow pool
      const glowScale = isLarge ? 1.35 : isMed ? 1.05 : 0.8;
      this.instDummy.position.set(gx, 0.04, gz);
      this.instDummy.rotation.set(0, 0, 0);
      this.instDummy.scale.set(glowScale, 1, glowScale);
      this.instDummy.updateMatrix();
      this.gemGlowIM.setMatrixAt(visibleCount, this.instDummy.matrix);
      this.gemGlowIM.setColorAt(visibleCount, this.instColor);
      visibleCount++;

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

    this.gemShardIM.count = visibleCount;
    this.gemGlowIM.count = visibleCount;
    this.gemRingIM.count = ringCount;
    if (visibleCount > 0) {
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
      const poolShaderMat = this.trackMat(createAlchemicalPoolMaterial());
      const emberPool = new THREE.Mesh(this.fireRingGeo, poolShaderMat);
      emberPool.rotation.x = -Math.PI * 0.5;
      emberPool.renderOrder = 2;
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
      grp.userData = { poolShaderMat };
      this.scene.add(grp);
      return grp;
    });

    state.fireZones.forEach((f, i) => {
      const grp = this.firePool[i];
      grp.position.set(f.x * WORLD_SCALE, 0.05, f.y * WORLD_SCALE);
      const r = f.radius * WORLD_SCALE;
      grp.scale.set(r, 1, r);
      const isAcid = f.color === '#34D399';
      const poolMat = grp.userData.poolShaderMat as THREE.ShaderMaterial;
      poolMat.uniforms.uTime.value = state.elapsed + i * 1.3;
      poolMat.uniforms.uAlpha.value = Math.min(1, f.alpha * 1.15);
      if (isAcid) {
        poolMat.uniforms.uColorCore.value.setHex(0xd8ffe6);
        poolMat.uniforms.uColorMid.value.setHex(0x34d399);
        poolMat.uniforms.uColorDeep.value.setHex(0x0f4c3a);
      } else {
        poolMat.uniforms.uColorCore.value.setHex(0xffe0b8);
        poolMat.uniforms.uColorMid.value.setHex(0xe63c3e);
        poolMat.uniforms.uColorDeep.value.setHex(0x5c0f16);
      }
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
    const inBossArena = Boolean(state.bossArena?.active);
    state.telegraphs.forEach((tg, i) => {
      const grp = this.telegraphPool[i];
      grp.position.set(tg.x * WORLD_SCALE, 0.06, tg.y * WORLD_SCALE);
      const r = tg.radius * WORLD_SCALE;
      grp.scale.set(r, 1, r);
      const border = grp.children[0] as THREE.Mesh;
      const fill = grp.children[1] as THREE.Mesh;
      const p = Math.max(0.05, Math.min(1, tg.progress));
      fill.scale.set(p, p, 1);
      (border.material as THREE.MeshBasicMaterial).color.setHex(inBossArena ? 0xf5f2eb : 0xff2b4a);
      const fMat = fill.material as THREE.MeshBasicMaterial;
      fMat.color.setHex(inBossArena ? 0xf6b94c : 0xe11d48);
      fMat.opacity = 0.22 + p * 0.44;
    });
  }

  private syncAltars(state: RenderState3D): void {
    // Remake visual de los Altares de Bufos: Relicario Gótico-Alquímico con Astrolabio y Haz de Luz
    this.syncPool(this.altarPool, state.altars.length, () => {
      const grp = new THREE.Group();

      // Basamento escalonado octogonal + contrafuertes góticos + anillos de bronce
      const plinthLow = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.84, 1.02, 0.28, 8)),
        this.materials.obsidian
      );
      plinthLow.position.y = 0.14;
      plinthLow.castShadow = true;
      plinthLow.receiveShadow = true;

      const plinthMid = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.56, 0.72, 0.82, 8)),
        this.materials.slateStone
      );
      plinthMid.position.y = 0.68;
      plinthMid.castShadow = true;

      const trimBot = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(0.76, 0.036, 8, 24)),
        this.materials.bronze
      );
      trimBot.rotation.x = Math.PI * 0.5;
      trimBot.position.y = 0.29;

      const trimTop = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(0.58, 0.042, 8, 24)),
        this.materials.bronze
      );
      trimTop.rotation.x = Math.PI * 0.5;
      trimTop.position.y = 1.09;

      grp.add(plinthLow, plinthMid, trimBot, trimTop);

      const buttressGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.76, 0.28));
      for (let b = 0; b < 4; b++) {
        const ang = (Math.PI * 2 * b) / 4 + Math.PI * 0.25;
        const fin = new THREE.Mesh(buttressGeo, this.materials.obsidian);
        fin.position.set(Math.cos(ang) * 0.64, 0.54, Math.sin(ang) * 0.64);
        fin.rotation.y = -ang;
        grp.add(fin);
      }

      // Relicario Astrolabio flotante (núcleo dorado + 2 anillos giroscópicos)
      const relicGroup = new THREE.Group();
      relicGroup.position.y = 1.82;
      const crystal = new THREE.Mesh(this.altarCrystalGeo, this.materials.goldGlow);
      const gyroA = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(0.5, 0.028, 8, 26)),
        this.materials.bronze
      );
      const gyroB = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(0.38, 0.022, 8, 24)),
        this.materials.goldGlow
      );
      relicGroup.add(crystal, gyroA, gyroB);
      grp.add(relicGroup);

      // Haz vertical de luz dorada al cargar el altar
      const beamMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf6d38b,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const lightPillar = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.24, 0.52, 4.6, 14, 1, true)),
        beamMat
      );
      lightPillar.position.y = 2.4;
      grp.add(lightPillar);

      // Sello alquímico en el suelo + anillo de progreso
      const sealMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.alchemySealTex,
          color: 0xf6d38b,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const sealMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.05, 2.05)), sealMat);
      sealMesh.rotation.x = -Math.PI * 0.5;
      sealMesh.position.y = 0.03;

      const outerRing = new THREE.Mesh(
        this.altarRingGeo,
        this.trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xf6d38b,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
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

      const haloSprite = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xf6d38b,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      haloSprite.position.y = 1.82;
      haloSprite.scale.set(2.2, 2.2, 1);

      grp.add(sealMesh, outerRing, progDisc, haloSprite);
      grp.userData = {
        relicGroup,
        crystal,
        gyroA,
        gyroB,
        lightPillar,
        beamMat,
        sealMesh,
        sealMat,
        outerRing,
        progDisc,
        haloSprite,
      };
      this.scene.add(grp);
      return grp;
    });

    state.altars.forEach((a, i) => {
      const grp = this.altarPool[i];
      grp.position.set(a.x * WORLD_SCALE, 0, a.y * WORLD_SCALE);
      const r = a.radius * WORLD_SCALE;
      const ud = grp.userData;
      const t = state.elapsed;

      (ud.relicGroup as THREE.Group).position.y = 1.82 + Math.sin(t * 3.4) * 0.14;
      (ud.crystal as THREE.Mesh).rotation.y = t * 2.4;
      (ud.gyroA as THREE.Mesh).rotation.set(t * 1.4, t * 1.9, 0.4);
      (ud.gyroB as THREE.Mesh).rotation.set(-t * 2.1, t * 1.1, -0.5);

      const p = Math.max(0.06, a.progress);
      (ud.outerRing as THREE.Mesh).scale.set(r, r, 1);
      (ud.progDisc as THREE.Mesh).scale.set(r * p, r * p, 1);
      ((ud.progDisc as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.14 + a.progress * 0.44;
      (ud.sealMesh as THREE.Mesh).scale.set(r, r, 1);
      (ud.sealMesh as THREE.Mesh).rotation.z = t * (0.45 + a.progress * 1.4);
      (ud.sealMat as THREE.MeshBasicMaterial).opacity = 0.34 + a.progress * 0.42;

      const pillar = ud.lightPillar as THREE.Mesh;
      pillar.scale.set(0.75 + a.progress * 0.65, 0.5 + a.progress * 0.85, 0.75 + a.progress * 0.65);
      (ud.beamMat as THREE.MeshBasicMaterial).opacity = 0.08 + a.progress * 0.34;
      const halo = ud.haloSprite as THREE.Sprite;
      const hs = 2.0 + a.progress * 1.4 + Math.sin(t * 6) * 0.18;
      halo.scale.set(hs, hs, 1);
    });
  }

  private createRitualPillarGroup(): THREE.Group {
    const grp = new THREE.Group();

    // Obelisco gótico alto con brasero ritual en la cima (geometrías compartidas cuantizadas)
    const base = new THREE.Mesh(this.ritualPillarGeoBase, this.materials.obsidian);
    base.position.y = 0.17;
    base.castShadow = true;

    const shaft = new THREE.Mesh(this.ritualPillarGeoShaft, this.materials.slateStone);
    shaft.position.y = 1.5;
    shaft.castShadow = true;

    const crownBowl = new THREE.Mesh(this.ritualPillarGeoBowl, this.materials.obsidian);
    crownBowl.position.y = 2.78;

    const crownRim = new THREE.Mesh(this.ritualPillarGeoRim, this.materials.bronze);
    crownRim.rotation.x = Math.PI * 0.5;
    crownRim.position.y = 2.94;

    const crystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x34d399,
        emissiveIntensity: 0.7,
        roughness: 0.2,
        metalness: 0.3,
      })
    );
    const crystal = new THREE.Mesh(this.ritualPillarGeoCrystal, crystalMat);
    crystal.position.y = 3.45;

    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.flameWispTex,
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const flameA = new THREE.Mesh(this.ritualPillarGeoFlame, flameMat);
    flameA.position.y = 3.75;
    const flameB = new THREE.Mesh(this.ritualPillarGeoFlame, flameMat);
    flameB.position.y = 3.75;
    flameB.rotation.y = Math.PI * 0.5;

    const glowMat = this.trackMat(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0x34d399,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.position.y = 3.5;
    glowSprite.scale.set(2.4, 2.4, 1);

    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerRing = new THREE.Mesh(this.altarRingGeo, ringMat);
    outerRing.rotation.x = -Math.PI * 0.5;
    outerRing.position.y = 0.05;

    const discMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const progDisc = new THREE.Mesh(this.altarDiscGeo, discMat);
    progDisc.rotation.x = -Math.PI * 0.5;
    progDisc.position.y = 0.04;

    const tetherMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const tether = new THREE.Mesh(this.ritualPillarGeoTether, tetherMat);
    tether.visible = false;

    grp.add(base, shaft, crownBowl, crownRim, crystal, flameA, flameB, glowSprite, outerRing, progDisc, tether);
    grp.userData = {
      crystal,
      crystalMat,
      flameA,
      flameB,
      flameMat,
      glowSprite,
      glowMat,
      outerRing,
      ringMat,
      progDisc,
      discMat,
      tether,
      tetherMat,
    };
    this.scene.add(grp);
    return grp;
  }

  private syncRitualPillars(state: RenderState3D): void {
    while (this.ritualPillarPool.length < state.ritualPillars.length) {
      this.ritualPillarPool.push(this.createRitualPillarGroup());
    }
    for (let i = state.ritualPillars.length; i < this.ritualPillarPool.length; i++) {
      this.ritualPillarPool[i].visible = false;
    }

    for (let i = 0; i < state.ritualPillars.length; i++) {
      const rp = state.ritualPillars[i];
      const grp = this.ritualPillarPool[i];
      grp.visible = true;
      const wx = rp.x * WORLD_SCALE;
      const wz = rp.y * WORLD_SCALE;
      grp.position.set(wx, 0, wz);

      const hex = RITUAL_PILLAR_COLORS[rp.id];
      const ud = grp.userData;
      const t = state.elapsed;
      const r = rp.radius * WORLD_SCALE;

      (ud.crystalMat as THREE.MeshStandardMaterial).emissive.setHex(hex);
      (ud.crystalMat as THREE.MeshStandardMaterial).emissiveIntensity = rp.ignited ? 1.8 : 0.45 + rp.progress * 1.0;
      (ud.crystal as THREE.Mesh).rotation.y = t * (rp.ignited ? 3.4 : 1.5);
      (ud.crystal as THREE.Mesh).position.y = 3.42 + Math.sin(t * 4.2 + i) * 0.14;

      (ud.flameMat as THREE.MeshBasicMaterial).color.setHex(hex);
      (ud.flameMat as THREE.MeshBasicMaterial).opacity = rp.ignited ? 0.9 : rp.progress * 0.55;
      const fScale = rp.ignited ? 1.05 + Math.sin(t * 14 + i) * 0.14 : 0.4 + rp.progress * 0.6;
      (ud.flameA as THREE.Mesh).scale.set(fScale, fScale, 1);
      (ud.flameB as THREE.Mesh).scale.set(fScale, fScale, 1);

      (ud.glowMat as THREE.SpriteMaterial).color.setHex(hex);
      (ud.glowMat as THREE.SpriteMaterial).opacity = rp.ignited ? 0.85 : 0.25 + rp.progress * 0.45;
      const gs = rp.ignited ? 3.6 + Math.sin(t * 9 + i) * 0.35 : 1.8 + rp.progress * 1.2;
      (ud.glowSprite as THREE.Sprite).scale.set(gs, gs, 1);

      (ud.ringMat as THREE.MeshBasicMaterial).color.setHex(hex);
      (ud.discMat as THREE.MeshBasicMaterial).color.setHex(hex);
      (ud.outerRing as THREE.Mesh).scale.set(r, r, 1);
      const fill = rp.ignited ? 1.0 : Math.max(0.08, rp.progress);
      (ud.progDisc as THREE.Mesh).scale.set(r * fill, r * fill, 1);
      (ud.discMat as THREE.MeshBasicMaterial).opacity = rp.ignited ? 0.28 : 0.12 + rp.progress * 0.4;

      // Enlace energético desde la cima del pilar encendido hasta el Portal central
      const tether = ud.tether as THREE.Mesh;
      if (rp.ignited) {
        const tx = rp.portalX * WORLD_SCALE - wx;
        const tz = rp.portalY * WORLD_SCALE - wz;
        const ty = -1.2; // desde 3.45 hacia ~2.25 del arco del portal
        const len = Math.hypot(tx, ty, tz);
        tether.visible = len > 0.1;
        tether.position.set(tx * 0.5, 3.45 + ty * 0.5, tz * 0.5);
        tether.scale.set(1 + Math.sin(t * 12 + i) * 0.25, len, 1 + Math.sin(t * 12 + i) * 0.25);
        this.instDummy.position.set(0, 0, 0);
        this.instDummy.lookAt(tx, ty, tz);
        tether.quaternion.copy(this.instDummy.quaternion);
        tether.rotateX(Math.PI * 0.5);
        (ud.tetherMat as THREE.MeshBasicMaterial).color.setHex(hex);
        (ud.tetherMat as THREE.MeshBasicMaterial).opacity = 0.52 + Math.sin(t * 10 + i) * 0.16;
      } else {
        tether.visible = false;
      }
    }
  }

  private buildBossPortalGroup(): THREE.Group {
    // Portal Místico Prendido Fuego (Draw Call Batching + Trim Sheet + Light Baking + InstancedMesh de llamas)
    const grp = new THREE.Group();

    // Fusionar los 2 pilares + arco de obsidiana + ribete de bronce en 1 solo mesh con Trim Sheet PBR + AO horneado
    const leftPillar = remapUvToTrimBand(new THREE.BoxGeometry(0.62, 3.4, 0.72), 0, 4);
    leftPillar.translate(-1.65, 1.7, 0);
    const rightPillar = remapUvToTrimBand(new THREE.BoxGeometry(0.62, 3.4, 0.72), 0, 4);
    rightPillar.translate(1.65, 1.7, 0);
    const archStone = remapUvToTrimBand(new THREE.TorusGeometry(1.65, 0.34, 10, 24, Math.PI), 2, 4);
    archStone.translate(0, 3.35, 0);
    const archTrim = remapUvToTrimBand(new THREE.TorusGeometry(1.62, 0.08, 8, 24, Math.PI), 1, 4);
    archTrim.translate(0, 3.35, 0.24);

    const archBatchedGeo = mergeBatchedGeometries([leftPillar, rightPillar, archStone, archTrim]);
    bakeVerticalLightAO(archBatchedGeo, 0.0, 5.2, 0.62, 1.05, 0xffffff);
    this.ownedGeometries.push(archBatchedGeo);
    const archMesh = new THREE.Mesh(archBatchedGeo, this.materials.gothicTrim);
    archMesh.matrixAutoUpdate = false;
    archMesh.updateMatrix();

    const keystone = new THREE.Mesh(
      this.trackGeo(quantizeGeometry(new THREE.OctahedronGeometry(0.42, 0))),
      this.materials.crimsonGlow
    );
    keystone.position.set(0, 5.05, 0.14);

    // Vórtice interior del portal
    const vortexMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.alchemySealTex,
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const vortexDisc = new THREE.Mesh(this.trackGeo(quantizeGeometry(new THREE.PlaneGeometry(3.2, 4.4))), vortexMat);
    vortexDisc.position.set(0, 2.35, 0);

    const darkCoreMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x16071c,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
      })
    );
    const darkCore = new THREE.Mesh(this.trackGeo(quantizeGeometry(new THREE.CircleGeometry(1.45, 24))), darkCoreMat);
    darkCore.scale.set(1.0, 1.45, 1);
    darkCore.position.set(0, 2.25, -0.04);

    // Corona de 12 lenguas de fuego místico agrupadas en 1 solo InstancedMesh (12 draw calls -> 1)
    const flameGeo = this.trackGeo(quantizeGeometry(new THREE.PlaneGeometry(1.15, 2.05)));
    const flameMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.flameWispTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const flameIM = new THREE.InstancedMesh(flameGeo, flameMat, 12);
    const fireColors = [0xff6b1a, 0xff3b1f, 0xfde68a, 0xa855f7];
    this.portalFlameMeta.length = 0;
    for (let f = 0; f < 12; f++) {
      const ang = (Math.PI * f) / 11;
      const fx = Math.cos(ang) * 1.85;
      const fy = f === 0 || f === 11 ? 1.2 : 2.8 + Math.sin(ang) * 2.15;
      const fz = (f % 2 === 0 ? 1 : -1) * 0.22;
      const rotY = ((f % 3) - 1) * 0.35;
      this.portalFlameMeta.push({ x: fx, y: fy, z: fz, rotY });
      this.instDummy.position.set(fx, fy, fz);
      this.instDummy.rotation.set(0, rotY, 0);
      this.instDummy.scale.set(1, 1, 1);
      this.instDummy.updateMatrix();
      flameIM.setMatrixAt(f, this.instDummy.matrix);
      this.instColor.setHex(fireColors[f % fireColors.length]);
      flameIM.setColorAt(f, this.instColor);
    }
    flameIM.instanceMatrix.needsUpdate = true;
    if (flameIM.instanceColor) flameIM.instanceColor.needsUpdate = true;
    flameIM.computeBoundingSphere();

    // Sello ardiente en el suelo del portal
    const floorRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.alchemySealTex,
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const floorSeal = new THREE.Mesh(this.trackGeo(quantizeGeometry(new THREE.PlaneGeometry(4.6, 4.6))), floorRingMat);
    floorSeal.rotation.x = -Math.PI * 0.5;
    floorSeal.position.y = 0.05;

    grp.add(archMesh, keystone, darkCore, vortexDisc, flameIM, floorSeal);
    grp.userData = { vortexDisc, keystone, flameIM, floorSeal };
    return grp;
  }

  private syncBossPortal(state: RenderState3D): void {
    const portal = state.bossPortal;
    if (!portal) {
      this.bossPortalGroup.visible = false;
      this.portalLight.intensity = 0;
      return;
    }
    this.bossPortalGroup.visible = true;
    const t = state.elapsed;
    const op = Math.max(0.05, portal.openProgress);
    const px = portal.x * WORLD_SCALE;
    const pz = portal.y * WORLD_SCALE;
    this.bossPortalGroup.position.set(px, 0, pz);
    this.bossPortalGroup.scale.set(op, op, op);

    const ud = this.bossPortalGroup.userData;
    (ud.vortexDisc as THREE.Mesh).rotation.z = t * 1.9;
    (ud.keystone as THREE.Mesh).rotation.y = t * 3.0;
    (ud.floorSeal as THREE.Mesh).rotation.z = -t * 1.1;

    this.portalLight.position.set(px, 2.6 * op, pz + 1.2 * op);
    this.portalLight.intensity = (24 + Math.sin(t * 16) * 5.5) * op;

    const flameIM = ud.flameIM as THREE.InstancedMesh;
    for (let i = 0; i < this.portalFlameMeta.length; i++) {
      const m = this.portalFlameMeta[i];
      const s = 0.88 + Math.sin(t * 13 + i * 1.4) * 0.24;
      const sy = 0.92 + Math.cos(t * 15 + i) * 0.28;
      this.instDummy.position.set(m.x, m.y, m.z);
      this.instDummy.rotation.set(0, m.rotY, 0);
      this.instDummy.scale.set(s, sy, 1);
      this.instDummy.updateMatrix();
      flameIM.setMatrixAt(i, this.instDummy.matrix);
    }
    flameIM.instanceMatrix.needsUpdate = true;
  }

  private buildBossArenaRingGroup(): THREE.Group {
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.975, 1.0, 64)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf6d38b,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.06;

    const outerGlow = new THREE.Mesh(
      this.trackGeo(new THREE.RingGeometry(0.94, 1.02, 64)),
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf5f2eb,
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      )
    );
    outerGlow.rotation.x = -Math.PI * 0.5;
    outerGlow.position.y = 0.05;

    grp.add(ring, outerGlow);
    return grp;
  }

  private syncBossArena(state: RenderState3D): void {
    const arena = state.bossArena;
    if (!arena || !arena.active) {
      this.bossArenaRingGroup.visible = false;
      return;
    }
    this.bossArenaRingGroup.visible = true;
    const r = arena.radius * WORLD_SCALE;
    this.bossArenaRingGroup.position.set(arena.centerX * WORLD_SCALE, 0, arena.centerY * WORLD_SCALE);
    this.bossArenaRingGroup.scale.set(r, 1, r);
    this.bossArenaRingGroup.rotation.y = state.elapsed * 0.12;
  }

  private syncUltimates(state: RenderState3D, px: number, pz: number): void {
    const ult = state.ultimate;
    if (!ult) {
      this.ultAuraGroup.visible = false;
      this.ultScytheGroup.visible = false;
      this.ultVaelenSealMesh.visible = false;
      this.ultAtomicGroup.visible = false;
      this.ultDimensionGroup.visible = false;
      this.ultJayceGroup.visible = false;
      this.ultAlchemyMesh.visible = false;
      return;
    }
    const uColor =
      ult.characterId === 'lyra'
        ? 0x56f0d2
        : ult.characterId === 'kael'
          ? 0xe63c3e
          : ult.characterId === 'tsuki'
            ? 0xdce4f2
            : ult.characterId === 'jayce'
              ? 0x60c2ff
              : 0xfde68a;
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

    // Vaelen: Sello Alquímico Solar HDR en el suelo (Ash & Cinder) + Hoz Milagrosa con Blade Fire & Hang Time
    this.ultVaelenSealMesh.visible = ult.characterId === 'vaelen' && ult.progress > 0 && ult.progress < 0.92;
    if (this.ultVaelenSealMesh.visible) {
      const sealMat = this.ultVaelenSealMesh.material as THREE.ShaderMaterial;
      const sealIn = Math.min(1, ult.progress / 0.16);
      const sealOut = ult.progress > 0.62 ? Math.max(0, 1 - (ult.progress - 0.62) / 0.3) : 1;
      const sealScale = 0.72 + Math.sin(sealIn * Math.PI * 0.5) * 0.52 + (ult.detonated ? 0.35 : 0);
      this.ultVaelenSealMesh.position.set(px, 0.065, pz);
      this.ultVaelenSealMesh.scale.set(sealScale, sealScale, 1);
      sealMat.uniforms.uTime.value = state.elapsed;
      sealMat.uniforms.uProgress.value = ult.progress;
      sealMat.uniforms.uOpacity.value = sealIn * sealOut * 0.95;
    }

    this.ultScytheGroup.visible = ult.characterId === 'vaelen' && ult.progress > 0 && ult.progress < 0.52;
    if (this.ultScytheGroup.visible) {
      const haloMesh = this.ultScytheGroup.userData.haloMesh as THREE.Mesh;
      const flare = this.ultScytheGroup.userData.flare as THREE.Sprite;
      const bladeMat = this.ultScytheGroup.userData.bladeMat as THREE.MeshStandardMaterial;
      const edgeMat = this.ultScytheGroup.userData.edgeMat as THREE.MeshBasicMaterial;
      const haloMat = this.ultScytheGroup.userData.haloMat as THREE.MeshBasicMaterial;
      const fireMat = this.ultScytheGroup.userData.fireMat as THREE.ShaderMaterial;
      const beaconMat = this.ultScytheGroup.userData.beaconMat as THREE.ShaderMaterial;

      fireMat.uniforms.uTime.value = state.elapsed;
      beaconMat.uniforms.uTime.value = state.elapsed;

      if (!ult.detonated) {
        // #7 Anticipation (coil inicial 0..0.12) -> crecimiento majestuoso -> #8 Hang Time en el ápex antes de ascender
        const chargeT = Math.min(1, ult.progress / 0.36);
        const hang = applyHangTimeCurve(chargeT, 0.62, 0.92);
        const easeGrow = chargeT * chargeT * (3 - 2 * chargeT);
        const miracleSurge = chargeT > 0.58 ? Math.pow((chargeT - 0.58) / 0.42, 1.65) * 0.58 : 0;
        const scale = 0.52 + easeGrow * 0.96 + miracleSurge;
        this.ultScytheGroup.position.set(
          px + 0.32 * (1 - easeGrow * 0.45),
          1.45 + easeGrow * 2.25 + (hang > 1 ? (hang - 1) * 0.8 : 0),
          pz
        );
        this.ultScytheGroup.scale.setScalar(scale);
        this.ultScytheGroup.rotation.set(0, state.elapsed * (1.3 + easeGrow * 0.8), Math.sin(state.elapsed * 6.5) * 0.045);
        haloMesh.rotation.z = state.elapsed * 2.8;
        bladeMat.emissiveIntensity = 0.55 + easeGrow * 1.25;
        edgeMat.opacity = 0.68 + easeGrow * 0.32;
        haloMat.opacity = 0.28 + easeGrow * 0.65;
        fireMat.uniforms.uIntensity.value = 0.65 + easeGrow * 1.15;
        beaconMat.uniforms.uProgress.value = 0.15;
        beaconMat.uniforms.uOpacity.value = easeGrow * 0.55;
        (flare.material as THREE.SpriteMaterial).opacity = 0.25 + easeGrow * 0.48;
        flare.scale.setScalar(1.7 + easeGrow * 2.1);
      } else {
        // Detonación: la Hoz Milagrosa rompe el cielo en una columna HDR de brasa y pergamino
        const ascendT = Math.min(1, Math.max(0, (ult.progress - 0.36) / 0.16));
        const accel = ascendT * ascendT * ascendT;
        const fade = 1 - ascendT;
        this.ultScytheGroup.position.set(px, 3.7 + accel * 11.5, pz);
        this.ultScytheGroup.scale.setScalar(2.06 + ascendT * 0.58);
        this.ultScytheGroup.rotation.y = state.elapsed * 4.4;
        bladeMat.emissiveIntensity = 1.8 * fade;
        edgeMat.opacity = fade;
        haloMat.opacity = fade * 0.85;
        fireMat.uniforms.uIntensity.value = 1.75 * fade;
        beaconMat.uniforms.uProgress.value = ascendT;
        beaconMat.uniforms.uOpacity.value = Math.sin(ascendT * Math.PI) * 0.92;
        (flare.material as THREE.SpriteMaterial).opacity = fade * 0.68;
      }
    }

    // Lyra: Eclipse del Astrolabio — Sello Astrolabio HDR + Anillos Armilares 3D + Cúpula Fresnel + Onda Rúnica 5-Step (0 GC)
    this.ultAtomicGroup.visible = ult.characterId === 'lyra' && ult.progress > 0;
    if (this.ultAtomicGroup.visible) {
      this.ultAtomicGroup.position.set(px, 0, pz);
      const astrolabeGroup = this.ultAtomicGroup.userData.astrolabeGroup as THREE.Group;
      const ringA = this.ultAtomicGroup.userData.ringA as THREE.Mesh;
      const ringB = this.ultAtomicGroup.userData.ringB as THREE.Mesh;
      const ringC = this.ultAtomicGroup.userData.ringC as THREE.Mesh;
      const astrolabeMat = this.ultAtomicGroup.userData.astrolabeMat as THREE.MeshStandardMaterial;
      const jadeRingMat = this.ultAtomicGroup.userData.jadeRingMat as THREE.MeshBasicMaterial;
      const sealMesh = this.ultAtomicGroup.userData.sealMesh as THREE.Mesh;
      const sealMat = this.ultAtomicGroup.userData.sealMat as THREE.ShaderMaterial;
      const pillarMesh = this.ultAtomicGroup.userData.pillarMesh as THREE.Mesh;
      const pillarMat = this.ultAtomicGroup.userData.pillarMat as THREE.ShaderMaterial;
      const rimShell = this.ultAtomicGroup.userData.rimShell as THREE.Mesh;
      const rimMat = this.ultAtomicGroup.userData.rimMat as THREE.ShaderMaterial;
      const waveMesh = this.ultAtomicGroup.userData.waveMesh as THREE.Mesh;
      const waveMat = this.ultAtomicGroup.userData.waveMat as THREE.ShaderMaterial;
      const whirlMesh = this.ultAtomicGroup.userData.whirlMesh as THREE.Mesh;
      const whirlMat = this.ultAtomicGroup.userData.whirlMat as THREE.ShaderMaterial;

      sealMat.uniforms.uTime.value = state.elapsed;
      sealMat.uniforms.uProgress.value = ult.progress;
      pillarMat.uniforms.uTime.value = state.elapsed;
      rimMat.uniforms.uTime.value = state.elapsed;
      waveMat.uniforms.uTime.value = state.elapsed;
      whirlMat.uniforms.uTime.value = state.elapsed;

      // 1. Sello Astrolabio Rúnico en el suelo (visible durante carga y detonación)
      const sealIn = Math.min(1, ult.progress / 0.16);
      const sealOut = ult.progress > 0.7 ? Math.max(0, 1 - (ult.progress - 0.7) / 0.3) : 1;
      const sealScale = 0.68 + Math.sin(sealIn * Math.PI * 0.5) * 0.55 + (ult.detonated ? 0.65 : 0);
      sealMesh.visible = sealOut > 0.01;
      sealMesh.scale.set(sealScale, sealScale, 1);
      sealMat.uniforms.uOpacity.value = sealIn * sealOut * 0.96;

      if (!ult.detonated) {
        // Fase de carga: #7 Anticipation -> #8 Hang Time en el ápex con anillos armilares girando
        const chargeT = Math.min(1, ult.progress / 0.49);
        const hang = applyHangTimeCurve(chargeT, 0.58, 0.92);
        const easeGrow = chargeT * chargeT * (3 - 2 * chargeT);

        astrolabeGroup.visible = true;
        astrolabeGroup.position.set(0, 1.35 + easeGrow * 0.95 + (hang > 1 ? (hang - 1) * 0.65 : 0), 0);
        const astroScale = 0.65 + easeGrow * 1.15;
        astrolabeGroup.scale.setScalar(astroScale);
        ringA.rotation.set(state.elapsed * 1.8, state.elapsed * 2.4, 0.35);
        ringB.rotation.set(-state.elapsed * 2.2, 0.5, state.elapsed * 1.9);
        ringC.rotation.set(0.45, -state.elapsed * 3.1, state.elapsed * 1.5);
        astrolabeMat.opacity = Math.min(0.95, chargeT * 2.2);
        astrolabeMat.emissiveIntensity = 0.45 + easeGrow * 1.3;
        jadeRingMat.opacity = 0.35 + easeGrow * 0.65;

        pillarMesh.visible = true;
        pillarMesh.scale.set(0.85 + easeGrow * 0.6, 1.0, 0.85 + easeGrow * 0.6);
        pillarMat.uniforms.uProgress.value = 0.15;
        pillarMat.uniforms.uOpacity.value = easeGrow * 0.68;

        rimShell.visible = false;
        waveMesh.visible = false;
        whirlMesh.visible = false;
      } else {
        // Fase de detonación: los anillos estallan hacia afuera + Cúpula Fresnel HDR + Onda Rúnica + Barrido 360° Jade
        const lyraRel = Math.max(0, Math.min(1, (ult.progress - 0.49) / 0.51));
        const ease = 1 - Math.pow(1 - lyraRel, 2.4);
        const radiusScale = 1.2 + ease * 17.8;
        const fade = lyraRel > 0.48 ? Math.max(0, 1 - (lyraRel - 0.48) / 0.52) : 1;

        // Anillos armilares explotan expandiéndose y disolviéndose
        const ringBurst = Math.min(1, lyraRel / 0.45);
        astrolabeGroup.visible = ringBurst < 0.98;
        if (astrolabeGroup.visible) {
          astrolabeGroup.position.set(0, 2.3 - ringBurst * 0.6, 0);
          astrolabeGroup.scale.setScalar(1.8 + ringBurst * 4.8);
          ringA.rotation.set(state.elapsed * 4.2, state.elapsed * 5.1, 0.35);
          ringB.rotation.set(-state.elapsed * 4.8, 0.5, state.elapsed * 4.2);
          ringC.rotation.set(0.45, -state.elapsed * 5.8, state.elapsed * 3.8);
          astrolabeMat.opacity = (1 - ringBurst) * 0.92;
          jadeRingMat.opacity = (1 - ringBurst) * 0.95;
        }

        // Columna espectral se disipa rápido al detonar
        const pillarFade = Math.max(0, 1 - lyraRel * 3.2);
        pillarMesh.visible = pillarFade > 0.02;
        pillarMesh.scale.set(1.45 + ease * 1.8, 1.0, 1.45 + ease * 1.8);
        pillarMat.uniforms.uProgress.value = Math.min(1, lyraRel * 2.2);
        pillarMat.uniforms.uOpacity.value = pillarFade * 0.92;

        // Cúpula Fresnel de Eclipse HDR (hueca al centro, cero obstrucción)
        rimShell.visible = fade > 0.02;
        rimShell.position.y = 0.14;
        rimShell.scale.set(radiusScale, radiusScale * 0.42, radiusScale);
        rimMat.uniforms.uProgress.value = lyraRel;
        rimMat.uniforms.uAlpha.value = fade * 0.82;

        // Onda expansiva rúnica HDR erosionada a ras de suelo
        waveMesh.visible = fade > 0.02;
        waveMesh.scale.set(radiusScale * 2.08, radiusScale * 2.08, 1);
        waveMesh.rotation.z = state.elapsed * 0.65;
        waveMat.uniforms.uProgress.value = lyraRel;
        waveMat.uniforms.uOpacity.value = fade * 0.95;

        // Barrido 360° Jade Espectral (5-Step Shader) acompañando el frente de onda
        const whirlT = Math.min(1, lyraRel / 0.72);
        whirlMesh.visible = whirlT < 0.98;
        if (whirlMesh.visible) {
          whirlMesh.scale.setScalar(1.8 + ease * 14.2);
          whirlMesh.rotation.y = state.elapsed * 2.4;
          whirlMat.uniforms.uProgress.value = whirlT;
          whirlMat.uniforms.uOpacity.value = (1 - whirlT) * 0.92;
        }
      }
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

    // Tsuki — Corte Dimensional (estilo Shogun Raiden):
    // - Carga (`drawPivot`): sigue a Tsuki con halo eclipse + destello estelar en el pecho.
    // - Detonación (`riftWorldPivot`): QUEDA ANCLADA EN EL MUNDO (independiente del personaje y cámara),
    //   abriendo una brecha horizontal ANCHA de lado a lado frente a ella!
    this.ultDimensionGroup.visible = ult.characterId === 'tsuki' && ult.progress > 0.01 && ult.progress < 0.97;
    if (this.ultDimensionGroup.visible) {
      const p = ult.progress;
      const drawPivot = this.ultDimensionGroup.userData.drawPivot as THREE.Group;
      const riftWorldPivot = this.ultDimensionGroup.userData.riftWorldPivot as THREE.Group;
      const chakraHalo = this.ultDimensionGroup.userData.chakraHalo as THREE.Group;
      const drawFlare = this.ultDimensionGroup.userData.drawFlare as THREE.Sprite;
      const drawCrossH = this.ultDimensionGroup.userData.drawCrossH as THREE.Mesh;
      const drawCrossV = this.ultDimensionGroup.userData.drawCrossV as THREE.Mesh;
      const cutFlashMesh = this.ultDimensionGroup.userData.cutFlashMesh as THREE.Mesh;
      const cutFlashMat = this.ultDimensionGroup.userData.cutFlashMat as THREE.MeshBasicMaterial;
      const riftMesh = this.ultDimensionGroup.userData.riftMesh as THREE.Mesh;
      const groundRiftMesh = this.ultDimensionGroup.userData.groundRiftMesh as THREE.Mesh;
      const riftMat = this.ultDimensionGroup.userData.riftMat as THREE.ShaderMaterial;
      const groundRiftMat = this.ultDimensionGroup.userData.groundRiftMat as THREE.ShaderMaterial;
      const shards = this.ultDimensionGroup.userData.shards as Array<{
        mesh: THREE.Mesh;
        baseX: number;
        baseY: number;
        baseZ: number;
        vx: number;
        vy: number;
        vz: number;
        rotSpeed: number;
        baseScale: number;
      }>;
      const shardMat = this.ultDimensionGroup.userData.shardMat as THREE.MeshBasicMaterial;
      const shardEdgeMat = this.ultDimensionGroup.userData.shardEdgeMat as THREE.MeshBasicMaterial;
      const haloMat = this.ultDimensionGroup.userData.haloMat as THREE.MeshBasicMaterial;

      // Grupo raíz siempre en el origen del mundo (0,0,0) para que cada sub-pivote maneje su espacio
      this.ultDimensionGroup.position.set(0, 0, 0);
      this.ultDimensionGroup.rotation.set(0, 0, 0);

      if (!ult.detonated) {
        const chargeT = Math.min(1, p / 0.34);
        const ease = 1 - Math.pow(1 - chargeT, 2.5);
        drawPivot.visible = true;
        riftWorldPivot.visible = false;
        drawPivot.position.set(px, 0, pz);
        drawPivot.rotation.y = -ult.facingAngle;

        chakraHalo.rotation.z = state.elapsed * 2.2;
        chakraHalo.scale.setScalar(0.35 + ease * 0.95);
        haloMat.opacity = Math.sin(chargeT * Math.PI) * 0.88 + chargeT * 0.2;

        const peak = chargeT > 0.72 ? (chargeT - 0.72) / 0.28 : 0;
        const flareScale = 0.8 + ease * 2.4 + peak * 3.2;
        drawFlare.scale.set(flareScale, flareScale, 1);
        (drawFlare.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.3 + chargeT * 0.75);
        drawCrossH.scale.set(0.6 + ease * 3.8 + peak * 6.5, 0.14 + peak * 0.22, 1);
        drawCrossV.scale.set(0.14 + peak * 0.22, 0.5 + ease * 2.6 + peak * 2.4, 1);
        (drawCrossH.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.35 + chargeT * 0.65);
      } else {
        drawPivot.visible = false;
        riftWorldPivot.visible = true;
        // ANCLAJE FIJO EN COORDENADAS DEL MUNDO (nunca sigue al personaje ni al mouse al moverse)
        riftWorldPivot.position.set(ult.anchorX * WORLD_SCALE, 0, ult.anchorY * WORLD_SCALE);
        riftWorldPivot.rotation.y = -ult.anchorAngle;

        const postP = Math.max(0, Math.min(1, (p - 0.34) / 0.63));
        const openEase = 1 - Math.pow(1 - Math.min(1, postP / 0.14), 3);
        const shatterT = postP > 0.25 ? Math.min(1, (postP - 0.25) / 0.72) : 0;
        const fade = postP > 0.68 ? Math.max(0, 1 - (postP - 0.68) / 0.32) : 1;

        // Destello cortante en media luna al momento exacto del impacto
        const flashLife = Math.max(0, 1 - postP / 0.18);
        cutFlashMesh.visible = flashLife > 0.01;
        if (cutFlashMesh.visible) {
          const fScale = 0.65 + (1 - flashLife) * 0.65;
          cutFlashMesh.scale.set(fScale, fScale, 1);
          cutFlashMat.opacity = flashLife * 0.95;
        }

        // Shader GLSL de brecha cósmica en MEDIA LUNA frente a Tsuki (aérea + cicatriz en suelo)
        riftMat.uniforms.uTime.value = state.elapsed;
        riftMat.uniforms.uOpen.value = openEase * (1 - shatterT * 0.32);
        riftMat.uniforms.uShatter.value = shatterT;
        riftMat.uniforms.uAlpha.value = fade;
        const rScale = 0.55 + openEase * 0.5;
        riftMesh.scale.set(rScale, rScale, 1);

        groundRiftMat.uniforms.uTime.value = state.elapsed * 1.1;
        groundRiftMat.uniforms.uOpen.value = openEase * 0.78 * (1 - shatterT * 0.3);
        groundRiftMat.uniforms.uShatter.value = shatterT;
        groundRiftMat.uniforms.uAlpha.value = fade * 0.62;
        groundRiftMesh.scale.set(rScale, rScale, 1);

        // 24 fragmentos de cristal a lo ancho de la brecha horizontal, estallando hacia afuera en 3D
        shardMat.opacity = fade * 0.9;
        shardEdgeMat.opacity = fade * 0.98;
        const fly = shatterT * shatterT;
        for (let k = 0; k < shards.length; k++) {
          const sh = shards[k];
          sh.mesh.visible = true;
          const hover = Math.sin(state.elapsed * 7 + k) * 0.08 * (1 - shatterT);
          sh.mesh.position.set(
            sh.baseX + sh.vx * fly * 5.2,
            sh.baseY + hover + sh.vy * fly * 3.4,
            sh.baseZ + sh.vz * fly * 5.6
          );
          sh.mesh.rotation.set(
            sh.rotSpeed * (0.35 + fly * 6.0),
            sh.rotSpeed * 1.4 * (0.25 + fly * 5.2),
            sh.rotSpeed * 0.9
          );
          const sc = sh.baseScale * (0.45 + openEase * 0.65) * (1 - shatterT * 0.32);
          sh.mesh.scale.set(sc * 1.45, sc * 0.78, sc * 0.16);
        }
      }
    }

    // Jayce — Excelsior (Juicio del Único): Sello Ateniense de Tormenta + Vórtice ascendente + Cúpula Fresnel de Relámpagos 3D
    this.ultJayceGroup.visible = ult.characterId === 'jayce' && ult.progress > 0.01 && ult.progress < 0.98;
    if (this.ultJayceGroup.visible) {
      const sealMesh = this.ultJayceGroup.userData.sealMesh as THREE.Mesh;
      const sealMat = this.ultJayceGroup.userData.sealMat as THREE.ShaderMaterial;
      const stormDome = this.ultJayceGroup.userData.stormDome as THREE.Mesh;
      const stormDomeMat = this.ultJayceGroup.userData.stormDomeMat as THREE.ShaderMaterial;
      const stormVortex = this.ultJayceGroup.userData.stormVortex as THREE.Mesh;
      const stormVortexMat = this.ultJayceGroup.userData.stormVortexMat as THREE.ShaderMaterial;
      const orbitalRingA = this.ultJayceGroup.userData.orbitalRingA as THREE.Mesh;
      const orbitalRingB = this.ultJayceGroup.userData.orbitalRingB as THREE.Mesh;

      this.ultJayceGroup.position.set(px, 0, pz);

      if (!ult.detonated) {
        const chargeT = Math.min(1, ult.progress / 0.42);
        const ease = 1 - Math.pow(1 - chargeT, 2.2);
        sealMesh.visible = true;
        stormVortex.visible = true;
        stormDome.visible = false;
        orbitalRingA.visible = true;
        orbitalRingB.visible = true;

        const sealScale = 2.6 + ease * 4.8;
        sealMesh.scale.set(sealScale, sealScale, 1);
        sealMat.uniforms.uTime.value = state.elapsed;
        sealMat.uniforms.uAlpha.value = Math.min(1, chargeT * 1.4) * 0.92;
        sealMat.uniforms.uCharge.value = chargeT;

        stormVortex.position.y = 1.4 + ease * 0.6;
        stormVortex.rotation.y = state.elapsed * 7.2;
        stormVortex.scale.set(1.3 + ease * 1.4, 1.4 + ease * 2.2, 1.3 + ease * 1.4);
        stormVortexMat.uniforms.uTime.value = state.elapsed * 1.8;
        stormVortexMat.uniforms.uProgress.value = 0.42;
        stormVortexMat.uniforms.uAlpha.value = Math.sin(chargeT * Math.PI * 0.9) * 0.85;
        stormVortexMat.uniforms.uEvolved.value = 1.0;

        orbitalRingA.position.y = 1.5 + ease * 0.9;
        orbitalRingA.rotation.set(0.45 + state.elapsed * 3.1, state.elapsed * 4.2, 0.25);
        orbitalRingA.scale.setScalar(0.9 + ease * 1.15);
        orbitalRingB.position.y = 1.5 + ease * 0.9;
        orbitalRingB.rotation.set(-0.55 - state.elapsed * 2.8, -state.elapsed * 3.7, 0.4);
        orbitalRingB.scale.setScalar(0.75 + ease * 0.95);
      } else {
        const postP = Math.max(0, Math.min(1, (ult.progress - 0.42) / 0.56));
        const ease = 1 - Math.pow(1 - postP, 2.4);
        const fade = postP > 0.45 ? Math.max(0, 1 - (postP - 0.45) / 0.55) : 1;

        sealMesh.visible = fade > 0.02;
        sealMesh.scale.set(7.4 + ease * 8.5, 7.4 + ease * 8.5, 1);
        sealMat.uniforms.uTime.value = state.elapsed;
        sealMat.uniforms.uAlpha.value = fade * 0.72;
        sealMat.uniforms.uCharge.value = 1.0;

        stormVortex.visible = false;
        stormDome.visible = fade > 0.02;
        const domeR = 1.6 + ease * 14.5;
        stormDome.scale.set(domeR, domeR * 0.46, domeR);
        stormDomeMat.uniforms.uTime.value = state.elapsed;
        stormDomeMat.uniforms.uAlpha.value = fade * 0.85;

        orbitalRingA.visible = fade > 0.02;
        orbitalRingB.visible = fade > 0.02;
        orbitalRingA.position.y = 0.65 + ease * 1.2;
        orbitalRingA.rotation.set(Math.PI * 0.5 + 0.14, state.elapsed * 2.4, 0);
        orbitalRingA.scale.setScalar(2.0 + ease * 9.5);
        orbitalRingB.position.y = 1.15 + ease * 1.8;
        orbitalRingB.rotation.set(Math.PI * 0.5 - 0.16, -state.elapsed * 2.9, 0);
        orbitalRingB.scale.setScalar(1.4 + ease * 7.2);
      }
    }
  }

  private syncHeavenlyScythes(state: RenderState3D): void {
    this.syncPool(this.heavenlyScythePool, state.heavenlyScythes.length, () => {
      const grp = new THREE.Group();
      const pivot = new THREE.Group();

      // PBR Ash & Cinder (metalness <= 0.75, bronce forjado con filo incandescente)
      const bladeMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6c792,
          emissive: 0xc87a28,
          emissiveIntensity: 1.05,
          roughness: 0.24,
          metalness: 0.72,
          transparent: true,
          opacity: 0.98,
        })
      );
      const edgeMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfff4d6,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );

      // Guadaña sagrada con Blade Fire HDR vivo sobre el filo
      const scytheBody = this.buildSacredScytheAssembly(bladeMat, edgeMat, false);
      const fireMat = this.trackMat(createVaelenBladeFireMaterial(0xf6b84c));
      const bladeFire = new THREE.Mesh(this.vaelenBladeFireGeo, fireMat);
      bladeFire.position.set(0.32, 2.38, 0);
      bladeFire.scale.setScalar(1.38);
      scytheBody.add(bladeFire);

      scytheBody.rotation.set(0, 0, Math.PI);
      scytheBody.position.set(0, 1.35, 0);
      pivot.add(scytheBody);

      // Pipeline de 5 Pasos HDR (Arc Mesh + UV Slide + Noise Erosion + HDR Edge + Wind Wrap + Light Streaks)
      const slashMat = this.trackMat(createVaelenSlashMaterial());
      const windMat = this.trackMat(createVaelenWindMaterial());
      const streakMat = this.trackMat(createVaelenLightStreaksMaterial());

      const cleaveFxGroup = new THREE.Group();
      cleaveFxGroup.position.set(0.35, 1.25, 0);
      // Orientar el arco 5-step en plano vertical-diagonal mordiendo el suelo
      cleaveFxGroup.rotation.set(0.28, 0, -Math.PI * 0.42);
      cleaveFxGroup.scale.setScalar(3.35);

      const mainArc = new THREE.Mesh(this.vaelenSlashArcGeo, slashMat);
      const windArc = new THREE.Mesh(this.vaelenWindArcGeo, windMat);
      const streaks = new THREE.Mesh(this.vaelenLightStreaksGeo, streakMat);
      cleaveFxGroup.add(mainArc, windArc, streaks);

      // Haz solar erosionado HDR (reemplaza el cilindro plano MeshBasicMaterial)
      const beaconMat = this.trackMat(createVaelenSolarBeaconMaterial());
      const beacon = new THREE.Mesh(this.sacredScytheGeos.beacon, beaconMat);
      beacon.position.y = 7.0;
      beacon.scale.set(1.55, 1, 1.55);

      grp.add(pivot, cleaveFxGroup, beacon);
      grp.userData = { pivot, bladeMat, edgeMat, fireMat, slashMat, windMat, streakMat, beaconMat, cleaveFxGroup };
      this.scene.add(grp);
      return grp;
    });

    state.heavenlyScythes.forEach((hs, i) => {
      const grp = this.heavenlyScythePool[i];
      const pivot = grp.userData.pivot as THREE.Group;
      const bladeMat = grp.userData.bladeMat as THREE.MeshStandardMaterial;
      const edgeMat = grp.userData.edgeMat as THREE.MeshBasicMaterial;
      const fireMat = grp.userData.fireMat as THREE.ShaderMaterial;
      const slashMat = grp.userData.slashMat as THREE.ShaderMaterial;
      const windMat = grp.userData.windMat as THREE.ShaderMaterial;
      const streakMat = grp.userData.streakMat as THREE.ShaderMaterial;
      const beaconMat = grp.userData.beaconMat as THREE.ShaderMaterial;
      const cleaveFxGroup = grp.userData.cleaveFxGroup as THREE.Group;
      const p = hs.progress;
      const seed = (i * 1.73 + hs.angle * 0.7) % 10;

      grp.position.set(hs.x * WORLD_SCALE, 0, hs.y * WORLD_SCALE);
      grp.rotation.y = -hs.angle;

      fireMat.uniforms.uTime.value = state.elapsed;
      slashMat.uniforms.uTime.value = state.elapsed;
      slashMat.uniforms.uSeed.value = seed;
      windMat.uniforms.uTime.value = state.elapsed;
      windMat.uniforms.uSeed.value = seed;
      beaconMat.uniforms.uTime.value = state.elapsed;
      beaconMat.uniforms.uSeed.value = seed;

      if (p < 0.14) {
        // #7 Anticipation + #8 Hang Time: la guadaña se manifiesta y se suspende en lo alto mientras el haz marca el objetivo
        const poiseT = p / 0.14;
        const poiseEase = 1 - Math.pow(1 - poiseT, 3);
        pivot.position.set(-1.85, 13.4 + Math.sin(poiseT * Math.PI) * 0.55, 0);
        pivot.rotation.set(0, 0, 0.72 - poiseEase * 0.12);
        pivot.scale.setScalar(1.15 + poiseEase * 0.25);
        bladeMat.opacity = poiseEase;
        edgeMat.opacity = poiseEase * 0.95;
        fireMat.uniforms.uIntensity.value = 0.75 + poiseEase * 0.65;
        beaconMat.uniforms.uProgress.value = poiseT * 0.25;
        beaconMat.uniforms.uOpacity.value = poiseEase * 0.78;
        cleaveFxGroup.visible = false;
      } else if (p < 0.34) {
        // Picada explosiva con aceleración cúbica hacia el impacto
        const diveT = (p - 0.14) / 0.2;
        const easeIn = diveT * diveT * diveT;
        pivot.position.set(-1.85 * (1 - easeIn), 13.4 * (1 - easeIn) + 0.9, 0);
        pivot.rotation.set(0, 0, 0.6 - easeIn * 0.72);
        pivot.scale.setScalar(1.4 + easeIn * 0.38);
        bladeMat.opacity = 1;
        edgeMat.opacity = 0.98;
        fireMat.uniforms.uIntensity.value = 1.4 + easeIn * 0.4;
        beaconMat.uniforms.uProgress.value = 0.25 + diveT * 0.45;
        beaconMat.uniforms.uOpacity.value = (1 - diveT * 0.35) * 0.85;
        cleaveFxGroup.visible = false;
      } else if (p < 0.72) {
        // #12 Kinetic Chain Cleave: muerde la piedra disparando el arco 5-Step HDR + Wind Wrap + Light Streaks
        const cleaveT = (p - 0.34) / 0.38;
        const easeOut = 1 - Math.pow(1 - cleaveT, 3);
        pivot.position.set(easeOut * 1.55, 0.9 - Math.sin(cleaveT * Math.PI) * 0.38, 0);
        pivot.rotation.set(0, 0, -0.12 - easeOut * 1.38);
        pivot.scale.setScalar(1.78);
        bladeMat.opacity = 1;
        edgeMat.opacity = 0.98;
        fireMat.uniforms.uIntensity.value = 1.75 * (1 - cleaveT * 0.35);
        beaconMat.uniforms.uProgress.value = 0.7 + cleaveT * 0.3;
        beaconMat.uniforms.uOpacity.value = Math.max(0, (1 - cleaveT * 2.2) * 0.52);

        cleaveFxGroup.visible = true;
        slashMat.uniforms.uProgress.value = cleaveT;
        slashMat.uniforms.uOpacity.value = 1.0;
        windMat.uniforms.uProgress.value = cleaveT;
        windMat.uniforms.uOpacity.value = 0.95;
        streakMat.uniforms.uProgress.value = cleaveT;
        streakMat.uniforms.uOpacity.value = 1.0;
      } else {
        // #9 Landing Recovery / Recoil: vibración clavada en la piedra y disolución a brasa y ceniza
        const fadeT = (p - 0.72) / 0.28;
        const fade = 1 - fadeT;
        const tremor = Math.sin(fadeT * Math.PI * 5) * 0.045 * fade;
        pivot.position.set(1.55 + fadeT * 0.32, 0.9 + fadeT * 0.85, 0);
        pivot.rotation.set(0, 0, -1.5 + tremor - fadeT * 0.12);
        pivot.scale.setScalar(1.78 * (1 - fadeT * 0.16));
        bladeMat.opacity = fade;
        edgeMat.opacity = fade * 0.9;
        fireMat.uniforms.uIntensity.value = fade * 0.95;
        beaconMat.uniforms.uOpacity.value = 0;

        cleaveFxGroup.visible = fade > 0.05;
        slashMat.uniforms.uProgress.value = 0.82 + fadeT * 0.18;
        slashMat.uniforms.uOpacity.value = fade * 0.5;
        windMat.uniforms.uProgress.value = 0.82 + fadeT * 0.18;
        windMat.uniforms.uOpacity.value = fade * 0.4;
        streakMat.uniforms.uOpacity.value = 0;
      }
    });
  }

  private syncShockwaves(state: RenderState3D): void {
    this.normalWaves.length = 0;
    this.jaycePulseWaves.length = 0;
    for (let i = 0; i < state.shockwaves.length; i++) {
      const w = state.shockwaves[i];
      if (w.style === 'jayce_pulse') this.jaycePulseWaves.push(w);
      else this.normalWaves.push(w);
    }

    // 1. Pulso Eléctrico 3D de Jayce (shader GLSL de venas voltaicas + anillo torus 3D elevado)
    this.syncPool(this.jaycePulsePool, this.jaycePulseWaves.length, () => {
      const grp = new THREE.Group();
      const discMat = this.trackMat(createJayceElectricShockwaveMaterial());
      const disc = new THREE.Mesh(this.waveGeo, discMat);
      disc.rotation.x = -Math.PI * 0.5;
      const torusMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xbfe8ff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const torus = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.86, 0.022, 8, 36)), torusMat);
      torus.rotation.x = Math.PI * 0.5;
      torus.position.y = 0.36;
      grp.add(disc, torus);
      grp.userData = { discMat, torus, torusMat };
      this.scene.add(grp);
      return grp;
    });

    this.jaycePulseWaves.forEach((w, i) => {
      const grp = this.jaycePulsePool[i];
      const discMat = grp.userData.discMat as THREE.ShaderMaterial;
      const torus = grp.userData.torus as THREE.Mesh;
      const torusMat = grp.userData.torusMat as THREE.MeshBasicMaterial;
      grp.position.set(w.x * WORLD_SCALE, 0.14, w.y * WORLD_SCALE);
      const r = Math.max(0.25, w.radius * WORLD_SCALE);
      grp.scale.set(r, 1, r);
      discMat.uniforms.uTime.value = state.elapsed + i * 0.37;
      discMat.uniforms.uAlpha.value = Math.max(0, Math.min(1, w.alpha * 1.25));
      torus.position.y = 0.22 + (1 - w.alpha) * 0.42;
      torus.rotation.z = state.elapsed * 3.5;
      torusMat.opacity = Math.max(0, w.alpha * 0.85);
    });

    // 2. Ondas expansivas estándar
    this.syncPool(this.wavePool, this.normalWaves.length, () => {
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
    this.normalWaves.forEach((w, i) => {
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
      const core = new THREE.Mesh(this.boltUnitCylGeo, coreMat);
      core.position.copy(mid);
      core.quaternion.copy(quat);
      core.scale.set(rCore, len, rCore);
      const glow = new THREE.Mesh(this.boltUnitCylGeo, glowMat);
      glow.position.copy(mid);
      glow.quaternion.copy(quat);
      glow.scale.set(rGlow, len * 1.02, rGlow);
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
    const beacon = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.26, 14, 8, 1, true));

    return { shaft, collar, crossbar, pommel, blade, filigree, halo, swipeArc, beacon };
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
    // PBR Ash & Cinder (metalness <= 0.75) + Blade Fire HDR + Pilar de Ascensión erosionado
    const bladeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6c792,
        emissive: 0xc87a28,
        emissiveIntensity: 0.95,
        roughness: 0.22,
        metalness: 0.72,
      })
    );
    const edgeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff4d6,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const grp = this.buildSacredScytheAssembly(bladeMat, edgeMat, true);

    const fireMat = this.trackMat(createVaelenBladeFireMaterial(0xf6b84c));
    const bladeFire = new THREE.Mesh(this.vaelenBladeFireGeo, fireMat);
    bladeFire.position.set(0.32, 2.38, 0);
    bladeFire.scale.setScalar(1.42);
    grp.add(bladeFire);

    const beaconMat = this.trackMat(createVaelenSolarBeaconMaterial());
    const beacon = new THREE.Mesh(this.sacredScytheGeos.beacon, beaconMat);
    beacon.position.set(0, 2.8, 0);
    beacon.scale.set(1.35, 0.75, 1.35);
    grp.add(beacon);

    const flare = new THREE.Sprite(
      this.trackMat(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xc89b54,
          transparent: true,
          opacity: 0.52,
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
    grp.userData.fireMat = fireMat;
    grp.userData.beaconMat = beaconMat;
    grp.userData.flare = flare;
    return grp;
  }

  private createAtomicDomeGroup(): THREE.Group {
    const grp = new THREE.Group();

    // 1. Anillos Armilares 3D del Astrolabio (bronce forjado + Jade Espectral, metalness <= 0.75)
    const astrolabeGroup = new THREE.Group();
    const astrolabeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8c3a5,
        emissive: 0x3a9d8f,
        emissiveIntensity: 0.75,
        roughness: 0.28,
        metalness: 0.7,
        transparent: true,
        opacity: 0.92,
      })
    );
    const jadeRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x56f0d2,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const ringA = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.18, 0.032, 8, 42)), astrolabeMat);
    const ringB = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.92, 0.026, 8, 36)), jadeRingMat);
    const ringC = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.66, 0.02, 8, 32)), astrolabeMat);
    astrolabeGroup.add(ringA, ringB, ringC);

    // 2. Sello Astrolabio Rúnico HDR en el suelo
    const sealMat = this.trackMat(createLyraAstrolabeSealMaterial());
    const sealMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(8.4, 8.4)), sealMat);
    sealMesh.rotation.x = -Math.PI * 0.5;
    sealMesh.position.y = 0.065;

    // 3. Pilar Espectral Jade HDR durante la canalización
    const pillarMat = this.trackMat(createVaelenSolarBeaconMaterial());
    pillarMat.uniforms.uColorCore.value.setHex(0xe8fff9);
    pillarMat.uniforms.uColorMid.value.setHex(0x56f0d2);
    pillarMat.uniforms.uColorDeep.value.setHex(0x1b5e54);
    const pillarMesh = new THREE.Mesh(this.sacredScytheGeos.beacon, pillarMat);
    pillarMesh.position.y = 6.5;

    // 4. Cúpula Fresnel de Eclipse HDR (hueca al centro, venas FBM Jade Espectral)
    const rimMat = this.trackMat(createLyraEclipseDomeMaterial());
    const rimShell = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55)),
      rimMat
    );

    // 5. Onda expansiva rúnica HDR erosionada a ras de suelo
    const waveMat = this.trackMat(createLyraArcaneWaveMaterial());
    const waveMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(1, 1)), waveMat);
    waveMesh.rotation.x = -Math.PI * 0.5;
    waveMesh.position.y = 0.09;

    // 6. Barrido 360° Jade Espectral (5-Step HDR Shader) acompañando el impacto
    const whirlMat = this.trackMat(createVaelenSlashMaterial());
    whirlMat.uniforms.uColorCore.value.setHex(0xe8fff9);
    whirlMat.uniforms.uColorMid.value.setHex(0x56f0d2);
    whirlMat.uniforms.uColorDeep.value.setHex(0x1b5e54);
    const whirlMesh = new THREE.Mesh(this.vaelenWhirlwindArcGeo, whirlMat);
    whirlMesh.position.y = 0.52;

    grp.add(astrolabeGroup, sealMesh, pillarMesh, rimShell, waveMesh, whirlMesh);
    grp.userData = {
      astrolabeGroup,
      ringA,
      ringB,
      ringC,
      astrolabeMat,
      jadeRingMat,
      sealMesh,
      sealMat,
      pillarMesh,
      pillarMat,
      rimShell,
      rimMat,
      waveMesh,
      waveMat,
      whirlMesh,
      whirlMat,
    };
    return grp;
  }

  /** Crea el conjunto cinematográfico GLSL de Corte Dimensional para Tsuki (estilo Shogun Raiden) */
  private createDimensionalRiftGroup(): THREE.Group {
    const grp = new THREE.Group();
    const drawPivot = new THREE.Group();
    const riftWorldPivot = new THREE.Group();
    grp.add(drawPivot, riftWorldPivot);

    // 1. Halo de Eclipse / Chakra detrás de los hombros de Tsuki durante la carga
    const chakraHalo = new THREE.Group();
    chakraHalo.position.set(-0.32, 1.72, 0);
    chakraHalo.rotation.y = Math.PI * 0.5;
    const haloMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa5b4fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const outerHalo = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(1.12, 1.24, 36)), haloMat);
    const innerHalo = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.84, 0.9, 32)), haloMat);
    chakraHalo.add(outerHalo, innerHalo);
    const tickGeo = this.trackGeo(new THREE.PlaneGeometry(0.08, 0.32));
    for (let t = 0; t < 8; t++) {
      const a = (t / 8) * Math.PI * 2;
      const tick = new THREE.Mesh(tickGeo, haloMat);
      tick.position.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0);
      tick.rotation.z = a + Math.PI * 0.5;
      chakraHalo.add(tick);
    }
    drawPivot.add(chakraHalo);

    // 2. Destello estelar en cruz de 4 puntas en el pecho al desenvainar la katana
    const drawFlare = new THREE.Sprite(
      this.trackMat(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: 0xe0e7ff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    drawFlare.position.set(0.36, 1.56, 0);
    const crossMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.glowTex,
        color: 0xf8faff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const crossGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    const drawCrossH = new THREE.Mesh(crossGeo, crossMat);
    drawCrossH.position.set(0.36, 1.56, 0);
    drawCrossH.rotation.y = Math.PI * 0.5;
    const drawCrossV = new THREE.Mesh(crossGeo, crossMat);
    drawCrossV.position.set(0.36, 1.56, 0);
    drawCrossV.rotation.y = Math.PI * 0.5;
    drawPivot.add(drawFlare, drawCrossH, drawCrossV);

    // 3. Destello inicial en media luna frente a Tsuki (en espacio del mundo)
    const cutFlashMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: this.slashArcTex,
        color: 0xe8eeff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const cutFlashMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(22, 22)), cutFlashMat);
    cutFlashMesh.position.set(2.4, 1.48, 0);
    cutFlashMesh.rotation.x = -Math.PI * 0.5;
    riftWorldPivot.add(cutFlashMesh);

    // 4. Brecha Cósmica GLSL en forma de MEDIA LUNA arqueada hacia adelante (+X) frente a Tsuki
    const riftMat = this.trackMat(createDimensionalRiftMaterial());
    const riftMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(25, 14.5)), riftMat);
    riftMesh.position.set(5.4, 1.38, 0);
    riftMesh.rotation.order = 'YXZ';
    riftMesh.rotation.set(-Math.PI * 0.5, -Math.PI * 0.5, 0);

    // 5. Cicatriz abisal GLSL en media luna proyectada en el suelo debajo del corte
    const groundRiftMat = this.trackMat(createDimensionalRiftMaterial());
    const groundRiftMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(25, 14.5)), groundRiftMat);
    groundRiftMesh.position.set(5.4, 0.08, 0);
    groundRiftMesh.rotation.order = 'YXZ';
    groundRiftMesh.rotation.set(-Math.PI * 0.5, -Math.PI * 0.5, 0);
    riftWorldPivot.add(groundRiftMesh, riftMesh);

    // 6. 24 fragmentos de cristal distribuidos siguiendo la curva EXACTA de la media luna (0 GC)
    const shardGeo = this.trackGeo(new THREE.OctahedronGeometry(0.45, 0));
    const shardMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x060512,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const shardEdgeMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xc7d2fe,
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const shards: Array<{
      mesh: THREE.Mesh;
      baseX: number;
      baseY: number;
      baseZ: number;
      vx: number;
      vy: number;
      vz: number;
      rotSpeed: number;
      baseScale: number;
    }> = [];
    for (let k = 0; k < 24; k++) {
      const mesh = new THREE.Mesh(shardGeo, shardMat);
      const wire = new THREE.Mesh(shardGeo, shardEdgeMat);
      wire.scale.setScalar(1.07);
      mesh.add(wire);
      const u = k / 23; // 0..1 a lo largo del arco de la media luna
      const pxNorm = (u * 2 - 1) * 0.88;
      const baseZ = pxNorm * 11.4;
      const arcOuterY = 0.52 - 1.32 * pxNorm * pxNorm;
      const radialOff = (k % 2 === 0 ? 1 : -1) * (0.24 + (k % 3) * 0.25);
      const baseX = 5.4 + arcOuterY * 7.1 + radialOff;
      const baseY = 0.85 + (k % 4) * 0.42;
      riftWorldPivot.add(mesh);
      shards.push({
        mesh,
        baseX,
        baseY,
        baseZ,
        vx: 1.05 + (1 - pxNorm * pxNorm) * 0.9,
        vy: 0.36 + (k % 4) * 0.3,
        vz: pxNorm * 2.2,
        rotSpeed: (k % 2 === 0 ? 1 : -1) * (1.5 + (k % 5) * 0.45),
        baseScale: 0.52 + (k % 4) * 0.24,
      });
    }

    grp.userData = {
      drawPivot,
      riftWorldPivot,
      chakraHalo,
      haloMat,
      drawFlare,
      drawCrossH,
      drawCrossV,
      cutFlashMesh,
      cutFlashMat,
      riftMesh,
      groundRiftMesh,
      riftMat,
      groundRiftMat,
      shards,
      shardMat,
      shardEdgeMat,
    };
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

  private syncShadowClones(state: RenderState3D): void {
    this.syncPool(this.shadowClonePool, state.shadowClones.length, () => {
      const grp = new THREE.Group();

      const bodyMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x121520,
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const rimMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xdce4f2,
          transparent: true,
          opacity: 0.82,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );

      // Silueta espectral de Ronin (túnica de humo + kasa cónico + katana plateada + anillo en el suelo)
      const cloak = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.46, 1.52, 12)), bodyMat);
      cloak.position.y = 0.78;
      const kasa = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.68, 0.34, 16)), bodyMat);
      kasa.position.y = 1.68;
      const kasaRim = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.66, 0.022, 6, 20)), rimMat);
      kasaRim.rotation.x = Math.PI * 0.5;
      kasaRim.position.y = 1.54;
      const blade = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.035, 0.03, 1.25)), rimMat);
      blade.position.set(0.32, 0.96, 0.42);
      blade.rotation.set(0.2, 0.35, 0.15);
      const ring = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.55, 0.72, 20)), rimMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.05;

      grp.add(cloak, kasa, kasaRim, blade, ring);
      grp.userData = { bodyMat, rimMat, blade };
      this.scene.add(grp);
      return grp;
    });

    state.shadowClones.forEach((c, i) => {
      const grp = this.shadowClonePool[i];
      grp.position.set(
        c.x * WORLD_SCALE,
        Math.sin(state.elapsed * 5 + i * 2) * 0.05,
        c.y * WORLD_SCALE
      );
      grp.rotation.y = Math.atan2(Math.cos(c.angle), Math.sin(c.angle));
      const bodyMat = grp.userData.bodyMat as THREE.MeshBasicMaterial;
      const rimMat = grp.userData.rimMat as THREE.MeshBasicMaterial;
      const blade = grp.userData.blade as THREE.Mesh;
      // Al girar en su ataque circular, extiende horizontalmente la katana
      if (c.spinning) {
        blade.position.set(0.75, 0.95, 0.15);
        blade.rotation.set(0, Math.PI * 0.5, 0);
        blade.scale.set(1.2, 1.2, 1.35);
      } else {
        blade.position.set(0.32, 0.96, 0.42);
        blade.rotation.set(0.2, 0.35, 0.15);
        blade.scale.set(1, 1, 1);
      }
      bodyMat.opacity = c.alpha * 0.8;
      rimMat.color.setHex(c.evolved ? 0xe04856 : 0xdce4f2);
      rimMat.opacity = c.alpha * 0.88;
    });
  }

  /** Llamas espirituales 3D flotando sobre la cabeza de enemigos marcados por Farol de Ánimas */
  private syncAshFlames(state: RenderState3D): void {
    let markedCount = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i].ashMarked) markedCount++;
    }

    this.syncPool(this.ashFlamePool, markedCount, () => {
      const grp = new THREE.Group();
      const outerMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xff7b1c,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const coreMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfff0b3,
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const outerCone = new THREE.Mesh(this.ashFlameOuterGeo, outerMat);
      outerCone.position.y = 0.24;
      const baseBulb = new THREE.Mesh(this.ashFlameBulbGeo, outerMat);
      baseBulb.position.y = 0.08;
      const innerCore = new THREE.Mesh(this.ashFlameCoreGeo, coreMat);
      innerCore.position.y = 0.18;
      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xff9d3b,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.position.y = 0.18;
      halo.scale.set(0.95, 1.1, 1);

      grp.add(outerCone, baseBulb, innerCore, halo);
      grp.userData = { outerMat, haloMat: halo.material as THREE.SpriteMaterial };
      this.scene.add(grp);
      return grp;
    });

    let slot = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.ashMarked) continue;
      const grp = this.ashFlamePool[slot++];
      const headH = e.kind === 'boss' ? 4.8 : e.kind === 'miniboss' || e.kind === 'golem' ? 2.85 : 2.18;
      const flick = Math.sin(state.elapsed * 16 + e.id * 2.1);
      const sway = Math.cos(state.elapsed * 9 + e.id);
      grp.position.set(e.x * WORLD_SCALE, headH + flick * 0.06, e.y * WORLD_SCALE);
      grp.rotation.z = sway * 0.12;
      grp.scale.set(0.92 + flick * 0.1, 1.0 + flick * 0.18, 0.92 + flick * 0.1);
      const outerMat = grp.userData.outerMat as THREE.MeshBasicMaterial;
      const haloMat = grp.userData.haloMat as THREE.SpriteMaterial;
      outerMat.color.setHex(e.ashMarkEvolved ? 0xff4d3b : 0xff8524);
      haloMat.color.setHex(e.ashMarkEvolved ? 0xff6b4a : 0xffa640);
    }
  }

  /** Sigilo carmesí quebrado bajo los pies de enemigos expuestos por Presencia del Oni (+45% crit Estocada) */
  private syncOniExposed(state: RenderState3D): void {
    let count = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      if (state.enemies[i].oniExposed) count++;
    }

    this.syncPool(this.oniExposedPool, count, () => {
      const grp = new THREE.Group();
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xe03242,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const ringA = new THREE.Mesh(this.oniRingAGeo, mat);
      ringA.rotation.x = -Math.PI * 0.5;
      const ringB = new THREE.Mesh(this.oniRingBGeo, mat);
      ringB.rotation.x = -Math.PI * 0.5;
      const cross = new THREE.Mesh(this.oniCrossGeo, mat);
      cross.rotation.x = -Math.PI * 0.5;
      grp.add(ringA, ringB, cross);
      this.scene.add(grp);
      return grp;
    });

    let slot = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      if (!e.oniExposed) continue;
      const grp = this.oniExposedPool[slot++];
      const sc = e.kind === 'boss' ? 2.2 : e.kind === 'miniboss' ? 1.5 : e.kind === 'golem' ? 1.25 : 0.95;
      grp.position.set(e.x * WORLD_SCALE, 0.065, e.y * WORLD_SCALE);
      grp.rotation.y = state.elapsed * 2.4 + e.id;
      grp.scale.setScalar(sc * (0.94 + Math.sin(state.elapsed * 10 + e.id) * 0.06));
    }
  }

  /** Hilos de Cortes Latentes (estilo Vergil / Sekiro) vibrando sobre enemigos cortados durante Filo del Vacío */
  private syncVoidCutThreads(state: RenderState3D): void {
    let count = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      if ((state.enemies[i].voidCutStacks ?? 0) > 0) count++;
    }

    this.syncPool(this.voidCutPool, count, () => {
      const grp = new THREE.Group();
      const threadMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0xe0e7ff,
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const auraMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0x6366f1,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const t1 = new THREE.Mesh(this.voidCutLineGeo, threadMat);
      t1.rotation.z = 0.62;
      const t2 = new THREE.Mesh(this.voidCutLineGeo, auraMat);
      t2.rotation.z = -0.62;
      const t3 = new THREE.Mesh(this.voidCutLineGeo, threadMat);
      t3.rotation.z = 0.08;
      t3.scale.set(1.15, 0.75, 1);
      grp.add(t1, t2, t3);
      grp.userData = { t3 };
      this.scene.add(grp);
      return grp;
    });

    let slot = 0;
    for (let i = 0; i < state.enemies.length; i++) {
      const e = state.enemies[i];
      const stacks = e.voidCutStacks ?? 0;
      if (stacks <= 0) continue;
      const grp = this.voidCutPool[slot++];
      const h = e.kind === 'boss' ? 2.6 : e.kind === 'miniboss' || e.kind === 'golem' ? 1.5 : 1.05;
      const jitter = Math.sin(state.elapsed * 32 + e.id * 3) * 0.04;
      grp.position.set(e.x * WORLD_SCALE + jitter, h, e.y * WORLD_SCALE);
      grp.rotation.y = state.elapsed * 1.4 + e.id;
      const sc = 0.78 + stacks * 0.16;
      grp.scale.setScalar(sc);
      const t3 = grp.userData.t3 as THREE.Mesh;
      t3.visible = stacks >= 2;
    }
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
    for (let i = 0; i < state.dashStreaks.length; i++) {
      const st = state.dashStreaks[i];
      const m = this.dashStreakPool[i];
      m.position.set(st.x * WORLD_SCALE, 0.85, st.y * WORLD_SCALE);
      m.rotation.z = -st.angle;
      const len3d = st.length * WORLD_SCALE;
      m.scale.set(len3d, Math.max(0.25, st.alpha * 1.3), 1);
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.setHex(parseHexColor(st.color, 0xf0c878));
      mat.opacity = Math.max(0, st.alpha * 0.92);
    }
  }

  /** Cicatrices finas de tinta/plata quemadas sobre las losas tras Dash-Slash o Estocada de Luna Fría */
  private syncGroundScars(state: RenderState3D): void {
    this.syncPool(this.groundScarPool, state.groundScars.length, () => {
      const grp = new THREE.Group();
      const darkMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x090a10,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const glintMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: this.glowTex,
          color: 0xdce4f2,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const darkLine = new THREE.Mesh(this.scarDarkGeo, darkMat);
      darkLine.rotation.x = -Math.PI * 0.5;
      const glintLine = new THREE.Mesh(this.scarGlintGeo, glintMat);
      glintLine.rotation.x = -Math.PI * 0.5;
      glintLine.position.y = 0.01;
      grp.add(darkLine, glintLine);
      grp.userData = { darkMat, glintMat };
      this.scene.add(grp);
      return grp;
    });

    for (let i = 0; i < state.groundScars.length; i++) {
      const sc = state.groundScars[i];
      const grp = this.groundScarPool[i];
      grp.position.set(sc.x * WORLD_SCALE, 0.045, sc.y * WORLD_SCALE);
      grp.rotation.y = -sc.angle;
      const len3d = sc.length * WORLD_SCALE;
      grp.scale.set(len3d, 1, 1);
      const darkMat = grp.userData.darkMat as THREE.MeshBasicMaterial;
      const glintMat = grp.userData.glintMat as THREE.MeshBasicMaterial;
      darkMat.opacity = sc.alpha * 0.68;
      glintMat.color.setHex(parseHexColor(sc.color, 0xdce4f2));
      glintMat.opacity = sc.alpha * 0.72;
    }
  }

  /** Plumas negras esculpidas desprendiéndose de Tsuki al esquivar o esprintar */
  private syncCrowFeathers(state: RenderState3D): void {
    this.syncPool(this.crowFeatherPool, state.crowFeathers.length, () => {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x151826,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      const mesh = new THREE.Mesh(this.crowFeatherGeo, mat);
      this.scene.add(mesh);
      return mesh;
    });

    for (let i = 0; i < state.crowFeathers.length; i++) {
      const f = state.crowFeathers[i];
      const mesh = this.crowFeatherPool[i];
      mesh.position.set(f.x * WORLD_SCALE, f.height, f.y * WORLD_SCALE);
      mesh.rotation.set(Math.sin(f.rot * 0.7) * 0.8 + 0.5, f.rot, Math.cos(f.rot) * 0.6);
      (mesh.material as THREE.MeshBasicMaterial).opacity = f.alpha * 0.88;
    }
  }

  private buildLanternWispGroup(): THREE.Group {
    const grp = new THREE.Group();
    const wispGeo = this.trackGeo(new THREE.OctahedronGeometry(0.08, 0));
    const wispMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffd07a,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const wisps: THREE.Group[] = [];
    for (let k = 0; k < 2; k++) {
      const wg = new THREE.Group();
      const core = new THREE.Mesh(wispGeo, wispMat);
      const halo = new THREE.Sprite(
        this.trackMat(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0xff8c24,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        )
      );
      halo.scale.set(0.55, 0.55, 1);
      wg.add(core, halo);
      grp.add(wg);
      wisps.push(wg);
    }
    grp.userData = { wisps };
    return grp;
  }

  private syncLanternWisps(state: RenderState3D, px: number, pz: number): void {
    const lvl = state.player.lanternLevel;
    if (lvl <= 0) {
      this.lanternWispGroup.visible = false;
      return;
    }
    this.lanternWispGroup.visible = true;
    this.lanternWispGroup.position.set(px, 0, pz);
    const wisps = this.lanternWispGroup.userData.wisps as THREE.Group[];
    const count = lvl >= 3 ? 2 : 1;
    const speed = 2.1 + lvl * 0.25;
    for (let k = 0; k < wisps.length; k++) {
      const wg = wisps[k];
      wg.visible = k < count;
      if (!wg.visible) continue;
      const a = state.elapsed * speed + k * Math.PI;
      const r = 0.78 + Math.sin(state.elapsed * 3.2 + k) * 0.08;
      wg.position.set(
        Math.cos(a) * r,
        1.05 + Math.sin(state.elapsed * 4.5 + k * 2) * 0.16,
        Math.sin(a) * r
      );
      wg.rotation.y = state.elapsed * 4;
    }
  }

  /** Grupo 3D de la Ultimate "Excelsior" de Jayce: Sello Ateniense + Vórtice de carga + Cúpula Fresnel de Tormenta */
  private createJayceExcelsiorGroup(): THREE.Group {
    const grp = new THREE.Group();
    const sealMat = this.trackMat(createJayceAthenianSealMaterial());
    const sealMesh = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.0, 2.0)), sealMat);
    sealMesh.rotation.x = -Math.PI * 0.5;
    sealMesh.position.y = 0.07;

    const stormDomeMat = this.trackMat(createJayceStormDomeMaterial());
    const stormDome = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(1.0, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5)),
      stormDomeMat
    );
    stormDome.position.y = 0.08;

    const stormVortexMat = this.trackMat(createJayceSlashMaterial());
    const stormVortex = new THREE.Mesh(this.jayceVortexGeo, stormVortexMat);

    const ringGeo = this.trackGeo(new THREE.TorusGeometry(1.0, 0.025, 8, 40));
    const orbitalRingA = new THREE.Mesh(
      ringGeo,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x9cdbff,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    const orbitalRingB = new THREE.Mesh(
      ringGeo,
      this.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xf6d38b,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );

    grp.add(sealMesh, stormDome, stormVortex, orbitalRingA, orbitalRingB);
    grp.userData = {
      sealMesh,
      sealMat,
      stormDome,
      stormDomeMat,
      stormVortex,
      stormVortexMat,
      orbitalRingA,
      orbitalRingB,
    };
    return grp;
  }

  /** Aura de Ascensión Voltaica: rayos irregulares ceñidos al cuerpo 3D de Jayce + sello fino en el suelo */
  private createJayceVoltAuraGroup(): THREE.Group {
    const grp = new THREE.Group();

    // 1. Sello ateniense refinado en el suelo (anillos filigrana + chispas finas indicando estado activo)
    const sealMat = this.trackMat(createJayceAthenianSealMaterial());
    const groundSeal = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.05, 2.05)), sealMat);
    groundSeal.rotation.x = -Math.PI * 0.5;
    groundSeal.position.y = 0.05;
    grp.add(groundSeal);

    // 2. 7 rayos irregulares independientes que recorren y saltan ceñidos al cuerpo 3D (cero tornado / cero humo)
    const boltGeoA = this.trackGeo(createJayceBodyBoltGeometry(Math.PI * 0.68, 0.42, 0.64, 0.11));
    const boltGeoB = this.trackGeo(createJayceBodyBoltGeometry(Math.PI * 0.85, 0.48, 0.46, 0.10));
    const bolts: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; seed: number; baseY: number; rate: number }> = [];
    const specs: Array<{ y: number; rate: number; wide: boolean }> = [
      { y: 0.42, rate: 5.8, wide: false },
      { y: 0.72, rate: 7.1, wide: true },
      { y: 0.96, rate: 6.4, wide: false },
      { y: 1.18, rate: 8.3, wide: true },
      { y: 1.38, rate: 6.9, wide: false },
      { y: 1.56, rate: 7.7, wide: false },
      { y: 0.84, rate: 9.2, wide: true },
    ];
    for (let i = 0; i < specs.length; i++) {
      const sp = specs[i];
      const mat = this.trackMat(createJayceBodyBoltMaterial(i * 1.73 + 0.4));
      const mesh = new THREE.Mesh(sp.wide ? boltGeoB : boltGeoA, mat);
      mesh.position.y = sp.y;
      grp.add(mesh);
      bolts.push({ mesh, mat, seed: i * 3.17 + 1.1, baseY: sp.y, rate: sp.rate });
    }

    grp.userData = { sealMat, bolts };
    return grp;
  }

  private syncJayceVoltAura(state: RenderState3D, px: number, pz: number): void {
    const active = state.player.characterId === 'jayce' && state.player.voltBodyActive;
    if (!active) {
      this.jayceVoltAuraGroup.visible = false;
      return;
    }
    this.jayceVoltAuraGroup.visible = true;
    this.jayceVoltAuraGroup.position.set(px, 0, pz);
    const ud = this.jayceVoltAuraGroup.userData;
    const sealMat = ud.sealMat as THREE.ShaderMaterial;
    const bolts = ud.bolts as Array<{
      mesh: THREE.Mesh;
      mat: THREE.ShaderMaterial;
      seed: number;
      baseY: number;
      rate: number;
    }>;

    const t = state.elapsed;
    sealMat.uniforms.uTime.value = t * 1.25;
    sealMat.uniforms.uAlpha.value = 0.74 + Math.sin(t * 10) * 0.08;
    sealMat.uniforms.uCharge.value = 0.9;

    // Cada rayo aparece en destellos cortos e irregulares en distintas alturas y ángulos alrededor del cuerpo
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      const phase = t * b.rate + b.seed;
      const cycle = Math.floor(phase);
      const frac = phase - cycle;

      // Pseudo-random determinista (0 GC) por ciclo: ~65% de los ciclos enciende un rayo distinto
      const h1 = Math.sin(cycle * 12.9898 + b.seed * 78.233) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(cycle * 39.346 + b.seed * 11.135) * 43758.5453;
      const r2 = h2 - Math.floor(h2);
      const h3 = Math.sin(cycle * 73.156 + b.seed * 27.41) * 43758.5453;
      const r3 = h3 - Math.floor(h3);

      // Envolvente eléctrica rápida (flash nítido que se extingue antes de saltar a otro punto)
      const onWindow = r1 > 0.28 && frac < 0.72;
      if (!onWindow) {
        b.mesh.visible = false;
        continue;
      }

      const env = Math.sin((frac / 0.72) * Math.PI);
      b.mesh.visible = true;
      b.mesh.position.set(
        (r2 - 0.5) * 0.14,
        b.baseY + (r3 - 0.5) * 0.24,
        (r1 - 0.5) * 0.14
      );
      b.mesh.rotation.set(
        (r2 - 0.5) * 1.15,
        r1 * Math.PI * 2 + frac * 0.45,
        (r3 - 0.5) * 1.05
      );
      const sc = 0.84 + r3 * 0.34;
      b.mesh.scale.set(sc, 0.85 + r2 * 0.35, sc);
      b.mat.uniforms.uTime.value = t;
      b.mat.uniforms.uAlpha.value = Math.min(1, env * 1.25);
    }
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
      this.instColor.setHex(parseHexColor(pt.color, 0xffd28a)).multiplyScalar(Math.max(0.1, pt.alpha));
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
      this.bossOrdnanceCoreGeo,
      this.bossOrdnanceNoseGeo,
      this.bossOrdnanceRingGeo,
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
      this.overheadCrescentGeos.ink,
      this.overheadCrescentGeos.edge,
      this.overheadCrescentGeos.crimson,
      this.jayceCrescentGeo,
      this.jayceCrescentHelixGeo,
      this.jayceVortexGeo,
      this.jayceMachConeGeo,
      this.jayceThrustHelixA,
      this.jayceThrustHelixB,
      this.jayceChainGeo,
      this.jayceSpearTipGeo,
      this.jayceShockRingGeo,
      this.jayceAthenianSweepGeo,
      this.jayceAthenianSpinGeo,
      this.jayceAthenianThrustGeo,
      this.vaelenSlashArcGeo,
      this.vaelenWindArcGeo,
      this.vaelenWhirlwindArcGeo,
      this.vaelenWhirlwindWindGeo,
      this.vaelenLightStreaksGeo,
      this.vaelenBladeFireGeo,
      this.orbTrailArcGeo,
      this.tsukiVertSlashGeo,
      this.tsukiVertWindGeo,
      this.boltUnitCylGeo,
      this.ashFlameOuterGeo,
      this.ashFlameBulbGeo,
      this.ashFlameCoreGeo,
      this.oniRingAGeo,
      this.oniRingBGeo,
      this.oniCrossGeo,
      this.voidCutLineGeo,
      this.scarDarkGeo,
      this.scarGlintGeo,
      this.crowFeatherGeo,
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
    this.bossOrdnanceIronMat.dispose();
    this.bossOrdnanceRimMat.dispose();
    this.bossOrdnanceEmberMat.dispose();
    this.enemyEvilCoreMat.dispose();
    this.enemyEvilFireCoreMat.dispose();
    this.gemShardIM.dispose();
    this.gemRingIM.dispose();
    this.gemGlowIM.dispose();
    this.sparkIM.dispose();
    this.bossPortalGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    this.fxLight.dispose();
    this.portalLight.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials.length = 0;
  }
}

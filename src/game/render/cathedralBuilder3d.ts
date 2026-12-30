import * as THREE from 'three';
import { CATHEDRAL_BAY_3D, CATHEDRAL_BAY_OBSTACLES } from '../core/cathedralLayout';
import type { SharedMaterials } from './materials3d';
import { quantizeGeometry } from './meshOptimize3d';
import {
  createCathedralRunnerTexture,
  createClothWeaveMaps,
  createContactShadowTexture,
  createStainedGlassTexture,
} from './pbrTextures3d';
import { createFlameWispTexture } from './proceduralAssets3d';

export interface CathedralScene3D {
  root: THREE.Group;
  update: (elapsed: number) => void;
  setOcclusionTarget: (
    camX: number,
    camY: number,
    camZ: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => void;
  dispose: () => void;
}

/**
 * Construye la grilla 3×3 (72×72 unidades) de la Catedral Gótica usando `InstancedMesh`
 * para colapsar ~300 draw calls a ~14 draw calls, elevando a la vez el detalle arquitectónico
 * (plintos escalonados, capiteles góticos, braseros con cuenco y llamas cruzadas 3D,
 * bancos con apoyabrazos tallados, alfombra bordada y vitrales ojivales proyectados).
 */
export function buildCathedralArchitecture(
  materials: SharedMaterials,
  glowTex: THREE.CanvasTexture
): CathedralScene3D {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    quantizeGeometry(g);
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Pre-calculate obstacle counts per bay
  const pillarObs = CATHEDRAL_BAY_OBSTACLES.filter((o) => o.kind === 'pillar');
  const pewObs = CATHEDRAL_BAY_OBSTACLES.filter((o) => o.kind === 'pew');
  const bayCount = 9; // 3×3
  const totalMainPillars = bayCount * pillarObs.length;
  // 4 columnas esbeltas secundarias por bay (distinto grosor, con capiteles, fuera de colisión)
  const secondaryOffsets: ReadonlyArray<readonly [number, number]> = [
    [-10.6, -8.0],
    [-10.6, 8.0],
    [10.6, -8.0],
    [10.6, 8.0],
  ];
  const totalSecondaryPillars = bayCount * secondaryOffsets.length;
  const totalAllPillars = totalMainPillars + totalSecondaryPillars;
  const totalPews = bayCount * pewObs.length;

  // --- Geometries ---
  const runnerGeo = trackGeo(new THREE.PlaneGeometry(3.55, CATHEDRAL_BAY_3D));
  runnerGeo.rotateX(-Math.PI * 0.5);

  const plinthGeo = trackGeo(new THREE.CylinderGeometry(1.06, 1.24, 0.54, 8));
  const collarGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.98, 0.24, 8));
  const shaftGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.7, 7.6, 12));
  const ringGeo = trackGeo(new THREE.TorusGeometry(0.69, 0.075, 8, 16));
  ringGeo.rotateX(Math.PI * 0.5);
  const capitalGeo = trackGeo(new THREE.CylinderGeometry(1.18, 0.66, 0.72, 8));
  const capitalCrownGeo = trackGeo(new THREE.CylinderGeometry(1.36, 1.06, 0.28, 8));
  const abacusGeo = trackGeo(new THREE.BoxGeometry(1.94, 0.34, 1.94));
  const archBeamGeo = trackGeo(new THREE.BoxGeometry(0.68, 0.56, CATHEDRAL_BAY_3D));
  const gothicArchGeo = trackGeo(createGothicPointedArchGeometry(19.6, 4.6, 0.72));

  // Arquitectura monumental de horizonte en 3+ capas (>= 1.0 m de separación en profundidad):
  // Capa 0: muro base (0m) | Capa 1: contrafuertes (+1.3m) | Capa 2: arcos nervados (+2.5m) | Capa 3: galería + barandas (+3.7m)
  const horizonWallGeo = trackGeo(new THREE.BoxGeometry(78, 20, 1.4));
  const horizonButtressGeo = trackGeo(new THREE.BoxGeometry(1.9, 21.5, 2.6));
  const wallRibArchGeo = trackGeo(createGothicPointedArchGeometry(8.6, 4.2, 0.58));
  const galleryDeckGeo = trackGeo(new THREE.BoxGeometry(76, 0.55, 2.2));
  const galleryBalustradeGeo = trackGeo(createGothicBalustradeGeometry(8.0, 1.15));
  const horizonWindowGeo = trackGeo(new THREE.PlaneGeometry(5.6, 11.4));
  const godRayGeo = trackGeo(new THREE.PlaneGeometry(5.8, 17.5));

  // Wall/pillar braziers
  const standGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.2, 1.82, 8));
  const bowlGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.16, 0.34, 8));
  const emberBedGeo = trackGeo(new THREE.SphereGeometry(0.28, 10, 6));
  emberBedGeo.scale(1, 0.45, 1);

  // Crossed-quad 3D flame geometry (renders 3D fire volume in 1 draw call via InstancedMesh)
  const flameQuadGeo = trackGeo(createCrossedFlameGeometry(0.82, 1.15));
  const flameHaloGeo = trackGeo(new THREE.PlaneGeometry(1.85, 1.85));

  // Carved Gothic pews
  const pewSeatGeo = trackGeo(new THREE.BoxGeometry(2.94, 0.38, 0.7));
  const pewBackGeo = trackGeo(new THREE.BoxGeometry(2.9, 0.44, 0.14));
  const pewArmGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.64, 0.74));

  // Stained glass floor projection
  const stainGeo = trackGeo(new THREE.PlaneGeometry(6.2, 5.4));
  stainGeo.rotateX(-Math.PI * 0.5);

  // Fake contact AO decals (pilares, braseros, bancos y bordes de alfombra)
  const aoDiscGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  aoDiscGeo.rotateX(-Math.PI * 0.5);
  const runnerAoGeo = trackGeo(new THREE.PlaneGeometry(4.45, CATHEDRAL_BAY_3D));
  runnerAoGeo.rotateX(-Math.PI * 0.5);

  // --- Materials ---
  const runnerTex = createCathedralRunnerTexture();
  const clothWeave = createClothWeaveMaps();
  const stainTex = createStainedGlassTexture();
  const flameTex = createFlameWispTexture();
  const contactAoTex = createContactShadowTexture();
  const runnerAoTex = createRunnerAoTexture();
  texs.push(runnerTex, clothWeave.normalMap, clothWeave.roughnessMap, stainTex, flameTex, contactAoTex, runnerAoTex);

  const runnerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: runnerTex,
      normalMap: clothWeave.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: clothWeave.roughnessMap,
      roughness: 0.92,
      metalness: 0.08,
    })
  );

  const emberBedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6b24,
      emissive: 0xff5a18,
      emissiveIntensity: 1.1,
      roughness: 0.7,
      metalness: 0.1,
    })
  );

  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: flameTex,
      color: 0xf59436,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const flameHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xe67c24,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const stainMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: stainTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.17,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const contactAoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: contactAoTex,
      color: 0x040407,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const runnerAoMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: runnerAoTex,
      color: 0x050408,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  // Vitrales ojivales iluminados en los muros de fondo (sin fondo vacío)
  const horizonWindowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: stainTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // Haces volumétricos suaves descendiendo desde los vitrales hacia la nave
  const godRayMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // --- InstancedMeshes ---
  const makeInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number,
    castShadow = false,
    receiveShadow = false
  ): THREE.InstancedMesh => {
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    im.matrixAutoUpdate = false;
    im.frustumCulled = false; // root snaps with player across 72×72 grid
    root.add(im);
    return im;
  };

  // --- Materiales arquitectónicos con recorte de transparencia por oclusión (cámara -> héroe) ---
  const occUniforms = {
    uOccCamPos: { value: new THREE.Vector3(0, 14, 12) },
    uOccPlayerPos: { value: new THREE.Vector3(0, 1.05, 0) },
    uOccRadius: { value: 1.85 },
  };

  const makeOccludableMaterial = (base: THREE.MeshStandardMaterial, key: string): THREE.MeshStandardMaterial => {
    const mat = trackMat(base.clone());
    mat.customProgramCacheKey = () => `cathedral_occ_${key}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uOccCamPos = occUniforms.uOccCamPos;
      shader.uniforms.uOccPlayerPos = occUniforms.uOccPlayerPos;
      shader.uniforms.uOccRadius = occUniforms.uOccRadius;

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
varying vec3 vOccWorldPos;`
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
vec4 occWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  occWp = instanceMatrix * occWp;
#endif
occWp = modelMatrix * occWp;
vOccWorldPos = occWp.xyz;`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform vec3 uOccCamPos;
uniform vec3 uOccPlayerPos;
uniform float uOccRadius;
varying vec3 vOccWorldPos;

float bayer4x4(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int idx = y * 4 + x;
  if (idx == 0) return 0.0 / 16.0;
  if (idx == 1) return 8.0 / 16.0;
  if (idx == 2) return 2.0 / 16.0;
  if (idx == 3) return 10.0 / 16.0;
  if (idx == 4) return 12.0 / 16.0;
  if (idx == 5) return 4.0 / 16.0;
  if (idx == 6) return 14.0 / 16.0;
  if (idx == 7) return 6.0 / 16.0;
  if (idx == 8) return 3.0 / 16.0;
  if (idx == 9) return 11.0 / 16.0;
  if (idx == 10) return 1.0 / 16.0;
  if (idx == 11) return 9.0 / 16.0;
  if (idx == 12) return 15.0 / 16.0;
  if (idx == 13) return 7.0 / 16.0;
  if (idx == 14) return 13.0 / 16.0;
  return 5.0 / 16.0;
}`
        )
        .replace(
          '#include <dithering_fragment>',
          `{
  vec3 seg = uOccPlayerPos - uOccCamPos;
  float segLenSq = max(dot(seg, seg), 0.0001);
  float t = dot(vOccWorldPos - uOccCamPos, seg) / segLenSq;
  if (t > 0.06 && t < 0.96) {
    vec3 closest = uOccCamPos + seg * t;
    float dist = length(vOccWorldPos - closest);
    if (dist < uOccRadius) {
      float radial = 1.0 - smoothstep(uOccRadius * 0.36, uOccRadius, dist);
      float depthFade = smoothstep(0.06, 0.2, t) * (1.0 - smoothstep(0.86, 0.96, t));
      float cutout = radial * depthFade * 0.74;
      if (bayer4x4(gl_FragCoord.xy) < cutout) discard;
    }
  }
}
#include <dithering_fragment>`
        );
    };
    return mat;
  };

  const archSlateStone = makeOccludableMaterial(materials.slateStone, 'slate');
  const archObsidian = makeOccludableMaterial(materials.obsidian, 'obsidian');
  const archBronze = makeOccludableMaterial(materials.bronze, 'bronze');
  const archSteelDark = makeOccludableMaterial(materials.steelDark, 'steel');

  const runnerIM = makeInstanced(runnerGeo, runnerMat, bayCount, false, true);
  const runnerAoIM = makeInstanced(runnerAoGeo, runnerAoMat, bayCount, false, false);
  const contactAoIM = makeInstanced(aoDiscGeo, contactAoMat, totalMainPillars * 2 + totalSecondaryPillars + totalPews, false, false);
  const plinthIM = makeInstanced(plinthGeo, archSlateStone, totalAllPillars, true, true);
  const collarIM = makeInstanced(collarGeo, archObsidian, totalAllPillars, true, true);
  const shaftIM = makeInstanced(shaftGeo, archSlateStone, totalAllPillars, true, true);
  const ringIM = makeInstanced(ringGeo, archBronze, totalAllPillars * 2, false, false);
  const capitalIM = makeInstanced(capitalGeo, archSlateStone, totalAllPillars, false, true);
  const capitalCrownIM = makeInstanced(capitalCrownGeo, archBronze, totalAllPillars, false, true);
  const abacusIM = makeInstanced(abacusGeo, archObsidian, totalAllPillars, false, false);
  const beamIM = makeInstanced(archBeamGeo, archObsidian, bayCount * 2, false, false);
  const gothicArchIM = makeInstanced(gothicArchGeo, archObsidian, bayCount * 2, false, false);

  // Horizonte monumental en 3+ capas (+3 draw calls instanciados: arcos nervados, galería y barandas)
  const horizonWallIM = makeInstanced(horizonWallGeo, materials.obsidian, 4, false, false);
  const horizonButtressIM = makeInstanced(horizonButtressGeo, materials.slateStone, 36, false, false);
  const wallRibArchIM = makeInstanced(wallRibArchGeo, materials.slateStone, 32, false, true);
  const galleryDeckIM = makeInstanced(galleryDeckGeo, materials.obsidian, 4, false, true);
  // Barandas en 4 muros (32 tramos) + galerías laterales de la nave central (bayCount * 4 tramos)
  const galleryBalustradeIM = makeInstanced(galleryBalustradeGeo, archSlateStone, 32 + bayCount * 4, false, true);
  const horizonWindowIM = makeInstanced(horizonWindowGeo, horizonWindowMat, 24, false, false);
  const godRayIM = makeInstanced(godRayGeo, godRayMat, 16, false, false);

  const standIM = makeInstanced(standGeo, archSteelDark, totalMainPillars, true, true);
  const bowlIM = makeInstanced(bowlGeo, archObsidian, totalMainPillars, true, true);
  const emberBedIM = makeInstanced(emberBedGeo, emberBedMat, totalMainPillars, false, false);
  const flameIM = makeInstanced(flameQuadGeo, flameMat, totalMainPillars, false, false);
  const flameHaloIM = makeInstanced(flameHaloGeo, flameHaloMat, totalMainPillars, false, false);

  const pewSeatIM = makeInstanced(pewSeatGeo, archSlateStone, totalPews, true, true);
  const pewBackIM = makeInstanced(pewBackGeo, archObsidian, totalPews, true, true);
  const pewArmIM = makeInstanced(pewArmGeo, archSlateStone, totalPews * 2, true, true);

  const stainCoords: Array<[number, number, number]> = [
    [0, -6.2, 0xe59024], // Ámbar solar
    [0, 6.2, 0xc22246], // Carmesí catedral
    [-5.0, 3.6, 0x249c88], // Jade espectral
    [5.0, -3.6, 0xd4741c], // Bronce encendido
  ];
  const stainIM = makeInstanced(stainGeo, stainMat, bayCount * stainCoords.length, false, false);

  // Store brazier flame anchor positions for cheap per-frame flicker
  const flamePositions: Array<{ x: number; y: number; z: number; phase: number }> = [];

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  let bayIdx = 0;
  let aoIdx = 0;
  let pillarIdx = 0;
  let mainPillarIdx = 0;
  let ringIdx = 0;
  let beamIdx = 0;
  let archIdx = 0;
  let balustradeIdx = 0;
  let pewIdx = 0;
  let armIdx = 0;
  let stainIdx = 0;

  for (let bx = -1; bx <= 1; bx++) {
    for (let bz = -1; bz <= 1; bz++) {
      const ox = bx * CATHEDRAL_BAY_3D;
      const oz = bz * CATHEDRAL_BAY_3D;

      // Embroidered carpet runner + soft contact AO under carpet borders
      dummy.position.set(ox, 0.016, oz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      runnerIM.setMatrixAt(bayIdx, dummy.matrix);

      dummy.position.set(ox, 0.009, oz);
      dummy.updateMatrix();
      runnerAoIM.setMatrixAt(bayIdx, dummy.matrix);
      bayIdx++;

      // Overhead longitudinal beams & vaulted Gothic pointed arches spanning the nave
      for (const ax of [-9.8, 9.8]) {
        dummy.position.set(ox + ax, 8.35, oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        beamIM.setMatrixAt(beamIdx++, dummy.matrix);
      }
      for (const az of [-6.0, 6.0]) {
        dummy.position.set(ox, 8.2, oz + az);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gothicArchIM.setMatrixAt(archIdx++, dummy.matrix);
      }

      // Primary monumental piers & attached iron braziers (grosor monumental 1.12x con capiteles esculpidos)
      for (const obs of pillarObs) {
        const px = ox + obs.x;
        const pz = oz + obs.z;
        const rScale = 1.12;

        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.scale.set(rScale, 1, rScale);

        dummy.position.set(px, 0.27, pz);
        dummy.updateMatrix();
        plinthIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.position.set(px, 0.65, pz);
        dummy.updateMatrix();
        collarIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(px, 4.45, pz);
        dummy.updateMatrix();
        shaftIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.position.set(px, 1.58, pz);
        dummy.updateMatrix();
        ringIM.setMatrixAt(ringIdx++, dummy.matrix);

        dummy.position.set(px, 5.45, pz);
        dummy.updateMatrix();
        ringIM.setMatrixAt(ringIdx++, dummy.matrix);

        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.position.set(px, 7.82, pz);
        dummy.updateMatrix();
        capitalIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.position.set(px, 8.22, pz);
        dummy.updateMatrix();
        capitalCrownIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(px, 8.48, pz);
        dummy.updateMatrix();
        abacusIM.setMatrixAt(pillarIdx, dummy.matrix);

        // Iron brazier beside the column facing the nave
        dummy.scale.set(1, 1, 1);
        const sx = px + (obs.x > 0 ? -1.55 : 1.55);
        dummy.position.set(sx, 0.91, pz);
        dummy.updateMatrix();
        standIM.setMatrixAt(mainPillarIdx, dummy.matrix);

        dummy.position.set(sx, 1.94, pz);
        dummy.updateMatrix();
        bowlIM.setMatrixAt(mainPillarIdx, dummy.matrix);

        dummy.position.set(sx, 2.08, pz);
        dummy.updateMatrix();
        emberBedIM.setMatrixAt(mainPillarIdx, dummy.matrix);

        flamePositions.push({ x: sx, y: 2.15, z: pz, phase: mainPillarIdx * 1.37 });

        dummy.position.set(sx, 2.55, pz);
        dummy.rotation.set(0, mainPillarIdx * 0.7, 0);
        dummy.updateMatrix();
        flameIM.setMatrixAt(mainPillarIdx, dummy.matrix);

        // Ground-angled glow halo
        dummy.position.set(sx, 2.35, pz);
        dummy.rotation.set(-Math.PI * 0.35, 0, 0);
        dummy.updateMatrix();
        flameHaloIM.setMatrixAt(mainPillarIdx, dummy.matrix);

        // Fake contact AO under pillar plinth and brazier stand
        dummy.position.set(px, 0.011, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(4.1, 1, 4.1);
        dummy.updateMatrix();
        contactAoIM.setMatrixAt(aoIdx++, dummy.matrix);

        dummy.position.set(sx, 0.011, pz);
        dummy.scale.set(1.55, 1, 1.55);
        dummy.updateMatrix();
        contactAoIM.setMatrixAt(aoIdx++, dummy.matrix);

        mainPillarIdx++;
        pillarIdx++;
      }

      // Secondary slender colonnettes (grosor 0.62x + capiteles propios) y barandas laterales de galería
      for (const [sox, soz] of secondaryOffsets) {
        const px = ox + sox;
        const pz = oz + soz;
        const rScale = 0.62;

        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.scale.set(rScale, 0.88, rScale);

        dummy.position.set(px, 0.24, pz);
        dummy.updateMatrix();
        plinthIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.position.set(px, 0.58, pz);
        dummy.updateMatrix();
        collarIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(rScale, 0.92, rScale);
        dummy.position.set(px, 4.05, pz);
        dummy.updateMatrix();
        shaftIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.scale.set(rScale, 0.85, rScale);
        dummy.position.set(px, 1.45, pz);
        dummy.updateMatrix();
        ringIM.setMatrixAt(ringIdx++, dummy.matrix);

        dummy.position.set(px, 4.95, pz);
        dummy.updateMatrix();
        ringIM.setMatrixAt(ringIdx++, dummy.matrix);

        dummy.rotation.set(0, Math.PI / 8, 0);
        dummy.scale.set(rScale * 1.12, 0.85, rScale * 1.12);
        dummy.position.set(px, 7.15, pz);
        dummy.updateMatrix();
        capitalIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.position.set(px, 7.52, pz);
        dummy.updateMatrix();
        capitalCrownIM.setMatrixAt(pillarIdx, dummy.matrix);

        dummy.rotation.set(0, 0, 0);
        dummy.position.set(px, 7.75, pz);
        dummy.updateMatrix();
        abacusIM.setMatrixAt(pillarIdx, dummy.matrix);

        // Contact AO under slender column
        dummy.position.set(px, 0.011, pz);
        dummy.scale.set(2.4, 1, 2.4);
        dummy.updateMatrix();
        contactAoIM.setMatrixAt(aoIdx++, dummy.matrix);

        // Baranda gótica conectando los pilares laterales en el borde de la nave
        dummy.position.set(ox + (sox < 0 ? -10.8 : 10.8), 0.58, oz + (soz < 0 ? -4.2 : 4.2));
        dummy.rotation.set(0, Math.PI * 0.5, 0);
        dummy.scale.set(0.82, 0.85, 1);
        dummy.updateMatrix();
        galleryBalustradeIM.setMatrixAt(balustradeIdx++, dummy.matrix);

        pillarIdx++;
      }

      // Carved stone pews
      for (const obs of pewObs) {
        const px = ox + obs.x;
        const pz = oz + obs.z;
        const rotY = obs.rotY ?? 0;
        const cosR = Math.cos(rotY);
        const sinR = Math.sin(rotY);

        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(px, 0.19, pz);
        dummy.updateMatrix();
        pewSeatIM.setMatrixAt(pewIdx, dummy.matrix);

        // Backrest offset along local +Z
        dummy.position.set(px + sinR * 0.28, 0.58, pz + cosR * 0.28);
        dummy.updateMatrix();
        pewBackIM.setMatrixAt(pewIdx, dummy.matrix);

        // Left & right carved armrests along local ±X
        for (const side of [-1.42, 1.42]) {
          dummy.position.set(px + cosR * side, 0.32, pz - sinR * side);
          dummy.updateMatrix();
          pewArmIM.setMatrixAt(armIdx++, dummy.matrix);
        }

        // Soft contact AO footprint under each pew
        dummy.position.set(px, 0.01, pz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(3.85, 1, 1.55);
        dummy.updateMatrix();
        contactAoIM.setMatrixAt(aoIdx++, dummy.matrix);

        pewIdx++;
      }

      // Gothic stained-glass light pools
      for (const [lx, lz, hex] of stainCoords) {
        dummy.position.set(ox + lx, 0.024, oz + lz);
        dummy.rotation.set(0, lx < 0 ? 0.14 : lx > 0 ? -0.14 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stainIM.setMatrixAt(stainIdx, dummy.matrix);
        colorTmp.setHex(hex);
        stainIM.setColorAt(stainIdx, colorTmp);
        stainIdx++;
      }
    }
  }

  // --- Muros perimetrales de horizonte, contrafuertes, vitrales ojivales y haces de luz ---
  const wallDist = 37.5;
  const wallDefs: Array<{ x: number; z: number; rotY: number }> = [
    { x: 0, z: -wallDist, rotY: 0 },
    { x: 0, z: wallDist, rotY: Math.PI },
    { x: -wallDist, z: 0, rotY: Math.PI * 0.5 },
    { x: wallDist, z: 0, rotY: -Math.PI * 0.5 },
  ];
  const windowPalette = [0xe89b38, 0xb82b48, 0x4b6cb8, 0xd88c34, 0x2f8a7c, 0xc97b2c];
  let buttIdx = 0;
  let wallArchIdx = 0;
  let winIdx = 0;
  let rayIdx = 0;

  for (let w = 0; w < wallDefs.length; w++) {
    const wd = wallDefs[w];
    // Capa 0: Muro perimetral base
    dummy.position.set(wd.x, 9.5, wd.z);
    dummy.rotation.set(0, wd.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    horizonWallIM.setMatrixAt(w, dummy.matrix);

    const cosW = Math.cos(wd.rotY);
    const sinW = Math.sin(wd.rotY);
    const inX = sinW; // apunta hacia el interior de la catedral
    const inZ = cosW;

    // Capa 3a: Galería / triforio saliente (+3.6 m respecto al muro base)
    dummy.position.set(wd.x + inX * 3.6, 5.4, wd.z + inZ * 3.6);
    dummy.rotation.set(0, wd.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    galleryDeckIM.setMatrixAt(w, dummy.matrix);

    // Capa 1: 9 contrafuertes monumentales (+1.3 m respecto al muro base)
    for (let b = -4; b <= 4; b++) {
      const along = b * 8.6;
      const bx = wd.x + cosW * along + inX * 1.3;
      const bz = wd.z - sinW * along + inZ * 1.3;
      dummy.position.set(bx, 10.2, bz);
      dummy.rotation.set(0, wd.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      horizonButtressIM.setMatrixAt(buttIdx++, dummy.matrix);

      // Capa 2: 8 arcos ojivales nervados entre contrafuertes (+2.5 m respecto al muro base, >=1.2 m delante de contrafuertes)
      // Capa 3b: 8 tramos de barandas góticas en el borde de la galería (+3.9 m respecto al muro base, >=1.4 m delante de arcos)
      if (b < 4) {
        const midAlong = (b + 0.5) * 8.6;
        dummy.position.set(wd.x + cosW * midAlong + inX * 2.5, 6.2, wd.z - sinW * midAlong + inZ * 2.5);
        dummy.rotation.set(0, wd.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        wallRibArchIM.setMatrixAt(wallArchIdx++, dummy.matrix);

        dummy.position.set(wd.x + cosW * midAlong + inX * 3.9, 6.25, wd.z - sinW * midAlong + inZ * 3.9);
        dummy.rotation.set(0, wd.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        galleryBalustradeIM.setMatrixAt(balustradeIdx++, dummy.matrix);
      }
    }

    // 6 vitrales ojivales altos iluminados entre los contrafuertes
    for (let k = 0; k < 6; k++) {
      const along = (k - 2.5) * 11.4;
      const wx = wd.x + cosW * along + inX * 1.1;
      const wz = wd.z - sinW * along + inZ * 1.1;
      dummy.position.set(wx, 8.6, wz);
      dummy.rotation.set(0, wd.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      horizonWindowIM.setMatrixAt(winIdx, dummy.matrix);
      const colHex = windowPalette[(w * 3 + k) % windowPalette.length];
      colorTmp.setHex(colHex);
      horizonWindowIM.setColorAt(winIdx, colorTmp);
      winIdx++;

      // Haces volumétricos inclinados en 4 de los 6 ventanales por muro
      if (k >= 1 && k <= 4) {
        dummy.position.set(wx + inX * 5.2, 5.4, wz + inZ * 5.2);
        dummy.rotation.set(0, wd.rotY, 0);
        dummy.rotateX(0.46);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        godRayIM.setMatrixAt(rayIdx, dummy.matrix);
        godRayIM.setColorAt(rayIdx, colorTmp);
        rayIdx++;
      }
    }
  }

  for (const child of root.children) {
    if (child instanceof THREE.InstancedMesh) {
      child.instanceMatrix.needsUpdate = true;
      if (child.instanceColor) child.instanceColor.needsUpdate = true;
    }
  }

  const update = (elapsed: number) => {
    for (let i = 0; i < flamePositions.length; i++) {
      const f = flamePositions[i];
      const wave = Math.sin(elapsed * 11.5 + f.phase) * 0.14 + Math.cos(elapsed * 17.3 + f.phase * 2) * 0.06;
      const sx = 1 + wave * 0.45;
      const sy = 1 + wave;

      dummy.position.set(f.x, f.y + sy * 0.44, f.z);
      dummy.rotation.set(0, f.phase + elapsed * 0.35, Math.sin(elapsed * 6 + f.phase) * 0.06);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      flameIM.setMatrixAt(i, dummy.matrix);
    }
    flameIM.instanceMatrix.needsUpdate = true;
  };

  const setOcclusionTarget = (
    camX: number,
    camY: number,
    camZ: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => {
    occUniforms.uOccCamPos.value.set(camX, camY, camZ);
    occUniforms.uOccPlayerPos.value.set(playerX, playerY, playerZ);
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
    });
    for (const g of geos) g.dispose();
    for (const m of mats) m.dispose();
    for (const t of texs) t.dispose();
  };

  return { root, update, setOcclusionTarget, dispose };
}

/** Creates 2 intersecting vertical quads (X-shape) so 3D flames look volumetric from any camera angle */
function createCrossedFlameGeometry(width: number, height: number): THREE.BufferGeometry {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const positions = new Float32Array([
    // Quad 1 (XY)
    -hw, -hh, 0,  hw, -hh, 0,  hw, hh, 0,
    -hw, -hh, 0,  hw, hh, 0,  -hw, hh, 0,
    // Quad 2 (ZY)
    0, -hh, -hw,  0, -hh, hw,  0, hh, hw,
    0, -hh, -hw,  0, hh, hw,  0, hh, -hw,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Arco ojival gótico nervado para bóvedas de la nave central (1 sola geometría instanciada) */
function createGothicPointedArchGeometry(span: number, rise: number, thickness: number): THREE.BufferGeometry {
  const half = span * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.quadraticCurveTo(-half * 0.72, rise * 0.78, 0, rise);
  shape.quadraticCurveTo(half * 0.72, rise * 0.78, half, 0);
  shape.lineTo(half - thickness, 0);
  shape.quadraticCurveTo((half - thickness) * 0.7, (rise - thickness * 1.15) * 0.76, 0, rise - thickness * 1.15);
  shape.quadraticCurveTo(-(half - thickness) * 0.7, (rise - thickness * 1.15) * 0.76, -half + thickness, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.76,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 1,
    curveSegments: 10,
  });
  geo.translate(0, 0, -0.38);
  return geo;
}

/** Tramo de baranda gótica (pasamanos + zócalo + 7 balaustres en 1 sola geometría instanciable) */
function createGothicBalustradeGeometry(length: number, height: number): THREE.BufferGeometry {
  const parts: Array<{ w: number; h: number; d: number; x: number; y: number }> = [
    { w: length, h: 0.14, d: 0.24, x: 0, y: height * 0.5 - 0.07 },
    { w: length, h: 0.16, d: 0.28, x: 0, y: -height * 0.5 + 0.08 },
  ];
  const balusters = 7;
  for (let i = 0; i < balusters; i++) {
    const t = i / (balusters - 1) - 0.5;
    parts.push({ w: 0.14, h: height - 0.28, d: 0.14, x: t * (length - 0.6), y: 0 });
  }
  const boxes = parts.map((p) => {
    const b = new THREE.BoxGeometry(p.w, p.h, p.d);
    b.translate(p.x, p.y, 0);
    return b;
  });
  let totalVerts = 0;
  let totalIdx = 0;
  for (const b of boxes) {
    totalVerts += b.attributes.position.count;
    totalIdx += b.index ? b.index.count : 0;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint16Array(totalIdx);
  let vOff = 0;
  let iOff = 0;
  for (const b of boxes) {
    const pos = b.attributes.position as THREE.BufferAttribute;
    const norm = b.attributes.normal as THREE.BufferAttribute;
    const uv = b.attributes.uv as THREE.BufferAttribute;
    positions.set(pos.array as Float32Array, vOff * 3);
    normals.set(norm.array as Float32Array, vOff * 3);
    uvs.set(uv.array as Float32Array, vOff * 2);
    if (b.index) {
      for (let k = 0; k < b.index.count; k++) {
        indices[iOff + k] = b.index.getX(k) + vOff;
      }
      iOff += b.index.count;
    }
    vOff += pos.count;
    b.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/** Textura horizontal de oclusión ambiental suave bajo los bordes de la alfombra central */
function createRunnerAoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0.0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.09, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.16, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.5, 'rgba(0,0,0,0.12)');
  grad.addColorStop(0.84, 'rgba(0,0,0,0.22)');
  grad.addColorStop(0.91, 'rgba(0,0,0,0.85)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

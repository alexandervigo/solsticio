import * as THREE from 'three';

export interface TablePbrSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  dispose: () => void;
}

/** Convierte un mapa de altura en float [0..1] a un Normal Map tangent-space con filtro Sobel */
function heightToNormal(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return height[wy * w + wx];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * w + x) * 4;
      data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function scalarToRoughness(
  rough: Float32Array,
  w: number,
  h: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(rough[i] * 255)));
    const idx = i * 4;
    data[idx] = v;
    data[idx + 1] = v;
    data[idx + 2] = v;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Roble medieval PBR multicapa: vetas orgánicas, nudos, juntas biseladas, normalMap y roughnessMap */
export function createOakWoodPBR(): TablePbrSet {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  const planks = 6;
  const plankH = size / planks;

  for (let y = 0; y < size; y++) {
    const plankIdx = Math.floor(y / plankH);
    const localY = (y % plankH) / plankH;
    // Junta profunda y biselada entre tablones
    const seamDist = Math.min(localY, 1 - localY);
    const seamFactor = seamDist < 0.032 ? seamDist / 0.032 : 1.0;
    const plankSeed = (plankIdx * 73.13) % 19;
    const plankTone = ((plankIdx * 17) % 13) - 6;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      // Veta orgánica con ligera curvatura y nudos sutiles
      const warp = Math.sin(u * Math.PI * 2 + plankSeed) * 2.2 + Math.cos(u * Math.PI * 6 - plankSeed) * 0.7;
      const grainPhase = (localY * 22 + warp + Math.sin(u * 14 + plankIdx) * 0.5);
      const grain = Math.sin(grainPhase) * 0.5 + 0.5;
      const fineFiber = Math.sin(y * 1.9 + Math.sin(x * 0.05) * 4) * 0.5 + 0.5;

      // Nudo sutil por tablón
      const knotX = ((plankIdx * 0.29 + 0.18) % 0.78) + 0.1;
      const knotY = 0.5;
      const kd = Math.hypot((u - knotX) * 2.4, (localY - knotY) * 1.1);
      const knot = Math.max(0, 1 - kd * 4.5);

      const hVal = Math.max(
        0,
        Math.min(1, (0.55 + grain * 0.26 + fineFiber * 0.12 - knot * 0.25) * seamFactor)
      );
      const idx = y * size + x;
      height[idx] = hVal;

      // Rugosidad: juntas muy mates (0.94), vetas desgastadas satinadas (0.44..0.72)
      rough[idx] = 0.92 - seamFactor * (0.28 + grain * 0.16) + knot * 0.15;

      // Color roble ahumado cálido (Dark Souls III war table)
      const vignette = 1 - Math.hypot(u - 0.5, v - 0.5) * 0.32;
      const baseR = (54 + plankTone + grain * 24 + fineFiber * 8 - knot * 22) * seamFactor * vignette;
      const baseG = (37 + plankTone * 0.65 + grain * 15 + fineFiber * 5 - knot * 16) * seamFactor * vignette;
      const baseB = (25 + plankTone * 0.4 + grain * 9 + fineFiber * 3 - knot * 12) * seamFactor * vignette;

      const p = idx * 4;
      img.data[p] = Math.max(8, Math.min(255, baseR));
      img.data[p + 1] = Math.max(6, Math.min(255, baseG));
      img.data[p + 2] = Math.max(5, Math.min(255, baseB));
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.6, 1.0);

  const normalMap = heightToNormal(height, size, size, 2.4, 1.6, 1.0);
  const roughnessMap = scalarToRoughness(rough, size, size, 1.6, 1.0);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Mapa de pergamino iluminado PBR con cartografía medieval detallada, manchas de envejecimiento y textura de fibra */
export function createParchmentMapPBR(): TablePbrSet {
  const w = 1024;
  const h = 640;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Base pergamino envejecido con viñeteado sepia y quemaduras en bordes
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.58);
  grad.addColorStop(0, '#d8c298');
  grad.addColorStop(0.55, '#bfa374');
  grad.addColorStop(0.84, '#927248');
  grad.addColorStop(1, '#583f24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Manchas orgánicas de humedad / foxing
  for (let i = 0; i < 65; i++) {
    const sx = ((i * 197.3) % w);
    const sy = ((i * 131.7) % h);
    const sr = 18 + (i % 7) * 14;
    const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    sg.addColorStop(0, i % 3 === 0 ? 'rgba(84, 52, 24, 0.14)' : 'rgba(120, 86, 46, 0.08)');
    sg.addColorStop(1, 'rgba(84, 52, 24, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Doble marco cartográfico ornamentado con graduación de latitud/longitud
  ctx.strokeStyle = 'rgba(42, 26, 14, 0.78)';
  ctx.lineWidth = 4;
  ctx.strokeRect(22, 22, w - 44, h - 44);
  ctx.lineWidth = 1.6;
  ctx.strokeRect(34, 34, w - 68, h - 68);

  // Marcas de escala alternas en el borde
  ctx.fillStyle = 'rgba(42, 26, 14, 0.55)';
  for (let x = 34; x < w - 54; x += 48) {
    ctx.fillRect(x, 22, 24, 12);
    ctx.fillRect(x + 24, h - 34, 24, 12);
  }
  for (let y = 34; y < h - 54; y += 48) {
    ctx.fillRect(22, y, 12, 24);
    ctx.fillRect(w - 34, y + 24, 12, 24);
  }

  // Rosa de los vientos del Eclipse (16 puntas) + retícula rúnica
  ctx.save();
  ctx.translate(w * 0.5, h * 0.49);
  ctx.strokeStyle = 'rgba(56, 34, 16, 0.28)';
  ctx.lineWidth = 1.5;
  for (const r of [120, 178, 232]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a * Math.PI) / 8;
    const len = a % 2 === 0 ? 245 : 190;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
    ctx.stroke();
  }
  // Estrella central del Eclipse
  for (let a = 0; a < 8; a++) {
    const ang = (a * Math.PI) / 4;
    ctx.fillStyle = a % 2 === 0 ? 'rgba(54, 32, 16, 0.58)' : 'rgba(136, 40, 28, 0.48)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang - 0.14) * 26, Math.sin(ang - 0.14) * 26);
    ctx.lineTo(Math.cos(ang) * 76, Math.sin(ang) * 76);
    ctx.lineTo(Math.cos(ang + 0.14) * 26, Math.sin(ang + 0.14) * 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Contorno continental con doble línea costera (estilo mapa medieval grabado)
  const drawCoast = (scale: number, alpha: number, width: number) => {
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(-w * 0.5, -h * 0.5);
    ctx.strokeStyle = `rgba(38, 24, 14, ${alpha})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(95, 162);
    ctx.bezierCurveTo(195, 92, 355, 128, 468, 102);
    ctx.bezierCurveTo(615, 78, 765, 124, 912, 188);
    ctx.bezierCurveTo(938, 325, 882, 478, 764, 524);
    ctx.bezierCurveTo(605, 572, 422, 512, 268, 538);
    ctx.bezierCurveTo(142, 542, 78, 405, 95, 162);
    ctx.stroke();
    ctx.restore();
  };
  drawCoast(1.0, 0.78, 2.8);
  drawCoast(1.022, 0.28, 1.3);
  drawCoast(1.042, 0.14, 1.0);

  // Cordilleras con sombreado hachurado a tinta
  const peaks: Array<[number, number, number]> = [
    [265, 205, 1.0],
    [300, 192, 1.25],
    [340, 208, 0.95],
    [376, 198, 1.1],
    [640, 194, 1.05],
    [682, 176, 1.3],
    [725, 192, 1.1],
    [762, 206, 0.9],
    [425, 438, 1.15],
    [468, 424, 1.25],
    [508, 442, 0.95],
  ];
  for (const [px, py, sc] of peaks) {
    ctx.strokeStyle = 'rgba(42, 26, 14, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px - 22 * sc, py + 16 * sc);
    ctx.lineTo(px, py - 15 * sc);
    ctx.lineTo(px + 22 * sc, py + 16 * sc);
    ctx.stroke();
    // Sombra derecha del pico
    ctx.fillStyle = 'rgba(42, 26, 14, 0.2)';
    ctx.beginPath();
    ctx.moveTo(px, py - 15 * sc);
    ctx.lineTo(px + 22 * sc, py + 16 * sc);
    ctx.lineTo(px + 3 * sc, py + 16 * sc);
    ctx.closePath();
    ctx.fill();
  }

  // Ruta carmesí de la expedición entre los 3 santuarios
  ctx.strokeStyle = 'rgba(136, 28, 28, 0.82)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.moveTo(222, 365);
  ctx.quadraticCurveTo(380, 252, 526, 256);
  ctx.quadraticCurveTo(678, 265, 796, 365);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cartelas / sellos de los 3 nodos
  for (const [nx, ny, nr] of [
    [222, 365, 22],
    [526, 256, 26],
    [796, 365, 22],
  ]) {
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(143, 30, 34, 0.22)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(64, 30, 18, 0.82)';
    ctx.stroke();
  }

  // Normal map y roughness map de fibra de pergamino envejecido (256x256 tileable)
  const ns = 256;
  const hArr = new Float32Array(ns * ns);
  const rArr = new Float32Array(ns * ns);
  for (let y = 0; y < ns; y++) {
    for (let x = 0; x < ns; x++) {
      const n1 = Math.sin(x * 0.14 + Math.cos(y * 0.11) * 2.2) * 0.5 + 0.5;
      const n2 = Math.cos(y * 0.23 - Math.sin(x * 0.19) * 1.7) * 0.5 + 0.5;
      const crease = Math.sin((x + y) * 0.04) * 0.5 + 0.5;
      const idx = y * ns + x;
      hArr[idx] = n1 * 0.45 + n2 * 0.35 + crease * 0.2;
      rArr[idx] = 0.78 + n1 * 0.14;
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightToNormal(hArr, ns, ns, 0.85, 3, 2);
  const roughnessMap = scalarToRoughness(rArr, ns, ns, 3, 2);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/** Textura de doble página iluminada para el Grimorio abierto */
export function createGrimoirePageTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#c8b287');
  g.addColorStop(0.46, '#dfd0ae');
  g.addColorStop(0.5, '#7a5d3b'); // Sombra del pliegue central del libro
  g.addColorStop(0.54, '#dfd0ae');
  g.addColorStop(1, '#c4ac7f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Página izquierda: texto manuscrito gótico + letra capitular carmesí
  ctx.fillStyle = '#8f2426';
  ctx.fillRect(42, 56, 48, 48);
  ctx.strokeStyle = '#c89b54';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 56, 48, 48);

  ctx.fillStyle = 'rgba(38, 25, 16, 0.72)';
  for (let row = 0; row < 18; row++) {
    const xStart = row < 4 ? 104 : 42;
    const width = 180 - (row % 3) * 14 - (row < 4 ? 62 : 0);
    ctx.fillRect(xStart, 64 + row * 21, width, 4);
  }

  // Página derecha: diagrama alquímico del Solsticio + anotaciones
  ctx.save();
  ctx.translate(384, 210);
  ctx.strokeStyle = 'rgba(42, 26, 16, 0.76)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(143, 36, 38, 0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -70);
  ctx.lineTo(62, 36);
  ctx.lineTo(-62, 36);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(38, 25, 16, 0.68)';
  for (let row = 0; row < 7; row++) {
    ctx.fillRect(292, 326 + row * 19, 172 - (row % 2) * 24, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Shader GLSL volumétrico de llama de vela realista (base azulada -> núcleo incandescente -> lengua ámbar) */
export function createCandleFlameMaterial(phase: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying float vHeight;

      void main() {
        vUv = uv;
        vHeight = clamp((position.y + 0.05) / 0.11, 0.0, 1.0);
        vec3 pos = position;
        float sway = sin(uTime * 9.5 + uPhase + vHeight * 3.2) * 0.008 * vHeight * vHeight;
        float swayZ = cos(uTime * 7.8 + uPhase * 1.4 + vHeight * 2.6) * 0.006 * vHeight * vHeight;
        pos.x += sway;
        pos.z += swayZ;
        pos.y *= 1.0 + sin(uTime * 13.0 + uPhase) * 0.08 * vHeight;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      varying float vHeight;

      void main() {
        float flick = 0.92 + 0.08 * sin(uTime * 16.0 + uPhase);
        vec3 baseBlue = vec3(0.28, 0.45, 1.0);
        vec3 coreWhite = vec3(1.0, 0.98, 0.88);
        vec3 midAmber = vec3(1.0, 0.68, 0.18);
        vec3 tipOrange = vec3(0.95, 0.28, 0.04);

        vec3 col = mix(baseBlue, coreWhite, smoothstep(0.0, 0.24, vHeight));
        col = mix(col, midAmber, smoothstep(0.28, 0.68, vHeight));
        col = mix(col, tipOrange, smoothstep(0.68, 1.0, vHeight));

        float alpha = smoothstep(0.0, 0.14, vHeight) * (1.0 - smoothstep(0.84, 1.0, vHeight) * 0.35);
        gl_FragColor = vec4(col * 1.9 * flick, alpha * 0.95);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Shader GLSL de sigilo alquímico giratorio grabado sobre el mapa en cada zona interactiva */
export function createZoneSigilMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float a = atan(p.y, p.x);
        float rot1 = a + uTime * 0.35;
        float rot2 = a - uTime * 0.22;

        // Anillo exterior fino + anillo interior segmentado con runas
        float outerRing = smoothstep(0.025, 0.0, abs(r - 0.88));
        float innerRing = smoothstep(0.02, 0.0, abs(r - 0.72));
        float dashes = smoothstep(0.2, 0.5, sin(rot1 * 12.0));
        float ticks = smoothstep(0.65, 0.9, sin(rot2 * 24.0)) * smoothstep(0.06, 0.0, abs(r - 0.8));

        // Suave halo radial interno
        float softGlow = smoothstep(0.95, 0.45, r) * 0.18;
        float mask = outerRing + innerRing * (0.45 + 0.55 * dashes) + ticks * 0.75 + softGlow;
        float pulse = 0.88 + 0.12 * sin(uTime * 3.2);

        gl_FragColor = vec4(uColor * (1.25 * pulse), mask * uIntensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

/** Shader GLSL de motas de polvo dorado y brasas flotantes con bokeh suave circular */
export function createEmberDustMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.5) },
    },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      attribute float aSize;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vWarmth;

      void main() {
        vec3 pos = position;
        pos.y += mod(uTime * 0.08 + aPhase, 2.2) - 1.1;
        pos.x += sin(uTime * 0.45 + aPhase * 3.1) * 0.14;
        pos.z += cos(uTime * 0.38 + aPhase * 2.7) * 0.11;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (22.0 / max(1.0, -mvPosition.z));

        float twinkle = 0.55 + 0.45 * sin(uTime * 2.4 + aPhase * 5.0);
        float heightFade = smoothstep(-0.2, 0.4, pos.y) * (1.0 - smoothstep(1.9, 2.5, pos.y));
        vAlpha = twinkle * heightFade * 0.78;
        vWarmth = fract(aPhase * 1.73);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying float vWarmth;

      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.06, d);
        vec3 col = mix(vec3(1.0, 0.78, 0.42), vec3(1.0, 0.46, 0.16), vWarmth);
        gl_FragColor = vec4(col * 1.35, soft * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Post-proceso cinematográfico sutil para la Mesa Medieval: viñeteado gótico + calidez de velas */
export const HubTableGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.42 },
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
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Contraste fílmico suave con sombras ligeramente azuladas y luces cálidas
      col = mix(col, col * vec3(1.04, 1.01, 0.96), smoothstep(0.25, 0.85, dot(col, vec3(0.299, 0.587, 0.114))));

      // Viñeteado gótico radial
      vec2 uv = (vUv - 0.5) * 1.85;
      float vig = 1.0 - dot(uv, uv) * uVignette;
      col *= clamp(vig, 0.42, 1.0);

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

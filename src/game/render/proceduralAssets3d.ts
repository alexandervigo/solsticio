import * as THREE from 'three';

export function createGlowTexture(): THREE.CanvasTexture {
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
  return new THREE.CanvasTexture(glowCanvas);
}

/**
 * Textura procedural de Círculo de Transmutación Alquímica para el Estallido de Kael.
 */
export function createAlchemySealTexture(): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, 240);
  bg.addColorStop(0, 'rgba(255, 190, 110, 0.28)');
  bg.addColorStop(0.55, 'rgba(230, 62, 54, 0.14)');
  bg.addColorStop(1, 'rgba(230, 62, 54, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#fff0d4';
  ctx.shadowColor = '#ff5436';
  ctx.shadowBlur = 12;

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 204, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 204, cy + Math.sin(a) * 204);
    ctx.lineTo(cx + Math.cos(a) * 232, cy + Math.sin(a) * 232);
    ctx.stroke();

    const midA = a + Math.PI / 12;
    ctx.fillStyle = '#ffe2a8';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(midA) * 218, cy + Math.sin(midA) * 218, i % 2 === 0 ? 4.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }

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

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 102, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.stroke();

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

/** Geometría 3D de corazón cristalizado facetado para pickups de curación */
export function createCrystalHeartGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0, -0.3);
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

/**
 * Geometría 3D de moneda gótica biselada (octógono grueso acuñado con relieve)
 * al mismo nivel de detalle que el corazón cristalizado y las esquirlas de alma.
 */
export function createGothicCoinGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const sides = 8;
  const r = 0.24;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();

  // Calado central en rombo solar para dar relieve real al rotar
  const hole = new THREE.Path();
  hole.moveTo(0, 0.085);
  hole.lineTo(0.065, 0);
  hole.lineTo(0, -0.085);
  hole.lineTo(-0.065, 0);
  hole.closePath();
  s.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.032,
    bevelThickness: 0.028,
  });
  geo.center();
  return geo;
}

/**
 * Textura pintada de arco cortante estilo Hades / Dark Souls
 * (filo exterior incandescente + estela ahumada suave que se desvanece hacia adentro).
 */
export function createSlashArcTexture(fullCircle = false): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const startA = fullCircle ? 0 : -Math.PI * 0.48;
  const endA = fullCircle ? Math.PI * 2 : Math.PI * 0.48;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, 120, startA, endA);
  ctx.closePath();
  ctx.clip();

  const rad = ctx.createRadialGradient(cx, cy, 48, cx, cy, 122);
  rad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  rad.addColorStop(0.55, 'rgba(255, 215, 140, 0.28)');
  rad.addColorStop(0.84, 'rgba(255, 240, 200, 0.85)');
  rad.addColorStop(0.94, 'rgba(255, 255, 255, 1)');
  rad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 108, startA + (fullCircle ? 0 : 0.08), endA - (fullCircle ? 0 : 0.08));
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.strokeStyle = 'rgba(255, 245, 220, 0.55)';
  ctx.beginPath();
  ctx.arc(cx, cy, 92, startA + (fullCircle ? 0 : 0.14), endA - (fullCircle ? 0 : 0.14));
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Textura de onda expansiva suave con borde energético difuminado (sin aristas poligonales).
 */
export function createShockwaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const g = ctx.createRadialGradient(cx, cy, 62, cx, cy, 126);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.55, 'rgba(255, 255, 255, 0.12)');
  g.addColorStop(0.82, 'rgba(255, 255, 255, 0.88)');
  g.addColorStop(0.92, 'rgba(255, 255, 255, 1)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Textura orgánica de lengua de fuego / nube de miasma volumétrica (reemplaza los conos rígidos).
 */
export function createFlameWispTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(64, 82, 4, 64, 68, 54);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.35, 'rgba(255, 240, 210, 0.72)');
  g.addColorStop(0.7, 'rgba(255, 200, 140, 0.22)');
  g.addColorStop(1, 'rgba(255, 180, 120, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(64, 8);
  ctx.bezierCurveTo(96, 38, 108, 78, 64, 120);
  ctx.bezierCurveTo(20, 78, 32, 38, 64, 8);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Textura de estela ahusada para proyectiles veloces (cometas de energía, dagas, lanzas).
 */
export function createTrailStreakTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 16, 128, 16);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.65, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(0.92, 'rgba(255, 255, 255, 1)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0.85)');

  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.quadraticCurveTo(80, 3, 126, 16);
  ctx.quadraticCurveTo(80, 29, 0, 16);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shader GLSL de disco de acreción espiral para el Vórtice del Eclipse (Lyra):
 * brazos espirales logarítmicos animados, turbulencia de plasma y anillo de fotones.
 */
export function createVortexAccretionMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uAlpha: { value: 1 },
      uColorInner: { value: new THREE.Color(0x56f0d2) },
      uColorOuter: { value: new THREE.Color(0x7c3aed) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uAlpha;
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.16) discard;

        float angle = atan(p.y, p.x);
        // Espirales logarítmicas girando hacia el centro (succión gravitatoria)
        float swirl1 = sin(angle * 5.0 - log(r + 0.05) * 11.5 - uTime * 7.2);
        float swirl2 = sin(angle * 9.0 - log(r + 0.08) * 18.0 - uTime * 11.0);
        float arms = smoothstep(-0.3, 0.95, swirl1 * 0.65 + swirl2 * 0.35);

        // Anillo de fotones brillante en el horizonte de eventos (r ~ 0.24)
        float photonRing = exp(-pow((r - 0.24) * 12.0, 2.0)) * 1.65;
        // Caída suave en el borde exterior
        float outerFade = smoothstep(1.0, 0.36, r);
        float innerCut = smoothstep(0.16, 0.23, r);

        float intensity = (arms * 0.85 * outerFade + photonRing) * innerCut;
        vec3 col = mix(uColorOuter, uColorInner, smoothstep(0.75, 0.22, r));
        col += vec3(0.95, 0.98, 1.0) * photonRing * 0.55;

        gl_FragColor = vec4(col * intensity, clamp(intensity * uAlpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Shader GLSL de borde Fresnel luminoso alrededor del horizonte de eventos (estilo Interstellar).
 */
export function createEventHorizonRimMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAlpha: { value: 1 },
      uColor: { value: new THREE.Color(0x56f0d2) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uAlpha;
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - max(0.0, dot(vNormal, vViewDir)), 2.5);
        vec3 col = mix(uColor, vec3(1.0), fresnel * 0.55);
        gl_FragColor = vec4(col * fresnel * 1.8, clamp(fresnel * uAlpha, 0.0, 1.0));
      }
    `,
  });
}

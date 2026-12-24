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

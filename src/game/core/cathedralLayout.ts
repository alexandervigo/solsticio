/**
 * Layout determinístico de la Catedral Gótica (compartido entre simulación 2D y renderizado 3D).
 * Escala: 1 unidad 3D = 40 px en el mundo 2D (`WORLD_SCALE = 0.025`).
 * Cada módulo (bay) mide 24×24 unidades 3D (960×960 px) y se repite infinitamente.
 */
export const CATHEDRAL_BAY_3D = 24;
export const CATHEDRAL_PX_PER_UNIT = 40;
export const CATHEDRAL_BAY_PX = CATHEDRAL_BAY_3D * CATHEDRAL_PX_PER_UNIT; // 960 px

export interface CathedralObstacle3D {
  kind: 'pillar' | 'pew';
  x: number; // centro X dentro del bay (-12..12)
  z: number; // centro Z dentro del bay (-12..12)
  halfW: number;
  halfD: number;
  rotY?: number;
}

export const CATHEDRAL_BAY_OBSTACLES: readonly CathedralObstacle3D[] = [
  // 2 columnas monumentales por bay (sin solaparse con bays vecinos)
  { kind: 'pillar', x: -9.8, z: 0, halfW: 0.92, halfD: 0.92 },
  { kind: 'pillar', x: 9.8, z: 0, halfW: 0.92, halfD: 0.92 },

  // 6 bancos de piedra a los lados de la nave central (dejan pasillo central de 320px y amplios pasos)
  { kind: 'pew', x: -5.6, z: -7.6, halfW: 1.5, halfD: 0.36, rotY: 0.02 },
  { kind: 'pew', x: -5.6, z: 0, halfW: 1.5, halfD: 0.36, rotY: -0.03 },
  { kind: 'pew', x: -5.6, z: 7.6, halfW: 1.5, halfD: 0.36, rotY: 0.04 },
  { kind: 'pew', x: 5.6, z: -7.6, halfW: 1.5, halfD: 0.36, rotY: -0.04 },
  { kind: 'pew', x: 5.6, z: 0, halfW: 1.5, halfD: 0.36, rotY: 0.02 },
  { kind: 'pew', x: 5.6, z: 7.6, halfW: 1.5, halfD: 0.36, rotY: -0.05 },
];

const collisionOut = { x: 0, y: 0 };

/**
 * Resuelve colisiones círculo-vs-AABB con los bancos y columnas de la catedral
 * devolviendo un contenedor reutilizable (0 GC por frame) con deslizamiento suave.
 */
export function resolveCathedralCollisions(
  wx: number,
  wy: number,
  radiusPx: number,
  includePews = true
): { x: number; y: number } {
  let x = wx;
  let y = wy;

  const bayX = Math.round(x / CATHEDRAL_BAY_PX) * CATHEDRAL_BAY_PX;
  const bayY = Math.round(y / CATHEDRAL_BAY_PX) * CATHEDRAL_BAY_PX;

  for (let i = 0; i < CATHEDRAL_BAY_OBSTACLES.length; i++) {
    const obs = CATHEDRAL_BAY_OBSTACLES[i];
    if (!includePews && obs.kind === 'pew') continue;

    const cx = bayX + obs.x * CATHEDRAL_PX_PER_UNIT;
    const cy = bayY + obs.z * CATHEDRAL_PX_PER_UNIT;
    const hw = obs.halfW * CATHEDRAL_PX_PER_UNIT;
    const hd = obs.halfD * CATHEDRAL_PX_PER_UNIT;

    const closestX = Math.max(cx - hw, Math.min(x, cx + hw));
    const closestY = Math.max(cy - hd, Math.min(y, cy + hd));
    const dx = x - closestX;
    const dy = y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radiusPx * radiusPx) {
      if (distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const push = radiusPx - dist;
        x += (dx / dist) * push;
        y += (dy / dist) * push;
      } else {
        // Centro dentro del AABB: empujar hacia el borde más cercano
        const penLeft = Math.abs(x - (cx - hw));
        const penRight = Math.abs(cx + hw - x);
        const penTop = Math.abs(y - (cy - hd));
        const penBottom = Math.abs(cy + hd - y);
        const minPen = Math.min(penLeft, penRight, penTop, penBottom);
        if (minPen === penLeft) x = cx - hw - radiusPx;
        else if (minPen === penRight) x = cx + hw + radiusPx;
        else if (minPen === penTop) y = cy - hd - radiusPx;
        else y = cy + hd + radiusPx;
      }
    }
  }

  collisionOut.x = x;
  collisionOut.y = y;
  return collisionOut;
}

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
 * Textura procedural de Círculo de Transmutación Alquímica Solar para Kael.
 * Reemplaza el hexagrama clásico por un sello astrológico-solar de 6 nodos flameantes,
 * arcos cóncavos entrelazados, glifos elementales/planetarios y sol central llameante.
 */
export function createAlchemySealTexture(): THREE.CanvasTexture {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const TAU = Math.PI * 2;

  // Helper: dibuja una lengua de llama curvada (curva S orgánica)
  const drawFlameTongue = (
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    curl: number
  ) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -width * 0.5);
    ctx.bezierCurveTo(
      length * 0.3,
      -width * 0.65 + curl * 0.55,
      length * 0.66,
      -width * 0.08 - curl * 0.85,
      length,
      curl * 0.48
    );
    ctx.bezierCurveTo(
      length * 0.64,
      width * 0.24 - curl * 0.62,
      length * 0.28,
      width * 0.62 + curl * 0.4,
      0,
      width * 0.5
    );
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Helper: dibuja una estrella solar de N puntas dentro de un medallón
  const drawStarInNode = (x: number, y: number, rOuter: number, rInner: number, points: number) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU - Math.PI / 2;
      const r = i % 2 === 0 ? rOuter : rInner;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  };

  // Helper: dibuja símbolos alquímicos elementales en las 6 lúnulas exteriores
  const drawElementalGlyph = (x: number, y: number, r: number, index: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (index) {
      case 0: {
        // Arriba-izq: Luna creciente
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, Math.PI * 0.18, Math.PI * 1.48, false);
        ctx.arc(r * 0.32, -r * 0.18, r * 0.68, Math.PI * 1.35, Math.PI * 0.32, true);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      case 1: {
        // Arriba-der: Tridente / Neptuno
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.95);
        ctx.lineTo(0, r * 0.95);
        ctx.moveTo(-r * 0.48, r * 0.42);
        ctx.lineTo(r * 0.48, r * 0.42);
        ctx.moveTo(-r * 0.65, -r * 0.55);
        ctx.quadraticCurveTo(-r * 0.65, r * 0.12, 0, r * 0.12);
        ctx.quadraticCurveTo(r * 0.65, r * 0.12, r * 0.65, -r * 0.55);
        ctx.stroke();
        break;
      }
      case 2: {
        // Derecha: Triángulo de Fuego con punto solar lateral
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.85);
        ctx.lineTo(r * 0.78, r * 0.68);
        ctx.lineTo(-r * 0.78, r * 0.68);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.72, -r * 0.35, r * 0.16, 0, TAU);
        ctx.stroke();
        break;
      }
      case 3: {
        // Abajo-der: Triángulo de Tierra (invertido con barra horizontal)
        ctx.beginPath();
        ctx.moveTo(0, r * 0.85);
        ctx.lineTo(r * 0.78, -r * 0.68);
        ctx.lineTo(-r * 0.78, -r * 0.68);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.58, r * 0.18);
        ctx.lineTo(r * 0.58, r * 0.18);
        ctx.stroke();
        break;
      }
      case 4: {
        // Abajo-izq: Triángulo de Aire (arriba con barra horizontal)
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.85);
        ctx.lineTo(r * 0.78, r * 0.68);
        ctx.lineTo(-r * 0.78, r * 0.68);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.62, -r * 0.12);
        ctx.lineTo(r * 0.62, -r * 0.12);
        ctx.stroke();
        break;
      }
      case 5: {
        // Izquierda: Triángulo de Agua (invertido con barra superior)
        ctx.beginPath();
        ctx.moveTo(0, r * 0.85);
        ctx.lineTo(r * 0.78, -r * 0.68);
        ctx.lineTo(-r * 0.78, -r * 0.68);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, -r * 0.14);
        ctx.lineTo(r * 0.52, -r * 0.14);
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  };

  // Helper: dibuja glifos astrológicos/planetarios en los 6 medallones interiores
  const drawInnerAstroGlyph = (x: number, y: number, r: number, index: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    switch (index) {
      case 0: {
        // Arriba: Cáncer (dos espirales opuestas)
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.22, r * 0.22, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.25, r * 0.22, r * 0.22, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, -r * 0.44);
        ctx.quadraticCurveTo(r * 0.45, -r * 0.55, r * 0.52, -r * 0.05);
        ctx.moveTo(r * 0.25, r * 0.44);
        ctx.quadraticCurveTo(-r * 0.45, r * 0.55, -r * 0.52, r * 0.05);
        ctx.stroke();
        break;
      }
      case 1: {
        // Arriba-der: Tauro (círculo con cuernos)
        ctx.beginPath();
        ctx.arc(0, r * 0.2, r * 0.36, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -r * 0.45, r * 0.42, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        break;
      }
      case 2: {
        // Abajo-der: Júpiter
        ctx.beginPath();
        ctx.moveTo(r * 0.22, -r * 0.55);
        ctx.lineTo(r * 0.22, r * 0.58);
        ctx.moveTo(-r * 0.45, r * 0.22);
        ctx.lineTo(r * 0.55, r * 0.22);
        ctx.moveTo(-r * 0.42, -r * 0.22);
        ctx.quadraticCurveTo(-r * 0.1, -r * 0.65, -r * 0.12, 0.22 * r);
        ctx.stroke();
        break;
      }
      case 3: {
        // Abajo: Capricornio / glifo alquímico
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, -r * 0.42);
        ctx.lineTo(-r * 0.18, r * 0.35);
        ctx.lineTo(r * 0.16, -r * 0.35);
        ctx.quadraticCurveTo(r * 0.58, -r * 0.1, r * 0.34, r * 0.46);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.22, r * 0.38, r * 0.18, 0, TAU);
        ctx.stroke();
        break;
      }
      case 4: {
        // Abajo-izq: Luna menguante
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.52, -Math.PI * 0.45, Math.PI * 0.45, false);
        ctx.arc(-r * 0.22, 0, r * 0.44, Math.PI * 0.36, -Math.PI * 0.36, true);
        ctx.closePath();
        ctx.stroke();
        break;
      }
      case 5: {
        // Arriba-izq: Saturno
        ctx.beginPath();
        ctx.moveTo(-r * 0.22, -r * 0.58);
        ctx.lineTo(-r * 0.22, r * 0.48);
        ctx.moveTo(-r * 0.48, -r * 0.28);
        ctx.lineTo(r * 0.12, -r * 0.28);
        ctx.moveTo(-r * 0.22, r * 0.02);
        ctx.quadraticCurveTo(r * 0.42, -r * 0.12, r * 0.32, r * 0.48);
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  };

  // === 1. RESPLANDOR AMBIENTAL RADIAL ===
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, 485);
  bg.addColorStop(0, 'rgba(255, 224, 150, 0.38)');
  bg.addColorStop(0.22, 'rgba(255, 148, 52, 0.24)');
  bg.addColorStop(0.58, 'rgba(255, 118, 36, 0.13)');
  bg.addColorStop(0.82, 'rgba(255, 86, 28, 0.06)');
  bg.addColorStop(1, 'rgba(255, 64, 24, 0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  const R_MAIN = 330; // Radio de los 6 nodos flameantes y del anillo principal
  const R_OUTER_THIN = 382; // Anillo exterior fino con los 6 pequeños nodos intermedios
  const R_INNER_3 = 202; // Anillo exterior del astrolabio interior
  const R_INNER_2 = 172; // Anillo medio donde van los 6 medallones astrológicos
  const R_INNER_1 = 136; // Anillo interior alrededor del sol

  // Posiciones de los 6 vértices principales (Norte = -PI/2)
  const nodeAngles: number[] = [];
  const nodes: Array<{ x: number; y: number; a: number }> = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 6;
    nodeAngles.push(a);
    nodes.push({ x: cx + Math.cos(a) * R_MAIN, y: cy + Math.sin(a) * R_MAIN, a });
  }

  // === 2. ANILLO EXTERIOR DELGADO + 6 AGUJAS RADIALES + NODOS INTERMEDIOS ===
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 212, 130, 0.68)';
  ctx.shadowColor = '#ff7a22';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, R_OUTER_THIN, 0, TAU);
  ctx.stroke();

  // 6 ejes intermedios (entre cada par de nodos principales)
  for (let i = 0; i < 6; i++) {
    const midA = -Math.PI / 2 + ((i + 0.5) * TAU) / 6;
    const cos = Math.cos(midA);
    const sin = Math.sin(midA);

    // Línea radial fina desde el anillo interior hasta más allá del anillo exterior
    ctx.strokeStyle = 'rgba(255, 206, 120, 0.42)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx + cos * R_INNER_3, cy + sin * R_INNER_3);
    ctx.lineTo(cx + cos * (R_OUTER_THIN - 12), cy + sin * (R_OUTER_THIN - 12));
    ctx.stroke();

    // Aguja exterior punteando hacia afuera
    ctx.strokeStyle = 'rgba(255, 228, 160, 0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + cos * (R_OUTER_THIN + 12), cy + sin * (R_OUTER_THIN + 12));
    ctx.lineTo(cx + cos * (R_OUTER_THIN + 58), cy + sin * (R_OUTER_THIN + 58));
    ctx.stroke();

    // Pequeño círculo-nodo sobre el anillo exterior fino
    ctx.fillStyle = 'rgba(24, 12, 8, 0.85)';
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(cx + cos * R_OUTER_THIN, cy + sin * R_OUTER_THIN, 10.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // === 3. DOBLE ANILLO PRINCIPAL ARDIENTE + 6 ARCOS CÓNCAVOS ENTRELAZADOS ===
  // Pasada de aura cálida (glow amplio)
  const strokeMainArchitecture = (strokeStyle: string, widthMul: number, blur: number) => {
    ctx.save();
    ctx.strokeStyle = strokeStyle;
    ctx.shadowColor = '#ff6a18';
    ctx.shadowBlur = blur;
    ctx.lineCap = 'round';

    // Anillo perimetral doble que conecta los 6 nodos
    ctx.lineWidth = 7.5 * widthMul;
    ctx.beginPath();
    ctx.arc(cx, cy, R_MAIN + 8, 0, TAU);
    ctx.stroke();

    ctx.lineWidth = 4.2 * widthMul;
    ctx.beginPath();
    ctx.arc(cx, cy, R_MAIN - 8, 0, TAU);
    ctx.stroke();

    // 6 arcos cóncavos dobles entre pares de nodos adyacentes (curvándose hacia el centro)
    for (let i = 0; i < 6; i++) {
      const p1 = nodes[i];
      const p2 = nodes[(i + 1) % 6];
      const midA = nodeAngles[i] + Math.PI / 6;

      // Control point hacia adentro para formar las 6 ojivas/lúnulas
      const ctrlR1 = R_MAIN * 0.56;
      const ctrlR2 = R_MAIN * 0.61;
      const c1x = cx + Math.cos(midA) * ctrlR1;
      const c1y = cy + Math.sin(midA) * ctrlR1;
      const c2x = cx + Math.cos(midA) * ctrlR2;
      const c2y = cy + Math.sin(midA) * ctrlR2;

      ctx.lineWidth = 6.5 * widthMul;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(c1x, c1y, p2.x, p2.y);
      ctx.stroke();

      ctx.lineWidth = 3.0 * widthMul;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(c2x, c2y, p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
  };

  strokeMainArchitecture('rgba(255, 130, 38, 0.72)', 1.75, 22);
  strokeMainArchitecture('#ffd784', 1.0, 10);
  strokeMainArchitecture('#fff9e8', 0.45, 3);

  // === 4. GLIFOS ELEMENTALES EN LAS 6 LÚNULAS EXTERIORES ===
  ctx.save();
  ctx.strokeStyle = '#ffebb8';
  ctx.shadowColor = '#ff7220';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3.4;
  // Orden de índices para coincidir con la referencia visual:
  // midA i=0 (-60°, arriba-der -> Neptuno=1), i=1 (0°, derecha -> Fuego=2),
  // i=2 (+60°, abajo-der -> Tierra=3), i=3 (+120°, abajo-izq -> Aire=4),
  // i=4 (180°, izquierda -> Agua=5), i=5 (-120°, arriba-izq -> Luna=0)
  const lunetteGlyphOrder = [1, 2, 3, 4, 5, 0];
  const R_LUNETTE = 282;
  for (let i = 0; i < 6; i++) {
    const midA = -Math.PI / 2 + ((i + 0.5) * TAU) / 6;
    const gx = cx + Math.cos(midA) * R_LUNETTE;
    const gy = cy + Math.sin(midA) * R_LUNETTE;
    drawElementalGlyph(gx, gy, 21, lunetteGlyphOrder[i]);
  }
  ctx.restore();

  // === 5. ANILLOS CONCÉNTRICOS INTERIORES Y 6 MEDALLONES ASTROLÓGICOS ===
  ctx.save();
  ctx.strokeStyle = '#ffdc96';
  ctx.shadowColor = '#ff6d1c';
  ctx.shadowBlur = 10;

  // Líneas radiales que unen los 6 nodos principales con el anillo interior
  ctx.strokeStyle = 'rgba(255, 218, 140, 0.52)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 6; i++) {
    const a = nodeAngles[i];
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * R_INNER_1, cy + Math.sin(a) * R_INNER_1);
    ctx.lineTo(cx + Math.cos(a) * (R_MAIN - 42), cy + Math.sin(a) * (R_MAIN - 42));
    ctx.stroke();
  }

  // Tres anillos concéntricos del astrolabio interior
  ctx.strokeStyle = '#ffe4a6';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, R_INNER_3, 0, TAU);
  ctx.stroke();

  ctx.lineWidth = 2.2;
  ctx.strokeStyle = 'rgba(255, 224, 152, 0.78)';
  ctx.beginPath();
  ctx.arc(cx, cy, R_INNER_2, 0, TAU);
  ctx.stroke();

  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#ffe7b0';
  ctx.beginPath();
  ctx.arc(cx, cy, R_INNER_1, 0, TAU);
  ctx.stroke();

  // 6 pequeños medallones astrológicos sobre R_INNER_2 en los 6 ángulos principales
  for (let i = 0; i < 6; i++) {
    const a = nodeAngles[i];
    const mx = cx + Math.cos(a) * R_INNER_2;
    const my = cy + Math.sin(a) * R_INNER_2;

    ctx.fillStyle = 'rgba(28, 14, 8, 0.85)';
    ctx.strokeStyle = '#ffe6a8';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(mx, my, 21, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fff3d0';
    ctx.lineWidth = 2.3;
    drawInnerAstroGlyph(mx, my, 17, i);
  }
  ctx.restore();

  // === 6. SOL CENTRAL LLAMEANTE (12 RAYOS SINUOSOS + ORBE INCANDESCENTE) ===
  ctx.save();
  const R_SUN_CORE = 52;

  // Halo ardiente detrás del sol
  const sunHalo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 134);
  sunHalo.addColorStop(0, 'rgba(255, 250, 225, 0.95)');
  sunHalo.addColorStop(0.35, 'rgba(255, 190, 72, 0.65)');
  sunHalo.addColorStop(0.7, 'rgba(255, 102, 24, 0.25)');
  sunHalo.addColorStop(1, 'rgba(255, 64, 16, 0)');
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, TAU);
  ctx.fill();

  // 12 rayos llameantes sinuosos alternando largos y medianos
  ctx.shadowColor = '#ff721c';
  ctx.shadowBlur = 14;
  for (let i = 0; i < 12; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 12;
    const isMajor = i % 2 === 0;
    const rayLen = isMajor ? 76 : 48;
    const rayW = isMajor ? 22 : 13;
    const curl = (i % 4 < 2 ? 1 : -1) * (isMajor ? 18 : 10);
    const sx = cx + Math.cos(a) * (R_SUN_CORE - 4);
    const sy = cy + Math.sin(a) * (R_SUN_CORE - 4);

    // Capa naranja-dorada
    ctx.fillStyle = 'rgba(255, 168, 56, 0.9)';
    drawFlameTongue(sx, sy, a, rayLen, rayW, curl);
    // Núcleo blanco-oro del rayo
    ctx.fillStyle = 'rgba(255, 246, 214, 0.92)';
    drawFlameTongue(sx, sy, a, rayLen * 0.78, rayW * 0.45, curl * 0.85);
  }

  // Disco solar central incandescente
  const sunGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, R_SUN_CORE);
  sunGrad.addColorStop(0, '#ffffff');
  sunGrad.addColorStop(0.32, '#fff5c8');
  sunGrad.addColorStop(0.68, '#ffad3b');
  sunGrad.addColorStop(0.92, '#ff6a1a');
  sunGrad.addColorStop(1, '#ffe6a3');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, R_SUN_CORE, 0, TAU);
  ctx.fill();

  // Aro solar nítido bordeando el disco
  ctx.strokeStyle = '#fff9e2';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.arc(cx, cy, R_SUN_CORE + 2, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // === 7. LOS 6 GRANDES MEDALLONES FLAMEANTES EN LOS VÉRTICES ===
  for (let i = 0; i < 6; i++) {
    const node = nodes[i];
    const isTop = i === 0;
    const isBottom = i === 3;
    const R_NODE = 36;

    ctx.save();

    if (isBottom) {
      // Vértice Sur (+90°): Eclipse / Luna creciente invertida con cuernos y aguijón hacia abajo
      ctx.shadowColor = '#ff6a18';
      ctx.shadowBlur = 18;

      // Disco oscuro rodeado de anillo de fuego
      ctx.fillStyle = 'rgba(22, 10, 8, 0.92)';
      ctx.strokeStyle = '#ffd98a';
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, R_NODE + 2, 0, TAU);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#fff8e0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, R_NODE + 2, 0, TAU);
      ctx.stroke();

      // Media luna invertida elegante con cuernos largos apuntando hacia abajo
      const cresCx = node.x;
      const cresCy = node.y + R_NODE + 44;
      ctx.fillStyle = '#ffbf52';
      ctx.beginPath();
      ctx.arc(cresCx, cresCy, 44, Math.PI * 1.02, Math.PI * 1.98, false);
      ctx.arc(cresCx, cresCy + 14, 36, Math.PI * 1.92, Math.PI * 1.08, true);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#fff6d8';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // Aguijón / llama vertical esbelta apuntando hacia abajo desde el centro del eclipse
      ctx.fillStyle = '#ffd478';
      drawFlameTongue(node.x, node.y + R_NODE + 2, Math.PI / 2, 108, 18, 0);
      ctx.fillStyle = '#fff8e4';
      drawFlameTongue(node.x, node.y + R_NODE + 6, Math.PI / 2, 82, 8, 0);
    } else {
      // Vértices Norte, NE, SE, SO, NO: Corona de llamas exteriores orgánicas + medallón con glifo
      const flameCount = isTop ? 7 : 5;
      const spread = isTop ? 1.85 : 1.65;
      const maxLen = isTop ? 128 : 102;

      ctx.shadowColor = '#ff6818';
      ctx.shadowBlur = 18;

      for (let f = 0; f < flameCount; f++) {
        const t = (f / (flameCount - 1)) * 2 - 1; // -1..1
        const fa = node.a + t * spread * 0.65;
        const centerWeight = 1 - Math.abs(t) * 0.36;
        const len = maxLen * centerWeight * (f % 2 === 0 ? 1.04 : 0.88);
        const w = (isTop ? 26 : 22) * centerWeight;
        const curl = (t === 0 ? 12 : Math.sign(t) * (24 + Math.abs(t) * 26));
        const fx = node.x + Math.cos(fa) * (R_NODE - 3);
        const fy = node.y + Math.sin(fa) * (R_NODE - 3);

        ctx.fillStyle = 'rgba(255, 146, 40, 0.88)';
        drawFlameTongue(fx, fy, fa, len, w, curl);
        ctx.fillStyle = 'rgba(255, 242, 200, 0.92)';
        drawFlameTongue(fx, fy, fa, len * 0.72, w * 0.42, curl * 0.82);
      }

      // Base oscura del medallón para legibilidad del glifo
      ctx.fillStyle = 'rgba(28, 12, 8, 0.88)';
      ctx.strokeStyle = '#ffcf72';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.arc(node.x, node.y, R_NODE, 0, TAU);
      ctx.fill();
      ctx.stroke();

      // Aro interior blanco-oro
      ctx.strokeStyle = '#fff8e2';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(node.x, node.y, R_NODE - 6, 0, TAU);
      ctx.stroke();

      // Contenido interior específico de cada medallón (siguiendo la imagen)
      ctx.strokeStyle = '#fff2cb';
      ctx.fillStyle = '#fff2cb';
      ctx.lineWidth = 2.6;
      if (i === 0 || i === 1 || i === 5) {
        // Norte, NE y NO: Sol/estrella radiante interior
        drawStarInNode(node.x, node.y, R_NODE - 10, R_NODE - 20, 8);
        ctx.beginPath();
        ctx.arc(node.x, node.y, 10, 0, TAU);
        ctx.stroke();
      } else if (i === 2) {
        // SE: Glifo alquímico de azufre/fuego compuesto
        ctx.beginPath();
        ctx.moveTo(node.x, node.y - 18);
        ctx.lineTo(node.x + 15, node.y + 8);
        ctx.lineTo(node.x - 15, node.y + 8);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(node.x, node.y + 8);
        ctx.lineTo(node.x, node.y + 21);
        ctx.moveTo(node.x - 10, node.y + 15);
        ctx.lineTo(node.x + 10, node.y + 15);
        ctx.stroke();
      } else if (i === 4) {
        // SO: Luna creciente + pequeña estrella
        ctx.beginPath();
        ctx.arc(node.x - 2, node.y, 16, Math.PI * 0.25, Math.PI * 1.75, false);
        ctx.arc(node.x + 5, node.y - 2, 12, Math.PI * 1.58, Math.PI * 0.42, true);
        ctx.closePath();
        ctx.stroke();
        drawStarInNode(node.x + 9, node.y - 3, 6.5, 2.8, 5);
      }
    }

    ctx.restore();
  }

  // === 8. CHISPAS / BRASAS ALQUÍMICAS DETERMINISTAS ALREDEDOR DE LAS LLAMAS ===
  ctx.save();
  ctx.shadowColor = '#ff7722';
  ctx.shadowBlur = 8;
  for (let i = 0; i < 36; i++) {
    // Distribución determinista (sin Math.random) cerca de los 6 nodos flameantes
    const nodeIdx = i % 6;
    const baseA = nodeAngles[nodeIdx];
    const jitterA = (((i * 73) % 100) / 100 - 0.5) * 0.52;
    const dist = R_MAIN + 58 + ((i * 41) % 72);
    const sx = cx + Math.cos(baseA + jitterA) * dist;
    const sy = cy + Math.sin(baseA + jitterA) * dist;
    const r = 1.8 + ((i * 19) % 28) * 0.12;
    ctx.fillStyle = i % 3 === 0 ? '#fff9e0' : '#ffbe5c';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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

/**
 * Geometrías de media luna vertical aérea para el corte descendente de Tsuki:
 * nace afilada sobre la cabeza, arquea limpiamente por arriba y cae en punta al suelo al frente.
 * Coordenadas en X normalizadas [−0.22 .. 1.02] para escalar 1:1 con el alcance real (`reach`).
 */
export function createOverheadCrescentGeometries(): {
  ink: THREE.ShapeGeometry;
  edge: THREE.ShapeGeometry;
  crimson: THREE.ShapeGeometry;
} {
  // 1. Arco principal de tinta negra (cuerpo amplio que se afina en ambas puntas)
  const inkShape = new THREE.Shape();
  inkShape.moveTo(-0.24, 2.22);
  inkShape.bezierCurveTo(0.24, 2.98, 0.84, 2.42, 1.04, 0.14);
  inkShape.bezierCurveTo(0.76, 1.82, 0.28, 2.34, -0.24, 2.22);
  inkShape.closePath();

  // 2. Filo exterior plateado lunar ultra afilado siguiendo la curvatura superior
  const edgeShape = new THREE.Shape();
  edgeShape.moveTo(-0.2, 2.26);
  edgeShape.bezierCurveTo(0.25, 2.96, 0.84, 2.41, 1.05, 0.14);
  edgeShape.bezierCurveTo(0.81, 2.16, 0.28, 2.68, -0.2, 2.26);
  edgeShape.closePath();

  // 3. Trazo fino de laca carmesí acompañando la curva interna del filo
  const crimsonShape = new THREE.Shape();
  crimsonShape.moveTo(-0.16, 2.23);
  crimsonShape.bezierCurveTo(0.26, 2.74, 0.8, 2.22, 0.99, 0.28);
  crimsonShape.bezierCurveTo(0.77, 1.98, 0.28, 2.48, -0.16, 2.23);
  crimsonShape.closePath();

  return {
    ink: new THREE.ShapeGeometry(inkShape, 24),
    edge: new THREE.ShapeGeometry(edgeShape, 24),
    crimson: new THREE.ShapeGeometry(crimsonShape, 20),
  };
}

/**
 * Shader GLSL de Brecha Dimensional (estilo Musou no Hitotachi / Shogun Raiden):
 * núcleo de vacío cósmico estrellado, bordes dentados con relámpagos índigo-plateados,
 * destello central cortante y grietas de cristal que se fracturan antes de estallar.
 */
export function createDimensionalRiftMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uOpen: { value: 0 },
      uShatter: { value: 0 },
      uAlpha: { value: 0 },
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
      uniform float uOpen;
      uniform float uShatter;
      uniform float uAlpha;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float jag(float x, float t) {
        return sin(x * 13.0 + t * 4.0) * 0.045
             + sin(x * 29.0 - t * 6.5) * 0.022
             + sin(x * 53.0 + t * 9.0) * 0.011;
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0; // p.x: izq..der [-1,1], p.y: atrás..adelante [-1,1]
        float ax = abs(p.x);
        if (ax > 0.97) discard;

        // Forma de MEDIA LUNA COLOSAL arqueada hacia adelante (+p.y) con puntas afiladas en los flancos
        float archSpan = max(0.0, 1.0 - (p.x * p.x) / (0.95 * 0.95));
        float taper = pow(archSpan, 1.12);
        float outerArc = 0.78 - 1.38 * p.x * p.x;
        float jagOut = jag(p.x * 1.15, uTime) * 0.85 * taper;
        float jagIn = jag(p.x * 1.45 + 1.3, uTime * 1.15) * 0.95 * taper;

        float thickness = (0.12 + 0.56 * uOpen) * taper;
        float yOuter = outerArc + jagOut;
        float yInner = outerArc - thickness + jagIn;
        float yMid = 0.5 * (yOuter + yInner);
        float halfH = max(0.008, 0.5 * (yOuter - yInner));
        float dy = abs(p.y - yMid);

        // 1. Núcleo de vacío abisal estrellado dentro de la media luna
        float insideVoid = 1.0 - smoothstep(halfH * 0.82, halfH, dy);
        vec2 starGrid = floor(vec2(p.x * 48.0 + uTime * 0.5, p.y * 28.0));
        float starRnd = hash21(starGrid);
        float star = step(0.962, starRnd) * (0.55 + 0.45 * sin(uTime * 8.0 + starRnd * 40.0));
        float nebula = 0.5 + 0.5 * sin(p.x * 10.0 - uTime * 3.2 + sin(p.y * 12.0) * 1.5);
        vec3 voidCol = vec3(0.015, 0.01, 0.05)
                     + vec3(0.16, 0.08, 0.38) * nebula * 0.52
                     + vec3(0.9, 0.95, 1.0) * star * 1.45;

        // 2. Borde cortante eléctrico (filo exterior ultra brillante + borde interior índigo-violeta)
        float distOut = abs(p.y - yOuter);
        float distIn = abs(p.y - yInner);
        float hotOuter = exp(-distOut * 34.0) * pow(archSpan, 0.55) * (0.85 + 0.65 * uOpen);
        float hotInner = exp(-distIn * 30.0) * taper * (0.55 + 0.45 * uOpen);
        float violetAura = (exp(-distOut * 9.5) + exp(-distIn * 11.0) * 0.72) * pow(archSpan, 0.45);
        float centerArc = exp(-dy * 38.0) * taper * (1.15 - 0.5 * uShatter);

        // 3. Grietas de cristal quebrándose hacia afuera cuando uShatter sube
        float crackAngle = sin(p.x * 32.0 + p.y * 24.0) * cos(p.x * 18.0 - p.y * 26.0);
        float shatterVeins = smoothstep(0.91, 0.99, abs(crackAngle))
                           * exp(-dy * 4.2)
                           * taper
                           * uShatter * 1.55;

        vec3 rimCol = vec3(0.54, 0.46, 1.0) * violetAura * 1.25
                    + vec3(0.78, 0.16, 0.3) * violetAura * 0.28
                    + vec3(0.96, 0.98, 1.0) * (hotOuter * 1.7 + hotInner * 1.15 + centerArc * 1.15 + shatterVeins);

        vec3 finalCol = mix(rimCol, voidCol + rimCol * 0.55, insideVoid);
        float mask = clamp(insideVoid * 0.96 + hotOuter + hotInner * 0.85 + violetAura * 0.68 + centerArc + shatterVeins, 0.0, 1.0);
        if (mask < 0.015) discard;

        gl_FragColor = vec4(finalCol, mask * uAlpha);
      }
    `,
  });
}

import sharp from 'sharp';
import path from 'node:path';
import fs from 'node:fs';

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    if (key.startsWith('--')) {
      args[key.slice(2)] = argv[i + 1];
      i++;
    }
  }
  return args;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function main() {
  const args = parseArgs(process.argv);
  const beforePath = args.before;
  const afterPath = args.after;
  const outPath = args.out;
  const title = args.title || 'SOLSTICIO — COMPARATIVA VISUAL';
  const leftLabel = args.left || 'ANTES';
  const rightLabel = args.right || 'DESPUÉS';

  if (!beforePath || !afterPath || !outPath) {
    console.error(
      'Uso: node scripts/compose-before-after.mjs --before <img1> --after <img2> --out <out.png> [--title "..."] [--left "ANTES"] [--right "DESPUÉS"]'
    );
    process.exit(1);
  }

  const panelW = 960;
  const panelH = 600;
  const gap = 16;
  const padX = 24;
  const headerH = 74;
  const footerH = 44;
  const totalW = padX * 2 + panelW * 2 + gap;
  const totalH = headerH + panelH + footerH;

  const [beforeBuf, afterBuf] = await Promise.all([
    sharp(beforePath).resize(panelW, panelH, { fit: 'cover', position: 'centre' }).png().toBuffer(),
    sharp(afterPath).resize(panelW, panelH, { fit: 'cover', position: 'centre' }).png().toBuffer(),
  ]);

  const svgOverlay = Buffer.from(`
    <svg width="${totalW}" height="${totalH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#0A0A0C"/>
      <!-- Marco exterior sutil -->
      <rect x="8" y="8" width="${totalW - 16}" height="${totalH - 16}" fill="none" stroke="#C89B54" stroke-opacity="0.35" stroke-width="1.5"/>
      <!-- Título superior -->
      <text x="${totalW / 2}" y="44" text-anchor="middle" fill="#E6DFD3" font-family="Georgia, serif" font-size="24" font-weight="700" letter-spacing="3">${escapeXml(title)}</text>
      <line x1="${padX}" y1="60" x2="${totalW - padX}" y2="60" stroke="#C89B54" stroke-opacity="0.45" stroke-width="1"/>
      <!-- Divisor central vertical -->
      <line x1="${padX + panelW + gap / 2}" y1="${headerH}" x2="${padX + panelW + gap / 2}" y2="${headerH + panelH}" stroke="#C89B54" stroke-opacity="0.85" stroke-width="2"/>
      <!-- Etiquetas inferiores -->
      <text x="${padX + panelW / 2}" y="${headerH + panelH + 29}" text-anchor="middle" fill="#9C9488" font-family="Georgia, serif" font-size="18" font-weight="700" letter-spacing="2.5">${escapeXml(leftLabel)}</text>
      <text x="${padX + panelW + gap + panelW / 2}" y="${headerH + panelH + 29}" text-anchor="middle" fill="#F6D38B" font-family="Georgia, serif" font-size="18" font-weight="700" letter-spacing="2.5">${escapeXml(rightLabel)}</text>
    </svg>
  `);

  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });

  await sharp(svgOverlay)
    .composite([
      { input: beforeBuf, left: padX, top: headerH },
      { input: afterBuf, left: padX + panelW + gap, top: headerH },
    ])
    .png({ compressionLevel: 8 })
    .toFile(outPath);

  console.log(`Saved side-by-side comparison: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

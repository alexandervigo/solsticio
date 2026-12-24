import type { CharacterId } from './types';

export type IllustratedKey =
  | CharacterId
  | 'vaelen_attack'
  | 'lyra_attack'
  | 'kael_attack'
  | 'wisp'
  | 'acolyte'
  | 'golem'
  | 'cultist'
  | 'boss';

export type PropKey =
  | 'brazier'
  | 'chest'
  | 'heal'
  | 'magnet'
  | 'gold'
  | 'gem_small'
  | 'gem_med'
  | 'gem_large';

export interface IllustratedSprite {
  img: HTMLImageElement;
  flash: HTMLCanvasElement | null;
  loaded: boolean;
}

export interface AnimatedProp {
  frames: HTMLCanvasElement[];
  flashFrames: HTMLCanvasElement[];
  width: number;
  height: number;
}

const ILLUSTRATED_KEYS: IllustratedKey[] = [
  'vaelen',
  'vaelen_attack',
  'lyra',
  'lyra_attack',
  'kael',
  'kael_attack',
  'wisp',
  'acolyte',
  'golem',
  'cultist',
  'boss',
];

const PROP_PALETTE: Record<string, string> = {
  '.': '',
  'k': '#09090c',
  's': '#2e303b',
  'm': '#4f5363',
  'w': '#f4efe6',
  'g': '#c89b54',
  'y': '#f0c878',
  'o': '#d96b27',
  'r': '#8f2426',
  'c': '#d14343',
  'p': '#521b29',
  'j': '#2b665c',
  'e': '#63b8a6',
  'b': '#4a7fa8',
};

function bakeMatrix(rows: string[], whiteFlash = false): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0].length;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const color = PROP_PALETTE[rows[y][x]];
      if (!color) continue;
      ctx.fillStyle = whiteFlash ? '#f4efe6' : color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

function createProp(framesRows: string[][]): AnimatedProp {
  const frames = framesRows.map((r) => bakeMatrix(r, false));
  const flashFrames = framesRows.map((r) => bakeMatrix(r, true));
  return { frames, flashFrames, width: frames[0].width, height: frames[0].height };
}

const BRAZIER_F1 = [
  '......oo......',
  '.....oyyo.....',
  '....ooyyoo....',
  '....oyyyyo....',
  '...koyyyook...',
  '..kssggggssk..',
  '..kssmmmmssk..',
  '...kssssssk...',
  '....kssssk....',
  '...kskkkksk...',
  '..ksk....ksk..',
  '..kk......kk..',
];
const BRAZIER_F2 = [
  '.....oo.......',
  '....oyyoo.....',
  '.....oyyo.....',
  '....ooyyyo....',
  '...kooyyook...',
  '..kssggggssk..',
  '..kssmmmmssk..',
  '...kssssssk...',
  '....kssssk....',
  '...kskkkksk...',
  '..ksk....ksk..',
  '..kk......kk..',
];
const CHEST_F1 = [
  '..............',
  '..kkkkkkkkkk..',
  '.kggppppppggk.',
  '.kgppggggppgk.',
  '.kggggyyggggk.',
  '.kssppyyppask.',
  '.kssppggppssk.',
  '.kssppppppssk.',
  '.kggggggggggk.',
  '..kkkkkkkkkk..',
  '..............',
  '..............',
];
const HEAL_F1 = [
  '....kkkk....',
  '...kggggk...',
  '....kggk....',
  '...kssssk...',
  '..ksccccsk..',
  '..kccwwcck..',
  '..kcccccck..',
  '..krrrrrrk..',
  '...krrrrk...',
  '....kkkk....',
];
const MAGNET_F1 = [
  '..kkk..kkk..',
  '.krrk..kbbk.',
  '.krrk..kbbk.',
  '.kssk..kssk.',
  '.kssk..kssk.',
  '.ksskkkkssk.',
  '..kssssssk..',
  '...kssssk...',
  '....kkkk....',
  '............',
];
const GOLD_F1 = [
  '....kkkk....',
  '...kggggk...',
  '..kgyyyygk..',
  '..kgywwygk..',
  '..kgyyyygk..',
  '..kggggggk..',
  '...kggggk...',
  '....kkkk....',
];
const GEM_SMALL = [
  '...kk...',
  '..kjek..',
  '.kjewjk.',
  '.kjjejk.',
  '..kjjk..',
  '...kk...',
];
const GEM_MED = [
  '....kk....',
  '...kjek...',
  '..kjeejk..',
  '.kjewwjek.',
  '.kjeeeejk.',
  '..kjjjjk..',
  '...kjjk...',
  '....kk....',
];
const GEM_LARGE = [
  '....kk....',
  '...kgyk...',
  '..kgyygk..',
  '.kgywwygk.',
  '.kgyooygk.',
  '..kgoogk..',
  '...kggk...',
  '....kk....',
];

function createWhiteSilhouette(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 256;
  c.height = img.naturalHeight || 256;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

export class SpriteAtlas {
  private illustrated = new Map<IllustratedKey, IllustratedSprite>();
  private props = new Map<PropKey, AnimatedProp>();

  constructor() {
    for (const key of ILLUSTRATED_KEYS) {
      const img = new Image();
      const entry: IllustratedSprite = { img, flash: null, loaded: false };
      img.decoding = 'async';
      img.onload = () => {
        entry.loaded = true;
        entry.flash = createWhiteSilhouette(img);
      };
      img.src = `/sprites/${key}.webp`;
      this.illustrated.set(key, entry);
    }

    this.props.set('brazier', createProp([BRAZIER_F1, BRAZIER_F2]));
    this.props.set('chest', createProp([CHEST_F1]));
    this.props.set('heal', createProp([HEAL_F1]));
    this.props.set('magnet', createProp([MAGNET_F1]));
    this.props.set('gold', createProp([GOLD_F1]));
    this.props.set('gem_small', createProp([GEM_SMALL]));
    this.props.set('gem_med', createProp([GEM_MED]));
    this.props.set('gem_large', createProp([GEM_LARGE]));
  }

  public getIllustrated(key: IllustratedKey): IllustratedSprite {
    return this.illustrated.get(key) ?? this.illustrated.get('wisp')!;
  }

  public getProp(key: PropKey): AnimatedProp {
    return this.props.get(key) ?? this.props.get('gold')!;
  }
}

export function buildGothicFloorTile(): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const ctx = tile.getContext('2d');
  if (!ctx) return tile;

  ctx.fillStyle = '#0a0a0d';
  ctx.fillRect(0, 0, 256, 256);

  const stone = 64;
  for (let gx = 0; gx < 4; gx++) {
    for (let gy = 0; gy < 4; gy++) {
      const x0 = gx * stone;
      const y0 = gy * stone;
      const odd = (gx + gy) % 2 === 0;

      ctx.fillStyle = odd ? '#131318' : '#101015';
      ctx.fillRect(x0 + 2, y0 + 2, stone - 4, stone - 4);

      ctx.fillStyle = 'rgba(230, 223, 211, 0.035)';
      ctx.fillRect(x0 + 2, y0 + 2, stone - 4, 2);
      ctx.fillRect(x0 + 2, y0 + 2, 2, stone - 4);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fillRect(x0 + 2, y0 + stone - 4, stone - 4, 2);

      const seed = (gx * 37 + gy * 73) % 11;
      ctx.fillStyle = 'rgba(156, 148, 136, 0.05)';
      ctx.fillRect(x0 + 10 + seed * 3, y0 + 14 + seed * 2, 4, 2);
      ctx.fillRect(x0 + 36 - seed * 2, y0 + 40, 2, 4);

      if ((gx + gy * 2) % 3 === 0) {
        ctx.fillStyle = 'rgba(6, 6, 8, 0.65)';
        ctx.fillRect(x0 + 18, y0 + 22, 10, 2);
        ctx.fillRect(x0 + 26, y0 + 24, 2, 8);
        ctx.fillRect(x0 + 28, y0 + 30, 6, 2);
      }
    }
  }

  ctx.strokeStyle = 'rgba(200, 155, 84, 0.055)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(128, 128, 46, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(128, 76);
  ctx.lineTo(180, 128);
  ctx.lineTo(128, 180);
  ctx.lineTo(76, 128);
  ctx.closePath();
  ctx.stroke();

  return tile;
}

import { t } from '../../game/i18n';
import { renderIcon } from '../icons';

export interface TitleViewCallbacks {
  onBeginEnter?: () => void;
  onEnter: () => void;
  onToggleMute: () => void;
  onFirstInteract: () => void;
}

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

export class TitleView {
  private readonly screenEl: HTMLElement;
  private readonly btnEnter: HTMLButtonElement;
  private readonly btnMute: HTMLButtonElement;
  private readonly emberCanvas: HTMLCanvasElement;
  private readonly emberCtx: CanvasRenderingContext2D | null;
  private readonly callbacks: TitleViewCallbacks;

  private leaving = false;
  private leaveTimer: number | null = null;
  private emberRaf: number | null = null;
  private lastEmberTime = 0;
  private embers: EmberParticle[] = [];
  private readonly onResizeBound: () => void;

  constructor(root: HTMLElement, callbacks: TitleViewCallbacks) {
    this.callbacks = callbacks;
    this.screenEl = root.querySelector<HTMLElement>('#screen-title')!;
    this.btnEnter = root.querySelector<HTMLButtonElement>('#btn-title-enter')!;
    this.btnMute = root.querySelector<HTMLButtonElement>('#btn-title-mute')!;
    this.emberCanvas = root.querySelector<HTMLCanvasElement>('#title-embers-canvas')!;
    this.emberCtx = this.emberCanvas.getContext('2d');

    this.onResizeBound = () => this.resizeCanvas();
    window.addEventListener('resize', this.onResizeBound);

    this.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onFirstInteract();
      this.callbacks.onToggleMute();
    });

    this.btnEnter.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerEnter();
    });

    // Permitir entrar haciendo clic en cualquier área de la catedral
    this.screenEl.addEventListener('click', (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button')) return;
      this.triggerEnter();
    });
  }

  public isVisible(): boolean {
    return !this.screenEl.hidden;
  }

  public syncMuteButton(muted: boolean): void {
    this.btnMute.innerHTML = `${renderIcon(muted ? 'sound_off' : 'sound_on', 14)} <span>${t(muted ? 'sound_off' : 'sound_on')}</span>`;
  }

  public setVisible(visible: boolean): void {
    if (this.leaveTimer !== null) {
      window.clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
    this.leaving = false;
    this.screenEl.classList.remove('title-stage--leaving');
    this.screenEl.hidden = !visible;
    if (visible) {
      this.startEmbers();
    } else {
      this.stopEmbers();
    }
  }

  public triggerEnter(): void {
    if (this.leaving || this.screenEl.hidden) return;
    this.leaving = true;
    this.callbacks.onFirstInteract();

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      this.stopEmbers();
      this.screenEl.hidden = true;
      this.leaving = false;
      this.callbacks.onBeginEnter?.();
      this.callbacks.onEnter();
      return;
    }

    // Revelar el selector inmediatamente detrás mientras los Portones del Eclipse se abren
    this.callbacks.onBeginEnter?.();
    this.stopEmbers();
    this.screenEl.classList.add('title-stage--leaving');
    this.leaveTimer = window.setTimeout(() => {
      this.leaveTimer = null;
      this.screenEl.hidden = true;
      this.screenEl.classList.remove('title-stage--leaving');
      this.leaving = false;
      this.callbacks.onEnter();
    }, 760);
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.emberCanvas.width = Math.max(1, Math.floor(w * dpr));
    this.emberCanvas.height = Math.max(1, Math.floor(h * dpr));
    if (this.emberCtx) {
      this.emberCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  private initEmbers(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const count = w < 700 ? 28 : 54;
    this.embers = [];
    for (let i = 0; i < count; i++) {
      this.embers.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.35) * 14,
        vy: -(10 + Math.random() * 24),
        size: 1.1 + Math.random() * 2.4,
        alpha: 0.18 + Math.random() * 0.58,
        phase: Math.random() * Math.PI * 2,
        warm: i % 3 !== 0,
      });
    }
  }

  private startEmbers(): void {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!this.emberCtx || this.emberRaf !== null) return;
    this.resizeCanvas();
    this.initEmbers();
    this.lastEmberTime = performance.now();

    const tick = (now: number) => {
      if (this.screenEl.hidden) {
        this.emberRaf = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastEmberTime) / 1000));
      this.lastEmberTime = now;
      this.drawEmbers(dt, now * 0.001);
      this.emberRaf = window.requestAnimationFrame(tick);
    };
    this.emberRaf = window.requestAnimationFrame(tick);
  }

  private drawEmbers(dt: number, elapsed: number): void {
    const ctx = this.emberCtx;
    if (!ctx) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    for (const p of this.embers) {
      p.x += (p.vx + Math.sin(elapsed * 0.9 + p.phase) * 9) * dt;
      p.y += p.vy * dt;

      if (p.y < -12) {
        p.y = h + 10 + Math.random() * 40;
        p.x = Math.random() * w;
      }
      if (p.x > w + 12) p.x = -10;
      else if (p.x < -12) p.x = w + 10;

      const flicker = 0.65 + Math.sin(elapsed * 4.2 + p.phase) * 0.35;
      const a = p.alpha * flicker;
      if (p.warm) {
        ctx.fillStyle = `rgba(232, 174, 92, ${a.toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(218, 210, 196, ${(a * 0.55).toFixed(3)})`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private stopEmbers(): void {
    if (this.emberRaf !== null) {
      window.cancelAnimationFrame(this.emberRaf);
      this.emberRaf = null;
    }
    if (this.emberCtx) {
      this.emberCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  public dispose(): void {
    window.removeEventListener('resize', this.onResizeBound);
    this.stopEmbers();
    if (this.leaveTimer !== null) {
      window.clearTimeout(this.leaveTimer);
      this.leaveTimer = null;
    }
  }
}

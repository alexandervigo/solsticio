export interface TouchJoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
}

export interface InputCallbacks {
  isActive: () => boolean;
  isRunning: () => boolean;
  onPauseRequest: () => void;
  onDodgeRequest: (dx: number, dy: number) => void;
  onUltimateRequest?: () => void;
}

/**
 * Controlador de entrada (teclado + joystick táctil).
 * Limpia teclas atascadas en blur/pausa y desacopla DOM events de la simulación.
 */
export class InputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: InputCallbacks;
  private readonly keys = new Set<string>();

  private touchActive = false;
  private touchId: number | null = null;
  private touchOriginX = 0;
  private touchOriginY = 0;
  private touchCurrX = 0;
  private touchCurrY = 0;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onVisibilityBound: () => void;
  private readonly onTouchStartBound: (e: TouchEvent) => void;
  private readonly onTouchMoveBound: (e: TouchEvent) => void;
  private readonly onTouchEndBound: (e: TouchEvent) => void;

  constructor(canvas: HTMLCanvasElement, callbacks: InputCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => this.clear();
    this.onVisibilityBound = () => {
      if (document.hidden && this.callbacks.isActive()) {
        this.clear();
        this.callbacks.onPauseRequest();
      }
    };
    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEndBound);
    this.canvas.addEventListener('touchcancel', this.onTouchEndBound);
  }

  public clear(): void {
    this.keys.clear();
    this.touchActive = false;
    this.touchId = null;
  }

  public getMoveVector(): { x: number; y: number } {
    let mx = 0;
    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;

    if (this.touchActive) {
      const dx = this.touchCurrX - this.touchOriginX;
      const dy = this.touchCurrY - this.touchOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        mx = dx / dist;
        my = dy / dist;
      }
    }
    return { x: mx, y: my };
  }

  public getTouchState(): TouchJoystickState {
    return {
      active: this.touchActive,
      originX: this.touchOriginX,
      originY: this.touchOriginY,
      currX: this.touchCurrX,
      currY: this.touchCurrY,
    };
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape' && this.callbacks.isRunning()) {
      this.callbacks.onPauseRequest();
      return;
    }
    if (e.code === 'KeyQ' && this.callbacks.isActive()) {
      e.preventDefault();
      this.callbacks.onUltimateRequest?.();
      return;
    }
    if (e.code === 'Space' && this.callbacks.isActive()) {
      e.preventDefault();
      const move = this.getMoveVector();
      this.callbacks.onDodgeRequest(move.x, move.y);
      return;
    }
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) &&
      this.callbacks.isActive()
    ) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleTouchStart(e: TouchEvent): void {
    if (!this.callbacks.isActive()) return;
    e.preventDefault();
    if (this.touchActive || e.changedTouches.length === 0) return;
    const t = e.changedTouches[0];
    this.touchActive = true;
    this.touchId = t.identifier;
    this.touchOriginX = t.clientX;
    this.touchOriginY = t.clientY;
    this.touchCurrX = t.clientX;
    this.touchCurrY = t.clientY;
  }

  private handleTouchMove(e: TouchEvent): void {
    if (!this.touchActive) return;
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.touchId) {
        this.touchCurrX = t.clientX;
        this.touchCurrY = t.clientY;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.touchId) {
        this.touchActive = false;
        this.touchId = null;
      }
    }
  }

  public dispose(): void {
    this.clear();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.removeEventListener('touchstart', this.onTouchStartBound);
    this.canvas.removeEventListener('touchmove', this.onTouchMoveBound);
    this.canvas.removeEventListener('touchend', this.onTouchEndBound);
    this.canvas.removeEventListener('touchcancel', this.onTouchEndBound);
  }
}

export interface TouchJoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
}

export interface TouchAimVector {
  active: boolean;
  x: number;
  y: number;
}

export interface MouseAimState {
  active: boolean;
  x: number;
  y: number;
}

export interface InputCallbacks {
  isActive: () => boolean;
  isRunning: () => boolean;
  onPauseRequest: () => void;
  onDodgeRequest: (dx: number, dy: number) => void;
  onUltimateRequest?: () => void;
}

/**
 * Controlador de entrada (teclado + doble joystick táctil: movimiento izquierda + apuntado derecha).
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

  private aimActive = false;
  private aimTouchId: number | null = null;
  private aimOriginX = 0;
  private aimOriginY = 0;
  private aimCurrX = 0;
  private aimCurrY = 0;

  private mouseActive = false;
  private mouseX = 0;
  private mouseY = 0;
  private readonly moveOut = { x: 0, y: 0 };
  private readonly aimVecOut: TouchAimVector = { active: false, x: 0, y: 0 };
  private readonly touchStateOut: TouchJoystickState = {
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
  };
  private readonly aimStateOut: TouchJoystickState = {
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
  };
  private readonly mouseStateOut: MouseAimState = { active: false, x: 0, y: 0 };
  private cachedRect: DOMRect | null = null;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;
  private readonly onVisibilityBound: () => void;
  private readonly onResizeBound: () => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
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
    this.onResizeBound = () => {
      this.cachedRect = null;
    };
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onTouchStartBound = (e) => this.handleTouchStart(e);
    this.onTouchMoveBound = (e) => this.handleTouchMove(e);
    this.onTouchEndBound = (e) => this.handleTouchEnd(e);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound, { passive: true });
    window.addEventListener('scroll', this.onResizeBound, { passive: true });
    window.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.addEventListener('touchstart', this.onTouchStartBound, { passive: false });
    this.canvas.addEventListener('touchmove', this.onTouchMoveBound, { passive: false });
    this.canvas.addEventListener('touchend', this.onTouchEndBound);
    this.canvas.addEventListener('touchcancel', this.onTouchEndBound);
  }

  public invalidateRect(): void {
    this.cachedRect = null;
  }

  private getCanvasRect(): DOMRect {
    if (!this.cachedRect || this.cachedRect.width === 0) {
      this.cachedRect = this.canvas.getBoundingClientRect();
    }
    return this.cachedRect;
  }

  public clear(): void {
    this.keys.clear();
    this.touchActive = false;
    this.touchId = null;
    this.aimActive = false;
    this.aimTouchId = null;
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
    this.moveOut.x = mx;
    this.moveOut.y = my;
    return this.moveOut;
  }

  public getTouchAimVector(): TouchAimVector {
    this.aimVecOut.active = false;
    if (this.aimActive) {
      const dx = this.aimCurrX - this.aimOriginX;
      const dy = this.aimCurrY - this.aimOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        this.aimVecOut.active = true;
        this.aimVecOut.x = dx / dist;
        this.aimVecOut.y = dy / dist;
      }
    }
    return this.aimVecOut;
  }

  public getTouchState(): TouchJoystickState {
    this.touchStateOut.active = this.touchActive;
    this.touchStateOut.originX = this.touchOriginX;
    this.touchStateOut.originY = this.touchOriginY;
    this.touchStateOut.currX = this.touchCurrX;
    this.touchStateOut.currY = this.touchCurrY;
    return this.touchStateOut;
  }

  public getTouchAimState(): TouchJoystickState {
    this.aimStateOut.active = this.aimActive;
    this.aimStateOut.originX = this.aimOriginX;
    this.aimStateOut.originY = this.aimOriginY;
    this.aimStateOut.currX = this.aimCurrX;
    this.aimStateOut.currY = this.aimCurrY;
    return this.aimStateOut;
  }

  public getMouseState(): MouseAimState {
    this.mouseStateOut.active = this.mouseActive && !this.touchActive && !this.aimActive;
    this.mouseStateOut.x = this.mouseX;
    this.mouseStateOut.y = this.mouseY;
    return this.mouseStateOut;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (e.pointerType === 'touch') return;
    const rect = this.getCanvasRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;
    this.mouseActive = true;
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code === 'Escape' && this.callbacks.isRunning()) {
      if (e.repeat) return;
      this.callbacks.onPauseRequest();
      return;
    }
    if (e.code === 'KeyQ' && this.callbacks.isActive()) {
      e.preventDefault();
      if (e.repeat) return;
      this.callbacks.onUltimateRequest?.();
      return;
    }
    if (e.code === 'Space' && this.callbacks.isActive()) {
      e.preventDefault();
      if (e.repeat) return;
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
    this.mouseActive = false;
    e.preventDefault();
    if (e.changedTouches.length === 0) return;
    const rect = this.getCanvasRect();
    const pad = 52;
    const splitX = rect.width * 0.5;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      const lx = t.clientX - rect.left;
      const ly = t.clientY - rect.top;
      if (lx <= splitX) {
        if (this.touchActive) continue;
        const clampedX = Math.max(pad, Math.min(splitX - 18, lx));
        const clampedY = Math.max(pad + 56, Math.min(rect.height - pad, ly));
        this.touchActive = true;
        this.touchId = t.identifier;
        this.touchOriginX = clampedX;
        this.touchOriginY = clampedY;
        this.touchCurrX = lx;
        this.touchCurrY = ly;
      } else {
        if (this.aimActive) continue;
        const clampedX = Math.max(splitX + 18, Math.min(rect.width - pad, lx));
        const clampedY = Math.max(pad + 56, Math.min(rect.height - pad, ly));
        this.aimActive = true;
        this.aimTouchId = t.identifier;
        this.aimOriginX = clampedX;
        this.aimOriginY = clampedY;
        this.aimCurrX = lx;
        this.aimCurrY = ly;
      }
    }
  }

  private handleTouchMove(e: TouchEvent): void {
    if (!this.touchActive && !this.aimActive) return;
    e.preventDefault();
    const rect = this.getCanvasRect();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === this.touchId) {
        this.touchCurrX = t.clientX - rect.left;
        this.touchCurrY = t.clientY - rect.top;
      } else if (t.identifier === this.aimTouchId) {
        this.aimCurrX = t.clientX - rect.left;
        this.aimCurrY = t.clientY - rect.top;
      }
    }
  }

  private handleTouchEnd(e: TouchEvent): void {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const id = e.changedTouches[i].identifier;
      if (id === this.touchId) {
        this.touchActive = false;
        this.touchId = null;
      } else if (id === this.aimTouchId) {
        this.aimActive = false;
        this.aimTouchId = null;
      }
    }
  }

  public dispose(): void {
    this.clear();
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('scroll', this.onResizeBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    this.canvas.removeEventListener('touchstart', this.onTouchStartBound);
    this.canvas.removeEventListener('touchmove', this.onTouchMoveBound);
    this.canvas.removeEventListener('touchend', this.onTouchEndBound);
    this.canvas.removeEventListener('touchcancel', this.onTouchEndBound);
  }
}

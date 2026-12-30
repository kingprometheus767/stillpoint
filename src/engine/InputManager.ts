export class InputManager {
  private keys = new Set<string>();
  private keysPressed = new Set<string>();
  private mouseDown = new Set<number>();
  private mousePressed = new Set<number>();
  private rawDX = 0;
  private rawDY = 0;
  pointerLocked = false;
  onPointerLockLost: (() => void) | null = null;
  onPointerLockGained: (() => void) | null = null;

  private readonly domElement: HTMLElement;

  constructor(domElement: HTMLElement) {
    this.domElement = domElement;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    document.addEventListener('pointerlockerror', this.handlePointerLockError);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    document.removeEventListener('pointerlockerror', this.handlePointerLockError);
  }

  requestPointerLock(): void {
    try {
      const res = this.domElement.requestPointerLock({ unadjustedMovement: true } as PointerLockOptions) as unknown;
      if (res && typeof (res as Promise<void>).catch === 'function') {
        (res as Promise<void>).catch(() => {
          try {
            this.domElement.requestPointerLock();
          } catch {
            // ignore
          }
        });
      }
    } catch {
      try {
        this.domElement.requestPointerLock();
      } catch {
        // ignore
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  consumeMouseDelta(): { dx: number; dy: number } {
    const out = { dx: this.rawDX, dy: this.rawDY };
    this.rawDX = 0;
    this.rawDY = 0;
    return out;
  }

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  isMouseDown(button: number): boolean {
    return this.mouseDown.has(button);
  }

  wasMousePressed(button: number): boolean {
    return this.mousePressed.has(button);
  }

  clearEdges(): void {
    this.keysPressed.clear();
    this.mousePressed.clear();
  }

  resetAll(): void {
    this.keys.clear();
    this.keysPressed.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    this.rawDX = 0;
    this.rawDY = 0;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'F2') {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.keysPressed.add(e.code);
    }
    this.keys.add(e.code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    // Discard Chrome pointer-lock acquisition spike
    if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
    this.rawDX += dx;
    this.rawDY += dy;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.mouseDown.has(e.button)) {
      this.mousePressed.add(e.button);
    }
    this.mouseDown.add(e.button);
  };

  private handleMouseUp = (e: MouseEvent): void => {
    this.mouseDown.delete(e.button);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.domElement;
    const prev = this.pointerLocked;
    this.pointerLocked = locked;
    if (locked && !prev) {
      this.rawDX = 0;
      this.rawDY = 0;
      this.onPointerLockGained?.();
    } else if (!locked && prev) {
      this.rawDX = 0;
      this.rawDY = 0;
      this.onPointerLockLost?.();
    }
  };

  private handlePointerLockError = (): void => {
    // Graceful fallback; game can still run without pointer lock in autostart/test mode
  };
}

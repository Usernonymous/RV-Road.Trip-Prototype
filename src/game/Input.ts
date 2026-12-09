export type CabinControls = 'accelerate' | 'brake' | 'left' | 'right' | 'handbrake' | 'sprint';

/** Keyboard state for the RV. Keys are read on demand in the fixed update. */
export class Input {
  private keys = new Set<string>();
  onToggleCamera: (() => void) | null = null;
  onGearUp: (() => void) | null = null;
  onGearDown: (() => void) | null = null;
  onToggleSeat: (() => void) | null = null;
  onInteract: (() => void) | null = null;

  private readonly down = (e: KeyboardEvent) => {
    if (e.repeat) return;
    const code = e.code;
    this.keys.add(code);
    if (code === 'KeyV') this.onToggleCamera?.();
    if (code === 'KeyQ') this.onGearUp?.();
    if (code === 'KeyE') this.onGearDown?.();
    if (code === 'KeyF') this.onToggleSeat?.();
    if (code === 'KeyG') this.onInteract?.();
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)
    ) {
      e.preventDefault();
    }
  };

  private readonly up = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private readonly blur = () => this.keys.clear();

  attach(target: Window = window) {
    target.addEventListener('keydown', this.down);
    target.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.blur);
  }

  detach(target: Window = window) {
    target.removeEventListener('keydown', this.down);
    target.removeEventListener('keyup', this.up);
    window.removeEventListener('blur', this.blur);
  }

  /** True while the key is held down. */
  held(control: CabinControls): boolean {
    switch (control) {
      case 'accelerate':
        return this.keys.has('KeyW') || this.keys.has('ArrowUp');
      case 'brake':
        return this.keys.has('KeyS') || this.keys.has('ArrowDown');
      case 'left':
        return this.keys.has('KeyA') || this.keys.has('ArrowLeft');
      case 'right':
        return this.keys.has('KeyD') || this.keys.has('ArrowRight');
      case 'handbrake':
        return this.keys.has('Space');
      case 'sprint':
        return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    }
  }
}

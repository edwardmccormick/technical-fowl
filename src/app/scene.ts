import type { Ctx2D } from '../gfx/canvas';

export interface Scene {
  enter?(): void;
  exit?(): void;
  /** Called when a scene pushed above this one is popped. */
  resume?(): void;
  /** One fixed 1/60 s tick. */
  tick(): void;
  render(ctx: Ctx2D, alpha: number): void;
  /** If true, the scene below is also rendered first (overlays such as pause). */
  overlay?: boolean;
}

export class SceneStack {
  private stack: Scene[] = [];

  get top(): Scene | undefined {
    return this.stack[this.stack.length - 1];
  }

  push(scene: Scene): void {
    this.stack.push(scene);
    scene.enter?.();
  }

  pop(): void {
    const scene = this.stack.pop();
    scene?.exit?.();
    this.top?.resume?.();
  }

  replace(scene: Scene): void {
    const old = this.stack.pop();
    old?.exit?.();
    this.stack.push(scene);
    scene.enter?.();
  }

  /** Drop every scene and start over with one. */
  reset(scene: Scene): void {
    while (this.stack.length) this.stack.pop()?.exit?.();
    this.push(scene);
  }

  tick(): void {
    this.top?.tick();
  }

  render(ctx: Ctx2D, alpha: number): void {
    let first = this.stack.length - 1;
    while (first > 0 && this.stack[first].overlay) first--;
    for (let i = Math.max(0, first); i < this.stack.length; i++) {
      this.stack[i].render(ctx, i === this.stack.length - 1 ? alpha : 0);
    }
  }
}

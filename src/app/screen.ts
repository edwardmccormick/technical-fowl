import { VIEW } from '../shared/projection';

/** Size the canvas element to the largest integer multiple of the internal resolution that fits. */
export function fitCanvas(canvas: HTMLCanvasElement): void {
  const apply = () => {
    const dpr = window.devicePixelRatio || 1;
    const availW = window.innerWidth * dpr;
    const availH = window.innerHeight * dpr;
    const scale = Math.max(1, Math.floor(Math.min(availW / VIEW.width, availH / VIEW.height)));
    canvas.style.width = `${(VIEW.width * scale) / dpr}px`;
    canvas.style.height = `${(VIEW.height * scale) / dpr}px`;
  };
  apply();
  window.addEventListener('resize', apply);
}

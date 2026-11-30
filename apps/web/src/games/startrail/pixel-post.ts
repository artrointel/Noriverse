import { surface } from './visibility.ts';

export function makePixelPostProcess(output: CanvasRenderingContext2D) {
  let world: CanvasRenderingContext2D | undefined;

  return {
    target(step: number) {
      if (step === 1) return output;
      const { width, height } = output.canvas;
      // Paint one sample per screen block. Camera movement changes the sampled world position, not the grid.
      const rasterWidth = Math.ceil(width / step), rasterHeight = Math.ceil(height / step);
      if (world?.canvas.width !== rasterWidth || world.canvas.height !== rasterHeight) world = surface(rasterWidth, rasterHeight);
      return world;
    },
    present(step: number) {
      if (!world || step === 1) return;
      output.resetTransform();
      output.imageSmoothingEnabled = false;
      output.drawImage(world.canvas, 0, 0, world.canvas.width * step, world.canvas.height * step);
    },
  };
}

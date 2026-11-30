import type { Box, Point } from './outpost.ts';
import { balance, screen } from './outpost.ts';
import { createRadianceRenderer, indirectSize } from './gi-gl.ts';
import { surface } from './visibility.ts';
import type { Light } from './visibility.ts';
import { blockersInRect, sameBlockers } from './raycast-grid.ts';

export type IndirectMode = 'direct' | 'cascades' | 'local' | 'diffusion';
export type LightingOptions = { mode: IndirectMode; directStrength: number; strength: number; preview: boolean };
export type IndirectField = { image: HTMLCanvasElement; view: Box };
type IndirectInput = { origin: Point; heading?: number; lights: readonly Light[]; flashes: readonly object[] };

export function createIndirectLighting() {
  const { width, height } = indirectSize;
  const materialScale = .25;
  let terrainSource: HTMLCanvasElement | undefined;
  let materialBase: CanvasRenderingContext2D | undefined;
  let material: CanvasRenderingContext2D | undefined;
  let walls: CanvasRenderingContext2D | undefined;
  let gpu: ReturnType<typeof createRadianceRenderer> | null;
  let diffuse: ReturnType<typeof makeDiffusion> | undefined;
  let field: IndirectField | undefined;
  let recalculate = false, refreshedAt = 0, gpuUpdates = 0, geometry = 0;
  let preparedView: Box | undefined, preparedWalls: readonly Box[] = [];
  let cpuMs = 0;
  let previousFlashes: readonly object[] = [];
  let previousInput: IndirectInput | undefined, previousLights = '';
  let backend: 'direct' | 'gpu' | 'cpu' = 'direct';
  let mode: IndirectMode = 'direct';

  return {
    capture(terrain: HTMLCanvasElement, camera: Box, terrainScale: number, blockers: readonly Box[], nextMode: IndirectMode,
      input: IndirectInput) {
      if (mode !== nextMode) { gpu?.resetTiming(); field = undefined; mode = nextMode; }
      if (mode === 'direct') { backend = 'direct'; return false; }
      const { flashes } = input;
      const minInterval = backend === 'cpu' ? Math.min(240, Math.max(1000 / 12, cpuMs * 4)) :
        flashes.length ? balance.indirect.flashRefreshMs : 65;
      const lightsChanged = flashes.length !== previousFlashes.length ||
        flashes.some((flash, i) => flash !== previousFlashes[i]);
      const age = performance.now() - refreshedAt;
      const nearbyLights = input.lights.map(light =>
        [Math.round(light.origin.x / 4), Math.round(light.origin.y / 4), Math.round(light.amount * 32), Math.round((light.heading ?? 0) * 16)].join(',')).join('|');
      const localWalls = blockersInRect(blockers, camera);
      const sameWalls = sameBlockers(localWalls, preparedWalls);
      const moved = previousInput && Math.hypot(input.origin.x - previousInput.origin.x, input.origin.y - previousInput.origin.y) > 4;
      const turn = (input.heading ?? 0) - (previousInput?.heading ?? 0);
      const rotated = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > .05;
      const cameraMoved = field && Math.abs(camera.x - field.view.x) + Math.abs(camera.y - field.view.y) > 12;
      recalculate = !field || (input.heading === undefined) !== (previousInput?.heading === undefined) ||
        Math.abs(camera.width - field.view.width) > 12 || backend === 'gpu' && !gpu?.available() ||
        age >= minInterval && (lightsChanged || !!flashes.length || moved || rotated || cameraMoved ||
          nearbyLights !== previousLights || !sameWalls || backend === 'cpu' && age >= 250 && mode !== 'diffusion');
      if (!recalculate) return false;
      previousFlashes = flashes;
      previousInput = input;
      previousLights = nearbyLights;
      if (terrain !== terrainSource || !materialBase) {
        materialBase = surface(Math.ceil(terrain.width / terrainScale * materialScale), Math.ceil(terrain.height / terrainScale * materialScale), true);
        materialBase.imageSmoothingEnabled = true;
        materialBase.drawImage(terrain, 0, 0, materialBase.canvas.width, materialBase.canvas.height);
        terrainSource = terrain;
      }
      material ??= surface(width, height, true);
      walls ??= surface(width, height, true);
      if (camera.x === preparedView?.x && camera.y === preparedView.y && camera.width === preparedView.width &&
        camera.height === preparedView.height && sameWalls) return true;
      preparedView = camera;
      preparedWalls = localWalls;
      geometry++;
      material.imageSmoothingEnabled = true;
      material.drawImage(materialBase.canvas, camera.x * materialScale, camera.y * materialScale, camera.width * materialScale,
        camera.height * materialScale, 0, 0, width, height);
      walls.clearRect(0, 0, width, height);
      walls.fillStyle = '#fff';
      const sx = width / camera.width, sy = height / camera.height;
      for (const block of localWalls) {
        const x = Math.floor((block.x - camera.x) * sx), y = Math.floor((block.y - camera.y) * sy);
        const right = Math.ceil((block.x + block.width - camera.x) * sx);
        const bottom = Math.ceil((block.y + block.height - camera.y) * sy);
        if (right <= 0 || bottom <= 0 || x >= width || y >= height) continue;
        if (block.polygon) {
          const [first, ...rest] = block.polygon.vertices;
          walls.beginPath();
          walls.moveTo((first.x - camera.x) * sx, (first.y - camera.y) * sy);
          for (const p of rest) walls.lineTo((p.x - camera.x) * sx, (p.y - camera.y) * sy);
          walls.closePath(); walls.fill();
        } else walls.fillRect(x, y, right - x, bottom - y);
      }
      return true;
    },
    paint(light: HTMLCanvasElement | undefined, camera: Box) {
      if (mode === 'direct' || !material || !walls) return;
      if (!recalculate || !light) return field;
      const span = camera.width / screen.width;
      let image: HTMLCanvasElement | undefined;
      if (mode !== 'diffusion') {
        if (gpu === undefined) gpu = createRadianceRenderer() ?? null;
        image = gpu?.paint(material.canvas, light, walls.canvas, mode === 'cascades', span, geometry);
        if (image) { backend = 'gpu'; gpuUpdates++; }
      }
      if (!image) {
        backend = 'cpu';
        diffuse ??= makeDiffusion();
        const start = performance.now();
        image = diffuse(material.canvas, light, walls.canvas, span);
        const elapsed = performance.now() - start;
        cpuMs = cpuMs * .7 + elapsed * .3;
      }
      // Both backends keep their output until the next refresh. Use it directly and reproject from its world coordinates.
      refreshedAt = performance.now();
      return field = { image, view: camera };
    },
    diagnostics() {
      const timing = backend === 'gpu' ? gpu?.timing() : undefined;
      return { backend, fallback: backend === 'cpu' && mode !== 'diffusion', gpuSupported: !!timing?.supported, gpuMs: timing?.ms, gpuUpdates };
    },
    reset() {
      field = previousInput = terrainSource = materialBase = preparedView = undefined;
      previousFlashes = []; preparedWalls = []; previousLights = '';
    },
    dispose() { gpu?.dispose(); },
  };
}

export type IndirectLighting = ReturnType<typeof createIndirectLighting>;

function makeDiffusion() {
  const width = 80, height = 45, count = width * height;
  const capture = surface(width, height, true), output = surface(width, height, true);
  const emission = new Float32Array(count * 3), energy = new Float32Array(count * 3), other = new Float32Array(count * 3);
  const occupied = new Uint8Array(count);
  const image = output.createImageData(width, height);
  const neighbors = new Int32Array(count * 4).fill(-1);
  const { albedoFloor, wallResponse, gain } = balance.indirect;
  for (let i = 0; i < count; i++) {
    const x = i % width, y = Math.floor(i / width);
    if (x) neighbors[i * 4] = i - 1;
    if (x + 1 < width) neighbors[i * 4 + 1] = i + 1;
    if (y) neighbors[i * 4 + 2] = i - width;
    if (y + 1 < height) neighbors[i * 4 + 3] = i + width;
    image.data[i * 4 + 3] = 255;
  }
  function pixels(source: HTMLCanvasElement, smooth: boolean) {
    capture.clearRect(0, 0, width, height);
    capture.imageSmoothingEnabled = smooth;
    capture.drawImage(source, 0, 0, width, height);
    return capture.getImageData(0, 0, width, height).data;
  }

  return (material: HTMLCanvasElement, light: HTMLCanvasElement, walls: HTMLCanvasElement, span: number) => {
    const base = pixels(material, true), direct = pixels(light, true), mask = pixels(walls, true);
    for (let i = 0; i < count; i++) {
      occupied[i] = Number(mask[i * 4 + 3] > 90);
      for (let channel = 0; channel < 3; channel++) {
        const index = i * 4 + channel;
        const bounce = direct[index] / 255 * (albedoFloor + (1 - albedoFloor) * base[index] / 255);
        emission[i * 3 + channel] = bounce;
        energy[i * 3 + channel] = occupied[i] ? 0 : bounce * .23;
      }
    }
    let source = energy, target = other;
    const passes = Math.round(10 / span);
    for (let pass = 0; pass < passes; pass++) {
      for (let i = 0; i < count; i++) {
        const index = i * 3;
        if (occupied[i]) {
          target[index] = target[index + 1] = target[index + 2] = 0;
          continue;
        }
        let red = 0, green = 0, blue = 0;
        for (let side = 0; side < 4; side++) {
          const n = neighbors[i * 4 + side];
          if (n < 0) continue;
          const solid = occupied[n];
          const light = solid ? emission : source;
          const scale = solid ? .38 : 1;
          red += light[n * 3] * scale;
          green += light[n * 3 + 1] * scale;
          blue += light[n * 3 + 2] * scale;
        }
        target[index] = emission[index] * .13 + red * .20;
        target[index + 1] = emission[index + 1] * .13 + green * .20;
        target[index + 2] = emission[index + 2] * .13 + blue * .20;
      }
      [source, target] = [target, source];
    }
    for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) {
      const index = i * 3 + c;
      const reflected = source[index] * 1.45 + emission[index] * (occupied[i] ? wallResponse : .13);
      image.data[i * 4 + c] = 255 * (1 - Math.exp(-gain * reflected));
    }
    output.putImageData(image, 0, 0);
    return output.canvas;
  };
}

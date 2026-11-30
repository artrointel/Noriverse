import type { Box } from './outpost.ts';
import { surface } from './visibility.ts';
import type { Light } from './visibility.ts';
import { createReliefShader } from './terrain-relief-gl.ts';

const reliefContrast = .5;

type ReliefRaster = { layer: CanvasRenderingContext2D; pixels: ImageData; packed: Uint32Array; key?: string };
const littleEndian = new Uint8Array(Uint32Array.of(1).buffer)[0] === 1;
const alphaShift = littleEndian ? 24 : 0;
const white = littleEndian ? 0x00ffffff : 0xffffff00;

function makeRaster(width: number, height: number): ReliefRaster {
  const layer = surface(width, height, true);
  const pixels = layer.createImageData(width, height);
  return { layer, pixels, packed: new Uint32Array(pixels.data.buffer) };
}

export function createTerrainRelief(normals: ImageData, scale: number) {
  const { width: columns, height: rows, data: normal } = normals;
  let shader: ReturnType<typeof createReliefShader> | null;
  const stationary = new WeakMap<Light['origin'], ReliefRaster>();
  let scratch: ReliefRaster | undefined;

  function shadeOnCanvas(bounds: Box, light: Light & { elevation?: number }, power: number, ax: number, ay: number, cone: number, rasterScale: number) {
    const { origin, range, heading } = light;
    const minX = bounds.x, minY = bounds.y, maxX = minX + bounds.width, maxY = minY + bounds.height;
    const z = light.elevation ?? 33;
    const key = `${minX}/${minY}/${maxX}/${maxY}/${origin.x}/${origin.y}/${range}/${heading}/${cone}/${z}/${power}`;
    let raster: ReliefRaster;
    if (light.stationary) {
      const previous = stationary.get(origin);
      raster = previous?.pixels.width === bounds.width && previous.pixels.height === bounds.height ? previous : makeRaster(bounds.width, bounds.height);
      stationary.set(origin, raster);
    } else {
      if (!scratch || scratch.pixels.width < bounds.width || scratch.pixels.height < bounds.height) {
        const width = Math.max(scratch?.pixels.width ?? 0, Math.ceil(bounds.width / 64) * 64);
        const height = Math.max(scratch?.pixels.height ?? 0, Math.ceil(bounds.height / 64) * 64);
        scratch = makeRaster(width, height);
      }
      raster = scratch;
    }
    const { layer, pixels, packed } = raster;
    if (raster.key === key) return layer.canvas;
    const range2 = range * range, z2 = z * z;
    const cone2 = cone * cone;
    const sourceSpacing = scale / rasterScale;
    for (let y = minY; y < maxY; y++) {
      const dy = origin.y - (y + .5) / rasterScale, dy2 = dy * dy;
      const outputRow = (y - minY) * pixels.width;
      const normalRow = Math.floor((y + .5) * sourceSpacing) * columns;
      packed.fill(0, outputRow, outputRow + bounds.width);
      for (let x = minX; x < maxX; x++) {
        const id = (normalRow + Math.floor((x + .5) * sourceSpacing)) * 4;
        const nz = normal[id + 2];
        if (!normal[id + 3] || nz === 255 && normal[id] === 128 && normal[id + 1] === 128) continue;
        const dx = origin.x - (x + .5) / rasterScale;
        const length2 = dx * dx + dy2;
        if (length2 >= range2) continue;
        const forward = -dx * ax - dy * ay;
        if (heading !== undefined && cone > 0 && (forward < 0 || forward * forward < length2 * cone2)) continue;
        const length = Math.sqrt(length2);
        const spread = heading === undefined ? 1 : (forward / (length || 1) - cone) / (1 - cone);
        if (spread <= 0) continue;
        const nx = (normal[id] - 128) / 127, ny = (normal[id + 1] - 128) / 127;
        const diffuse = (nx * dx + ny * dy + (nz / 255 - 1) * z) / Math.sqrt(length2 + z2);
        const opacity = Math.min(.72, Math.abs(diffuse) * (1 - length / range) * spread * power) * normal[id + 3] * reliefContrast;
        packed[outputRow + x - minX] = (Math.round(opacity) << alphaShift) | (diffuse > 0 ? white : 0);
      }
    }
    layer.putImageData(pixels, 0, 0, 0, 0, bounds.width, bounds.height);
    raster.key = key;
    return layer.canvas;
  }

  function paintRelief(target: CanvasRenderingContext2D, view: Box, light: Light & { elevation?: number }, clip: Path2D, strength: number) {
    const { origin, range, heading, halfAngle } = light;
    const ax = Math.cos(heading ?? 0), ay = Math.sin(heading ?? 0);
    const angle = halfAngle ?? Math.PI;
    const cone = Math.cos(angle), sine = Math.sin(angle);
    const extent = (dot: number) => heading === undefined || dot >= cone ? range :
      range * Math.max(0, dot * cone + Math.sqrt(Math.max(0, 1 - dot * dot)) * sine);
    // The camera crops a world-aligned material. One texel of padding keeps filtering continuous at the crop edges.
    const left = Math.max(0, Math.floor((origin.x - extent(-ax)) * scale) - 1);
    const top = Math.max(0, Math.floor((origin.y - extent(-ay)) * scale) - 1);
    const right = Math.min(columns, Math.ceil((origin.x + extent(ax)) * scale) + 1);
    const bottom = Math.min(rows, Math.ceil((origin.y + extent(ay)) * scale) + 1);
    const minX = Math.max(left, Math.floor(view.x * scale) - 1), minY = Math.max(top, Math.floor(view.y * scale) - 1);
    const width = Math.min(right, Math.ceil((view.x + view.width) * scale) + 1) - minX;
    const height = Math.min(bottom, Math.ceil((view.y + view.height) * scale) + 1) - minY;
    if (width <= 0 || height <= 0) return;
    const bounds = { x: minX, y: minY, width, height };
    const power = light.amount * strength * 3.9;
    let sourceX = 0, sourceY = 0, reduction = 1;
    if (!light.stationary && shader === undefined) shader = createReliefShader(normals, scale, reliefContrast) ?? null;
    let image = light.stationary ? undefined : shader?.paint(bounds, view, light, power, ax, ay, cone);
    if (!image) {
      // Keep moving lights on the world grid. A software rasterizer only needs one lighting sample per world pixel.
      const x = Math.floor(minX / scale), y = Math.floor(minY / scale);
      const rasterBounds = light.stationary ? { x: left, y: top, width: right - left, height: bottom - top } :
        { x, y, width: Math.ceil((minX + width) / scale) - x, height: Math.ceil((minY + height) / scale) - y };
      reduction = light.stationary ? 1 : scale;
      image = shadeOnCanvas(rasterBounds, light, power, ax, ay, cone, scale / reduction);
      sourceX = minX / reduction - rasterBounds.x;
      sourceY = minY / reduction - rasterBounds.y;
    }
    target.save(); target.translate(-view.x, -view.y); target.clip(clip);
    target.globalCompositeOperation = 'soft-light';
    target.imageSmoothingEnabled = true;
    target.imageSmoothingQuality = 'low';
    target.drawImage(image, sourceX, sourceY, width / reduction, height / reduction, minX / scale, minY / scale, width / scale, height / scale);
    target.restore();
  }
  return Object.assign(paintRelief, { dispose: () => shader?.dispose() });
}

export type TerrainRelief = ReturnType<typeof createTerrainRelief>;

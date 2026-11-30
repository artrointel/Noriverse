import { balance, rayDistance, screen, world } from './outpost.ts';
import { visibilityRayBins } from './occlusion.ts';
import { createFogRenderer, fogCell as cell, fogPattern } from './fog-gl.ts';
import { blockersInRect, rayBlockerGroup, sameBlockers } from './raycast-grid.ts';
import type { Box, Point } from './outpost.ts';
import type { IndirectField } from './gi.ts';
import { indirectSize } from './gi-gl.ts';
import { flareFalloff } from './support.ts';
import type { TerrainRelief } from './terrain-material.ts';

const TAU = Math.PI * 2;
const { width, height } = screen;
const edgeSample = 2;
const opaqueBlack = new Uint8Array(Uint32Array.of(1).buffer)[0] === 1 ? 0xff000000 : 0xff;

export function surface(w: number, h: number, read = false) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const context = canvas.getContext('2d', { willReadFrequently: read })!;
  context.imageSmoothingEnabled = false;
  return context;
}

function angleOf(from: Point, x: number, y: number) {
  return (Math.atan2(y - from.y, x - from.x) + TAU) % TAU;
}

function occluders(origin: Point, range: number, boxes: readonly Box[]) {
  const area = { x: origin.x - range, y: origin.y - range, width: range * 2, height: range * 2 };
  return blockersInRect(boxes, area).filter(box => {
    const x = Math.max(box.x - origin.x, origin.x - box.x - box.width, 0);
    const y = Math.max(box.y - origin.y, origin.y - box.y - box.height, 0);
    return x * x + y * y < range * range;
  });
}

// Include the fixed radial samples and the exact silhouettes of each nearby blocker.
function occlusionPath(origin: Point, range: number, boxes: readonly Box[], edge: 'front' | 'back', wallLip = 0,
  cone?: { heading: number; halfAngle: number; back: Path2D }, neighbors = occluders(origin, range, boxes)) {
  const sweep = cone ? cone.halfAngle * 2 + .16 : TAU;
  const start = cone ? cone.heading - sweep / 2 : 0;
  const end = start + sweep;
  const step = TAU / 96;
  const angles: number[] = cone ? [start, end] : [];
  for (let i = Math.ceil(start / step); i * step < end; i++) angles.push(i * step);
  const sampled = new Set<number>();
  for (const box of neighbors) {
    const corners = box.polygon?.vertices ?? [{ x: box.x, y: box.y }, { x: box.x + box.width, y: box.y },
      { x: box.x, y: box.y + box.height }, { x: box.x + box.width, y: box.y + box.height }];
    for (const point of corners) {
      const relative = (angleOf(origin, point.x, point.y) - start + TAU) % TAU;
      if (relative > sweep + .00006) continue;
      const angle = start + relative;
      if (sampled.has(angle)) continue;
      sampled.add(angle);
      for (const offset of [-.00006, 0, .00006]) {
        const at = angle + offset;
        if (!cone) angles.push((at + TAU) % TAU);
        else if (at >= start && at <= end) angles.push(at);
      }
    }
  }
  const path = new Path2D();
  const candidates = visibilityRayBins(origin, neighbors);
  const far = cone && { distance: range };
  if (cone) { path.moveTo(origin.x, origin.y); cone.back.moveTo(origin.x, origin.y); }
  angles.sort((a, b) => a - b).forEach((angle, i) => {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const hit = rayDistance(origin, dx, dy, range, candidates(angle), edge, 0, undefined, far);
    const radius = Math.min(range, hit + wallLip);
    const x = origin.x + dx * radius, y = origin.y + dy * radius;
    if (i === 0 && !cone) path.moveTo(x, y);
    else path.lineTo(x, y);
    if (cone && far) cone.back.lineTo(origin.x + dx * far.distance, origin.y + dy * far.distance);
  });
  cone?.back.closePath();
  path.closePath();
  return path;
}

export type Light = { origin: Point; range: number; amount: number; color: string; reveals?: boolean;
  heading?: number; halfAngle?: number; stationary?: boolean };
export type FlashLight = { from: Point; to: Point; color: string; radius: number; amount: number; spread?: boolean;
  passes?: number; emitter?: Point; opensFog?: boolean; spill?: number; additive?: boolean; source?: object; intensityScale?: number };
type Headlamp = { origin: Point; heading: number };
type LightPath = { x: number; y: number; reach: number; path: Path2D; neighbors: Box[]; version: number };
type FogSlice = { image: HTMLCanvasElement; top: number; columns: number; rows: number };
type IndirectMask = FogSlice & { width: number; height: number; composed?: boolean };

function drawMask(target: CanvasRenderingContext2D, mask: FogSlice, width: number, height: number) {
  target.drawImage(mask.image, 0, mask.top, mask.columns, mask.rows, 0, 0, width, height);
}

function projectLights(ctx: CanvasRenderingContext2D, camera: Box) {
  ctx.scale(ctx.canvas.width / camera.width, ctx.canvas.height / camera.height);
  ctx.translate(-camera.x, -camera.y);
}

export function makeVisibility(drawGround: (ctx: CanvasRenderingContext2D, camera: Box) => void, terrainRelief: TerrainRelief, bounds: typeof world,
  software: boolean, terrainScale: number) {
  const columns = bounds.width / cell;
  const rows = bounds.height / cell;
  const known = new Uint8Array(columns * rows);
  const current = surface(width / cell + 1, height / cell + 1, software);
  const fog = surface(1, 1);
  const unknown = surface(1, 1);
  let fogPixels: ImageData, unknownPixels: ImageData;
  let fogAlpha: Uint32Array, unknownAlpha: Uint32Array;
  let columnStarts: Int32Array;
  let samples = new Uint8Array(current.canvas.width * current.canvas.height);
  let runEnds = new Uint32Array(samples.length);
  let sampleVersion = 0, sampledVersion = -1, runVersion = -1;
  let fogRenderer: ReturnType<typeof createFogRenderer> | null;
  const lighting = software ? surface(320, 180) : surface(width, height);
  const beam = surface(lighting.canvas.width, lighting.canvas.height);
  let incident: CanvasRenderingContext2D | undefined;
  let beamSprite: HTMLCanvasElement | undefined;
  let bounce: CanvasRenderingContext2D | undefined;
  let key = '';
  let blockerVersion = 0;
  let previousWalls: readonly Box[] | undefined;
  let previousMovers: readonly Box[] = [];
  let previousBoxes: Box[] | undefined;
  let ambientPath: Path2D;
  let ambientIncidentPath: Path2D | undefined;
  let headlampPath: Path2D;
  let headlampIncidentPath: Path2D;
  let headlampIncidentKey = '';
  let headlampNeighbors: Box[] = [];
  let headlampVersion = -1;
  let sightPath: Path2D;
  let sightNeighbors: Box[] = [];
  let sightAnchor: Point | undefined;
  let sightVersion = -1, sightRevision = 0;
  let fogKey = '';
  let previousLampPath: Path2D | undefined;
  let previousRevealPaths: Path2D[] = [];
  let ditherKey = '';
  let hasRememberedGround = false;
  const flarePaths = new WeakMap<Point, LightPath>();
  const lightPaths = new WeakMap<Point, LightPath>();
  const incidentLightPaths = new WeakMap<Point, LightPath>();
  const flashPaths = new WeakMap<object, LightPath>();
  const indirectPaths = new WeakMap<object, LightPath>();
  let flashMask: CanvasRenderingContext2D | undefined;
  let gpuFlashMask: CanvasRenderingContext2D | undefined;
  let fogWithFlash: CanvasRenderingContext2D | undefined;
  let unknownWithFlash: CanvasRenderingContext2D | undefined;

  function refresh(origin: Point, boxes: Box[]) {
    if (boxes !== previousBoxes) {
      previousBoxes = boxes;
      const group = rayBlockerGroup(boxes);
      const walls = group?.walls;
      const movers = group?.moving ?? boxes;
      if (walls !== previousWalls || !sameBlockers(movers, previousMovers)) {
        previousWalls = walls;
        previousMovers = movers;
        blockerVersion++;
      }
    }
    const moved = sightAnchor?.x !== origin.x || sightAnchor.y !== origin.y;
    if (moved || sightVersion !== blockerVersion) {
      const near = occluders(origin, balance.sight.range, boxes);
      if (moved || !sameBlockers(near, sightNeighbors)) {
        sightAnchor = origin;
        sightNeighbors = near;
        ambientPath = occlusionPath(origin, 39, near, 'back');
        ambientIncidentPath = undefined;
        sightPath = occlusionPath(origin, balance.sight.range, near, 'front', balance.sight.wallSurface, undefined, near);
        key = String(++sightRevision);
      }
      sightVersion = blockerVersion;
    }
    return key;
  }

  function pathFor(light: Light, boxes: Box[], pass: 'direct' | 'vision' | 'incident' = 'direct') {
    const cache = pass === 'vision' ? flarePaths : pass === 'incident' ? incidentLightPaths : lightPaths;
    const wallDepth = pass === 'vision' ? balance.sight.wallSurface : pass === 'incident' ? balance.indirect.wallDepth : 0;
    return cachedPath(cache, light.origin, light.origin, light.range, boxes, pass === 'direct' ? 'back' : 'front', wallDepth, 1);
  }

  function cachedPath<K extends object>(cache: WeakMap<K, LightPath>, id: K, origin: Point, reach: number, boxes: Box[],
    edge: 'front' | 'back', wallDepth: number, tolerance = 0) {
    const sample = cache.get(id);
    const moved = !sample || sample.reach !== reach ||
      Math.abs(origin.x - sample.x) > tolerance || Math.abs(origin.y - sample.y) > tolerance;
    if (!moved && sample.version === blockerVersion) return sample.path;
    const near = occluders(moved ? origin : sample, reach, boxes);
    if (!moved && sameBlockers(near, sample.neighbors)) {
      sample.version = blockerVersion;
      return sample.path;
    }
    const neighbors = moved ? near : occluders(origin, reach, boxes);
    const path = occlusionPath(origin, reach, neighbors, edge, wallDepth, undefined, neighbors);
    cache.set(id, { x: origin.x, y: origin.y, reach, path, neighbors, version: blockerVersion });
    return path;
  }

  function headlampSurface(lamp: Point, heading: number, boxes: Box[]) {
    const key = `${lamp.x},${lamp.y},${heading}`;
    if (key !== headlampIncidentKey || headlampVersion !== blockerVersion) {
      const near = occluders(lamp, balance.beam.range, boxes);
      if (key !== headlampIncidentKey || !sameBlockers(near, headlampNeighbors)) {
        headlampPath = new Path2D();
        headlampIncidentPath = occlusionPath(lamp, balance.beam.range, boxes, 'front', balance.indirect.wallDepth,
          { heading, halfAngle: balance.beam.halfAngle, back: headlampPath }, near);
        headlampNeighbors = near;
        headlampIncidentKey = key;
      }
      headlampVersion = blockerVersion;
    }
    return headlampIncidentPath;
  }

  function paintFlashes(ctx: CanvasRenderingContext2D, flashes: readonly FlashLight[], boxes: Box[], pass: 'surface' | 'spill' | 'emission' | 'bounce' = 'surface') {
    const wide = pass === 'bounce';
    const { flashRadiusScale, wallDepth } = balance.indirect;
    for (const flash of flashes) {
      const gain = wide ? 1 : pass === 'spill' ? flash.spill ?? 0 : pass === 'emission' ? (flash.additive ? .33 : 0) : (flash.additive ? 0 : 1);
      if (!gain) continue;
      ctx.save();
      ctx.globalAlpha *= gain * (flash.intensityScale ?? 1);
      const light = wide ? { ...flash, radius: flash.radius * flashRadiusScale } : flash;
      if (flash.emitter) {
        const paths = wide ? indirectPaths : flashPaths;
        const source = flash.source ?? flash;
        const { x, y } = flash.emitter;
        const reach = Math.max(Math.hypot(flash.to.x - x, flash.to.y - y), 40) + light.radius;
        ctx.clip(cachedPath(paths, source, flash.emitter, reach, boxes, wide || flash.opensFog ? 'front' : 'back',
          wide ? wallDepth : flash.opensFog ? 2 : 0));
      }
      for (let i = 0; i < (flash.passes ?? 1); i++) transientLight(ctx, light, wide);
      ctx.restore();
    }
  }

  function lightScene(ctx: CanvasRenderingContext2D, origin: Point, heading: number, camera: Box, boxes: Box[], lights: Light[], flashes: FlashLight[],
    flashlightOn = true, lamp = origin, captureIncident = false, directStrength = 1) {
    refresh(origin, boxes);
    const local = { origin, range: 39, amount: .52, color: '255,223,173' };
    const exposure = balance.indirect.inputExposure;
    if (captureIncident) {
      incident ??= surface(indirectSize.width, indirectSize.height, true);
      incident.globalCompositeOperation = 'source-over';
      incident.fillStyle = '#000'; incident.fillRect(0, 0, indirectSize.width, indirectSize.height);
      incident.globalCompositeOperation = 'lighter';
      incident.save(); projectLights(incident, camera);
      incident.globalAlpha = exposure;
      for (const light of lights) radialLight(incident, light, pathFor(light, boxes, 'incident'));
      ambientIncidentPath ??= occlusionPath(origin, 39, boxes, 'front', balance.indirect.wallDepth);
      radialLight(incident, local, ambientIncidentPath);
      paintFlashes(incident, flashes, boxes, 'bounce');
      incident.restore();
    }
    lighting.globalCompositeOperation = 'source-over';
    lighting.fillStyle = '#454f66'; lighting.fillRect(0, 0, lighting.canvas.width, lighting.canvas.height);
    lighting.globalCompositeOperation = 'lighter';
    lighting.save(); projectLights(lighting, camera);
    lighting.globalAlpha = directStrength;
    for (const light of lights) if (!light.reveals) radialLight(lighting, light, pathFor(light, boxes));
    radialLight(lighting, local, ambientPath);
    lighting.restore();

    if (flashlightOn) {
      const incidentPath = headlampSurface(lamp, heading, boxes);
      beamSprite ??= makeBeamSprite();
      paintHeadlamp(lighting, beamSprite, lamp, heading, camera, headlampPath, directStrength);
      if (captureIncident && incident) {
        paintHeadlamp(incident, beamSprite, lamp, heading, camera, headlampPath, exposure, incidentPath);
      }
    }
    paintPeripheralShade(beam, origin, heading, camera, flashlightOn ? directStrength : 0);
    lighting.globalCompositeOperation = 'source-over';
    lighting.drawImage(beam.canvas, 0, 0);
    lighting.globalCompositeOperation = 'lighter';
    lighting.save(); projectLights(lighting, camera);
    lighting.globalAlpha = directStrength;
    for (const light of lights) {
      if (light.reveals) radialLight(lighting, light, pathFor(light, boxes));
    }
    paintFlashes(lighting, flashes, boxes);
    lighting.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(lighting.canvas, 0, 0, camera.width, camera.height);
    if (directStrength > 0 && terrainRelief) {
      const influence = (light: Light) => light.amount /
        (1 + Math.hypot(light.origin.x - origin.x, light.origin.y - origin.y) / light.range * 2);
      const nearby = lights.filter(light => light.amount > .07).sort((a, b) => influence(b) - influence(a)).slice(0, 3);
      for (const light of nearby) terrainRelief(ctx, camera, light, pathFor(light, boxes), directStrength);
      if (flashlightOn) terrainRelief(ctx, camera, {
        origin: lamp, range: balance.beam.range, heading, halfAngle: balance.beam.halfAngle,
        amount: balance.beam.intensity, elevation: 33, color: '248,239,214',
      }, headlampPath, directStrength);
    }
    ctx.globalAlpha *= directStrength;
    if (directStrength && flashes.some(flash => flash.spill)) {
      beam.clearRect(0, 0, beam.canvas.width, beam.canvas.height);
      beam.save(); projectLights(beam, camera);
      beam.globalCompositeOperation = 'lighter';
      paintFlashes(beam, flashes, boxes, 'spill');
      beam.restore();
      ctx.globalCompositeOperation = 'screen'; ctx.drawImage(beam.canvas, 0, 0, camera.width, camera.height);
    }
    if (directStrength && flashes.some(flash => flash.additive)) {
      // Preserve the muzzle's contribution after the 8-bit light map saturates under the headlamp.
      ctx.translate(-camera.x, -camera.y);
      ctx.globalCompositeOperation = 'lighter';
      paintFlashes(ctx, flashes, boxes, 'emission');
    }
    ctx.restore();
    return captureIncident ? incident?.canvas : undefined;
  }

  function coverUnseen(ctx: CanvasRenderingContext2D, origin: Point, camera: Box, boxes: Box[], lights: Light[], pulses: readonly FlashLight[],
    display: Pick<HTMLCanvasElement, 'width' | 'height'>, pixelStep: number, indirect?: IndirectField, lamp?: Headlamp) {
    const viewColumns = Math.ceil(camera.width / cell) + 1, viewRows = Math.ceil(camera.height / cell) + 1;
    const rgbaStride = viewColumns * 4;
    if (current.canvas.width !== viewColumns || current.canvas.height !== viewRows) {
      current.canvas.width = viewColumns;
      current.canvas.height = viewRows;
      fogKey = '';
    }
    const { width: canvasWidth, height: canvasHeight } = display;
    const gridWidth = Math.ceil(canvasWidth / pixelStep), gridHeight = Math.ceil(canvasHeight / pixelStep);
    if (flashMask && (flashMask.canvas.width !== gridWidth || flashMask.canvas.height !== gridHeight)) {
      flashMask = fogWithFlash = unknownWithFlash = undefined;
    }
    const offsetX = Math.floor(camera.x / cell), offsetY = Math.floor(camera.y / cell);
    const x0 = offsetX * cell, y0 = offsetY * cell;
    const nextKey = `${refresh(origin, boxes)}|${offsetX},${offsetY}`;
    const revealPaths = lights.filter(light => light.reveals).map(light => pathFor(light, boxes, 'vision'));
    const lampPath = lamp && headlampSurface(lamp.origin, lamp.heading, boxes);
    const { range, feather, visibleLight, rememberedLight } = balance.sight;
    const memoryLight = .27 * rememberedLight / visibleLight;
    if (nextKey !== fogKey || lampPath !== previousLampPath || revealPaths.length !== previousRevealPaths.length ||
      revealPaths.some((path, i) => path !== previousRevealPaths[i])) {
      current.clearRect(0, 0, viewColumns, viewRows);
      current.save(); current.scale(1 / cell, 1 / cell); current.translate(-x0, -y0);
      current.fillStyle = '#fff'; current.fill(sightPath);
      current.fillStyle = '#f00';
      for (const path of revealPaths) current.fill(path);
      if (lamp && lampPath) {
        const { x, y } = lamp.origin;
        const { range, halfAngle } = balance.beam;
        const glow = current.createRadialGradient(x, y, range * .6, x, y, range);
        glow.addColorStop(0, '#f00'); glow.addColorStop(1, '#f000');
        current.save(); current.clip(lampPath); current.fillStyle = glow;
        current.beginPath(); current.moveTo(x, y);
        current.arc(x, y, range, lamp.heading - halfAngle, lamp.heading + halfAngle);
        current.closePath(); current.fill(); current.restore();
      }
      current.restore();
      sampleVersion++;
      fogKey = nextKey;
      previousLampPath = lampPath;
      previousRevealPaths = revealPaths;
    }
    const dotWidth = camera.width * pixelStep / canvasWidth, dotHeight = camera.height * pixelStep / canvasHeight;
    const maskWidth = gridWidth * dotWidth, maskHeight = gridHeight * dotHeight;
    if (fogRenderer === undefined) fogRenderer = createFogRenderer(known, columns, rows, terrainScale, drawGround) ?? null;
    if (fogRenderer && pulses.length) {
      const w = Math.ceil(camera.width / cell), h = Math.ceil(camera.height / cell);
      if (gpuFlashMask?.canvas.width !== w || gpuFlashMask.canvas.height !== h) gpuFlashMask = surface(w, h);
      paintPulseMask(gpuFlashMask);
    }
    const atlas = fogRenderer?.paint({ rays: current.canvas, version: sampleVersion, cellOrigin: { x: offsetX, y: offsetY },
      observer: origin, camera, display: { x: canvasWidth / pixelStep, y: canvasHeight / pixelStep },
      pulse: pulses.length ? gpuFlashMask?.canvas : undefined, indirect });
    if (atlas) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(atlas, 0, 0, gridWidth, gridHeight, 0, 0, maskWidth, maskHeight);
      ctx.restore();
      if (indirect) return { image: atlas, top: gridHeight, columns: gridWidth, rows: gridHeight,
        width: maskWidth, height: maskHeight, composed: true };
      return;
    }
    if (sampledVersion !== sampleVersion) {
      if (samples.length !== viewColumns * viewRows) {
        samples = new Uint8Array(viewColumns * viewRows);
        runEnds = new Uint32Array(samples.length);
      }
      const rays = current.getImageData(0, 0, viewColumns, viewRows).data;
      hasRememberedGround = false;
      const innerRangeSquared = (range - feather) ** 2;
      for (let y = 0; y < viewRows; y++) {
        const dy = (y + offsetY) * cell + 1 - origin.y;
        const dySquared = dy * dy;
        const row = y * viewColumns;
        for (let x = 0; x < viewColumns; x++) {
          const sample = row + x;
          const index = sample * 4;
          const alpha = index + 3;
          const wx = x + offsetX, wy = y + offsetY;
          if (wx < 0 || wx >= columns || wy < 0 || wy >= rows) {
            samples[sample] = 0;
            continue;
          }
          const worldIndex = wy * columns + wx;
          const dx = wx * cell + 1 - origin.x;
          const threshold = (fogPattern[(wy & 3) * 4 + (wx & 3)] + .5) / 16;
          const center = rays[alpha];
          let visibility = 0;
          if (center) {
            const left = x >= edgeSample ? rays[alpha - edgeSample * 4] : center;
            const right = x < viewColumns - edgeSample ? rays[alpha + edgeSample * 4] : center;
            const top = y >= edgeSample ? rays[alpha - edgeSample * rgbaStride] : center;
            const bottom = y < viewRows - edgeSample ? rays[alpha + edgeSample * rgbaStride] : center;
            const edgeCoverage = (center * 2 + left + right + top + bottom) / (6 * 255);
            const distanceSquared = dx * dx + dySquared;
            const falloff = distanceSquared <= innerRangeSquared ? 1 : (range - Math.sqrt(distanceSquared)) / feather;
            const flare = (center - rays[index + 1]) / 255;
            visibility = Math.max(edgeCoverage * falloff, flare);
          }
          if (visibility > threshold) known[worldIndex] = 1;
          const coverage = Math.round(Math.max(0, Math.min(1, visibility)) * 16);
          const explored = Number(known[worldIndex] !== 0);
          samples[sample] = coverage | explored << 5;
          if (explored && coverage < 16) hasRememberedGround = true;
        }
      }
      sampledVersion = sampleVersion;
      ditherKey = '';
      fogRenderer?.syncCpuHistory();
    }
    const nextDither = `${camera.x},${camera.y},${dotWidth},${dotHeight},${pixelStep},${canvasWidth},${canvasHeight}`;
    if (nextDither !== ditherKey) {
      if (!columnStarts || fog.canvas.width !== gridWidth || fog.canvas.height !== gridHeight || columnStarts.length !== viewColumns + 1) {
        for (const { canvas } of [fog, unknown]) { canvas.width = gridWidth; canvas.height = gridHeight; }
        fogPixels = fog.createImageData(gridWidth, gridHeight);
        unknownPixels = unknown.createImageData(gridWidth, gridHeight);
        fogAlpha = new Uint32Array(fogPixels.data.buffer);
        unknownAlpha = new Uint32Array(unknownPixels.data.buffer);
        columnStarts = new Int32Array(viewColumns + 1);
      }
      if (runVersion !== sampleVersion) {
        // Several display rows can sample the same world row. Find its equal-coverage runs once.
        for (let y = 0; y < viewRows; y++) {
          const row = y * viewColumns;
          for (let end = viewColumns, x = viewColumns - 1; x >= 0; x--) {
            if (x + 1 < viewColumns && samples[row + x] !== samples[row + x + 1]) end = x + 1;
            runEnds[row + x] = end;
          }
        }
        runVersion = sampleVersion;
      }
      // Sample the center of each output block, including any clipped block at the right or bottom edge.
      columnStarts.fill(gridWidth);
      for (let x = gridWidth - 1; x >= 0; x--) {
        const column = Math.floor((camera.x + Math.min(x + .5, (canvasWidth / pixelStep + x) / 2) * dotWidth) / cell) - offsetX;
        columnStarts[column] = x;
      }
      for (let x = viewColumns - 1; x >= 0; x--) columnStarts[x] = Math.min(columnStarts[x], columnStarts[x + 1]);
      for (let y = 0; y < gridHeight; y++) {
        const worldY = camera.y + Math.min(y + .5, (canvasHeight / pixelStep + y) / 2) * dotHeight;
        const row = (Math.floor(worldY / cell) - offsetY) * viewColumns;
        const patternRow = (y & 3) * 4;
        const pixelRow = y * gridWidth;
        for (let x = 0; x < viewColumns;) {
          const sample = row + x;
          const coverage = samples[sample] & 31, explored = samples[sample] & 32;
          const from = columnStarts[x];
          x = runEnds[sample];
          const end = columnStarts[x];
          if (end === from) continue;
          if (coverage === 0 || coverage === 16) {
            const alpha = coverage === 0 ? opaqueBlack : 0;
            fogAlpha.fill(alpha, pixelRow + from, pixelRow + end);
            if (hasRememberedGround) unknownAlpha.fill(explored ? 0 : alpha, pixelRow + from, pixelRow + end);
          } else {
            for (let x = from; x < end; x++) {
              const alpha = coverage <= fogPattern[patternRow + (x & 3)] ? opaqueBlack : 0;
              fogAlpha[pixelRow + x] = alpha;
              if (hasRememberedGround) unknownAlpha[pixelRow + x] = explored ? 0 : alpha;
            }
          }
        }
      }
      fog.putImageData(fogPixels, 0, 0);
      if (hasRememberedGround) unknown.putImageData(unknownPixels, 0, 0);
      ditherKey = nextDither;
    }
    function paintPulseMask(mask: CanvasRenderingContext2D, targetWidth = camera.width, targetHeight = camera.height) {
      mask.clearRect(0, 0, mask.canvas.width, mask.canvas.height);
      mask.save(); mask.scale(mask.canvas.width / targetWidth, mask.canvas.height / targetHeight);
      mask.translate(-camera.x, -camera.y);
      mask.globalCompositeOperation = 'lighter';
      paintFlashes(mask, pulses, boxes, indirect ? 'bounce' : 'surface');
      mask.restore();
    }
    if (pulses.length) {
      flashMask ??= surface(gridWidth, gridHeight);
      paintPulseMask(flashMask, maskWidth, maskHeight);
    }
    function frameMask(unexplored: boolean): FogSlice {
      const mask = { image: unexplored ? unknown.canvas : fog.canvas, top: 0, columns: gridWidth, rows: gridHeight };
      if (!pulses.length || !flashMask) return mask;
      // A pulse only exposes the current frame and never changes the exploration grid.
      const result = unexplored ? unknownWithFlash ??= surface(gridWidth, gridHeight) : fogWithFlash ??= surface(gridWidth, gridHeight);
      result.clearRect(0, 0, gridWidth, gridHeight);
      result.globalCompositeOperation = 'source-over';
      drawMask(result, mask, gridWidth, gridHeight);
      result.globalCompositeOperation = 'destination-out';
      result.drawImage(flashMask.canvas, 0, 0);
      return { ...mask, image: result.canvas, top: 0 };
    }
    const fogImage = frameMask(false);
    ctx.save();
    if (hasRememberedGround) {
      // Use the coarse grid only as a mask. Previously explored surfaces retain the same terrain detail.
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = 'destination-out';
      drawMask(ctx, fogImage, maskWidth, maskHeight);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.globalAlpha = memoryLight;
      drawGround(ctx, camera);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, camera.width, camera.height);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    drawMask(ctx, hasRememberedGround ? frameMask(true) : fogImage, maskWidth, maskHeight);
    ctx.restore();
    if (indirect) return { ...fogImage, width: maskWidth, height: maskHeight };
  }

  function addIndirect(ctx: CanvasRenderingContext2D, camera: Box, radiance: IndirectField, mask: IndirectMask, strength: number) {
    if (mask.composed) {
      ctx.save(); ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = strength;
      drawMask(ctx, mask, mask.width, mask.height);
      ctx.restore();
      return;
    }
    const { columns: gridWidth, rows: gridHeight } = mask;
    if (bounce?.canvas.width !== gridWidth || bounce.canvas.height !== gridHeight) bounce = surface(gridWidth, gridHeight);
    bounce.save();
    bounce.clearRect(0, 0, gridWidth, gridHeight);
    bounce.globalCompositeOperation = 'source-over';
    bounce.imageSmoothingEnabled = true;
    bounce.scale(gridWidth / mask.width, gridHeight / mask.height);
    const { view } = radiance;
    bounce.drawImage(radiance.image, view.x - camera.x, view.y - camera.y, view.width, view.height);
    bounce.resetTransform();
    bounce.globalCompositeOperation = 'destination-out';
    drawMask(bounce, mask, gridWidth, gridHeight);
    bounce.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bounce.canvas, 0, 0, mask.width, mask.height);
    ctx.restore();
  }

  function wasSeen(point: Point) {
    const x = Math.floor(point.x / cell), y = Math.floor(point.y / cell);
    return x >= 0 && x < columns && y >= 0 && y < rows && known[y * columns + x] !== 0;
  }

  return { lightScene, coverUnseen, addIndirect, wasSeen, dispose: () => fogRenderer?.dispose() };
}

export function visibleSurface(origin: Point, point: Point, boxes: Box[], ownBody?: Box, maxRange: number = balance.sight.range) {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  const range = Math.hypot(dx, dy);
  if (range < 1) return true;
  if (range >= maxRange) return false;
  return rayDistance(origin, dx / range, dy / range, range, boxes, 'front', 0, ownBody) >= range - .1;
}

export function flashlightLevel(origin: Point, heading: number, point: Point) {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  const range = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) - heading;
  const spread = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / balance.beam.halfAngle;
  return balance.beam.intensity * Math.max(0, 1 - spread) * Math.max(0, 1 - range / balance.beam.range);
}

export function peripheralLight(origin: Point, heading: number, point: Point, flashlightOn = true) {
  const dx = point.x - origin.x, dy = point.y - origin.y;
  const angle = Math.atan2(dy, dx) - heading;
  const offAxis = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const { range, peripheralFadeStart, peripheralFadeAngle, peripheralDarkness } = balance.sight;
  const angularShade = flashlightOn ? Math.min(1, Math.max(0, (offAxis - balance.beam.halfAngle) / peripheralFadeAngle)) : 1;
  const distanceShade = Math.min(1, Math.max(0, (Math.hypot(dx, dy) / range - peripheralFadeStart) / (1 - peripheralFadeStart)));
  return 1 - angularShade * distanceShade * peripheralDarkness;
}

export function makeBeamSprite() {
  const r = balance.beam.range, size = Math.ceil(r * 2), offset = size / 2;
  const ctx = surface(size, size);
  const spread = balance.beam.halfAngle / Math.PI;
  const cone = ctx.createConicGradient(-balance.beam.halfAngle, offset, offset);
  for (const [fraction, opacity] of [[0, 0], [.13, .22], [.3, .66], [.5, .98], [.7, .66], [.87, .22], [1, 0]]) {
    cone.addColorStop(fraction * spread, `rgba(248,239,214,${opacity * balance.beam.intensity})`);
  }
  cone.addColorStop(1, 'rgba(248,239,214,0)');
  ctx.fillStyle = cone;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'destination-in';
  const falloff = ctx.createRadialGradient(offset, offset, 0, offset, offset, r);
  falloff.addColorStop(0, '#fff'); falloff.addColorStop(.57, '#fffc'); falloff.addColorStop(1, '#fff0');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, size, size);
  return ctx.canvas;
}

function paintHeadlamp(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, origin: Point, heading: number, camera: Box,
  clip: Path2D, exposure: number, wallSurface?: Path2D) {
  ctx.save(); projectLights(ctx, camera); ctx.clip(clip);
  if (wallSurface) ctx.clip(wallSurface);
  drawHeadlampSprite(ctx, sprite, origin, heading, exposure);
  ctx.restore();
}

export function drawHeadlampSprite(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement, origin: Point, heading: number, exposure: number) {
  ctx.save();
  ctx.translate(origin.x, origin.y); ctx.rotate(heading);
  ctx.globalAlpha = exposure;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
  ctx.restore();
}

function paintPeripheralShade(ctx: CanvasRenderingContext2D, origin: Point, heading: number, camera: Box, directionStrength: number) {
  const { range, peripheralFadeStart, peripheralFadeAngle, peripheralDarkness } = balance.sight;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.save(); projectLights(ctx, camera);
  const distance = ctx.createRadialGradient(origin.x, origin.y, range * peripheralFadeStart, origin.x, origin.y, range);
  distance.addColorStop(0, 'rgba(0,0,0,0)');
  distance.addColorStop(1, `rgba(0,0,0,${peripheralDarkness})`);
  ctx.fillStyle = distance; ctx.fillRect(camera.x, camera.y, camera.width, camera.height);
  if (directionStrength > 0) {
    const front = balance.beam.halfAngle / TAU, transition = peripheralFadeAngle / TAU;
    const angle = ctx.createConicGradient(heading - Math.PI, origin.x, origin.y);
    const frontShade = `rgba(0,0,0,${1 - directionStrength})`;
    angle.addColorStop(0, '#000'); angle.addColorStop(.5 - front - transition, '#000');
    angle.addColorStop(.5 - front, frontShade); angle.addColorStop(.5 + front, frontShade);
    angle.addColorStop(.5 + front + transition, '#000'); angle.addColorStop(1, '#000');
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = angle; ctx.fillRect(camera.x, camera.y, camera.width, camera.height);
  }
  ctx.restore();
}

function radialLight(ctx: CanvasRenderingContext2D, light: Light, path: Path2D) {
  const { origin, range, amount, color } = light;
  const gradient = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, range);
  gradient.addColorStop(0, `rgba(${color},${amount})`);
  if (light.reveals) {
    for (const stop of [.12, .25, .45, .68, .84]) {
      gradient.addColorStop(stop, `rgba(${color},${amount * flareFalloff(stop * range, range)})`);
    }
  } else gradient.addColorStop(.42, `rgba(${color},${amount * .71})`);
  gradient.addColorStop(1, `rgba(${color},0)`);
  ctx.save(); ctx.clip(path);
  ctx.fillStyle = gradient;
  if (light.heading === undefined || light.halfAngle === undefined) ctx.fillRect(origin.x - range, origin.y - range, range * 2, range * 2);
  else {
    ctx.globalAlpha *= .42;
    for (const fraction of [1, .76, .49]) {
      const angle = light.halfAngle * fraction;
      ctx.beginPath(); ctx.moveTo(origin.x, origin.y);
      ctx.arc(origin.x, origin.y, range, light.heading - angle, light.heading + angle);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

export function distanceToLight(point: Point, from: Point, to: Point) {
  const x = to.x - from.x, y = to.y - from.y;
  const projection = ((point.x - from.x) * x + (point.y - from.y) * y) / (x * x + y * y || 1);
  const t = Math.max(0, Math.min(1, projection));
  return Math.hypot(point.x - from.x - t * x, point.y - from.y - t * y);
}

export function paintLightFan(ctx: CanvasRenderingContext2D, length: number, radius: number, color: string, amount: number) {
  const gradient = ctx.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, `rgba(${color},${amount * .65})`);
  gradient.addColorStop(.16, `rgba(${color},${amount})`);
  gradient.addColorStop(.56, `rgba(${color},${amount * .52})`);
  gradient.addColorStop(1, `rgba(${color},0)`);
  for (const [widthRatio, opacity] of [[1, .46], [.7, .7], [.39, .95]]) {
    const edge = radius * widthRatio;
    ctx.save(); ctx.globalAlpha *= opacity; ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.moveTo(0, -edge * .18); ctx.quadraticCurveTo(length * .34, -edge * .49, length, -edge);
    ctx.lineTo(length, edge); ctx.quadraticCurveTo(length * .34, edge * .49, 0, edge * .18); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function transientLight(ctx: CanvasRenderingContext2D, light: FlashLight, wide: boolean) {
  const { from, to, color, radius, amount } = light;
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 1) return;
  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  if (light.spread) {
    paintLightFan(ctx, length, radius, color, amount);
  } else {
    const gradient = ctx.createLinearGradient(0, -radius, 0, radius);
    gradient.addColorStop(0, `rgba(${color},0)`);
    if (wide) gradient.addColorStop(.20, `rgba(${color},${amount * .66})`);
    gradient.addColorStop(.5, `rgba(${color},${amount})`);
    if (wide) gradient.addColorStop(.80, `rgba(${color},${amount * .66})`);
    gradient.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = gradient;
    const cap = light.spill ? Math.min(radius, length / 2) : 4;
    ctx.beginPath(); ctx.roundRect(-3, -radius, length + 6, radius * 2, cap); ctx.fill();
  }
  ctx.restore();
}

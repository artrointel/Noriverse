import type { ExpeditionMap } from './expedition-maps.ts';
import type { Point } from './outpost.ts';
import type { Fixture } from './stage-environment.ts';
import { surface } from './visibility.ts';
import { insideTerrain } from './terrain.ts';
import { createTerrainRelief } from './terrain-material.ts';

type Texture = { color: HTMLCanvasElement; normal: HTMLCanvasElement };
type PaintLayer = { ctx: CanvasRenderingContext2D; samples: CanvasPattern[]; normal: boolean };

function swapTileEdges(source: HTMLCanvasElement, horizontal: boolean) {
  const size = source.width;
  const shift = Math.floor(size / 2);
  const seam = surface(size, size);
  seam.drawImage(source, horizontal ? -shift : 0, horizontal ? 0 : -shift);
  seam.drawImage(source, horizontal ? size - shift : 0, horizontal ? 0 : size - shift);
  const mask = seam.createLinearGradient(0, 0, horizontal ? size : 0, horizontal ? 0 : size);
  mask.addColorStop(0, '#fff');
  mask.addColorStop(.19, '#ffffff00');
  mask.addColorStop(.81, '#ffffff00');
  mask.addColorStop(1, '#fff');
  seam.globalCompositeOperation = 'destination-in';
  seam.fillStyle = mask;
  seam.fillRect(0, 0, size, size);
  return seam.canvas;
}

function sampleTexture(atlas: HTMLImageElement, index: number): Texture {
  const cell = Math.floor(Math.min(atlas.naturalWidth, atlas.naturalHeight) / 2);
  const inset = Math.max(2, Math.round(cell * .018));
  const size = cell - inset * 2;
  const color = surface(size, size, true);
  color.drawImage(atlas, index % 2 * cell + inset, Math.floor(index / 2) * cell + inset, size, size, 0, 0, size, size);
  for (const horizontal of [true, false]) {
    const seam = swapTileEdges(color.canvas, horizontal);
    color.drawImage(seam, 0, 0);
    seam.width = 0;
  }

  const normal = surface(size, size);
  const rgb = color.getImageData(0, 0, size, size).data;
  const height = new Uint8Array(size * size);
  for (let i = 0; i < height.length; i++) height[i] = (rgb[i * 4] * 77 + rgb[i * 4 + 1] * 150 + rgb[i * 4 + 2] * 29) >> 8;
  const pixels = normal.createImageData(size, size);
  for (let y = 0, i = 0; y < size; y++) {
    const before = ((y + size - 1) % size) * size, after = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++, i++) {
      const dx = (height[y * size + (x + size - 1) % size] - height[y * size + (x + 1) % size]) * .009;
      const dy = (height[before + x] - height[after + x]) * .009;
      const z = 1 / Math.hypot(1, dx, dy);
      pixels.data[i * 4] = 128 + dx * 127 * z;
      pixels.data[i * 4 + 1] = 128 + dy * 127 * z;
      pixels.data[i * 4 + 2] = z * 255;
      pixels.data[i * 4 + 3] = 255;
    }
  }
  normal.putImageData(pixels, 0, 0);
  return { color: color.canvas, normal: normal.canvas };
}

function line(ctx: CanvasRenderingContext2D, points: readonly Point[], close = false) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  if (close) ctx.closePath();
}

function stripe(ctx: CanvasRenderingContext2D, points: readonly Point[], width: number, color: string | CanvasPattern, close = false) {
  line(ctx, points, close);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function disk(ctx: CanvasRenderingContext2D, p: Point, radius: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
}

function drawTerrainSprite(ctx: CanvasRenderingContext2D, atlas: HTMLImageElement, cell: number, p: Point, maxSize: number) {
  const width = Math.floor(atlas.naturalWidth / 2), height = Math.floor(atlas.naturalHeight / 2);
  const scale = Math.min(1, maxSize / Math.max(width, height));
  const w = Math.round(width * scale), h = Math.round(height * scale);
  ctx.drawImage(atlas, cell % 2 * width, Math.floor(cell / 2) * height, width, height, p.x - w / 2, p.y - h / 2, w, h);
}

function drawDecking(layer: PaintLayer, stage: ExpeditionMap) {
  const { ctx, samples, normal } = layer;
  const { scenery, world } = stage;
  const { theme } = scenery;
  ctx.fillStyle = samples[0];
  ctx.fillRect(0, 0, world.width, world.height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!normal) {
    const gradient = ctx.createLinearGradient(world.width * .17, world.height, world.width * .86, 0);
    gradient.addColorStop(0, '#060d1b50');
    gradient.addColorStop(.46, theme.tint + '3c');
    gradient.addColorStop(.76, theme.tint + '11');
    gradient.addColorStop(1, '#030b1969');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, world.width, world.height);
  }
  for (const { route, width } of scenery.guides) {
    if (!normal) stripe(ctx, route, width * 2 + 11, '#10192393');
    stripe(ctx, route, width * 2 + 3, samples[1]);
    if (normal) continue;
    stripe(ctx, route, 1, theme.markings + '48');
    ctx.setLineDash([9, 23]);
    stripe(ctx, route, 1.8, theme.markings + '88');
    ctx.setLineDash([]);
  }
  for (const sector of scenery.sectors) {
    ctx.beginPath();
    ctx.roundRect(sector.x, sector.y, sector.width, sector.height, 26);
    ctx.fillStyle = samples[1]; ctx.fill();
    if (!normal) {
      ctx.fillStyle = sector.color + '60'; ctx.fill();
      ctx.strokeStyle = sector.color; ctx.lineWidth = 2; ctx.stroke();
    }
  }
  for (const pad of scenery.pads) {
    disk(ctx, pad, pad.radius);
    ctx.fillStyle = samples[1]; ctx.fill();
    if (normal) continue;
    ctx.strokeStyle = '#172835'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = theme.edge + '72'; ctx.lineWidth = 2.5; ctx.stroke();
    disk(ctx, pad, pad.radius - 14);
    ctx.strokeStyle = theme.markings + 'be'; ctx.lineWidth = 2.8;
    ctx.setLineDash(pad.role === 'station' ? [3, 12] : [14, 13]); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4, x = Math.cos(angle), y = Math.sin(angle);
      stripe(ctx, [{ x: pad.x + x * (pad.radius - 20), y: pad.y + y * (pad.radius - 20) },
        { x: pad.x + x * (pad.radius - 27), y: pad.y + y * (pad.radius - 27) }], 3, theme.markings + '8c');
    }
  }
}

function drawWallFaces(ctx: CanvasRenderingContext2D, contour: Point[], metal: boolean, theme: ExpeditionMap['scenery']['theme']) {
  const signedArea = contour.reduce((sum, a, i) => {
    const b = contour[(i + 1) % contour.length];
    return sum + a.x * b.y - a.y * b.x;
  }, 0);
  for (const [index, a] of contour.entries()) {
    const b = contour[(index + 1) % contour.length];
    const span = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / span, dy = (b.y - a.y) / span;
    const side = Math.sign(signedArea);
    const nx = -dy * side, ny = dx * side;
    const depth = (metal ? 9 : 15) + Math.max(0, -ny) * (metal ? 16 : 28);
    const inset = { x: nx * depth, y: ny * depth };
    const shadow = ctx.createLinearGradient(a.x, a.y, a.x + inset.x, a.y + inset.y);
    shadow.addColorStop(0, '#030814db');
    shadow.addColorStop(.19, theme.wall + 'b8');
    shadow.addColorStop(.83, theme.wall + '03');
    shadow.addColorStop(1, theme.edge + 'b3');
    line(ctx, [a, b, { x: b.x + inset.x, y: b.y + inset.y }, { x: a.x + inset.x, y: a.y + inset.y }], true);
    ctx.fillStyle = shadow;
    ctx.fill();
    const divisions = Math.max(1, Math.floor(span / (metal ? 30 : 37)));
    for (let n = 1; n < divisions; n++) {
      const t = n / divisions;
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const reach = depth * (metal ? .71 : .27 + (n % 4) * .12);
      stripe(ctx, [{ x: x + nx * 3, y: y + ny * 3 }, { x: x + nx * reach, y: y + ny * reach }],
        metal ? 2 : 1.2, theme.edge + (metal ? '44' : '27'));
    }
  }
  stripe(ctx, contour, 2.5, theme.edge + 'a6', true);
}

type StageArt = { roofs: HTMLImageElement; landmarks: HTMLImageElement; lamps: HTMLImageElement };

function drawSolidFootprints(layer: PaintLayer, stage: ExpeditionMap, art: StageArt) {
  const { ctx, samples, normal } = layer;
  const { theme, roofs } = stage.scenery;
  if (!normal) for (const contour of stage.terrainSurfaces) {
    stripe(ctx, contour, 19, '#030b1880', true);
    stripe(ctx, contour, 8, '#030b18a8', true);
  }
  for (const contour of stage.terrainSurfaces) {
    const metal = stage.id === '1-4' || (contour.length === 4 &&
      contour.every((point, index) => point.x === contour[(index + 1) % 4].x || point.y === contour[(index + 1) % 4].y));
    ctx.save();
    line(ctx, contour, true);
    ctx.clip();
    ctx.fillStyle = samples[2];
    ctx.fillRect(0, 0, stage.world.width, stage.world.height);
    stripe(ctx, contour, metal ? 40 : 70, samples[3], true);
    if (!normal) {
      for (const roof of roofs) if (insideTerrain(roof, [contour])) {
        drawTerrainSprite(ctx, roof.landmark ? art.landmarks : art.roofs, roof.cell, roof, roof.size);
      }
      drawWallFaces(ctx, contour, metal, theme);
    }
    ctx.restore();
  }
}

export function drawLampGlow(ctx: CanvasRenderingContext2D, fixture: Fixture, power: number) {
  if (power <= 0) return;
  const { x, y } = fixture.point;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const glow = ctx.createRadialGradient(x, y, 0, x, y, 8);
  glow.addColorStop(0, 'rgba(' + fixture.color + ',' + Math.min(.95, power * 2.65) + ')');
  glow.addColorStop(.28, 'rgba(' + fixture.color + ',' + power + ')');
  glow.addColorStop(1, 'rgba(' + fixture.color + ',0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 8, y - 8, 16, 16);
  ctx.restore();
}

export function buildStageTerrain(stage: ExpeditionMap, materials: HTMLImageElement, art: StageArt) {
  const { width, height } = stage.world;
  const color = surface(width, height);
  const normal = surface(width, height, true);
  const textures = [0, 1, 2, 3].map(index => sampleTexture(materials, index));
  for (const [ctx, key] of [[color, 'color'], [normal, 'normal']] as const) {
    const layer = { ctx, normal: key === 'normal', samples: textures.map(texture => ctx.createPattern(texture[key], 'repeat')!) };
    drawDecking(layer, stage);
    drawSolidFootprints(layer, stage, art);
  }
  for (const fixture of stage.scenery.fixtures) drawTerrainSprite(color, art.lamps, fixture.cell, fixture.point, 31);
  const paintRelief = createTerrainRelief(normal.getImageData(0, 0, width, height), 1);
  normal.canvas.width = 0;
  for (const texture of textures) {
    texture.color.width = 0;
    texture.normal.width = 0;
  }
  return { color: color.canvas, paintRelief };
}

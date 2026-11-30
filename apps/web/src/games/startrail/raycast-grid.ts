import type { Box } from './outpost.ts';

const cell = 96;
const maxCachedRegions = 256;
const staticGrids = new WeakMap<readonly Box[], ReturnType<typeof buildGrid>>();
const blockerGroups = new WeakMap<readonly Box[], { walls: readonly Box[]; grid: ReturnType<typeof buildGrid>; moving: readonly Box[] }>();
const empty: readonly Box[] = [];

function buildGrid(boxes: readonly Box[]) {
  const cellAt = (value: number) => Math.floor(value / cell);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const box of boxes) {
    minX = Math.min(minX, cellAt(box.x)); maxX = Math.max(maxX, cellAt(box.x + box.width));
    minY = Math.min(minY, cellAt(box.y)); maxY = Math.max(maxY, cellAt(box.y + box.height));
  }
  const columns = maxX - minX + 1, rows = maxY - minY + 1;
  const cells: number[][] = Array.from({ length: columns * rows }, () => []);
  for (const [index, box] of boxes.entries()) {
    const left = cellAt(box.x) - minX, right = cellAt(box.x + box.width) - minX;
    const top = cellAt(box.y) - minY, bottom = cellAt(box.y + box.height) - minY;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) cells[y * columns + x].push(index);
    }
  }
  const cache = new Map<number, Box[]>();
  return (x1: number, y1: number, x2: number, y2: number, padding: number): readonly Box[] => {
    const left = Math.max(0, cellAt(Math.min(x1, x2) - padding) - minX);
    const top = Math.max(0, cellAt(Math.min(y1, y2) - padding) - minY);
    const right = Math.min(columns - 1, cellAt(Math.max(x1, x2) + padding) - minX);
    const bottom = Math.min(rows - 1, cellAt(Math.max(y1, y2) + padding) - minY);
    if (right < left || bottom < top) return empty;
    const key = ((top * rows + bottom) * columns + left) * columns + right;
    let candidates = cache.get(key);
    if (candidates) return candidates;
    const indices = new Set<number>();
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        for (const index of cells[y * columns + x]) indices.add(index);
      }
    }
    // Deterministic ordering preserves the front/back result when two surfaces meet a ray at the same distance.
    candidates = Array.from(indices).sort((a, b) => a - b).map(index => boxes[index]);
    if (cache.size >= maxCachedRegions) cache.delete(cache.keys().next().value!);
    cache.set(key, candidates);
    return candidates;
  };
}

export function combineBlockers(walls: readonly Box[], moving: readonly Box[]) {
  const combined = [...walls, ...moving];
  if (walls.length === 0) return combined;
  blockerGroups.set(combined, { walls, grid: staticGrid(walls), moving });
  return combined;
}

function staticGrid(walls: readonly Box[]) {
  let grid = staticGrids.get(walls);
  if (!grid) { grid = buildGrid(walls); staticGrids.set(walls, grid); }
  return grid;
}

export function indexBlockers<T extends readonly Box[]>(walls: T): T {
  if (walls.length && !blockerGroups.has(walls)) blockerGroups.set(walls, { walls, grid: staticGrid(walls), moving: empty });
  return walls;
}

export function rayBlockerGroup(blockers: readonly Box[]) {
  return blockerGroups.get(blockers);
}

export function sameBlockers(a: readonly Box[], b: readonly Box[]) {
  return a === b || a.length === b.length && a.every((box, i) => {
    const next = b[i];
    return box === next || box.x === next.x && box.y === next.y && box.width === next.width &&
      box.height === next.height && box.polygon === next.polygon;
  });
}

export function blockersInRect(blockers: readonly Box[], area: Box): readonly Box[] {
  const group = blockerGroups.get(blockers);
  if (!group) return blockers;
  const right = area.x + area.width, bottom = area.y + area.height;
  const walls = group.grid(area.x, area.y, right, bottom, 0);
  const movers = group.moving.filter(box => box.x <= right && box.y <= bottom &&
    box.x + box.width >= area.x && box.y + box.height >= area.y);
  return movers.length ? [...walls, ...movers] : walls;
}

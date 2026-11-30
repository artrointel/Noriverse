import type { Box, Point } from './outpost.ts';

const angleBins = 64;
const radiansToBin = angleBins / (Math.PI * 2);

export function visibilityRayBins(origin: Point, boxes: readonly Box[]) {
  const bins: Box[][] = Array.from({ length: angleBins }, () => []);
  for (const box of boxes) {
    // The circle enclosing the bounds covers every ray that could enter the box or its polygon.
    const halfWidth = box.width / 2, halfHeight = box.height / 2;
    const dx = box.x + halfWidth - origin.x, dy = box.y + halfHeight - origin.y;
    const radius = Math.hypot(halfWidth, halfHeight), distance = Math.hypot(dx, dy);
    if (distance <= radius) {
      for (const bin of bins) bin.push(box);
      continue;
    }
    const angle = Math.atan2(dy, dx);
    const spread = Math.asin(radius / distance) + 1e-8;
    const first = Math.floor((angle - spread) * radiansToBin);
    const last = Math.floor((angle + spread) * radiansToBin);
    for (let index = first; index <= last; index++) bins[index & (angleBins - 1)].push(box);
  }
  return (angle: number) => bins[Math.floor(angle * radiansToBin) & (angleBins - 1)];
}

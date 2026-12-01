import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const commit = '5294518ce7c72e48b6100a744596e0acf57f2826';
if (process.argv.length !== 3) throw new Error('Usage: node scripts/build-startrail-effects.mjs <pixelfx checkout>');
const upstream = resolve(process.argv[2]);
const revision = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (revision !== commit) throw new Error(`Check out PixelFX ${commit} before baking.`);
const load = path => import(pathToFileURL(resolve(upstream, path)).href);
const { createFrame, clearFrame, createFx, composite, hex } = await load('src/core/index.js');
const { encodePNG } = await load('tools/lib/png.mjs');
const assets = fileURLToPath(new URL('../apps/web/src/assets/startrail/', import.meta.url));

const sources = {
  pistol: ['projectiles/muzzle-pistol', 3, .063, { height: 0, light: .32 }],
  rifle: ['projectiles/muzzle-smg', 3, .063, { height: 0, light: .28 }],
  shotgun: ['projectiles/muzzle-shotgun', 4, .09, { height: 0, light: .34 }],
  energy: ['impacts/hit-spark', 6, .2, { palette: ['#325eae', '#54c2ff', '#a8f6ff', '#f4ffff'] }],
  impact: ['impacts/bullet-impact', 8, .38],
  ricochet: ['impacts/ricochet', 7, .32],
  knife: ['melee/sword-slash', 10, .35, { palette: ['#50766c', '#acd9bb', '#fff9d9'] }],
  axe: ['melee/heavy-cleave', 10, .36, {}, .19],
  saber: ['melee/sword-slash', 10, .35, { palette: ['#1855a6', '#3cbbea', '#8defff', '#f4ffff'] }],
  flames: ['fire/flamethrower', 16, 1.6, { reach: 112, light: .24 }],
  blast: ['explosions/grenade', 12, .83, {}, 1.62],
  slam: ['impacts/ground-slam', 10, .6],
  trap: ['ice/ice-crystal', 9, 3],
  heal: ['holy/heal-aoe', 12, 1.38, { palette: ['#235b52', '#4fbd93', '#84edbb', '#d7ffe3'], light: .28 }, .25],
  frozen: ['ice/frost-nova', 12, .9, { light: .36 }, .4],
  burning: ['fire/fire-ring', 12, .82, { light: .25 }],
  poisoned: ['nature/poison-cloud', 12, undefined, { palette: ['#281831', '#5d377c', '#b571d0', '#edb7ff'], light: .26 }],
  shocked: ['lightning/zap-hit', 10, .65, { light: .30 }],
  ready: ['pickups/collect-burst', 10, .55, { light: .32 }],
};

const paint = (size, origin, draw) => ({ meta: { size, origin }, draw });
const cycle = (size, origin, duration, draw) => ({ meta: { size, origin, duration, loop: true }, draw });
const beams = {
  tracer: ['#ffd492', '#fff7d9', true],
  pulse: ['#44cafd', '#d8fbff', false],
  enemy: ['#fc916e', '#ffe0ac', true],
  alert: ['#ff345e', '#fff0cf', false],
  sight: ['#e84968', '#ffb995', false],
  medic: ['#54ffb6', '#e2fff7', false],
  chill: ['#68aaff', '#e1fbff', false],
  warning: ['#fb734f', '#ffc58d', false],
};
const brush = Object.fromEntries(Object.entries(beams).map(([key, [outer, inner, tail]]) => [key,
  paint([48, 12], [0, 6], p => {
    const halo = hex(outer), core = hex(inner);
    for (let x = 0; x < 48; x++) {
      const alpha = tail ? (x / 47) ** 1.45 : 1;
      for (let y = -4; y < 4; y++) {
        const strength = Math.abs(y + .5);
        p.blend(x, y, strength < 1 ? core : halo, alpha * (strength < 1 ? .92 : strength < 2 ? .48 : .14));
      }
    }
  })]));

function marker(color, dashed = false, fill = 0) {
  return paint([134, 134], [67, 67], p => {
    if (fill) p.disc(0, 0, 63, hex(color), fill);
    p.glowRing(0, 0, 63, 3, hex(color), .28);
    if (dashed) {
      for (let i = 0; i < 32; i++) p.arc(0, 0, 63, 1.2, i * Math.PI / 16, (i + .55) * Math.PI / 16, hex(color), .85);
    } else p.ring(0, 0, 63, 1.2, hex(color), .85);
  });
}

Object.assign(brush, {
  range: marker('#ffc68b', true),
  hostileRange: marker('#ff8868', true),
  hostileFill: marker('#ff8868', false, .23),
  lifeZone: marker('#8cffab', false, .13),
  lift: marker('#a5ffe0'),
  selected: marker('#ffe27c'),
  casing: paint([6, 4], [2, 2], p => {
    p.rect(-1, -1, 4, 2, hex('#a86e42'));
    p.rect(-1, -1, 3, 1, hex('#f5cf88'));
    p.px(2, 0, hex('#694835'));
  }),
  metal: paint([5, 4], [2, 2], p => {
    p.rect(-1, -1, 3, 2, hex('#a99a89'));
    p.rect(-1, -1, 2, 1, hex('#e5d3b6'));
  }),
  blockedPoison: paint([14, 14], [7, 7], p => {
    p.poly([[0, -6], [5, 0], [5, 3], [3, 5], [-3, 5], [-5, 3], [-5, 0]], hex('#d8a3f8'));
    p.px(-2, 1, hex('#302245')); p.px(2, 1, hex('#302245'));
  }),
  blockedShock: paint([14, 14], [7, 7], p =>
    p.poly([[1, -6], [-4, 1], [-1, 1], [-2, 6], [5, -2], [1, -2]], hex('#b6c2ff'))),
  blockedStun: paint([14, 14], [7, 7], p =>
    p.poly([[0, -6], [2, -2], [6, -2], [3, 1], [4, 5], [0, 3], [-4, 5], [-3, 1], [-6, -2], [-2, -2]], hex('#ffde7e'))),
  danger: paint([180, 106], [90, 53], p => {
    const red = hex('#de233e');
    for (let y = -53; y < 53; y++) for (let x = -90; x < 90; x++) {
      const d = Math.hypot((x + .5) / 87, (y + .5) / 50);
      p.blend(x, y, red, Math.min(1, Math.max(0, (d - .26) * 1.14)) ** 1.85);
    }
  }),
  fade: paint([1, 1], [0, 0], p => p.px(0, 0, hex('#020409'))),
});

function glowPoint(color, highlight, radius, spokes) {
  return cycle([radius * 2 + 4, radius * 2 + 4], [radius + 2, radius + 2], 1.2, (p, t) => {
    const wave = (1 + Math.cos(t / 1.2 * Math.PI * 2)) * .5;
    p.glow(0, 0, radius, hex(color), .29 + wave * .37);
    p.disc(0, 0, 1 + wave, hex(highlight), .8);
    if (spokes) {
      p.line(-3 - wave * 3, 0, 3 + wave * 3, 0, hex(highlight), .43 + wave * .35);
      p.line(0, -3 - wave * 3, 0, 3 + wave * 3, hex(highlight), .43 + wave * .35);
    }
  });
}

function projectile(ramp, radius, components = false) {
  const [shade, mid, highlight] = ramp.map(hex);
  return cycle([42, 42], [21, 21], 1, (p, t) => {
    p.glow(0, 0, radius + 6, mid, .27);
    p.circle(0, 0, radius, shade);
    p.circle(-.8, -1.1, radius - 1.5, mid);
    p.disc(-radius * .32, -radius * .34, radius * .43, highlight, .84);
    if (components) for (let index = 0; index < 4; index++) {
      const angle = (t + index / 4) * Math.PI * 2;
      p.glow(Math.cos(angle) * (radius + 3), Math.sin(angle) * radius * .75, 2, highlight, .8);
    }
  });
}

const loops = {
  flare: glowPoint('#c1eb82', '#f0ffe0', 14, true),
  beacon: glowPoint('#70eadd', '#cdfff7', 9, false),
  warmLamp: glowPoint('#ffc98e', '#fff0bc', 9, false),
  coldLamp: glowPoint('#8cdbff', '#def7ff', 9, false),
  iceOrb: projectile(['#3668a1', '#64bfdc', '#e2ffff'], 12, true),
  bounce: projectile(['#9d5072', '#ed8da7', '#ffe0a5'], 10),
  grenade: projectile(['#5f5644', '#b4a479', '#f2dfa4'], 10),
  stunned: cycle([58, 25], [29, 16], 1.2, (p, t) => {
    for (let index = 0; index < 3; index++) {
      const angle = (t / 1.2 + index / 3) * Math.PI * 2;
      const x = Math.cos(angle) * 16, y = Math.sin(angle) * 4;
      p.glow(x, y, 6, hex('#ffba58'), .26);
      p.poly(Array.from({ length: 8 }, (_, vertex) => {
        const heading = vertex * Math.PI / 4, r = vertex % 2 ? 1.7 : 4.2;
        return [x + Math.cos(heading) * r, y + Math.sin(heading) * r];
      }), hex('#ffdf8c'), .8 + .2 * Math.cos(angle));
    }
  }),
};

const sheetWidth = 1024;
const manifest = { pixelfxCommit: commit, effects: {} };
const groups = { combat: [], ambient: [] };

function bake(name, module, count, duration, options, shelf, keepBounds = false, start = 0) {
  const pad = 5;
  const [width, height] = module.meta.size.map(value => value + pad * 2);
  const [ox, oy] = module.meta.origin;
  const frame = createFrame(width, height, -pad, -pad);
  const effect = createFx(module, { x: ox, y: oy, ...options });
  if (start) effect.update(start);
  const seconds = duration ?? module.meta.duration ?? 1;
  const frames = [];
  for (let index = 0; index < count; index++) {
    if (index) effect.update(seconds / count);
    clearFrame(frame);
    effect.draw(frame);
    const rgba = composite(frame, new Uint8Array(width * height * 4));
    let left = width, top = height, right = 0, bottom = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] < 4) continue;
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + 1); bottom = Math.max(bottom, y + 1);
    }
    if (right === 0) { frames.push(null); continue; }
    if (keepBounds) [left, top, right, bottom] = [pad, pad, width - pad, height - pad];
    const cell = [0, 0, right - left, bottom - top, left - ox - pad, top - oy - pad];
    groups[shelf].push({ cell, rgba, left, top, stride: width * 4 });
    frames.push(cell);
  }
  if (!frames.some(Boolean)) throw new Error(`${name} rendered empty`);
  manifest.effects[name] = { sheet: shelf, seconds, loop: !!module.meta.loop, frames };
}

const ambient = new Set(['heal', 'frozen', 'burning', 'poisoned', 'shocked', 'ready']);
for (const [name, [path, count, duration, options, start]] of Object.entries(sources)) {
  bake(name, await load(`src/fx/${path}.js`), count, duration, options, ambient.has(name) ? 'ambient' : 'combat', false, start);
}
for (const [name, module] of Object.entries(loops)) bake(name, module, 12, undefined, {}, 'ambient');
for (const [name, module] of Object.entries(brush)) bake(name, module, 1, 1, {}, 'ambient', name in beams);

for (const [name, parts] of Object.entries(groups)) {
  parts.sort((a, b) => b.cell[3] - a.cell[3]);
  let x = 1, y = 1, height = 0;
  for (const { cell } of parts) {
    if (x + cell[2] + 1 > sheetWidth) { x = 1; y += height + 2; height = 0; }
    cell[0] = x; cell[1] = y;
    x += cell[2] + 2;
    height = Math.max(height, cell[3]);
  }
  const rows = y + height + 1;
  const atlas = Buffer.alloc(sheetWidth * rows * 4);
  for (const { cell: [x, y, width, height], rgba, left, top, stride } of parts) {
    for (let row = 0; row < height; row++) {
      const start = (row + top) * stride + left * 4;
      atlas.set(rgba.subarray(start, start + width * 4), ((y + row) * sheetWidth + x) * 4);
    }
  }
  writeFileSync(resolve(assets, `pixelfx-${name}.png`), encodePNG(sheetWidth, rows, atlas));
  console.log(`${name}: ${parts.length} frames, ${sheetWidth}x${rows}`);
}
writeFileSync(resolve(assets, 'pixelfx-effects.json'), JSON.stringify(manifest) + '\n');

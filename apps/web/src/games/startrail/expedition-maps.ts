import { blockerClearance, tileSize } from './outpost.ts';
import type { Box, EnemyKind, Point } from './outpost.ts';
import type { Weapon } from './gear.ts';
import { insideTerrain, obstaclePieces } from './terrain.ts';
import { stageScenery } from './stage-environment.ts';

export type StageId = '1-1' | '1-2' | '1-3' | '1-4';
export type TerrainPatch = Box & { theme: 'greenhouse' | 'salvage' | 'observation' };
export type StageStation = Point & { kind: 'antenna' | TerrainPatch['theme']; name: string; nameEn: string; required: boolean; bounds: Box };
type Patrol = Point & { kind: EnemyKind };
type GridPoint = readonly [number, number];
type Footprint = readonly GridPoint[];
type WallEdge = { from: Point; to: Point; face: Point };
type Foundation = {
  id: StageId; title: string; titleEn: string; dimensions: GridPoint;
  start: GridPoint; exit: GridPoint; objective: GridPoint; gate: readonly [number, number, number, number];
  buildings: readonly Footprint[]; patrols: readonly [number, number, EnemyKind][];
  caches: readonly GridPoint[];
};

const rectangle = (x: number, y: number, w: number, h: number): Footprint =>
  [[x, y], [x, y + h], [x + w, y + h], [x + w, y]];

// The design grid defines playable footprints and the visible ground contact edge.
function authoredMap<Id extends StageId>(data: Foundation & { id: Id }) {
  const [columns, rows] = data.dimensions;
  const world = { width: columns * tileSize, height: rows * tileSize };
  const xScale = world.width / 480, yScale = world.height / 320;
  const point = ([x, y]: GridPoint): Point => ({ x: x * xScale, y: y * yScale });
  const box = ([x, y, w, h]: Foundation['gate']): Box => ({ ...point([x, y]), width: w * xScale, height: h * yScale });
  const gate = box(data.gate);
  const gateCenter = { x: gate.x + gate.width / 2, y: gate.y + gate.height / 2 };
  const landing = point(data.start), lift = point(data.exit), relay = point(data.objective);
  const relayBody = { x: relay.x - 15, y: relay.y - 15, width: 30, height: 26 };
  const relayAccess = { x: relay.x, y: relay.y + 26 };
  const perimeter = rectangle(4, 4, 472, 312).map(point);
  const skirts = [rectangle(0, 0, 480, 4), rectangle(0, 316, 480, 4), rectangle(0, 4, 4, 312), rectangle(476, 4, 4, 312)];
  const footprintPoints = data.buildings.map(shape => shape.map(point));
  const polygons = [...skirts.map(shape => shape.map(point)), ...footprintPoints];
  const structures = polygons.flatMap(obstaclePieces);
  const terrainOutlines = [perimeter, ...footprintPoints];
  const walkable = (p: Point) => insideTerrain(p, [perimeter]) &&
    !structures.some(shape => blockerClearance(p, shape) < .001);
  const scenery = stageScenery(data.id, point, p => walkable(p) &&
    structures.every(shape => blockerClearance(p, shape) >= 12) &&
    blockerClearance(p, relayBody) >= 16 && blockerClearance(p, gate) >= 14);
  const floor = Array.from({ length: rows }, (_, y) => Array.from({ length: columns }, (_, x) =>
    walkable({ x: (x + .5) * tileSize, y: (y + .5) * tileSize })));
  const mapWallEdges: WallEdge[] = polygons.flatMap(vertices => vertices.flatMap((from, index) => {
    const end = vertices[(index + 1) % vertices.length];
    const length = Math.hypot(end.x - from.x, end.y - from.y);
    const segments = Math.max(1, Math.ceil(length / 13));
    const at = (t: number) => ({ x: from.x + (end.x - from.x) * t, y: from.y + (end.y - from.y) * t });
    return Array.from({ length: segments }, (_, i) => {
      const face = at((i + .5) / segments);
      face.x += (end.y - from.y) / length * 4;
      face.y -= (end.x - from.x) / length * 4;
      return { from: at(i / segments), to: at((i + 1) / segments), face };
    });
  }));
  const station = (coords: GridPoint, kind: StageStation['kind'], name: string, nameEn: string, required = true): StageStation => {
    const p = point(coords);
    return { ...p, kind, name, nameEn, required, bounds: { x: p.x - 12, y: p.y - 12, width: 24, height: 20 } };
  };
  const drop = (coords: GridPoint, weapon: Weapon) => ({ ...point(coords), weapon });
  const patrols: Patrol[] = data.patrols.map(([x, y, kind]) => ({ ...point([x, y]), kind }));
  return { id: data.id, title: data.title, titleEn: data.titleEn, world, floor, terrainOutlines, terrainSurfaces: polygons, scenery, mapWallEdges,
    walkable, obstacles: [...structures, relayBody], landing, lift, relay, relayAccess, relayBody, gate, gateCenter,
    crates: [] as Point[], crystals: [] as Point[], caches: data.caches.map(point), patrols,
    weaponPickups: [] as (Point & { weapon: Weapon })[], point, box, station, drop };
}

export function requiredStationsRemaining(stations: readonly StageStation[], completed: ReadonlySet<StageStation>) {
  return stations.filter(station => station.required && !completed.has(station)).length;
}

const surface = authoredMap({
  id: '1-1', title: '지표 중계소', titleEn: 'Surface relay', dimensions: [44, 35],
  start: [66, 244], exit: [451, 113], objective: [226, 149], gate: [426, 130, 48, 7],
  buildings: [
    [[5, 8], [95, 5], [113, 43], [87, 79], [37, 101], [4, 107]],
    [[205, 8], [336, 5], [319, 44], [268, 62], [221, 53]],
    [[352, 5], [475, 4], [475, 66], [448, 70], [425, 102], [398, 96], [404, 49]],
    [[4, 125], [38, 135], [55, 170], [26, 198], [4, 195]],
    [[4, 280], [49, 288], [83, 282], [111, 268], [129, 291], [121, 316], [4, 316]],
    [[282, 311], [312, 280], [359, 251], [403, 248], [454, 224], [476, 228], [476, 316]],
    [[198, 109], [216, 92], [245, 95], [258, 119], [253, 140], [201, 140]], rectangle(149, 142, 26, 24), rectangle(264, 182, 43, 22), rectangle(309, 106, 23, 20),
    rectangle(428, 75, 11, 57), rectangle(463, 76, 13, 55), rectangle(436, 70, 36, 16),
  ],
  patrols: [[139, 203, 'mite'], [163, 91, 'starTick'], [121, 76, 'scout'], [89, 174, 'spore'],
    [192, 214, 'coralHopper'], [223, 226, 'grub'], [294, 149, 'boar'], [318, 70, 'sentinel'],
    [342, 129, 'rimeSkitter'], [347, 202, 'mite'], [393, 149, 'scout'], [401, 192, 'boar']],
  caches: [[90, 136], [204, 170], [360, 125], [324, 239]],
});
export const outpostStage = { ...surface,
  crates: [[130, 211], [276, 150], [354, 184]].map(([x, y]) => surface.point([x, y])),
  crystals: [[104, 126], [124, 112]].map(([x, y]) => surface.point([x, y])),
  weaponPickups: [surface.drop([100, 227], 'eagle'), surface.drop([109, 248], 'medical'),
    surface.drop([302, 155], 'shotgun')] };

const ice = authoredMap({
  id: '1-2', title: '얼음 아래 관측소', titleEn: 'Observatory beneath the ice', dimensions: [51, 38],
  start: [45, 234], exit: [454, 100], objective: [351, 138], gate: [435, 138, 38, 8],
  buildings: [
    [[4, 4], [187, 4], [157, 41], [112, 46], [86, 63], [41, 56], [4, 75]],
    [[105, 114], [119, 76], [145, 66], [177, 83], [167, 109], [144, 127], [115, 132]],
    [[4, 111], [23, 117], [39, 162], [28, 183], [4, 188]],
    [[88, 216], [116, 191], [155, 180], [199, 171], [223, 185], [233, 209], [214, 225], [163, 225], [131, 241], [96, 241]],
    [[4, 259], [47, 250], [75, 265], [82, 294], [137, 302], [155, 316], [4, 316]],
    [[176, 316], [210, 281], [276, 273], [310, 289], [320, 316]],
    [[332, 316], [367, 286], [413, 274], [449, 238], [476, 230], [476, 316]],
    [[410, 172], [431, 154], [476, 150], [469, 181], [436, 214], [368, 234], [338, 212], [374, 193]],
    rectangle(260, 111, 59, 38), rectangle(203, 12, 173, 19), rectangle(375, 54, 21, 54),
    rectangle(472, 4, 4, 145), rectangle(428, 45, 9, 95), rectangle(434, 4, 42, 58),
  ],
  patrols: [[84, 222, 'mite'], [70, 146, 'starTick'], [94, 73, 'grub'], [181, 136, 'spore'],
    [194, 96, 'scout'], [227, 66, 'sentinel'], [259, 170, 'rimeSkitter'], [193, 259, 'coralHopper'],
    [305, 245, 'mite'], [306, 95, 'spore'], [407, 145, 'rimeSkitter']],
  caches: [[81, 150], [191, 231], [277, 181], [340, 60]],
});
export const observatoryStage = { ...ice,
  crates: [[187, 132], [365, 156]].map(([x, y]) => ice.point([x, y])),
  crystals: [[80, 222], [243, 243]].map(([x, y]) => ice.point([x, y])), shelter: ice.point([331, 109]),
  emergencyRoute: [[331, 109], [344, 159], [400, 153], [448, 145], [454, 100]].map(coords => ice.point(coords as [number, number])),
  weaponPickups: [ice.drop([191, 120], 'frostTrap'), ice.drop([270, 179], 'medical')] };

const control = authoredMap({
  id: '1-3', title: '오로라 관제소', titleEn: 'Aurora flight control', dimensions: [56, 39],
  start: [65, 150], exit: [437, 148], objective: [326, 126], gate: [402, 101, 7, 56],
  buildings: [
    [[4, 4], [180, 4], [151, 28], [98, 49], [63, 79], [23, 100], [4, 86]],
    [[4, 180], [32, 202], [76, 211], [115, 238], [146, 268], [144, 307], [193, 316], [4, 316]],
    [[180, 5], [322, 4], [346, 26], [329, 49], [185, 54], [161, 32]],
    [[170, 272], [183, 245], [228, 237], [278, 242], [313, 276], [280, 316], [181, 316]],
    [[320, 316], [345, 263], [388, 226], [445, 208], [476, 194], [476, 316]],
    [[374, 4], [476, 4], [476, 87], [454, 78], [435, 64], [389, 65], [349, 41]],
    rectangle(420, 58, 35, 63), rectangle(398, 157, 78, 32), rectangle(459, 83, 17, 74),
    rectangle(398, 76, 27, 25), rectangle(259, 83, 26, 23), rectangle(282, 186, 44, 24),
    [[99, 180], [116, 172], [131, 175], [130, 189], [110, 194]],
  ],
  patrols: [[124, 140, 'coralHopper'], [183, 83, 'rimeSkitter'], [221, 89, 'scout'], [294, 57, 'sentinel'],
    [205, 198, 'grub'], [229, 219, 'starTick'], [298, 227, 'mite'], [348, 192, 'spore'],
    [356, 99, 'scout'], [375, 126, 'boar'], [331, 62, 'starTick']],
  caches: [[131, 101], [230, 66], [262, 221], [373, 166]],
});
const auroraStations = [
  control.station([240, 68], 'antenna', '북쪽 안테나', 'North antenna'),
  control.station([237, 226], 'antenna', '남쪽 안테나', 'South antenna'),
];
export const auroraStage = { ...control,
  crates: [[111, 137], [365, 134]].map(([x, y]) => control.point([x, y])),
  crystals: [[152, 131], [216, 203]].map(([x, y]) => control.point([x, y])), stations: auroraStations,
  obstacles: [...control.obstacles, ...auroraStations.map(station => station.bounds)],
  weaponPickups: [control.drop([169, 104], 'sniper'), control.drop([346, 179], 'orb')] };

const ring = authoredMap({
  id: '1-4', title: '잔해 고리 구조항', titleEn: 'Wreck-ring rescue station', dimensions: [69, 42],
  start: [58, 241], exit: [449, 203], objective: [398, 126], gate: [409, 181, 9, 35],
  buildings: [
    [[4, 4], [183, 4], [171, 44], [145, 79], [107, 81], [90, 85], [73, 105], [35, 124], [4, 119]],
    [[184, 4], [296, 4], [278, 28], [230, 45], [215, 62], [192, 43]],
    [[290, 4], [476, 4], [476, 76], [440, 54], [426, 32], [379, 27], [335, 44], [303, 45]],
    [[4, 137], [26, 148], [40, 185], [34, 205], [4, 229]],
    [[99, 316], [96, 271], [110, 244], [144, 225], [173, 231], [193, 259], [195, 299], [208, 316]],
    [[235, 311], [235, 252], [255, 224], [287, 228], [315, 234], [331, 259], [325, 316]],
    [[370, 316], [394, 280], [410, 258], [450, 254], [476, 275], [476, 316]],
    [[409, 181], [416, 143], [442, 114], [465, 108], [476, 130], [476, 169], [467, 179], [427, 172]],
    [[409, 214], [429, 215], [439, 227], [458, 225], [467, 209], [467, 172],
      [476, 172], [476, 231], [445, 247], [419, 230]],
    rectangle(4, 283, 87, 33), rectangle(192, 207, 28, 20),
  ],
  patrols: [[113, 198, 'starTick'], [62, 156, 'rimeSkitter'], [92, 120, 'grub'], [146, 109, 'scout'],
    [189, 124, 'mite'], [195, 174, 'starTick'], [220, 204, 'coralHopper'], [222, 262, 'spore'],
    [306, 128, 'sentinel'], [347, 65, 'rimeSkitter'], [358, 159, 'grub'], [349, 229, 'boar']],
  caches: [[74, 127], [216, 282], [330, 90], [377, 208]],
});
const debrisStations = [
  ring.station([109, 114], 'greenhouse', '온실 순환기', 'Greenhouse pump'),
  ring.station([219, 258], 'salvage', '하역장 집게', 'Salvage clamp'),
  ring.station([374, 68], 'observation', '관측실 스캐너', 'Observatory scanner', false),
];
export const debrisStage = { ...ring,
  crates: [[132, 178], [206, 254], [345, 167]].map(([x, y]) => ring.point([x, y])), stations: debrisStations,
  obstacles: [...ring.obstacles, ...debrisStations.map(station => station.bounds)],
  terrainPatches: [
    { ...ring.box([39, 83, 133, 68]), theme: 'greenhouse' }, { ...ring.box([164, 215, 170, 84]), theme: 'salvage' },
    { ...ring.box([303, 37, 172, 68]), theme: 'observation' },
  ] satisfies TerrainPatch[],
  weaponPickups: [ring.drop([136, 130], 'flame'), ring.drop([213, 277], 'grenade')] };

export const nextStage = { '1-1': observatoryStage, '1-2': auroraStage, '1-3': debrisStage, '1-4': undefined };
export const expeditionStages = { '1-1': outpostStage, '1-2': observatoryStage, '1-3': auroraStage, '1-4': debrisStage };
export type ExpeditionMap = typeof expeditionStages[StageId];

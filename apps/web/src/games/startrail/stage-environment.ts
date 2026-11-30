import type { StageId } from './expedition-maps.ts';
import type { Box, Point } from './outpost.ts';

type At = readonly [number, number];
type Guide = { route: readonly At[]; width: number };
type Pad = { at: At; radius: number; role: 'landing' | 'station' | 'exit' };
type Roof = { at: At; size: number; cell: 0 | 1 | 2 | 3; landmark?: boolean };
type Sector = { from: At; to: At; color: string };
type Layout = {
  theme: { edge: string; tint: string; wall: string; markings: string; cold: string; warm: string; fixture: number };
  guides: Guide[];
  pads: Pad[];
  roofs: Roof[];
  sectors?: Sector[];
  warm: readonly At[];
  cold: readonly At[];
};
const guide = (width: number, ...route: At[]): Guide => ({ width, route });
const pad = (at: At, radius: number, role: Pad['role'] = 'station'): Pad => ({ at, radius, role });
const roof = (at: At, size: number, cell: Roof['cell']): Roof => ({ at, size, cell });
const landmark = (at: At, size: number, cell: Roof['cell']): Roof => ({ at, size, cell, landmark: true });

// Layout coordinates are normalized to the same design grid as the collision polygons.
const layouts: Record<StageId, Layout> = {
  '1-1': {
    theme: { edge: '#8da9bb', tint: '#17354f', wall: '#142434', markings: '#dca475', cold: '125,196,251', warm: '255,172,86', fixture: 0 },
    guides: [
      guide(34, [67, 244], [117, 244], [153, 208], [169, 177], [207, 161], [265, 158], [302, 144], [360, 148], [414, 147], [449, 147], [450, 97]),
      guide(21, [57, 233], [62, 188], [84, 136], [139, 95], [181, 104], [204, 152]),
      guide(20, [186, 178], [188, 212], [230, 237], [303, 243], [329, 226], [350, 178], [360, 148]),
      guide(19, [268, 159], [286, 112], [296, 83], [365, 64], [386, 99], [384, 143]),
    ],
    pads: [pad([66, 244], 91, 'landing'), pad([226, 149], 81), pad([451, 113], 57, 'exit'), pad([307, 240], 43)],
    roofs: [roof([51, 48], 154, 0), landmark([264, 29], 250, 3), roof([444, 40], 134, 3), landmark([227, 114], 192, 3), roof([386, 285], 150, 0)],
    warm: [[71, 236], [73, 225], [136, 213], [177, 178], [216, 142], [242, 164], [285, 150], [342, 150], [397, 150], [443, 146], [447, 106], [335, 215]],
    cold: [[64, 176], [108, 126], [151, 94], [191, 88], [293, 81], [362, 81], [377, 116], [229, 231], [275, 252], [367, 199]],
  },
  '1-2': {
    theme: { edge: '#aea6c4', tint: '#253658', wall: '#171b31', markings: '#cc9c72', cold: '138,174,248', warm: '255,162,91', fixture: 1 },
    guides: [
      guide(31, [44, 237], [72, 228], [76, 180], [74, 136], [69, 96], [100, 60], [162, 57], [208, 75], [236, 101], [255, 129], [280, 165], [338, 165], [401, 149], [453, 146], [454, 92]),
      guide(21, [73, 154], [129, 154], [172, 139], [215, 122], [256, 91], [306, 85], [343, 100], [351, 140], [339, 165]),
      guide(24, [71, 230], [82, 262], [143, 275], [191, 249], [237, 245], [281, 250], [326, 251], [347, 231], [325, 185], [315, 169]),
    ],
    pads: [pad([45, 234], 73, 'landing'), pad([351, 138], 68), pad([331, 109], 69), pad([454, 100], 56, 'exit')],
    roofs: [roof([45, 29], 164, 0), roof([141, 96], 181, 1), landmark([289, 132], 166, 3), roof([401, 204], 143, 3)],
    sectors: [{ from: [241, 70], to: [376, 173], color: '#82522e' }],
    warm: [[42, 226], [47, 214], [96, 155], [183, 145], [237, 131], [261, 159], [327, 99], [344, 120], [367, 134], [358, 160], [410, 144], [455, 149]],
    cold: [[71, 193], [61, 115], [115, 64], [189, 63], [228, 88], [276, 81], [313, 80], [140, 259], [195, 244], [265, 256], [319, 238], [453, 90]],
  },
  '1-3': {
    theme: { edge: '#aeb6cf', tint: '#35284e', wall: '#1e253b', markings: '#a2cbd2', cold: '105,228,229', warm: '245,177,121', fixture: 2 },
    guides: [
      guide(42, [65, 150], [130, 153], [181, 142], [247, 139], [300, 135], [352, 136], [440, 135]),
      guide(24, [112, 152], [155, 104], [190, 77], [241, 71], [283, 64], [333, 68], [357, 102], [351, 135]),
      guide(25, [138, 156], [174, 200], [208, 224], [237, 226], [282, 228], [344, 208], [373, 178], [372, 134]),
    ],
    pads: [pad([65, 150], 82, 'landing'), pad([326, 126], 73), pad([240, 68], 76), pad([237, 226], 76), pad([437, 148], 85, 'exit')],
    roofs: [roof([44, 35], 165, 1), landmark([240, 28], 236, 2), roof([241, 274], 207, 1), landmark([437, 92], 160, 2)],
    warm: [[58, 144], [59, 132], [128, 165], [183, 153], [238, 152], [295, 151], [342, 130], [380, 144], [431, 140]],
    cold: [[148, 115], [191, 79], [225, 70], [260, 64], [329, 65], [361, 99], [169, 200], [213, 226], [255, 224], [323, 220], [373, 180], [462, 133]],
  },
  '1-4': {
    theme: { edge: '#96b9a9', tint: '#263f3a', wall: '#172525', markings: '#e3b26f', cold: '112,217,199', warm: '255,166,99', fixture: 3 },
    guides: [
      guide(39, [58, 241], [83, 217], [121, 182], [185, 166], [264, 161], [340, 177], [393, 198], [451, 198]),
      guide(23, [141, 171], [125, 144], [107, 116], [143, 102], [203, 103], [257, 95], [305, 82], [374, 68], [398, 103], [390, 140], [383, 186]),
      guide(27, [174, 172], [174, 195], [182, 218], [218, 246], [219, 280]),
      guide(22, [218, 249], [224, 230], [249, 196], [262, 162]),
    ],
    pads: [pad([58, 241], 99, 'landing'), pad([109, 114], 83), pad([219, 258], 73), pad([374, 68], 91), pad([398, 126], 63), pad([449, 203], 55, 'exit')],
    sectors: [
      { from: [61, 87], to: [164, 151], color: '#477f61' },
      { from: [166, 220], to: [312, 288], color: '#77553a' },
      { from: [316, 43], to: [459, 96], color: '#464a84' },
    ],
    roofs: [landmark([87, 46], 440, 0), roof([324, 24], 150, 1), landmark([144, 268], 340, 1), landmark([279, 274], 340, 1), roof([437, 152], 106, 2)],
    warm: [[66, 235], [63, 226], [117, 176], [180, 163], [253, 153], [338, 175], [389, 199], [441, 202], [196, 229], [230, 263], [224, 281], [387, 132]],
    cold: [[86, 135], [126, 112], [177, 97], [241, 99], [307, 83], [352, 70], [406, 71], [398, 106], [250, 183], [363, 203]],
  },
};

export type Fixture = { point: Point; color: string; range: number; intensity: number; cell: number };
export type StageScenery = {
  theme: Layout['theme'];
  guides: { route: Point[]; width: number }[];
  pads: (Point & Omit<Pad, 'at'>)[];
  roofs: (Point & Omit<Roof, 'at'>)[];
  sectors: (Box & { color: string })[];
  fixtures: Fixture[];
};

export function stageScenery(id: StageId, point: (at: At) => Point, clear: (p: Point) => boolean): StageScenery {
  const { theme, guides, pads, roofs, sectors, warm, cold } = layouts[id];
  const lamps = (anchors: readonly At[], amber: boolean): Fixture[] => anchors.map(point).filter(clear).map((p, i) => ({
    point: p, color: amber ? theme.warm : theme.cold,
    range: amber ? 114 + i % 3 * 14 : 99 + i % 3 * 13,
    intensity: amber ? .62 + i % 3 * .05 : .44 + i % 3 * .05,
    cell: theme.fixture,
  }));
  return {
    theme,
    guides: guides.map(({ route, width }) => ({ route: route.map(point), width })),
    pads: pads.map(({ at, ...rest }) => ({ ...point(at), ...rest })),
    roofs: roofs.map(({ at, ...rest }) => ({ ...point(at), ...rest })),
    sectors: (sectors ?? []).map(({ from, to, color }) => {
      const a = point(from), b = point(to);
      return { ...a, width: b.x - a.x, height: b.y - a.y, color };
    }),
    fixtures: [...lamps(warm, true), ...lamps(cold, false)],
  };
}

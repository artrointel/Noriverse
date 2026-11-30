import { medical, weaponIds, weapons } from './gear.ts';
import type { Slot, Weapon } from './gear.ts';
import { distance, rayDistance, screen } from './outpost.ts';
import type { Box, Point } from './outpost.ts';
import { supportKinds, supportSpecs } from './support.ts';
import type { SupportKind } from './support.ts';
import { sceneText, statusNamesEn, supportNamesEn } from './labels.ts';
import type { ExpeditionMap } from './expedition-maps.ts';
import type { GameLanguage } from './labels.ts';

import type { DeckCommand, Loadout } from './loadout.ts';
import { containsPoint, uiButton, uiParagraph, uiSurface, uiText } from './canvas-ui.ts';
import type { CanvasPress, CanvasTheme } from './canvas-ui.ts';
import { projectToScreen } from './camera.ts';
import { statusSpecs } from './status.ts';

type Translate = (ko: string, en: string) => string;

export type DeckSection = 'armory' | 'equipment' | 'command' | 'tactics' | 'medical' | 'mess';
export const cruiserWorld = { width: 960, height: 640 };
const point = (x: number, y: number): Point => ({ x: x * 2, y: y * 2 });
export const cruiserBerths = [point(46, 55), point(121, 55), point(195, 55), point(269, 55)];
export const cruiserSections = [
  { id: 'armory', x: 65, y: 253, ko: '무기고', en: 'Armory' },
  { id: 'equipment', x: 170, y: 253, ko: '특수장비실', en: 'Special stores' },
  { id: 'command', x: 391, y: 57, ko: '전투지휘실', en: 'Command' },
  { id: 'tactics', x: 242, y: 174, ko: '전술정보실', en: 'Tactics' },
  { id: 'medical', x: 287, y: 253, ko: '의무실', en: 'Infirmary' },
  { id: 'mess', x: 406, y: 253, ko: '식당', en: 'Mess' },
].map(({ x, y, ...section }) => ({ ...section, ...point(x, y) })) as { id: DeckSection; x: number; y: number; ko: string; en: string }[];

const collision: readonly [number, number, number, number][] = [
  [0, 0, 480, 11], [0, 307, 480, 13], [0, 10, 11, 298], [468, 10, 12, 298],
  [79, 10, 8, 76], [153, 10, 9, 76], [228, 10, 8, 76], [302, 10, 10, 76],
  [11, 85, 22, 10], [60, 85, 47, 10], [135, 85, 47, 10], [210, 85, 45, 10], [282, 85, 79, 10], [398, 85, 70, 10],
  [11, 193, 38, 10], [82, 193, 75, 10], [192, 193, 84, 10], [306, 193, 89, 10], [429, 193, 39, 10],
  [120, 199, 9, 108], [226, 199, 10, 108], [343, 199, 11, 108],
  [15, 13, 61, 26], [90, 13, 61, 26], [164, 13, 62, 26], [238, 13, 62, 26], [315, 13, 149, 32],
  [16, 268, 101, 38], [133, 271, 89, 35], [241, 272, 98, 34], [357, 271, 107, 35],
  [212, 126, 65, 38],
];
export const cruiserWalls: Box[] = collision.map(([x, y, w, h]) => ({ ...point(x, y), width: w * 2, height: h * 2 }));
export const cruiserLights = [
  ...[46, 121, 195, 269].map(x => ({ ...point(x, 43), color: '255,198,134', range: 92 })),
  ...[46, 121, 195, 269, 380].map(x => ({ ...point(x, 103), color: '255,194,116', range: 88 })),
  ...[47, 170, 286, 405].map(x => ({ ...point(x, 263), color: '255,190,119', range: 108 })),
  { ...point(391, 51), color: '105,206,255', range: 134 },
  { ...point(243, 173), color: '88,213,235', range: 95 },
  { ...point(386, 149), color: '127,199,223', range: 121 },
];
export const cruiserTargets = [point(351, 128), point(392, 128), point(434, 128)];
export const cruiserCache = point(442, 160);
export const cruiserWalkable = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < cruiserWorld.width && p.y < cruiserWorld.height &&
  !cruiserWalls.some(box => p.x >= box.x && p.y >= box.y && p.x < box.x + box.width && p.y < box.y + box.height);

export function sectionNearby(position: Point) {
  if (!cruiserWalkable(position)) return;
  return cruiserSections.find(section => {
    const reach = distance(section, position);
    if (reach >= 56) return false;
    const heading = Math.atan2(section.y - position.y, section.x - position.x);
    return rayDistance(position, Math.cos(heading), Math.sin(heading), reach, cruiserWalls) >= reach - .1;
  });
}

export type DeckSelection = { weapon: Weapon } | { gear: SupportKind };
type MenuItem = DeckSelection | { stage: ExpeditionMap['id'] };
type MenuEntry = { box: Box; item: MenuItem };
const menuBounds = { x: 13, y: 11, width: 454, height: 248 };
const close = { x: 431, y: 22, width: 24, height: 22 };
const detail = { x: 228, y: 56, width: 224, height: 189 };
const equipBoxes = [{ x: 237, y: 216, width: 99, height: 21 }, { x: 343, y: 216, width: 99, height: 21 }];
const specialEquip = { ...equipBoxes[0], width: 205 };
const armoryTheme: CanvasTheme = { accent: '#8be0ec', text: '#f1f8fc', muted: '#a9c6d4',
  upper: '#243c4beb', lower: '#0f1e30ec', border: '#719bac91' };
const storesTheme: CanvasTheme = { accent: '#ffe098', text: '#fff9ed', muted: '#d3c5ac',
  upper: '#40392deb', lower: '#1d212dec', border: '#be9f6b9e' };

function entries(section: DeckSection, stages: readonly ExpeditionMap[]): MenuEntry[] {
  const items: MenuItem[] = section === 'armory' ? weaponIds.map(weapon => ({ weapon })) :
    section === 'equipment' ? supportKinds.map(gear => ({ gear })) :
    section === 'command' ? stages.map(stage => ({ stage: stage.id })) : [];
  return items.map((item, i) => ({ item, box: 'stage' in item ?
    { x: 27 + i % 2 * 216, y: 62 + Math.floor(i / 2) * 43, width: 210, height: 36 } :
    { x: 28 + i % 2 * 98, y: 57 + Math.floor(i / 2) * 27, width: 93, height: 23 } }));
}

function inspected(section: DeckSection, selection?: DeckSelection): DeckSelection | undefined {
  if (section === 'armory') return selection && 'weapon' in selection ? selection : { weapon: weaponIds[0] };
  if (section === 'equipment') return selection && 'gear' in selection ? selection : { gear: supportKinds[0] };
}

type DeckChoice = { kind: 'close' } | { kind: 'inspect'; item: DeckSelection } |
  { kind: 'equip'; command: DeckCommand } | { kind: 'deploy'; stage: ExpeditionMap['id'] };

export function deckMenuChoice(section: DeckSection, stages: readonly ExpeditionMap[], cursor: Point,
    selection?: DeckSelection): DeckChoice | undefined {
  if (!containsPoint(menuBounds, cursor) || containsPoint(close, cursor)) return { kind: 'close' };
  const entry = entries(section, stages).find(({ box }) => containsPoint(box, cursor));
  if (entry) return 'stage' in entry.item ? { kind: 'deploy', stage: entry.item.stage } : { kind: 'inspect', item: entry.item };
  const item = inspected(section, selection);
  if (!item) return;
  if ('gear' in item) {
    if (containsPoint(specialEquip, cursor)) return { kind: 'equip', command: { kind: 'support', id: item.gear } };
    return;
  }
  const index = equipBoxes.findIndex(box => containsPoint(box, cursor));
  if (index >= 0) return { kind: 'equip', command: { kind: 'weapon', id: item.weapon, slot: index === 0 ? 'primary' : 'sidearm' } };
}

type CruiserArt = {
  gear: HTMLImageElement; armory: HTMLImageElement; devices: HTMLImageElement; expansion: HTMLImageElement;
  armoryBackground: HTMLImageElement; storesBackground: HTMLImageElement;
};
type Icon = [HTMLImageElement, number, number];

function icon(ctx: CanvasRenderingContext2D, [atlas, row, column]: Icon, x: number, y: number, size: number) {
  ctx.drawImage(atlas, column * 128, row * 128, 128, 128, x - size / 2, y - size / 2, size, size);
}

function itemIcon(art: CruiserArt, item: DeckSelection): Icon {
  if ('weapon' in item) {
    const { cell: [row, column], atlas } = weapons[item.weapon];
    if (atlas) return [art.expansion, row, column];
    if (item.weapon === 'medical') return [art.devices, 1, 0];
    return [row === 0 ? art.gear : art.armory, 0, column];
  }
  const index = supportKinds.indexOf(item.gear);
  return [index < 3 ? art.armory : art.expansion, index < 3 ? 1 : 2, index % 3];
}

const equipmentDescriptions: Record<SupportKind, [string, string]> = {
  turret: ['고정 포탑을 설치해 접근하는 적을 자동으로 공격합니다. 길게 눌러 회수할 수 있어요.', 'Deploy a stationary turret that fires at approaching enemies. Hold interact to retrieve it.'],
  drone: ['주변을 비행하며 적을 공격합니다. 회수하면 충전돼요.', 'A flying escort that fires on enemies and recharges when recalled.'],
  flare: ['던진 자리를 밝혀 사각지대를 확인할 수 있습니다.', 'Throw a flare to illuminate a position and reveal blind spots.'],
  ammo: ['바닥에 배치해 팀원의 무기 탄약을 보급합니다.', 'Deploy a supply crate to refill your crew’s weapons.'],
  life: ['설치한 곳에 팀원의 체력을 회복하는 구역을 만듭니다.', 'Create a zone that restores the health of teammates inside.'],
  armor: ['장착하고 있는 동안 받는 피해를 줄입니다.', 'Reduces incoming damage while equipped.'],
};
const itemName = (item: DeckSelection, t: Translate) => 'weapon' in item
  ? t(weapons[item.weapon].name, weapons[item.weapon].nameEn) : t(supportSpecs[item.gear].name, supportNamesEn[item.gear]);
const percent = (n: number) => Math.round(n * 100) + '%';
const seconds = (n: number, t: Translate) => n + t('초', 's');
type Stat = [string, string | number];

function itemDetails(item: DeckSelection, t: Translate): { description: string; stats: Stat[] } {
  if ('weapon' in item) {
    const spec = weapons[item.weapon], melee = spec.mode === 'melee';
    const elements = { physical: t('물리', 'Physical'), electric: t('전기', 'Electric'), fire: t('화염', 'Fire'),
      ice: t('냉기', 'Frost'), healing: t('회복', 'Healing') };
    const hit = spec.mode === 'medical' ? t('회복량', 'Healing') : t('피해', 'Damage');
    const stats: Stat[] = [[hit, spec.mode === 'medical' ? medical.heal : spec.spread ? spec.damage + ' × ' + spec.spread.length : spec.damage],
      [t('속성', 'Element'), elements[spec.element]], [t('사거리', 'Range'), spec.range], [t('공격 간격', 'Interval'), seconds(spec.interval, t)]];
    if (!melee) stats.push([t('정확도', 'Accuracy'), percent(spec.accuracy)], [t('탄창 / 예비', 'Magazine / spare'), spec.capacity + ' / ' + Math.max(0, spec.magazines - 1)],
      [t('재장전', 'Reload'), seconds(spec.reload, t)]);
    else stats.push([t('밀어내기', 'Knockback'), spec.impulse]);
    if (spec.status) stats.push([t(statusSpecs[spec.status].name, statusNamesEn[spec.status]), percent(spec.chance ?? 0)]);
    else if (spec.mode === 'medical') stats.push([t('상태 완화', 'Cleanse'), seconds(medical.cleanse, t)]);
    else if (spec.lifetime) stats.push([t('지속시간', 'Duration'), seconds(spec.lifetime, t)]);
    else if (!melee) stats.push([t('밀어내기', 'Knockback'), spec.impulse]);
    return { description: t(...spec.description), stats };
  }
  const kind = item.gear;
  const duration = (n: number): Stat => [t('지속시간', 'Duration'), seconds(n, t)];
  const radius = (n: number): Stat => [t('반경', 'Radius'), n];
  const capacity = (n: number): Stat => [t('설치 횟수', 'Supply'), n];
  const recharge = (n: number): Stat => [t('충전', 'Recharge'), seconds(n, t)];
  const stats: Stat[] = [];
  if (kind === 'turret' || kind === 'drone') {
    const spec = supportSpecs[kind];
    stats.push(duration(spec.duration), recharge(spec.recharge), [t('사거리', 'Range'), spec.range],
      [t('탄창 / 예비', 'Magazine / spare'), spec.capacity + ' / ' + Math.max(0, spec.magazines - 1)],
      [t('공격 간격', 'Interval'), seconds(spec.interval, t)], [t('정확도', 'Accuracy'), percent(spec.accuracy)]);
    if (kind === 'turret') stats.push([t('설치', 'Deploy'), seconds(supportSpecs.turret.deploy, t)], [t('회수', 'Retrieve'), seconds(supportSpecs.turret.pickup, t)]);
  } else if (kind === 'flare') {
    const spec = supportSpecs.flare;
    stats.push(duration(spec.duration), radius(spec.radius), [t('보유량', 'Stock'), spec.capacity]);
  } else if (kind === 'ammo') {
    stats.push([t('보급 횟수', 'Refills'), supportSpecs.ammo.uses], [t('상호작용 거리', 'Reach'), supportSpecs.ammo.reach]);
  } else if (kind === 'life') {
    const spec = supportSpecs.life;
    stats.push(duration(spec.duration), radius(spec.radius), capacity(spec.capacity), [t('초당 회복', 'Healing / second'), percent(spec.healPerSecond)]);
  } else stats.push([t('피해 감소', 'Damage reduction'), percent(supportSpecs.armor.reduction)]);
  return { description: t(...equipmentDescriptions[kind]), stats };
}

function roomLabel(ctx: CanvasRenderingContext2D, label: string, x: number, y: number, size: number,
    color: string, align: CanvasTextAlign = 'center') {
  ctx.font = size + 'px "Sketch Jua", "Malgun Gothic", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#07131e';
  ctx.strokeText(label, x, y);
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

export function drawCruiserHud(ctx: CanvasRenderingContext2D, art: CruiserArt, camera: Box, pilot: Point,
    loadout: Loadout, language: GameLanguage, stages: readonly ExpeditionMap[], upcoming: ExpeditionMap['id'],
    menu?: DeckSection, selection?: DeckSelection, feedback?: CanvasPress, host = true) {
  const t = sceneText[language];
  if (!menu) {
    roomLabel(ctx, t('별길 탐사대 전투순양함', 'Startrail battlecruiser'), 11, 13, 11, '#f2e4c6', 'left');
    const nearby = sectionNearby(pilot);
    for (const section of cruiserSections) {
      const { x, y } = projectToScreen(section, camera);
      if (x < 37 || x > screen.width - 37 || y < 40 || y > screen.height - 27) continue;
      if (nearby !== section && distance(pilot, section) > 225) continue;
      roomLabel(ctx, (nearby === section ? 'E  ' : '') + t(section.ko, section.en), x, y - 27,
        nearby === section ? 11 : 8, nearby === section ? '#ffe0a1' : '#b9cbd5');
    }
    return;
  }
  const theme = menu === 'equipment' ? storesTheme : armoryTheme;
  const section = cruiserSections.find(room => room.id === menu)!;
  const background = menu === 'armory' ? art.armoryBackground : menu === 'equipment' ? art.storesBackground : undefined;
  ctx.fillStyle = '#020814aa';
  ctx.fillRect(0, 0, screen.width, screen.height);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(menuBounds.x, menuBounds.y, menuBounds.width, menuBounds.height, 11);
  ctx.clip();
  if (background) {
    ctx.drawImage(background, menuBounds.x, menuBounds.y, menuBounds.width, menuBounds.height);
    const gradient = ctx.createLinearGradient(0, 0, screen.width, screen.height);
    gradient.addColorStop(0, '#091422dc');
    gradient.addColorStop(.44, '#0a17217a');
    gradient.addColorStop(1, '#05101ece');
    ctx.fillStyle = gradient;
    ctx.fillRect(menuBounds.x, menuBounds.y, menuBounds.width, menuBounds.height);
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else uiSurface(ctx, menuBounds, theme, false, 11);
  uiText(ctx, t(section.ko, section.en), 28, 33, 17, theme.text);
  uiButton(ctx, close, theme, false, feedback, () => uiText(ctx, '×', 443, 33, 14, theme.text, 'center'));
  const selected = inspected(menu, selection);
  for (const { item, box } of entries(menu, stages)) {
    if ('stage' in item) {
      const stage = stages.find(stage => stage.id === item.stage)!;
      uiButton(ctx, box, theme, item.stage === upcoming, feedback, () => {
        uiText(ctx, stage.id, box.x + 9, box.y + 18, 11, theme.accent);
        uiText(ctx, t(stage.title, stage.titleEn), box.x + 34, box.y + 18, 11, theme.text);
      });
      continue;
    }
    const active = 'weapon' in item ? selected && 'weapon' in selected && selected.weapon === item.weapon :
      selected && 'gear' in selected && selected.gear === item.gear;
    uiButton(ctx, box, theme, Boolean(active), feedback, () => {
      icon(ctx, itemIcon(art, item), box.x + 12, box.y + 11.5, 23);
      uiText(ctx, itemName(item, t), box.x + 23, box.y + 11.5, 9, active ? theme.accent : theme.text, 'left', box.width - 27);
    });
  }
  if (selected) {
    uiSurface(ctx, detail, theme);
    icon(ctx, itemIcon(art, selected), 257, 82, 46);
    uiText(ctx, itemName(selected, t), 282, 78, 14, theme.accent, 'left', 153);
    const { description, stats } = itemDetails(selected, t);
    uiParagraph(ctx, description, { x: 240, y: 103, width: 198, height: 36 }, 9.5, theme.text);
    for (const [i, [key, value]] of stats.entries()) {
      const x = 240 + i % 2 * 100, y = 140 + Math.floor(i / 2) * 18;
      uiText(ctx, key, x, y, 8, theme.muted, 'left', 46);
      uiText(ctx, String(value), x + 94, y, 10, theme.text, 'right', 46);
      ctx.fillStyle = theme.border;
      ctx.fillRect(x, y + 8, 94, .45);
    }
    if ('weapon' in selected) {
      for (const [i, slot] of (['primary', 'sidearm'] as const satisfies readonly Slot[]).entries()) {
        const equipped = loadout[slot] === selected.weapon;
        const box = equipBoxes[i];
        uiButton(ctx, box, theme, equipped, feedback, () => uiText(ctx, (i + 1) + (equipped ? t('번 장착 중', ' · Equipped') : t('번 슬롯에 장착', ' · Equip')), box.x + box.width / 2, box.y + 10.5, 9.5, equipped ? theme.accent : theme.text, 'center'));
      }
    } else {
      const equipped = loadout.support === selected.gear;
      uiButton(ctx, specialEquip, theme, equipped, feedback,
        () => uiText(ctx, equipped ? t('장착 중', 'Equipped') : t('특수장비 장착', 'Equip gear'), 339, 227, 10, equipped ? theme.accent : theme.text, 'center'));
    }
  } else {
    const help = menu === 'command' ? host ? t('출격할 스테이지를 선택하세요.', 'Select a stage to deploy.') : t('방장이 출격할 스테이지를 결정합니다.', 'The host chooses where to deploy.') :
      menu === 'tactics' ? t('벽은 시야와 사격을 막습니다. 좁은 통로에서는 관통 무기가 유리합니다.', 'Walls block sight and fire. Piercing weapons excel in narrow corridors.') :
      menu === 'medical' ? t('출격하면 체력, 탄약, 장비 사용 횟수가 초기화됩니다.', 'Deployment restores health, ammunition, and gear.') :
      t('다음 임무 전 잠시 쉬어가세요.', 'Rest here between missions.');
    uiParagraph(ctx, help, { x: 28, y: menu === 'command' ? 159 : 74, width: 414, height: 50 }, 12, theme.text);
  }
  ctx.restore();
}

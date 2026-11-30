import { cruiserLights, cruiserSections, cruiserWalls, cruiserWorld } from './cruiser.ts';
import { balance, distance, explorerNames, onRay, pulseLightDuration, rayDistance, screen, tileSize } from './outpost.ts';
import type { Box, EnemyKind, ExplorerKind, MapMode, Point } from './outpost.ts';
import { requiredStationsRemaining } from './expedition-maps.ts';
import type { ExpeditionMap, StageStation } from './expedition-maps.ts';
import { knife, outOfAmmo, slots, weapons } from './gear.ts';
import type { Bullet, Gun, Slot, SpentMetal, Weapon, WeaponSwap } from './gear.ts';
import { distanceToLight, drawHeadlampSprite, flashlightLevel, makeBeamSprite, makeVisibility, paintLightFan, peripheralLight, surface, visibleSurface } from './visibility.ts';
import type { FlashLight } from './visibility.ts';
import { flareFalloff, flarePoseAt, supportSpecs, targetAlertSeconds } from './support.ts';
import type { Emplacement, Flare, SupplyField, SupportGear, SupportKind } from './support.ts';
import type { InteractionChallenge } from './challenge.ts';
import { drawBlockedStatus, drawStatuses } from './status-art.ts';
import { statusSpecs } from './status.ts';
import type { BlockingStatus, StatusEffect } from './status.ts';
import { weaponPose, heldPose, projectBarrelPoint, supportPose, turretArt, turretBaseCenter, yawProjection } from './weapon-pose.ts';
import type { BarrelProjection } from './weapon-pose.ts';
import { drawGamePointer, isHudPointer } from './reticle.ts';
import { spriteCellSize } from './shadow.ts';
import type { ShadowLight, ShadowMode, SpriteShadows } from './shadow.ts';
import { enemyGroundRatio, explorerGroundRatio, fixtureGroundRatio } from './shadow-art.ts';
import { makePixelPostProcess } from './pixel-post.ts';
import { buildStageTerrain, drawLampGlow } from './stage-terrain.ts';
import { projectToScreen } from './camera.ts';
import type { IndirectLighting, LightingOptions } from './gi.ts';
import type { PilotFrame } from './coop.ts';
import { sceneText, statusNamesEn, supportNamesEn } from './labels.ts';
import type { GameLanguage } from './labels.ts';

export type Phase = 'approach' | 'defense' | 'evacuate' | 'cleared' | 'defeated';
export type ActorArt = Point & { kind: ExplorerKind | EnemyKind; aim: number; stride: number; pose?: number; hit: number; fallen?: number; poseTime?: number;
  statuses?: StatusEffect[]; medicSlow?: boolean };
export type Trace = { from: Point; to: Point; life: number; hit: boolean; color: string; lift: number; gun: Gun; blocked: boolean; light?: boolean };
export type MuzzleLight = { origin: Point; point: Point; emitter: Point; heading: number; life: number; duration: number;
  strength: number; color: string; wide: boolean; ballistic?: boolean; gun?: Gun };
export type Spark = Point & { vx: number; vy: number; life: number; color: string };
export type Warning = { from: Point; fill: number; color: string } & ({ to: Point; wide: boolean } | { radius: number });
export type EnemyBolt = Point & { heading: number; color: string; lift: number };
export type PropArt = Point & { kind: 'crate' | 'crystal'; bounds: Box; health: number; hit: number };
type GroundGun = Point & { gun: Gun };
export type StageInteraction = { kind: 'relay' | 'supply' | 'ammo' | 'turret' | 'dummy' | 'resident'; point: Point } |
  { kind: 'weapon'; point: GroundGun } | { kind: 'station'; point: StageStation };
export type ResidentArt = Point & { state: 'waiting' | 'sheltered' | 'ready' | 'following'; hiding: boolean; moving: boolean };
export type Frame = {
  language: GameLanguage;
  player: ActorArt & { kind: ExplorerKind }; actors: ActorArt[]; props: PropArt[]; blockers: Box[]; phase: Phase;
  ally?: ActorArt & { kind: ExplorerKind; hp: number };
  crew?: readonly PilotFrame[];
  dummy?: Point & { hp: number; statuses: StatusEffect[] };
  resident?: ResidentArt;
  completedStations: ReadonlySet<StageStation>;
  scan?: { point: StageStation; progress: number };
  notice?: string;
  hp: number; hitTint: number; showHealth: boolean; roll?: { heading: number; frame: number }; walkFrame?: number;
  blockedStatus?: { kind: BlockingStatus; time: number }; reducedMotion: boolean;
  selected: Slot; guns: Record<Slot, Gun>; groundArms: GroundGun[]; reload?: number; knifeEquipped: boolean;
  swapping?: Pick<WeaponSwap, 'from' | 'to'> & { progress: number };
  slash?: { weapon?: Weapon; heading: number; progress: number; settle: number; direction: 1 | -1 };
  charge: number; gateTravel: number; time: number; actionTime: number;
  missionTime: number; missionKills: number;
  aim: Point; pointerInside: boolean; mapMode: MapMode; flashlightOn: boolean; traces: Trace[]; sparks: Spark[]; warnings: Warning[];
  mapLayer?: { content: Exclude<MapMode, 'off'>; opacity: number };
  selection?: StageInteraction; bullets: (Pick<Bullet, 'x' | 'y' | 'heading' | 'lift' | 'traveled'> & { impact: Pick<Bullet['impact'], 'color'> })[]; spentMetal: SpentMetal[];
  bolts: EnemyBolt[]; rings: (Point & { radius: number; life: number; color?: string })[];
  fieldShots: (Point & { weapon: Weapon; age: number; rising: number; flight?: number })[];
  devices: (Emplacement & { charge: number })[];
  flares: Flare[];
  supportFields: SupplyField[];
  supplies: ReadonlySet<Point>; challenge?: InteractionChallenge;
  support: Pick<SupportGear, 'selected' | 'stock' | 'turretAmmo' | 'chargeRatio'>; turretHold: number;
  challengeLayer?: { content: InteractionChallenge; opacity: number };
  turretDeploy?: { point: Point; heading: number; progress: number; valid: boolean };
  medicalBeam?: { point: Point; enemy: boolean; self: boolean };
  muzzleLights: MuzzleLight[];
  lighting: LightingOptions;
  shadowMode: ShadowMode;
  externalResult?: boolean;
};

type ActorAtlases = {
  crew: HTMLImageElement; locomotion: HTMLImageElement; verticalSolori: HTMLImageElement;
  verticalMonsters: HTMLImageElement; diagonalSolori: HTMLImageElement; diagonalMonsters: HTMLImageElement;
  enemyDirections: HTMLImageElement; enemies: HTMLImageElement; fallen: HTMLImageElement; swarm: HTMLImageElement;
  kommi: HTMLImageElement; soloriArmed: HTMLImageElement; kommiArmed: HTMLImageElement;
};
type OutpostAtlases = ActorAtlases & {
  outpost: HTMLImageElement; tiles: HTMLImageElement; gear: HTMLImageElement; setpieces: HTMLImageElement;
  equipment: HTMLImageElement; armory: HTMLImageElement; hands: HTMLImageElement; devices: HTMLImageElement; dummy: HTMLImageElement;
  resident?: HTMLImageElement; fixtures?: HTMLImageElement;
};

const { width, height } = screen;
const FONT = '"Sketch Jua", "Malgun Gothic", sans-serif';
const ICE = '#87e5f6', AMBER = '#ffd48b';
const PAD = spriteCellSize;
const sizes = { solori: 49, kommi: 52, mite: 43, boar: 61, scout: 43, sentinel: 53, spore: 43, grub: 51,
  starTick: 31, coralHopper: 33, rimeSkitter: 34 } as const;
const swarmRows = { starTick: 0, coralHopper: 1, rimeSkitter: 2 } as const;
const explorerRows = [0, 1, 2, 1, 0, 3, 4, 3] as const;
const cuffPixels = {
  solori: [[[74, 94], [91, 91]], [[65, 94], [89, 92]], [[47, 93], [81, 92]], [[83, 82], [99, 79]], [[38, 86], [89, 86]]],
  kommi: [[[81, 88], [107, 86]], [[76, 90], [105, 86]], [[60, 88], [94, 88]], [[101, 81], [109, 77]], [[38, 77], [91, 78]]],
} as const;
const newKinds = ['scout', 'sentinel', 'spore', 'grub'] as const;
type RangedEnemy = 'scout' | 'sentinel';
const enemyMuzzleTips = {
  scout: [[.286, .17], [.25, .19], [.025, .235], [.25, .19], [.286, .17], [.26, .025], [.045, -.10], [.26, .025]],
  sentinel: [[.34, .055], [.24, .12], [.12, .16], [.24, .12], [.34, .055], [.24, -.015], [-.10, -.02], [.24, -.015]],
} as const;
export const restartArea = { x: 179, y: 157, width: 122, height: 29 };
const stageCopy = {
  '1-1': { arrival: '착륙대', relay: '발전기', exit: '승강기', mission: '복구 임무', interaction: '회로 퍼즐 열기', gate: '발전기 전력 필요', retry: '다시 탐사' },
  '1-2': { arrival: '지하 정류장', relay: '배전실', exit: '비상 승강기', mission: '구조 임무', interaction: '비상 전력 전환', gate: '비상 전력 필요', retry: '정류장부터 재시도' },
  '1-3': { arrival: '지표 정류장', relay: '관제탑', exit: '구조 셔틀', mission: '항로 복구', interaction: '항로 주파수 교정', gate: '항로 전송을 완료하세요', retry: '관제소부터 재시도' },
  '1-4': { arrival: '서쪽 도크', relay: '구조 중계기', exit: '구조 셔틀', mission: '잔해 고리 구조', interaction: '구조 신호 전송', gate: '구조 신호 전송 필요', retry: '구조항부터 재시도' },
} as const;
const stageCopyEn = {
  '1-1': { arrival: 'Landing pad', relay: 'Generator', exit: 'Lift', mission: 'Power relay', interaction: 'Repair circuit', gate: 'Power required', retry: 'Retry stage' },
  '1-2': { arrival: 'Underground station', relay: 'Power room', exit: 'Emergency lift', mission: 'Rescue mission', interaction: 'Switch power', gate: 'Reroute power first', retry: 'Retry stage' },
  '1-3': { arrival: 'Surface station', relay: 'Control tower', exit: 'Rescue shuttle', mission: 'Restore flight path', interaction: 'Calibrate signal', gate: 'Transmit route first', retry: 'Retry stage' },
  '1-4': { arrival: 'West dock', relay: 'Rescue relay', exit: 'Rescue shuttle', mission: 'Rescue station', interaction: 'Transmit signal', gate: 'Transmit signal first', retry: 'Retry stage' },
} as const satisfies Record<ExpeditionMap['id'], Record<keyof typeof stageCopy['1-1'], string>>;
const getStageCopy = (stage: ExpeditionMap, language: GameLanguage) => (language === 'en' ? stageCopyEn : stageCopy)[stage.id];
const stationCells = { greenhouse: [0, 0], salvage: [0, 1], observation: [1, 0] } as const;
const sectorNames = { greenhouse: '북쪽 온실', salvage: '남쪽 하역장', observation: '외곽 관측실' } as const;
const sectorNamesEn = { greenhouse: 'North greenhouse', salvage: 'South salvage bay', observation: 'Outer observatory' } as const;
const explorerNamesEn = { solori: 'Solori', kommi: 'Kommi' } as const;

function stationCell(point: StageStation, powered: boolean): readonly [number, number] {
  return point.kind === 'antenna' ? [0, Number(powered)] : stationCells[point.kind];
}

function sprite(ctx: CanvasRenderingContext2D, atlas: CanvasImageSource, row: number, frame: number, x: number, y: number, w: number, h = w) {
  let left = x - w / 2, top = y - h / 2;
  if (!ctx.imageSmoothingEnabled) {
    const transform = ctx.getTransform();
    if (!transform.b && !transform.c) {
      left = (Math.round(left * transform.a + transform.e) - transform.e) / transform.a;
      top = (Math.round(top * transform.d + transform.f) - transform.f) / transform.d;
      w = Math.max(1, Math.round(w * Math.abs(transform.a))) / Math.abs(transform.a);
      h = Math.max(1, Math.round(h * Math.abs(transform.d))) / Math.abs(transform.d);
    }
  }
  ctx.drawImage(atlas, frame * PAD, row * PAD, PAD, PAD, left, top, w, h);
}

function projectedGun(ctx: CanvasRenderingContext2D, atlas: CanvasImageSource, row: number, frame: number,
  center: number, size: number, pose: BarrelProjection) {
  if (Math.abs(pose.depthPerPixel) < .00005) {
    sprite(ctx, atlas, row, frame, center * pose.scale, 0, size * pose.scale, size);
    return;
  }
  const stripWidth = 8, left = center - size / 2;
  for (let offset = 0; offset < PAD; offset += stripWidth) {
    const start = left + size * offset / PAD, end = start + size * stripWidth / PAD;
    const { x } = projectBarrelPoint(pose, start, 0), right = projectBarrelPoint(pose, end, 0).x;
    const halfHeight = projectBarrelPoint(pose, (start + end) / 2, size / 2).y;
    // A fraction of one output pixel closes raster seams between rotated strips.
    const overlap = offset + stripWidth < PAD ? .14 : 0;
    ctx.drawImage(atlas, frame * PAD + offset, row * PAD, stripWidth, PAD, x, -halfHeight, right - x + overlap, halfHeight * 2);
  }
}

function makeOutliner() {
  const cache = new WeakMap<CanvasImageSource, Map<number, { edge: HTMLCanvasElement; tinted: HTMLCanvasElement }>>();
  return (ctx: CanvasRenderingContext2D, atlas: CanvasImageSource, row: number, frame: number, x: number, y: number, size: number) => {
    let frames = cache.get(atlas);
    if (!frames) { frames = new Map(); cache.set(atlas, frames); }
    const label = row * 16 + frame;
    let variants = frames.get(label);
    if (!variants) {
      const mask = surface(PAD, PAD);
      sprite(mask, atlas, row, frame, PAD / 2, PAD / 2, PAD);
      const tint = surface(PAD, PAD);
      tint.drawImage(mask.canvas, 0, 0);
      tint.globalCompositeOperation = 'source-atop';
      tint.fillStyle = '#ffe27c32'; tint.fillRect(0, 0, PAD, PAD);
      mask.globalCompositeOperation = 'source-in';
      mask.fillStyle = '#ffe27c'; mask.fillRect(0, 0, PAD, PAD);
      variants = { edge: mask.canvas, tinted: tint.canvas };
      frames.set(label, variants);
    }
    const radius = 2;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]]) {
      ctx.drawImage(variants.edge, x - size / 2 + dx * radius, y - size / 2 + dy * radius, size, size);
    }
    ctx.drawImage(variants.tinted, x - size / 2, y - size / 2, size, size);
  };
}

const cellMeasurements = new WeakMap<CanvasImageSource, Map<number, { width: number; height: number }>>();
let sampleCell: CanvasRenderingContext2D | undefined;

function silhouette(atlas: CanvasImageSource, row: number, frame: number) {
  let cells = cellMeasurements.get(atlas);
  if (!cells) { cells = new Map(); cellMeasurements.set(atlas, cells); }
  const key = row * 16 + frame;
  const measured = cells.get(key);
  if (measured !== undefined) return measured;
  const sample = sampleCell ??= surface(PAD, PAD, true);
  sample.clearRect(0, 0, PAD, PAD);
  sample.drawImage(atlas, frame * PAD, row * PAD, PAD, PAD, 0, 0, PAD, PAD);
  const { data } = sample.getImageData(0, 0, PAD, PAD);
  let left = PAD, top = PAD, right = 0, bottom = 0;
  for (let y = 0; y < PAD; y++) for (let x = 0; x < PAD; x++) {
    if (data[(y * PAD + x) * 4 + 3] < 128) continue;
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  const bounds = { width: Math.max(1, right - left + 1), height: Math.max(1, bottom - top + 1) };
  cells.set(key, bounds);
  return bounds;
}

function normalizedEnemyScale(atlases: ActorAtlases, species: number, atlas: CanvasImageSource, row: number, frame: number, squash: number) {
  const reference = silhouette(species < 2 ? atlases.crew : atlases.enemies, species < 2 ? species + 1 : species - 2, 0);
  const span = Math.max(reference.width, reference.height);
  const pose = silhouette(atlas, row, frame);
  return { span, scale: span / Math.max(pose.width, pose.height * squash) };
}

function enemyMuzzle(atlases: ActorAtlases, point: Point, kind: RangedEnemy, heading: number) {
  const direction = Math.round(heading / (Math.PI / 4)) & 7;
  const vertical = direction === 2 || direction === 6, diagonal = direction % 2 === 1;
  const directional = vertical || diagonal;
  const row = newKinds.indexOf(kind), squash = directional ? .86 : 1;
  const atlas = directional ? atlases.enemyDirections : atlases.enemies;
  const frame = directional ? (diagonal ? 2 : 0) + Number(direction >= 5) : 3;
  const { scale } = normalizedEnemyScale(atlases, row + 2, atlas, row, frame, squash);
  const size = sizes[kind] * scale, lift = size * .42 * squash;
  const [x, y] = enemyMuzzleTips[kind][direction];
  const ground = { x: point.x + x * size * (direction >= 3 && direction <= 5 ? -1 : 1), y: point.y + y * size * squash };
  return { ground, muzzle: { x: ground.x, y: ground.y - lift }, lift };
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color = '#effaff', align: CanvasTextAlign = 'left', maxWidth?: number) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, stroke = '#31586a') {
  ctx.beginPath();
  ctx.moveTo(x + 5, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - 5);
  ctx.lineTo(x + w - 5, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + 5);
  ctx.closePath();
  ctx.fillStyle = '#061626ee'; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke();
}

function polyline(ctx: CanvasRenderingContext2D, path: Point[]) {
  ctx.beginPath(); ctx.moveTo(path[0].x, path[0].y);
  for (const point of path.slice(1)) ctx.lineTo(point.x, point.y);
}

function actorPose(atlases: ActorAtlases, actor: ActorArt, time: number, animation?: { walk?: number; roll?: Frame['roll']; armed?: boolean }) {
  const kind = actor.kind;
  const size = sizes[kind];
  const heading = animation?.roll?.heading ?? actor.aim;
  const direction = Math.round(heading / (Math.PI / 4)) & 7;
  const vertical = direction === 2 || direction === 6;
  const diagonal = direction % 2 === 1;
  const north = direction >= 5 ? 1 : 0;
  const flip = direction >= 3 && direction <= 5;
  const moving = actor.stride > .17;
  let atlas = atlases.crew, row = 0, frame = actor.pose ?? 0;
  let squash = 1, tint = actor.hit > 0 ? 1.6 : 1;
  const strideFrame = Math.floor((actor.poseTime ?? time) * 9) % 2;
  if (kind === 'starTick' || kind === 'coralHopper' || kind === 'rimeSkitter') {
    const grounded = actor.fallen !== undefined && actor.fallen >= balance.fallen.collapse * .42;
    const directional = !grounded && (vertical || diagonal);
    const beat = (actor.poseTime ?? time) * 34;
    return { atlas: atlases.swarm, row: swarmRows[kind] + (directional ? 3 : 0),
      frame: grounded ? 3 : directional ? (diagonal ? 2 : 0) + north : moving ? 1 + Math.floor(beat / Math.PI) % 2 : 0,
      size, anchor: size * 47 / 128, lift: moving && actor.fallen === undefined ? Math.abs(Math.sin(beat)) * 1.8 : 0,
      flip, squash: directional && moving && actor.fallen === undefined ? 1 - Math.abs(Math.sin(beat)) * .11 : 1,
      angle: 0, tint, groundRatio: enemyGroundRatio[kind][grounded ? 'falling' : 'upright'] };
  }
  const roll = animation?.roll;
  const walk = animation?.walk;
  if (animation?.armed && (kind === 'solori' || kind === 'kommi')) {
    atlas = kind === 'solori' ? atlases.soloriArmed : atlases.kommiArmed;
    row = explorerRows[direction];
    frame = walk === undefined || walk % 3 === 0 ? 0 : walk < 3 ? 1 : 2;
  } else if (kind === 'solori') {
    if (diagonal) {
      atlas = atlases.diagonalSolori; row = north + (roll ? 2 : 0);
      frame = roll ? [0, 1, 1, 2, 2, 3][roll.frame] : actor.pose ? 3 : walk === undefined ? 0 : [0, 1, 1, 0, 2, 2][walk];
    } else if (vertical) {
      atlas = atlases.verticalSolori;
      row = north + (roll ? 2 : 0);
      frame = roll?.frame ?? (actor.pose ? 5 : walk === undefined ? 0 : [1, 2, 2, 3, 4, 4][walk]);
    } else if (roll || (!actor.pose && walk !== undefined)) {
      atlas = atlases.locomotion;
      row = roll ? 1 : 0;
      frame = roll?.frame ?? walk ?? 0;
    }
  } else if (kind === 'kommi') {
    atlas = atlases.kommi;
    row = explorerRows[direction];
    frame = roll ? 3 : walk !== undefined ? (walk < 3 ? 1 : 2) : moving ? 1 + strideFrame : 0;
    if (actor.pose && !roll) squash = .88;
  } else if (kind === 'mite' || kind === 'boar') {
    const species = kind === 'mite' ? 0 : 1;
    atlas = diagonal ? atlases.diagonalMonsters : vertical ? atlases.verticalMonsters : atlases.crew;
    row = diagonal || vertical ? species * 2 + north : species + 1;
    frame = actor.pose ?? (moving ? (kind === 'boar' && !diagonal ? 0 : 1) + strideFrame : 0);
  } else {
    row = newKinds.indexOf(kind);
    atlas = atlases.enemies;
    frame = actor.pose ?? (moving ? strideFrame + 1 : 0);
    if (diagonal || vertical) {
      atlas = atlases.enemyDirections;
      frame = (diagonal ? 2 : 0) + north;
      if (actor.pose) { squash = .86; tint *= 1.18; }
    }
  }
  let artScale = 1;
  if (kind !== 'solori' && kind !== 'kommi') {
    const species = kind === 'mite' ? 0 : kind === 'boar' ? 1 : 2 + newKinds.indexOf(kind);
    const { span, scale } = normalizedEnemyScale(atlases, species, atlas, row, frame, squash);
    artScale = scale;
    if (actor.fallen !== undefined) {
      const widest = Math.max(...[0, 1, 2, 3].map(i => {
        const measure = silhouette(atlases.fallen, species, i);
        return Math.max(measure.width, measure.height);
      }));
      artScale = Math.min(1, span / widest);
      atlas = atlases.fallen; row = species;
      frame = Math.min(3, Math.floor(actor.fallen / balance.fallen.collapse * 4));
      squash = 1; tint = 1;
    }
  }
  const steady = (kind === 'scout' || kind === 'sentinel') && actor.pose === 3;
  const lift = steady || roll || walk !== undefined || actor.fallen !== undefined ? 0 : moving ? Math.abs(Math.sin(time * 15)) * 2 : Math.sin(time * 4) * .65;
  const anchor = kind === 'mite' ? 15 : size * .42;
  const angle = kind === 'kommi' && roll ? Math.sin((roll.frame + .5) / 6 * Math.PI) * .36 : 0;
  const groundRatio = kind === 'solori' || kind === 'kommi'
    ? explorerGroundRatio[kind][roll && (kind === 'kommi' || roll.frame < 5) ? 'roll' : 'upright']
    : enemyGroundRatio[kind][actor.fallen === undefined ? 'upright' : 'falling'];
  return { atlas, row, frame, size: size * artScale, anchor: anchor * artScale, lift, flip, squash, angle, tint, groundRatio };
}

type ActorPose = ReturnType<typeof actorPose>;

function actorCenter(actor: ActorArt, pose: ActorPose) {
  return { x: actor.x + Math.sin(pose.angle) * pose.anchor * (pose.flip ? -1 : 1),
    y: actor.y - pose.lift - Math.cos(pose.angle) * pose.anchor * pose.squash };
}

function makeActorPainter() {
  const atlasIds = new WeakMap<CanvasImageSource, number>();
  const cells = new Map<string, CanvasRenderingContext2D>();
  let nextId = 0;
  return (ctx: CanvasRenderingContext2D, actor: ActorArt, pose: ActorPose, light = 1) => {
    const center = actorCenter(actor, pose);
    const tint = Math.round(pose.tint * light * 32) / 32;
    ctx.save(); ctx.translate(center.x, center.y);
    ctx.scale(pose.flip ? -1 : 1, pose.squash);
    if (pose.angle) ctx.rotate(pose.angle);
    ctx.globalAlpha *= corpseOpacity(actor);
    if (tint === 1) sprite(ctx, pose.atlas, pose.row, pose.frame, 0, 0, pose.size);
    else {
      let id = atlasIds.get(pose.atlas);
      if (id === undefined) { id = nextId++; atlasIds.set(pose.atlas, id); }
      const key = `${id}/${pose.row}/${pose.frame}/${tint}`;
      let cell = cells.get(key);
      if (cell) cells.delete(key);
      else {
        // Reuse the bounded cache so drawing a crowd does not run a separate Canvas filter per sprite.
        if (cells.size >= 128) {
          const oldest = cells.keys().next().value!;
          cell = cells.get(oldest)!;
          cells.delete(oldest);
          cell.clearRect(0, 0, PAD, PAD);
        } else cell = surface(PAD, PAD);
        cell.filter = `brightness(${tint})`;
        cell.drawImage(pose.atlas, pose.frame * PAD, pose.row * PAD, PAD, PAD, 0, 0, PAD, PAD);
      }
      cells.set(key, cell);
      sprite(ctx, cell.canvas, 0, 0, 0, 0, pose.size);
    }
    ctx.restore();
  };
}

function drawActorShadow(shadows: SpriteShadows, actor: ActorArt, pose: ActorPose, alpha = 1) {
  const facing = pose.flip ? -1 : 1;
  const lyingDown = actor.fallen !== undefined && pose.frame >= 2;
  shadows.sprite(pose.atlas, actorCenter(actor, pose), pose.size, [pose.row, pose.frame], {
    angle: pose.angle, scaleX: facing, scaleY: pose.squash, scaleInScreenAxes: true, flat: lyingDown,
    opacity: .7 * alpha * corpseOpacity(actor), groundRatio: pose.groundRatio,
  });
}

function corpseOpacity(actor: ActorArt) {
  const { duration, collapse } = balance.fallen;
  return actor.fallen === undefined ? 1 : Math.max(0, Math.min(1, (duration - actor.fallen) / (duration - collapse)));
}

function drawHealth(ctx: CanvasRenderingContext2D, player: Point, hp: number) {
  const x = player.x - 17, y = player.y + 10;
  ctx.fillStyle = '#091728'; ctx.fillRect(x, y, 34, 6);
  ctx.fillStyle = '#435971'; ctx.fillRect(x + 1, y + 1, 32, 4);
  ctx.fillStyle = hp > 28 ? '#86ddbf' : '#ff937a';
  ctx.fillRect(x + 1, y + 1, Math.round(32 * hp / balance.player.health), 4);
}

function gunPose(atlases: OutpostAtlases, frame: Frame) {
  const { player, reload, swapping, slash } = frame;
  const item = swapping ? (swapping.progress < .5 ? swapping.from : swapping.to) : frame.knifeEquipped ? 'knife' : frame.selected;
  const gun = frame.guns[item === 'knife' ? frame.selected : item];
  const stats = weapons[gun.weapon];
  const blade = !!slash || item === 'knife' || stats.mode === 'melee';
  const lean = blade || reload === undefined ? 0 : Math.sin(reload * Math.PI);
  const bob = player.stride > .17 ? Math.sin(frame.time * 17) * .85 : 0;
  const drawn = swapping ? Math.abs(1 - swapping.progress * 2) : 1;
  const swingProgress = slash?.progress ?? (swapping?.from === 'knife' ? 1 : .5);
  const swing = (slash?.direction ?? 1) *
    (-knife.arc * 1.35 + (1 - (1 - swingProgress) ** 2) * knife.arc * 2.8) * (1 - (slash?.settle ?? 0));
  const bladeWeapon = slash?.weapon ?? (stats.mode === 'melee' ? gun.weapon : undefined);
  const [atlas, row, cell] = blade && !bladeWeapon ? [atlases.armory, ...knife.cell] as const : inventoryArt(atlases, bladeWeapon ?? gun.weapon);
  const size = blade ? bladeWeapon ? 39 : 28 : weaponPose(gun.weapon).size;
  const age = frame.actionTime - gun.firedAt;
  const heading = slash?.heading ?? player.aim;
  const pose = heldPose(player, heading, gun.weapon, blade ? Infinity : age, lean, drawn, bob);
  const projection = blade ? { ...yawProjection(heading + swing), depthPerPixel: 0 } : pose;
  const center = blade ? size * .29 + 3 : pose.center;
  return { atlas, row, cell, size, pose, projection, drawn, stats, center, gun, blade };
}

function drawGun(ctx: CanvasRenderingContext2D, frame: Frame, art: ReturnType<typeof gunPose>) {
  const { reload } = frame;
  const { atlas, row, cell, size, pose, projection, drawn, stats, center, blade } = art;
  ctx.save();
  ctx.globalAlpha = drawn;
  ctx.translate(pose.mount.x, pose.mount.y);
  ctx.rotate(projection.angle); ctx.scale(1, pose.side);
  projectedGun(ctx, atlas, row, cell, center, size, projection);
  if (!blade && stats.mode === 'ballistic' && pose.recoil > .35) {
    ctx.globalAlpha *= Math.min(1, pose.recoil * 1.15);
    const receiver = pose.center - size * .15 - pose.recoil * 1.65;
    const point = projectBarrelPoint(pose, receiver, -2);
    ctx.fillStyle = '#241d26'; ctx.fillRect(point.x, point.y, Math.max(2, size * .13) * pose.scale, 2.5);
    ctx.fillStyle = stats.color; ctx.fillRect(point.x + .7, point.y + .6, Math.max(1, size * .065) * pose.scale, .9);
    ctx.globalAlpha = drawn;
  }
  if (!blade && reload !== undefined && reload > .17 && reload < .78) {
    const eject = (reload - .17) / .37;
    const outgoing = eject < 1;
    const travel = outgoing ? Math.min(1, eject * 1.3) : Math.max(0, 1 - (reload - .54) / .24);
    const point = projectBarrelPoint(pose, 9 - travel * 6, 4 + travel * 12);
    ctx.translate(point.x, point.y); ctx.rotate(travel * (outgoing ? -.8 : .4));
    ctx.globalAlpha = outgoing ? 1 - travel * .75 : 1;
    ctx.fillStyle = '#243340'; ctx.fillRect(-2, -1, 4, 8);
    ctx.fillStyle = outgoing ? '#8c9ca4' : stats.color; ctx.fillRect(-1, 0, 2, 5);
  }
  ctx.restore();
  if (!blade && drawn > 0) {
    const flash = frame.muzzleLights.find(light => light.gun === art.gun);
    if (flash) drawMuzzleFlash(ctx, flash, art);
  }
}

function drawArmedPlayer(ctx: CanvasRenderingContext2D, frame: Frame, body: ActorPose, weapon: ReturnType<typeof gunPose>, hands: HTMLImageElement) {
  const { player } = frame;
  const { size, pose, projection, center, blade } = weapon;
  const bodyPoint = actorCenter(player, body);
  const cuffs = cuffPixels[player.kind][body.row as 0 | 1 | 2 | 3 | 4].map(([x, y]) => ({
    x: bodyPoint.x + (x - PAD / 2) * body.size / PAD * (body.flip ? -1 : 1),
    y: bodyPoint.y + (y - PAD / 2) * body.size / PAD,
  }));
  const gripPoint = ([x, y]: readonly [number, number]) => {
    const local = projectBarrelPoint(projection, center + (x - PAD / 2) * size / PAD, (y - PAD / 2) * size / PAD * pose.side);
    return onRay(onRay(pose.mount, projection.angle, local.x), projection.angle + Math.PI / 2, local.y);
  };
  const main = gripPoint(blade ? [28, 64] : weaponPose(weapon.gun.weapon).grip);
  const other = gripPoint(blade ? [4, 67] : weaponPose(weapon.gun.weapon).support);
  const switchHands = distance(cuffs[1], main) + distance(cuffs[0], other) < distance(cuffs[0], main) + distance(cuffs[1], other);
  const wrist = cuffs[switchHands ? 1 : 0], farWrist = cuffs[switchHands ? 0 : 1];
  const support = blade ? onRay(farWrist, Math.PI / 2, 3.4) : other;
  const handCell = (player.kind === 'kommi' ? 1 : 0) * PAD;

  function arm(from: Point, to: Point, thickness: number) {
    const reach = distance(from, to);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const seam = Math.max(.5, reach - thickness * .42);
    ctx.save(); ctx.translate(from.x, from.y); ctx.rotate(angle);
    // Stretch the sleeve to meet the grip while preserving the hand proportions.
    ctx.drawImage(hands, handCell + 8, 24, 37, 80, -1.5, -thickness / 2, seam + 1.5, thickness);
    ctx.drawImage(hands, handCell + 45, 24, 75, 80, seam, -thickness / 2, thickness * .94, thickness);
    ctx.restore();
  }

  arm(farWrist, support, 6.2);
  drawGun(ctx, frame, weapon);
  arm(wrist, main, 7);
}

function drawSlash(ctx: CanvasRenderingContext2D, frame: Frame) {
  if (!frame.slash) return;
  const { heading, progress, direction, weapon } = frame.slash;
  const spec = weapon ? weapons[weapon] : { range: knife.reach, arc: knife.arc, color: knife.color };
  const trail = progress - knife.windup / knife.duration;
  if (trail < 0 || trail > .56) return;
  const { x, y } = frame.player;
  const radius = spec.range * (.76 + Math.min(1, trail * 3) * .24);
  const arc = spec.arc ?? knife.arc;
  const start = heading - direction * arc;
  const angle = start + direction * Math.min(1, trail * 3.6) * arc * 2;
  ctx.save();
  ctx.globalAlpha = (1 - trail / .56) * .8;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath(); ctx.arc(x, y - 5, radius - i * 3, start, angle, direction < 0);
    ctx.strokeStyle = i === 0 ? '#e3fff9' : spec.color;
    ctx.lineWidth = i === 0 ? 2 : 1;
    ctx.stroke();
  }
  ctx.restore();
}

function inventoryArt(atlases: OutpostAtlases, weapon: Weapon): [HTMLImageElement, number, number] {
  if (weapon === 'medical') return [atlases.devices, 1, 0];
  const { cell: [row, cell], atlas } = weapons[weapon];
  if (atlas === 'expansion') return [atlases.equipment, row, cell];
  return [row === 0 ? atlases.gear : atlases.armory, 0, cell];
}

function supportIcon(atlases: OutpostAtlases, kind: SupportKind): [HTMLImageElement, number, number] {
  if (kind === 'ammo' || kind === 'life' || kind === 'armor') return [atlases.equipment, 2, kind === 'ammo' ? 0 : kind === 'life' ? 1 : 2];
  return [atlases.armory, 1, kind === 'turret' ? 0 : kind === 'drone' ? 1 : 2];
}

function propSprite(prop: PropArt) {
  const crate = prop.kind === 'crate';
  return { x: prop.x, y: prop.y - (crate ? 7 : 14), size: crate ? 42 : 41, cell: [0, crate ? 0 : 1] as const };
}

function drawProp(ctx: CanvasRenderingContext2D, atlas: CanvasImageSource, prop: PropArt, light: number) {
  const { x, y, size, cell } = propSprite(prop);
  ctx.save();
  ctx.filter = `brightness(${prop.hit > 0 ? Math.min(1.54, light * 1.9) : light})`;
  sprite(ctx, atlas, ...cell, x, y, size);
  ctx.restore();
}

function drawPropHealth(ctx: CanvasRenderingContext2D, prop: PropArt, camera: Box) {
  if (prop.health === 1) return;
  const { x, y } = projectToScreen(prop, camera);
  ctx.fillStyle = '#141e2cb0'; ctx.fillRect(x - 10, y + 8, 20, 3);
  ctx.fillStyle = prop.kind === 'crate' ? '#eeb584' : '#acecfa'; ctx.fillRect(x - 10, y + 8, Math.round(20 * prop.health), 2);
}

function gatePanels(gate: Box, opening: number): Box[] {
  const { x, y, width, height } = gate;
  if (opening >= 1) return [];
  if (width > height) {
    const length = width * (1 - opening) / 2;
    return [{ x, y, width: length, height }, { x: x + width - length, y, width: length, height }];
  }
  const length = height * (1 - opening) / 2;
  return [{ x, y, width, height: length }, { x, y: y + height - length, width, height: length }];
}

function drawMap(ctx: CanvasRenderingContext2D, frame: Frame, layer: NonNullable<Frame['mapLayer']>, camera: Box,
  wasSeen: (point: Point) => boolean, contour: Path2D, stage: ExpeditionMap) {
  const { floor, world, mapWallEdges, gate, gateCenter, landing, relay, lift } = stage;
  const local = sceneText[frame.language];
  const names = frame.language === 'en' ? explorerNamesEn : explorerNames;
  const overlay = layer.content === 'overlay';
  ctx.save();
  ctx.globalAlpha *= layer.opacity * (overlay ? .20 : 1);
  if (!overlay) {
    ctx.fillStyle = '#020b1dad'; ctx.fillRect(0, 0, width, height);
    panel(ctx, 95, 23, 290, 225);
    text(ctx, local(`${stage.title} · 지형도`, `${stage.titleEn} · Map`), 109, 39, 13);
  }
  const scale = overlay ? .205 : Math.min(260 / world.width, 177 / world.height);
  const anchor = projectToScreen(frame.player, camera);
  const x = overlay ? anchor.x - frame.player.x * scale : (width - world.width * scale) / 2;
  const y = overlay ? anchor.y - frame.player.y * scale : 55;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.clip(contour, 'evenodd');
  ctx.fillStyle = overlay ? '#96dbf3' : '#254b62';
  floor.forEach((row, r) => row.forEach((open, c) => {
    if (!open || !wasSeen({ x: (c + .5) * tileSize, y: (r + .5) * tileSize })) return;
    ctx.fillRect(c * tileSize - 6, r * tileSize - 6, tileSize + 12, tileSize + 12);
  }));
  ctx.restore();
  const project = (point: Point) => ({ x: x + point.x * scale, y: y + point.y * scale });
  ctx.strokeStyle = overlay ? '#ffe4b4' : '#eac395';
  ctx.lineWidth = overlay ? 1.45 : 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const edge of mapWallEdges) {
    if (!wasSeen(edge.face)) continue;
    const from = project(edge.from), to = project(edge.to);
    ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
  }
  ctx.stroke();
  if (frame.gateTravel < 1) {
    ctx.strokeStyle = '#ff9779';
    ctx.beginPath();
    const across = gate.width > gate.height;
    const length = across ? gate.width : gate.height;
    const pointAt = (offset: number) => across ? { x: gate.x + offset, y: gateCenter.y } : { x: gateCenter.x, y: gate.y + offset };
    for (let at = 0; at < length; at += 16) {
      const end = Math.min(at + 12, length);
      const mark = pointAt((at + end) / 2);
      if (!wasSeen(mark)) continue;
      const from = project(pointAt(at)), to = project(pointAt(end));
      ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y);
    }
    ctx.stroke();
  }
  const markers: [Point, string, string][] = [[frame.player, names[frame.player.kind], '#ffb46b']];
  if (frame.ally && frame.ally.hp > 0) markers.push([frame.ally, names[frame.ally.kind], '#9ef3c4']);
  const copy = getStageCopy(stage, frame.language);
  markers.push([landing, copy.arrival, ICE], [relay, copy.relay, AMBER], [lift, copy.exit, ICE]);
  if ('stations' in stage) {
    for (const point of stage.stations) markers.push([point, local(point.name, point.nameEn),
      frame.completedStations.has(point) ? '#9ef3c4' : point.required ? AMBER : '#cfadff']);
  }
  if (frame.resident) markers.push([frame.resident, local('구조 대상', 'Resident'), '#ffd3f3']);
  for (const point of frame.supplies) markers.push([point, local('보급품', 'Supplies'), '#9ef3c4']);
  const labels: Box[] = [];
  ctx.font = `8px ${FONT}`;
  for (const [point, label, color] of markers) {
    if (point !== frame.player && !wasSeen(point)) continue;
    const pos = project(point);
    ctx.fillStyle = color; ctx.fillRect(pos.x - 2.5, pos.y - 2.5, 5, 5);
    if (overlay) continue;
    const breadth = ctx.measureText(label).width + 4;
    const options = point === frame.player ? [12, -9, 21, -18] : [-9, 12, -18, 21];
    for (const offset of options) {
      const labelY = pos.y + offset, left = pos.x - breadth / 2;
      if (labelY < 49 || labelY > 225 || labels.some(box => Math.abs(box.y - labelY) < 9 &&
        left < box.x + box.width && left + breadth > box.x)) continue;
      labels.push({ x: left, y: labelY, width: breadth, height: 9 });
      text(ctx, label, pos.x, labelY, 8, color, 'center');
      break;
    }
  }
  if (!overlay) {
    text(ctx, local('실선 벽 · 빈 공간 미탐험', 'Solid lines are walls'), 109, 236, 9, '#eac395');
    text(ctx, local('TAB · 오버레이', 'TAB · Overlay'), 371, 236, 9, '#89aebf', 'right');
  }
  ctx.restore();
}

function drawLoadoutHud(ctx: CanvasRenderingContext2D, frame: Frame, atlases: OutpostAtlases) {
  const local = sceneText[frame.language], english = frame.language === 'en';
  {
    const kind = frame.support.selected;
    const x = 9, y = height - 43;
    panel(ctx, x, y, 171, 33, '#8ee4c9');
    const [supportArt, supportRow, supportCell] = supportIcon(atlases, kind);
    sprite(ctx, supportArt, supportRow, supportCell, x + 17, y + 16, 24);
    text(ctx, (kind === 'armor' ? '' : 'Q  ') + local(supportSpecs[kind].name, supportNamesEn[kind]), x + 35, y + 12, 9, '#c4f8e8');
    if (kind === 'turret' || kind === 'drone') {
      const deploying = kind === 'turret' ? frame.turretDeploy : undefined;
      const ratio = deploying?.progress ?? frame.support.chargeRatio(kind);
      text(ctx, deploying ? local('설치', 'Set') + ` ${Math.floor(ratio * 100)}%` : `${Math.ceil(ratio * 100)}%`, x + 35, y + 23, 8, '#a5c7d4');
      ctx.fillStyle = '#253e50'; ctx.fillRect(x + 76, y + 21, 82, 3);
      ctx.fillStyle = ratio < .2 ? '#efb975' : '#8ee4c9'; ctx.fillRect(x + 76, y + 21, 82 * ratio, 3);
    } else {
      const detail = kind === 'armor' ? local('받는 피해 −30%', '30% less damage') : `×${frame.support.stock}`;
      text(ctx, detail, x + 35, y + 23, 8, '#a5c7d4');
    }
  }
  for (const [index, slot] of slots.entries()) {
    const gun = frame.guns[slot], stats = weapons[gun.weapon];
    const x = 227 + index * 125, y = height - 43;
    const active = frame.swapping?.to ?? (frame.knifeEquipped ? undefined : frame.selected);
    panel(ctx, x, y, 119, 33, active === slot ? stats.color : '#31586a');
    const [atlas, row, cell] = inventoryArt(atlases, gun.weapon);
    sprite(ctx, atlas, row, cell, x + 15, y + 14, 21);
    text(ctx, index === 0 ? local('좌', 'L') : local('우', 'R'), x + 15, y + 27, 7, '#a5bbc6', 'center');
    text(ctx, local(stats.name, stats.nameEn), x + 29, y + 11, english ? 8 : 10, stats.color);
    text(ctx, local('예비', 'Mag') + ` ${gun.spare}`, x + 112, y + 11, 7, '#9ebccb', 'right');
    if (frame.swapping?.to === slot) {
      text(ctx, local('전환 중', 'Swap'), x + 29, y + 23, 8, '#cfe3ef');
      ctx.fillStyle = stats.color; ctx.fillRect(x + 61, y + 23, 47 * frame.swapping.progress, 2);
    } else if (gun.reloadAt !== undefined) {
      const progress = (frame.actionTime - gun.reloadAt) / stats.reload;
      text(ctx, local('재장전', 'Reload'), x + 29, y + 23, 8, '#cfe3ef');
      ctx.fillStyle = '#26495d'; ctx.fillRect(x + 59, y + 23, 49, 3);
      ctx.fillStyle = stats.color; ctx.fillRect(x + 59, y + 23, Math.round(49 * progress), 3);
    } else if (stats.mode === 'melee') {
      text(ctx, local('근접 공격', 'Melee'), x + 29, y + 23, 8, '#a5c7d4');
    } else {
      const gap = Math.min(7, 79 / stats.capacity);
      for (let i = 0; i < stats.capacity; i++) {
        ctx.fillStyle = i < gun.ammo ? stats.color : '#26495d'; ctx.fillRect(x + 30 + i * gap, y + 19, gap * .59, 7);
      }
    }
  }
}

function drawHud(ctx: CanvasRenderingContext2D, frame: Frame, camera: Box, atlases: OutpostAtlases,
  wasSeen: (point: Point) => boolean, contour: Path2D, stage: ExpeditionMap) {
  const powered = frame.phase === 'evacuate' || frame.phase === 'cleared';
  const local = sceneText[frame.language], english = frame.language === 'en';
  panel(ctx, 9, 9, 132, 23);
  text(ctx, stage.id, 17, 20, 12, ICE);
  text(ctx, local(stage.title, stage.titleEn), 43, 20, english ? 9 : 13, '#effaff', 'left', 89);
  const lamp = frame.flashlightOn ? '#a1eced' : '#7895a3';
  panel(ctx, 145, 9, 40, 23, frame.flashlightOn ? '#53868e' : '#31586a');
  text(ctx, 'F', 151, 20.5, 10, lamp);
  ctx.fillStyle = lamp; ctx.fillRect(162, 19, 6, 4);
  if (frame.flashlightOn) {
    ctx.beginPath(); ctx.moveTo(168, 20); ctx.lineTo(179, 15); ctx.lineTo(179, 26); ctx.lineTo(168, 22);
    ctx.closePath(); ctx.fillStyle = '#a1eced8c'; ctx.fill();
  }
  let effectX = 9;
  for (const status of frame.player.statuses ?? []) {
    const spec = statusSpecs[status.kind];
    panel(ctx, effectX, 37, 56, 16, spec.color);
    text(ctx, `${local(spec.name, statusNamesEn[status.kind])} ${status.level} · ${Math.ceil(status.until - frame.time)}${local('초', 's')}`, effectX + 4, 45, 8, spec.color);
    effectX += 59;
  }

  const sector = stage.id === '1-4' ? stage.terrainPatches.find(({ x, y, width, height }) =>
    frame.player.x >= x && frame.player.x < x + width && frame.player.y >= y && frame.player.y < y + height) : undefined;
  panel(ctx, 312, 9, 159, frame.phase === 'defense' || sector ? 47 : 38);
  text(ctx, getStageCopy(stage, frame.language).mission, 324, 19, 9, '#9ab9ca');
  const stationsLeft = 'stations' in stage ? requiredStationsRemaining(stage.stations, frame.completedStations) : 0;
  const goal = powered && distance(frame.player, stage.lift) < 95 && frame.crew?.some(pilot => distance(pilot.player, stage.lift) >= 65) ?
    local('출구에서 동료 기다리기', 'Wait for your crew')
    : stage.id === '1-1' ? powered ? local('지하 관측소행 승강기로 이동', 'Reach the observatory lift')
      : frame.phase === 'defense' ? local('전력 복구 중 · 발전기 방어', 'Defend the generator') : local('중앙 발전기의 회로 복구', 'Repair the generator')
    : stage.id === '1-3' ? powered ? local('발사대의 구조 셔틀로 이동', 'Reach the rescue shuttle')
      : frame.phase === 'defense' ? local('항로 전송 중 · 관제탑 방어', 'Defend the control tower')
      : stationsLeft === 0 ? local('관제탑에서 항로 주파수 교정', 'Calibrate the signal') : local('안테나 연결', 'Antennas') + ` ${2 - stationsLeft} / 2`
    : stage.id === '1-4' ? powered ? local('동쪽 구조 셔틀로 이동', 'Reach the east shuttle')
      : frame.phase === 'defense' ? local('신호 전송 중 · 중계기 방어', 'Defend the rescue relay')
      : stationsLeft === 0 ? local('동쪽 중계기에서 신호 전송', 'Send the rescue signal') : local('온실·하역장 복구', 'Systems repaired') + ` ${2 - stationsLeft} / 2`
    : frame.resident?.state === 'following' ? frame.resident.hiding ? local('주민이 기다리는 동안 길 확보', 'Clear the path') : local('주민과 비상 승강기로 이동', 'Escort the resident to the lift')
      : frame.resident?.state === 'ready' ? local('대피실로 돌아가 주민 데리기', 'Return to the shelter')
        : frame.resident?.state === 'sheltered' ? local('배전실에서 비상 전력 전환', 'Reroute emergency power') : local('대피실에서 구조 신호 확인', 'Find the shelter');
  text(ctx, goal, 324, 33, english ? 10 : 12, powered ? '#92ecc9' : '#f4fbfb');
  if (frame.phase === 'defense') {
    ctx.fillStyle = '#263f51'; ctx.fillRect(324, 46, 135, 3);
    ctx.fillStyle = AMBER; ctx.fillRect(324, 46, Math.round(135 * frame.charge), 3);
  } else if (sector) {
    const name = local(sectorNames[sector.theme], sectorNamesEn[sector.theme]);
    text(ctx, sector.theme === 'observation' ? name + local(' · 방어 시간 단축', ' · Shorter defense') : name, 324, 47, english ? 8 : 9, '#a5c9cc');
  }

  drawLoadoutHud(ctx, frame, atlases);

  if (frame.notice && frame.mapMode === 'off' && !frame.challenge && frame.phase !== 'cleared' && frame.phase !== 'defeated') {
    panel(ctx, 68, 194, 344, 23, '#6f898c'); text(ctx, frame.notice, 240, 206, 10, '#e8f9f6', 'center');
  }
  if (frame.mapLayer) drawMap(ctx, frame, frame.mapLayer, camera, wasSeen, contour, stage);
  if (frame.externalResult || frame.phase !== 'cleared' && frame.phase !== 'defeated') return;
  ctx.fillStyle = '#01091cc9'; ctx.fillRect(0, 0, width, height);
  panel(ctx, 112, 65, 256, 134, frame.phase === 'cleared' ? '#95dfcc' : '#be766f');
  text(ctx, local('별길 탐사대', 'Startrail Crew') + `  /  ${stage.id}`, 240, 85, 11, ICE, 'center');
  text(ctx, frame.phase === 'cleared' ? local('구조 성공 · 첫 항로 복구', 'Expedition complete') : local('탐사 종료', 'Expedition ended'), 240, 106, 22, '#ffffff', 'center');
  text(ctx, local(`${Math.floor(frame.missionTime)}초  ·  퇴치 ${frame.missionKills}마리`, `${Math.floor(frame.missionTime)}s  ·  ${frame.missionKills} defeated`), 240, 134, 12, '#b8d6e2', 'center');
  if (frame.phase === 'cleared') {
    ctx.strokeStyle = '#88f4d2'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(204, 152); ctx.quadraticCurveTo(240, 133, 276, 152); ctx.stroke();
    for (const x of [204, 276]) { ctx.fillStyle = '#c2f8e1'; ctx.beginPath(); ctx.arc(x, 152, 3.5, 0, Math.PI * 2); ctx.fill(); }
  }
  const { x, y, width: w, height: h } = restartArea;
  const action = frame.phase === 'defeated' ? getStageCopy(stage, frame.language).retry : local('다시 탐사', 'New expedition');
  panel(ctx, x, y, w, h, '#7bd2dd'); text(ctx, `${action}   ↵`, x + w / 2, y + h / 2, 12, ICE, 'center');
}

function drawBallistics(ctx: CanvasRenderingContext2D, frame: Frame) {
  for (const bullet of frame.bullets) {
    const head = { x: bullet.x, y: bullet.y - bullet.lift };
    const trail = onRay(head, bullet.heading + Math.PI, Math.min(bullet.traveled, 21));
    const streak = ctx.createLinearGradient(trail.x, trail.y, head.x, head.y);
    streak.addColorStop(0, '#f5b75c00'); streak.addColorStop(.38, '#f5b75c62'); streak.addColorStop(1, '#ffe1ad');
    ctx.lineWidth = 1.65; ctx.strokeStyle = streak;
    polyline(ctx, [trail, head]); ctx.stroke();
    const rear = onRay(head, bullet.heading + Math.PI, Math.min(bullet.traveled, 2.8));
    ctx.lineWidth = 1.65; ctx.strokeStyle = bullet.impact.color;
    polyline(ctx, [rear, head]); ctx.stroke();
    if (bullet.traveled < 2.8) {
      ctx.fillStyle = bullet.impact.color; ctx.fillRect(head.x - .75, head.y - .75, 1.5, 1.5);
    }
  }
  for (const piece of frame.spentMetal) {
    const casing = piece.kind === 'case';
    ctx.save();
    ctx.globalAlpha = Math.min(1, (2.4 - piece.age) * 2);
    ctx.translate(Math.round(piece.x), Math.round(piece.y - piece.z)); ctx.rotate(piece.angle);
    ctx.fillStyle = casing ? '#bd8950' : '#a99a89'; ctx.fillRect(-1, -1, casing ? 4 : 3, 2);
    ctx.fillStyle = casing ? '#f1cb85' : '#d3c9b0'; ctx.fillRect(-1, -1, casing ? 3 : 2, 1);
    ctx.restore();
  }
}

function drawSupport(ctx: CanvasRenderingContext2D, frame: Frame, atlases: OutpostAtlases,
  visible: (point: Point) => boolean, outline: ReturnType<typeof makeOutliner>) {
  const preview = frame.turretDeploy;
  if (preview) {
    const { point, heading, progress, valid } = preview;
    const pose = supportPose(point, heading, 'turret', frame.time, -Infinity);
    ctx.save();
    ctx.globalAlpha = .32 + progress * .25;
    if (!valid) ctx.filter = 'sepia(1) saturate(4) hue-rotate(306deg)';
    const base = turretBaseCenter(point);
    sprite(ctx, atlases.devices, 0, 0, base.x, base.y, turretArt.baseSize);
    drawTurretBarrel(ctx, atlases.devices, pose);
    ctx.restore();
    ctx.fillStyle = '#101d2c'; ctx.fillRect(point.x - 16, point.y + 7, 32, 5);
    ctx.fillStyle = '#435b64'; ctx.fillRect(point.x - 15, point.y + 8, 30, 3);
    ctx.fillStyle = valid ? '#a1f5ce' : '#ff9885'; ctx.fillRect(point.x - 15, point.y + 8, 30 * progress, 3);
  }
  for (const unit of frame.devices) {
    if (!visible(unit)) continue;
    const { kind } = unit;
    const turret = kind === 'turret';
    const pose = supportPose(unit, unit.heading, kind, frame.time, unit.firedAt);
    ctx.save();
    if (unit.hitUntil > frame.time) ctx.filter = 'brightness(1.32) saturate(1.25)';
    if (turret) {
      const base = turretBaseCenter(unit);
      if (frame.selection?.kind === 'turret') outline(ctx, atlases.devices, 0, 0, base.x, base.y, turretArt.baseSize);
      else sprite(ctx, atlases.devices, 0, 0, base.x, base.y, turretArt.baseSize);
      drawTurretBarrel(ctx, atlases.devices, pose);
    } else {
      ctx.translate(pose.mount.x, pose.mount.y);
      ctx.rotate(pose.angle);
      ctx.scale(pose.scale, 1);
      ctx.translate(pose.center, 0);
      ctx.rotate(-Math.PI / 2);
      sprite(ctx, atlases.devices, 0, 2, 0, 0, 34);
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 10.5, -1);
        ctx.rotate(side * frame.time * (frame.time < unit.readyAt ? 10 : 27));
        sprite(ctx, atlases.devices, 0, 3, 0, 0, 12);
        ctx.restore();
      }
      if (frame.time >= unit.readyAt) {
        const glow = ctx.createRadialGradient(0, 6.7, 1, 0, 6.7, 8);
        glow.addColorStop(0, '#c5fff787'); glow.addColorStop(1, '#82f3ff00');
        ctx.fillStyle = glow; ctx.fillRect(-8, -2, 16, 17);
      }
    }
    ctx.restore();
    const charge = unit.charge;
    const y = unit.y + 6;
    ctx.fillStyle = '#111d2e'; ctx.fillRect(unit.x - 12, y, 24, 4);
    ctx.fillStyle = charge < .2 ? '#efb975' : '#8ee4c9'; ctx.fillRect(unit.x - 11, y + 1, 22 * charge, 2);
  }
  for (const flare of frame.flares) {
    const { base: point, lift, rotation, airborne } = flarePoseAt(flare, frame.time);
    if (!visible(point)) continue;
    ctx.save(); ctx.translate(point.x, point.y - 2 - lift);
    ctx.rotate(rotation);
    sprite(ctx, atlases.armory, 1, 2, 0, 0, 14);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 11 + Math.sin(frame.time * 9) * 2);
    glow.addColorStop(0, airborne ? '#eaffc9ec' : '#efffd7be'); glow.addColorStop(1, '#baffb500');
    ctx.fillStyle = glow; ctx.fillRect(-14, -14, 28, 28);
    ctx.restore();
  }
}

function drawSupportShadows(shadows: SpriteShadows, frame: Frame, atlases: OutpostAtlases, visible: (point: Point) => boolean) {
  for (const turret of frame.devices) if (turret.kind === 'turret' && visible(turret)) {
    const pose = supportPose(turret, turret.heading, 'turret', frame.time, turret.firedAt);
    shadows.attachedSprite(atlases.devices, {
      point: turretBaseCenter(turret), size: turretArt.baseSize, frame: [0, 0], socket: turretArt.baseSocket,
      pose: { groundRatio: fixtureGroundRatio.turretBase },
    }, {
      point: onRay(pose.mount, pose.angle, projectBarrelPoint(pose, pose.center, 0).x),
      size: turretArt.barrelSize, frame: [0, 1], socket: turretArt.barrelSocket,
      pose: { angle: pose.angle, scaleX: pose.scale, scaleY: .5, flat: true },
    });
  }
  for (const drone of frame.devices) if (drone.kind === 'drone' && visible(drone)) {
    const pose = supportPose(drone, drone.heading, 'drone', frame.time, drone.firedAt);
    const angle = pose.angle - Math.PI / 2;
    const center = onRay(pose.mount, pose.angle, pose.center * pose.scale);
    shadows.sprite(atlases.devices, center, 34, [0, 2], { angle, scaleY: pose.scale, flat: true, elevation: pose.lift, opacity: .56 });
    for (const side of [-1, 1]) {
      const point = onRay(onRay(center, pose.angle, -pose.scale), angle, side * 10.5);
      shadows.sprite(atlases.devices, point, 12, [0, 3],
        { angle: angle + side * frame.time * (frame.time < drone.readyAt ? 10 : 27), flat: true, elevation: pose.lift, opacity: .42 });
    }
  }
  for (const flare of frame.flares) {
    const pose = flarePoseAt(flare, frame.time);
    if (visible(pose.base)) shadows.sprite(atlases.armory, { x: pose.base.x, y: pose.base.y - 2 - pose.lift }, 14, [1, 2],
      { angle: pose.rotation, flat: true, elevation: pose.lift });
  }
}

function drawFieldEquipment(ctx: CanvasRenderingContext2D, atlases: OutpostAtlases, frame: Frame, visible: (point: Point) => boolean) {
  ctx.save();
  for (const field of frame.supportFields) {
    if (!visible(field)) continue;
    if (field.kind === 'life') {
      const range = supportSpecs.life.radius;
      ctx.beginPath(); ctx.arc(field.x, field.y, range, 0, Math.PI * 2);
      ctx.fillStyle = '#7dde8531'; ctx.strokeStyle = '#a8ffac97'; ctx.fill(); ctx.stroke();
    }
    const [atlas, row, cell] = supportIcon(atlases, field.kind);
    sprite(ctx, atlas, row, cell, field.x, field.y - 8, 28);
    if (field.kind === 'ammo') text(ctx, `×${field.uses}`, field.x, field.y + 12, 8, '#caffeb', 'center');
  }
  for (const shot of frame.fieldShots) {
    if (!visible(shot)) continue;
    const bob = shot.weapon === 'bounce' ? Math.abs(Math.sin(shot.age * 12)) * 15 :
      shot.weapon === 'orb' ? 16 + Math.sin(shot.age * 8) * 3 :
      shot.flight !== undefined ? Math.sin(shot.flight * Math.PI) * 24 : shot.rising * 10;
    const size = shot.weapon === 'orb' ? 8 : shot.weapon === 'bounce' ? 5 : 4.5;
    const color = weapons[shot.weapon].color;
    ctx.fillStyle = '#0b162577'; ctx.beginPath();
    ctx.ellipse(shot.x, shot.y + 2, size, size * .39, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = shot.weapon === 'frostTrap' && shot.flight === undefined ? .5 + shot.rising * .5 : 1;
    const y = shot.y - bob;
    const glow = ctx.createRadialGradient(shot.x - size * .29, y - size * .4, 1, shot.x, y, size);
    glow.addColorStop(0, '#fff'); glow.addColorStop(.35, color); glow.addColorStop(1, '#477891');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(shot.x, y, size, 0, Math.PI * 2); ctx.fill();
    if (shot.weapon === 'orb') {
      ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(shot.x, y, 12, 3.8, shot.age * 2, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawSniperGuide(ctx: CanvasRenderingContext2D, frame: Frame, held: ReturnType<typeof gunPose> | undefined) {
  if (!held || held.gun.weapon !== 'sniper' || frame.swapping || frame.slash) return;
  const from = held.pose.ground, heading = frame.player.aim;
  const reach = rayDistance(from, Math.cos(heading), Math.sin(heading), weapons.sniper.range, frame.blockers);
  ctx.save();
  ctx.strokeStyle = '#ff696667'; ctx.lineWidth = .8;
  polyline(ctx, [held.pose.muzzle, onRay(from, heading, reach)]); ctx.stroke();
  ctx.restore();
}

function drawTurretBarrel(ctx: CanvasRenderingContext2D, atlas: CanvasImageSource, pose: ReturnType<typeof supportPose>) {
  ctx.save();
  ctx.translate(pose.mount.x, pose.mount.y);
  ctx.rotate(pose.angle); ctx.scale(1, .5);
  projectedGun(ctx, atlas, 0, 1, pose.center, turretArt.barrelSize, pose);
  ctx.restore();
}

const ballisticMuzzle = { reachScale: 2, intensityScale: 1.5 };

function drawMuzzleFlash(ctx: CanvasRenderingContext2D, flash: MuzzleLight, held?: ReturnType<typeof gunPose>) {
  const fade = flash.life / flash.duration;
  const pulse = held?.gun.weapon === 'pulse';
  const point = held?.pose.muzzle ?? flash.point;
  const projection = held?.pose ?? yawProjection(flash.heading);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(projection.angle); ctx.scale(projection.scale, 1);
  ctx.globalAlpha *= held?.drawn ?? 1;
  const reach = (flash.wide ? 23 : 16) * (1.11 - fade * .11);
  const spread = flash.wide ? 5.5 : 3;
  const glowReach = reach * (flash.ballistic ? ballisticMuzzle.reachScale : 1);
  const glowAmount = Math.min(1, fade * flash.strength * 1.6 * (flash.ballistic ? ballisticMuzzle.intensityScale : 1));
  if (held && (flash.ballistic || pulse)) {
    paintLightFan(ctx, glowReach, spread * 3, flash.color, glowAmount);
  } else {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, glowReach);
    glow.addColorStop(0, `rgba(${flash.color},${glowAmount})`);
    glow.addColorStop(1, `rgba(${flash.color},0)`);
    ctx.fillStyle = glow; ctx.fillRect(-glowReach, -glowReach, glowReach * 2, glowReach * 2);
  }
  ctx.globalAlpha *= Math.min(1, fade * 1.65);
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(4, -spread); ctx.lineTo(6, -spread * .35);
  ctx.lineTo(reach, -1); ctx.lineTo(7, 1); ctx.lineTo(4, spread); ctx.closePath();
  ctx.fillStyle = `rgba(${flash.color},.88)`; ctx.fill();
  ctx.fillStyle = pulse ? '#e1fbff' : '#fff3d5'; ctx.fillRect(-1, -1, 6, 2);
  ctx.restore();
}

function drawMedicalBeam(ctx: CanvasRenderingContext2D, frame: Frame, held: ReturnType<typeof gunPose> | undefined) {
  const beam = frame.medicalBeam;
  if (!beam || held?.gun.weapon !== 'medical' || held.blade) return;
  const { player, time } = frame;
  const source = held.pose.muzzle;
  const target = { x: beam.point.x, y: beam.point.y - (beam.self ? 17 : 13) };
  const heading = Math.atan2(target.y - source.y, target.x - source.x) - Math.PI / 2;
  const sway = Math.min(27, distance(source, target) * .36) * (.72 + Math.sin(time * 8) * .24);
  const lead = onRay(source, player.aim, beam.self ? 18 : Math.min(49, distance(source, target) * .55));
  const bend = onRay({ x: source.x + (target.x - source.x) * .7, y: source.y + (target.y - source.y) * .7 }, heading, sway);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(source.x, source.y);
  ctx.bezierCurveTo(lead.x, lead.y, bend.x, bend.y, target.x, target.y);
  const palette = beam.enemy ? ['#60aaff35', '#8adeffb8', '#e7fbff'] : ['#43e5a843', '#75ffccc8', '#e8fff3'];
  for (const [index, lineWidth] of [10, 4, 1.3].entries()) {
    ctx.lineWidth = lineWidth * (1 + Math.sin(time * 12) * .13);
    ctx.strokeStyle = palette[index]; ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(target.x, target.y, 3 + Math.sin(time * 12), 0, Math.PI * 2);
  ctx.fillStyle = palette[1]; ctx.fill();
  ctx.restore();
}

function drawPulseTraces(ctx: CanvasRenderingContext2D, traces: readonly Trace[], crew: readonly PilotArt[]) {
  ctx.save();
  for (const trace of traces) {
    const held = crew.find(member => member.held?.gun === trace.gun)?.held;
    ctx.globalAlpha = Math.min(1, trace.life / pulseLightDuration);
    const start = held?.gun === trace.gun && !held.blade ? held.pose.muzzle : { x: trace.from.x, y: trace.from.y - trace.lift };
    const end = { x: trace.to.x, y: trace.to.y - trace.lift };
    if (!trace.blocked && (end.x - start.x) * (trace.to.x - trace.from.x) + (end.y - start.y) * (trace.to.y - trace.from.y) > 0) {
      if (trace.gun.weapon === 'flame') {
        const fade = ctx.createLinearGradient(start.x, start.y, end.x, end.y);
        fade.addColorStop(0, '#fff2b994'); fade.addColorStop(.42, '#ff974b9e'); fade.addColorStop(1, '#f5592b00');
        ctx.strokeStyle = fade; ctx.lineCap = 'round'; ctx.lineWidth = 7;
        polyline(ctx, [start, end]); ctx.stroke();
      } else {
        polyline(ctx, [start, end]); ctx.lineWidth = 5.5; ctx.strokeStyle = trace.color + '70'; ctx.stroke();
        ctx.lineWidth = 1; ctx.strokeStyle = trace.color; ctx.stroke();
      }
    }
    if (trace.hit) { ctx.fillStyle = '#fff4c8'; ctx.fillRect(end.x - 2, end.y - 2, 4, 4); }
  }
  ctx.restore();
}

function drawNoAmmo(ctx: CanvasRenderingContext2D, point: Point, hasInteraction: boolean) {
  ctx.save();
  ctx.translate(Math.round(point.x), Math.round(point.y) - (hasInteraction ? 56 : 38));
  ctx.beginPath(); ctx.roundRect(-10, -7, 20, 14, 4);
  ctx.fillStyle = '#111b2dee'; ctx.fill();
  ctx.strokeStyle = '#ffae8b'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#ffe0a1';
  ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(2, -2); ctx.lineTo(6, 0); ctx.lineTo(2, 2);
  ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#122039'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-3, -2); ctx.lineTo(-3, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5, 5); ctx.lineTo(5, -5);
  ctx.strokeStyle = '#142032'; ctx.lineWidth = 3.1; ctx.stroke();
  ctx.strokeStyle = '#ff977f'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

function drawOverlay(ctx: CanvasRenderingContext2D, frame: Frame, camera: Box, held: ReturnType<typeof gunPose> | undefined, stage: ExpeditionMap) {
  const local = sceneText[frame.language];
  const { relay, gateCenter } = stage;
  const playerOnScreen = projectToScreen(frame.player, camera);
  if (!frame.challenge && frame.mapMode !== 'panel' && frame.phase !== 'cleared' && frame.phase !== 'defeated') {
    const selection = frame.selection;
    if (selection?.kind === 'relay') {
      const { x, y: anchorY } = projectToScreen(relay, camera);
      const y = anchorY - (stage.id === '1-3' ? 70 : stage.id === '1-4' ? 64 : 43);
      panel(ctx, x - 56, y - 9, 112, 18, '#ad9c75'); text(ctx, `E  ${getStageCopy(stage, frame.language).interaction}`, x, y, 10, AMBER, 'center');
    }
    if (selection?.kind === 'station') {
      const { x, y } = projectToScreen(selection.point, camera);
      panel(ctx, x - 49, y - 62, 98, 18, '#ad9c75');
      const verb = selection.point.kind === 'antenna' ? '연결' : selection.point.kind === 'observation' ? '가동' : '복구';
      text(ctx, local(`E  ${selection.point.name} ${verb}`, `E  ${selection.point.nameEn}`), x, y - 53, frame.language === 'en' ? 9 : 10, selection.point.required ? AMBER : '#d8beff', 'center');
    }
    if (frame.scan && distance(frame.player, frame.scan.point) < 125) {
      const { x, y } = projectToScreen(frame.scan.point, camera);
      panel(ctx, x - 44, y - 63, 88, 22, '#b2a1d2');
      text(ctx, local('표류 경로 스캔', 'Surveying debris'), x, y - 55, 9, '#d8beff', 'center');
      ctx.fillStyle = '#253248'; ctx.fillRect(x - 34, y - 48, 68, 2.5);
      ctx.fillStyle = '#c5abff'; ctx.fillRect(x - 34, y - 48, 68 * frame.scan.progress, 2.5);
    }
    if (selection?.kind === 'weapon') {
      const { x, y: anchorY } = projectToScreen(selection.point, camera);
      let y = anchorY - 22;
      if (frame.showHealth && Math.abs(y - playerOnScreen.y - 13) < 13) y = playerOnScreen.y + 35;
      const gun = selection.point.gun.weapon;
      panel(ctx, x - 65, y - 9, 130, 18, '#ad9c75');
      text(ctx, local(`E  교체 · ${weapons[gun].name}`, `E  Take ${weapons[gun].nameEn}`), x, y, 10, AMBER, 'center');
    }
    if (selection?.kind === 'supply' || selection?.kind === 'ammo' || selection?.kind === 'turret' || selection?.kind === 'dummy' || selection?.kind === 'resident') {
      const { x, y: anchorY } = projectToScreen(selection.point, camera);
      const y = anchorY - 40;
      panel(ctx, x - 54, y - 9, 108, 18, '#75bfaa');
      const label = selection.kind === 'turret' ? local('E 길게 · 포탑 회수', 'Hold E · Recall turret')
        : selection.kind === 'ammo' ? local('E · 탄약 보급', 'E · Resupply ammunition')
        : selection.kind === 'dummy' ? local('E · 치료 대상 초기화', 'E · Reset target')
        : selection.kind === 'resident' ? frame.resident?.state === 'ready' ? local('E · 함께 이동', 'E · Escort') : local('E · 주민과 대화', 'E · Talk')
          : local('E  체력·장비 보급', 'E  Resupply');
      text(ctx, label, x, y, 10, '#adf5d1', 'center');
      if (selection.kind === 'turret' && frame.turretHold) {
        ctx.fillStyle = '#9eeac9'; ctx.fillRect(x - 49, y + 6, 98 * frame.turretHold, 2);
      }
    }
    if (frame.gateTravel === 0 && distance(frame.player, gateCenter) < 72) {
      const { x, y: anchorY } = projectToScreen(gateCenter, camera);
      const y = anchorY - 24;
      panel(ctx, x - 55, y - 9, 110, 18, '#ad9c75'); text(ctx, getStageCopy(stage, frame.language).gate, x, y, 10, AMBER, 'center');
    }
  }
  if (!frame.challenge && frame.mapMode !== 'panel' && frame.phase !== 'cleared' && frame.phase !== 'defeated') {
    const hasInteraction = !!frame.selection && frame.selection.kind !== 'weapon';
    const empty = !!held && !held.blade && !frame.swapping && outOfAmmo(held.gun);
    if (empty) drawNoAmmo(ctx, playerOnScreen, hasInteraction);
    if (frame.blockedStatus) {
      const { kind, time } = frame.blockedStatus;
      const rise = (hasInteraction ? 62 : 40) + (empty ? 19 : 0);
      drawBlockedStatus(ctx, { x: playerOnScreen.x, y: playerOnScreen.y - rise }, kind, frame.time - time, frame.reducedMotion);
    }
  }
  if (frame.showHealth) drawHealth(ctx, playerOnScreen, frame.hp);
}

function drawDanger(ctx: CanvasRenderingContext2D, frame: Frame) {
  if (frame.hitTint > 0) {
    ctx.save(); ctx.scale(width, height);
    const flash = ctx.createRadialGradient(.5, .5, 0, .5, .5, .58);
    for (const [stop, weight] of [[0, .20], [.30, .29], [.56, .60], [.79, 1.14], [1, 1.75]]) {
      flash.addColorStop(stop, `rgba(235,32,47,${frame.hitTint * weight})`);
    }
    ctx.fillStyle = flash; ctx.fillRect(0, 0, 1, 1);
    ctx.restore();
  }
  if (!frame.hp || frame.hp > balance.player.health * .32 || frame.phase === 'cleared') return;
  const urgency = 1 - frame.hp / (balance.player.health * .34);
  const pulse = (.5 + .5 * Math.sin(frame.time * (5.4 + urgency * 2))) ** 3;
  const edge = (.15 + urgency * .36) * (.82 + pulse * .4);
  const gradient = ctx.createRadialGradient(width / 2, height / 2, height * .22, width / 2, height / 2, width * .55);
  gradient.addColorStop(0, 'rgba(150,15,35,0)');
  gradient.addColorStop(.47, `rgba(93,13,33,${edge * .28})`);
  gradient.addColorStop(1, `rgba(175,11,40,${Math.min(.65, edge)})`);
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
}

export function makeOutpostRenderer(output: CanvasRenderingContext2D, hud: CanvasRenderingContext2D,
    atlases: OutpostAtlases & { roofs: HTMLImageElement; landmarks: HTMLImageElement; lamps: HTMLImageElement },
    shadows: SpriteShadows, gi: IndirectLighting, stage: ExpeditionMap) {
  const { outpost, setpieces } = atlases;
  const debris = stage.id === '1-4';
  const { world, gate, relay, relayAccess, relayBody, lift } = stage;
  const contour = new Path2D();
  for (const boundary of stage.terrainOutlines) {
    contour.moveTo(boundary[0].x, boundary[0].y);
    for (const point of boundary.slice(1)) contour.lineTo(point.x, point.y);
    contour.closePath();
  }
  const software = !shadows.accelerated;
  const { color: terrain, paintRelief } = buildStageTerrain(stage, atlases.tiles, atlases);
  const terrainScale = 1;
  const aurora = stage.id === '1-3';
  const shuttleExit = aurora || stage.id === '1-4';
  const relaySize = aurora ? 46 : debris ? 50 : 53;
  const relayCell = [shuttleExit ? 1 : 0, debris ? 1 : 0] as const;
  const relaySprite = { x: relay.x, y: relay.y - 17 };
  const shelter = 'shelter' in stage ? { x: stage.shelter.x, y: stage.shelter.y - 37 } : undefined;
  const panelAtlas = atlases.fixtures ?? setpieces;
  const stationSprites = 'stations' in stage ? stage.stations.map(point => ({
    x: point.x, y: point.y - (debris ? 29 : 25), point, size: debris ? 75 : 65,
  })) : [];

  const emergencyLights: Point[] = [];
  if ('emergencyRoute' in stage) {
    const route = stage.emergencyRoute;
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      const direction = Math.atan2(b.y - a.y, b.x - a.x);
      const spacing = 45;
      for (let at = 20; at < distance(a, b); at += spacing) {
        const light = onRay(a, direction, at);
        if (stage.walkable(light)) emergencyLights.push(light);
      }
    }
  }
  function ground(ctx: CanvasRenderingContext2D, camera: Box) {
    const { x, y, width, height } = camera;
    ctx.drawImage(terrain, x, y, width, height, 0, 0, width, height);
  }
  const sight = makeVisibility(ground, paintRelief, world, software, terrainScale);
  const drawActor = makeActorPainter();
  const outline = makeOutliner();
  const fixtures = stage.scenery.fixtures.map(fixture => ({
    fixture, light: { origin: fixture.point, range: fixture.range, amount: fixture.intensity,
      elevation: 38, stationary: true, color: fixture.color } satisfies ShadowLight,
  }));
  const fixturesNear = (camera: Box) => fixtures.filter(({ light: { origin, range } }) =>
    origin.x >= camera.x - range && origin.x <= camera.x + camera.width + range &&
    origin.y >= camera.y - range && origin.y <= camera.y + camera.height + range);
  const post = makePixelPostProcess(output);

  const paint = (frame: Frame, camera: Box, pixelStep: number) => {
    const actualWidth = output.canvas.width, actualHeight = output.canvas.height;
    const rasterScaleX = actualWidth / (pixelStep * camera.width), rasterScaleY = actualHeight / (pixelStep * camera.height);
    const ctx = post.target(pixelStep);
    ctx.resetTransform();
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(rasterScaleX, 0, 0, rasterScaleY, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ground(ctx, camera);
    const powered = frame.phase === 'evacuate' || frame.phase === 'cleared';
    const lamp = headlampPoint(frame.player, frame.blockers);
    const flares = frame.flares.map(flare => flarePoseAt(flare, frame.time));
    const pulses: FlashLight[] = frame.traces.filter(trace => trace.light !== false).map(trace => ({
      from: trace.from, to: trace.to, radius: trace.gun.weapon === 'flame' ? 25 : 19,
      amount: Math.min(1, trace.life / pulseLightDuration) * .85,
      color: trace.gun.weapon === 'flame' ? '255,131,52' : trace.gun.weapon === 'sniper' ? '255,204,147' : '109,222,255', passes: 2,
      opensFog: true, emitter: trace.from, source: trace,
    }));
    const flashes = [...pulses];
    for (const flash of frame.muzzleLights) {
      const scale = flash.ballistic ? ballisticMuzzle.reachScale : 1;
      const reach = rayDistance(flash.origin, Math.cos(flash.heading), Math.sin(flash.heading), (flash.wide ? 61 : 46) * scale, frame.blockers);
      if (reach < 1) continue;
      const fade = Math.min(1, flash.life / flash.duration);
      flashes.push({ from: flash.origin, to: onRay(flash.origin, flash.heading, reach), spread: true,
        radius: (flash.wide ? 14 : 9) * scale, amount: Math.min(1, flash.strength * 1.5) * fade ** 2.15,
        intensityScale: flash.ballistic ? ballisticMuzzle.intensityScale : undefined,
        color: flash.color, additive: true, emitter: flash.emitter, source: flash });
    }
    const alerts: { from: Point; to: Point; amount: number }[] = [];
    for (const unit of frame.devices) {
      const alert = unit?.alert;
      if (!unit || !alert || alert.until <= frame.time) continue;
      const progress = Math.min(1, (alert.until - frame.time) / targetAlertSeconds);
      const doubleFlash = progress > .66 || progress < .44 ? 1 : .34;
      const amount = Math.min(1, progress * 2.3) * doubleFlash;
      const target = alert.target;
      const pose = supportPose(unit, unit.heading, unit.kind, frame.time, unit.firedAt);
      const heading = Math.atan2(target.y - pose.ground.y, target.x - pose.ground.x);
      const reach = Math.min(distance(pose.ground, target), 74);
      const end = onRay(pose.ground, heading, rayDistance(pose.ground, Math.cos(heading), Math.sin(heading), reach, frame.blockers));
      flashes.push({ from: pose.ground, to: end, radius: 12, amount, color: '255,46,65',
        passes: 2, spill: .38, emitter: unit, source: alert });
      alerts.push({ from: pose.muzzle, to: { x: end.x, y: end.y - pose.lift }, amount });
    }
    const flareIntensity = (point: Point, ownBody?: Box) => {
      let amount = 0;
      const range = supportSpecs.flare.radius;
      for (const flare of flares) {
        if (visibleSurface(flare.base, point, frame.blockers, ownBody, range))
          amount = Math.max(amount, flareFalloff(distance(flare.base, point), range) * (flare.airborne ? .86 : 1));
      }
      return amount;
    };
    const pulseLit = (point: Point, ownBody?: Box) => pulses.some(pulse =>
      pulse.amount > .07 && distanceToLight(point, pulse.from, pulse.to) < pulse.radius * .84 &&
      visibleSurface(pulse.from, point, frame.blockers, ownBody, Infinity));
    const lampAt = (point: Point, ownBody?: Box) => {
      const amount = frame.flashlightOn ? flashlightLevel(lamp, frame.player.aim, point) : 0;
      return amount > 0 && visibleSurface(lamp, point, frame.blockers, ownBody, balance.beam.range) ? amount : 0;
    };
    const visible = (point: Point, ownBody?: Box) => visibleSurface(frame.player, point, frame.blockers, ownBody) ||
      lampAt(point, ownBody) > .02 || flareIntensity(point, ownBody) > 0 || pulseLit(point, ownBody);
    const flashAt = (point: Point, ownBody?: Box) => flashes.reduce((most, flash) => {
      const amount = flash.amount * (flash.intensityScale ?? 1) * (1 - distanceToLight(point, flash.from, flash.to) / flash.radius);
      if (amount <= most) return most;
      if (flash.spread && (point.x - flash.from.x) * (flash.to.x - flash.from.x) +
        (point.y - flash.from.y) * (flash.to.y - flash.from.y) < 0) return most;
      return flash.emitter && !visibleSurface(flash.emitter, point, frame.blockers, ownBody, Infinity) ? most : amount;
    }, 0);
    const lit = (point: Point, ownBody?: Box) => Math.max(lampAt(point, ownBody),
      flareIntensity(point, ownBody), flashAt(point, ownBody));
    const { directStrength } = frame.lighting;
    const sideLight = (point: Point, ownBody?: Box) => {
      const ambient = peripheralLight(frame.player, frame.player.aim, point, false);
      const illuminated = Math.max(peripheralLight(frame.player, frame.player.aim, point, frame.flashlightOn),
        flareIntensity(point, ownBody) * 1.3, flashAt(point, ownBody) * 1.25);
      return ambient + (illuminated - ambient) * directStrength;
    };
    const relayVisible = visible(relay, relayBody);
    const visiblePickups = frame.groundArms.filter(point => visible(point)).map(pickup => ({ pickup,
      center: { x: pickup.x, y: pickup.y - 3 - Math.sin(frame.time * 3) * 2 }, art: inventoryArt(atlases, pickup.gun.weapon) }));
    const visibleProps = frame.props.filter(prop => visible(prop, prop.bounds));
    const visibleActors = frame.actors.filter(actor => visible(actor)).map(actor => {
      const opacity = balance.beam.unlitEnemyOpacity;
      return { actor, pose: actorPose(atlases, actor, frame.time), alpha: opacity + (1 - opacity) * Math.min(1, lit(actor) / .19) };
    });
    const ally = frame.ally && visible(frame.ally) ? frame.ally : undefined;
    const resident = frame.resident && visible(frame.resident) ? frame.resident : undefined;
    const dummy = frame.dummy && visible(frame.dummy) ? frame.dummy : undefined;
    const allyPose = ally && actorPose(atlases, ally, frame.time);
    const crew = visibleCrew(frame, atlases, visible);
    const held = crew[0].held;
    const visibleSupplies = [...frame.supplies].filter(point => visible(point)).map(cache => ({ cache, x: cache.x, y: cache.y - 14 }));
    const shelterVisible = shelter && visible(shelter);
    const visibleStations = stationSprites.filter(({ point }) => visible(point, point.bounds));
    const localFixtures = fixturesNear(camera);
    const lights: ShadowLight[] = [...localFixtures.map(({ light }) => light), {
      origin: relayAccess, range: 108, elevation: 50, color: powered ? '122,237,209' : '255,167,89',
      amount: powered ? .27 : frame.phase === 'defense' ? .29 + Math.sin(frame.time * 9) * .11 : .17,
      stationary: frame.phase !== 'defense',
    }, ...flares.map(flare => ({
      origin: flare.base, range: supportSpecs.flare.radius, amount: flare.airborne ? .73 : .83, elevation: 15 + flare.lift,
      color: '255,241,158', reveals: true,
    })),
    ...(powered ? emergencyLights.map(origin => ({ origin, amount: .22, range: 45, elevation: 7,
      color: shuttleExit ? '121,246,217' : '255,169,74', stationary: true })) : []),
    ...stationSprites.map(({ point }) => ({
      origin: point, range: 65, amount: frame.completedStations.has(point) ? .47 : .18, elevation: 47,
      color: frame.completedStations.has(point) ? '125,232,194' :
        point.kind === 'observation' ? '183,142,250' : point.kind === 'greenhouse' ? '85,203,173' : '246,176,97',
      blocker: point.bounds, stationary: true,
    })),
    ...frame.devices.filter(unit => frame.time >= unit.readyAt).map(unit => unit.kind === 'turret' ?
      { origin: unit, ...balance.turretBeam, color: '190,226,249', heading: unit.heading } :
      { origin: unit, range: 49, amount: .38,
        elevation: supportPose(unit, unit.heading, 'drone', frame.time, unit.firedAt).lift, color: '146,236,217' })]
      .filter(({ origin, range }) => origin.x >= camera.x - range && origin.x <= camera.x + camera.width + range &&
        origin.y >= camera.y - range && origin.y <= camera.y + camera.height + range);
    const castingLights = [...lights];
    if (frame.flashlightOn) castingLights.push({ origin: lamp, range: balance.beam.range, amount: .96 * balance.beam.intensity, elevation: 33,
      color: '248,239,214', heading: frame.player.aim, halfAngle: balance.beam.halfAngle });
    for (const flash of flashes) {
      if (flash.spread) castingLights.push({ origin: flash.from, range: distance(flash.from, flash.to), amount: flash.amount * (flash.intensityScale ?? 1),
        elevation: 22, color: flash.color, heading: Math.atan2(flash.to.y - flash.from.y, flash.to.x - flash.from.x), halfAngle: .29 });
      else castingLights.push({ origin: flash.from, end: flash.to, range: flash.radius, amount: flash.amount,
        elevation: 19, color: flash.color });
    }
    const doors = gatePanels(gate, frame.gateTravel);
    for (const part of doors) {
      shadows.rectangle({ x: part.x + part.width / 2, y: part.y + part.height / 2 }, part.width, part.height,
        { blocker: gate, opacity: .62, groundRatio: fixtureGroundRatio.gate });
    }
    if (relayVisible) shadows.sprite(panelAtlas, relaySprite, relaySize, relayCell,
      { blocker: relayBody, groundRatio: shuttleExit ? .22 : fixtureGroundRatio.relay });
    if (shelterVisible) shadows.sprite(panelAtlas, shelter, 72, [0, 1], { groundRatio: .27 });
    for (const station of visibleStations) {
      shadows.sprite(panelAtlas, station, station.size, stationCell(station.point, frame.completedStations.has(station.point)),
        { blocker: station.point.bounds, groundRatio: .24 });
    }

    if (resident && atlases.resident) shadows.sprite(atlases.resident, { x: resident.x, y: resident.y - 12 }, 43, [0, 0], { groundRatio: .19 });
    for (const cache of visibleSupplies) shadows.sprite(setpieces, cache, 44, [1, 0], { groundRatio: fixtureGroundRatio.supplies });
    drawCrewShadows(shadows, crew);
    if (ally && allyPose) drawActorShadow(shadows, ally, allyPose, ally.hp > 0 ? 1 : .55);
    if (dummy) shadows.sprite(atlases.dummy, { x: dummy.x, y: dummy.y - 14 }, 42, undefined, { groundRatio: fixtureGroundRatio.medicalDummy });
    for (const { actor, pose, alpha } of visibleActors) drawActorShadow(shadows, actor, pose, alpha);
    for (const prop of visibleProps) {
      const art = propSprite(prop);
      shadows.sprite(outpost, art, art.size, art.cell, { blocker: prop.bounds, groundRatio: fixtureGroundRatio[prop.kind] });
    }
    for (const { center, art: [atlas, row, cell] } of visiblePickups) {
      shadows.sprite(atlas, center, 32, [row, cell], { flat: true, opacity: .57 });
    }
    for (const piece of frame.spentMetal) {
      const width = piece.kind === 'case' ? 4 : 3;
      const center = onRay({ x: Math.round(piece.x), y: Math.round(piece.y - piece.z) }, piece.angle, width / 2 - 1);
      shadows.rectangle(center, width, 2,
        { angle: piece.angle, elevation: piece.z, opacity: Math.min(.5, 2.4 - piece.age) });
    }
    drawSupportShadows(shadows, frame, atlases, visible);
    shadows.paint(ctx, camera, castingLights, frame.blockers, frame.shadowMode);

    ctx.save(); ctx.translate(-camera.x, -camera.y);
    for (const part of doors) {
      ctx.fillStyle = '#111e2b'; ctx.fillRect(part.x, part.y, part.width, part.height);
      ctx.fillStyle = '#59768a'; ctx.fillRect(part.x + 2, part.y + 2, Math.max(0, part.width - 4), Math.max(0, part.height - 4));
      ctx.fillStyle = '#ffa978';
      if (part.width > part.height) ctx.fillRect(part.x + 2, part.y + 3, Math.max(0, part.width - 4), 2);
      else ctx.fillRect(part.x + 3, part.y + 2, 2, Math.max(0, part.height - 4));
    }
    if (powered) {
      ctx.strokeStyle = '#98ffda'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(lift.x, lift.y, 24 + Math.sin(frame.time * 4) * 2, 0, Math.PI * 2); ctx.stroke();
    }
    if (debris && frame.phase === 'defense' && distance(frame.player, relayAccess) < 250) {
      ctx.strokeStyle = distance(frame.player, relayAccess) <= balance.relay.defenseRadius ? '#ffbc647d' : '#ff8955ba';
      ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.beginPath();
      ctx.arc(relayAccess.x, relayAccess.y, balance.relay.defenseRadius, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const warning of frame.warnings) {
      if (!visible(warning.from)) continue;
      if ('radius' in warning) {
        ctx.beginPath(); ctx.arc(warning.from.x, warning.from.y, warning.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `${warning.color}aa`; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(warning.from.x, warning.from.y, warning.radius * warning.fill, 0, Math.PI * 2);
        ctx.fillStyle = `${warning.color}39`; ctx.fill();
      } else {
        polyline(ctx, [warning.from, warning.to]);
        ctx.strokeStyle = `rgba(244,115,102,${.16 + warning.fill * .29})`; ctx.lineWidth = warning.wide ? 27 : 4; ctx.stroke();
        ctx.strokeStyle = warning.wide ? '#ffab82' : warning.color; ctx.lineWidth = 1;
        ctx.setLineDash([4, 5]); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    ctx.restore();
    const captureIncident = gi.capture(terrain, camera, terrainScale, frame.blockers, frame.lighting.strength > 0 ? frame.lighting.mode : 'direct',
      { origin: frame.player, heading: frame.flashlightOn ? frame.player.aim : undefined, lights,
        flashes: [...flashes.map(flash => flash.source ?? flash.from), ...frame.flares] });
    const incidentLight = sight.lightScene(ctx, frame.player, frame.player.aim, camera, frame.blockers, lights, flashes,
      frame.flashlightOn, lamp, captureIncident, directStrength);
    const indirect = gi.paint(incidentLight, camera);

    ctx.save(); ctx.translate(-camera.x, -camera.y);
    for (const pulse of alerts) {
      ctx.globalAlpha = pulse.amount; polyline(ctx, [pulse.from, pulse.to]);
      ctx.lineWidth = 6; ctx.strokeStyle = '#ff234a58'; ctx.stroke();
      ctx.lineWidth = 2.8; ctx.strokeStyle = '#ff3756'; ctx.stroke();
      ctx.lineWidth = .95; ctx.strokeStyle = '#fff0cf'; ctx.stroke();
    }
    for (const spark of frame.sparks) {
      ctx.globalAlpha = Math.min(1, spark.life * 3);
      ctx.fillStyle = spark.color; ctx.fillRect(spark.x, spark.y, 2, 2);
    }
    ctx.globalAlpha = 1;
    drawBallistics(ctx, frame);
    for (const bolt of frame.bolts) {
      const head = { x: bolt.x, y: bolt.y - bolt.lift };
      const rear = onRay(head, bolt.heading + Math.PI, 8);
      polyline(ctx, [rear, head]); ctx.lineWidth = 4; ctx.strokeStyle = `${bolt.color}88`; ctx.stroke();
      ctx.fillStyle = bolt.color; ctx.fillRect(head.x - 1.5, head.y - 1.5, 3, 3);
    }
    for (const ring of frame.rings) {
      ctx.beginPath(); ctx.arc(ring.x, ring.y, ring.radius * Math.max(0, 1 - ring.life / (ring.color ? .48 : .4)), 0, Math.PI * 2);
      ctx.globalAlpha = Math.min(1, ring.life / .4); ctx.strokeStyle = ring.color ?? '#b9eeff'; ctx.lineWidth = 4; ctx.stroke();
    }
    ctx.restore();
    const indirectMask = sight.coverUnseen(ctx, frame.player, camera, frame.blockers, lights, pulses, output.canvas, pixelStep, indirect,
      frame.flashlightOn ? { origin: lamp, heading: frame.player.aim } : undefined);

    // Test visibility at each foot or footprint. A raised sprite cannot be cut by its ground shadow.
    ctx.save(); ctx.translate(-camera.x, -camera.y);
    for (const { fixture, light } of localFixtures) if (visible(fixture.point)) drawLampGlow(ctx, fixture, light.amount * directStrength);
    drawFieldEquipment(ctx, atlases, frame, visible);
    drawSniperGuide(ctx, frame, held);
    drawCrewEffects(ctx, frame, crew);
    if (powered) for (const light of emergencyLights) {
      if (!visible(light)) continue;
      ctx.fillStyle = shuttleExit ? '#a2f7d9' : '#ffc17b'; ctx.fillRect(light.x - 4, light.y - 1, 8, 2);
    }
    for (const { cache, x, y } of visibleSupplies) {
      if (frame.selection?.kind === 'supply' && frame.selection.point === cache) outline(ctx, setpieces, 1, 0, x, y, 44);
      else sprite(ctx, setpieces, 1, 0, x, y, 44);
    }
    if (shelterVisible) sprite(ctx, panelAtlas, 0, 1, shelter.x, shelter.y, 72);
    for (const station of visibleStations) {
      const { point, x, y, size } = station;
      const complete = frame.completedStations.has(point);
      const [row, cell] = stationCell(point, complete);
      if (frame.selection?.kind === 'station' && frame.selection.point === point) outline(ctx, panelAtlas, row, cell, x, y, size);
      else sprite(ctx, panelAtlas, row, cell, x, y, size);
      if (debris && complete) {
        ctx.fillStyle = '#a8fbe4'; ctx.beginPath(); ctx.arc(x, y - size * .4, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const { pickup, center: { x, y }, art: [atlas, row, cell] } of visiblePickups) {
      ctx.filter = `brightness(${sideLight(pickup)})`;
      if (frame.selection?.kind === 'weapon' && frame.selection.point === pickup) outline(ctx, atlas, row, cell, x, y, 32);
      else sprite(ctx, atlas, row, cell, x, y, 32);
      ctx.filter = 'none';
    }
    if (relayVisible) {
      ctx.filter = `brightness(${(.87 + lit(relay, relayBody) * .19 * directStrength) * Math.max(.68, sideLight(relay, relayBody))})`;
      if (frame.selection?.kind === 'relay') outline(ctx, panelAtlas, ...relayCell, relaySprite.x, relaySprite.y, relaySize);
      else sprite(ctx, panelAtlas, ...relayCell, relaySprite.x, relaySprite.y, relaySize);
      ctx.filter = 'none';
      ctx.fillStyle = powered ? '#b8ffe8' : frame.phase === 'defense' ? AMBER : '#709cb0';
      ctx.fillRect(Math.round(relay.x - 8), Math.round(relay.y - (aurora ? 29 : 34)), Math.round(6 + frame.charge * 10), 3);
    }
    if (dummy) {
      const { x, y } = dummy;
      ctx.drawImage(atlases.dummy, x - 21, y - 35, 42, 42);
      drawStatuses(ctx, dummy, frame.time, dummy.statuses);
    }
    if (resident && atlases.resident) {
      const bob = resident.moving ? Math.abs(Math.sin(frame.time * 20)) * 3 : Math.sin(frame.time * 3) * .65;
      const y = resident.y - 12 - bob;
      if (frame.selection?.kind === 'resident') outline(ctx, atlases.resident, 0, 0, resident.x, y, 43);
      else sprite(ctx, atlases.resident, 0, 0, resident.x, y, 43);
      if (resident.hiding) {
        ctx.fillStyle = '#f6c9eb'; ctx.font = `12px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('…', resident.x, y - 22);
      }
    }
    if (ally && allyPose) visibleActors.push({ actor: ally, pose: allyPose, alpha: ally.hp > 0 ? 1 : .36 });
    paintActorsByDepth(ctx, crew, visibleActors, visibleProps, drawActor, atlases, object =>
      'bounds' in object ? (.62 + lit(object, object.bounds) * .68 * directStrength) * sideLight(object, object.bounds) :
        object === frame.player ? 1 : sideLight(object));
    drawSupport(ctx, frame, atlases, visible, outline);
    for (const flash of frame.muzzleLights) if (!flash.gun && visible(flash.emitter)) drawMuzzleFlash(ctx, flash);
    ctx.restore();

    if (indirect && indirectMask) {
      if (frame.lighting.preview) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, camera.width, camera.height); }
      sight.addIndirect(ctx, camera, indirect, indirectMask, frame.lighting.strength);
    }
    ctx.fillStyle = `rgba(0,0,0,${1 - balance.sight.visibleLight})`; ctx.fillRect(0, 0, camera.width, camera.height);
    post.present(pixelStep);
    hud.resetTransform(); hud.clearRect(0, 0, hud.canvas.width, hud.canvas.height);
    hud.setTransform(hud.canvas.width / width, 0, 0, hud.canvas.height / height, 0, 0);
    hud.imageSmoothingEnabled = true;
    hud.imageSmoothingQuality = 'medium';
    drawDanger(hud, frame);
    for (const prop of visibleProps) drawPropHealth(hud, prop, camera);
    if (ally && ally.hp > 0 && ally.hp < balance.player.health) drawHealth(hud, projectToScreen(ally, camera), ally.hp);
    for (const { actor, kit } of crew) if (kit.hp > 0 && kit.showHealth) drawHealth(hud, projectToScreen(actor, camera), kit.hp);
    if (dummy) drawHealth(hud, projectToScreen(dummy, camera), dummy.hp);
    drawOverlay(hud, frame, camera, held, stage);
    drawHud(hud, frame, camera, atlases, sight.wasSeen, contour, stage);
    if (frame.challengeLayer && frame.phase !== 'cleared' && frame.phase !== 'defeated') {
      hud.save();
      hud.globalAlpha *= frame.challengeLayer.opacity;
      frame.challengeLayer.content.draw(hud, frame.time, frame.language);
      text(hud, sceneText[frame.language]('체력', 'HP'), 334, 50, 8, '#acd0d5');
      drawHealth(hud, { x: 376, y: 37 }, frame.hp);
      hud.restore();
    }
    if (frame.pointerInside) {
      const ui = frame.challenge || frame.mapMode === 'panel' || frame.phase === 'cleared' || frame.phase === 'defeated' || isHudPointer(frame.aim);
      const gun = frame.guns[frame.swapping?.to ?? frame.selected];
      drawGamePointer(hud, frame.aim, ui ? undefined : gun.weapon, frame.actionTime - gun.firedAt);
    }
  };
  return Object.assign(paint, { dispose: () => { sight.dispose(); paintRelief.dispose(); terrain.width = 0; },
    enemyMuzzle: (point: Point, kind: RangedEnemy, heading: number) => enemyMuzzle(atlases, point, kind, heading) });
}


type PilotArt = { kit: Frame; actor: Frame['player']; pose: ActorPose; held?: ReturnType<typeof gunPose> };
type ActorLayer = { actor: ActorArt; pose: ActorPose; alpha: number };

function visibleCrew(frame: Frame, atlases: OutpostAtlases, visible: (point: Point) => boolean): PilotArt[] {
  const pilots: Frame[] = [frame];
  for (const member of frame.crew ?? []) if (visible(member.player)) pilots.push({ ...frame, ...member, challenge: undefined });
  return pilots.map(kit => {
    const { player: actor } = kit;
    const held = !kit.challenge && !kit.roll && !actor.statuses?.some(effect => effect.kind === 'stun') ? gunPose(atlases, kit) : undefined;
    return { kit, actor, held, pose: actorPose(atlases, actor, frame.time, { walk: kit.walkFrame, roll: kit.roll, armed: !!held }) };
  });
}

function drawCrewShadows(shadows: SpriteShadows, crew: readonly PilotArt[]) {
  for (const { actor, pose: body, held } of crew) {
    drawActorShadow(shadows, actor, body);
    if (!held) continue;
    const { pose, projection, size } = held;
    const reach = projectBarrelPoint(projection, held.center, 0).x;
    const center = onRay(pose.mount, projection.angle, reach);
    shadows.sprite(held.atlas, center, size, [held.row, held.cell],
      { angle: projection.angle, scaleX: projection.scale, scaleY: pose.side, flat: true, elevation: pose.lift, opacity: held.drawn * .4 });
  }
}

function drawCrewEffects(ctx: CanvasRenderingContext2D, frame: Frame, crew: readonly PilotArt[]) {
  drawPulseTraces(ctx, frame.traces, crew);
  for (const { kit, held } of crew) {
    drawSlash(ctx, kit);
    drawMedicalBeam(ctx, kit, held);
  }
}

function paintActorsByDepth(ctx: CanvasRenderingContext2D, crew: readonly PilotArt[], actors: ActorLayer[], props: PropArt[],
    drawActor: ReturnType<typeof makeActorPainter>, atlases: OutpostAtlases, lighting: (object: ActorArt | PropArt) => number) {
  const objects = [...actors, ...crew, ...props].sort((a, b) => ('actor' in a ? a.actor.y : a.y) - ('actor' in b ? b.actor.y : b.y));
  for (const object of objects) {
    if (!('actor' in object)) {
      drawProp(ctx, atlases.outpost, object, lighting(object));
      continue;
    }
    const { actor, pose } = object;
    ctx.save();
    if ('alpha' in object) ctx.globalAlpha *= object.alpha;
    const member = 'kit' in object ? object : undefined;
    const behind = actor.aim !== undefined && Math.sin(actor.aim) < -.55;
    if (member?.held && behind) drawArmedPlayer(ctx, member.kit, pose, member.held, atlases.hands);
    drawActor(ctx, actor, pose, lighting(actor));
    if (member?.held && !behind) drawArmedPlayer(ctx, member.kit, pose, member.held, atlases.hands);
    drawStatuses(ctx, actor, member?.kit.time ?? crew[0].kit.time, actor.statuses ?? [], actor.medicSlow);
    ctx.restore();
  }
}

function headlampPoint(actor: ActorArt, blockers: Box[]) {
  const clear = rayDistance(actor, Math.cos(actor.aim), Math.sin(actor.aim), 8, blockers);
  return onRay(actor, actor.aim, Math.max(0, clear - .15));
}

function deckLightPath(ctx: CanvasRenderingContext2D, origin: Point, range: number, walls: Box[], heading = 0, halfAngle = Math.PI) {
  const steps = halfAngle === Math.PI ? 96 : 36;
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  for (let step = 0; step <= steps; step++) {
    const angle = heading - halfAngle + step * 2 * halfAngle / steps;
    const x = Math.cos(angle), y = Math.sin(angle);
    const reach = rayDistance(origin, x, y, range, walls);
    ctx.lineTo(origin.x + x * reach, origin.y + y * reach);
  }
  ctx.closePath();
  ctx.clip();
}

function deckLight(ctx: CanvasRenderingContext2D, origin: Point, range: number, color: string, strength: number,
    walls: Box[], heading = 0, halfAngle = Math.PI) {
  ctx.save();
  deckLightPath(ctx, origin, range, walls, heading, halfAngle);
  const glow = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, range);
  const tint = (alpha: number) => 'rgba(' + color + ',' + alpha * strength + ')';
  glow.addColorStop(0, tint(.82));
  glow.addColorStop(.32, tint(.38));
  glow.addColorStop(.68, tint(.14));
  glow.addColorStop(1, tint(0));
  ctx.fillStyle = glow;
  ctx.fillRect(origin.x - range, origin.y - range, range * 2, range * 2);
  ctx.restore();
}

export function makeCruiserRenderer(output: CanvasRenderingContext2D, hud: CanvasRenderingContext2D,
    atlases: OutpostAtlases, shadows: SpriteShadows) {
  const post = makePixelPostProcess(output);
  const deck = atlases.tiles;
  const lamps = surface(deck.naturalWidth, deck.naturalHeight);
  const density = deck.naturalWidth / cruiserWorld.width;
  lamps.drawImage(deck, 0, 0);
  lamps.fillStyle = '#010610a8';
  lamps.fillRect(0, 0, lamps.canvas.width, lamps.canvas.height);
  lamps.setTransform(density, 0, 0, density, 0, 0);
  lamps.globalCompositeOperation = 'screen';
  for (const lamp of cruiserLights) deckLight(lamps, lamp, lamp.range, lamp.color, .53, cruiserWalls);
  lamps.globalCompositeOperation = 'source-over';

  const outline = makeOutliner();
  const drawActor = makeActorPainter();
  const lightBeam = makeBeamSprite();
  const inView = (point: Point, camera: Box, padding = 64) => point.x >= camera.x - padding && point.x < camera.x + camera.width + padding &&
    point.y >= camera.y - padding && point.y < camera.y + camera.height + padding;
  const paint = (frame: Frame, camera: Box, pixelStep: number) => {
    const ctx = post.target(pixelStep);
    ctx.setTransform(output.canvas.width / (pixelStep * camera.width), 0, 0, output.canvas.height / (pixelStep * camera.height), 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#03070f';
    ctx.fillRect(0, 0, camera.width + pixelStep, camera.height + pixelStep);
    ctx.drawImage(lamps.canvas, camera.x * density, camera.y * density, camera.width * density, camera.height * density, 0, 0, camera.width, camera.height);
    const visible = (point: Point) => inView(point, camera);
    const crew = visibleCrew(frame, atlases, visible);
    const lights: ShadowLight[] = cruiserLights.filter(lamp => inView(lamp, camera, lamp.range)).map(lamp => ({
      origin: lamp, range: lamp.range, color: lamp.color, amount: .49, stationary: true, elevation: 42,
    }));
    const beams = crew.filter(({ kit }) => kit.flashlightOn).map(({ actor }) => ({
      origin: headlampPoint(actor, frame.blockers), heading: actor.aim, halfAngle: balance.beam.halfAngle, range: balance.beam.range,
      color: '248,239,214', amount: balance.beam.intensity, elevation: 32,
    }));
    const flares = frame.flares.map(flare => ({ origin: flarePoseAt(flare, frame.time).base,
      range: supportSpecs.flare.radius, color: '255,235,161', amount: .72, elevation: 20 }));
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    ctx.globalCompositeOperation = 'screen';
    for (const beam of beams) {
      ctx.save();
      deckLightPath(ctx, beam.origin, beam.range, frame.blockers, beam.heading, beam.halfAngle);
      drawHeadlampSprite(ctx, lightBeam, beam.origin, beam.heading, .76);
      ctx.restore();
    }
    for (const flare of flares) deckLight(ctx, flare.origin, flare.range, flare.color, flare.amount, frame.blockers);
    for (const flash of frame.muzzleLights) if (visible(flash.origin)) {
      deckLight(ctx, flash.origin, flash.wide ? 98 : 78, flash.color,
        Math.min(.94, flash.strength * 2.8) * (flash.life / flash.duration), frame.blockers, flash.heading, .43);
    }
    for (const trace of frame.traces) if (trace.light !== false) {
      polyline(ctx, [trace.from, trace.to]); ctx.strokeStyle = '#66d9f43d';
      ctx.lineWidth = 12; ctx.stroke();
    }
    ctx.restore();
    const props = frame.props.filter(visible);
    drawCrewShadows(shadows, crew);
    for (const prop of props) {
      const art = propSprite(prop);
      shadows.sprite(atlases.outpost, art, art.size, art.cell, { blocker: prop.bounds, groundRatio: fixtureGroundRatio[prop.kind] });
    }
    drawSupportShadows(shadows, frame, atlases, visible);
    shadows.paint(ctx, camera, [...lights, ...beams, ...flares], frame.blockers, frame.shadowMode);
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    for (const cache of frame.supplies) if (visible(cache)) sprite(ctx, atlases.setpieces, 1, 0, cache.x, cache.y - 14, 44);
    drawFieldEquipment(ctx, atlases, frame, visible);
    const held = crew[0].held;
    drawSniperGuide(ctx, frame, held);
    drawBallistics(ctx, frame);
    drawCrewEffects(ctx, frame, crew);
    for (const ring of frame.rings) {
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius * Math.max(0, 1 - ring.life / .48), 0, Math.PI * 2);
      ctx.lineWidth = 4; ctx.strokeStyle = ring.color ?? '#b9eeff'; ctx.globalAlpha = Math.min(1, ring.life / .4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const spark of frame.sparks) {
      ctx.globalAlpha = Math.min(1, spark.life * 3);
      ctx.fillStyle = spark.color;
      ctx.fillRect(spark.x, spark.y, 2, 2);
    }
    ctx.globalAlpha = 1;
    paintActorsByDepth(ctx, crew, [], props, drawActor, atlases, object =>
      'bounds' in object ? .71 : object === frame.player ? 1 : .86);
    drawSupport(ctx, frame, atlases, visible, outline);
    for (const flash of frame.muzzleLights) if (!flash.gun && visible(flash.emitter)) drawMuzzleFlash(ctx, flash);
    ctx.restore();
    post.present(pixelStep);
    hud.resetTransform();
    hud.clearRect(0, 0, hud.canvas.width, hud.canvas.height);
    hud.setTransform(hud.canvas.width / screen.width, 0, 0, hud.canvas.height / screen.height, 0, 0);
    hud.imageSmoothingEnabled = true;
    for (const prop of props) drawPropHealth(hud, prop, camera);
    for (const { actor, kit } of crew) if (kit.showHealth) drawHealth(hud, projectToScreen(actor, camera), kit.hp);
    if (frame.selection && ['supply', 'ammo', 'turret'].includes(frame.selection.kind)) {
      const { x, y } = projectToScreen(frame.selection.point, camera);
      text(hud, sceneText[frame.language]('E  보급 / 회수', 'E  Resupply / reclaim'), x, y - 26, 9, AMBER, 'center');
    }
    drawLoadoutHud(hud, frame, atlases);
    if (frame.mapLayer) {
      const panelMap = frame.mapLayer.content === 'panel';
      const mapScale = panelMap ? .31 : .25;
      const x = panelMap ? (screen.width - cruiserWorld.width * mapScale) / 2 : screen.width / 2 - frame.player.x * mapScale;
      const y = panelMap ? 37 : screen.height / 2 - frame.player.y * mapScale;
      hud.save();
      hud.globalAlpha = frame.mapLayer.opacity * (panelMap ? .96 : .24);
      if (panelMap) {
        hud.fillStyle = '#050d1de6';
        hud.fillRect(0, 0, screen.width, screen.height);
        text(hud, sceneText[frame.language]('순양함 지도', 'Battlecruiser map'), screen.width / 2, 22, 13, AMBER, 'center');
      }
      hud.drawImage(deck, x, y, cruiserWorld.width * mapScale, cruiserWorld.height * mapScale);
      for (const box of cruiserWalls) {
        hud.fillStyle = '#5e809e';
        hud.fillRect(x + box.x * mapScale, y + box.y * mapScale, box.width * mapScale, box.height * mapScale);
      }
      for (const section of cruiserSections) {
        hud.fillStyle = '#ffd080';
        hud.fillRect(x + section.x * mapScale - 2, y + section.y * mapScale - 2, 4, 4);
        if (panelMap) text(hud, sceneText[frame.language](section.ko, section.en), x + section.x * mapScale, y + section.y * mapScale + 13, 8, '#eaf9ff', 'center');
      }
      for (const member of [frame, ...(frame.crew ?? [])]) {
        hud.beginPath(); hud.arc(x + member.player.x * mapScale, y + member.player.y * mapScale, 2.8, 0, Math.PI * 2);
        hud.fillStyle = member === frame ? '#fff4b7' : '#8cfbf2';
        hud.fill();
      }
      hud.restore();
    }
    if (frame.pointerInside) {
      const gun = frame.guns[frame.swapping?.to ?? frame.selected];
      drawGamePointer(hud, frame.aim, frame.mapMode === 'panel' || isHudPointer(frame.aim) ? undefined : gun.weapon, frame.actionTime - gun.firedAt);
    }
  };
  return Object.assign(paint, { dispose: () => { lamps.canvas.width = 0; lightBeam.width = 0; },
    enemyMuzzle: (point: Point, kind: RangedEnemy, heading: number) => enemyMuzzle(atlases, point, kind, heading) });
}

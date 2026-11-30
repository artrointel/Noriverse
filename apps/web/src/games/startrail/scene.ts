import Phaser from 'phaser';
import crewUrl from '../../assets/startrail/crew.png';
import locomotionUrl from '../../assets/startrail/solori-locomotion.png';
import verticalSoloriUrl from '../../assets/startrail/solori-vertical.png';
import verticalMonstersUrl from '../../assets/startrail/monsters-vertical.png';
import diagonalSoloriUrl from '../../assets/startrail/solori-diagonal.png';
import diagonalMonstersUrl from '../../assets/startrail/monsters-diagonal.png';
import enemyDirectionsUrl from '../../assets/startrail/enemy-directions.png';
import enemiesUrl from '../../assets/startrail/outpost-enemies.png';
import fallenUrl from '../../assets/startrail/outpost-fallen.png';
import swarmUrl from '../../assets/startrail/swarm.png';
import setpiecesUrl from '../../assets/startrail/outpost-setpieces.png';
import outpostUrl from '../../assets/startrail/expedition-props.png';
import weaponsUrl from '../../assets/startrail/weapons.png';
import armoryUrl from '../../assets/startrail/outpost-armory.png';
import soloriArmedUrl from '../../assets/startrail/solori-armed.png';
import puzzleUrl from '../../assets/startrail/relay-puzzle.jpg';
import kommiUrl from '../../assets/startrail/kommi-crew.png';
import kommiArmedUrl from '../../assets/startrail/kommi-armed.png';
import handsUrl from '../../assets/startrail/explorer-hands.png';
import devicesUrl from '../../assets/startrail/outpost-devices.png';
import cruiserUrl from '../../assets/startrail/cruiser.jpg';
import armoryBackgroundUrl from '../../assets/startrail/cruiser-armory.jpg';
import storesBackgroundUrl from '../../assets/startrail/cruiser-stores.jpg';
import type { Role } from '../../../../../packages/protocol/rooms.ts';
import equipmentUrl from '../../assets/startrail/expedition-equipment.png';
import dummyUrl from '../../assets/startrail/medical-dummy.webp';
import outpostComicUrl from '../../assets/startrail/comic-outpost.jpg';
import observatoryComicUrl from '../../assets/startrail/comic-observatory.jpg';
import residentUrl from '../../assets/startrail/observatory-resident.png';
import observatorySetpiecesUrl from '../../assets/startrail/observatory-setpieces.png';
import auroraComicUrl from '../../assets/startrail/comic-aurora.jpg';
import auroraSetpiecesUrl from '../../assets/startrail/aurora-setpieces.png';
import debrisComicUrl from '../../assets/startrail/comic-debris.jpg';
import debrisSetpiecesUrl from '../../assets/startrail/debris-setpieces.png';
import { dispersedHeading, finishReload, knife, knifeSwingDirection, makeGun, medical, refillMagazine, reloadStages, slots, startReload, swapDuration, weapons } from './gear.ts';
import type { Bullet, BulletSpec, Gun, Impact, Slot, SpentMetal, Weapon, WeaponSwap } from './gear.ts';
import { balance, blockerClearance, defaultPixelStep, distance, maxPixelStep, onRay, pulseLightDuration, rayDistance, screen } from './outpost.ts';
import type { Box, EnemyKind, ExplorerKind, MapMode, Point } from './outpost.ts';
import { expeditionStages, nextStage, outpostStage, requiredStationsRemaining } from './expedition-maps.ts';
import type { ExpeditionMap, StageStation } from './expedition-maps.ts';
import { arrivalRadius, companionCombatWeight, concealed, EncounterDirector, encounterRange, EnemyFlow, escortChase, observationScan,
  openPath, partyEncounter, partyOutsideArrival, scaledPatrols, stageDefense } from './encounters.ts';
import { StoryIntro } from './story.ts';
import { LayerFade, SceneFade } from './scene-fade.ts';
import { powerTransfer } from './power-transfer.ts';
import { routeSignal } from './route-signal.ts';
import { makeCruiserRenderer, makeOutpostRenderer, restartArea } from './render.ts';
import { cameraView, maxCameraSpan, playerHitFeedback, projectToScreen, projectToWorld } from './camera.ts';
import { createIndirectLighting } from './gi.ts';
import type { LightingOptions } from './gi.ts';
import type { ActorArt, EnemyBolt, Frame, MuzzleLight, Phase, ResidentArt, Spark, StageInteraction, Trace, Warning } from './render.ts';
import { createOutpostAudio, deviceVolume } from './sound.ts';
import { piecePuzzle } from './puzzle.ts';
import type { ChallengeFeedback, InteractionChallenge } from './challenge.ts';
import { flarePoseAt, SupportGear, supportSpecs, turretSite } from './support.ts';
import type { Emplacement, Flare, SupplyField } from './support.ts';
import { distanceToLight, flashlightLevel } from './visibility.ts';
import { activeStatuses, applyStatus, rollCombatStatus, rollStatus, shortenStatuses, statusModifiers, tickStatuses } from './status.ts';
import type { BlockingStatus, Statuses } from './status.ts';
import { applyWeaponTuning, readWeaponTuning, tuningStorageKey } from './weapon-table.ts';
import { weaponPose, heldPose, supportPose } from './weapon-pose.ts';
import { drawGamePointer, isHudPointer } from './reticle.ts';
import { createSpriteShadows } from './shadow.ts';
import { combineBlockers, indexBlockers } from './raycast-grid.ts';
import type { ShadowMode } from './shadow.ts';
import { pilotKeys } from './coop.ts';
import { StartrailTouchControls } from './touch-controls.ts';
import type { CoopSceneLink, ExpeditionFrame, ExpeditionWorld, PilotFrame, PilotInput, VisualGear, WeaponMount } from './coop.ts';
import { cruiserBerths, cruiserCache, cruiserTargets, cruiserWalkable, cruiserWalls, cruiserWorld, deckMenuChoice, drawCruiserHud, sectionNearby } from './cruiser.ts';
import type { DeckSection, DeckSelection } from './cruiser.ts';
import { defaultLoadout } from './loadout.ts';
import type { DeckCommand, Loadout } from './loadout.ts';
import { alternateExplorer } from './round.ts';
import type { StartrailSettings, StartrailStage } from './round.ts';
import { sceneText } from './labels.ts';
import type { SceneMessage } from './labels.ts';

const timestep = 1 / 60;
const steeringAngles = [0, .67, -.67, 1.26, -1.26];
const TAU = Math.PI * 2;
const sortieStages = Object.values(expeditionStages);
const keys = ['W', 'A', 'S', 'D', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'E', 'R', 'F', 'ALT', 'Q', 'ESC', 'TAB', 'ENTER'] as const;
type Keys = Record<typeof keys[number], Phaser.Input.Keyboard.Key>;
type Body = Phaser.Physics.Matter.Image;
type Enemy = {
  body: Body; kind: EnemyKind; hp: number; aim: number; state: 'chase' | 'windup' | 'dash' | 'recover';
  stateUntil: number; hitUntil: number; attackAt: number; shotUntil?: number; lastArt?: ActorArt;
  statuses: Statuses; clock: number; medicSlow: number; reinforcement: boolean; waypoint?: Point; pursuing?: boolean;
  target?: Victim; nextTargetCheck?: number;
};
type Ally = { body: Body; kind: ExplorerKind; hp: number; statuses: Statuses; invulnerableUntil: number; aim: number };
type TrainingDummy = { body: Body; hp: number; statuses: Statuses };
type Victim = Body | Emplacement;
type PropKind = keyof typeof balance.props;
type Prop = { body: Body; kind: PropKind; hp: number; hitUntil: number };
type Fallen = Omit<ActorArt, 'kind' | 'fallen'> & { kind: EnemyKind; at: number; knockback: Point };
type Bolt = EnemyBolt & { source: Enemy; speed: number; left: number };
type Trigger = { held: boolean; tapped: boolean };
type Slash = { weapon?: Weapon; heading: number; startedAt: number; struck: boolean; direction: 1 | -1 };
type ChallengeSession = { game: InteractionChallenge; location: Point; reach: number; solve: () => void };
type Roll = { stage: 'moving'; heading: number; origin: Point; startedAt: number }
  | { stage: 'recovering'; heading: number; startedAt: number };
type Resident = { body: Body; state: ResidentArt['state']; hiding: boolean; moving: boolean; trail: Point[] };
type FieldWeapon = 'orb' | 'bounce' | 'grenade' | 'frostTrap';
type FieldShot = Point & { weapon: FieldWeapon; owner: Pilot; heading: number; born: number; next: number;
  target?: Point; rising: number; lastHit?: Enemy };
type ExpeditionProgress = { time: number; kills: number };
type Pilot = Ally & {
  actionTime: number; flashlightOn: boolean; healthBar?: Phaser.Time.TimerEvent;
  medicalBeam?: { target: Enemy | Ally | TrainingDummy | 'self'; enemy: boolean }; medicalWaver?: number;
  lastHit?: { time: number; heading: number; healthFraction: number };
  blockedStatus?: { kind: BlockingStatus; time: number }; blockedMovement: boolean;
  roll?: Roll; rollRequested: boolean; gaitDistance: number; walkFrame?: number;
  gear: SupportGear; guns: Record<Slot, Gun>; triggers: Record<Slot, Trigger>; selected: Slot; swap?: WeaponSwap;
  turretHold: number; turretDeploy?: { heading: number; time: number; point: Point };
  slash?: Slash; knifeEquipped: boolean; lastSlash?: { at: number; direction: Slash['direction'] };
};

const isPilot = (actor: Ally): actor is Pilot => 'gear' in actor;

export type OutpostIntegration = {
  settings: StartrailSettings; coop?: CoopSceneLink;
  started: () => boolean; ended: () => boolean; interval: () => number;
  finish: (success: boolean) => void; stageChanged: (stage: ExpeditionMap['id']) => void;
};

function freshPilot(body: Body, kind: ExplorerKind, walkable: ExpeditionMap['walkable'], loadout = defaultLoadout): Pilot {
  const gear = new SupportGear(walkable);
  gear.equip(loadout.support);
  return { body, kind, aim: 0, statuses: {}, hp: balance.player.health, invulnerableUntil: 0,
    actionTime: 0, flashlightOn: true, blockedMovement: false, rollRequested: false, gaitDistance: 0,
    gear, guns: { primary: makeGun(loadout.primary), sidearm: makeGun(loadout.sidearm) }, selected: 'primary',
    triggers: { primary: { held: false, tapped: false }, sidearm: { held: false, tapped: false } },
    turretHold: 0, knifeEquipped: false };
}

import surfaceTerrainUrl from '../../assets/startrail/terrain/surface.webp';
import cavernTerrainUrl from '../../assets/startrail/terrain/cavern.webp';
import auroraTerrainUrl from '../../assets/startrail/terrain/aurora.webp';
import stationTerrainUrl from '../../assets/startrail/terrain/station.webp';
import terrainRoofsUrl from '../../assets/startrail/terrain/shapes.webp';
import terrainLandmarksUrl from '../../assets/startrail/terrain/landmarks.webp';
import terrainLampsUrl from '../../assets/startrail/terrain/lamps.webp';

const stageTextures = {
  '1-1': { tiles: surfaceTerrainUrl, comic: outpostComicUrl },
  '1-2': { tiles: cavernTerrainUrl, comic: observatoryComicUrl, fixtures: observatorySetpiecesUrl },
  '1-3': { tiles: auroraTerrainUrl, comic: auroraComicUrl, fixtures: auroraSetpiecesUrl },
  '1-4': { tiles: stationTerrainUrl, comic: debrisComicUrl, fixtures: debrisSetpiecesUrl },
};
const greenhousePower = {
  title: '온실 순환 복구', labels: ['흡입', '순환', '정화'],
  instruction: '흡입 밸브부터 정화 장치까지 물길을 연결하세요.',
  hint: '온실의 예비 전력 셀이 중계기에 연결됩니다.',
};
const greenhousePowerEn = {
  title: 'Restore greenhouse circulation', labels: ['Intake', 'Pump', 'Filter'],
  instruction: 'Connect the water line from the intake to the filter.',
  hint: 'The reserve power cell will connect to the relay.',
};
const cargoClamp = {
  title: '하역장 집게 조작', labels: ['레일', '집게', '센서'], sequence: [2, 0, 1, 2],
  input: '점등 순서대로 눌러 집게의 안전 잠금장치를 푸세요.',
};
const cargoClampEn = {
  title: 'Release the salvage clamp', labels: ['Rail', 'Clamp', 'Sensor'],
  input: 'Repeat the sequence to unlock the clamp.',
};

const airFriction = .11;
const relayRush = new Set<EnemyKind>(['starTick', 'coralHopper', 'rimeSkitter', 'mite', 'grub', 'boar']);
const enemyColors = { mite: '#9af2e1', boar: '#c6bcff', scout: '#ffb28a', sentinel: '#c9e786', spore: '#a6e9ff', grub: '#ccd3ff',
  starTick: '#ffe384', coralHopper: '#ffab98', rimeSkitter: '#c5d9ff' } as const;

function mouseSlot(button: number): Slot | undefined {
  return button === 0 ? 'primary' : button === 2 ? 'sidearm' : undefined;
}

function isPageControl(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('input, button, a, textarea, select, [contenteditable]');
}

function boxFor(prop: Prop, center: Point = prop.body): Box {
  const { width, height } = balance.props[prop.kind];
  return { x: center.x - width / 2, y: center.y - height / 2, width, height };
}

function enemyPose(enemy: Enemy, hit: number) {
  if (enemy.kind === 'mite') return hit > 0 ? 3 : undefined;
  if (enemy.clock < (enemy.shotUntil ?? 0)) return 3;
  return enemy.state === 'windup' ? enemy.kind === 'boar' ? 2 : 3 : enemy.state === 'dash' ? 3 : undefined;
}

export class OutpostScene extends Phaser.Scene {
  constructor(private readonly hud: CanvasRenderingContext2D, private readonly onReady: (stage: ExpeditionMap) => void,
    private storyLanguage: 'ko' | 'en' = 'ko', private readonly integrated?: OutpostIntegration) {
    super();
    this.audio = createOutpostAudio(Boolean(integrated));
    if (integrated) {
      this.explorer = integrated.settings.explorer;
      this.bringAlly = integrated.settings.companion && !integrated.coop;
      if (integrated.coop) {
        this.stage = expeditionStages[integrated.coop.stage()];
        this.inCruiser = integrated.coop.mode() === 'cruiser';
        this.restoreCrewLoadouts(integrated.coop);
      }
    }
    if (!integrated?.coop && import.meta.env.DEV) {
      try { Object.assign(weapons, applyWeaponTuning(readWeaponTuning(JSON.parse(localStorage.getItem(tuningStorageKey) ?? '{}')))); }
      catch { Object.assign(weapons, applyWeaponTuning()); }
    } else Object.assign(weapons, applyWeaponTuning());
  }

  private keyboard!: Keys;
  private readonly touch = new StartrailTouchControls();
  private readonly coarsePointer = matchMedia('(pointer: coarse)');
  private usingTouch = false;
  private deckSelected?: DeckSelection;
  private deckFeedback?: { point: Point; at: number };
  private get showTouchControls() { return this.coarsePointer.matches || this.usingTouch; }
  private explorer: ExplorerKind = 'solori';
  private lead!: Pilot;
  private pilot!: Pilot;
  private teammates: { role: Role; pilot: Pilot; flow: EnemyFlow }[] = [];
  private remoteAim?: Point;
  private externalPause = false;
  private lastNetworkSend = -Infinity;
  private remoteFrame?: ExpeditionFrame;
  private remotePosition?: Point;
  private remoteOpacity = 1;
  private pressed = 0;
  private get remoteView() { return this.integrated?.coop?.host === false; }
  private get ownChallenge() { return this.pilot === this.lead ? this.activeChallenge : undefined; }
  private get localSeat() { const link = this.integrated?.coop; return link ? Math.max(0, link.players.indexOf(link.role)) : 0; }
  private get worldBounds() { return this.inCruiser ? cruiserWorld : this.stage.world; }
  private get walkable() { return this.inCruiser ? cruiserWalkable : this.stage.walkable; }
  private get live() { return !this.externalPause && (!this.integrated || this.integrated.started()); }
  private renderOutpost!: ReturnType<typeof makeOutpostRenderer>;
  private readonly shadows = createSpriteShadows();
  private readonly indirectLighting = createIndirectLighting();
  private lighting: LightingOptions = { mode: 'cascades', directStrength: .50, strength: .40, preview: false };
  private shadowMode: ShadowMode = 'auto';
  private stage: ExpeditionMap = outpostStage;
  private inCruiser = true;
  private deckMenu?: DeckSection;
  private deckCommand?: DeckCommand;
  private crewLoadouts: Loadout[] = Array.from({ length: 4 }, () => ({ ...defaultLoadout }));
  private previousStage?: ExpeditionProgress;
  private story?: StoryIntro;
  private showIntro = true;
  private readonly fade = new SceneFade();
  private readonly mapFade = new LayerFade<Exclude<MapMode, 'off'>>();
  private readonly challengeFade = new LayerFade<InteractionChallenge>();
  private fadeWasVisible = false;
  private restartQueued = false;
  private lastUpdateAt?: number;
  private get transitioning() { return this.fade.active || this.restartQueued; }
  private resident?: Resident;
  private completedStations = new Set<StageStation>();
  private scan?: { point: StageStation; time: number };
  private notice?: { message: SceneMessage; until: number };
  private bringAlly = false;
  private ally?: Ally;
  private useTrainingDummy = false;
  private trainingDummy?: TrainingDummy;
  private muzzleLights: MuzzleLight[] = [];
  private props: Prop[] = [];
  private enemies: Enemy[] = [];
  private enemyFlow!: EnemyFlow;
  private encounters = new EncounterDirector();
  private securityGate?: ReturnType<Phaser.Physics.Matter.Factory['rectangle']>;
  private traces: Trace[] = [];
  private sparks: Spark[] = [];
  private bullets: Bullet[] = [];
  private fieldShots: FieldShot[] = [];
  private spentMetal: SpentMetal[] = [];
  private fallen: Fallen[] = [];
  private bolts: Bolt[] = [];
  private rings: Frame['rings'] = [];
  private supplies = new Set<Point>();
  private pixelStep: number = defaultPixelStep;
  private phase: Phase = 'approach';
  private cameraSpan = 1;
  private cameraPosition = { x: 0, y: 0 };
  private previousCamera = { x: 0, y: 0 };
  private previousPositions = new WeakMap<Body, Point>();
  private readonly audio: ReturnType<typeof createOutpostAudio>;
  private elapsed = 0;
  private accumulator = 0;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private groundArms: (Point & { gun: Gun })[] = [];
  private get support() { return this.pilot.gear; }
  private get pilots() { return [this.lead, ...this.teammates.map(({ pilot }) => pilot)]; }
  private get activeDevices() { return this.pilots.flatMap(({ gear }) => [gear.turret, gear.drone].filter((unit): unit is Emplacement => !!unit)); }
  private get activeFlares() { return this.pilots.flatMap(({ gear }) => gear.flares); }
  private supportFields: SupplyField[] = [];
  private readonly flareBodies = new Map<Flare, Body>();
  private relayPuzzle?: InteractionChallenge;
  private activeChallenge?: ChallengeSession;
  private relayTime = 0;
  private gateOpenedAt = 0;
  private wave = 0;
  private defeated = 0;
  private mapMode: MapMode = 'off';
  private pointerSeen = false;
  private pointerInside = false;
  private restartRequested = false;

  preload() {
    this.load.image('crew', crewUrl);
    this.load.image('weapons', weaponsUrl);
    this.load.image('armory', armoryUrl);
    this.load.image('kommi', kommiUrl);
    this.load.image('devices', devicesUrl);
    this.load.image('expedition-equipment', equipmentUrl);
    this.load.image('solori-locomotion', locomotionUrl);
    this.load.image('solori-vertical', verticalSoloriUrl);
    this.load.image('monsters-vertical', verticalMonstersUrl);
    this.load.image('solori-diagonal', diagonalSoloriUrl);
    this.load.image('monsters-diagonal', diagonalMonstersUrl);
    this.load.image('enemy-directions', enemyDirectionsUrl);
    this.load.image('outpost-enemies', enemiesUrl);
    this.load.image('outpost-fallen', fallenUrl);
    this.load.image('outpost-swarm', swarmUrl);
    this.load.image('outpost-setpieces', setpiecesUrl);
    this.load.image('outpost', outpostUrl);
    this.load.image('solori-armed', soloriArmedUrl);
    this.load.image('kommi-armed', kommiArmedUrl);
    this.load.image('explorer-hands', handsUrl);
    this.load.image('medical-dummy', dummyUrl);
    if (this.inCruiser) {
      this.load.image('cruiser', cruiserUrl);
      this.load.image('cruiser-armory', armoryBackgroundUrl);
      this.load.image('cruiser-stores', storesBackgroundUrl);
      return;
    }
    const id = this.stage.id;
    const art = stageTextures[id];
    this.load.image(`tiles-${id}`, art.tiles);
    this.load.image(`comic-${id}`, art.comic);
    if ('fixtures' in art) this.load.image(`fixtures-${id}`, art.fixtures);
    this.load.image('terrain-roofs', terrainRoofsUrl);
    this.load.image('terrain-landmarks', terrainLandmarksUrl);
    this.load.image('terrain-lamps', terrainLampsUrl);
    if (id === '1-2') this.load.image('resident', residentUrl);
    this.load.image('relay-puzzle', puzzleUrl);
  }

  create() {
    this.reset();
    this.game.canvas.tabIndex = 0;
    this.keyboard = this.input.keyboard!.addKeys(keys.join(','), false) as Keys;
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) this.touch.drag(pointer.id, this.pointerPosition(pointer));
      else this.pointerSeen = this.pointerInside = true;
      this.activeChallenge?.game.pointerMove(pointer.id, this.pointerPosition(pointer));
    });
    this.input.on('wheel', (pointer: Phaser.Input.Pointer, _targets: unknown[], _dx: number, dy: number) => {
      if (this.deckMenu || !dy || !Number.isFinite(dy) || this.story || this.transitioning || this.activeChallenge || this.mapOpen || this.finished()) return;
      const event = pointer.event as WheelEvent;
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 120 : 1;
      this.pointerSeen = this.pointerInside = true;
      this.zoomCamera(Phaser.Math.Clamp(this.cameraSpan + dy * unit / 1000, 1, maxCameraSpan));
    });
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.usingTouch = pointer.wasTouch;
      if (!pointer.wasTouch) this.pointerSeen = this.pointerInside = true;
      this.game.canvas.focus({ preventScroll: true });
      this.audio.unlock();
      if (!this.live || this.integrated?.ended()) return;
      if (this.transitioning) return;
      if (this.deckMenu) {
        if (pointer.button === 0 || pointer.wasTouch) this.clickCruiser(pointer);
        return;
      }
      if (this.story) {
        if (!this.remoteView && (pointer.button === 0 || pointer.wasTouch)) this.turnStoryPage();
        return;
      }
      if (this.finished()) {
        if (this.integrated) return;
        const button = restartArea;
        const point = this.pointerPosition(pointer);
        if ((pointer.button === 0 || pointer.wasTouch) && point.x >= button.x && point.x <= button.x + button.width && point.y >= button.y && point.y <= button.y + button.height) this.restartRequested = true;
        return;
      }
      if (this.activeChallenge) {
        if (pointer.button === 0 || pointer.wasTouch) this.challengeFeedback(this.activeChallenge.game.pointerDown(pointer.id, this.pointerPosition(pointer), this.elapsed));
        return;
      }
      const point = this.pointerPosition(pointer);
      if (pointer.wasTouch && this.touch.start(pointer.id, point, this.mapOpen ? 'map' : 'field')) return;
      if (isHudPointer(point) || this.mapOpen || this.pilot.roll) return;
      if (pointer.wasTouch && !this.touch.startAim(pointer.id, point)) return;
      const slot = pointer.wasTouch ? this.touch.slot : mouseSlot(pointer.button);
      if (slot && !this.denyAction(statusModifiers(this.pilot.statuses, this.elapsed).attackBlock)) {
        this.requestSwap(slot);
        this.pilot.triggers[slot] = { held: true, tapped: true };
      }
    });
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) this.audio.unlock();
      if (this.activeChallenge) {
        this.challengeFeedback(this.activeChallenge.game.pointerUp(pointer.id, this.pointerPosition(pointer), this.elapsed));
        return;
      }
      this.releasePointer(pointer);
    });
    this.input.on('pointerupoutside', (pointer: Phaser.Input.Pointer) => {
      this.activeChallenge?.game.cancelDrag();
      this.releasePointer(pointer);
    });
    this.game.canvas.addEventListener('touchcancel', this.cancelTouchInput);
    this.input.on('gameout', () => { this.pointerInside = false; this.activeChallenge?.game.cancelDrag(); this.stopFiring(); });
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (isPageControl(event.target)) return;
      this.audio.unlock();
      if (!this.live || this.integrated?.ended()) return;
      if (this.story) {
        if (!this.remoteView && !event.repeat && (event.code === 'Enter' || event.code === 'Space' || event.code === 'ArrowRight')) {
          event.preventDefault(); this.turnStoryPage();
        }
        return;
      }
      if (event.code === 'Tab' || event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
      if (event.key === 'Alt' && document.activeElement === this.game.canvas) event.preventDefault();
      if (event.code === 'Space' && !event.repeat) this.pilot.rollRequested = true;
    });
    this.input.keyboard!.on('keyup-ALT', (event: KeyboardEvent) => {
      if (document.activeElement === this.game.canvas) event.preventDefault();
    });
    this.game.events.on(Phaser.Core.Events.BLUR, this.clearInput, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.BLUR, this.clearInput, this);
      this.events.off(Phaser.Scenes.Events.RENDER, this.paint, this);
      this.renderOutpost?.dispose();
      this.game.canvas.removeEventListener('touchcancel', this.cancelTouchInput);
      this.audio.end();
    });
    this.events.off(Phaser.Scenes.Events.DESTROY, this.audio.dispose);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.audio.dispose);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.shadows.dispose);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.shadows.dispose);
    this.events.off(Phaser.Scenes.Events.DESTROY, this.indirectLighting.dispose);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.indirectLighting.dispose);

    this.events.on(Phaser.Scenes.Events.RENDER, this.paint, this);
    this.onReady(this.stage);
    this.integrated?.stageChanged(this.stage.id);
    const { gameContext } = this.game.renderer as Phaser.Renderer.Canvas.CanvasRenderer;
    const stage = this.stage;
    const { obstacles, gate, crates, crystals, landing } = stage;
    const surfaceStage = stage.id === '1-1';
    const atlases = {
      crew: this.texture('crew'), locomotion: this.texture('solori-locomotion'), verticalSolori: this.texture('solori-vertical'),
      verticalMonsters: this.texture('monsters-vertical'), outpost: this.texture('outpost'), tiles: this.texture(this.inCruiser ? 'cruiser' : `tiles-${stage.id}`),
      diagonalSolori: this.texture('solori-diagonal'), enemies: this.texture('outpost-enemies'), fallen: this.texture('outpost-fallen'), setpieces: this.texture('outpost-setpieces'),
      diagonalMonsters: this.texture('monsters-diagonal'), enemyDirections: this.texture('enemy-directions'), swarm: this.texture('outpost-swarm'),
      gear: this.texture('weapons'), equipment: this.texture('expedition-equipment'), armory: this.texture('armory'), hands: this.texture('explorer-hands'),
      kommi: this.texture('kommi'), soloriArmed: this.texture('solori-armed'), kommiArmed: this.texture('kommi-armed'), devices: this.texture('devices'),
      dummy: this.texture('medical-dummy'), resident: !this.inCruiser && stage.id === '1-2' ? this.texture('resident') : undefined,
      fixtures: this.inCruiser || surfaceStage ? undefined : this.texture(`fixtures-${stage.id}`),
    };
    if (this.inCruiser) {
      this.renderOutpost = makeCruiserRenderer(gameContext, this.hud, atlases, this.shadows);
      this.addTerrainBarriers(indexBlockers(cruiserWalls));
      this.spawnCrew(cruiserBerths);
      if (!this.remoteView) for (const point of cruiserTargets) this.spawnProp('crate', point);
      this.follow(1);
      this.previousCamera = { ...this.cameraPosition };
      return;
    }
    this.renderOutpost = makeOutpostRenderer(gameContext, this.hud,
      { ...atlases, roofs: this.texture('terrain-roofs'), landmarks: this.texture('terrain-landmarks'), lamps: this.texture('terrain-lamps') }, this.shadows, this.indirectLighting, stage);
    this.addTerrainBarriers(obstacles);
    this.securityGate = this.addBarrier(gate);
    for (const point of crates) this.spawnProp('crate', point);
    for (const point of crystals) this.spawnProp('crystal', point);
    const positions = [landing, ...[-1, 1, 2].map(index => ({ x: landing.x + 28 * index, y: landing.y + (index === 2 ? 26 : 12) }))]
      .map(point => stage.walkable(point) ? point : landing);
    this.spawnCrew(positions);
    if (this.bringAlly) {
      const body = this.makeBody(positions[1], balance.player.mass, { type: 'circle', radius: balance.player.radius });
      this.ally = freshPilot(body, alternateExplorer(this.explorer), stage.walkable, this.crewLoadouts[1]);
    }
    if (this.useTrainingDummy && surfaceStage) {
      const body = this.makeBody({ x: landing.x - 38, y: landing.y - 45 }, 2, { type: 'circle', radius: 10 }).setStatic(true);
      this.trainingDummy = { body, hp: 50, statuses: {} };
      this.resetDummy();
    }
    if ('shelter' in stage) {
      const body = this.makeBody(stage.shelter, .8, { type: 'circle', radius: 8 }).setSensor(true).setStatic(true);
      this.resident = { body, state: 'waiting', hiding: false, moving: false, trail: [] };
      this.showNotice(['파루미 · 물소리가 갈리는 곳에서 대피실의 주황빛을 찾아요.', 'Parumi · Look for the shelter’s amber light where the channel forks.']);
    }
    if (stage.id === '1-4') this.showNotice(['파루미 · 북쪽 온실과 남쪽 하역장에 중계기용 부품이 있어요.', 'Parumi · Find relay parts in the north greenhouse and south salvage bay.']);
    this.follow(1);
    this.previousCamera = { ...this.cameraPosition };
    this.story = this.showIntro ? new StoryIntro(stage, this.texture(`comic-${stage.id}`), this.storyLanguage, !this.remoteView) : undefined;
    this.game.canvas.style.cursor = this.story && !this.remoteView ? 'pointer' : '';
  }

  private spawnCrew(positions: readonly Point[]) {
    const spawn = (index: number) => freshPilot(
      this.makeBody(positions[index], balance.player.mass, { type: 'circle', radius: balance.player.radius }),
      index % 2 ? alternateExplorer(this.explorer) : this.explorer, this.walkable, this.crewLoadouts[index]);
    this.lead = this.pilot = spawn(this.localSeat);
    const link = this.integrated?.coop;
    if (link?.host) this.teammates = link.players.slice(1).map((role, index) =>
      ({ role, pilot: spawn(index + 1), flow: new EnemyFlow(this.stage) }));
  }

  private paintCruiserMenu(frame: Frame, camera: Box, loadout: Loadout) {
    if (this.mapOpen) return;
    drawCruiserHud(this.hud, {
      gear: this.texture('weapons'), armory: this.texture('armory'), devices: this.texture('devices'),
      expansion: this.texture('expedition-equipment'), armoryBackground: this.texture('cruiser-armory'),
      storesBackground: this.texture('cruiser-stores'),
    }, camera, frame.player, loadout, this.storyLanguage, sortieStages, this.stage.id,
    this.deckMenu, this.deckSelected, this.deckFeedback, !this.remoteView);
    if (this.deckMenu && !this.usingTouch && this.pointerInside) drawGamePointer(this.hud, frame.aim);
  }

  private clickCruiser(pointer: Phaser.Input.Pointer) {
    if (!this.deckMenu) return;
    const point = this.pointerPosition(pointer);
    const choice = deckMenuChoice(this.deckMenu, sortieStages, point, this.deckSelected);
    if (!choice) return;
    this.deckFeedback = { point, at: performance.now() };
    if (choice.kind === 'close') { this.deckMenu = this.deckSelected = undefined; return; }
    if (choice.kind === 'inspect') { this.deckSelected = choice.item; return; }
    if (choice.kind === 'deploy') {
      if (!this.remoteView) this.dispatchFromCruiser(choice.stage);
      return;
    }
    if (this.remoteView) this.deckCommand = choice.command;
    else this.applyDeckCommand(this.lead, choice.command);
    this.audio.play('swap');
  }

  private applyDeckCommand(pilot: Pilot, command: DeckCommand) {
    const here = sectionNearby(pilot.body)?.id;
    if (command.kind === 'weapon' ? here !== 'armory' : here !== 'equipment') return;
    const loadout = this.crewLoadouts[this.pilots.indexOf(pilot)];
    if (command.kind === 'weapon' && loadout[command.slot] !== command.id) {
      loadout[command.slot] = command.id;
      pilot.guns[command.slot] = makeGun(command.id);
      pilot.swap = undefined;
      pilot.knifeEquipped = false;
    } else if (command.kind === 'support' && loadout.support !== command.id) {
      loadout.support = command.id;
      pilot.gear = new SupportGear(this.walkable);
      pilot.gear.equip(command.id);
    }
  }

  private dispatchFromCruiser(id: StartrailStage) {
    this.transition(() => {
      const coop = this.integrated?.coop;
      if (coop && !coop.checkpoint(id, 'field', this.crewLoadouts.slice(0, coop.players.length))) return;
      this.stage = expeditionStages[id];
      this.showIntro = true;
      this.inCruiser = false;
      this.restartScene();
    });
  }

  private restoreCrewLoadouts(link: CoopSceneLink) {
    const saved = link.loadouts();
    if (saved) saved.forEach((loadout, index) => { this.crewLoadouts[index] = { ...loadout }; });
  }

  private syncSceneFromRoom(link: CoopSceneLink) {
    const nextId = link.stage();
    const deck = link.mode() === 'cruiser';
    if (this.restartQueued) return true;
    if (nextId === this.stage.id && deck === this.inCruiser) return false;
    this.stage = expeditionStages[nextId];
    this.restoreCrewLoadouts(link);
    this.inCruiser = deck;
    this.showIntro = true;
    this.restartScene();
    return true;
  }

  private toggleDeckMenu(position: Point) {
    this.deckMenu = this.deckMenu ? undefined : sectionNearby(position)?.id;
    this.deckSelected = undefined;
    this.deckFeedback = undefined;
    this.touch.clear();
    this.stopFiring();
    if (this.deckMenu) this.audio.play('swap');
  }

  private reset() {
    this.lastUpdateAt = undefined;
    this.renderOutpost = undefined!;
    this.remoteFrame = undefined; this.remotePosition = undefined; this.remoteOpacity = 1;
    this.deckMenu = this.deckSelected = undefined; this.deckFeedback = undefined; this.deckCommand = undefined;
    this.touch.clear();
    this.closedWallGeometry = indexBlockers([...this.stage.obstacles, this.stage.gate]);
    indexBlockers(this.stage.obstacles);
    this.indirectLighting.reset();
    this.props = []; this.enemies = []; this.traces = []; this.sparks = []; this.bullets = []; this.fieldShots = []; this.spentMetal = [];
    if (!this.inCruiser) this.enemyFlow = new EnemyFlow(this.stage);
    this.encounters = new EncounterDirector();
    this.fallen = []; this.bolts = []; this.rings = []; this.supplies = new Set(this.inCruiser ? [cruiserCache] : this.stage.caches);
    this.fade.enter(); this.restartQueued = false; this.resident = undefined; this.notice = undefined; this.story = undefined;
    this.mapFade.reset(); this.challengeFade.reset();
    this.completedStations.clear(); this.scan = undefined;
    this.ally = undefined; this.teammates = []; this.remoteAim = undefined; this.securityGate = undefined;
    this.trainingDummy = undefined; this.muzzleLights = [];
    this.flareBodies.clear();
    this.phase = 'approach'; this.cameraSpan = 1; this.cameraPosition = { x: 0, y: 0 }; this.previousPositions = new WeakMap();
    this.elapsed = 0; this.accumulator = 0;
    this.groundArms = (this.inCruiser ? [] : this.stage.weaponPickups).map(pickup => ({ x: pickup.x, y: pickup.y, gun: makeGun(pickup.weapon) }));
    this.supportFields = [];
    this.relayPuzzle = undefined; this.activeChallenge = undefined;
    this.relayTime = 0; this.gateOpenedAt = 0;
    this.wave = 0; this.defeated = 0; this.mapMode = 'off';
    this.remoteFrame = undefined; this.remotePosition = undefined; this.pressed = 0; this.remoteOpacity = 1;
    this.lastNetworkSend = -Infinity;
    this.pointerSeen = this.pointerInside = false; this.restartRequested = false;
    this.audio.begin();
  }

  setPixelStep(value: number) {
    this.pixelStep = Number.isFinite(value) ? Phaser.Math.Clamp(Math.round(value), 1, maxPixelStep) : defaultPixelStep;
  }

  setLighting(options: LightingOptions) { this.lighting = options; }

  setShadowMode(mode: ShadowMode) {
    if (mode === this.shadowMode) return;
    this.shadowMode = mode;
    this.indirectLighting.reset();
  }

  lightingDiagnostics() { return this.indirectLighting.diagnostics(); }

  unlockAudio() { this.audio.unlock(); }

  isMuted() { return this.audio.isMuted(); }

  setMuted(value: boolean) { this.audio.setMuted(value); }

  setVolume(value: number) { this.audio.setVolume(value); }

  setExternalPause(paused: boolean) {
    this.externalPause = paused;
    if (paused && this.pilot) {
      this.clearInput();
      for (const { pilot } of this.teammates) this.withPilot(pilot, () => this.stopFiring());
      this.audio.syncDevices(undefined, undefined, this.lead.body);
    }
  }

  setLanguage(language: 'ko' | 'en') {
    if (this.storyLanguage === language) return;
    this.storyLanguage = language;
    this.story?.setLanguage(language);
  }

  startExpedition(explorer: ExplorerKind, withAlly: boolean, withDummy = false) {
    this.audio.unlock();
    return this.transition(() => {
      this.explorer = explorer;
      this.bringAlly = withAlly;
      this.useTrainingDummy = withDummy;
      this.stage = outpostStage; this.previousStage = undefined; this.showIntro = true; this.inCruiser = true;
      this.restartScene();
    });
  }

  private transition(swap: () => void) {
    if (this.restartQueued || !this.fade.switchTo(swap)) return false;
    this.clearInput();
    return true;
  }

  private restartScene() {
    this.restartQueued = true;
    this.scene.restart();
  }

  private turnStoryPage() {
    if (this.transitioning || !this.story) return;
    this.transition(() => {
      if (!this.story?.advance()) return;
      this.story = undefined;
      this.showIntro = false;
      this.game.canvas.style.cursor = '';
      this.clearInput();
    });
  }

  private showNotice(message: SceneMessage) { this.notice = { message, until: this.elapsed + 4.7 }; }

  private texture(key: string) {
    return this.textures.get(key).getSourceImage() as HTMLImageElement;
  }

  private addBarrier(box: Box) {
    return this.matter.add.rectangle(box.x + box.width / 2, box.y + box.height / 2, box.width, box.height, { isStatic: true, friction: .025 });
  }

  private addTerrainBarriers(boxes: readonly Box[]) {
    const chunks = new Map<string, MatterJS.BodyType[]>();
    const options = { isStatic: true, friction: .025 };
    for (const box of boxes) {
      if (!box.polygon) { this.addBarrier(box); continue; }
      const { center, vertices } = box.polygon;
      const part = this.matter.bodies.fromVertices(center.x, center.y, [vertices.map(point => ({ ...point }))], options);
      if (part.parts.length !== 1) { this.matter.world.add(part); continue; }
      const key = `${Math.floor(center.x / 144)},${Math.floor(center.y / 144)}`;
      const parts = chunks.get(key);
      if (parts) parts.push(part);
      else chunks.set(key, [part]);
    }
    for (const parts of chunks.values()) {
      // Matter still tests the original convex faces. The compound hull is used for the broadphase.
      this.matter.world.add(parts.length === 1 ? parts[0] : this.matter.body.create({ ...options, parts }));
    }
  }

  private makeBody(point: Point, mass: number, shape: Phaser.Types.Physics.Matter.MatterSetBodyConfig) {
    const body = this.matter.add.image(point.x, point.y, '__WHITE');
    return body.setBody(shape).setMass(mass).setFixedRotation().setFriction(.023, airFriction, .05).setBounce(.11).setVisible(false);
  }

  private spawnProp(kind: PropKind, point: Point) {
    const stats = balance.props[kind];
    const body = this.makeBody(point, stats.mass, { type: 'rectangle', width: stats.width, height: stats.height });
    if (stats.anchored) body.setStatic(true);
    this.props.push({ body, kind, hp: stats.hp, hitUntil: 0 });
  }

  private spawn(kind: EnemyKind, position: Point, reinforcement = false) {
    const stats = balance[kind];
    const body = this.makeBody(position, stats.mass, { type: 'circle', radius: stats.radius });
    this.enemies.push({ body, kind, hp: stats.health, aim: Math.PI, state: 'chase', stateUntil: 0, hitUntil: 0, attackAt: this.elapsed + .42,
      statuses: {}, clock: this.elapsed, medicSlow: 0, reinforcement });
  }

  private readonly cancelTouchInput = () => {
    this.touch.clear();
    this.stopFiring();
    this.activeChallenge?.game.cancelDrag();
  };

  private releasePointer(pointer: Phaser.Input.Pointer) {
    if (pointer.wasTouch) {
      if (this.touch.release(pointer.id)) {
        for (const slot of slots) this.pilot.triggers[slot].held = false;
      }
      return;
    }
    const slot = mouseSlot(pointer.button);
    if (slot) this.pilot.triggers[slot].held = false;
  }

  private clearInput() {
    this.touch.clear();
    this.stopFiring();
    this.pressed = 0;
    this.activeChallenge?.game.cancelDrag();
    this.pilot.rollRequested = false;
    this.pilot.turretDeploy = undefined;
    this.input.keyboard?.resetKeys();
  }

  private stopFiring() {
    for (const slot of slots) this.pilot.triggers[slot] = { held: false, tapped: false };
  }

  private denyAction(kind: BlockingStatus | undefined) {
    if (!kind) return false;
    this.pilot.blockedStatus = { kind, time: this.elapsed };
    return true;
  }

  private finished() { return this.phase === 'defeated' || this.phase === 'cleared'; }

  private get encounterPartySize() { return this.teammates.length ? this.pilots.length : 1 + (this.ally && this.ally.hp > 0 ? companionCombatWeight : 0); }

  private closedWallGeometry: Box[] = [];

  private walls() { return this.inCruiser ? cruiserWalls : this.securityGate ? this.closedWallGeometry : this.stage.obstacles; }

  private blockerBoxes(): Box[] { return combineBlockers(this.walls(), this.props.map(prop => boxFor(prop))); }

  private get mapOpen() { return this.pilot === this.lead && this.mapMode === 'panel'; }

  private get controlsLocked() { return this.mapOpen || !!this.pilot.roll || !!this.ownChallenge || statusModifiers(this.pilot.statuses, this.elapsed).stunned; }

  private challengeFeedback(feedback?: ChallengeFeedback) {
    if (feedback === 'close') { this.closeChallenge(); return; }
    if (feedback === 'solved' && this.activeChallenge?.game.solved) {
      const solve = this.activeChallenge.solve;
      this.closeChallenge();
      solve();
    } else if (feedback) {
      this.audio.play(feedback === 'miss' ? 'casing' : 'swap', undefined, undefined, .45, feedback === 'placed' ? 1.3 : .9);
    }
  }

  private closeChallenge() {
    this.activeChallenge?.game.cancelDrag();
    this.activeChallenge = undefined;
    this.stopFiring();
  }

  private openChallenge(game: InteractionChallenge, location: Point, reach: number, solve: () => void) {
    this.activeChallenge = { game, location, reach, solve };
    this.mapMode = 'off';
    this.pilot.slash = undefined;
    this.stopFiring();
    this.audio.play('swap');
  }

  private follow(weight: number) {
    const target = cameraView({ x: this.pilot.body.x - screen.width * this.cameraSpan / 2,
      y: this.pilot.body.y - screen.height * this.cameraSpan / 2 }, this.cameraSpan, this.worldBounds);
    this.cameraPosition.x = Phaser.Math.Linear(this.cameraPosition.x, target.x, weight);
    this.cameraPosition.y = Phaser.Math.Linear(this.cameraPosition.y, target.y, weight);
  }

  private zoomCamera(span: number) {
    if (span === this.cameraSpan) return;
    const shift = (this.cameraSpan - span) / 2;
    const recenter = (point: Point) => cameraView({ x: point.x + screen.width * shift, y: point.y + screen.height * shift }, span, this.worldBounds);
    this.previousCamera = recenter(this.previousCamera);
    this.cameraPosition = recenter(this.cameraPosition);
    this.cameraSpan = span;
  }

  private hitFeedback() {
    const hit = this.pilot.lastHit;
    return hit && playerHitFeedback((this.time.now - hit.time) / 1000, hit.heading, hit.healthFraction, this.reducedMotion.matches);
  }

  private displayCamera(hit = this.hitFeedback()) {
    const origin = this.interpolate(this.previousCamera, this.cameraPosition);
    const camera = cameraView({ x: origin.x + (hit?.offset.x ?? 0), y: origin.y + (hit?.offset.y ?? 0) }, this.cameraSpan, this.worldBounds);
    const scaleX = this.scale.width / camera.width, scaleY = this.scale.height / camera.height;
    return cameraView({ x: Math.round(camera.x * scaleX) / scaleX, y: Math.round(camera.y * scaleY) / scaleY }, this.cameraSpan, this.worldBounds);
  }

  private interpolate(previous: Point, current: Point) {
    const alpha = Math.min(1, this.accumulator / timestep);
    return { x: Phaser.Math.Linear(previous.x, current.x, alpha), y: Phaser.Math.Linear(previous.y, current.y, alpha) };
  }

  private visualPosition(body: Body): Point {
    const previous = this.previousPositions.get(body);
    return previous ? this.interpolate(previous, body) : { x: body.x, y: body.y };
  }

  private pointerPosition(pointer: Phaser.Input.Pointer): Point {
    return { x: pointer.x * screen.width / this.scale.width, y: pointer.y * screen.height / this.scale.height };
  }

  private pointerAim() {
    return this.usingTouch ? this.touch.aim : this.pointerSeen ? this.pointerPosition(this.input.activePointer) : undefined;
  }

  private screenAim(camera: Box) {
    return this.pointerAim() ?? projectToScreen(onRay({ x: this.pilot.body.x, y: this.pilot.body.y - 12 }, this.pilot.aim, 94), camera);
  }

  private aimPoint() {
    if (this.remoteAim && this.pilot !== this.lead) return this.remoteAim;
    const camera = this.displayCamera();
    return projectToWorld(this.screenAim(camera), camera);
  }

  private impulse(body: Body, heading: number, strength: number, mass: number) {
    const velocity = body.getVelocity();
    const push = onRay(velocity, heading, strength / mass);
    body.setVelocity(push.x, push.y);
  }

  private steer(body: Body, angle: number, speed: number, response: number) {
    const velocity = body.getVelocity();
    body.setVelocity(Phaser.Math.Linear(velocity.x, Math.cos(angle) * speed, response), Phaser.Math.Linear(velocity.y, Math.sin(angle) * speed, response));
  }

  private beginRoll(x: number, y: number) {
    const heading = Math.atan2(y, x);
    const origin = { x: this.pilot.body.x, y: this.pilot.body.y };
    this.pilot.roll = { stage: 'moving', heading, origin, startedAt: this.pilot.actionTime };
    this.audio.play('roll');
    this.burst(origin, this.pilot.kind === 'kommi' ? '#7df3ff' : '#bbd8e4', 7);
  }

  private recoverRoll(heading: number) {
    const speed = this.pilot.body.getVelocity();
    this.pilot.body.setVelocity(speed.x * .16, speed.y * .16);
    this.pilot.roll = { stage: 'recovering', heading, startedAt: this.pilot.actionTime };
  }

  private get rollSpec() { return this.pilot.kind === 'kommi' ? balance.cometDash : balance.roll; }

  private advanceRoll(blockers: Box[], actionStep: number) {
    const roll = this.pilot.roll;
    if (!roll) return false;
    const time = this.pilot.actionTime - roll.startedAt;
    const spec = this.rollSpec;
    if (roll.stage === 'recovering') {
      if (time >= spec.recovery) { this.pilot.roll = undefined; return false; }
      this.steer(this.pilot.body, roll.heading, 0, .24);
      return true;
    }
    if (time >= spec.duration) { this.recoverRoll(roll.heading); return true; }

    const dx = Math.cos(roll.heading), dy = Math.sin(roll.heading);
    const traveled = (this.pilot.body.x - roll.origin.x) * dx + (this.pilot.body.y - roll.origin.y) * dy;
    const next = Math.min(1, (time + actionStep) / spec.duration);
    const desired = spec.range * (1 - (1 - next) ** 2.65);
    const step = Phaser.Math.Clamp(desired - traveled, 0, 12);
    const radius = balance.player.radius;
    const clearance = rayDistance(this.pilot.body, dx, dy, step, blockers, 'front', radius);
    const speed = clearance / (1 - airFriction);
    this.pilot.body.setVelocity(dx * speed, dy * speed);
    if (this.pilot.kind === 'kommi' && this.sparks.length < 300) this.burst(this.pilot.body, '#73dbf6', 1);
    if (clearance < .4 && step > .4) this.recoverRoll(roll.heading);
    return true;
  }

  private shoot(gun: Gun) {
    const stats = weapons[gun.weapon];
    if (stats.mode === 'medical') return;
    if (stats.mode === 'melee') {
      gun.firedAt = this.pilot.actionTime;
      this.swingKnife(gun.weapon);
      return;
    }
    gun.ammo--; gun.firedAt = this.pilot.actionTime;
    this.audio.play(stats.sound, this.pilot.body, this.lead.body);
    const bob = Math.hypot(this.pilot.body.getVelocity().x, this.pilot.body.getVelocity().y) > .17 ? Math.sin(this.elapsed * 17) * .85 : 0;
    const pose = heldPose(this.pilot.body, this.pilot.aim, gun.weapon, 0, 0, 1, bob);
    const reach = distance(this.pilot.body, pose.ground);
    const cursor = this.aimPoint();
    const convergence = (this.pointerAim() || this.pilot !== this.lead) && distance(this.pilot.body, cursor) > reach + 9 ?
      Math.atan2(cursor.y - pose.muzzle.y, cursor.x - pose.muzzle.x) : this.pilot.aim;
    const heading = dispersedHeading(convergence, stats.accuracy);
    const { point: start, blocked, target } = this.muzzleClearance(this.pilot.body, pose.ground);
    const art = weaponPose(gun.weapon);
    const ballistic = stats.mode === 'ballistic' || gun.weapon === 'sniper' || gun.weapon === 'grenade';
    this.muzzleLights.push({ origin: start, point: pose.muzzle, emitter: { x: this.pilot.body.x, y: this.pilot.body.y },
      heading: this.pilot.aim, life: art.duration, duration: art.duration, strength: art.flash, color: art.glow,
      wide: gun.weapon === 'shotgun' || gun.weapon === 'flame', ballistic, gun });
    this.burst(pose.muzzle, stats.color, gun.weapon === 'shotgun' ? 14 : 4);
    if (ballistic) this.dropMetal(onRay({ x: pose.mount.x, y: pose.mount.y + pose.lift }, heading + Math.PI / 2, 4), heading + .96, 'case');
    if (stats.mode === 'ballistic') {
      for (const spread of stats.spread ?? [0]) {
        if (blocked) this.impactShot(start, heading + spread, stats, target, pose.lift);
        else this.fireBullet(start, heading + spread, { speed: stats.speed!, range: stats.range, impact: stats, expiresClean: gun.weapon === 'shotgun' }, pose.lift);
      }
      return;
    }
    if (stats.mode === 'beam' || stats.mode === 'flame') {
      const directions = stats.mode === 'beam' ? [heading] : [-1, -.66, -.33, 0, .33, .66, 1].map(offset => heading + offset * (stats.arc ?? .36));
      const hit = new Set<Enemy | Prop>();
      const skip = new Set<Enemy | Prop>();
      for (const [ray, angle] of directions.entries()) {
        const extent = blocked ? 0 : rayDistance(start, Math.cos(angle), Math.sin(angle), stats.range, this.walls());
        let inspected = 0;
        while (inspected++ < (stats.pierce ?? 1)) {
          const collision = blocked ? { target, travel: 0 } : this.shotCollision(start, angle, extent, skip);
          if (!collision.target || hit.has(collision.target)) break;
          hit.add(collision.target);
          this.impactShot(onRay(start, angle, collision.travel), angle, stats, collision.target, pose.lift);
          if (!('state' in collision.target)) break;
          skip.add(collision.target);
        }
        const end = stats.mode === 'flame' ? Math.min(extent, 95 + Math.random() * 58) : extent;
        this.traces.push({ from: start, to: onRay(start, angle, end), lift: pose.lift, life: pulseLightDuration,
          hit: end < stats.range, color: stats.color, gun, blocked, light: stats.mode !== 'flame' || ray === 3 });
      }
      return;
    }
    if (gun.weapon === 'orb' || gun.weapon === 'bounce' || gun.weapon === 'frostTrap' || gun.weapon === 'grenade') {
      const weapon = gun.weapon;
      if (stats.maxActive && this.fieldShots.filter(shot => shot.weapon === weapon && shot.owner === this.pilot).length >= stats.maxActive) {
        gun.ammo++;
        return;
      }
      const travel = Math.min(stats.range, distance(start, cursor));
      const span = blocked ? 0 : rayDistance(start, Math.cos(heading), Math.sin(heading), travel, this.walls(), 'front', 4);
      const landing = onRay(start, heading, Math.max(0, span - 4));
      const placed = weapon === 'grenade' || weapon === 'frostTrap';
      const flight = placed ? Math.max(.12, span / (stats.speed ?? 470)) : (stats.pulseEvery ?? 0);
      this.fieldShots.push({ ...start, weapon, owner: this.pilot, heading, born: this.elapsed, next: this.elapsed + flight,
        target: placed ? landing : undefined, rising: 0 });
    }
  }

  private updateFieldShots() {
    if (!this.fieldShots.length) return;
    const blockers = this.blockerBoxes();
    this.fieldShots = this.fieldShots.filter(shot => {
      const { weapon, born, owner } = shot, spec = weapons[weapon];
      const age = this.elapsed - born;
      const expired = spec.lifetime !== undefined && age + 1e-7 >= spec.lifetime;
      if (expired && weapon !== 'orb' && !shot.target) return false;
      if (shot.target) {
        const remaining = distance(shot, shot.target);
        if (this.elapsed < shot.next && remaining > .05) {
          Object.assign(shot, onRay(shot, Math.atan2(shot.target.y - shot.y, shot.target.x - shot.x),
            Math.min(remaining, remaining * timestep / (shot.next - this.elapsed + timestep))));
          return true;
        }
        Object.assign(shot, shot.target); shot.target = undefined;
        if (weapon === 'grenade') { this.blast(shot); return false; }
        shot.born = this.elapsed;
        shot.next = this.elapsed + (spec.arming ?? 0);
      }
      const radius = spec.radius ?? spec.range;
      const nearest = (range: number) => {
        let reach = range, chosen: Enemy | undefined;
        for (const enemy of this.enemies) {
          const span = distance(enemy.body, shot);
          if (span >= reach || !openPath(shot, enemy.body, blockers)) continue;
          chosen = enemy;
          reach = span;
        }
        return chosen;
      };
      if (weapon === 'bounce' || weapon === 'orb') {
        const moving = spec.speed! * timestep;
        const target = weapon === 'bounce' ? nearest(radius) : undefined;
        if (target && target !== shot.lastHit) {
          const direction = Math.atan2(target.body.y - shot.y, target.body.x - shot.x);
          let difference = direction - shot.heading;
          difference = Math.atan2(Math.sin(difference), Math.cos(difference));
          shot.heading += Phaser.Math.Clamp(difference, -timestep * spec.steering!, timestep * spec.steering!);
        }
        const dx = Math.cos(shot.heading), dy = Math.sin(shot.heading);
        const wall = rayDistance(shot, dx, dy, moving, blockers, 'front', 2);
        if (weapon === 'bounce') {
          const hit = this.shotCollision(shot, shot.heading, wall, shot.lastHit ? new Set([shot.lastHit]) : undefined);
          if (hit.target && this.elapsed >= shot.next) {
            this.impactShot(onRay(shot, shot.heading, hit.travel), shot.heading, spec, hit.target);
            shot.lastHit = 'state' in hit.target ? hit.target : undefined;
            shot.next = this.elapsed + spec.reboundCooldown!;
            shot.heading += Math.PI;
            return true;
          }
          if (shot.lastHit && distance(shot, shot.lastHit.body) > 28) shot.lastHit = undefined;
          if (wall < moving) {
            let normal: Point | undefined;
            for (const box of blockers) {
              if (rayDistance(shot, dx, dy, moving, [box], 'front', 2) > wall + .02) continue;
              const contact = onRay(shot, shot.heading, wall);
              const faces = box.polygon?.planes ?? [
                { x: -1, y: 0, limit: -box.x }, { x: 1, y: 0, limit: box.x + box.width },
                { x: 0, y: -1, limit: -box.y }, { x: 0, y: 1, limit: box.y + box.height },
              ];
              normal = faces.filter(face => dx * face.x + dy * face.y < 0)
                .sort((a, b) => Math.abs(a.x * contact.x + a.y * contact.y - a.limit - 2) -
                  Math.abs(b.x * contact.x + b.y * contact.y - b.limit - 2))[0];
              if (normal) break;
            }
            Object.assign(shot, onRay(shot, shot.heading, Math.max(0, wall - .25)));
            const dot = normal ? 2 * (dx * normal.x + dy * normal.y) : 0;
            shot.heading = normal ? Math.atan2(dy - dot * normal.y, dx - dot * normal.x) : shot.heading + Math.PI;
            this.burst(shot, spec.color, 3);
            return true;
          }
        }
        Object.assign(shot, onRay(shot, shot.heading, Math.max(0, wall - (wall < moving ? .25 : 0))));
        if (weapon === 'bounce') return true;
      }
      const mark = nearest(radius);
      const old = shot.rising;
      shot.rising = Phaser.Math.Clamp(shot.rising + (mark ? 1 : -1) * timestep * 5, 0, 1);
      if (weapon === 'frostTrap' && old === 0 && mark) shot.next = Math.max(shot.next, this.elapsed + (spec.arming ?? 0));
      if (this.elapsed + 1e-7 < shot.next) return !expired;
      if (weapon === 'orb' || mark) shot.next = this.elapsed + spec.pulseEvery!;
      if (!mark) return !expired;
      const heading = Math.atan2(mark.body.y - shot.y, mark.body.x - shot.x);
      this.fireBullet(shot, heading, { speed: spec.spikeSpeed!, range: radius + 9, impact: spec, expiresClean: true }, weapon === 'orb' ? 18 : 4);
      this.burst(shot, spec.color, 4);
      if (owner === this.lead) this.audio.play('pulse', shot, this.lead.body, .26, 1.3);
      return !expired;
    });
  }

  private blast(point: Point) {
    const spec = weapons.grenade, radius = spec.radius!;
    this.burst(point, '#ffd895', 37);
    this.rings.push({ x: point.x, y: point.y, life: .48, radius, color: '#ffc278' });
    this.audio.play('shotgun', point, this.lead.body, .82, .63);
    const blockers = this.walls();
    for (const target of [...this.enemies, ...this.props]) {
      const reach = distance(target.body, point);
      if (reach >= radius || !openPath(point, target.body, blockers)) continue;
      const heading = Math.atan2(target.body.y - point.y, target.body.x - point.x);
      this.impactShot(target.body, heading, { ...spec, damage: spec.damage * (1 - reach / radius * spec.falloff!) }, target);
    }
    if (this.inCruiser) return;
    for (const pilot of [...this.pilots, this.ally]) {
      if (!pilot?.hp) continue;
      const reach = distance(point, pilot.body);
      if (reach >= radius || !openPath(point, pilot.body, blockers)) continue;
      const heading = Math.atan2(pilot.body.y - point.y, pilot.body.x - point.x);
      const armor = isPilot(pilot) ? this.armorMultiplier(pilot) : 1;
      pilot.hp = Math.max(0, pilot.hp - spec.allyDamage! * (1 - reach / radius * spec.allyFalloff!) * armor);
      if (isPilot(pilot)) {
        pilot.lastHit = { time: this.time.now, heading, healthFraction: pilot.hp / balance.player.health };
        this.withPilot(pilot, () => this.showHealthBar());
        if (!pilot.hp) this.complete('defeated');
      }
      this.impulse(pilot.body, heading, spec.impulse, balance.player.mass);
    }
  }

  private fireBullet(origin: Point, heading: number, spec: BulletSpec, lift: number) {
    this.bullets.push({ x: origin.x, y: origin.y, heading, traveled: 0, lift, ...spec });
  }

  private muzzleClearance(emitter: Point, muzzle: Point) {
    const reach = distance(emitter, muzzle);
    const heading = Math.atan2(muzzle.y - emitter.y, muzzle.x - emitter.x);
    const { travel, target } = this.shotCollision(emitter, heading, reach);
    const blocked = travel < reach - .01;
    return { point: blocked ? onRay(emitter, heading, travel) : muzzle, blocked, target };
  }

  private advanceSlash() {
    const attack = this.pilot.slash;
    if (!attack) return;
    const age = this.pilot.actionTime - attack.startedAt;
    if (age + 1e-7 >= knife.duration + knife.recovery) {
      this.pilot.slash = undefined;
      return;
    }
    if (attack.struck || age + 1e-7 < knife.windup) return;
    attack.struck = true;
    const spec = attack.weapon ? weapons[attack.weapon] : { ...knife, range: knife.reach };
    const hits = new Map<Enemy | Prop, { point: Point; heading: number }>();
    for (let i = -4; i <= 4; i++) {
      const heading = attack.heading + attack.direction * (spec.arc ?? knife.arc) * i / 4;
      const { travel, target } = this.shotCollision(this.pilot.body, heading, spec.range);
      if (target && !hits.has(target)) hits.set(target, { point: onRay(this.pilot.body, heading, travel), heading });
    }
    for (const [target, hit] of hits) this.impactShot(hit.point, hit.heading, attack.weapon ? spec : knife, target);
    if (!hits.size) this.burst(onRay(this.pilot.body, attack.heading, spec.range - 4), spec.color, 3);
  }

  private shotCollision(origin: Point, heading: number, range: number, skip?: ReadonlySet<Enemy | Prop>) {
    const dx = Math.cos(heading), dy = Math.sin(heading);
    let travel = rayDistance(origin, dx, dy, range, this.walls());
    let target: Enemy | Prop | undefined;
    for (const prop of this.props) {
      if (skip?.has(prop)) continue;
      const box = boxFor(prop);
      const inside = origin.x >= box.x && origin.x <= box.x + box.width && origin.y >= box.y && origin.y <= box.y + box.height;
      const entry = inside ? 0 : rayDistance(origin, dx, dy, travel, [box]);
      if (entry < travel) { target = prop; travel = entry; }
    }
    for (const enemy of this.enemies) {
      if (skip?.has(enemy)) continue;
      const ox = enemy.body.x - origin.x, oy = enemy.body.y - origin.y;
      const projection = ox * dx + oy * dy;
      const perpendicular = ox * dy - oy * dx;
      const radius = balance[enemy.kind].radius;
      if (Math.abs(perpendicular) >= radius) continue;
      const half = Math.sqrt(radius ** 2 - perpendicular ** 2);
      if (projection + half < 0) continue;
      const entry = Math.max(0, projection - half);
      if (entry < travel) { target = enemy; travel = entry; }
    }
    return { travel, target };
  }

  private impactShot(point: Point, heading: number, stats: Impact, target?: Enemy | Prop, lift = 0) {
    this.burst({ x: point.x, y: point.y - lift }, target?.kind === 'boar' ? '#e6c3ff' : stats.color, 7);
    if (!target || target.hp <= 0) return;
    this.audio.play(stats === knife ? 'knifeImpact' : 'hit', point, this.pilot.body, .92);
    const wasHit = target.hitUntil > this.elapsed;
    target.hp -= stats.damage;
    target.hitUntil = this.elapsed + .14;
    if ('state' in target) {
      this.impulse(target.body, heading, stats.impulse, balance[target.kind].mass);
      if (target.hp <= 0) this.defeatEnemy(target, heading, stats.impulse, wasHit);
      else if (stats.status) rollStatus(target.statuses, stats.status, stats.chance ?? 0, this.elapsed);
    } else {
      const prop = balance.props[target.kind];
      if (!prop.anchored) this.impulse(target.body, heading, stats.impulse, prop.mass);
      if (target.hp > 0) return;
      this.audio.play('break'); this.burst(target.body, prop.color, 27);
      this.props.splice(this.props.indexOf(target), 1);
      target.body.destroy();
    }
  }

  private defeatEnemy(target: Enemy, heading: number, force = 0, wasHit = false) {
    const index = this.enemies.indexOf(target);
    if (index < 0) return;
    this.burst(target.body, enemyColors[target.kind], 18);
    const art = target.lastArt, velocity = target.body.getVelocity();
    this.fallen.push({ ...this.visualPosition(target.body), kind: target.kind, aim: art?.aim ?? target.aim, at: this.elapsed,
      stride: art?.stride ?? Math.hypot(velocity.x, velocity.y), pose: art ? art.pose : enemyPose(target, +wasHit),
      poseTime: art?.poseTime ?? this.elapsed, hit: 0,
      knockback: onRay({ x: 0, y: 0 }, heading, Math.min(14, force * 3 / balance[target.kind].mass)) });
    this.audio.play('fall', target.body, this.pilot.body);
    if (this.pilot.medicalBeam?.target === target) this.pilot.medicalBeam = undefined;
    this.enemies.splice(index, 1);
    target.body.destroy();
    this.defeated++;
  }

  private dropMetal(point: Point, heading: number, kind: SpentMetal['kind'], volume = 1) {
    const isCase = kind === 'case';
    const velocity = onRay({ x: 0, y: 0 }, heading, isCase ? 44 + Math.random() * 11 : 12);
    this.spentMetal.push({ ...point, kind, vx: velocity.x, vy: velocity.y, z: isCase ? 8 : 4, vz: isCase ? 58 : 25,
      angle: heading, spin: (isCase ? 1 : -1) * (10 + Math.random() * 7), age: 0, volume });
  }

  private updateBallistics() {
    if (!this.bullets.length && !this.spentMetal.length) return;
    this.bullets = this.bullets.filter(bullet => {
      const step = Math.min(bullet.speed * timestep, bullet.range - bullet.traveled);
      const { travel, target } = this.shotCollision(bullet, bullet.heading, step);
      const point = onRay(bullet, bullet.heading, travel);
      const hit = travel < step;
      if (hit || bullet.traveled + travel >= bullet.range - .01) {
        if (hit) this.impactShot(point, bullet.heading, bullet.impact, target, bullet.lift);
        if (hit || !bullet.expiresClean) this.dropMetal(onRay(point, bullet.heading + Math.PI, 2), bullet.heading + Math.PI * .67, 'slug');
        return false;
      }
      bullet.x = point.x; bullet.y = point.y; bullet.traveled += travel;
      return true;
    });
    const blockers = this.blockerBoxes();
    this.spentMetal = this.spentMetal.filter(piece => {
      piece.age += timestep;
      if (piece.age >= 2.4) return false;
      if (piece.z <= 0 && piece.vz <= 0) return true;
      const step = Math.hypot(piece.vx, piece.vy) * timestep;
      const travel = step > 0 ? rayDistance(piece, piece.vx * timestep / step, piece.vy * timestep / step, step, blockers) : 0;
      if (travel < step) { piece.vx *= -.24; piece.vy *= -.24; }
      else { piece.x += piece.vx * timestep; piece.y += piece.vy * timestep; }
      piece.z += piece.vz * timestep; piece.vz -= 550 * timestep; piece.angle += piece.spin * timestep;
      if (piece.z <= 0) {
        if (piece.kind === 'case') this.audio.play('casing', piece, this.pilot.body, piece.volume * (piece.age > .32 ? .36 : 1));
        piece.z = 0;
        piece.vz = piece.vz < -30 ? -piece.vz * .23 : 0;
        piece.vx *= .38; piece.vy *= .38; piece.spin *= .5;
      }
      return true;
    });
  }

  private reload(slot: Slot) {
    const gun = this.pilot.guns[slot];
    if (startReload(gun, weapons[gun.weapon], this.pilot.actionTime)) gun.reloadStage = 0;
  }

  private reloadProgress(gun: Gun) {
    return gun.reloadAt === undefined ? undefined : Math.min(1, (this.pilot.actionTime - gun.reloadAt) / weapons[gun.weapon].reload);
  }

  private requestSwap(to: Slot, force = false) {
    if (!force && (this.pilot.swap?.to ?? (this.pilot.knifeEquipped ? 'knife' : this.pilot.selected)) === to) return;
    this.pilot.triggers[to === 'primary' ? 'sidearm' : 'primary'].tapped = false;
    if (weapons[this.pilot.guns[to].weapon].mode === 'melee' && !this.pilot.slash) {
      this.pilot.selected = to; this.pilot.knifeEquipped = false; this.pilot.swap = undefined;
      return;
    }
    if (this.pilot.swap?.from === 'knife') { this.pilot.swap.to = to; this.pilot.swap.reload = undefined; return; }
    const startedAt = this.pilot.slash ? this.pilot.slash.startedAt + knife.duration + knife.recovery : this.pilot.actionTime;
    this.pilot.swap = { from: this.pilot.knifeEquipped ? 'knife' : this.pilot.selected, to, startedAt };
    this.audio.play('swap', undefined, undefined, .56);
  }

  private advanceWeaponSwap() {
    const swap = this.pilot.swap;
    if (!swap || this.pilot.actionTime - swap.startedAt + 1e-7 < swapDuration) return;
    this.pilot.swap = undefined;
    this.pilot.selected = swap.to;
    this.pilot.knifeEquipped = false;
    if (swap.reload) this.reload(swap.to);
  }

  private updateGuns(canFire: boolean) {
    for (const slot of slots) {
      const gun = this.pilot.guns[slot];
      const progress = this.reloadProgress(gun);
      if (progress !== undefined) {
        while (gun.reloadStage < reloadStages.length && progress >= reloadStages[gun.reloadStage]) {
          if (slot === this.pilot.selected && !this.ownChallenge) this.audio.reload(gun.reloadStage, gun.weapon !== 'scout');
          gun.reloadStage++;
        }
        if (progress >= 1) finishReload(gun, weapons[gun.weapon]);
      }
    }
    if (!canFire || this.pilot.swap || this.pilot.knifeEquipped) { this.pilot.medicalBeam = undefined; this.pilot.medicalWaver = undefined; return; }
    const slot = this.pilot.selected;
    const gun = this.pilot.guns[slot], trigger = this.pilot.triggers[slot];
    const firing = trigger.held || trigger.tapped;
    trigger.tapped = false;
    if (gun.weapon === 'medical') { this.updateMedical(gun, firing); return; }
    this.pilot.medicalBeam = undefined; this.pilot.medicalWaver = undefined;
    if (!firing || gun.reloadAt !== undefined || this.pilot.actionTime - gun.firedAt < weapons[gun.weapon].interval) return;
    if (gun.ammo || weapons[gun.weapon].mode === 'melee') this.shoot(gun);
    else this.reload(slot);
  }

  private updateMedical(gun: Gun, firing: boolean) {
    if (!firing || gun.reloadAt !== undefined) { this.pilot.medicalBeam = undefined; this.pilot.medicalWaver = undefined; return; }
    const stats = weapons.medical;
    const blockers = this.blockerBoxes();
    this.pilot.medicalWaver ??= dispersedHeading(0, stats.accuracy);
    const heading = this.pilot.aim + this.pilot.medicalWaver;
    const score = (body: Point) => {
      const reach = distance(this.pilot.body, body);
      const angle = Math.atan2(body.y - this.pilot.body.y, body.x - this.pilot.body.x);
      const difference = Math.abs(Math.atan2(Math.sin(angle - heading), Math.cos(angle - heading)));
      if (reach > stats.range || difference > medical.aimCone || rayDistance(this.pilot.body, Math.cos(angle), Math.sin(angle), reach, blockers) < reach) return Infinity;
      return difference * 75 + reach * .23;
    };
    const eligible = (hp: number, statuses: Statuses) => hp > 0 && (hp < balance.player.health || activeStatuses(statuses, this.elapsed).length > 0);
    const selfAim = distance(this.aimPoint(), { x: this.pilot.body.x, y: this.pilot.body.y - 12 }) <= medical.selfRadius;
    const ally = [...this.pilots.filter(pilot => pilot !== this.pilot), this.ally, this.trainingDummy].filter((unit): unit is Ally | TrainingDummy =>
      !!unit && eligible(unit.hp, unit.statuses) && score(unit.body) < Infinity).sort((a, b) => score(a.body) - score(b.body))[0];
    if (selfAim) this.pilot.medicalBeam = eligible(this.pilot.hp, this.pilot.statuses) ? { target: 'self', enemy: false } : undefined;
    else if (ally) {
      this.pilot.medicalBeam = { target: ally, enemy: false };
    } else {
      let best: Enemy | undefined;
      let limit = Infinity;
      for (const enemy of this.enemies) {
        const candidate = score(enemy.body) - (this.pilot.medicalBeam?.target === enemy ? 8 : 0);
        if (candidate < limit) { best = enemy; limit = candidate; }
      }
      this.pilot.medicalBeam = best ? { target: best, enemy: true } : undefined;
    }
    const beam = this.pilot.medicalBeam;
    if (!beam) return;
    if (!gun.ammo) { this.pilot.medicalBeam = undefined; this.reload(this.pilot.selected); return; }
    if (this.pilot.actionTime - gun.firedAt + 1e-7 < stats.interval) return;
    gun.firedAt = this.pilot.actionTime; gun.ammo--;
    const { target } = beam;
    const body = target === 'self' ? this.pilot.body : target.body;
    const statuses = target === 'self' ? this.pilot.statuses : target.statuses;
    if (target === 'self') { this.pilot.hp = Math.min(balance.player.health, this.pilot.hp + medical.heal); this.showHealthBar(); }
    else if ('medicSlow' in target) {
      if (Math.random() < medical.slowChance) target.medicSlow = this.elapsed + medical.slowDuration;
    }
    else target.hp = Math.min(balance.player.health, target.hp + medical.heal);
    shortenStatuses(statuses, this.elapsed, medical.cleanse);
    const art = weaponPose('medical');
    const bob = Math.hypot(this.pilot.body.getVelocity().x, this.pilot.body.getVelocity().y) > .17 ? Math.sin(this.elapsed * 17) * .85 : 0;
    const pose = heldPose(this.pilot.body, this.pilot.aim, gun.weapon, 0, 0, 1, bob);
    this.muzzleLights.push({ origin: pose.ground, point: pose.muzzle, emitter: { x: this.pilot.body.x, y: this.pilot.body.y }, heading: this.pilot.aim,
      life: art.duration, duration: art.duration, strength: art.flash, color: art.glow, wide: false, gun });
    this.burst({ x: body.x, y: body.y - 12 }, stats.color, 5);
    this.audio.play('medicalPulse', body, this.pilot.body, .65);
  }

  private resetDummy() {
    const dummy = this.trainingDummy;
    if (!dummy) return;
    dummy.hp = 50; dummy.statuses = {};
    applyStatus(dummy.statuses, 'poison', 1, this.elapsed);
  }

  private interact() {
    const option = this.selection();
    if (option?.kind === 'dummy') { this.resetDummy(); this.audio.play('swap'); }
    if (option?.kind === 'resident' && this.resident) {
      if (this.resident.state === 'waiting') {
        this.resident.state = 'sheltered';
        this.showNotice(['주민 · 비상 승강기가 멈췄어요. 동쪽 배전실에서 전력을 돌릴 수 있어요.', 'Resident · The lift is stuck. Reroute power in the room to the east.']);
      } else if (this.resident.state === 'ready') {
        this.resident.state = 'following';
        this.encounters.beginEscort(this.elapsed, partyEncounter(this.stage.id, this.encounterPartySize, true).firstAt);
        this.showNotice(['파루미 · 주황색 비상등을 따라 함께 승강기까지 가요.', 'Parumi · Follow the amber lights to the lift together.']);
      }
      this.audio.play('swap');
    }
    if (option?.kind === 'station') this.useStation(option.point);
    if (option?.kind === 'relay') this.useRelay(option.point);
    if (option?.kind === 'supply') {
      this.pilot.hp = Math.min(balance.player.health, this.pilot.hp + 35);
      this.showHealthBar();
      for (const gun of Object.values(this.pilot.guns)) refillMagazine(gun, weapons[gun.weapon]);
      this.support.refill();
      if (!this.inCruiser) this.supplies.delete(option.point);
      this.audio.play('swap');
    }
    if (option?.kind === 'ammo') {
      const cache = this.supportFields.find(field => field.kind === 'ammo' && field === option.point);
      if (cache?.kind === 'ammo' && cache.uses > 0) {
        for (const gun of Object.values(this.pilot.guns)) refillMagazine(gun, weapons[gun.weapon]);
        cache.uses--;
        this.audio.play('swap', cache, this.lead.body);
      }
    }
    if (option?.kind === 'weapon') {
      const pickup = option.point;
      const slot = this.pilot.selected;
      const previous = this.pilot.guns[slot];
      previous.reloadAt = undefined;
      pickup.gun.reloadAt = undefined;
      this.pilot.guns[slot] = pickup.gun;
      pickup.gun = previous;
      this.stopFiring();
      this.requestSwap(slot, true);
    }
  }

  private useStation(point: StageStation) {
    if (point.kind === 'antenna') { this.finishStation(point); return; }
    if (point.kind === 'observation') {
      this.scan = { point, time: 0 };
      this.audio.play('swap');
      this.showNotice(['파루미 · 스캔이 끝날 때까지 관측실 안에서 가까이 있어 주세요.', 'Parumi · Stay near the scanner until the survey is complete.']);
      return;
    }
    const game = point.kind === 'greenhouse' ? powerTransfer(greenhousePower, greenhousePowerEn) :
      routeSignal(this.elapsed, cargoClamp, cargoClampEn);
    this.openChallenge(game, point, 65, () => this.finishStation(point));
  }

  private finishStation(point: StageStation) {
    const stage = this.stage;
    if (!('stations' in stage)) return;
    this.completedStations.add(point);
    this.audio.play('power');
    if (!point.required) {
      this.showNotice(['파루미 · 표류 경로를 확인했어요. 중계기 방어 시간이 줄어들어요.', 'Parumi · Route surveyed. The relay will transmit faster.']);
    } else if (!requiredStationsRemaining(stage.stations, this.completedStations)) {
      this.showNotice(stage.id === '1-3' ? ['파루미 · 두 안테나가 연결됐어요. 관제탑에서 항로를 교정하세요.',
        'Parumi · Both antennas are online. Calibrate at the control tower.'] : ['파루미 · 전력 셀과 하역 장치를 확보했어요. 동쪽 중계기로 가세요.',
        'Parumi · We have both parts. Head to the relay in the east.']);
    } else {
      this.showNotice([`파루미 · ${point.name} 복구. 다른 필수 설비를 찾아 주세요.`, `Parumi · ${point.nameEn} restored. Find the other system.`]);
    }
  }

  private useRelay(point: Point) {
    const stage = this.stage;
    if (stage.id === '1-4') {
      this.beginDefense(['파루미 · 구조 신호 전송 중이에요. 주황색 경계 안에서 중계기를 지켜 주세요.',
        'Parumi · Transmitting. Defend the relay inside the amber boundary.']);
      return;
    }
    if (stage.id === '1-3') this.relayPuzzle = routeSignal(this.elapsed);
    else this.relayPuzzle ??= stage.id === '1-1' ?
      piecePuzzle(this.texture('relay-puzzle'), balance.relay.puzzleSize) : powerTransfer();
    this.openChallenge(this.relayPuzzle, point, balance.relay.radius + 35, () => {
      if (stage.id !== '1-2') {
        this.beginDefense(stage.id === '1-3' ? ['파루미 · 항로 전송 중이에요. 끝날 때까지 관제탑을 지켜 주세요.',
          'Parumi · Sending the route. Defend the control tower.'] : undefined);
      } else if (this.resident?.state === 'sheltered') {
        this.resident.state = 'ready';
        this.openGate();
        this.showNotice(['파루미 · 비상 전력이 들어왔어요. 주민을 데리러 돌아가세요.', 'Parumi · Emergency power restored. Go back for the resident.']);
        this.audio.play('turretDetect', point, this.pilot.body, .7, .76);
        this.audio.play('power');
      }
    });
  }

  private beginDefense(notice?: SceneMessage) {
    this.phase = 'defense';
    if (notice) this.showNotice(notice);
    this.audio.play('power');
  }

  private selection(): StageInteraction | undefined {
    if (this.controlsLocked || this.finished()) return;
    const nearby: StageInteraction[] = [];
    const { relayAccess } = this.stage;
    const canUseRelay = this.stage.id === '1-1' || this.resident?.state === 'sheltered' ||
      'stations' in this.stage && !requiredStationsRemaining(this.stage.stations, this.completedStations);
    if (!this.inCruiser && this.pilot === this.lead && this.phase === 'approach' && canUseRelay &&
      distance(this.pilot.body, relayAccess) < balance.relay.radius) nearby.push({ kind: 'relay', point: relayAccess });
    if (!this.inCruiser && this.phase === 'approach' && 'stations' in this.stage) {
      for (const point of this.stage.stations) {
        if (this.pilot !== this.lead && point.kind !== 'antenna' && point.kind !== 'observation') continue;
        if (point !== this.scan?.point && !this.completedStations.has(point) && distance(this.pilot.body, point) < 39 &&
          openPath(this.pilot.body, point, this.walls().filter(box => box !== point.bounds))) nearby.push({ kind: 'station', point });
      }
    }
    const resident = this.resident;
    if (resident && (resident.state === 'waiting' || resident.state === 'ready') && distance(this.pilot.body, resident.body) < 37) {
      nearby.push({ kind: 'resident', point: resident.body });
    }
    for (const point of this.groundArms) if (distance(this.pilot.body, point) < 31) nearby.push({ kind: 'weapon', point });
    for (const point of this.supplies) if (distance(this.pilot.body, point) < 31) nearby.push({ kind: 'supply', point });
    for (const field of this.supportFields) {
      if (field.kind === 'ammo' && field.uses > 0 && distance(this.pilot.body, field) < supportSpecs.ammo.reach) nearby.push({ kind: 'ammo', point: field });
    }
    if (this.support.turret && distance(this.pilot.body, this.support.turret) < 35) nearby.push({ kind: 'turret', point: this.support.turret });
    if (this.trainingDummy && distance(this.pilot.body, this.trainingDummy.body) < 33) nearby.push({ kind: 'dummy', point: this.trainingDummy.body });
    return nearby.sort((a, b) => distance(this.pilot.body, a.point) - distance(this.pilot.body, b.point))[0];
  }

  private burst(point: Point, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const velocity = onRay({ x: 0, y: 0 }, Math.random() * TAU, 10 + Math.random() * 58);
      this.sparks.push({ x: point.x, y: point.y, vx: velocity.x, vy: velocity.y, life: .16 + Math.random() * .4, color });
    }
  }

  private showHealthBar() {
    const pilot = this.pilot;
    pilot.healthBar?.remove();
    pilot.healthBar = this.time.delayedCall(1000, () => { pilot.healthBar = undefined; });
  }

  private takeHit(kind: EnemyKind, heading: number, target: Victim = this.pilot.body, multiplier = 1, strong = false) {
    if ('kind' in target) {
      const gear = this.pilots.find(pilot => pilot.gear[target.kind] === target)?.gear;
      const hit = gear?.hit(target, this.elapsed, balance[kind].damage * multiplier);
      if (!hit) return;
      this.burst({ x: target.x, y: target.y - 15 }, '#ffbc88', 8);
      this.audio.play('hit', target, this.pilot.body, deviceVolume);
      if (hit === 'recalled') this.playDeviceRecall(target);
      return;
    }
    const ally = [...this.pilots, this.ally].find(pilot => pilot?.body === target && pilot !== this.pilot);
    if (this.elapsed < (ally?.invulnerableUntil ?? this.pilot.invulnerableUntil)) return;
    const stats = balance[kind];
    const victim = this.pilots.find(pilot => pilot.body === target);
    const armor = victim ? this.armorMultiplier(victim) : 1;
    const hp = Math.max(0, (ally?.hp ?? this.pilot.hp) - stats.damage * multiplier * armor);
    const statuses = ally?.statuses ?? this.pilot.statuses;
    if (hp > 0) rollCombatStatus(statuses, kind, this.elapsed, strong);
    if (ally) { ally.hp = hp; ally.invulnerableUntil = this.elapsed + .52; }
    else {
      this.pilot.hp = hp;
      this.pilot.lastHit = { time: this.time.now, heading, healthFraction: hp / balance.player.health };
      this.showHealthBar();
      this.pilot.invulnerableUntil = this.elapsed + .52;
      if (this.pilot.roll?.stage === 'moving') this.recoverRoll(this.pilot.roll.heading);
    }
    this.impulse(target, heading, stats.impulse, balance.player.mass);
    this.audio.play('hurt', target, this.pilot.body); this.burst(target, '#ff9f7e', 9);
    if (this.pilots.some(pilot => !pilot.hp)) this.complete('defeated');
  }

  private armorMultiplier(pilot: Pilot) {
    return pilot.gear.selected === 'armor' ? 1 - supportSpecs.armor.reduction : 1;
  }

  private playerActionStep(supportHeld: boolean) {
    const hp = tickStatuses(this.pilot.statuses, this.elapsed, this.pilot.hp, balance.player.health, this.armorMultiplier(this.pilot));
    if (hp < this.pilot.hp) { this.pilot.hp = hp; this.showHealthBar(); }
    if (!this.pilot.hp) { this.complete('defeated'); return; }
    const mods = statusModifiers(this.pilot.statuses, this.elapsed);
    if (mods.attackBlock && slots.some(slot => this.pilot.triggers[slot].held || this.pilot.triggers[slot].tapped)) this.denyAction(mods.attackBlock);
    if (mods.supportBlock && this.pilot.turretDeploy && supportHeld) this.denyAction(mods.supportBlock);
    if (mods.stunned) {
      if (this.ownChallenge) this.closeChallenge();
      this.pilot.swap = undefined; this.pilot.turretDeploy = undefined; this.pilot.turretHold = 0;
      for (const gun of Object.values(this.pilot.guns)) gun.reloadAt = undefined;
    }
    if (!mods.attack) { this.pilot.slash = undefined; this.pilot.medicalBeam = undefined; this.stopFiring(); }
    if (!mods.roll) this.pilot.roll = undefined;
    this.pilot.actionTime += timestep * mods.speed;
    return mods;
  }

  private advanceAlly(blockers: Box[]) {
    const ally = this.ally;
    if (!ally) return;
    ally.hp = tickStatuses(ally.statuses, this.elapsed, ally.hp, balance.player.health);
    const speed = statusModifiers(ally.statuses, this.elapsed).speed;
    const reach = distance(this.pilot.body, ally.body);
    if (!ally.hp || !speed || reach < 47) { this.steer(ally.body, ally.aim, 0, .32); return; }
    const target = openPath(ally.body, this.pilot.body, blockers, balance.player.radius * .45) ? this.pilot.body :
      this.enemyFlow.waypoint(ally.body, blockers, balance.player.radius) ?? this.pilot.body;
    const heading = Math.atan2(target.y - ally.body.y, target.x - ally.body.x);
    for (const turn of [0, .83, -.83, 1.4, -1.4]) {
      const angle = heading + turn;
      if (rayDistance(ally.body, Math.cos(angle), Math.sin(angle), 20, blockers) < 19) continue;
      ally.aim = angle; this.steer(ally.body, angle, balance.player.speed * 1.17 * speed, .26); break;
    }
  }

  private enemyTarget(enemy: Enemy, blockers: Box[], aggro: number, options: readonly Victim[]): { target: Victim; sight?: boolean } {
    const { body, target } = enemy;
    if (options.length === 1) return { target: options[0] };
    if (enemy.state === 'chase' && target && (enemy.nextTargetCheck ?? 0) > this.elapsed && options.includes(target)) {
      const reach = distance(body, target);
      if (reach > 150 && reach <= aggro) return { target };
    }
    let best: Victim = this.lead.body, bestSight: boolean | undefined, limit = Infinity;
    for (const target of options) {
      const reach = distance(body, target);
      if (reach > aggro) continue;
      const device = 'kind' in target;
      if (reach + (device ? 70 : 0) >= limit) continue;
      const sight = openPath(body, target, blockers);
      if (device && !sight) continue;
      const score = reach + (device ? 70 : 0) + (sight ? 0 : 88);
      if (score < limit) { best = target; bestSight = sight; limit = score; }
    }
    enemy.target = best;
    enemy.nextTargetCheck = this.elapsed + .08;
    return { target: best, sight: bestSight };
  }

  private advanceEnemy(enemy: Enemy, blockers: Box[], targets: readonly Victim[]) {
    const { body, kind } = enemy;
    const stats = balance[kind];
    enemy.hp = tickStatuses(enemy.statuses, this.elapsed, enemy.hp, stats.health);
    if (!enemy.hp) { this.defeatEnemy(enemy, enemy.aim); return; }
    const effects = statusModifiers(enemy.statuses, this.elapsed);
    enemy.clock += timestep * effects.speed;
    const rush = this.stage.id === '1-1' && this.phase === 'defense' && relayRush.has(kind) ? 1.22 : 1;
    const slowing = (this.elapsed < enemy.medicSlow ? medical.slow : 1) * rush;
    if (!effects.attack && enemy.state !== 'chase') {
      enemy.state = 'chase'; enemy.attackAt = enemy.clock + .55;
    }
    if (effects.stunned) { this.steer(body, enemy.aim, 0, .76); return; }
    const time = enemy.clock;
    const aggroRange = this.aggroRange();
    const pursuitRange = aggroRange + (enemy.pursuing ? encounterRange.pursuitBuffer : 0) + (rush > 1 ? 70 : 0);
    const decision = this.enemyTarget(enemy, blockers, pursuitRange, targets);
    const { target } = decision;
    const separation = distance(target, body);
    if (separation > pursuitRange && enemy.state === 'chase') {
      enemy.pursuing = false;
      enemy.waypoint = undefined;
      return;
    }
    if (separation <= (rush > 1 ? pursuitRange : aggroRange)) enemy.pursuing = true;
    const range = ('kind' in target ? supportSpecs[target.kind].radius : balance.player.radius) + stats.radius;
    const heading = Math.atan2(target.y - body.y, target.x - body.x);
    const sight = decision.sight ?? openPath(body, target, blockers);
    const attack = kind in balance.attacks ? balance.attacks[kind as keyof typeof balance.attacks] : undefined;
    if (enemy.state === 'windup' && attack && time >= enemy.stateUntil) {
      if (attack.style === 'dash') {
        enemy.state = 'dash'; enemy.stateUntil = time + attack.duration;
        this.audio.play('dash', body, this.pilot.body);
      } else {
        if (attack.style === 'shot' && (kind === 'scout' || kind === 'sentinel')) {
          const pose = this.renderOutpost.enemyMuzzle(body, kind, enemy.aim);
          const targetPoint = onRay(body, enemy.aim, attack.range);
          const axis = Math.atan2(targetPoint.y - pose.ground.y, targetPoint.x - pose.ground.x);
          const reach = distance(body, pose.ground);
          const muzzleAxis = Math.atan2(pose.ground.y - body.y, pose.ground.x - body.x);
          const clear = rayDistance(body, Math.cos(muzzleAxis), Math.sin(muzzleAxis), reach, blockers);
          const blocked = clear < reach - .01;
          const point = blocked ? onRay(body, muzzleAxis, clear) : pose.ground;
          for (const offset of attack.spread) {
            if (blocked) break;
            const aim = dispersedHeading(axis, attack.accuracy) + offset;
            this.bolts.push({ ...point, heading: aim, lift: pose.lift,
              source: enemy, color: enemyColors[kind], speed: attack.speed, left: attack.range + 78 });
          }
          enemy.shotUntil = enemy.clock + .12;
          this.muzzleLights.push({ origin: point, point: pose.muzzle, emitter: { x: body.x, y: body.y }, heading: enemy.aim, life: .085, duration: .085,
            strength: .35, color: kind === 'scout' ? '255,168,139' : '201,240,148', wide: false });
          this.audio.play('bolt', body, this.pilot.body, .65);
        } else if (attack.style === 'burst') {
          this.rings.push({ x: body.x, y: body.y, radius: attack.radius, life: .4 });
          this.burst(body, enemyColors[kind], 21);
          if (sight && separation <= attack.radius) this.takeHit(kind, heading, target, effects.outgoing, separation <= 27);
          this.audio.play('burst', body, this.pilot.body);
        }
        enemy.state = 'recover'; enemy.stateUntil = time + attack.recovery;
      }
    } else if (enemy.state === 'recover' && time >= enemy.stateUntil) {
      enemy.state = 'chase'; enemy.attackAt = time + .55;
    }
    if (enemy.state === 'dash' && attack?.style === 'dash') {
      const clear = rayDistance(body, Math.cos(enemy.aim), Math.sin(enemy.aim), stats.radius + attack.speed + 2, blockers);
      if (sight && separation <= range + 6) this.takeHit(kind, enemy.aim, target, effects.outgoing);
      if (time >= enemy.stateUntil || clear < stats.radius + attack.speed + 1 || (sight && separation <= range + 6)) {
        enemy.state = 'recover'; enemy.stateUntil = time + attack.recovery;
      } else {
        this.steer(body, enemy.aim, attack.speed * effects.speed * slowing, .39);
        return;
      }
    }
    if (enemy.state !== 'chase') { this.steer(body, enemy.aim, 0, .26); return; }
    if (effects.attack && attack && sight && separation < attack.range && time > enemy.attackAt) {
      enemy.aim = heading; enemy.state = 'windup'; enemy.stateUntil = time + attack.windup;
      this.audio.play('warning', body, this.pilot.body, .72);
      return;
    }
    if (effects.attack && !attack && sight && separation <= range + 3 && enemy.attackAt < time) {
      this.takeHit(kind, heading, target, effects.outgoing);
      enemy.attackAt = time + .72 / rush;
    }
    if (this.elapsed < enemy.hitUntil || separation > pursuitRange) return;
    const retreat = attack?.style === 'shot' && sight && separation < attack.keepDistance;
    if (attack?.style === 'shot' && sight && !retreat && separation < attack.range) return;
    if (sight && openPath(body, target, blockers, stats.radius * .6)) enemy.waypoint = undefined;
    else if (!enemy.waypoint || distance(body, enemy.waypoint) < 6 || !openPath(body, enemy.waypoint, blockers, stats.radius * .45)) {
      const flow = this.teammates.find(({ pilot }) => pilot.body === target)?.flow ?? this.enemyFlow;
      enemy.waypoint = flow?.waypoint(body, blockers, stats.radius);
    }
    const direction = enemy.waypoint && !retreat ? Math.atan2(enemy.waypoint.y - body.y, enemy.waypoint.x - body.x) : heading;
    for (const turn of steeringAngles) {
      const angle = direction + (retreat ? Math.PI : 0) + turn;
      if (rayDistance(body, Math.cos(angle), Math.sin(angle), stats.radius + 11, blockers) < stats.radius + 9) continue;
      enemy.aim = retreat ? heading : angle; this.steer(body, angle, stats.speed * effects.speed * slowing, .18); break;
    }
  }

  private advanceBolts(blockers: Box[]) {
    this.bolts = this.bolts.filter(bolt => {
      const step = Math.min(bolt.left, bolt.speed * timestep);
      const dx = Math.cos(bolt.heading), dy = Math.sin(bolt.heading);
      const wall = rayDistance(bolt, dx, dy, step, blockers);
      const targets = [this.pilot.body, this.ally && this.ally.hp > 0 ? this.ally.body : undefined, ...this.activeDevices];
      let struck: Victim | undefined, nearest = wall;
      for (const target of targets) {
        if (!target) continue;
        const radius = ('kind' in target ? supportSpecs[target.kind].radius : balance.player.radius) + 2;
        const offset = { x: target.x - bolt.x, y: target.y - bolt.y };
        const projected = offset.x * dx + offset.y * dy;
        const normal = offset.x * dy - offset.y * dx;
        if (Math.abs(normal) >= radius || projected < -radius) continue;
        const reach = Math.sqrt(radius ** 2 - normal ** 2);
        const entry = Math.max(0, projected - reach);
        if (projected + reach >= 0 && (entry < nearest || !struck && entry === nearest)) { struck = target; nearest = entry; }
      }
      if (struck) {
        this.takeHit(bolt.source.kind, bolt.heading, struck, statusModifiers(bolt.source.statuses, this.elapsed).outgoing,
          distance(bolt.source.lastArt ?? bolt, struck) < 55);
        return false;
      }
      if (wall < step || bolt.left <= step) {
        this.burst(onRay(bolt, bolt.heading, wall), bolt.color, 5);
        return false;
      }
      bolt.x += dx * step; bolt.y += dy * step; bolt.left -= step;
      return true;
    });
  }

  private complete(phase: 'cleared' | 'defeated') {
    if (this.transitioning || this.finished()) return;
    this.audio.end();
    this.transition(() => {
      this.phase = phase; this.closeChallenge(); this.mapMode = 'off';
      if (this.integrated) this.integrated.finish(phase === 'cleared');
      else this.audio.play(phase === 'cleared' ? 'win' : 'loss');
    });
  }

  private openGate() {
    if (this.securityGate) this.matter.world.remove(this.securityGate);
    this.securityGate = undefined; this.phase = 'evacuate'; this.gateOpenedAt = this.elapsed; this.audio.play('gate');
  }

  private advanceStage(stage: ExpeditionMap) {
    this.transition(() => {
      const coop = this.integrated?.coop;
      if (coop && !coop.checkpoint(stage.id, 'cruiser', this.crewLoadouts.slice(0, coop.players.length))) return;
      this.previousStage = { time: (this.previousStage?.time ?? 0) + this.elapsed, kills: (this.previousStage?.kills ?? 0) + this.defeated };
      this.stage = stage;
      this.inCruiser = true;
      this.showIntro = true;
      this.restartScene();
    });
  }

  private updateRelay() {
    const { relayAccess, lift } = this.stage;
    const defense = stageDefense[this.stage.id];
    if (this.phase === 'defense' && defense) {
      if (this.pilots.some(pilot => distance(pilot.body, relayAccess) <= balance.relay.defenseRadius)) this.relayTime += timestep;
      const wave = defense.waves[this.wave];
      if (wave && this.relayTime >= wave.at) {
        this.callReinforcements(wave.kinds);
        this.wave++;
      }
      if (this.relayTime + 1e-7 >= this.defenseDuration()) this.openGate();
    }
    if (this.phase !== 'evacuate' || !this.pilots.some(pilot => distance(pilot.body, lift) < 23)) return;
    if (this.pilots.some(pilot => distance(pilot.body, lift) >= 65)) return;
    if (this.stage.id === '1-2' && (this.resident?.state !== 'following' || distance(this.resident.body, lift) >= 37)) return;
    const next = nextStage[this.stage.id];
    if (next) this.advanceStage(next);
    else this.complete('cleared');
  }

  private defenseDuration() {
    const duration = stageDefense[this.stage.id]?.duration ?? 1;
    return this.stage.id === '1-4' && this.completedStations.has(this.stage.stations[2]) ? duration - observationScan.defenseDiscount : duration;
  }

  private advanceScan() {
    const scan = this.scan;
    if (!scan || this.phase !== 'approach') return;
    const walls = this.walls().filter(box => box !== scan.point.bounds);
    if (!this.pilots.some(pilot => distance(pilot.body, scan.point) <= observationScan.radius &&
      openPath(pilot.body, scan.point, walls))) return;
    scan.time += timestep;
    if (scan.time + 1e-7 < observationScan.duration) return;
    this.scan = undefined;
    this.finishStation(scan.point);
  }

  private aggroRange() { return this.phase === 'approach' ? encounterRange.approach : encounterRange.alert; }

  private callReinforcements(kinds: readonly EnemyKind[]) {
    this.encounters.queue(this.elapsed, scaledPatrols(kinds, partyEncounter(this.stage.id, this.encounterPartySize).enemies));
  }

  private reinforce(blockers: Box[]) {
    const walls = this.walls();
    this.enemyFlow.update(this.pilot.body, !!this.securityGate, walls);
    for (const { pilot, flow } of this.teammates) flow.update(pilot.body, !!this.securityGate, walls);
    const escort = this.resident?.state === 'following';
    const table = partyEncounter(this.stage.id, this.encounterPartySize, escort);
    const party = this.pilots.map(pilot => pilot.body);
    if (this.ally && this.ally.hp > 0) party.push(this.ally.body);
    const outside = partyOutsideArrival(this.stage.landing, party);
    if (this.encounters.updateArrival(this.elapsed, outside, table.firstAt)) {
      const patrols = this.stage.patrols.filter(point => distance(point, this.stage.landing) >= arrivalRadius);
      for (const point of scaledPatrols(patrols, table.enemies)) this.spawn(point.kind, point);
    }
    if (!this.encounters.isReady(this.elapsed)) return;
    const camera = this.displayCamera();
    const lampReach = rayDistance(this.pilot.body, Math.cos(this.pilot.aim), Math.sin(this.pilot.aim), 8, blockers);
    const lamp = onRay(this.pilot.body, this.pilot.aim, Math.max(0, lampReach - .15));
    const flares = this.activeFlares.map(flare => flarePoseAt(flare, this.elapsed).base);
    const lit = (point: Point) =>
      this.pilot.flashlightOn && flashlightLevel(lamp, this.pilot.aim, point) > .02 && openPath(lamp, point, blockers) ||
      flares.some(flare => distance(flare, point) < supportSpecs.flare.radius && openPath(flare, point, blockers)) ||
      this.traces.some(trace => distanceToLight(point, trace.from, trace.to) < 19 && openPath(trace.from, point, blockers));
    const hidden = (point: Point) => concealed(point, camera, this.pilot.body, blockers, lit);
    const guests = this.teammates.map(({ pilot }) => ({ pilot, camera: cameraView({
      x: pilot.body.x - screen.width / 2, y: pilot.body.y - screen.height / 2,
    }, 1, this.worldBounds) }));
    const hiddenFromCrew = (point: Point) => hidden(point) && guests.every(({ pilot, camera }) =>
      concealed(point, camera, pilot.body, blockers, probe =>
        lit(probe) || pilot.flashlightOn && flashlightLevel(pilot.body, pilot.aim, probe) > .02 && openPath(pilot.body, probe, blockers)));

    this.enemies = this.enemies.filter(enemy => {
      if (!enemy.reinforcement || party.some(body => distance(enemy.body, body) < encounterRange.retire) || !hiddenFromCrew(enemy.body) ||
        this.resident?.state === 'following' && distance(enemy.body, this.resident.body) < encounterRange.approach) return true;
      for (const pilot of this.pilots) if (pilot.medicalBeam?.target === enemy) pilot.medicalBeam = undefined;
      enemy.body.destroy();
      return false;
    });
    this.encounters.spawnWave(this.elapsed, this.enemies.length, table, this.phase !== 'approach', kind => {
      const radius = balance[kind].radius;
      const site = this.enemyFlow.spawnPoint(this.pilot.body, encounterRange.safe, this.aggroRange(), point =>
        distance(point, this.stage.landing) >= arrivalRadius &&
        party.slice(1).every(body => distance(point, body) > 96) &&
        (!this.resident || distance(point, this.resident.body) > escortChase.spawnClearance) &&
        this.enemies.every(enemy => distance(point, enemy.body) > radius + balance[enemy.kind].radius + 14) &&
        blockers.every(box => blockerClearance(point, box) > radius + 2) && hiddenFromCrew(point));
      if (!site) return false;
      this.spawn(kind, site, true);
      return true;
    });
  }

  private advanceResident(blockers: Box[]) {
    const resident = this.resident;
    if (resident?.state !== 'following') return;
    const { body, trail } = resident;
    const next = { x: this.lead.body.x, y: this.lead.body.y };
    if (!trail.length || distance(trail[trail.length - 1], next) > 13) trail.push(next);
    const openLine = (point: Point) => {
      const span = distance(body, point);
      const direction = Math.atan2(point.y - body.y, point.x - body.x);
      return rayDistance(body, Math.cos(direction), Math.sin(direction), span, blockers) >= span;
    };
    resident.hiding = this.enemies.some(enemy => distance(body, enemy.body) < escortChase.dangerRadius && openLine(enemy.body));
    resident.moving = false;
    this.previousPositions.set(body, { x: body.x, y: body.y });
    if (resident.hiding) return;
    if (distance(body, next) < 16 && openLine(next)) { trail.length = 0; return; }
    let index = trail.length - 1;
    while (index >= 0 && (distance(body, trail[index]) > 110 || !openLine(trail[index]))) index--;
    if (index < 0) return;
    if (index) trail.splice(0, index);
    const target = trail[0];
    const span = distance(body, target);
    if (span < 3) { trail.shift(); return; }
    const heading = Math.atan2(target.y - body.y, target.x - body.x);
    const step = onRay(body, heading, Math.min(span, escortChase.followSpeed));
    if (!this.stage.walkable(step)) return;
    body.setPosition(step.x, step.y);
    resident.moving = true;
  }

  private advancePilot(x: number, y: number, held: number, cursor: Point) {
    const mods = this.playerActionStep(Boolean(held & pilotKeys.support));
    if (!mods) return;
    const actionStep = timestep * mods.speed;
    if (!this.ownChallenge && !this.pilot.slash) this.pilot.aim = Math.atan2(cursor.y - (this.pilot.body.y - 12), cursor.x - this.pilot.body.x);
    this.advanceWeaponSwap();
    this.advanceSlash();
    const moving = !!(x || y);
    const movementBlocked = mods.stunned && !this.mapOpen && moving;
    if (movementBlocked && !this.pilot.blockedMovement) this.denyAction('stun');
    this.pilot.blockedMovement = movementBlocked;
    if (this.pilot.rollRequested && !this.mapOpen && !this.pilot.roll && !this.ownChallenge && !this.pilot.slash && !this.pilot.turretDeploy && moving &&
      !this.denyAction(mods.attackBlock)) this.beginRoll(x, y);
    this.pilot.rollRequested = false;
    if (Boolean(held & pilotKeys.interact) && this.selection()?.kind === 'turret') {
      this.pilot.turretHold += actionStep;
      if (this.pilot.turretHold + 1e-7 >= supportSpecs.turret.pickup) {
        this.playDeviceRecall(this.support.recall('turret'));
        this.pilot.turretHold = 0;
      }
    } else this.pilot.turretHold = 0;
    if (this.pilot.turretDeploy) {
      if (!(held & pilotKeys.support) || !mods.support || this.controlsLocked || this.support.selected !== 'turret') this.pilot.turretDeploy = undefined;
      else {
        this.pilot.turretDeploy.time += actionStep;
        if (this.pilot.turretDeploy.time + 1e-7 >= supportSpecs.turret.deploy) {
          this.deploySupport(this.pilot.turretDeploy);
          this.pilot.turretDeploy = undefined;
        }
      }
    }
    const speed = this.controlsLocked || this.pilot.turretHold > 0 || this.pilot.turretDeploy || this.pilot.slash || (!x && !y) ? 0 :
      balance.player.speed * mods.speed;
    const rolling = this.advanceRoll(this.pilot.roll?.stage === 'moving' ? this.blockerBoxes() : [], actionStep);
    const steering = this.elapsed + .32 < this.pilot.invulnerableUntil ? .075 : this.pilot.slash ? 1 : .24;
    if (!rolling) this.steer(this.pilot.body, Math.atan2(y, x), speed, steering);

    this.updateGuns(mods.attack && !this.controlsLocked && !rolling && !this.pilot.slash && this.pilot.turretHold === 0);
    return { speed, rolling, outgoing: mods.outgoing };
  }

  private simulate() {
    if (this.story || this.transitioning) return;
    this.elapsed += timestep;
    if (this.activeChallenge && distance(this.lead.body, this.activeChallenge.location) > this.activeChallenge.reach) this.closeChallenge();
    if (!this.inCruiser) {
      this.advanceScan();
      this.updateRelay();
    }
    if (this.finished() || this.transitioning) return;
    const { x, y, held } = this.deckMenu ? { x: 0, y: 0, held: 0 } : this.localInput();
    const motion = this.advancePilot(x, y, held, this.aimPoint());
    if (!motion) return;
    const motions = new Map([[this.lead, motion]]);
    for (const { role, pilot } of this.teammates) {
      const input = this.integrated?.coop?.receiveInput(role);
      const movement = this.withPilot(pilot, () => {
        this.remoteAim = input?.aim ?? onRay(pilot.body, pilot.aim, 100);
        if (this.inCruiser && input?.deck) this.applyDeckCommand(pilot, input.deck);
        this.applyCommands(input?.pressed ?? 0);
        for (const slot of slots) {
          const button = pilotKeys[slot];
          const held = Boolean(input && input.held & button);
          const tapped = Boolean(input && input.pressed & button);
          if (tapped || held && !pilot.triggers[slot].held) this.requestSwap(slot);
          pilot.triggers[slot] = { held, tapped: tapped || pilot.triggers[slot].tapped };
        }
        return this.advancePilot(input?.x ?? 0, input?.y ?? 0, input?.held ?? 0, this.remoteAim);
      });
      if (!movement) return;
      motions.set(pilot, movement);
    }
    this.traces = this.traces.filter(trace => (trace.life -= timestep) > 0);
    this.muzzleLights = this.muzzleLights.filter(flash => (flash.life -= timestep) > 0);
    this.sparks = this.sparks.filter(spark => {
      spark.x += spark.vx * timestep; spark.y += spark.vy * timestep;
      return (spark.life -= timestep) > 0;
    });
    this.updateBallistics();
    this.updateFieldShots();
    const blockers = this.blockerBoxes();
    if (!this.inCruiser) this.reinforce(blockers);
    const living = this.enemies.map(enemy => enemy.body);
    for (const pilot of this.pilots) pilot.gear.update(this.elapsed, timestep, pilot.body, living, blockers, (kind, unit, heading, shot) => {
      const pose = supportPose(unit, unit.heading, kind, this.elapsed, unit.firedAt);
      const { point, blocked, target } = this.muzzleClearance(unit, pose.ground);
      const outgoing = motions.get(pilot)?.outgoing ?? 1;
      const impact = outgoing === 1 ? shot.impact : { ...shot.impact, damage: shot.impact.damage * outgoing };
      if (blocked) this.impactShot(point, heading, impact, target, pose.lift);
      else this.fireBullet(point, heading, { ...shot, impact }, pose.lift);
      this.muzzleLights.push({ origin: point, point: pose.muzzle, emitter: { x: unit.x, y: unit.y },
        heading: unit.heading, life: .105, duration: .105, strength: .53, color: '255,210,150', wide: false, ballistic: true });
      this.dropMetal(onRay(unit, heading + Math.PI / 2, 6), heading + 1.05, 'case', deviceVolume);
      this.burst(pose.muzzle, shot.impact.color, 3);
      this.audio.play('scout', unit, this.pilot.body, deviceVolume * (kind === 'turret' ? .58 : .42), kind === 'turret' ? .93 : 1.24);
    }, unit => this.audio.play('turretDetect', unit, this.pilot.body, deviceVolume * (unit.kind === 'turret' ? 1 : .64)),
    unit => this.playDeviceRecall(unit));
    this.updateFlareBodies();
    const devices = this.activeDevices;
    this.audio.syncDevices(devices.find(unit => unit.kind === 'turret' && this.elapsed >= unit.readyAt),
      devices.find(unit => unit.kind === 'drone' && this.elapsed >= unit.readyAt), this.pilot.body);
    this.updateSupportFields(blockers);
    this.advanceBolts(blockers);
    if (this.transitioning) return;
    if (this.ally) this.advanceAlly(blockers);
    if (this.trainingDummy) this.trainingDummy.hp = tickStatuses(this.trainingDummy.statuses, this.elapsed, this.trainingDummy.hp, balance.player.health);
    this.rings = this.rings.filter(ring => (ring.life -= timestep) > 0);
    this.fallen = this.fallen.filter(enemy => this.elapsed - enemy.at < balance.fallen.duration);
    const targets: Victim[] = this.pilots.map(pilot => pilot.body);
    if (this.ally && this.ally.hp > 0) targets.push(this.ally.body);
    targets.push(...devices);
    for (const enemy of [...this.enemies]) {
      if (this.finished() || this.transitioning) break;
      this.advanceEnemy(enemy, blockers, targets);
    }
    for (const { body } of this.pilots) this.previousPositions.set(body, { x: body.x, y: body.y });
    if (this.ally) this.previousPositions.set(this.ally.body, { x: this.ally.body.x, y: this.ally.body.y });
    for (const { body } of this.enemies) this.previousPositions.set(body, { x: body.x, y: body.y });
    for (const { body } of this.props) this.previousPositions.set(body, { x: body.x, y: body.y });
    this.matter.world.step(timestep * 1000);
    this.advanceResident(blockers);
    for (const [pilot, movement] of motions) this.advanceGait(pilot, this.previousPositions.get(pilot.body)!, movement);
    this.previousCamera = { ...this.cameraPosition };
    this.follow(.16);
  }

  private withPilot<T>(pilot: Pilot, run: () => T) {
    const previous = this.pilot;
    this.pilot = pilot;
    try { return run(); }
    finally { this.pilot = previous; }
  }

  private updateSupportFields(blockers: readonly Box[]) {
    this.supportFields = this.supportFields.filter(field => field.kind === 'ammo' ? field.uses > 0 : this.elapsed < field.until);
    for (const field of this.supportFields) {
      if (field.kind !== 'life') continue;
      for (const pilot of this.pilots) {
        if (!pilot.hp || pilot.hp >= balance.player.health || distance(field, pilot.body) > supportSpecs.life.radius ||
            !openPath(field, pilot.body, blockers)) continue;
        pilot.hp = Math.min(balance.player.health, pilot.hp + supportSpecs.life.healPerSecond * balance.player.health * timestep);
        if (!pilot.healthBar) this.withPilot(pilot, () => this.showHealthBar());
      }
    }
  }

  private advanceGait(pilot: Pilot, before: Point, motion: { speed: number; rolling: boolean }) {
    const step = distance(pilot.body, before);
    if (!motion.rolling && motion.speed && step > .18) {
      pilot.gaitDistance += step;
      pilot.walkFrame = Math.floor(pilot.gaitDistance / 5.2) % 6;
    } else pilot.walkFrame = undefined;
  }

  private updateFlareBodies() {
    const flares = this.activeFlares;
    for (const [flare, body] of this.flareBodies) {
      if (flares.includes(flare)) continue;
      body.destroy(); this.flareBodies.delete(flare);
    }
    for (const flare of flares) {
      if (this.elapsed < flare.litAt || this.flareBodies.has(flare)) continue;
      const body = this.makeBody(flare.to, .14, { type: 'circle', radius: 4.5 });
      const heading = Math.atan2(flare.to.y - flare.from.y, flare.to.x - flare.from.x);
      const velocity = onRay({ x: 0, y: 0 }, heading, 1.5 + Math.min(2.6, distance(flare.from, flare.to) / 95));
      this.matter.body.setInertia(body.body as MatterJS.BodyType, .37);
      body.setFriction(.27, .065, .24).setBounce(.39);
      body.setRotation(heading + .3).setVelocity(velocity.x, velocity.y).setAngularVelocity(.22);
      flare.ground = body;
      this.flareBodies.set(flare, body);
      this.audio.play('casing', body, this.pilot.body, .36, .88);
    }
  }

  private paint() {
    const opacity = !this.live && !this.externalPause || this.restartQueued ? 1 : this.remoteView ? this.remoteOpacity : this.fade.opacity;
    if (!this.restartQueued && this.story) {
      const { gameContext } = this.game.renderer as Phaser.Renderer.Canvas.CanvasRenderer;
      this.story.draw(gameContext, this.hud, opacity > 0 || this.fadeWasVisible);
      if (this.live && this.integrated?.coop?.host) this.publish({ stage: this.stage.id, opacity, comic: this.story.panel });
    } else if (!this.restartQueued) {
      if (this.remoteView) this.paintReplica();
      else this.paintExpedition(opacity);
    }
    if (this.showTouchControls && this.live && !this.restartQueued && !this.story && !this.deckMenu && !this.activeChallenge &&
        !this.finished() && (!this.remoteView || this.remoteFrame?.world)) {
      this.touch.paint(this.hud, this.storyLanguage, this.mapOpen ? 'map' : 'field');
    }
    if (opacity > 0) {
      this.hud.save();
      this.hud.resetTransform();
      this.hud.globalAlpha = opacity;
      this.hud.fillStyle = '#020409';
      this.hud.fillRect(0, 0, this.hud.canvas.width, this.hud.canvas.height);
      this.hud.restore();
    }
    this.fadeWasVisible = opacity > 0;
  }

  private pilotFrame(pilot: Pilot): PilotFrame {
    const velocity = pilot.body.getVelocity();
    const held = pilot.guns[pilot.selected];
    const recoil = held.weapon === 'medical' ? 0 : Math.max(0, 1 - (pilot.actionTime - held.firedAt) / .12);
    const roll = pilot.roll;
    const rollTime = roll ? pilot.actionTime - roll.startedAt : 0;
    const spec = pilot.kind === 'kommi' ? balance.cometDash : balance.roll;
    const beam = pilot.medicalBeam;
    return {
      player: { ...this.visualPosition(pilot.body), kind: pilot.kind, aim: pilot.aim, hit: Math.max(0, pilot.invulnerableUntil - this.elapsed - .26),
        stride: Math.hypot(velocity.x, velocity.y), pose: recoil > .4 ? 3 : undefined, statuses: activeStatuses(pilot.statuses, this.elapsed) },
      hp: pilot.hp, showHealth: !!pilot.healthBar || pilot !== this.lead && pilot.invulnerableUntil > this.elapsed,
      selected: pilot.selected, guns: pilot.guns, flashlightOn: pilot.flashlightOn, actionTime: pilot.actionTime,
      walkFrame: pilot.walkFrame, knifeEquipped: pilot.knifeEquipped,
      roll: roll && { heading: roll.heading,
        frame: roll.stage === 'moving' ? Math.min(4, Math.floor(rollTime / spec.duration * 5)) : rollTime < spec.recovery * .47 ? 4 : 5 },
      swapping: pilot.swap && { from: pilot.swap.from, to: pilot.swap.to,
        progress: Math.min(1, Math.max(0, (pilot.actionTime - pilot.swap.startedAt) / swapDuration)) },
      slash: pilot.slash && { weapon: pilot.slash.weapon, heading: pilot.slash.heading, direction: pilot.slash.direction,
        progress: Math.min(1, (pilot.actionTime - pilot.slash.startedAt) / knife.duration),
        settle: Math.max(0, (pilot.actionTime - pilot.slash.startedAt - knife.duration) / knife.recovery) },
      reload: held.reloadAt === undefined ? undefined : Math.min(1, (pilot.actionTime - held.reloadAt) / weapons[held.weapon].reload),
      medicalBeam: beam && { point: this.visualPosition(beam.target === 'self' ? pilot.body : beam.target.body), enemy: beam.enemy, self: beam.target === 'self' },
    };
  }

  private paintExpedition(opacity: number) {
    const hit = this.hitFeedback();
    const camera = this.displayCamera(hit);
    const props = this.props.map(prop => {
      const point = this.visualPosition(prop.body);
      return { ...point, kind: prop.kind, bounds: boxFor(prop, point),
        health: prop.hp / balance.props[prop.kind].hp, hit: Math.max(0, prop.hitUntil - this.elapsed) };
    });
    const blockers = combineBlockers(this.walls(), props.map(prop => prop.bounds));
    const warnings: Warning[] = [];
    const actors: ActorArt[] = this.enemies.map(enemy => {
      const { body, aim, state } = enemy;
      const point = this.visualPosition(body);
      const attack = enemy.kind in balance.attacks ? balance.attacks[enemy.kind as keyof typeof balance.attacks] : undefined;
      if (state === 'windup' && attack) {
        const fill = Phaser.Math.Clamp(1 - (enemy.stateUntil - enemy.clock) / attack.windup, 0, 1);
        const color = enemyColors[enemy.kind];
        if (attack.style === 'burst') warnings.push({ from: point, radius: attack.radius, fill, color });
        else {
          const angles = attack.style === 'shot' ? attack.spread : [0];
          for (const offset of angles) {
            const heading = aim + offset;
            const range = rayDistance(point, Math.cos(heading), Math.sin(heading), attack.range + 20, blockers);
            warnings.push({ from: point, to: onRay(point, heading, range), fill, color, wide: attack.style === 'dash' });
          }
        }
      }
      const velocity = body.getVelocity();
      const hit = Math.max(0, enemy.hitUntil - this.elapsed);
      return enemy.lastArt = { ...point, kind: enemy.kind, aim, stride: Math.hypot(velocity.x, velocity.y),
        hit, pose: enemyPose(enemy, hit), poseTime: enemy.clock, statuses: activeStatuses(enemy.statuses, this.elapsed),
        medicSlow: this.elapsed < enemy.medicSlow };
    });
    for (const enemy of this.fallen) {
      const age = this.elapsed - enemy.at;
      const slide = 1 - Math.max(0, 1 - age / balance.fallen.collapse) ** 2;
      actors.push({ kind: enemy.kind, x: enemy.x + enemy.knockback.x * slide, y: enemy.y + enemy.knockback.y * slide,
        aim: enemy.aim, stride: enemy.stride, hit: 0, pose: enemy.pose, poseTime: enemy.poseTime, fallen: age });
    }
    const lead = this.pilotFrame(this.lead);
    const crew = this.teammates.map(({ pilot }) => this.pilotFrame(pilot));
    const ally = this.ally;
    const allyArt = ally ? { ...this.visualPosition(ally.body), kind: ally.kind, aim: ally.aim, hp: ally.hp,
      stride: Math.hypot(ally.body.getVelocity().x, ally.body.getVelocity().y), hit: Math.max(0, ally.invulnerableUntil - this.elapsed - .26),
      statuses: activeStatuses(ally.statuses, this.elapsed) } : undefined;
    const training = this.trainingDummy;
    const dummy = training ? { x: training.body.x, y: training.body.y, hp: training.hp, statuses: activeStatuses(training.statuses, this.elapsed) } : undefined;
    const resident = this.resident;
    const turretDeploy = this.pilot.turretDeploy;
    const frame: Frame = {
      ...lead, language: this.storyLanguage, actors, props, ally: allyArt, crew, dummy,
      resident: resident ? { ...this.visualPosition(resident.body), state: resident.state, hiding: resident.hiding, moving: resident.moving } : undefined,
      completedStations: this.completedStations,
      scan: this.scan && this.phase === 'approach' ? { point: this.scan.point, progress: Math.min(1, this.scan.time / observationScan.duration) } : undefined,
      notice: this.notice && this.elapsed < this.notice.until ? sceneText[this.storyLanguage](...this.notice.message) : undefined,
      blockers, warnings, aim: this.screenAim(camera), mapMode: this.mapMode, mapLayer: this.mapFade.layer,
      phase: this.phase, hitTint: hit?.tint ?? 0,
      blockedStatus: this.pilot.blockedStatus, reducedMotion: this.reducedMotion.matches,
      groundArms: this.groundArms, pointerInside: this.usingTouch ? this.touch.aiming : this.pointerInside,
      gateTravel: this.gateOpenedAt ? Phaser.Math.Clamp((this.elapsed - this.gateOpenedAt) / .36, 0, 1) : 0,
      charge: Math.min(1, this.relayTime / this.defenseDuration()),
      time: this.elapsed, sparks: this.sparks, traces: this.traces, selection: this.selection(),
      missionTime: (this.previousStage?.time ?? 0) + this.elapsed, missionKills: (this.previousStage?.kills ?? 0) + this.defeated,
      bullets: this.bullets, spentMetal: this.spentMetal, bolts: this.bolts, rings: this.rings,
      supplies: this.supplies, challenge: this.activeChallenge?.game, challengeLayer: this.challengeFade.layer,
      fieldShots: this.fieldShots.map(({ x, y, weapon, born, rising, target, next }) => ({
        x, y, weapon, age: this.elapsed - born, rising,
        flight: target ? Phaser.Math.Clamp((this.elapsed - born) / (next - born), 0, 1) : undefined,
      })),
      support: this.support, devices: this.activeDevices.map(unit => ({
        ...unit, charge: this.pilots.find(pilot => pilot.gear[unit.kind] === unit)!.gear.chargeRatio(unit.kind),
      })), flares: this.activeFlares, supportFields: this.supportFields, turretHold: this.pilot.turretHold / supportSpecs.turret.pickup,
      turretDeploy: turretDeploy ? { ...turretSite(this.pilot.body, turretDeploy.heading, blockers, turretDeploy.point, this.walkable),
        heading: turretDeploy.heading, progress: turretDeploy.time / supportSpecs.turret.deploy } : undefined,
      muzzleLights: this.muzzleLights, lighting: this.lighting, shadowMode: this.shadowMode, externalResult: !!this.integrated,
    };
    this.renderOutpost(frame, camera, this.pixelStep);
    if (this.inCruiser) this.paintCruiserMenu(frame, camera, this.crewLoadouts[0]);
    if (crew.length && this.live && this.canPublish()) {
      this.publish({ stage: this.stage.id, opacity, cruiser: this.inCruiser ? true : undefined,
        world: this.packWorld(frame, [lead, ...crew]) });
    }
  }

  private canPublish() {
    const link = this.integrated?.coop;
    return !!link?.host && link.linked() && performance.now() - this.lastNetworkSend >=
      (link.finished() ? 850 : this.integrated!.interval());
  }

  private publish(frame: ExpeditionFrame) {
    if (!this.canPublish()) return;
    this.lastNetworkSend = performance.now();
    this.integrated?.coop?.sendFrame(frame);
  }

  private packWorld(frame: Frame, frames: PilotFrame[]): ExpeditionWorld {
    const crew = this.pilots;
    const mounts = new Map<Gun, WeaponMount>();
    for (const [seat, { guns }] of crew.entries()) for (const slot of slots) mounts.set(guns[slot], { seat, slot });
    const packDevice = (unit?: Emplacement) => {
      if (!unit) return;
      const { kind, x, y, hitUntil, readyAt, heading, firedAt, alert } = unit;
      return { kind, x, y, hitUntil, readyAt, heading, firedAt: Number.isFinite(firedAt) ? firedAt : -1e6, alert };
    };
    const packFlare = ({ ground, ...flare }: Flare) => ({
      ...flare, ground: ground && { x: ground.x, y: ground.y, rotation: ground.rotation },
    });
    const stations: readonly StageStation[] = 'stations' in this.stage ? this.stage.stations : [];
    const packPilot = (pilot: PilotFrame, index: number) => {
      const owner = crew[index];
      const support = owner.gear;
      const target = this.withPilot(owner, () => this.selection());
      const selection = target && (target.kind === 'station' || target.kind === 'weapon' ? target :
        { kind: target.kind, point: { x: target.point.x, y: target.point.y } });
      const gear: VisualGear = { selected: support.selected, stock: support.stock, turretAmmo: support.turretAmmo,
        charge: { turret: support.chargeRatio('turret'), drone: support.chargeRatio('drone') } };
      const clean = (gun: Gun) => ({ ...gun, firedAt: Number.isFinite(gun.firedAt) ? gun.firedAt : -1e6 });
      return { ...pilot, gear, selection, loadout: this.crewLoadouts[index], guns: { primary: clean(pilot.guns.primary), sidearm: clean(pilot.guns.sidearm) } };
    };
    const { phase, charge, gateTravel, time, missionTime, missionKills, props, resident, groundArms, rings } = frame;
    return { phase, charge, gateTravel, time, missionTime, missionKills, props, resident, groundArms,
      noticeCopy: frame.notice ? this.notice?.message : undefined,
      supportFields: frame.supportFields, fieldShots: frame.fieldShots, flares: frame.flares.slice(-24).map(packFlare),
      devices: frame.devices.map(unit => ({ ...packDevice(unit)!, charge: unit.charge })),
      mapStations: stations.flatMap((point, i) => frame.completedStations.has(point) ? [i] : []),
      caches: (this.inCruiser ? [cruiserCache] : this.stage.caches).flatMap((point, i) => frame.supplies.has(point) ? [i] : []),
      crew: frames.map(packPilot), actors: frame.actors.slice(0, 60), warnings: frame.warnings.slice(0, 36),
      traces: frame.traces.slice(-12).map(trace => ({ ...trace, mount: mounts.get(trace.gun) })), bullets: frame.bullets.slice(-24).map(({ x, y, heading, lift, traveled, impact }) => ({ x, y, heading, lift, traveled, impact: { color: impact.color } })), rings: rings.slice(-12),
      muzzleLights: frame.muzzleLights.slice(-20).map(({ gun, ...light }) => ({ ...light, mount: gun && mounts.get(gun) })),
      bolts: frame.bolts.slice(-26).map(({ x, y, heading, color, lift }) => ({ x, y, heading, color, lift })),
    };
  }

  private paintReplica() {
    const world = this.remoteFrame?.world;
    const own = world?.crew[this.localSeat];
    if (!world || !own) return;
    const position = this.remotePosition ?? own.player;
    const { stage, mapMode } = this;
    const camera = cameraView({ x: position.x - screen.width * this.cameraSpan / 2,
      y: position.y - screen.height * this.cameraSpan / 2 }, this.cameraSpan, this.worldBounds);
    this.cameraPosition = { x: camera.x, y: camera.y };
    this.previousCamera = this.cameraPosition;
    const stations: readonly StageStation[] = 'stations' in stage ? stage.stations : [];
    const { gear, selection } = own;
    const player = { ...own.player, ...position };
    const touchOrMouse = this.pointerAim();
    if (touchOrMouse && !own.roll && !own.slash) {
      const aim = projectToWorld(touchOrMouse, camera);
      player.aim = Math.atan2(aim.y - (player.y - 12), aim.x - player.x);
    }
    const linkedStation = selection?.kind === 'station' && stations.find(point => point.x === selection.point.x && point.y === selection.point.y);
    const frame: Frame = { ...world, ...own, language: this.storyLanguage, player, crew: world.crew.filter(pilot => pilot !== own),
      blockers: combineBlockers(this.inCruiser ? cruiserWalls : world.gateTravel > 0 || world.phase === 'evacuate' || world.phase === 'cleared' ? stage.obstacles :
        this.closedWallGeometry, world.props.map(prop => prop.bounds)),
      support: { ...gear, chargeRatio: kind => gear.charge[kind] },
      supplies: new Set((this.inCruiser ? [cruiserCache] : stage.caches).filter((_, i) => world.caches.includes(i))),
      completedStations: new Set(stations.filter((_, i) => world.mapStations.includes(i))),
      selection: selection?.kind === 'station' ? linkedStation ? { kind: 'station', point: linkedStation } : undefined : selection,
      notice: world.noticeCopy && sceneText[this.storyLanguage](...world.noticeCopy),
      aim: touchOrMouse ?? projectToScreen(onRay(player, player.aim, 85), camera),
      pointerInside: this.usingTouch ? this.touch.aiming : this.pointerInside, mapMode, mapLayer: this.mapFade.layer, reducedMotion: this.reducedMotion.matches,
      hitTint: player.hit * 1.8, sparks: [], spentMetal: [], turretHold: 0,
      lighting: this.lighting, shadowMode: this.shadowMode, externalResult: true };
    this.renderOutpost(frame, camera, this.pixelStep);
    if (this.inCruiser) this.paintCruiserMenu(frame, camera, own.loadout);
  }

  private updateReplica(delta: number) {
    const link = this.integrated?.coop;
    if (!link) return;
    if (this.syncSceneFromRoom(link)) return;
    if (this.restartQueued) return;
    const received = link.receiveFrame();
    if (received && received.stage === this.stage.id && !!received.cruiser === this.inCruiser && received !== this.remoteFrame) {
      const previous = this.remoteFrame?.world;
      const current = received.world;
      this.remoteFrame = received;
      if (received.comic !== undefined) {
        this.story ??= new StoryIntro(this.stage, this.texture(`comic-${this.stage.id}`), this.storyLanguage, false);
        this.story.seek(received.comic);
      } else if (current) {
        this.story = undefined;
        if (!previous) { this.clearInput(); this.game.canvas.style.cursor = ''; }
        else {
          for (const [seat, pilot] of current.crew.entries()) {
            const old = previous.crew[seat];
            for (const slot of slots) {
              const gun = pilot.guns[slot];
              if (gun.firedAt >= 0 && gun.firedAt > old.guns[slot].firedAt) {
                this.audio.play(weapons[gun.weapon].sound, pilot.player, current.crew[this.localSeat].player);
              }
            }
          }
          if (current.crew[this.localSeat].hp < previous.crew[this.localSeat].hp) this.audio.play('hurt');
          if (current.missionKills > previous.missionKills) this.audio.play('hit', current.crew[this.localSeat].player, current.crew[this.localSeat].player, .48);
        }
      }
    }
    if (!this.remoteFrame) return;
    const target = this.remoteFrame.opacity;
    this.remoteOpacity += Math.sign(target - this.remoteOpacity) * Math.min(Math.abs(target - this.remoteOpacity), delta / 115);
    const own = this.remoteFrame.world?.crew[this.localSeat];
    if (!own || link.finished()) return;
    const { player } = own;
    const pos = this.remotePosition;
    const weight = 1 - Math.exp(-delta / 35);
    this.remotePosition = pos && distance(pos, player) < 72 ? {
      x: Phaser.Math.Linear(pos.x, player.x, weight), y: Phaser.Math.Linear(pos.y, player.y, weight),
    } : { x: player.x, y: player.y };
    if ((Phaser.Input.Keyboard.JustDown(this.keyboard.TAB) || this.touch.consumeMap()) && !this.deckMenu) this.toggleMap();
    if (this.inCruiser && Phaser.Input.Keyboard.JustDown(this.keyboard.ESC)) this.deckMenu = undefined;
    if (this.mapOpen || isPageControl(document.activeElement)) this.clearInput();
    const input = this.localInput();
    const pressed = this.readPressed();
    if (this.inCruiser && !this.mapOpen && pressed & pilotKeys.interact && (this.deckMenu || !own.selection && sectionNearby(this.remotePosition))) {
      this.toggleDeckMenu(this.remotePosition);
    } else if (!this.deckMenu) this.pressed |= pressed | (this.pilot.rollRequested ? pilotKeys.roll : 0);
    for (const slot of slots) if (this.pilot.triggers[slot].tapped) this.pressed |= pilotKeys[slot];
    this.pilot.rollRequested = false;
    for (const slot of slots) this.pilot.triggers[slot].tapped = false;
    const now = performance.now();
    if (now - this.lastNetworkSend < this.integrated!.interval() || !link.linked()) return;
    const pointer = this.pointerAim();
    const body = this.remotePosition;
    const camera = cameraView({ x: body.x - screen.width * this.cameraSpan / 2,
      y: body.y - screen.height * this.cameraSpan / 2 }, this.cameraSpan, this.worldBounds);
    const aim = pointer ? projectToWorld(pointer, camera) : onRay(body, player.aim, 90);
    const command = this.mapOpen || this.deckMenu ? { x: 0, y: 0, held: 0, pressed: 0, aim } as const : { ...input, pressed: this.pressed, aim };
    const deck = this.deckCommand;
    if (link.sendInput({ ...command, deck })) {
      this.lastNetworkSend = now;
      this.pressed = 0;
      this.deckCommand = undefined;
    }
  }

  update(time: number) {
    // Phaser's FPS limiter carries the unused part of a frame into its next callback delta.
    // Step the fixed simulation from real callback timestamps to avoid counting that time twice.
    const frameMs = Math.min(50, Math.max(0, time - (this.lastUpdateAt ?? time)));
    this.lastUpdateAt = time;
    const reduced = this.reducedMotion.matches;
    if (!this.live) return;
    if (!this.restartQueued) this.fade.advance(frameMs, reduced);
    this.mapFade.advance(this.mapMode === 'off' ? undefined : this.mapMode, frameMs, reduced);
    this.challengeFade.advance(this.activeChallenge?.game, frameMs, reduced);
    if (this.remoteView) { this.updateReplica(frameMs); return; }
    if (this.story || this.transitioning) return;
    const justDown = Phaser.Input.Keyboard.JustDown;
    if (isPageControl(document.activeElement)) this.clearInput();
    if (this.finished()) {
      if (this.integrated) {
        if (!this.integrated.ended()) this.integrated.finish(this.phase === 'cleared');
        return;
      }
      if (this.restartRequested || justDown(this.keyboard.ENTER)) {
        if (this.phase === 'cleared') this.startExpedition(this.pilot.kind, this.bringAlly, this.useTrainingDummy);
        else this.transition(() => this.restartScene());
      }
      return;
    }
    if (this.integrated?.ended()) { this.stopFiring(); return; }
    const key = this.keyboard;
    const close = justDown(key.ESC), map = justDown(key.TAB) || this.touch.consumeMap();
    if (this.activeChallenge) {
      if (close) this.closeChallenge();
    } else {
      if (map && !this.deckMenu) this.toggleMap();
      const pressed = this.readPressed();
      if (this.inCruiser && close && this.deckMenu) this.deckMenu = undefined;
      else if (this.inCruiser && !this.mapOpen && pressed & pilotKeys.interact && (this.deckMenu || !this.selection() && sectionNearby(this.lead.body))) {
        this.toggleDeckMenu(this.lead.body);
      } else if (!this.deckMenu) this.applyCommands(pressed);
    }
    this.accumulator += frameMs / 1000;
    while (this.accumulator >= timestep && !this.finished() && !this.transitioning) {
      this.simulate();
      this.accumulator -= timestep;
    }
  }

  private localInput(): Pick<PilotInput, 'x' | 'y' | 'held'> {
    const key = this.keyboard;
    const x = this.touch.x || Number(key.D.isDown || key.RIGHT.isDown) - Number(key.A.isDown || key.LEFT.isDown);
    const y = this.touch.y || Number(key.S.isDown || key.DOWN.isDown) - Number(key.W.isDown || key.UP.isDown);
    const { primary, sidearm } = this.lead.triggers;
    const held = this.touch.held | (key.E.isDown ? pilotKeys.interact : 0) | (key.Q.isDown ? pilotKeys.support : 0)
      | (primary.held ? pilotKeys.primary : 0) | (sidearm.held ? pilotKeys.sidearm : 0);
    return { x: x as PilotInput['x'], y: y as PilotInput['y'], held };
  }

  private readPressed() {
    const justDown = Phaser.Input.Keyboard.JustDown;
    const key = this.keyboard;
    return this.touch.consumeActions() | (justDown(key.E) ? pilotKeys.interact : 0) | (justDown(key.R) ? pilotKeys.reload : 0)
      | (justDown(key.Q) ? pilotKeys.support : 0) | (justDown(key.ALT) ? pilotKeys.knife : 0)
      | (justDown(key.F) ? pilotKeys.light : 0);
  }

  private toggleMap() {
    this.mapMode = this.mapMode === 'off' ? 'panel' : this.mapMode === 'panel' ? 'overlay' : 'off';
    if (this.mapOpen) { this.touch.clear(); this.stopFiring(); }
  }

  private applyCommands(pressed: number) {
    const mods = statusModifiers(this.pilot.statuses, this.elapsed);
    if (pressed & pilotKeys.light && !mods.stunned) this.pilot.flashlightOn = !this.pilot.flashlightOn;
    if (pressed & pilotKeys.roll) this.pilot.rollRequested = true;
    if (!this.mapOpen && !this.pilot.roll && mods.stunned) {
      if (pressed & (pilotKeys.support | pilotKeys.knife | pilotKeys.reload | pilotKeys.interact | pilotKeys.light)) this.denyAction('stun');
      return;
    }
    if (this.controlsLocked) return;
    if (pressed & pilotKeys.interact) this.interact();
    if (this.ownChallenge) return;
    if (pressed & pilotKeys.support && !this.denyAction(mods.supportBlock)) {
      if (this.support.selected === 'turret' && !this.support.turret && this.support.chargeRatio('turret')) {
        const heading = this.pilot.aim;
        this.pilot.turretDeploy = { heading, time: 0, point: turretSite(this.pilot.body, heading, this.blockerBoxes(), undefined, this.walkable).point };
        this.pilot.body.setVelocity(0, 0);
      } else this.deploySupport();
    }
    if (pressed & pilotKeys.knife && !this.denyAction(mods.attackBlock) && !this.pilot.slash) {
      const [active, other] = [this.pilot.selected, this.pilot.selected === 'primary' ? 'sidearm' : 'primary'] as const;
      const slot = [active, other].find(slot => weapons[this.pilot.guns[slot].weapon].mode === 'melee');
      if (!slot) this.swingKnife();
      else {
        const gun = this.pilot.guns[slot];
        if (this.pilot.actionTime - gun.firedAt >= weapons[gun.weapon].interval) {
          this.pilot.selected = slot;
          this.shoot(gun);
        }
      }
    }
    if (pressed & pilotKeys.reload) {
      if (this.pilot.knifeEquipped) this.requestSwap(this.pilot.swap?.to ?? this.pilot.selected);
      if (this.pilot.swap) this.pilot.swap.reload = true;
      else this.reload(this.pilot.selected);
    }
  }

  private deploySupport(planned?: NonNullable<Pilot['turretDeploy']>) {
    const target = this.aimPoint();
    const heading = planned?.heading ?? Math.atan2(target.y - this.pilot.body.y, target.x - this.pilot.body.x);
    const kind = this.support.selected;
    if (kind === 'armor') return;
    if (kind === 'ammo' || kind === 'life') {
      if (!this.support.stock) return;
      const { point, valid } = turretSite(this.pilot.body, heading, this.blockerBoxes(), undefined, this.walkable);
      if (!valid) { this.audio.play('casing', this.pilot.body, this.lead.body, .37); return; }
      this.support.stock--;
      this.supportFields.push(kind === 'ammo' ? { ...point, kind, uses: supportSpecs.ammo.uses } :
        { ...point, kind, until: this.elapsed + supportSpecs.life.duration });
      this.audio.play('swap', point, this.lead.body);
      return;
    }
    const prior = kind === 'flare' ? undefined : this.support[kind];
    const placed = this.support.use(this.pilot.body, target, heading, this.blockerBoxes(), this.elapsed, planned?.point);
    if (!placed) this.audio.play('casing', this.pilot.body, this.pilot.body, .37);
    else if (kind === 'flare') this.audio.play('flareThrow', this.pilot.body, this.pilot.body, deviceVolume);
    else {
      const unit = this.support[kind];
      this.audio.devicePower(kind, !!unit, unit ?? prior ?? this.pilot.body, this.pilot.body);
    }
  }

  private playDeviceRecall(unit?: Emplacement) {
    if (unit) this.audio.devicePower(unit.kind, false, unit, this.pilot.body);
  }

  private swingKnife(weapon?: Weapon) {
    const aim = this.aimPoint();
    this.pilot.aim = Math.atan2(aim.y - this.pilot.body.y, aim.x - this.pilot.body.x);
    this.pilot.swap = undefined;
    this.pilot.knifeEquipped = weapon === undefined;
    const direction = knifeSwingDirection(this.pilot.lastSlash, this.elapsed);
    this.pilot.lastSlash = { at: this.elapsed, direction };
    this.pilot.slash = { heading: this.pilot.aim, startedAt: this.pilot.actionTime, struck: false, direction, weapon };
    this.stopFiring();
    this.audio.play('knifeSwing', this.pilot.body, this.lead.body, 1, weapon === 'axe' ? .72 : weapon === 'saber' ? 1.37 : 1);
  }
}

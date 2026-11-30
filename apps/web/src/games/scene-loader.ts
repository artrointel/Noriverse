import type Phaser from 'phaser';
import type { GameId } from '../../../../packages/protocol/games.ts';
import type { GameView } from './game-view.ts';
import type { RoundCue } from './round-cues.ts';
import type { RenderSize } from './render-resolution.ts';

export type GameEngine = { resize: (size: RenderSize) => void; refreshInputBounds: () => void;
  setPaused: (paused: boolean) => void; destroy: () => void };
type SceneConfig = {
  preload?(this: Phaser.Scene): void;
  create(this: Phaser.Scene): void;
  update?(this: Phaser.Scene, time: number, delta: number): void;
  announcementSound?(cue: RoundCue): boolean;
  pixelArt?: boolean;
};
type EngineConfig = { mount: (parent: HTMLElement, size: RenderSize, ready: () => void, drawCues: () => void) => GameEngine;
  announcementSound?: (cue: RoundCue) => boolean };
export type SceneFactory = (view: () => GameView) => SceneConfig | EngineConfig;

export const sceneLoaders: Partial<Record<GameId, () => Promise<SceneFactory>>> = {
  omok: () => import('./omok/scene.ts').then(module => module.omokScene),
  physics: () => import('./alkkagi/scene.ts').then(module => module.alkkagiScene),
  othello: () => import('./othello/scene.ts').then(module => module.othelloScene),
  chess: () => import('./chess/scene.ts').then(module => module.chessScene),
  sichuan: () => import('./sichuan/scene.ts').then(module => module.sichuanScene),
  memory: () => import('./sichuan/scene.ts').then(module => module.sichuanScene),
  sketch: () => import('./sketch/scene.ts').then(module => module.sketchScene),
  liar: () => import('./liar/scene.ts').then(module => module.liarScene),
  slime: () => import('./slime/scene.ts').then(module => module.slimeScene),
  mole: () => import('./mole/scene.ts').then(module => module.moleScene),
  burger: () => import('./burger/scene.ts').then(module => module.burgerScene),
  ...(import.meta.env.DEV ? { startrail: () => import('./startrail/mount.ts').then(module => module.startrailScene) } : {}),
};

import Phaser from 'phaser';
import type { SceneFactory } from '../scene-loader.ts';
import { OutpostScene } from './scene.ts';
import type { CoopSceneLink } from './coop.ts';
import type { StartrailSettings, StartrailStage } from './round.ts';
import { onAudioReady } from '../../platform/audio.ts';
import { startrailMaxFps } from './round.ts';

export type StartrailView = {
  settings: StartrailSettings; coop?: CoopSceneLink; active: boolean; interval: number; language: 'ko' | 'en';
  pixelStep: number; effects: number; muted: boolean;
  finish: (success: boolean) => void; stageChanged: (stage: StartrailStage) => void;
};

export const startrailScene: SceneFactory = view => ({
  mount(parent, size, ready, drawCues) {
    const current = () => view().startrail!;
    const overlay = document.createElement('canvas');
    overlay.className = 'startrail-engine-hud';
    overlay.setAttribute('aria-hidden', 'true');
    parent.append(overlay);
    let notified = false;
    let settings = current();
    const coop = settings.coop;
    const scene = new OutpostScene(overlay.getContext('2d')!, () => {
      if (!notified) { notified = true; ready(); }
    }, settings.language, { settings: settings.settings,
      coop: coop && {
        host: coop.host, role: coop.role, players: coop.players, stage: () => current().coop!.stage(), mode: () => current().coop!.mode(), loadouts: () => current().coop!.loadouts(),
        linked: () => current().coop!.linked(), finished: () => current().coop!.finished(),
        receiveFrame: () => current().coop!.receiveFrame(), receiveInput: role => current().coop!.receiveInput(role),
        sendInput: input => current().coop!.sendInput(input), sendFrame: frame => current().coop!.sendFrame(frame),
        checkpoint: (stage, mode, loadouts) => current().coop!.checkpoint(stage, mode, loadouts),
      },
      started: () => current().active, ended: () => view().finished, interval: () => current().interval,
      finish: success => current().finish(success), stageChanged: stage => current().stageChanged(stage) });
    scene.setPixelStep(settings.pixelStep);
    scene.setVolume(settings.effects);
    scene.setMuted(settings.muted);
    const stopAudioReady = onAudioReady(() => scene.unlockAudio());
    const game = new Phaser.Game({
      type: Phaser.CANVAS, parent, ...size,
      render: { clearBeforeRender: false, antialias: false, transparent: true },
      backgroundColor: '#020409', disableContextMenu: true, audio: { noAudio: true }, input: { activePointers: 3 },
      scale: { mode: Phaser.Scale.NONE },
      fps: { limit: startrailMaxFps, smoothStep: false },
      physics: { default: 'matter', matter: { gravity: { x: 0, y: 0 }, autoUpdate: false } }, scene,
    });
    const applySize = () => {
      overlay.width = size.width;
      overlay.height = size.height;
      if (game.scale.gameSize.width !== size.width || game.scale.gameSize.height !== size.height) {
        game.scale.resize(size.width, size.height);
      }
    };
    game.events.on(Phaser.Core.Events.READY, applySize);
    game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      const next = current();
      if (next !== settings) {
        if (next.language !== settings.language) scene.setLanguage(next.language);
        if (next.pixelStep !== settings.pixelStep) scene.setPixelStep(next.pixelStep);
        if (next.effects !== settings.effects) scene.setVolume(next.effects);
        if (next.muted !== settings.muted) scene.setMuted(next.muted);
        settings = next;
      }
      drawCues();
    });
    return {
      resize(next) { size = next; if (game.isBooted) applySize(); },
      refreshInputBounds() { if (game.isBooted) game.scale.refresh(); },
      setPaused: paused => scene.setExternalPause(paused),
      destroy() { stopAudioReady(); overlay.remove(); game.destroy(true); },
    };
  },
});

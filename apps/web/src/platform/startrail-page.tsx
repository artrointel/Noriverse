import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { elapsedPlaySeconds } from '../../../../packages/protocol/profile.ts';
import type { MatchReport, ProfileSummary, TouchEffect } from '../../../../packages/protocol/profile.ts';
import type { Role } from '../../../../packages/protocol/rooms.ts';
import type { RenderResolution } from '../games/render-resolution.ts';
import { startrailPixels, startrailStages } from '../games/startrail/round.ts';
import type { StartrailRound, StartrailSettings, StartrailStage } from '../games/startrail/round.ts';
import type { CoopSceneLink } from '../games/startrail/coop.ts';
import type { useRoomBoard } from '../network/use-room-board.ts';
import { RoomPlayerAvatar } from './avatar.tsx';
import { EndRoundAction } from './end-round-action.tsx';
import { GameResult } from './game-result.tsx';
import { PlayTime } from './game-time.tsx';
import { MatchStage } from './match-stage.tsx';
import { BackLink, gamePath } from './navigation.tsx';
import type { Navigate } from './navigation.tsx';
import { useRoundEnd, useRoundStart } from './use-round-cues.ts';

type StartrailRoom = ReturnType<typeof useRoomBoard> & { role: Role; startrail: StartrailRound };
const noOperation = () => {};
const emptyTargets = new Map();
const newPractice = () => ({ id: crypto.randomUUID(), finishedAt: 0, success: false });

export function StartrailPage({ room, settings, ownProfile, navigate, dark, antialias, resolution, onResolution, onAntialias,
  showTouches, onTouchDisplay, touchStyle, effects, muted, record }: {
  room?: StartrailRoom; settings: StartrailSettings; ownProfile?: ProfileSummary; navigate: Navigate; dark: boolean; antialias: boolean;
  resolution: RenderResolution; onResolution: (value: RenderResolution) => void; onAntialias: (value: boolean) => void;
  showTouches: boolean; onTouchDisplay: (value: boolean) => void; touchStyle: TouchEffect; effects: number; muted: boolean;
  record?: (report: MatchReport) => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation();
  const pixelId = useId();
  const [pixelStep, setPixelStep] = useState(() => {
    try {
      const saved = Number(localStorage.getItem('noriverse.startrail-pixels'));
      if (Number.isInteger(saved) && saved >= 1 && saved <= startrailPixels.max) return saved;
    } catch { /* Storage is optional. */ }
    return startrailPixels.initial;
  });
  const [practice, setPractice] = useState(newPractice);
  const [localStage, setLocalStage] = useState<StartrailStage>('1-1');
  const [closedResult, setClosedResult] = useState('');
  const id = room?.matchId ?? practice.id, stage = room?.startrail.stage ?? localStage;
  const start = useRoundStart(id, room, room?.displayStart ?? 0, noOperation);
  const finishedAt = room?.finishedAt ?? practice.finishedAt;
  const success = room ? room.startrail.result === 'cleared' : practice.success;
  const connected = !room || room.state === 'connected' && !room.recoveryAt;
  const playable = start.started && !finishedAt && connected;
  const { pending, ending } = useRoundEnd(id, finishedAt ? success ? 'success' : 'defeat' : undefined);
  const status = finishedAt ? t(success ? 'startrailCleared' : 'startrailFailed') : t(!start.started ? 'roundWaiting' : 'startrailStage_' + stage.slice(-1));
  const playStart = room?.playStartedAt ?? start.beginsAt;
  const report = useMemo<MatchReport | undefined>(() => finishedAt ? {
    id, game: 'startrail', mode: room ? 'online' : 'practice', outcome: room ? success ? 'win' : 'loss' : 'practice',
    seconds: elapsedPlaySeconds(playStart, finishedAt),
  } : undefined, [id, Boolean(room), success, playStart, finishedAt]);
  const resultVisible = Boolean(report && !pending && closedResult !== id);
  const channel = room?.startrailChannel;
  const coop: CoopSceneLink | undefined = room && channel && {
    ...channel, role: room.role, players: room.startrail.players, host: room.role === 'host', stage: () => room.startrail.stage, mode: () => room.startrail.mode ?? 'cruiser', loadouts: () => room.startrail.loadouts,
    finished: () => Boolean(finishedAt), linked: () => connected,
  };
  const roster = room && <section className="sichuan-score" aria-label={t('sichuanPlayerStats')}>
    {room.startrail.players.map((role, index) => {
      const profile = (role === room.role ? ownProfile : undefined) ?? room.participants.find(player => player.role === role)?.profile;
      const name = profile?.name ?? t(role === 'host' ? 'host' : 'anonymousSeat', { number: index + 1 });
      return <div key={role}><strong><RoomPlayerAvatar appearance={profile} path={room.connectionPaths[role]} size={24} />{name}</strong>
        {finishedAt > 0 && <span>{t(success ? 'outcome_win' : 'outcome_loss')}</span>}</div>;
    })}
  </section>;
  function finish(cleared: boolean) {
    if (room) room.startrailChannel.finish(cleared);
    else setPractice(previous => previous.finishedAt ? previous : { ...previous, success: cleared, finishedAt: Date.now() });
  }
  const result = report && <GameResult key={id} report={report} winner={1} title={status} details={roster}
    visible={resultVisible} onClose={() => setClosedResult(id)} record={room ? record : undefined}
    room={room && { canRematch: room.role === 'host' && room.canStart, returnToLobby: room.returnToLobby,
      reconnect: room.needsReconnect ? room.reconnect : undefined, notice: room.rematchNotice,
      request: room.role !== 'host' && room.state === 'connected' ? room.requestRematch : undefined }}
    rematch={() => { if (room) room.rematch(); else { setLocalStage(startrailStages[0]); setPractice(newPractice()); } }}
    back={room ? '/room' : '/games'} navigate={navigate} />;

  return <div className="site-width subpage play-page startrail-page">
    <BackLink fallback={room ? '/room' : gamePath('startrail', 'setup')} fallbackLabel={room ? 'goToRoom' : 'settings'} navigate={navigate} />
    <div className="play-heading"><h1 tabIndex={-1}>{t('startrail')}</h1></div>
    <div className="play-layout">
      <MatchStage id="startrail" landscapeFullscreen matchId={id} antialias={antialias} onAntialias={onAntialias} resolution={resolution} onResolution={onResolution}
        onReady={start.ready} beginsAt={start.beginsAt} ending={ending} yourTurn={false}
        stageContext={{ mode: t(room ? 'coop' : 'practice'), map: `${stage} · ${t('startrailStage_' + stage.slice(-1))}` }}
        info={<><strong>{status}</strong><PlayTime startedAt={playStart} />{roster}</>} infoStatus={status}
        result={result} resultVisible={resultVisible} resultPending={pending} onShowResult={() => setClosedResult('')}
        endAction={!finishedAt && <EndRoundAction key={id} online={Boolean(room)} disabled={!playable} end={() => room ? room.surrender() : finish(false)} />}
        reactions={room?.reactions} ownProfile={ownProfile} showTouches={showTouches} onTouchDisplay={onTouchDisplay}
        touchStyle={touchStyle} setCursor={noOperation}
        graphicsControls={<div className="startrail-pixel-control">
          <label htmlFor={pixelId}>{t('startrailPixelSize')}</label><output htmlFor={pixelId}>{pixelStep} px</output>
          <input id={pixelId} type="range" value={pixelStep} min={1} max={startrailPixels.max} onChange={event => {
            const value = event.currentTarget.valueAsNumber;
            setPixelStep(value);
            try { localStorage.setItem('noriverse.startrail-pixels', String(value)); } catch { /* Storage is optional. */ }
          }} />
        </div>}
        view={{ history: [], cursor: null, chessTargets: emptyTargets, dark, force: 1, allowDoubleThree: true, canMove: playable,
          deadline: 0, finished: Boolean(finishedAt), onAlkkagi: noOperation, move: noOperation,
          startrail: { settings, coop, active: start.started || Boolean(finishedAt), interval: channel?.interval ?? 65,
            language: i18n.resolvedLanguage === 'ko' ? 'ko' : 'en', pixelStep, effects, muted,
            finish, stageChanged: setLocalStage } }} />
    </div>
  </div>;
}

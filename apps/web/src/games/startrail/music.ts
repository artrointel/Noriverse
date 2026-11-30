const audioRoot = (import.meta.env?.BASE_URL ?? '/') + 'src/assets/startrail/audio/';

export const startrailTracks = {
  beneathIce: audioRoot + 'beneath-the-ice.mp3',
  unansweredBeacons: audioRoot + 'unanswered-beacons.mp3',
  frozenWindow: audioRoot + 'the-frozen-window.mp3',
  underTheFloor: audioRoot + 'something-under-the-floor.mp3',
};
export type StartrailTrack = keyof typeof startrailTracks;

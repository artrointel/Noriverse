export const startrailTracks = {
  beneathIce: new URL('../../assets/startrail/audio/beneath-the-ice.mp3', import.meta.url).href,
  unansweredBeacons: new URL('../../assets/startrail/audio/unanswered-beacons.mp3', import.meta.url).href,
  frozenWindow: new URL('../../assets/startrail/audio/the-frozen-window.mp3', import.meta.url).href,
  underTheFloor: new URL('../../assets/startrail/audio/something-under-the-floor.mp3', import.meta.url).href,
};
export type StartrailTrack = keyof typeof startrailTracks;

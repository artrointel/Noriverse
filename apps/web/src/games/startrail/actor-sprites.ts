import explorersUrl from '../../assets/startrail/sprite-gen-explorers.webp';
import enemiesUrl from '../../assets/startrail/sprite-gen-enemies.webp';
import manifest from '../../assets/startrail/sprite-gen-actors.json';

export const actorAtlasUrls = { explorers: explorersUrl, enemies: enemiesUrl };
export type ActorAtlases = Record<keyof typeof actorAtlasUrls, HTMLImageElement>;
export type ActorSource = keyof typeof manifest.sources;

type Cell = [row: number, frame: number, width: number, height: number];
type Source = { atlas: keyof ActorAtlases; rows: Cell[][]; idle?: Record<number, Cell[]> };
const sources = manifest.sources as unknown as Record<ActorSource, Source>;

export function actorFrame(atlases: ActorAtlases, name: ActorSource, row: number, frame: number, idleTime?: number) {
  const source = sources[name];
  const idle = idleTime === undefined ? undefined : source.idle?.[row];
  const cell = idle && idleTime !== undefined ? idle[Math.floor(idleTime * manifest.idleFps) % idle.length] : source.rows[row][frame];
  return { atlas: atlases[source.atlas], row: cell[0], frame: cell[1], width: cell[2], height: cell[3] };
}

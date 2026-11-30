import { weaponIds } from './loadout.ts';
import type { Weapon } from './loadout.ts';
export { weaponIds } from './loadout.ts';
export type { Weapon } from './loadout.ts';
import type { StatusKind } from './status.ts';

type Mode = 'beam' | 'ballistic' | 'medical' | 'flame' | 'orb' | 'bounce' | 'grenade' | 'trap' | 'melee';
type Element = 'physical' | 'electric' | 'fire' | 'ice' | 'healing';
type Voice = 'pulse' | 'eagle' | 'scout' | 'ak' | 'shotgun' | 'knifeSwing' | 'medicalPulse';
type WeaponSpec = {
  name: string; nameEn: string; description: readonly [string, string];
  cell: readonly [number, number]; atlas?: 'expansion'; mode: Mode; element: Element; sound: Voice; color: string;
  range: number; damage: number; impulse: number; accuracy: number; interval: number; capacity: number; magazines: number; reload: number;
  speed?: number; spread?: readonly number[]; pierce?: number; status?: StatusKind; chance?: number;
  arc?: number; lifetime?: number; pulseEvery?: number; radius?: number; maxActive?: number; arming?: number;
  spikeSpeed?: number; steering?: number; reboundCooldown?: number; allyDamage?: number; falloff?: number; allyFalloff?: number;
};

export const unarmedReach = 24;

export const weaponTable = {
  pulse: { name: '펄스 카빈', nameEn: 'Pulse Carbine', description: ['일렬로 몰려오는 적을 관통하는 전기 펄스', 'Electrical pulse for enemies lined up in a corridor'],
    cell: [0, 0], mode: 'beam', element: 'electric', sound: 'pulse', color: '#a6f5ff', range: 540, accuracy: .98, damage: 3,
    impulse: 1.8, interval: .27, capacity: 16, magazines: 4, reload: .83, pierce: 5, status: 'shock', chance: .36 },
  eagle: { name: '데저트 이글', nameEn: 'Desert Eagle', description: ['중거리에서 한 대상을 강하게 밀어내는 권총', 'Heavy handgun with strong single-target knockback'],
    cell: [0, 1], mode: 'ballistic', element: 'physical', sound: 'eagle', color: '#ffe3a8', range: 290, accuracy: .92, damage: 5,
    impulse: 6.2, interval: .34, capacity: 9, magazines: 5, reload: 1.06, speed: 880 },
  scout: { name: '정찰 권총', nameEn: 'Scout Pistol', description: ['장전이 빠르고 다루기 쉬운 근거리 권총', 'Easy-handling close-range pistol with a quick reload'],
    cell: [0, 2], mode: 'ballistic', element: 'physical', sound: 'scout', color: '#ffbf85', range: 190, accuracy: .88, damage: 2,
    impulse: 1.7, interval: .27, capacity: 10, magazines: 7, reload: .7, speed: 710 },
  ak: { name: 'AK 소총', nameEn: 'AK Rifle', description: ['중거리에서 탄막을 유지하는 연사 소총', 'Sustained midrange suppressive fire'],
    cell: [1, 0], mode: 'ballistic', element: 'physical', sound: 'ak', color: '#ffdc9b', range: 270, accuracy: .79, damage: 2,
    impulse: 2.7, interval: .11, capacity: 30, magazines: 6, reload: 1.17, speed: 910 },
  shotgun: { name: '산탄총', nameEn: 'Shotgun', description: ['가까이 붙은 적을 기절시키고 밀어내는 산탄', 'Short-range spread with stun and strong knockback'],
    cell: [1, 1], mode: 'ballistic', element: 'physical', sound: 'shotgun', color: '#ffc696', range: 145, accuracy: .67, damage: 2,
    impulse: 4.2, interval: .65, capacity: 7, magazines: 6, reload: 1.28, speed: 745, spread: [-.235, -.125, 0, .125, .235], status: 'stun', chance: .25 },
  medical: { name: '의료총', nameEn: 'Med Beam', description: ['아군 회복 및 상태이상 완화, 적 감속', 'Heals allies, shortens status effects, and slows enemies'],
    cell: [1, 0], mode: 'medical', element: 'healing', sound: 'medicalPulse', color: '#a7ffed', range: 145, accuracy: .97, damage: 0,
    impulse: 0, interval: .5, capacity: 10, magazines: 3, reload: 1.10 },
  flame: { name: '화염방사기', nameEn: 'Flamethrower', description: ['넓은 근·중거리 부채꼴 공격과 점화', 'Broad close-to-midrange flame with ignition'],
    cell: [0, 0], atlas: 'expansion', mode: 'flame', element: 'fire', sound: 'pulse', color: '#ff9a51', range: 174, accuracy: .82, damage: 1.3,
    impulse: .35, interval: .13, capacity: 32, magazines: 4, reload: 1.6, arc: .36, status: 'ignition', chance: .30 },
  sniper: { name: '저격소총', nameEn: 'Sniper Rifle', description: ['레이저 조준으로 먼 거리의 적을 관통', 'Laser sight and penetrating long-range shots'],
    cell: [0, 1], atlas: 'expansion', mode: 'beam', element: 'physical', sound: 'eagle', color: '#ffcf99', range: 835, accuracy: .996, damage: 8,
    impulse: 4.5, interval: .94, capacity: 5, magazines: 5, reload: 1.92, pierce: 7 },
  orb: { name: '프로즌 오브 스태프', nameEn: 'Frozen Orb Staff', description: ['7초 동안 움직이며 1초마다 얼음 가시를 쏘는 구체', 'A slow orb fires an ice spike every second for seven seconds'],
    cell: [0, 2], atlas: 'expansion', mode: 'orb', element: 'ice', sound: 'pulse', color: '#96e9ff', range: 180, accuracy: .98, damage: 2.5,
    impulse: 1, interval: 1.5, capacity: 4, magazines: 4, reload: 1.6, speed: 44, lifetime: 7, pulseEvery: 1, radius: 142, maxActive: 6, spikeSpeed: 275, status: 'freeze', chance: .56 },
  bounce: { name: '탱탱볼 발사기', nameEn: 'Bounce Ball Launcher', description: ['벽에 튕기고 주변 적을 쫓는 구체', 'A homing ball reflects off walls and covers narrow spaces'],
    cell: [0, 3], atlas: 'expansion', mode: 'bounce', element: 'physical', sound: 'scout', color: '#96efb9', range: 120, accuracy: .89, damage: 2.7,
    impulse: 2.7, interval: 1, capacity: 6, magazines: 4, reload: 1.4, speed: 133, lifetime: 5, maxActive: 6, steering: 3.1, reboundCooldown: .18 },
  grenade: { name: '유탄 발사기', nameEn: 'Grenade Launcher', description: ['광역 폭발과 밀어내기. 발사자와 팀원도 피격', 'Large blast and knockback, including allies and the shooter'],
    cell: [1, 0], atlas: 'expansion', mode: 'grenade', element: 'physical', sound: 'shotgun', color: '#ffc776', range: 360, accuracy: .95, damage: 10,
    impulse: 10, interval: 1, capacity: 4, magazines: 4, reload: 2.8, speed: 420, radius: 82, allyDamage: 36, falloff: .48, allyFalloff: .62 },
  frostTrap: { name: '냉기덫 발사기', nameEn: 'Frost Trap Launcher', description: ['15초 동안 매설되어 적이 오면 냉기 가시 발사', 'Buried for fifteen seconds, rises to fire at approaching enemies'],
    cell: [1, 1], atlas: 'expansion', mode: 'trap', element: 'ice', sound: 'scout', color: '#a8ddff', range: 240, accuracy: .98, damage: 1.3,
    impulse: .65, interval: .85, capacity: 6, magazines: 4, reload: 1.65, lifetime: 15, pulseEvery: .9, radius: 105, maxActive: 10, arming: .22, spikeSpeed: 275, status: 'freeze', chance: .42 },
  axe: { name: '도끼', nameEn: 'Axe', description: ['맨손 기준 두 배 사거리와 강한 넉백', 'Twice the bare-handed reach and strong knockback'],
    cell: [1, 2], atlas: 'expansion', mode: 'melee', element: 'physical', sound: 'knifeSwing', color: '#f5ddaa', range: unarmedReach * 2,
    accuracy: 1, damage: 7, impulse: 8.5, interval: .78, capacity: 0, magazines: 0, reload: 0, arc: .78 },
  saber: { name: '광선검', nameEn: 'Lightsaber', description: ['맨손 기준 세 배 사거리의 전기 근접 공격', 'Electrical melee arc with triple the bare-handed reach'],
    cell: [1, 3], atlas: 'expansion', mode: 'melee', element: 'electric', sound: 'knifeSwing', color: '#a0eaff', range: unarmedReach * 3,
    accuracy: 1, damage: 4, impulse: 3.1, interval: .64, capacity: 0, magazines: 0, reload: 0, arc: .9, status: 'shock', chance: .45 },
} as const satisfies Record<Weapon, WeaponSpec>;

export const tunableFields = {
  range: [1, 1600], damage: [0, 100], impulse: [0, 30], accuracy: [0, 1], interval: [.07, 10], capacity: [1, 120],
  magazines: [1, 30], reload: [.1, 15], speed: [1, 2000], pierce: [1, 30], chance: [0, 1], arc: [.05, 1.8],
  lifetime: [.1, 30], pulseEvery: [.1, 10], radius: [1, 350], maxActive: [1, 10], arming: [0, 4], spikeSpeed: [1, 1500], steering: [0, 15],
  reboundCooldown: [.03, 1], allyDamage: [0, 100], falloff: [0, 1], allyFalloff: [0, 1],
} as const;
export type TuningField = keyof typeof tunableFields;
export type WeaponTuning = Partial<Record<Weapon, Partial<Record<TuningField, number>>>>;
export const tuningStorageKey = 'noriverse.dev.startrail-weapons.v1';

export function readWeaponTuning(raw: unknown): WeaponTuning {
  const result: WeaponTuning = {};
  if (!raw || typeof raw !== 'object') return result;
  const saved = raw as WeaponTuning;
  for (const id of weaponIds) {
    const changes = saved[id];
    const spec: WeaponSpec = weaponTable[id];
    if (!changes || typeof changes !== 'object') continue;
    const adjusted: Partial<Record<TuningField, number>> = {};
    for (const field of Object.keys(tunableFields) as TuningField[]) {
      const [min, max] = tunableFields[field];
      const value = changes[field];
      if (typeof spec[field] !== 'number' || typeof value !== 'number' || !Number.isFinite(value) ||
          value < min || value > max || (['capacity', 'magazines', 'pierce', 'maxActive'].includes(field) && !Number.isInteger(value))) continue;
      adjusted[field] = value;
    }
    if (Object.keys(adjusted).length) result[id] = adjusted;
  }
  return result;
}

export function applyWeaponTuning(tuning: WeaponTuning = {}): Record<Weapon, WeaponSpec> {
  const specs = {} as Record<Weapon, WeaponSpec>;
  for (const id of weaponIds) specs[id] = { ...weaponTable[id], ...tuning[id] };
  return specs;
}

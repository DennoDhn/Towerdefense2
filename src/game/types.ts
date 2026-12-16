import type { EnemyDef, EnemyId, TargetMode, TowerDef, TowerId, TowerStats } from '../data/types';

export interface Enemy {
  uid: number;
  def: EnemyDef;
  type: EnemyId;
  alive: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldDelay: number;
  armor: number;
  speed: number;
  speedMult: number;
  path: number;
  d: number;
  x: number;
  y: number;
  a: number;
  offset: number;
  slow: number;
  slowT: number;
  brittle: number;
  burnDps: number;
  burnT: number;
  stunT: number;
  shredT: number;
  hitFlash: number;
  bossT: number;
  phase: number;
  anim: number;
  healT: number;
  blocked: boolean;
  /** remaining distance to exit (cached each tick) */
  remain: number;
  spawnFade: number;
  /** poison (toxic DoT) */
  toxDps: number;
  toxT: number;
  contagion: boolean;
  /** armor removed by acid */
  corrode: number;
  corrodeT: number;
  /** marked by radar: extra damage taken */
  mark: number;
  /** stealth revealed this tick */
  revealed: boolean;
  /** hit recently: cloak flickers off */
  revealT: number;
  /** burrow cycle timer; burrowed while > 0 in dig phase */
  burrowT: number;
  burrowed: boolean;
  /** boss ability timers */
  abilT: number[];
  /** charge speed boost remaining */
  chargeT: number;
  /** throttle for synergy reactions */
  reactT: number;
}

export interface Tower {
  uid: number;
  def: TowerDef;
  type: TowerId;
  pad: number;
  x: number;
  y: number;
  /** 0,1,2 = normal levels, 3 = specialised */
  level: number;
  spec: number;
  stats: TowerStats;
  angle: number;
  cooldown: number;
  target: Enemy | null;
  retarget: number;
  mode: TargetMode;
  spin: number;
  recoil: number;
  flash: number;
  firing: boolean;
  xp: number;
  rank: number;
  kills: number;
  dmgDealt: number;
  pulses: number;
  barrel: number;
  buildAnim: number;
  napalmT: number;
  /** disabled by boss attack (seconds) */
  disabled: number;
  /** aura buffs from support towers (recomputed each tick) */
  bDmg: number;
  bRate: number;
  bRange: number;
  /** fire-rate multiplier from enemy jammers */
  jam: number;
  /** laser: heat per beam and current beam targets */
  heat: number[];
  beamTargets: (Enemy | null)[];
}

export interface Drone {
  tower: Tower;
  i: number;
  x: number;
  y: number;
  a: number;
  vx: number;
  vy: number;
  target: Enemy | null;
  cd: number;
  retarget: number;
}

export interface Telegraph {
  kind: 'disable' | 'charge' | 'ward' | 'quake';
  x: number;
  y: number;
  r: number;
  t: number;
  T: number;
  boss: Enemy;
  dur: number;
  name: string;
  /** stun time collected during the warning */
  stun: number;
}

export type ProjKind = 'bullet' | 'rocket' | 'shell' | 'bomblet' | 'minirocket' | 'glob' | 'bomb';

export interface Projectile {
  kind: ProjKind;
  alive: boolean;
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  a: number;
  speed: number;
  target: Enemy | null;
  dmg: number;
  splash: number;
  tower: Tower | null;
  t: number;
  T: number;
  crit: boolean;
  air: boolean;
}

export interface Zone { x: number; y: number; r: number; dps: number; t: number; T: number; tower: Tower | null }

export interface Barricade { path: number; d: number; x: number; y: number; a: number; hp: number; maxHp: number; t: number }

export type AbilityId = 'airstrike' | 'emp' | 'barricade';

export interface PendingStrike { x: number; y: number; t: number; i: number }

export type FxEvent =
  | { t: 'shot'; tower: Tower; x: number; y: number; a: number }
  | { t: 'tracer'; x1: number; y1: number; x2: number; y2: number; heavy: boolean }
  | { t: 'hit'; x: number; y: number; kind: string }
  | { t: 'explode'; x: number; y: number; r: number; big: boolean }
  | { t: 'chain'; pts: number[]; heavy: boolean }
  | { t: 'pulse'; x: number; y: number; r: number; freeze: boolean }
  | { t: 'death'; e: Enemy }
  | { t: 'leak'; e: Enemy }
  | { t: 'gold'; x: number; y: number; n: number }
  | { t: 'dmg'; x: number; y: number; n: number; crit: boolean }
  | { t: 'build'; x: number; y: number; tower: Tower }
  | { t: 'upgrade'; x: number; y: number; tower: Tower }
  | { t: 'sell'; x: number; y: number }
  | { t: 'rank'; tower: Tower }
  | { t: 'boss'; e: Enemy }
  | { t: 'phase'; e: Enemy; text: string }
  | { t: 'shieldbreak'; e: Enemy }
  | { t: 'launch'; x: number; y: number; kind: string }
  | { t: 'wave'; n: number }
  | { t: 'waveclear'; n: number; bonus: number }
  | { t: 'ability'; id: AbilityId; x: number; y: number }
  | { t: 'newenemy'; id: EnemyId }
  | { t: 'telegraph'; tg: Telegraph }
  | { t: 'bossability'; kind: string; x: number; y: number; r: number; name: string }
  | { t: 'disabled'; tower: Tower }
  | { t: 'synergy'; x: number; y: number; name: string; color: string }
  | { t: 'burrow'; e: Enemy; down: boolean }
  | { t: 'splat'; x: number; y: number; r: number }
  | { t: 'victory' }
  | { t: 'defeat' };

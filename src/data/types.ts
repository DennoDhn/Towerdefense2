export type DmgType = 'kinetic' | 'fire' | 'explosive' | 'energy' | 'cold' | 'toxic';
export type TowerId = 'bolzer' | 'rattler' | 'frost' | 'glut' | 'donner' | 'funken' | 'moerser' | 'lanze' | 'aetzer' | 'hangar' | 'leitstand';
export type EnemyId =
  | 'krabbler' | 'flitzer' | 'panzer' | 'schwarm' | 'drohne' | 'schild' | 'brueter'
  | 'heiler' | 'glutkaefer' | 'zeppelin' | 'schleicher' | 'stoerer' | 'graeber' | 'kaefermutter'
  | 'brecher' | 'walze' | 'koloss' | 'mutter' | 'hochofen' | 'rostkoenig' | 'kesselwurm' | 'sturmfestung';
export type ThemeId = 'scrap' | 'delta' | 'frost' | 'forge' | 'citadel' | 'swamp' | 'storm';
export type TargetMode = 'first' | 'last' | 'strong' | 'close';

export interface Vec { x: number; y: number }

/** Full stat block of a tower at one level (not deltas). */
export interface TowerStats {
  dmg: number;
  /** shots (or pulses / ticks) per second */
  rate: number;
  range: number;
  splash?: number;
  chains?: number;
  chainRange?: number;
  burnDps?: number;
  burnTime?: number;
  /** cone half-angle in radians (flamethrower) */
  cone?: number;
  slow?: number;
  slowTime?: number;
  stun?: number;
  /** 0..1 – share of armor ignored */
  pierce?: number;
  crit?: number;
  critMult?: number;
  salvo?: number;
  bomblets?: number;
  minRange?: number;
  /** seconds until a spin-up weapon reaches full rate */
  spinUp?: number;
  bossMult?: number;
  /** slowed enemies take this extra damage share from every source */
  brittle?: number;
  /** hits make the target "brüchig": -50% armor, +15% damage for 2s */
  shred?: boolean;
  /** napalm ground fire dps */
  napalm?: number;
  /** every n-th pulse freezes solid */
  freezeEvery?: number;
  ignoreResist?: boolean;
  /** barrels (cosmetic alternating muzzle) */
  barrels?: number;
  /** laser: damage multiplier reached after rampTime on one target */
  ramp?: number;
  rampTime?: number;
  /** laser: number of simultaneous beams */
  beams?: number;
  /** acid: poison dps (toxic, ignores armor) */
  poisonDps?: number;
  poisonTime?: number;
  /** acid: armor removed per hit (stacks up to corrodeMax) */
  corrode?: number;
  corrodeMax?: number;
  /** acid: poison jumps to nearby enemies when the carrier dies */
  contagion?: boolean;
  /** drone station */
  drones?: number;
  droneSpeed?: number;
  bombs?: boolean;
  /** support aura for towers inside range */
  auraDmg?: number;
  auraRate?: number;
  auraRange?: number;
  /** support: enemies in range take this much extra damage */
  mark?: number;
}

export interface TowerLevel extends TowerStats { cost: number }
export interface TowerSpec extends TowerLevel { id: string; name: string; desc: string }

export type TowerKind = 'gun' | 'minigun' | 'flame' | 'rocket' | 'tesla' | 'frost' | 'mortar' | 'laser' | 'acid' | 'drone' | 'support';

export interface TowerDef {
  id: TowerId;
  name: string;
  role: string;
  desc: string;
  kind: TowerKind;
  dmgType: DmgType;
  air: boolean;
  ground: boolean;
  levels: TowerLevel[];
  specs: [TowerSpec, TowerSpec];
  unlockCost: number;
  defaultTarget: TargetMode;
}

export interface BossAbility {
  kind: 'disable' | 'charge' | 'ward' | 'quake';
  every: number;
  /** delay before the first use */
  first: number;
  radius?: number;
  dur?: number;
  /** warning time before it triggers */
  warn: number;
  name: string;
}

export interface BossPhase {
  /** hp fraction that triggers the phase */
  at: number;
  shield?: number;
  speedMult?: number;
  spawn?: { id: EnemyId; count: number };
  text?: string;
}

export interface EnemyDef {
  id: EnemyId;
  name: string;
  desc: string;
  weakness: string;
  hp: number;
  speed: number;
  armor: number;
  shield?: number;
  /** shield regen per second (starts 2.5s after last shield hit) */
  shieldRegen?: number;
  bounty: number;
  lifeDmg: number;
  flying?: boolean;
  size: number;
  resist?: Partial<Record<DmgType, number>>;
  /** fraction of max hp regenerated per second */
  regen?: number;
  healAura?: { radius: number; hps: number };
  split?: { id: EnemyId; count: number };
  /** invisible unless revealed by a Leitstand or very close to a tower */
  stealth?: boolean;
  /** jams towers within radius: fire rate x mult */
  jammer?: { radius: number; mult: number };
  /** periodically digs in: untargetable and faster */
  burrow?: { every: number; dur: number };
  boss?: {
    title: string;
    /** telegraphed special attacks */
    abilities?: BossAbility[];
    spawn?: { id: EnemyId; count: number; every: number };
    phases?: BossPhase[];
    /** multiplier on incoming stun/freeze durations */
    stunResist: number;
  };
  miniboss?: boolean;
}

export interface SpawnGroup {
  e: EnemyId;
  n: number;
  /** seconds between spawns */
  gap: number;
  /** seconds after wave start */
  at?: number;
  /** path index; -1 = alternate between paths */
  path?: number;
}

export interface WaveDef {
  groups: SpawnGroup[];
}

export interface Decor { kind: string; x: number; y: number; s: number; r: number }

export interface MapDef {
  id: string;
  name: string;
  subtitle: string;
  theme: ThemeId;
  paths: Vec[][];
  pads: Vec[];
  waves: WaveDef[];
  startGold: number;
  hpMult: number;
  /** cog reward tier */
  tier: number;
  music: { root: number; tempo: number };
  /** hand placed set pieces (rivers, ruins…) handled by renderer */
  features?: string[];
}

export interface Modifiers {
  hpMult: number;
  speedMult: number;
  bountyMult: number;
  startGoldMult: number;
  armorAdd: number;
  livesMult: number;
  shieldMult: number;
  bannedTowers: TowerId[];
  /** tower cost multiplier */
  costMult: number;
  noSell: boolean;
  /** extra hp (hpMult above 1) ramps in over this many waves – a fair start on hard modes */
  hpRamp?: number;
  label: string[];
}

export const NO_MODS: Modifiers = {
  hpMult: 1, speedMult: 1, bountyMult: 1, startGoldMult: 1, armorAdd: 0, livesMult: 1,
  shieldMult: 1, bannedTowers: [], costMult: 1, noSell: false, label: [],
};

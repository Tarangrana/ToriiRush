// Shared types for levels and the simulation. Pure data: no rendering, no DOM.

export type Theme = 'spring' | 'summer' | 'autumn' | 'dusk' | 'night' | 'winter' | 'bamboo';
export const THEMES: readonly Theme[] = ['spring', 'summer', 'autumn', 'dusk', 'night', 'winter', 'bamboo'];

export type GateOp = 'mul' | 'add' | 'sub' | 'elem';

/** Elements a seal gate can give ninjas. Units carry them as a bitmask. */
export const Elem = { Fire: 1, Ice: 2, Wind: 4, Thunder: 8 } as const;
export type ElementName = 'fire' | 'ice' | 'wind' | 'thunder';
export const ELEM_BY_NAME: Record<ElementName, number> = { fire: Elem.Fire, ice: Elem.Ice, wind: Elem.Wind, thunder: Elem.Thunder };

export interface MoveDef {
  /** Distance either side of x that the thing slides. */
  range: number;
  /** Radians per second of the slide cycle. */
  speed: number;
  /** Starting phase in radians. */
  phase: number;
}

export interface GateDef {
  /** Center x (field is −4.5..4.5). */
  x: number;
  /** Distance from the stage start. */
  z: number;
  /** Opening width. */
  w: number;
  op: GateOp;
  v: number;
  /** Seal gates (op 'elem'): the element they give. */
  elem?: ElementName;
  move?: MoveDef;
}

export type ObstacleDef =
  | { type: 'spinner'; x: number; z: number; len: number; speed: number }
  | { type: 'saw'; x: number; z: number; radius: number; move: MoveDef }
  | { type: 'wall'; x: number; z: number; w: number; d: number };

/** Enemy kinds a level can ask for by name. */
export type EnemyName = 'oni' | 'brute' | 'runner' | 'shield' | 'archer' | 'bomber';

/** Relative weights for which enemy a spawn produces. Missing names count as 0. */
export type EnemyMix = Partial<Record<Exclude<EnemyName, 'brute'>, number>>;

export interface WaveDef {
  /** Seconds after the stage starts. */
  t: number;
  count: number;
  kind: EnemyName;
}

/** A rival clan with its own launcher on the fortress wall, steered by an AI. */
export interface RivalDef {
  /** Shots per second. */
  fireRate: number;
  /** 0..1: how well it aims and how quickly it reacts. */
  skill: number;
  /** Shots between warlords (the rival's giant). */
  meterMax: number;
  warlordHp: number;
  /** What it fires. Default: all oni. */
  mix?: EnemyMix;
  /** Its troops run this much faster than normal (they charge from the wall). Default 1. */
  speedMult?: number;
}

export interface EnemyDef {
  /** Seconds between trickle spawns. 0 disables the trickle. */
  interval: number;
  /** Oni per trickle spawn. */
  batch: number;
  /** Seconds before anything spawns. */
  startDelay: number;
  /** A brute every N seconds, if set. */
  bruteEvery?: number;
  waves: WaveDef[];
  /** Boss fortresses send a rush of this many oni at 75/50/25% HP. */
  rush?: number;
  /** Brute HP for this stage (default from config). Later levels toughen them up. */
  bruteHp?: number;
  /** What the trickle spawns. Default: all oni. */
  mix?: EnemyMix;
}

export type BossKind = 'giant' | 'dragon' | 'lord';

export interface FortressDef {
  hp: number;
  width: number;
  kind: 'gatehouse' | 'castle';
  /** A boss guards this stage and fights back with telegraphed attacks. */
  boss?: BossKind;
}

export type ShrineKind = 'drum' | 'lantern' | 'sage' | 'mirror';

/** A shrine on the road: units standing in it push its capture meter. */
export interface ShrineDef {
  x: number;
  z: number;
  kind: ShrineKind;
}

export interface StageDef {
  /** Distance from launcher to the fortress front. */
  length: number;
  shrines?: ShrineDef[];
  fortress: FortressDef;
  gates: GateDef[];
  obstacles: ObstacleDef[];
  enemies: EnemyDef;
  /** A rival launcher fires back from this stage's fortress, and its gates work both ways. */
  rival?: RivalDef;
}

export interface LevelDef {
  id: number;
  name: string;
  theme: Theme;
  boss?: boolean;
  /** 'duel' levels come from the Rival Duel menu, not the campaign. */
  mode?: 'campaign' | 'duel' | 'pilgrimage' | 'daily';
  /** Fixed enemy pressure; by default it follows the mode and level (see DIFFICULTY). */
  pressure?: number;
  /** Hearts on the player's line (default 3). */
  hearts?: number;
  stages: StageDef[];
}

// ---------------------------------------------------------------------------
// Runtime

export const Kind = {
  Ninja: 0,
  Grandmaster: 1,
  Oni: 2,
  Brute: 3,
  /** Kitsune: fast fox spirit that dashes for your line. */
  Runner: 4,
  /** Oni with a big shield: takes 4 hits. */
  Shield: 5,
  /** Tengu: stops at range and shoots arrows at your crowd. */
  Archer: 6,
  /** Tanuki carrying a bomb: blows up nearby ninjas when it dies. */
  Bomber: 7,
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
export const ALL_KINDS: readonly Kind[] = [0, 1, 2, 3, 4, 5, 6, 7];

export const KIND_BY_NAME: Record<EnemyName, Kind> = {
  oni: Kind.Oni,
  brute: Kind.Brute,
  runner: Kind.Runner,
  shield: Kind.Shield,
  archer: Kind.Archer,
  bomber: Kind.Bomber,
};

export const Team = { Player: 0, Enemy: 1 } as const;
export type Team = (typeof Team)[keyof typeof Team];

export interface Unit {
  id: number;
  kind: Kind;
  team: Team;
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  /** Bit i set = this unit already used gate i. */
  gates: number;
  alive: boolean;
  age: number;
  /** Seconds left of hit flash / damage cooldown. */
  hitTimer: number;
  /** Per-kind scratch value. Archers: the z where they stop to shoot. */
  aux: number;
  /** Per-kind cooldown. Archers: seconds until the next arrow. */
  cd: number;
  /** Elements carried (Elem bitmask). */
  elem: number;
  /** Seconds left frozen (enemies hit by ice). */
  frozen: number;
}

/** An ink stroke painted on the road: ninjas that touch it follow it to its end. */
export interface Stroke {
  id: number;
  /** Points along the stroke: x0, z0, x1, z1, ... (absolute z). */
  pts: number[];
  /** Seconds left before it fades. */
  life: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Arrow {
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  alive: boolean;
}

export interface GateState {
  index: number;
  def: GateDef;
  /** Current center x (moves if the gate slides). */
  x: number;
  /** Absolute z. */
  z: number;
  w: number;
  op: GateOp;
  v: number;
  /** For +N and −N gates: ninjas left to hand out or to swallow before the gate is spent. */
  remaining: number;
  broken: boolean;
  /** Seconds left of the "just used" flash. */
  flash: number;
  stage: number;
  /** Rival stages: the gate also works on enemies walking the other way. */
  twoWay: boolean;
  /** Seal gates: the element bit they give (0 for other gates). */
  elem: number;
  /** Centre the gate slides around (the Castle Lord can move it). */
  baseX: number;
  /** Current slide phase in radians (advances with the world's mover speed). */
  phase: number;
}

export type ObstacleState =
  | { type: 'spinner'; stage: number; x: number; z: number; len: number; speed: number; angle: number }
  | { type: 'saw'; stage: number; x: number; z: number; x0: number; radius: number; move: MoveDef }
  | { type: 'wall'; stage: number; x: number; z: number; w: number; d: number };

export interface FortressState {
  stage: number;
  x: number;
  /** Absolute z of the front face. */
  z: number;
  width: number;
  depth: number;
  hp: number;
  maxHp: number;
  kind: 'gatehouse' | 'castle';
  alive: boolean;
  /** Seconds left of hit shake. */
  shake: number;
  /** HP fractions still to trigger a boss rush. */
  rushAt: number[];
  /** Set once the fortress drops to 25% HP and makes its last stand. */
  lastStand: boolean;
  boss?: BossKind;
}

/** A boss attack on the road: marked during `warn`, then dangerous during `active`. */
export interface Hazard {
  id: number;
  kind: 'slam' | 'sweep' | 'wall' | 'shuffle';
  x0: number;
  x1: number;
  /** Absolute z range. */
  z0: number;
  z1: number;
  warn: number;
  active: number;
  /** Total active time (for sweeps: how long the fire takes to cross). */
  dur: number;
  /** Sweep: +1 left to right, −1 right to left. */
  dir: number;
  /** Sweep: current x of the fire column. */
  colX: number;
  struck: boolean;
}

export interface BossState {
  kind: BossKind;
  /** Seconds until the next attack. */
  next: number;
  phase2: boolean;
  count: number;
}

export interface ShrineState {
  index: number;
  kind: ShrineKind;
  stage: number;
  x: number;
  /** Absolute z. */
  z: number;
  /** −1 (enemy owns it) .. +1 (player owns it). */
  progress: number;
  /** 0 = player took it, 1 = enemy took it, −1 = still open. */
  owner: number;
}

/** Run modifiers (Pilgrimage blessings). All default to "no effect". */
export interface Mods {
  /** Extra clones per ninja at ×N gates. */
  mulBonus: number;
  /** Chance a fallen ninja rises again as a ghost. */
  ghostChance: number;
  /** Ninja speed multiplier. */
  speedMult: number;
  /** Elements every launched ninja starts with (Elem bitmask). */
  startElem: number;
  /** Added to the twin-shot chance. */
  twinBonus: number;
  /** Grandmaster comes at least this often (0 = no change). */
  meterCap: number;
  extraHearts: number;
  /** Shrine capture speed multiplier for the player. */
  shrineRate: number;
  /** Tanuki blasts hurt nothing. */
  bombWard: boolean;
  /** Ink refill speed multiplier. */
  inkRegen: number;
}

export const NO_MODS: Mods = {
  mulBonus: 0,
  ghostChance: 0,
  speedMult: 1,
  startElem: 0,
  twinBonus: 0,
  meterCap: 0,
  extraHearts: 0,
  shrineRate: 1,
  bombWard: false,
  inkRegen: 1,
};

export type DeathCause = 'combat' | 'fortress' | 'gate' | 'obstacle' | 'breach' | 'clear' | 'arrow' | 'blast' | 'boss';

export type SimEvent =
  | { t: 'fire'; x: number; z: number; twin: boolean }
  | { t: 'grandmaster'; x: number; z: number }
  | { t: 'death'; x: number; z: number; kind: Kind; cause: DeathCause }
  | { t: 'gate'; gate: number; x: number; z: number; added: number; op: GateOp; v: number; team: Team }
  | { t: 'curse'; gate: number; x: number; z: number; team: Team }
  | { t: 'gateSpent'; gate: number; x: number; z: number; op: GateOp }
  | { t: 'fortressHit'; stage: number; dmg: number; x: number; z: number }
  | { t: 'fortressDestroyed'; stage: number; x: number; z: number }
  | { t: 'breach'; x: number; z: number; dmg: number; hearts: number }
  | { t: 'rush'; stage: number }
  | { t: 'lastStand'; stage: number }
  | { t: 'shrine'; index: number; team: Team; kind: ShrineKind; x: number; z: number }
  | { t: 'ghost'; x: number; z: number }
  | { t: 'stroke'; id: number; cost: number }
  | { t: 'bossWarn'; kind: Hazard['kind']; x: number; z: number }
  | { t: 'bossStrike'; kind: Hazard['kind']; x: number; z: number; killed: number }
  | { t: 'bossPhase'; stage: number; kind: BossKind }
  | { t: 'stun'; x: number }
  | { t: 'element'; gate: number; x: number; z: number; elem: number }
  | { t: 'splash'; x: number; z: number; r: number }
  | { t: 'freeze'; x: number; z: number }
  | { t: 'chain'; pts: number[]; frost: boolean }
  | { t: 'stageStart'; stage: number }
  | { t: 'arrow'; x: number; z: number }
  | { t: 'blast'; x: number; z: number; killed: number }
  | { t: 'rivalFire'; x: number; z: number; kind: Kind }
  | { t: 'warlord'; x: number; z: number }
  | { t: 'won' }
  | { t: 'lost' };

/** Effects of upgrades that the simulation needs to know about. */
export interface Loadout {
  fireRate: number;
  twinChance: number;
  grandmasterHp: number;
  meterMax: number;
}

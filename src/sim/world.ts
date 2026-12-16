import { Rng } from '../core/rng';
import { BASE_LOADOUT, DT, FIELD, RULES, STATS, pressureFor } from './config';
import { RivalBrain } from './rival';
import { SpatialHash } from './spatialHash';
import {
  ELEM_BY_NAME,
  Elem,
  KIND_BY_NAME,
  Kind,
  Team,
  type Arrow,
  type DeathCause,
  type EnemyMix,
  type BossState,
  type FortressState,
  type GateState,
  type Hazard,
  type LevelDef,
  type Loadout,
  type Mods,
  type ShrineState,
  type Stroke,
  NO_MODS,
  type ObstacleState,
  type SimEvent,
  type StageDef,
  type Unit,
} from './types';

export type WorldState = 'playing' | 'advancing' | 'won' | 'lost';

export interface WorldOptions {
  seed?: number;
  loadout?: Partial<Loadout>;
  /** Soft cap on live player units; gates stop cloning past it. */
  playerCap?: number;
  /** Run modifiers (Pilgrimage blessings). */
  mods?: Partial<Mods>;
  /** Start with this many hearts instead of full (Pilgrimage carries hearts over). */
  startHearts?: number;
  /** Override the level's enemy pressure (tests and balance tools). */
  pressure?: number;
}

export interface WorldStats {
  fired: number;
  clones: number;
  oniKills: number;
  bruteKills: number;
  peakCrowd: number;
  fortressDamage: number;
  grandmasters: number;
  heartsLost: number;
  /** Runners, shield oni, archers and bombers defeated. */
  eliteKills: number;
  /** Ninjas lost to arrows and bomb blasts. */
  ambushed: number;
}

const MAX_GATES = 31;
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

/**
 * The whole game state and rules. Deterministic for a given seed and input sequence.
 * Knows nothing about rendering: the game layer reads `units`, `gates`, etc. and drains `events`.
 */
export class World {
  readonly level: LevelDef;
  readonly rng: Rng;
  readonly loadout: Loadout;
  readonly mods: Mods;
  playerCap: number;

  time = 0;
  stageTime = 0;
  stage = 0;
  state: WorldState = 'playing';

  readonly units: Unit[] = [];
  readonly gates: GateState[] = [];
  readonly obstacles: ObstacleState[] = [];
  readonly fortresses: FortressState[] = [];
  readonly shrines: ShrineState[] = [];
  /** Boss attacks on the road (warning markers and active strikes). */
  readonly hazards: Hazard[] = [];
  /** The current stage's boss, if any. */
  boss: BossState | null = null;
  /** Seconds the launcher can't fire (hit by a boss slam). */
  stun = 0;
  /** Ink for brush strokes, and the strokes currently on the road. */
  ink = RULES.inkMax;
  readonly strokes: Stroke[] = [];
  private strokeId = 1;
  private hazardId = 1;
  /** Timed and counted boosts from shrines (player and rival). */
  readonly boosts = { rate: 0, twins: 0, rivalRate: 0, rivalTwins: 0 };
  /** Absolute z where each stage's launcher sits. */
  readonly stageStarts: number[] = [];
  readonly totalLength: number;

  readonly launcher = { x: 0, z: 0, targetX: 0, firing: false, cooldown: 0, recoil: 0 };
  /** The rival clan's launcher on the current fortress wall (rival stages only). */
  readonly rival = { active: false, x: 0, z: 0, targetX: 0, firing: false, cooldown: 0, recoil: 0, meter: 0, maxX: 0 };
  /** Arrows in flight (tengu archers). */
  readonly arrows: Arrow[] = [];
  meter = 0;
  /** Sliding gates speed multiplier (rises during a last stand). */
  moverMult = 1;
  /** Seconds since the current fortress was last hit (anti-stalemate). */
  private sinceHit = 0;
  /** Seconds left in the fortress's last stand. */
  private lastStandT = 0;
  /** Trickle interval multiplier (falls during a last stand). */
  trickleMult = 1;
  /** Enemy pressure for this level (see DIFFICULTY). */
  readonly pressure: number;
  readonly maxHearts: number;
  hearts: number;
  playerCount = 0;
  enemyCount = 0;
  readonly stats: WorldStats = {
    fired: 0,
    clones: 0,
    oniKills: 0,
    bruteKills: 0,
    peakCrowd: 0,
    fortressDamage: 0,
    grandmasters: 0,
    heartsLost: 0,
    eliteKills: 0,
    ambushed: 0,
  };
  /** Things that happened since the last drain. The game layer reads and clears this. */
  readonly events: SimEvent[] = [];

  private readonly pool: Unit[] = [];
  private nextId = 1;
  private readonly advance = { from: 0, to: 0, t: 0 };
  private spawn = { trickle: 0, brute: 0, waves: [] as boolean[] };
  private readonly hashPlayer: SpatialHash;
  private readonly hashEnemy: SpatialHash;
  private readonly buf = new Int32Array(1024);
  /** Second query buffer for effects that run inside a loop already using `buf`. */
  private readonly buf2 = new Int32Array(512);
  private brain: RivalBrain | null = null;
  private readonly blasts: { x: number; z: number }[] = [];

  constructor(level: LevelDef, opts: WorldOptions = {}) {
    this.level = level;
    this.pressure = opts.pressure ?? pressureFor(level);
    this.rng = new Rng(opts.seed ?? level.id * 7919 + 17);
    this.loadout = { ...BASE_LOADOUT, ...opts.loadout };
    this.playerCap = opts.playerCap ?? RULES.playerCap;
    this.mods = { ...NO_MODS, ...opts.mods };
    this.maxHearts = (level.hearts ?? RULES.hearts) + this.mods.extraHearts;
    this.hearts = Math.max(1, Math.min(this.maxHearts, opts.startHearts ?? this.maxHearts));

    let z = 0;
    level.stages.forEach((s, i) => {
      this.stageStarts.push(z);
      for (const g of s.gates) {
        this.gates.push({
          index: this.gates.length,
          def: g,
          x: g.x,
          z: z + g.z,
          w: g.w,
          op: g.op,
          v: g.v,
          remaining: g.op === 'mul' || g.op === 'elem' ? 0 : g.v,
          elem: g.op === 'elem' && g.elem ? ELEM_BY_NAME[g.elem] : 0,
          broken: false,
          flash: 0,
          stage: i,
          twoWay: !!s.rival,
          baseX: g.x,
          phase: g.move?.phase ?? 0,
        });
      }
      for (const sh of s.shrines ?? []) {
        this.shrines.push({ index: this.shrines.length, kind: sh.kind, stage: i, x: sh.x, z: z + sh.z, progress: 0, owner: -1 });
      }
      for (const o of s.obstacles) {
        if (o.type === 'spinner') this.obstacles.push({ ...o, stage: i, z: z + o.z, angle: 0 });
        else if (o.type === 'saw') this.obstacles.push({ ...o, stage: i, z: z + o.z, x0: o.x });
        else this.obstacles.push({ ...o, stage: i, z: z + o.z });
      }
      this.fortresses.push({
        stage: i,
        x: 0,
        z: z + s.length,
        width: s.fortress.width,
        depth: FIELD.fortressDepth,
        hp: s.fortress.hp,
        maxHp: s.fortress.hp,
        kind: s.fortress.kind,
        alive: true,
        shake: 0,
        rushAt: s.enemies.rush ? [0.75, 0.5, 0.25] : [],
        lastStand: false,
        boss: s.fortress.boss,
      });
      z += s.length + FIELD.fortressDepth + FIELD.stageGap;
    });
    if (this.gates.length > MAX_GATES) throw new Error(`Level ${level.id} has more than ${MAX_GATES} gates`);
    this.totalLength = z;

    const hw = FIELD.halfWidth + 1;
    this.hashPlayer = new SpatialHash(1.25, -hw, hw, -4, z + 4);
    this.hashEnemy = new SpatialHash(1.25, -hw, hw, -4, z + 4);
    this.resetSpawner();
    this.updateMovers();
  }

  get stageDef() {
    return this.level.stages[this.stage];
  }

  get fortress(): FortressState {
    return this.fortresses[this.stage];
  }

  /** Shots per Grandmaster (upgrades, capped by the Grand Focus blessing). */
  get meterMax(): number {
    return this.mods.meterCap > 0 ? Math.min(this.loadout.meterMax, this.mods.meterCap) : this.loadout.meterMax;
  }

  get lineZ(): number {
    return this.launcher.z + FIELD.lineOffset;
  }

  /** Feed player input. `targetX` is where the launcher should slide to. */
  setInput(targetX: number, firing: boolean): void {
    const max = FIELD.halfWidth - FIELD.launcherMargin;
    // Inputs are quantized so a recording (which stores them rounded) replays exactly.
    this.launcher.targetX = Math.round(clamp(targetX, -max, max) * 1000) / 1000;
    this.launcher.firing = firing;
  }

  /**
   * Paint an ink stroke along sim points [x0, z0, x1, z1, ...]. Costs ink by length; a stroke
   * longer than the ink allows is cut short. Returns the stroke, or null if nothing was painted.
   */
  paint(raw: number[]): Stroke | null {
    if (this.state !== 'playing' || raw.length < 4) return null;
    const points = raw.map((v) => Math.round(v * 100) / 100);
    const maxX = FIELD.halfWidth - 0.2;
    const minZ = this.launcher.z + 1;
    const maxZ = this.fortress.z - 0.5;
    // Resample to ~0.5 spacing within the road, stopping when the ink runs out.
    const pts: number[] = [];
    let len = 0;
    let budget = this.ink / RULES.inkCost;
    let px = clamp(points[0], -maxX, maxX);
    let pz = clamp(points[1], minZ, maxZ);
    pts.push(px, pz);
    for (let i = 2; i + 1 < points.length && budget > 0; i += 2) {
      const x = clamp(points[i], -maxX, maxX);
      const z = clamp(points[i + 1], minZ, maxZ);
      let d = Math.hypot(x - px, z - pz);
      if (d < 0.5) continue;
      if (d > budget) {
        const k = budget / d;
        pts.push(px + (x - px) * k, pz + (z - pz) * k);
        len += budget;
        budget = 0;
        break;
      }
      d = Math.min(d, budget);
      len += d;
      budget -= d;
      pts.push(x, z);
      px = x;
      pz = z;
    }
    if (len < 1 || pts.length < 4) return null;
    const cost = len * RULES.inkCost;
    this.ink -= cost;
    let mnx = Infinity;
    let mxx = -Infinity;
    let mnz = Infinity;
    let mxz = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      mnx = Math.min(mnx, pts[i]);
      mxx = Math.max(mxx, pts[i]);
      mnz = Math.min(mnz, pts[i + 1]);
      mxz = Math.max(mxz, pts[i + 1]);
    }
    const r = RULES.strokeRadius;
    const stroke: Stroke = { id: this.strokeId++, pts, life: RULES.strokeLife, minX: mnx - r, maxX: mxx + r, minZ: mnz - r, maxZ: mxz + r };
    this.strokes.push(stroke);
    if (this.strokes.length > RULES.maxStrokes) this.strokes.shift();
    this.events.push({ t: 'stroke', id: stroke.id, cost });
    return stroke;
  }

  /** If `u` is on an ink stroke, the direction to follow it (tangent plus a pull onto the line). */
  private followInk(u: Unit): { dx: number; dz: number } | null {
    const r2 = RULES.strokeRadius * RULES.strokeRadius;
    let best = r2;
    let out: { dx: number; dz: number } | null = null;
    for (const s of this.strokes) {
      if (u.x < s.minX || u.x > s.maxX || u.z < s.minZ || u.z > s.maxZ) continue;
      const p = s.pts;
      const last = p.length - 4;
      for (let i = 0; i <= last; i += 2) {
        const ax = p[i];
        const az = p[i + 1];
        const sx = p[i + 2] - ax;
        const sz = p[i + 3] - az;
        const l2 = sx * sx + sz * sz || 1;
        let t = ((u.x - ax) * sx + (u.z - az) * sz) / l2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const cx = ax + sx * t;
        const cz = az + sz * t;
        const d = (u.x - cx) * (u.x - cx) + (u.z - cz) * (u.z - cz);
        if (d >= best) continue;
        // Reached the end of the stroke: let go.
        if (i === last && t > 0.95) continue;
        best = d;
        const l = Math.sqrt(l2);
        out = { dx: sx / l + (cx - u.x) * 1.5, dz: sz / l + (cz - u.z) * 1.5 };
      }
    }
    return out;
  }

  /** Advance the simulation by one fixed step. */
  step(dt = DT): void {
    this.time += dt;
    this.updateMovers(dt);
    for (const g of this.gates) if (g.flash > 0) g.flash -= dt;
    for (const f of this.fortresses) if (f.shake > 0) f.shake -= dt;

    if (this.state === 'won' || this.state === 'lost') {
      this.settle(dt);
      return;
    }

    this.stageTime += dt;
    this.ink = Math.min(RULES.inkMax, this.ink + RULES.inkRegen * this.mods.inkRegen * dt);
    if (this.strokes.length > 0) {
      for (const s of this.strokes) s.life -= dt;
      for (let i = this.strokes.length - 1; i >= 0; i--) if (this.strokes[i].life <= 0) this.strokes.splice(i, 1);
    }
    const b = this.boosts;
    if (b.rate > 0) b.rate -= dt;
    if (b.rivalRate > 0) b.rivalRate -= dt;
    if (this.state === 'advancing') this.updateAdvance(dt);
    this.updateLauncher(dt);
    if (this.state === 'playing') {
      this.updateSpawner(dt);
      this.updateRival(dt);
      if (this.boss) this.updateBoss(dt);
    }

    this.hashPlayer.build(this.units, Team.Player);
    this.hashEnemy.build(this.units, Team.Enemy);
    this.moveUnits(dt);
    this.updateArchers(dt);
    if (this.hazards.length > 0) this.updateHazards(dt);

    this.hashPlayer.build(this.units, Team.Player);
    this.hashEnemy.build(this.units, Team.Enemy);
    this.updateArrows(dt);
    if (this.shrines.length > 0) this.updateShrines(dt);
    this.combat();
    this.processBlasts();
    this.separate(this.hashPlayer, Team.Player);
    this.separate(this.hashEnemy, Team.Enemy);
    this.compact();

    if (this.playerCount > this.stats.peakCrowd) this.stats.peakCrowd = this.playerCount;
  }

  // -------------------------------------------------------------------------
  // Launcher

  private updateLauncher(dt: number): void {
    const L = this.launcher;
    const step = FIELD.launcherSpeed * dt;
    L.x += clamp(L.targetX - L.x, -step, step);
    if (L.recoil > 0) L.recoil = Math.max(0, L.recoil - dt * 7);

    if (this.stun > 0) this.stun -= dt;
    if (this.state === 'playing' && L.firing && this.stun <= 0) {
      L.cooldown -= dt;
      let guard = 0;
      const rate = this.loadout.fireRate * (this.boosts.rate > 0 ? RULES.drumMult : 1);
      while (L.cooldown <= 0 && guard++ < 4) {
        this.launch();
        L.cooldown += 1 / rate;
      }
    } else if (L.cooldown > 0) {
      L.cooldown = Math.max(0, L.cooldown - dt);
    }
  }

  private launch(): void {
    const L = this.launcher;
    const z = L.z + FIELD.muzzleOffset;
    this.meter += 1;
    this.stats.fired++;
    L.recoil = 1;

    if (this.meter >= this.meterMax) {
      this.meter = 0;
      const gm = this.spawnUnit(Kind.Grandmaster, L.x, z, 0, STATS[Kind.Grandmaster].speed, 0);
      gm.hp = gm.maxHp = this.loadout.grandmasterHp;
      gm.elem = this.mods.startElem;
      this.stats.grandmasters++;
      this.events.push({ t: 'grandmaster', x: L.x, z });
      return;
    }

    const hardCap = Math.round(this.playerCap * 1.15);
    if (this.playerCount >= hardCap) return;
    const elem = this.mods.startElem;
    const speed = this.ninjaSpeed(elem);
    const first = this.spawnUnit(Kind.Ninja, L.x + this.rng.range(-0.12, 0.12), z, 0, speed, 0);
    first.elem = elem;
    first.speed = speed;
    const chance = this.loadout.twinChance + this.mods.twinBonus;
    let twin = chance > 0 && this.rng.chance(chance);
    if (this.boosts.twins > 0) {
      this.boosts.twins--;
      twin = true;
    }
    if (twin) {
      const side = this.rng.chance(0.5) ? 1 : -1;
      const max = FIELD.halfWidth - 0.3;
      const second = this.spawnUnit(Kind.Ninja, clamp(L.x + side * 0.38, -max, max), z - 0.1, 0, speed, 0);
      second.elem = elem;
      second.speed = speed;
    }
    this.events.push({ t: 'fire', x: L.x, z, twin });
  }

  // -------------------------------------------------------------------------
  // Stages

  private updateAdvance(dt: number): void {
    const a = this.advance;
    a.t += dt;
    const p = Math.min(1, a.t / RULES.advanceTime);
    const e = p * p * (3 - 2 * p);
    this.launcher.z = a.from + (a.to - a.from) * e;
    if (p >= 1) {
      this.state = 'playing';
      this.stageTime = 0;
      this.resetSpawner();
      this.events.push({ t: 'stageStart', stage: this.stage });
    }
  }

  private resetSpawner(): void {
    const e = this.stageDef.enemies;
    this.sinceHit = 0;
    this.lastStandT = 0;
    this.spawn = {
      trickle: e.interval * 0.5,
      brute: e.bruteEvery ?? 0,
      waves: e.waves.map(() => false),
    };
    const f0 = this.fortress;
    this.boss = f0.boss ? { kind: f0.boss, next: 3.5, phase2: false, count: 0 } : null;
    this.hazards.length = 0;
    const def = this.stageDef.rival;
    const R = this.rival;
    R.active = !!def;
    this.brain = def ? new RivalBrain(def, this.level.id * 31 + this.stage) : null;
    if (def) {
      const f = this.fortress;
      R.z = f.z;
      R.x = R.targetX = 0;
      R.cooldown = 0;
      R.meter = 0;
      R.recoil = 0;
      R.maxX = Math.min(FIELD.halfWidth - 0.5, f.width / 2 + 0.5);
    }
  }

  /** Pick an enemy kind from a mix (weights). No mix means oni. */
  private pickKind(mix: EnemyMix | undefined): Kind {
    if (!mix) return Kind.Oni;
    let total = 0;
    for (const w of Object.values(mix)) total += w ?? 0;
    if (total <= 0) return Kind.Oni;
    let r = this.rng.next() * total;
    for (const [name, w] of Object.entries(mix)) {
      r -= w ?? 0;
      if (r < 0) return KIND_BY_NAME[name as keyof EnemyMix];
    }
    return Kind.Oni;
  }

  // -------------------------------------------------------------------------
  // Rival clan launcher

  private updateRival(dt: number): void {
    const R = this.rival;
    const def = this.stageDef.rival;
    if (!R.active || !def || !this.brain) return;
    if (R.recoil > 0) R.recoil = Math.max(0, R.recoil - dt * 7);
    // The rival opens fire almost at once: it has to win the race for the gates.
    if (this.stageTime < Math.min(0.5, this.stageDef.enemies.startDelay)) return;
    const input = this.brain.decide(this);
    R.targetX = clamp(input.x, -R.maxX, R.maxX);
    R.firing = input.firing;
    const step = FIELD.launcherSpeed * RULES.rivalSlide * dt;
    R.x += clamp(R.targetX - R.x, -step, step);
    if (R.firing) {
      R.cooldown -= dt;
      let guard = 0;
      const rate = def.fireRate * (this.boosts.rivalRate > 0 ? RULES.drumMult : 1);
      while (R.cooldown <= 0 && guard++ < 4) {
        this.launchRival(def);
        if (this.boosts.rivalTwins > 0) {
          this.boosts.rivalTwins--;
          R.meter -= 1;
          this.launchRival(def);
        }
        R.cooldown += this.stallEase / rate;
      }
    } else if (R.cooldown > 0) {
      R.cooldown = Math.max(0, R.cooldown - dt);
    }
  }

  private launchRival(def: NonNullable<StageDef['rival']>): void {
    const R = this.rival;
    if (this.enemyCount >= RULES.enemyCap) return;
    const z = R.z - 1.1;
    R.meter += 1;
    R.recoil = 1;
    const boost = def.speedMult ?? 1;
    if (R.meter >= def.meterMax) {
      R.meter = 0;
      const u = this.spawnUnit(Kind.Brute, R.x, z, 0, -STATS[Kind.Brute].speed * boost, 0);
      u.hp = u.maxHp = def.warlordHp;
      u.speed *= boost;
      this.events.push({ t: 'warlord', x: R.x, z });
      return;
    }
    const kind = this.pickKind(def.mix);
    const u = this.spawnUnit(kind, R.x + this.rng.range(-0.12, 0.12), z, 0, -STATS[kind].speed * boost, 0);
    u.speed *= boost;
    this.events.push({ t: 'rivalFire', x: R.x, z, kind });
  }

  private updateSpawner(dt: number): void {
    const e = this.stageDef.enemies;
    const t = this.stageTime;
    if (t < e.startDelay) return;
    const sp = this.spawn;
    this.sinceHit += dt;
    if (this.lastStandT > 0) {
      this.lastStandT -= dt;
      if (this.lastStandT <= 0) {
        this.trickleMult = 1;
        this.moverMult = 1;
      }
    }
    if (e.interval > 0) {
      sp.trickle -= dt;
      while (sp.trickle <= 0) {
        for (let i = 0; i < e.batch; i++) this.spawnEnemy(this.pickKind(e.mix), 0.6);
        sp.trickle += (e.interval * this.trickleMult * this.stallEase) / this.pressure;
      }
    }
    if (e.bruteEvery) {
      sp.brute -= dt;
      if (sp.brute <= 0) {
        this.spawnEnemy(Kind.Brute, 0.4);
        sp.brute += e.bruteEvery / this.pressure;
      }
    }
    for (let i = 0; i < e.waves.length; i++) {
      const w = e.waves[i];
      if (sp.waves[i] || t < w.t) continue;
      sp.waves[i] = true;
      const kind = KIND_BY_NAME[w.kind] ?? Kind.Oni;
      const count = Math.round(w.count * this.pressure);
      for (let k = 0; k < count; k++) this.spawnEnemy(kind, 2.2);
    }
  }

  /** Spawn-interval stretch once the fortress has gone untouched for a while (1 = none). */
  private get stallEase(): number {
    return 1 + Math.max(0, this.sinceHit - RULES.stallGrace) * RULES.stallEase;
  }

  private spawnEnemy(kind: Kind, depth: number): void {
    if (this.enemyCount >= RULES.enemyCap) return;
    const f = this.fortress;
    const half = f.width / 2 - 0.35;
    const x = f.x + this.rng.range(-half, half);
    const z = f.z - 0.35 - this.rng.range(0, depth);
    const u = this.spawnUnit(kind, x, z, 0, -STATS[kind].speed, 0);
    const bruteHp = this.stageDef.enemies.bruteHp;
    if (kind === Kind.Brute && bruteHp) u.hp = u.maxHp = bruteHp;
  }

  private hitFortress(u: Unit, f: FortressState): void {
    const dmg = (u.kind === Kind.Grandmaster ? u.hp * RULES.grandmasterFortressMult : u.hp) + (u.elem ? 1 : 0);
    const real = Math.min(dmg, f.hp);
    f.hp -= real;
    this.sinceHit = 0;
    f.shake = 0.2;
    this.stats.fortressDamage += real;
    this.kill(u, 'fortress');
    this.events.push({ t: 'fortressHit', stage: f.stage, dmg: real, x: u.x, z: f.z });

    while (f.rushAt.length > 0 && f.hp / f.maxHp <= f.rushAt[0] && f.hp > 0) {
      f.rushAt.shift();
      const n = Math.round((this.level.stages[f.stage].enemies.rush ?? 0) * this.pressure);
      for (let i = 0; i < n; i++) this.spawnEnemy(Kind.Oni, 2.5);
      this.spawnEnemy(Kind.Brute, 1);
      this.events.push({ t: 'rush', stage: f.stage });
    }

    if (!f.boss && !f.lastStand && f.maxHp >= 100 && f.hp > 0 && f.hp <= f.maxHp * 0.25) this.startLastStand(f);
    if (f.boss && this.boss && !this.boss.phase2 && f.hp > 0 && f.hp <= f.maxHp * 0.5) {
      // Phase 2: attacks come faster, and the boss calls for help.
      this.boss.phase2 = true;
      this.boss.next = Math.min(this.boss.next, 1.2);
      const st = this.level.stages[f.stage];
      for (let i = 0; i < 10; i++) this.spawnEnemy(this.pickKind(st.enemies.mix), 2);
      this.events.push({ t: 'bossPhase', stage: f.stage, kind: f.boss });
    }
    if (f.hp <= 0) this.destroyFortress(f);
  }

  /** At 25% HP a fortress throws everything at you: faster trickle, a final wave, faster gates. */
  private startLastStand(f: FortressState): void {
    f.lastStand = true;
    this.lastStandT = RULES.lastStandTime;
    this.trickleMult = 0.5;
    this.moverMult = 1.6;
    const st = this.level.stages[f.stage];
    const n = Math.min(40, 10 + Math.floor(f.maxHp / 150));
    for (let i = 0; i < n; i++) this.spawnEnemy(this.pickKind(st.enemies.mix), 2.5);
    this.events.push({ t: 'lastStand', stage: f.stage });
  }

  private destroyFortress(f: FortressState): void {
    f.alive = false;
    f.hp = 0;
    this.trickleMult = 1;
    this.moverMult = 1;
    this.events.push({ t: 'fortressDestroyed', stage: f.stage, x: f.x, z: f.z + f.depth / 2 });
    for (const u of this.units) if (u.alive && u.team === Team.Enemy) this.kill(u, 'clear');
    for (const a of this.arrows) a.alive = false;
    this.arrows.length = 0;
    this.rival.active = false;
    this.rival.firing = false;
    this.brain = null;
    this.boss = null;
    this.hazards.length = 0;

    if (this.stage >= this.level.stages.length - 1) {
      this.state = 'won';
      this.launcher.firing = false;
      this.events.push({ t: 'won' });
      return;
    }
    this.stage++;
    this.state = 'advancing';
    this.advance.from = this.launcher.z;
    this.advance.to = this.stageStarts[this.stage];
    this.advance.t = 0;
  }

  // -------------------------------------------------------------------------
  // Units

  private spawnUnit(kind: Kind, x: number, z: number, vx: number, vz: number, gates: number): Unit {
    const s = STATS[kind];
    const u = this.pool.pop() ?? ({} as Unit);
    u.id = this.nextId++;
    u.kind = kind;
    u.team = s.team;
    u.x = x;
    u.z = z;
    u.vx = vx;
    u.vz = vz;
    u.r = s.radius;
    u.hp = s.hp;
    u.maxHp = s.hp;
    u.speed = s.speed;
    u.gates = gates;
    u.alive = true;
    u.age = 0;
    u.hitTimer = 0;
    u.cd = 0;
    u.aux = 0;
    u.elem = 0;
    u.frozen = 0;
    if (kind === Kind.Archer) {
      u.aux = Math.max(z - this.rng.range(RULES.archerStand[0], RULES.archerStand[1]), this.lineZ + 8);
      u.cd = RULES.archerReload * this.rng.range(0.5, 1);
    }
    this.units.push(u);
    if (s.team === Team.Player) this.playerCount++;
    else this.enemyCount++;
    return u;
  }

  private kill(u: Unit, cause: DeathCause): void {
    if (!u.alive) return;
    u.alive = false;
    if (u.team === Team.Player) {
      this.playerCount--;
      // Restless Spirits: a fallen ninja may rise again as a ghost (ghosts don't rise twice).
      const fell = cause === 'combat' || cause === 'arrow' || cause === 'blast' || cause === 'obstacle' || cause === 'gate';
      if (fell && u.kind === Kind.Ninja && u.aux === 0 && this.mods.ghostChance > 0 && this.rng.chance(this.mods.ghostChance)) {
        const g = this.spawnUnit(Kind.Ninja, u.x, u.z, 0, u.speed, u.gates);
        g.aux = 1;
        g.elem = u.elem;
        g.speed = u.speed;
        this.events.push({ t: 'ghost', x: u.x, z: u.z });
      }
    } else {
      this.enemyCount--;
      if (cause === 'combat' || cause === 'obstacle') {
        if (u.kind === Kind.Brute) this.stats.bruteKills++;
        else if (u.kind === Kind.Oni) this.stats.oniKills++;
        else this.stats.eliteKills++;
        if (u.kind === Kind.Bomber) this.blasts.push({ x: u.x, z: u.z });
      }
    }
    this.events.push({ t: 'death', x: u.x, z: u.z, kind: u.kind, cause });
  }

  private moveUnits(dt: number): void {
    const units = this.units;
    const n = units.length;
    const k = Math.min(1, RULES.steer * dt);
    const L = this.launcher;
    const lineZ = this.lineZ;
    const f = this.fortress;
    const buf = this.buf;
    // Lanes the giant is about to slam: ninjas inside try to scatter out of them.
    let slams: Hazard[] | null = null;
    for (const h of this.hazards) if (h.kind === 'slam' && h.warn > 0) (slams ??= []).push(h);

    for (let i = 0; i < n; i++) {
      const u = units[i];
      if (!u.alive) continue;
      u.age += dt;
      if (u.hitTimer > 0) u.hitTimer -= dt;
      if (u.frozen > 0) {
        // Frozen by ice: stands still until it thaws.
        u.frozen -= dt;
        u.vx = 0;
        u.vz = 0;
        continue;
      }

      // --- choose a direction
      let dx = 0;
      let dz = 0;
      const ink = u.team === Team.Player && this.strokes.length > 0 ? this.followInk(u) : null;
      if (ink) {
        dx = ink.dx;
        dz = ink.dz;
      } else if (u.team === Team.Player) {
        const e = this.nearest(u, this.hashEnemy, RULES.aggroRadius, buf);
        if (e) {
          dx = e.x - u.x;
          dz = e.z - u.z;
        } else if (f.alive && f.z - u.z < RULES.fortressSteer) {
          const half = f.width / 2 - 0.3;
          dx = clamp(u.x, -half, half) - u.x;
          dz = f.z - u.z;
        } else {
          dz = 1;
        }
        if (slams) {
          for (const h of slams) {
            if (u.x < h.x0 - u.r || u.x > h.x1 + u.r || u.z < h.z0 || u.z > h.z1) continue;
            // Scatter sideways while still running on: the edges of the stream get out, the core doesn't.
            dx = (u.x < (h.x0 + h.x1) / 2 ? -1 : 1) * RULES.slamScatter;
            dz = 1;
            break;
          }
        }
      } else if (u.kind === Kind.Runner) {
        // Kitsune ignore the crowd and dash for the launcher.
        dx = (L.x - u.x) * 0.5;
        dz = lineZ - u.z - 1;
      } else {
        const archer = u.kind === Kind.Archer;
        const p = this.nearest(u, this.hashPlayer, archer ? 1.1 : RULES.enemyAggroRadius, buf);
        if (p) {
          dx = p.x - u.x;
          dz = p.z - u.z;
        } else if (archer) {
          // Walk to the standing spot, then hold still and shoot.
          if (u.z > u.aux) dz = -1;
        } else if (u.kind === Kind.Brute || u.z - lineZ < RULES.enemyHoming) {
          dx = (L.x - u.x) * 0.35;
          dz = lineZ - u.z - 1;
        } else {
          dz = -1;
        }
      }
      const len = Math.hypot(dx, dz) || 1;
      u.vx += ((dx / len) * u.speed - u.vx) * k;
      u.vz += ((dz / len) * u.speed - u.vz) * k;

      // --- integrate
      const prevZ = u.z;
      u.x += u.vx * dt;
      u.z += u.vz * dt;
      const maxX = FIELD.halfWidth - u.r;
      if (u.x < -maxX) u.x = -maxX;
      else if (u.x > maxX) u.x = maxX;

      // --- world interactions
      if (u.team === Team.Player) {
        if (u.z > prevZ) this.crossGates(u, prevZ);
        if (!u.alive) continue;
      } else if (u.z < prevZ && this.stageDef.rival) {
        this.crossGatesDown(u, prevZ);
        if (!u.alive) continue;
      }
      // Wind ninjas leap over blades, saws and walls.
      if (this.obstacles.length > 0 && !(u.team === Team.Player && u.elem & Elem.Wind)) {
        this.collideObstacles(u, dt);
        if (!u.alive) continue;
      }
      if (u.team === Team.Player) {
        if (f.alive && u.z + u.r >= f.z) this.hitFortress(u, f);
        else if (u.z > this.totalLength + 4) this.kill(u, 'clear');
      } else if (u.z <= lineZ) {
        this.breach(u);
      }
    }
  }

  private nearest(u: Unit, hash: SpatialHash, radius: number, buf: Int32Array): Unit | null {
    const n = hash.query(u.x, u.z, radius, buf);
    let best: Unit | null = null;
    let bestD = radius * radius;
    for (let j = 0; j < n; j++) {
      const o = this.units[buf[j]];
      if (!o.alive) continue;
      const ddx = o.x - u.x;
      const ddz = o.z - u.z;
      const d = ddx * ddx + ddz * ddz;
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private breach(u: Unit): void {
    const dmg = STATS[u.kind].breach;
    this.hearts = Math.max(0, this.hearts - dmg);
    this.stats.heartsLost += dmg;
    this.kill(u, 'breach');
    this.events.push({ t: 'breach', x: u.x, z: u.z, dmg, hearts: this.hearts });
    if (this.hearts <= 0) {
      this.state = 'lost';
      this.launcher.firing = false;
      this.events.push({ t: 'lost' });
    }
  }

  private crossGates(u: Unit, prevZ: number): void {
    const gates = this.gates;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (g.broken || prevZ >= g.z || u.z < g.z) continue;
      const bit = 1 << g.index;
      if (u.gates & bit) continue;
      if (Math.abs(u.x - g.x) > g.w / 2) continue;
      u.gates |= bit;
      this.applyGate(u, g);
      if (!u.alive) return;
    }
  }

  /** Enemies walking toward the player through a two-way gate (rival stages). */
  private crossGatesDown(u: Unit, prevZ: number): void {
    const gates = this.gates;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      if (!g.twoWay || g.broken || g.op === 'elem' || prevZ <= g.z || u.z > g.z) continue;
      const bit = 1 << g.index;
      if (u.gates & bit) continue;
      if (Math.abs(u.x - g.x) > g.w / 2) continue;
      u.gates |= bit;
      if (g.op === 'sub') {
        this.applyCurse(u, g);
        if (!u.alive) return;
        continue;
      }
      const room = Math.max(0, RULES.enemyCap - this.enemyCount);
      let add: number;
      if (g.op === 'mul') {
        const weight = u.kind === Kind.Brute ? RULES.bruteGateWeight : 1;
        add = Math.min((g.v - 1) * weight, room);
      } else {
        add = Math.min(u.kind === Kind.Brute ? RULES.addBurstBig : RULES.addBurst, g.remaining, room);
        g.remaining -= add;
      }
      const cloneKind = u.kind === Kind.Brute ? Kind.Oni : u.kind;
      const half = g.w / 2 - 0.15;
      // Clones keep the parent's speed boost (rival troops charge faster).
      const speed = STATS[cloneKind].speed * (u.speed / STATS[u.kind].speed);
      for (let k = 0; k < add; k++) {
        const x = clamp(u.x + this.rng.range(-0.7, 0.7), g.x - half, g.x + half);
        const z = g.z - this.rng.range(0.05, 0.4 + add * 0.02);
        const c = this.spawnUnit(cloneKind, x, z, 0, -speed, u.gates);
        c.speed = speed;
      }
      g.flash = 0.25;
      this.events.push({ t: 'gate', gate: g.index, x: u.x, z: g.z, added: add, op: g.op, v: g.v, team: Team.Enemy });
      if (g.op === 'add' && g.remaining <= 0) {
        g.broken = true;
        this.events.push({ t: 'gateSpent', gate: g.index, x: g.x, z: g.z, op: g.op });
      }
    }
  }

  private applyCurse(u: Unit, g: GateState): void {
    const take = Math.min(u.hp, g.remaining);
    g.remaining -= take;
    u.hp -= take;
    u.hitTimer = 0.2;
    g.flash = 0.25;
    this.events.push({ t: 'curse', gate: g.index, x: u.x, z: g.z, team: u.team });
    if (u.hp <= 0) this.kill(u, 'gate');
    if (g.remaining <= 0) {
      g.broken = true;
      this.events.push({ t: 'gateSpent', gate: g.index, x: g.x, z: g.z, op: g.op });
    }
  }

  /** Speed of a ninja carrying these elements. */
  ninjaSpeed(elem: number): number {
    return STATS[Kind.Ninja].speed * (elem & Elem.Wind ? RULES.windSpeed : 1) * this.mods.speedMult;
  }

  private applyGate(u: Unit, g: GateState): void {
    if (g.op === 'sub') {
      this.applyCurse(u, g);
      return;
    }
    if (g.op === 'elem') {
      // Seal gate: the unit takes the element (they stack); wind makes it faster.
      const had = u.elem;
      u.elem |= g.elem;
      if (g.elem & Elem.Wind && !(had & Elem.Wind)) u.speed *= RULES.windSpeed;
      g.flash = 0.25;
      this.events.push({ t: 'element', gate: g.index, x: u.x, z: g.z, elem: g.elem });
      return;
    }
    const big = u.kind === Kind.Grandmaster;
    const room = Math.max(0, this.playerCap - this.playerCount);
    let add: number;
    if (g.op === 'mul') {
      const weight = big ? RULES.grandmasterGateWeight : 1;
      add = Math.min((g.v - 1) * weight + this.mods.mulBonus, room);
    } else {
      // +N gates hold a stash of N ninjas and hand out a few to each unit passing through.
      add = Math.min(big ? RULES.addBurstBig : RULES.addBurst, g.remaining, room);
      g.remaining -= add;
    }
    const half = g.w / 2 - 0.15;
    const speed = this.ninjaSpeed(u.elem);
    const vx = u.kind === Kind.Ninja ? u.vx : 0;
    const vz = u.kind === Kind.Ninja ? u.vz : speed;
    for (let i = 0; i < add; i++) {
      const x = clamp(u.x + this.rng.range(-0.7, 0.7), g.x - half, g.x + half);
      const z = g.z + this.rng.range(0.05, 0.4 + add * 0.02);
      const c = this.spawnUnit(Kind.Ninja, x, z, vx, vz, u.gates);
      c.elem = u.elem;
      c.speed = speed;
    }
    this.stats.clones += add;
    g.flash = 0.25;
    this.events.push({ t: 'gate', gate: g.index, x: u.x, z: g.z, added: add, op: g.op, v: g.v, team: Team.Player });
    if (g.op === 'add' && g.remaining <= 0) {
      g.broken = true;
      this.events.push({ t: 'gateSpent', gate: g.index, x: g.x, z: g.z, op: g.op });
    }
  }

  private collideObstacles(u: Unit, dt: number): void {
    // Boss walls block like stone walls while they're up.
    for (const h of this.hazards) {
      if (h.kind !== 'wall' || h.warn > 0) continue;
      this.pushOutOfBox(u, (h.x0 + h.x1) / 2, (h.z0 + h.z1) / 2, (h.x1 - h.x0) / 2, (h.z1 - h.z0) / 2, dt);
    }
    for (const o of this.obstacles) {
      if (o.type === 'wall') {
        const hw = o.w / 2;
        const hd = o.d / 2;
        if (u.z < o.z - hd - u.r || u.z > o.z + hd + u.r) continue;
        if (u.x < o.x - hw - u.r || u.x > o.x + hw + u.r) continue;
        const cx = clamp(u.x, o.x - hw, o.x + hw);
        const cz = clamp(u.z, o.z - hd, o.z + hd);
        let dx = u.x - cx;
        let dz = u.z - cz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= u.r * u.r) continue;
        const side = u.x >= o.x ? 1 : -1;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = u.r - d;
          dx /= d;
          dz /= d;
          u.x += dx * push;
          u.z += dz * push;
          if (Math.abs(dz) > Math.abs(dx)) u.x += side * u.speed * dt * 0.9;
        } else {
          // Center inside the wall: push out the short way.
          const px = hw + u.r - Math.abs(u.x - o.x);
          const pz = hd + u.r - Math.abs(u.z - o.z);
          if (px < pz) u.x += side * px;
          else u.z += (u.z >= o.z ? 1 : -1) * pz;
        }
        continue;
      }

      let hit = false;
      if (o.type === 'spinner') {
        if (Math.abs(u.z - o.z) > o.len + u.r || Math.abs(u.x - o.x) > o.len + u.r) continue;
        const cx = Math.cos(o.angle);
        const sz = Math.sin(o.angle);
        const px = u.x - o.x;
        const pz = u.z - o.z;
        const t = clamp(px * cx + pz * sz, -o.len, o.len);
        const ex = px - cx * t;
        const ez = pz - sz * t;
        const rr = u.r + 0.14;
        hit = ex * ex + ez * ez < rr * rr;
      } else {
        const ex = u.x - o.x;
        const ez = u.z - o.z;
        const rr = u.r + o.radius;
        hit = ex * ex + ez * ez < rr * rr;
      }
      if (!hit) continue;
      if (u.hp <= 1) {
        this.kill(u, 'obstacle');
        return;
      }
      if (u.hitTimer <= 0) {
        u.hp -= RULES.obstacleDamage;
        u.hitTimer = RULES.obstacleCooldown;
        if (u.hp <= 0) {
          this.kill(u, 'obstacle');
          return;
        }
      }
    }
  }

  private combat(): void {
    const units = this.units;
    const buf = this.buf;
    for (let i = 0; i < units.length; i++) {
      const p = units[i];
      if (!p.alive || p.team !== Team.Player) continue;
      const n = this.hashEnemy.query(p.x, p.z, p.r + 0.6, buf);
      for (let j = 0; j < n; j++) {
        const e = units[buf[j]];
        if (!e.alive) continue;
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const rr = p.r + e.r;
        if (dx * dx + dz * dz >= rr * rr) continue;
        if (e.frozen > 0) {
          // Frozen enemies shatter without fighting back.
          e.hp -= p.hp;
          if (e.hp <= 0) this.kill(e, 'combat');
          else e.hitTimer = 0.15;
          if (p.elem) this.elementHit(p, e);
          continue;
        }
        const dmg = Math.min(p.hp, e.hp);
        p.hp -= dmg;
        e.hp -= dmg;
        if (e.hp <= 0) this.kill(e, 'combat');
        else e.hitTimer = 0.15;
        if (p.elem) this.elementHit(p, e);
        if (p.hp <= 0) {
          this.kill(p, 'combat');
          break;
        }
        p.hitTimer = 0.15;
      }
    }
  }

  private separate(hash: SpatialHash, team: number): void {
    const units = this.units;
    const buf = this.buf;
    const s = RULES.separation;
    for (let i = 0; i < units.length; i++) {
      const a = units[i];
      if (!a.alive || a.team !== team) continue;
      const n = hash.query(a.x, a.z, a.r + 0.66, buf);
      for (let j = 0; j < n; j++) {
        const bi = buf[j];
        if (bi <= i) continue;
        const b = units[bi];
        if (!b.alive) continue;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        const rr = a.r + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 >= rr * rr) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-5) {
          dx = ((a.id * 13) % 7) - 3 || 1;
          dz = 0;
          d = Math.abs(dx);
        }
        const push = (rr - d) * s;
        const wa = b.r / rr;
        const wb = a.r / rr;
        dx /= d;
        dz /= d;
        a.x -= dx * push * wa;
        a.z -= dz * push * wa;
        b.x += dx * push * wb;
        b.z += dz * push * wb;
      }
    }
  }

  // -------------------------------------------------------------------------
  // Bosses

  private updateBoss(dt: number): void {
    const b = this.boss!;
    const f = this.fortress;
    if (!f.alive) return;
    b.next -= dt;
    if (b.next > 0) return;
    b.next = b.phase2 ? RULES.bossInterval2 : RULES.bossInterval;
    const L = this.launcher;
    const max = FIELD.halfWidth;
    const start = this.stageStarts[this.stage];
    const lane = (x: number, warn: number) => {
      const c = clamp(x, -max + RULES.slamHalfWidth, max - RULES.slamHalfWidth);
      this.addHazard('slam', c - RULES.slamHalfWidth, c + RULES.slamHalfWidth, this.lineZ - 1.5, f.z, warn, 0.35);
    };
    const sweep = (zc: number) => {
      const dir = this.rng.chance(0.5) ? 1 : -1;
      const h = this.addHazard('sweep', -max, max, zc - 1, zc + 1, RULES.sweepWarn, RULES.sweepTime);
      h.dir = dir;
      h.colX = dir > 0 ? -max - 0.5 : max + 0.5;
    };
    const midZ = () => this.rng.range(start + 8, f.z - 8);
    const wall = () => {
      const x = this.rng.range(-2.2, 2.2);
      const z = midZ();
      this.addHazard('wall', x - 1.8, x + 1.8, z - 0.4, z + 0.4, RULES.wallWarn, RULES.wallTime);
    };
    if (b.kind === 'giant') {
      // Club slam aimed at the player's launcher lane; phase 2 adds a second, delayed slam beside it.
      const x = L.x + this.rng.range(-0.6, 0.6);
      lane(x, RULES.slamWarn);
      if (b.phase2) lane(x + (x > 0 ? -2.7 : 2.7), RULES.slamWarn + 0.8);
    } else if (b.kind === 'dragon') {
      if (b.count % 2 === 0 || b.phase2) {
        sweep(midZ());
        if (b.phase2) sweep(midZ());
      } else {
        for (let i = 0; i < 6; i++) this.spawnEnemy(Kind.Runner, 1.5);
        this.events.push({ t: 'bossWarn', kind: 'sweep', x: 0, z: f.z });
      }
    } else {
      if (b.count % 2 === 0) {
        this.addHazard('shuffle', -max, max, start, f.z, RULES.shuffleWarn, 0.4);
        if (b.phase2) wall();
      } else {
        wall();
        if (b.phase2) wall();
      }
    }
    b.count++;
  }

  private addHazard(kind: Hazard['kind'], x0: number, x1: number, z0: number, z1: number, warn: number, dur: number): Hazard {
    const h: Hazard = { id: this.hazardId++, kind, x0, x1, z0, z1, warn, active: dur, dur, dir: 1, colX: 0, struck: false };
    this.hazards.push(h);
    this.events.push({ t: 'bossWarn', kind, x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
    return h;
  }

  /** Boss attack hits a player unit: ninjas die, the Grandmaster takes a big hit. */
  private bossHit(u: Unit, dmg = RULES.bossBigDamage): boolean {
    if (u.kind === Kind.Grandmaster) {
      if (u.hitTimer > 0) return false;
      u.hp -= dmg;
      u.hitTimer = 0.4;
      if (u.hp > 0) return false;
    }
    this.kill(u, 'boss');
    return true;
  }

  private updateHazards(dt: number): void {
    let w = 0;
    for (const h of this.hazards) {
      if (h.warn > 0) {
        h.warn -= dt;
        if (h.warn <= 0) this.strike(h);
      } else {
        h.active -= dt;
        if (h.kind === 'sweep') this.sweepStep(h);
      }
      if (h.warn > 0 || h.active > 0) this.hazards[w++] = h;
    }
    this.hazards.length = w;
  }

  private strike(h: Hazard): void {
    h.struck = true;
    let killed = 0;
    if (h.kind === 'slam') {
      for (const u of this.units) {
        if (!u.alive || u.team !== Team.Player) continue;
        if (u.x < h.x0 - u.r || u.x > h.x1 + u.r || u.z < h.z0 || u.z > h.z1) continue;
        if (this.bossHit(u)) killed++;
      }
      const L = this.launcher;
      // The launcher itself caught in the lane is stunned: it can't fire for a moment.
      if (L.x > h.x0 - 0.8 && L.x < h.x1 + 0.8) {
        this.stun = RULES.stunTime;
        this.events.push({ t: 'stun', x: L.x });
      }
    } else if (h.kind === 'shuffle') {
      this.shuffleGates();
    }
    this.events.push({ t: 'bossStrike', kind: h.kind, x: (h.x0 + h.x1) / 2, z: (h.z0 + h.z1) / 2, killed });
  }

  /** Dragon breath: a column of fire crosses the band; ninjas in it burn. */
  private sweepStep(h: Hazard): void {
    const t = 1 - Math.max(0, h.active) / h.dur;
    const span = h.x1 - h.x0 + 1;
    h.colX = h.dir > 0 ? h.x0 - 0.5 + t * span : h.x1 + 0.5 - t * span;
    for (const u of this.units) {
      if (!u.alive || u.team !== Team.Player) continue;
      if (u.z < h.z0 || u.z > h.z1 || Math.abs(u.x - h.colX) > RULES.sweepHalfWidth) continue;
      this.bossHit(u, 6);
    }
  }

  /** Castle Lord: gates in each row trade places (single gates jump to the other side). */
  private shuffleGates(): void {
    const rows = new Map<number, GateState[]>();
    for (const g of this.gates) {
      if (g.stage !== this.stage || g.broken) continue;
      const key = Math.round(g.z * 2);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(g);
    }
    for (const row of rows.values()) {
      const xs = row.map((g) => g.baseX);
      row.forEach((g, i) => {
        const target = row.length > 1 ? xs[(i + 1) % row.length] : -g.baseX;
        const reach = FIELD.halfWidth - g.w / 2 - (g.def.move?.range ?? 0);
        g.baseX = clamp(target, -reach, reach);
        g.x = g.baseX + (g.def.move ? g.def.move.range * Math.sin(g.phase) : 0);
        g.flash = 0.4;
      });
    }
  }

  // -------------------------------------------------------------------------
  // Shrines

  private updateShrines(dt: number): void {
    const r2 = RULES.shrineRadius * RULES.shrineRadius;
    const buf = this.buf;
    for (const sh of this.shrines) {
      if (sh.owner !== -1 || sh.stage !== this.stage) continue;
      let p = 0;
      let e = 0;
      let n = this.hashPlayer.query(sh.x, sh.z, RULES.shrineRadius, buf);
      for (let j = 0; j < n; j++) {
        const u = this.units[buf[j]];
        const dx = u.x - sh.x;
        const dz = u.z - sh.z;
        if (u.alive && dx * dx + dz * dz < r2) p += u.kind === Kind.Grandmaster ? 5 : 1;
      }
      n = this.hashEnemy.query(sh.x, sh.z, RULES.shrineRadius, buf);
      for (let j = 0; j < n; j++) {
        const u = this.units[buf[j]];
        const dx = u.x - sh.x;
        const dz = u.z - sh.z;
        if (u.alive && dx * dx + dz * dz < r2) e += u.kind === Kind.Brute ? 3 : 1;
      }
      if (p === 0 && e === 0) continue;
      sh.progress += (p * this.mods.shrineRate - e) * RULES.shrineRate * dt;
      if (sh.progress >= 1) this.captureShrine(sh, Team.Player);
      else if (sh.progress <= -1) this.captureShrine(sh, Team.Enemy);
    }
  }

  private captureShrine(sh: ShrineState, team: Team): void {
    sh.owner = team;
    sh.progress = team === Team.Player ? 1 : -1;
    const b = this.boosts;
    if (team === Team.Player) {
      if (sh.kind === 'drum') b.rate = RULES.drumTime;
      else if (sh.kind === 'lantern') this.hearts = Math.min(this.maxHearts, this.hearts + 1);
      else if (sh.kind === 'sage') this.meter = this.meterMax - 0.5;
      else b.twins += RULES.mirrorShots;
    } else {
      const f = this.fortress;
      if (sh.kind === 'drum') {
        b.rivalRate = RULES.drumTime;
        if (!this.rival.active) this.trickleMult = Math.min(this.trickleMult, 0.6);
      } else if (sh.kind === 'lantern') f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.1));
      else if (sh.kind === 'sage') {
        if (this.rival.active) this.rival.meter = 9999;
        else this.spawnEnemy(Kind.Brute, 0.5);
      } else b.rivalTwins += RULES.mirrorShots;
    }
    this.events.push({ t: 'shrine', index: sh.index, team, kind: sh.kind, x: sh.x, z: sh.z });
  }

  // -------------------------------------------------------------------------
  // Elements

  /** An elemental ninja `p` just hit enemy `e`: fire splashes, ice freezes, thunder chains. */
  private elementHit(p: Unit, e: Unit): void {
    const buf = this.buf2;
    const x = e.x;
    const z = e.z;
    if (p.elem & Elem.Fire) {
      const r = p.elem & Elem.Wind ? RULES.firestormRadius : RULES.fireRadius;
      const n = this.hashEnemy.query(x, z, r + 0.6, buf);
      for (let j = 0; j < n; j++) {
        const o = this.units[buf[j]];
        if (!o.alive || o === e) continue;
        const dx = o.x - x;
        const dz = o.z - z;
        const rr = r + o.r;
        if (dx * dx + dz * dz > rr * rr) continue;
        this.damageEnemy(o, 1);
      }
      this.events.push({ t: 'splash', x, z, r });
    }
    if (p.elem & Elem.Ice) {
      const r = RULES.iceRadius;
      const n = this.hashEnemy.query(x, z, r + 0.6, buf);
      for (let j = 0; j < n; j++) {
        const o = this.units[buf[j]];
        if (!o.alive) continue;
        const dx = o.x - x;
        const dz = o.z - z;
        if (dx * dx + dz * dz > (r + o.r) * (r + o.r)) continue;
        o.frozen = Math.max(o.frozen, o.kind === Kind.Brute ? RULES.freezeTime / 2 : RULES.freezeTime);
      }
      this.events.push({ t: 'freeze', x, z });
    }
    if (p.elem & Elem.Thunder) {
      const frost = (p.elem & Elem.Ice) !== 0;
      const pts = [x, z];
      const hit: Unit[] = [e];
      let cx = x;
      let cz = z;
      for (let k = 0; k < RULES.chainTargets; k++) {
        const n = this.hashEnemy.query(cx, cz, RULES.chainReach, buf);
        let best: Unit | null = null;
        let bestD = RULES.chainReach * RULES.chainReach;
        for (let j = 0; j < n; j++) {
          const o = this.units[buf[j]];
          if (!o.alive || hit.includes(o)) continue;
          const dx = o.x - cx;
          const dz = o.z - cz;
          const d = dx * dx + dz * dz;
          if (d < bestD) {
            bestD = d;
            best = o;
          }
        }
        if (!best) break;
        hit.push(best);
        pts.push(best.x, best.z);
        cx = best.x;
        cz = best.z;
        if (frost) best.frozen = Math.max(best.frozen, RULES.freezeTime);
        this.damageEnemy(best, 1);
      }
      if (pts.length > 2) this.events.push({ t: 'chain', pts, frost });
    }
  }

  private damageEnemy(o: Unit, dmg: number): void {
    o.hp -= dmg;
    if (o.hp <= 0) this.kill(o, 'combat');
    else o.hitTimer = 0.15;
  }

  // -------------------------------------------------------------------------
  // Tengu archers and tanuki bombs

  private updateArchers(dt: number): void {
    const range2 = RULES.archerRange * RULES.archerRange;
    for (const u of this.units) {
      if (!u.alive || u.kind !== Kind.Archer) continue;
      u.cd -= dt;
      if (u.cd > 0 || u.z > u.aux + 0.6) continue;
      let best: Unit | null = null;
      let bestD = range2;
      for (const p of this.units) {
        if (!p.alive || p.team !== Team.Player) continue;
        const dx = p.x - u.x;
        const dz = p.z - u.z;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (!best) {
        u.cd = 0.25;
        continue;
      }
      u.cd = RULES.archerReload;
      const d = Math.sqrt(bestD) || 1;
      const s = RULES.arrowSpeed;
      this.arrows.push({ x: u.x, z: u.z, vx: ((best.x - u.x) / d) * s, vz: ((best.z - u.z) / d) * s, life: d / s + 0.15, alive: true });
      this.events.push({ t: 'arrow', x: u.x, z: u.z });
    }
  }

  private updateArrows(dt: number): void {
    const buf = this.buf;
    let w = 0;
    for (const a of this.arrows) {
      a.life -= dt;
      a.x += a.vx * dt;
      a.z += a.vz * dt;
      if (a.life <= 0) a.alive = false;
      if (a.alive) {
        const n = this.hashPlayer.query(a.x, a.z, 1, buf);
        for (let j = 0; j < n; j++) {
          const p = this.units[buf[j]];
          if (!p.alive) continue;
          const dx = p.x - a.x;
          const dz = p.z - a.z;
          const rr = p.r + 0.12;
          if (dx * dx + dz * dz > rr * rr) continue;
          p.hp -= 1;
          p.hitTimer = 0.2;
          if (p.hp <= 0) {
            this.kill(p, 'arrow');
            this.stats.ambushed++;
          }
          a.alive = false;
          break;
        }
      }
      if (a.alive) this.arrows[w++] = a;
    }
    this.arrows.length = w;
  }

  private processBlasts(): void {
    if (this.blasts.length === 0) return;
    if (this.mods.bombWard) {
      for (const b of this.blasts) this.events.push({ t: 'blast', x: b.x, z: b.z, killed: 0 });
      this.blasts.length = 0;
      return;
    }
    const r2 = RULES.blastRadius * RULES.blastRadius;
    const buf = this.buf;
    for (const b of this.blasts) {
      let killed = 0;
      const n = this.hashPlayer.query(b.x, b.z, RULES.blastRadius + 0.7, buf);
      for (let j = 0; j < n; j++) {
        const p = this.units[buf[j]];
        if (!p.alive) continue;
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        if (dx * dx + dz * dz > r2 + p.r * p.r) continue;
        if (p.kind === Kind.Grandmaster) {
          p.hp -= RULES.blastBigDamage;
          p.hitTimer = 0.3;
          if (p.hp > 0) continue;
        }
        this.kill(p, 'blast');
        this.stats.ambushed++;
        killed++;
      }
      this.events.push({ t: 'blast', x: b.x, z: b.z, killed });
    }
    this.blasts.length = 0;
  }

  private pushOutOfBox(u: Unit, bx: number, bz: number, hw: number, hd: number, dt: number): void {
    if (u.z < bz - hd - u.r || u.z > bz + hd + u.r || u.x < bx - hw - u.r || u.x > bx + hw + u.r) return;
    const cx = clamp(u.x, bx - hw, bx + hw);
    const cz = clamp(u.z, bz - hd, bz + hd);
    let dx = u.x - cx;
    let dz = u.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= u.r * u.r) return;
    const side = u.x >= bx ? 1 : -1;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      dx /= d;
      dz /= d;
      u.x += dx * (u.r - d);
      u.z += dz * (u.r - d);
      if (Math.abs(dz) > Math.abs(dx)) u.x += side * u.speed * dt * 0.9;
    } else {
      const px = hw + u.r - Math.abs(u.x - bx);
      const pz = hd + u.r - Math.abs(u.z - bz);
      if (px < pz) u.x += side * px;
      else u.z += (u.z >= bz ? 1 : -1) * pz;
    }
  }

  private compact(): void {
    const units = this.units;
    let w = 0;
    for (let i = 0; i < units.length; i++) {
      const u = units[i];
      if (u.alive) units[w++] = u;
      else this.pool.push(u);
    }
    units.length = w;
  }

  /** After the level ends: everyone slows to a stop (the renderer makes them cheer or cower). */
  private settle(dt: number): void {
    const k = Math.min(1, 4 * dt);
    for (const u of this.units) {
      u.age += dt;
      u.vx -= u.vx * k;
      u.vz -= u.vz * k;
      u.x += u.vx * dt;
      u.z += u.vz * dt;
    }
  }

  private updateMovers(dt = 0): void {
    const t = this.time;
    for (const g of this.gates) {
      const m = g.def.move;
      if (m) {
        g.phase += m.speed * this.moverMult * dt;
        g.x = g.baseX + m.range * Math.sin(g.phase);
      }
    }
    for (const o of this.obstacles) {
      if (o.type === 'spinner') o.angle = o.speed * t;
      else if (o.type === 'saw') o.x = o.x0 + o.move.range * Math.sin(o.move.phase + o.move.speed * t);
    }
  }
}

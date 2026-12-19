import type {
  ArmorId,
  BackgroundId,
  Bones,
  Enemy,
  EnemyKind,
  FloorFeeling,
  GameState,
  GroundItem,
  ItemKind,
  LoreId,
  LogTone,
  MaterialId,
  Merchant,
  Player,
  RelicId,
  RingId,
  Sequence,
  ShopEntry,
  SkillDef,
  SkillId,
  TrapKind,
  Vec,
  WeaponId,
} from './types';
import { Effects } from './effects';
import { idx, inBounds, isWalkable, tileAt, generateFloor, generateHub, generateInterior, doorSpot, roomCenter, roomIdAt, STREET_STAIRS } from './dungeon';
import { computeFov, lightRadius, lineOfSight, lineOfSightEnemy } from './fov';
import { chance, int, makeRng, pick } from './rng';
import { WEAPONS, ARMORS, RINGS, MAX_GEAR_LEVEL, weaponDamage, weaponLevel, armorDefense, armorLevel, gearName, ringBonus } from '../data/gear';
import { MATERIAL_NAMES, RECIPES } from '../data/recipes';
import { ENEMIES, RELICS, RELIC_FLOOR, SKILLS, nextSequence } from '../data/pathways';
import { BRANCHES, BRANCH_BY_SEQ, PROMOTION_REQUIREMENT, branchOfSkill } from '../data/promotion';
import type { BranchDef } from '../data/promotion';
import { FLOOR_HP_SCALE, FLOOR_INTRO, FLOOR_NAMES, FLOOR_SPAWNS, FEELINGS } from '../data/floors';
import { POTION_NAMES, describeItem, itemLabel } from '../data/items';
import { MERCHANT_STOCK, merchantOf } from '../data/shop';
import { backgroundOf } from '../data/backgrounds';
import { LORE, LORE_FLOOR } from '../data/lore';
import { HUB_UPGRADES, hasUpgrade, buyUpgrade, recordKill } from './meta';
import {
  CRAZE_WARNINGS,
  DEATH_BY_CRAZE,
  DEATH_BY_HP,
  STAIRS_LOCKED,
  WHISPERS,
  WIN_LINES,
} from '../data/text';

const MAX_FLOOR = 3;

export function pushLog(state: GameState, text: string, tone: LogTone = 'plain'): void {
  state.log.push({ text, tone });
  if (state.log.length > 60) state.log.shift();
}

function makePlayer(bg: BackgroundId = 'seer'): Player {
  const def = backgroundOf(bg);
  const inventory = def.items.map((i) => ({ ...i }));
  // 生活区添置了备用手提箱：每次出发多带一份补给
  if (hasUpgrade('case')) {
    const heal = inventory.find((i) => i.kind === 'heal');
    if (heal) heal.amount += 1;
    else inventory.push({ kind: 'heal', amount: 1 });
    const candle = inventory.find((i) => i.kind === 'candle');
    if (candle) candle.amount += 1;
    else inventory.push({ kind: 'candle', amount: 1 });
  }
  return {
    x: 0,
    y: 0,
    background: bg,
    hp: def.hp,
    maxHp: def.hp,
    spirit: def.spirit,
    maxSpirit: def.spirit,
    craze: 0,
    candle: 100,
    gold: def.gold,
    seq: 9,
    digestion: 0,
    atk: def.atk,
    def: def.def,
    weapon: def.weapon,
    armor: def.armor,
    weapons: [def.weapon],
    armors: [def.armor],
    weaponLevels: {},
    armorLevels: {},
    rings: [null, null],
    ringInventory: [],
    statuses: [],
    relics: [],
    relicBox: [],
    relicCharges: {},
    potion: null,
    potionFlawed: false,
    skills: [...def.skills],
    pendingChoice: null,
    branch: null,
    branches: [],
    recipes: ['calm', 'joker'],
    monster: false,
    cooldowns: {},
    hasPotion: false,
    inventory,
    // 开局那张调令本身就是教程：按 L 可以随时重读这座地牢的来历。
    lore: ['watch_order'],
  };
}

export function createGame(seed = Date.now(), background: BackgroundId = 'seer'): GameState {
  const state: GameState = {
    rng: makeRng(seed),
    floor: 1,
    maxFloor: MAX_FLOOR,
    shopId: null,
    hubReturn: null,
    entrance: { x: 0, y: 0 },
    feeling: null,
    map: { w: 1, h: 1, tiles: [], rooms: [] },
    player: makePlayer(background),
    enemies: [],
    items: [],
    merchants: [],
    traps: [],
    bones: [],
    visible: new Uint8Array(0),
    seen: new Uint8Array(0),
    log: [],
    turn: 0,
    phase: 'playing',
    deathCause: '',
    bossDead: false,
    bossIntro: false,
    pendingFloorIntro: true,
    pendingLore: null,
    omenRng: makeRng((seed ^ 0xa53c9e17) >>> 0),
    omenCooldown: 30,
    noise: null,
    promotion: null,
    effects: new Effects(),
  };
  enterFloor(state, 1);
  pushLog(state, '值夜者把白烛递给你，火苗歪了一下，然后立直。调令在文献夹里（按 L 阅读）。', 'system');
  return state;
}

function occupied(state: GameState, x: number, y: number, ignoreEnemyId = -1): boolean {
  if (state.player.x === x && state.player.y === y) return true;
  if (state.enemies.some((e) => e.id !== ignoreEnemyId && e.x === x && e.y === y)) return true;
  if (state.merchants.some((m) => m.x === x && m.y === y)) return true;
  return false;
}

function itemAt(state: GameState, x: number, y: number): GroundItem | undefined {
  return state.items.find((i) => i.x === x && i.y === y);
}

function freeCellInRoom(state: GameState, room: { x: number; y: number; w: number; h: number }, taken: Set<number>): Vec | null {
  const cells: Vec[] = [];
  for (let y = room.y; y < room.y + room.h; y++) {
    for (let x = room.x; x < room.x + room.w; x++) {
      const k = idx(state.map, x, y);
      if (!isWalkable(state.map, x, y)) continue;
      if (taken.has(k)) continue;
      if (occupied(state, x, y)) continue;
      if (itemAt(state, x, y)) continue;
      cells.push({ x, y });
    }
  }
  if (cells.length === 0) return null;
  return cells[int(state.rng, 0, cells.length - 1)];
}

function spawnEnemy(state: GameState, kind: EnemyKind, x: number, y: number): Enemy {
  const def = ENEMIES[kind];
  const scale = FLOOR_HP_SCALE[state.floor] ?? 1;
  const hp = Math.round(def.hp * scale);
  const e: Enemy = {
    id: state.enemies.reduce((m, o) => Math.max(m, o.id), 0) + 1,
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    atk: def.atk + (state.floor - 1),
    def: def.def,
    state: kind === 'ghost' ? 'hunting' : 'sleeping',
    lostTurns: 0,
    suspicionTurns: 0,
    heard: null,
    enraged: false,
    react: 0,
    slowTick: false,
    cooldown: 0,
    statuses: [],
    charge: null,
    phase: 1,
    fleeTurns: 0,
    fleeLogged: false,
  };
  state.enemies.push(e);
  return e;
}

/** 生活区：一条街，两排房子。街上没有活物、没有陷阱，只有门和门后的老板。 */
function enterHub(state: GameState): void {
  const layout = generateHub(state.rng);
  state.floor = 0;
  state.shopId = null;
  state.hubReturn = null;
  state.feeling = null;
  state.map = layout.map;
  state.bossDead = false;
  state.bossIntro = true;
  state.enemies = [];
  state.items = [];
  state.traps = [];
  state.bones = [];
  state.merchants = [];
  state.visible = new Uint8Array(layout.map.w * layout.map.h);
  state.seen = new Uint8Array(layout.map.w * layout.map.h);
  state.player.x = layout.start.x;
  state.player.y = layout.start.y;
  state.entrance = { x: layout.start.x, y: layout.start.y };
  recomputeFov(state);
}

/** 走进一家店：换一张小地图，老板站在柜台后面。 */
export function enterShop(state: GameState, shopId: string): boolean {
  if (state.phase !== 'playing' || state.floor !== 0 || state.shopId !== null) return false;
  const door = doorSpot(state.map, shopId);
  if (!door) return false;
  // 出门时站在门的街面一侧，不会一脚又踩回店里
  const outside =
    tileAt(state.map, door.x, door.y + 1)?.kind === 'street'
      ? { x: door.x, y: door.y + 1 }
      : { x: door.x, y: door.y - 1 };

  const layout = generateInterior(shopId);
  state.shopId = shopId;
  state.hubReturn = outside;
  state.map = layout.map;
  state.merchants = [];
  const keeper = layout.keeper ? merchantOf(shopId, layout.keeper) : null;
  if (keeper) state.merchants = [keeper];
  state.items = [];
  state.traps = [];
  state.bones = [];
  state.enemies = [];
  state.visible = new Uint8Array(layout.map.w * layout.map.h);
  state.seen = new Uint8Array(layout.map.w * layout.map.h);
  state.player.x = layout.start.x;
  state.player.y = layout.start.y;
  state.entrance = { ...layout.start };
  recomputeFov(state);

  state.effects.cast(state.player.x, state.player.y, '#a97f38');
  pushLog(state, `门轴响了一声。${keeper ? `${keeper.name}抬起头。` : '屋里还是你走时那样。'}`, 'system');
  return true;
}

/** 从店里出来，回到门口那条街上。 */
export function leaveShop(state: GameState): boolean {
  if (state.phase !== 'playing' || state.floor !== 0 || state.shopId === null) return false;
  const back = state.hubReturn;
  enterHub(state);
  if (back) {
    const p = state.player;
    if (isWalkable(state.map, back.x, back.y)) {
      p.x = back.x;
      p.y = back.y;
    }
  }
  state.entrance = { x: state.player.x, y: state.player.y };
  recomputeFov(state);
  pushLog(state, '门在你身后合上。街上有人在收摊。', 'plain');
  return true;
}

function enterFloor(state: GameState, floor: number): void {
  if (floor === 0) {
    enterHub(state);
    return;
  }
  const layout = generateFloor(state.rng, floor);
  state.floor = floor;
  state.map = layout.map;
  state.bossDead = false;
  state.bossIntro = false;
  state.enemies = [];
  state.items = [];
  state.merchants = [];
  state.traps = [];
  state.bones = [];
  state.visible = new Uint8Array(layout.map.w * layout.map.h);
  state.seen = new Uint8Array(layout.map.w * layout.map.h);
  state.player.x = layout.start.x;
  state.player.y = layout.start.y;
  state.entrance = { x: layout.start.x, y: layout.start.y };

  // 进场先掷一个「预感」：下面会按它改这一层的生成
  const feeling = pick(state.rng, ['quiet', 'traps', 'loot', 'dark', 'elite'] as FloorFeeling[]);
  state.feeling = feeling;

  const taken = new Set<number>([idx(state.map, layout.start.x, layout.start.y)]);
  const otherRooms = layout.rooms.filter((r) => {
    const c = roomCenter(r);
    return c.x !== layout.start.x || c.y !== layout.start.y;
  });

  const spawnIn = (kind: EnemyKind) => {
    for (let tries = 0; tries < 40; tries++) {
      const room = pick(state.rng, otherRooms);
      const cell = freeCellInRoom(state, room, taken);
      if (cell) {
        taken.add(idx(state.map, cell.x, cell.y));
        spawnEnemy(state, kind, cell.x, cell.y);
        return;
      }
    }
  };

  for (const group of FLOOR_SPAWNS[floor] ?? []) {
    for (let i = 0; i < group.count; i++) spawnIn(group.kind);
  }

  // 第一层：出生房间里放一只灰雾鼠，逼玩家学会「撞上去就是出手」
  if (floor === 1) {
    const startRoom = layout.rooms.find(
      (r) =>
        layout.start.x >= r.x &&
        layout.start.x < r.x + r.w &&
        layout.start.y >= r.y &&
        layout.start.y < r.y + r.h,
    );
    if (startRoom) {
      for (let tries = 0; tries < 60; tries++) {
        const cell = freeCellInRoom(state, startRoom, taken);
        if (!cell) break;
        const d = Math.max(Math.abs(cell.x - layout.start.x), Math.abs(cell.y - layout.start.y));
        taken.add(idx(state.map, cell.x, cell.y));
        if (d < 3) continue;
        spawnEnemy(state, 'rat', cell.x, cell.y);
        break;
      }
    }
  }

  const dropItem = (kind: GroundItem['kind'], amount = 1, extra?: Partial<GroundItem>) => {
    for (let tries = 0; tries < 40; tries++) {
      const room = pick(state.rng, otherRooms);
      const cell = freeCellInRoom(state, room, taken);
      if (cell) {
        taken.add(idx(state.map, cell.x, cell.y));
        state.items.push({ id: state.items.length + 1, kind, amount, x: cell.x, y: cell.y, ...extra });
        return;
      }
    }
  };

  const loot: { kind: GroundItem['kind']; count: number; amount?: [number, number] }[] = [
    { kind: 'heal', count: floor >= 2 ? 3 : 2 },
    { kind: 'sedative', count: floor >= 2 ? 2 : 1 },
    { kind: 'candle', count: 4 },
    { kind: 'gold', count: 6, amount: [4, 16] },
  ];
  for (const l of loot) {
    for (let i = 0; i < l.count; i++) {
      const amount = l.amount ? int(state.rng, l.amount[0], l.amount[1]) : 1;
      dropItem(l.kind, amount);
    }
  }

  const relic = RELIC_FLOOR[floor];
  if (relic) dropItem('relic', 1, { relic });

  // 装备：每层至少一件武器、一件护甲，逼你做取舍
  const weaponPool: WeaponId[] =
    floor === 1 ? ['rapier', 'cane', 'bell'] : floor === 2 ? ['cleaver', 'revolver', 'cane'] : ['revolver', 'cleaver', 'rapier'];
  const armorPool: ArmorId[] = ['leather', 'vestment'];
  dropItem('weapon', 1, { weapon: pick(state.rng, weaponPool) });
  dropItem('armor', 1, { armor: pick(state.rng, armorPool) });
  if (floor >= 2) dropItem('weapon', 1, { weapon: pick(state.rng, weaponPool) });

  // 魔药材料：每层散落几种，凑齐能自己配一瓶
  const materialPool: MaterialId[] = ['moon', 'ash', 'blood', 'salt', 'herb', 'ink'];
  const matCount = 4 + floor;
  for (let i = 0; i < matCount; i++) {
    dropItem('material', 1, { material: pick(state.rng, materialPool) });
  }
  if (floor >= 2) {
    for (let i = 0; i < 3; i++) dropItem('material', 1, { material: pick(state.rng, materialPool) });
  }

  if (floor === 1) dropItem('potion', 1, { seq: 8 });
  if (floor === 2) dropItem('potion', 1, { seq: 7 });

  // 陷阱：埋在走廊与房间里，出生点周围两格内不放
  const trapKinds: TrapKind[] = floor === 1 ? ['spike', 'snare'] : ['spike', 'snare', 'gas'];
  const trapCount = 4 + floor;
  for (let i = 0; i < trapCount; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const room = pick(state.rng, otherRooms);
      const cell = freeCellInRoom(state, room, taken);
      if (!cell) continue;
      const d = Math.max(Math.abs(cell.x - layout.start.x), Math.abs(cell.y - layout.start.y));
      if (d < 4) continue;
      taken.add(idx(state.map, cell.x, cell.y));
      state.traps.push({
        x: cell.x,
        y: cell.y,
        kind: pick(state.rng, trapKinds),
        armed: true,
        revealed: false,
      });
      break;
    }
  }

  // 骸骨堆：翻找有东西，也可能只是个死透的人
  const bonesCount = 2 + (floor >= 2 ? 1 : 0);
  for (let i = 0; i < bonesCount; i++) {
    for (let tries = 0; tries < 30; tries++) {
      const room = pick(state.rng, otherRooms);
      const cell = freeCellInRoom(state, room, taken);
      if (!cell) continue;
      taken.add(idx(state.map, cell.x, cell.y));
      state.bones.push({ x: cell.x, y: cell.y, looted: false });
      break;
    }
  }

  // 游荡的影子：从第二层开始出现，直接穿墙来找你
  const ghostCount = floor === 2 ? 1 : floor >= 3 ? 2 : 0;
  for (let i = 0; i < ghostCount; i++) spawnIn('ghost');

  if (floor === 3 && layout.bossRoom) {
    const bossCell = freeCellInRoom(state, layout.bossRoom, taken);
    if (bossCell) {
      taken.add(idx(state.map, bossCell.x, bossCell.y));
      spawnEnemy(state, 'collector', bossCell.x, bossCell.y);
    }
  }

  // 商人：浅层、深层各有一个，躲在非出生房间里。旧城那层没有活商人。
  const stock = MERCHANT_STOCK[floor];
  if (stock) {
    const shopRooms = layout.rooms.filter((r) => {
      const c = roomCenter(r);
      if (c.x === layout.start.x && c.y === layout.start.y) return false;
      if (layout.bossRoom && r === layout.bossRoom) return false;
      return true;
    });
    for (let tries = 0; tries < 50; tries++) {
      const room = pick(state.rng, shopRooms);
      if (!room) break;
      const cell = freeCellInRoom(state, room, taken);
      if (cell) {
        taken.add(idx(state.map, cell.x, cell.y));
        state.merchants.push({ x: cell.x, y: cell.y, stock: [...stock] });
        state.seen[idx(state.map, cell.x, cell.y)] = 1;
        break;
      }
    }
  }

  // ---- 预感落地：真的改这一层的东西 ----
  if (feeling === 'traps') {
    for (let i = 0; i < 3; i++) {
      for (let tries = 0; tries < 30; tries++) {
        const room = pick(state.rng, otherRooms);
        const cell = freeCellInRoom(state, room, taken);
        if (!cell) continue;
        const d = Math.max(Math.abs(cell.x - layout.start.x), Math.abs(cell.y - layout.start.y));
        if (d < 3) continue;
        taken.add(idx(state.map, cell.x, cell.y));
        state.traps.push({
          x: cell.x,
          y: cell.y,
          kind: pick(state.rng, trapKinds),
          armed: true,
          revealed: false,
        });
        break;
      }
    }
  } else if (feeling === 'loot') {
    for (let i = 0; i < 3; i++) dropItem('gold', int(state.rng, 10, 22));
    for (let i = 0; i < 2; i++) dropItem('material', 1, { material: pick(state.rng, materialPool) });
  } else if (feeling === 'dark') {
    state.player.candle = Math.max(12, state.player.candle - 30);
    // 第一层不放影子，别把新手直接按死
    if (floor >= 2) spawnIn('ghost');
  } else if (feeling === 'elite') {
    const groups = FLOOR_SPAWNS[floor] ?? [];
    const strong = groups.length > 0 ? groups[groups.length - 1].kind : 'madman';
    spawnIn(strong);
    spawnIn(strong);
  } else if (feeling === 'quiet') {
    const removable = state.enemies.filter((e) => e.kind !== 'collector');
    for (let i = 0; i < 2 && removable.length > 0; i++) {
      const rm = removable.pop()!;
      state.enemies = state.enemies.filter((e) => e.id !== rm.id);
    }
  }

  // 文献使用独立随机流，放在最后填充空位：收集故事不会改变刷怪、陷阱或战斗结果。
  const gameplayRng = state.rng;
  state.rng = makeRng((gameplayRng.s ^ 0x9e3779b9 ^ floor) >>> 0);
  const lorePool = [...(LORE_FLOOR[floor] ?? [])].filter((id) => !state.player.lore.includes(id));
  for (let i = 0; i < 2 && lorePool.length > 0; i++) {
    const at = int(state.rng, 0, lorePool.length - 1);
    const [lore] = lorePool.splice(at, 1);
    dropItem('lore', 1, { lore });
  }
  state.rng = gameplayRng;

  recomputeFov(state);
  if (state.pendingFloorIntro) {
    pushLog(state, FLOOR_INTRO[floor], 'system');
    state.pendingFloorIntro = false;
  }
  if (feeling) pushLog(state, `预感：${FEELINGS[feeling].line}`, 'warn');

  if (floor < MAX_FLOOR) {
    const dx = layout.stairs.x - layout.start.x;
    const dy = layout.stairs.y - layout.start.y;
    const ns = dy < -8 ? '北' : dy > 8 ? '南' : '';
    const ew = dx > 8 ? '东' : dx < -8 ? '西' : '';
    const dir = `${ew}${ns}` || '不远处';
    pushLog(state, `你的直觉说，石阶在${dir}。`, 'plain');
  }
}

export function recomputeFov(state: GameState): void {
  // 生活区有煤气街灯，整条街都看得见；屋里点着灯，也不该只在脚边亮一圈
  const radius = state.floor === 0 ? 40 : lightRadius(state.player);
  state.visible = computeFov(state.map, state.player.x, state.player.y, radius, state.seen);
}

export function isVisible(state: GameState, x: number, y: number): boolean {
  if (!inBounds(state.map, x, y)) return false;
  return state.visible[idx(state.map, x, y)] === 1;
}

function playerHas(state: GameState, kind: Player['statuses'][number]['kind']): boolean {
  return state.player.statuses.some((s) => s.kind === kind && s.turns > 0);
}

function addStatus(state: GameState, kind: Player['statuses'][number]['kind'], turns: number, power = 1): void {
  const existing = state.player.statuses.find((s) => s.kind === kind);
  if (existing) {
    existing.turns = Math.max(existing.turns, turns);
    existing.power = Math.max(existing.power, power);
  } else {
    state.player.statuses.push({ kind, turns, power });
  }
}

function addCraze(state: GameState, amount: number): void {
  const p = state.player;
  const before = p.craze;
  p.craze = Math.max(0, Math.min(100, p.craze + amount));
  if (amount >= 2 && p.craze > before) {
    state.effects.crazeTick(p.x, p.y, Math.round(p.craze - before));
  }
  for (const w of CRAZE_WARNINGS) {
    if (before < w.at && p.craze >= w.at) pushLog(state, w.text, 'whisper');
  }
  // 失控不是即死：满值之后你会开始掉血，直到血掉完为止
  if (p.craze >= 100 && before < 100 && state.phase === 'playing') {
    state.effects.triggerShake(4);
    state.effects.pulse(p.x, p.y, '#6c537d', 2.6);
    pushLog(
      state,
      DEATH_BY_CRAZE[int(state.rng, 0, DEATH_BY_CRAZE.length - 1)],
      'bad',
    );
    pushLog(state, '你还能动。只是每走一步，都有一部分自己留在原地。', 'whisper');
  }
}

function hurtPlayer(state: GameState, raw: number, source: string, craze = 0): void {
  const p = state.player;
  if (state.phase !== 'playing') return;
  if (playerHas(state, 'insight')) {
    p.statuses = p.statuses.filter((s) => s.kind !== 'insight');
    pushLog(state, `你提前看见 ${source} 的手，往旁边让开半步。伤害落空。`, 'good');
    state.effects.float(p.x, p.y - 0.2, '未命中', '#7f9463', 11);
    if (craze) addCraze(state, craze);
    return;
  }
  let dmg = raw - (p.def + armorDefense(p, p.armor) + ringBonus(p, 'def'));
  if (ARMORS[p.armor].craze) addCraze(state, ARMORS[p.armor].craze);
  if (playerHas(state, 'mask')) dmg = Math.ceil(dmg / 2);
  // 「假面」走向：脸挡在你和疼之间，面具生效时再让一层
  if (p.branch === 'mask') dmg -= playerHas(state, 'mask') ? 2 : 1;
  dmg = Math.max(1, Math.round(dmg));
  p.hp -= dmg;
  state.effects.damageToPlayer(p.x, p.y, dmg);
  pushLog(state, `${source}击中你。（-${dmg}）`, 'bad');
  if (craze) addCraze(state, craze);
  if (p.hp <= 0) {
    p.hp = 0;
    state.phase = 'dead';
    state.deathCause = 'hp';
    pushLog(state, DEATH_BY_HP[int(state.rng, 0, DEATH_BY_HP.length - 1)], 'bad');
  }
}

/** 怪物出手：先放它专属的出手特效，再结算伤害。 */
function enemyHurt(state: GameState, enemy: Enemy, raw: number, source: string, craze = 0): void {
  state.effects.enemyStrike(enemy.id, enemy.kind, enemy.x, enemy.y, state.player.x, state.player.y);
  const before = state.player.hp;
  hurtPlayer(state, raw, source, craze);
  const reflect = ARMORS[state.player.armor].reflect ?? 0;
  const close = Math.max(Math.abs(enemy.x - state.player.x), Math.abs(enemy.y - state.player.y)) <= 1;
  if (reflect > 0 && close && state.player.hp < before && state.phase === 'playing' && state.enemies.includes(enemy)) {
    damageEnemy(state, enemy, reflect, '镜银内甲的反刺', false);
  }
}

function healPlayer(state: GameState, amount: number): void {
  const p = state.player;
  const before = p.hp;
  const total = amount + ringBonus(p, 'healing');
  p.hp = Math.min(p.maxHp, p.hp + total);
  if (p.hp > before) state.effects.heal(p.x, p.y, Math.round(p.hp - before));
}

/** 目标此刻看不看得见你：睡着、闲逛、起疑、逃跑的都不算看见，只有正在追你的才算。 */
function canSeePlayer(state: GameState, enemy: Enemy): boolean {
  if (enemy.state !== 'hunting') return false;
  const i = idx(state.map, enemy.x, enemy.y);
  if (state.visible[i] !== 1) return false;
  return lineOfSightEnemy(state.map, enemy.x, enemy.y, state.player.x, state.player.y);
}

/** 同族联动：一只挨打，附近的同类会朝你这边起疑；一只倒下，胆小的会散。 */
/**
 * 起疑：它只知道"那边有动静"，不知道是谁。
 * 记住起疑时站的位置，之后只在原地和门口探头，不会一路追出去。
 */
function becomeSuspicious(_state: GameState, enemy: Enemy, t: Vec, turns = 3): void {
  if (enemy.state !== 'suspicious' || !enemy.anchor) {
    enemy.anchor = { x: enemy.x, y: enemy.y };
  }
  enemy.state = 'suspicious';
  enemy.suspicionTurns = Math.max(enemy.suspicionTurns, turns);
  enemy.heard = { x: t.x, y: t.y };
}

function alertPack(state: GameState, enemy: Enemy, died: boolean): void {
  const def = ENEMIES[enemy.kind];
  if (!def.traits.pack) return;
  let said = false;
  for (const other of state.enemies) {
    if (other.id === enemy.id || other.kind !== enemy.kind) continue;
    const d = Math.max(Math.abs(other.x - enemy.x), Math.abs(other.y - enemy.y));
    if (d > 6) continue;
    if (died && def.traits.flee && chance(state.rng, 0.35)) {
      other.state = 'fleeing';
      other.fleeTurns = 0;
      other.heard = { x: state.player.x, y: state.player.y };
      if (!said) {
        pushLog(state, `${def.name}们炸了窝，四散钻回墙缝。`, 'plain');
        said = true;
      }
      continue;
    }
    if (other.state === 'sleeping') other.state = 'wandering';
    if (other.state === 'wandering') {
      becomeSuspicious(state, other, { x: state.player.x, y: state.player.y }, 4);
    }
  }
}

function damageEnemy(state: GameState, enemy: Enemy, dmg: number, label: string, crit = false): void {
  enemy.hp -= dmg;
  state.effects.damageToEnemy(enemy.x, enemy.y, dmg, crit);
  pushLog(state, `${label}对${ENEMIES[enemy.kind].name}造成 ${dmg} 点伤害。`, 'good');
  // 挨了打就醒：但这一回合只够它转过头来
  if (enemy.state !== 'hunting' && enemy.state !== 'fleeing') {
    enemy.state = 'hunting';
    enemy.react = 1;
    enemy.lostTurns = 0;
    enemy.heard = { x: state.player.x, y: state.player.y };
    state.effects.float(enemy.x, enemy.y, '！', '#e0bd6c', 11);
  }
  alertPack(state, enemy, enemy.hp <= 0);
  if (enemy.hp <= 0) {
    killEnemy(state, enemy);
  }
}

function killEnemy(state: GameState, enemy: Enemy): void {
  state.enemies = state.enemies.filter((e) => e.id !== enemy.id);
  const p = state.player;

  // 心魔倒下：晋升才真正完成，接下来才是选走向
  if (enemy.kind === 'trial_8' || enemy.kind === 'trial_7') {
    state.effects.deathBurst(enemy.x, enemy.y, '#9b83b5');
    completePromotion(state);
    return;
  }

  p.digestion = Math.min(100, p.digestion + (enemy.kind === 'collector' ? 20 : 3));
  // 走向被动：终幕靠杀戮止血，火焰从别人的余温里取灵性
  if (p.branch === 'finale') p.hp = Math.min(p.maxHp, p.hp + 3);
  if (p.branch === 'flame') p.spirit = Math.min(p.maxSpirit, p.spirit + 1);

  const gold = enemy.kind === 'collector' ? 40 : int(state.rng, 1, 6);
  p.gold += gold;
  state.effects.deathBurst(enemy.x, enemy.y);
  state.effects.pickup(enemy.x, enemy.y, `+${gold} 金镑`, true);
  pushLog(state, `${ENEMIES[enemy.kind].name}倒下。你在它身下摸到 ${gold} 金镑。`, 'good');
  recordKill(enemy.kind);

  // 泪珠只从真正经历过晋升的东西身上凝结；精英有很小的概率留下
  if (enemy.kind === 'beggar' || enemy.kind === 'puppet') {
    if (chance(state.rng, 0.18)) {
      addToInventory(state, 'material', 1, undefined, 'tear');
      state.effects.float(enemy.x, enemy.y, '凝住的泪珠', '#8fb3a6', 12);
      pushLog(state, '它的眼眶里掉出一颗温热的硬东西。你认得这是配方上写的那一味。', 'good');
    }
  }

  if (enemy.kind === 'collector') {
    state.bossDead = true;
    state.effects.triggerShake(7);
    state.effects.burst(enemy.x + 0.5, enemy.y + 0.5, '#e0bd6c', 18, 3);
    addToInventory(state, 'material', 1, undefined, 'tear');
    addToInventory(state, 'material', 1, undefined, 'stardust');
    pushLog(state, '账本落地，摊开在最后一页。上面是你的名字，被划掉了。', 'system');
    pushLog(state, '夹层里滚出两样东西：一颗凝住的泪珠，和一小撮会发光的星尘。', 'good');
    if (!p.recipes.includes('magician')) {
      p.recipes.push('magician');
      pushLog(state, '账页背面抄着一份完整的魔药配比，你把它折好收进内袋。（学会：魔术师魔药图纸）', 'system');
    }
    pushLog(state, '门锁自己弹开。楼梯在房间另一头，安静地等着。', 'good');
  }
}

/** 心魔倒下后：序列真正提高，并打开走向选择。 */
function completePromotion(state: GameState): void {
  const trial = state.promotion;
  if (!trial) return;
  const p = state.player;
  const target = trial.seq;
  state.promotion = null;
  p.seq = target;
  p.maxSpirit += 3;
  p.spirit = p.maxSpirit;
  p.maxHp += 6;
  p.hp = Math.min(p.maxHp, p.hp + 10);
  p.atk += 1;
  p.pendingChoice = target;
  state.effects.promotion(p.x, p.y, target === 8 ? '#9b83b5' : '#e0bd6c');
  state.effects.float(p.x, p.y, `序列 ${target}`, '#e0bd6c', 18, 1400);
  pushLog(state, '心魔把手伸向你，然后从指尖开始散成灰。', 'good');
  pushLog(
    state,
    `魔药终于落到该落的地方。你现在是序列 ${target}·${target === 8 ? '小丑' : '魔术师'}。`,
    'system',
  );
  pushLog(state, '身体里多出两条走法。选一条，另一条就永远关上了。', 'warn');
}

/** 在玩家附近找一块能站稳的空地。找不到就不开始考核，别让药白喝。 */
function trialSpot(state: GameState): Vec | null {
  const p = state.player;
  for (let r = 1; r <= 4; r++) {
    const candidates: Vec[] = [];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = p.x + dx;
        const y = p.y + dy;
        if (!isWalkable(state.map, x, y)) continue;
        if (occupied(state, x, y)) continue;
        candidates.push({ x, y });
      }
    }
    if (candidates.length > 0) return candidates[int(state.rng, 0, candidates.length - 1)];
  }
  return null;
}

/** 放出心魔，并把晋升考核登记在案。 */
function spawnTrial(state: GameState, seq: 8 | 7, spot: Vec): void {
  const p = state.player;
  const kind: EnemyKind = seq === 8 ? 'trial_8' : 'trial_7';
  const trial = spawnEnemy(state, kind, spot.x, spot.y);
  trial.state = 'hunting';
  trial.react = 1;
  trial.heard = { x: p.x, y: p.y };
  trial.anchor = { x: p.x, y: p.y };
  state.promotion = { seq, trialId: trial.id, turns: 0 };
  state.effects.triggerShake(5);
  state.effects.float(spot.x, spot.y, ENEMIES[kind].name, '#9b83b5', 13, 1200);
  pushLog(state, `药液在胃里立起来。${ENEMIES[kind].name}从墙角走出来，穿着你还没穿上的那张脸。`, 'whisper');
  pushLog(state, '晋升考核开始：把它打散，你才真正成为下一个序列。', 'warn');
}

function addToInventory(
  state: GameState,
  kind: ItemKind,
  amount = 1,
  seq?: Sequence,
  material?: MaterialId,
): void {
  const inv = state.player.inventory;
  const existing = inv.find((s) => s.kind === kind && s.seq === seq && s.material === material);
  if (existing) existing.amount += amount;
  else inv.push({ kind, amount, seq, material });
}

/** 从背包使用一件消耗品。返回是否真正使用（占一回合）。 */
export function useItem(state: GameState, kind: ItemKind): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  const stack = p.inventory.find((s) => s.kind === kind);
  if (!stack || stack.amount <= 0) return false;
  const info = describeItem(kind);
  if (kind === 'heal') {
    if (p.hp >= p.maxHp) {
      pushLog(state, '伤口已经合上了，这管药先留着。', 'plain');
      return false;
    }
    stack.amount -= 1;
    healPlayer(state, 18);
    state.effects.cast(p.x, p.y, '#7f9463');
    pushLog(state, `你灌下${info.name}，喉咙里一股铁锈味。（+18 生命）`, 'good');
  } else if (kind === 'sedative') {
    stack.amount -= 1;
    addCraze(state, -35);
    state.effects.float(p.x, p.y, '失控 -35', '#9b83b5', 11);
    state.effects.cast(p.x, p.y, '#9b83b5');
    pushLog(state, `${info.name}顺着舌根化开。心跳慢下来，低语退远了一点。（失控 -35）`, 'good');
  } else if (kind === 'candle') {
    stack.amount -= 1;
    const before = p.candle;
    p.candle = Math.min(100, p.candle + 60);
    state.effects.float(p.x, p.y, `烛火 +${Math.round(p.candle - before)}`, '#e0bd6c', 11);
    state.effects.pulse(p.x, p.y, '#e0bd6c', 1.4);
    pushLog(state, `你点了新的一截白烛。光重新铺开。（烛火 +${Math.round(p.candle - before)}）`, 'good');
  } else if (kind === 'whetstone') {
    const level = weaponLevel(p, p.weapon);
    if (p.weapon === 'fists' || level >= MAX_GEAR_LEVEL) {
      pushLog(state, p.weapon === 'fists' ? '先装备一把武器，再使用附魔磨刀石。' : '这把武器已经强化到 +3。', 'plain');
      return false;
    }
    stack.amount -= 1;
    p.weaponLevels[p.weapon] = level + 1;
    state.effects.cast(p.x, p.y, '#e0bd6c');
    pushLog(state, `你把符文磨进${WEAPONS[p.weapon].name}。伤害永久 +2。（当前 +${level + 1}）`, 'good');
  } else if (kind === 'ward') {
    const level = armorLevel(p, p.armor);
    if (p.armor === 'clothes' || level >= MAX_GEAR_LEVEL) {
      pushLog(state, p.armor === 'clothes' ? '先穿上一件护甲，再织入银线护甲符。' : '这件护甲已经强化到 +3。', 'plain');
      return false;
    }
    stack.amount -= 1;
    p.armorLevels[p.armor] = level + 1;
    state.effects.cast(p.x, p.y, '#8fb3a6');
    pushLog(state, `银线没入${ARMORS[p.armor].name}。减伤永久 +1。（当前 +${level + 1}）`, 'good');
  } else if (kind === 'vigor') {
    stack.amount -= 1;
    p.maxHp += 6;
    healPlayer(state, 6);
    state.effects.cast(p.x, p.y, '#b6473a');
    pushLog(state, '合剂沿着血管烧过去。本局生命上限 +6，并恢复生命。', 'good');
  } else if (kind === 'clarity') {
    stack.amount -= 1;
    p.maxSpirit += 4;
    p.spirit = Math.min(p.maxSpirit, p.spirit + 4);
    state.effects.cast(p.x, p.y, '#5d8a7e');
    pushLog(state, '蒸馏液让纷乱的念头排成一线。本局灵性上限 +4，灵性 +4。', 'good');
  } else {
    return false;
  }
  p.inventory = p.inventory.filter((s) => s.amount > 0);
  endTurn(state, 2);
  return true;
}

function pickUp(state: GameState, item: GroundItem): void {
  const p = state.player;
  switch (item.kind) {
    case 'heal':
    case 'sedative':
    case 'candle':
    case 'whetstone':
    case 'ward':
    case 'vigor':
    case 'clarity': {
      addToInventory(state, item.kind, item.amount);
      const name = itemLabel(item.kind);
      state.effects.pickup(item.x, item.y, `+${item.amount} ${name}`);
      pushLog(state, `你捡起${name}，塞进怀里。（按 I 打开背包）`, 'good');
      break;
    }
    case 'weapon': {
      if (!item.weapon) break;
      if (p.weapons.includes(item.weapon)) {
        pushLog(state, `又是一把${WEAPONS[item.weapon].name}。你手上已经有一把了。`, 'plain');
        return;
      }
      p.weapons.push(item.weapon);
      if (item.level) p.weaponLevels[item.weapon] = Math.max(weaponLevel(p, item.weapon), item.level);
      const w = WEAPONS[item.weapon];
      state.effects.pickup(item.x, item.y, w.name, true);
      pushLog(state, `你捡起${w.name}。${w.desc}（按 B 打开装备面板换上）`, 'good');
      break;
    }
    case 'armor': {
      if (!item.armor) break;
      if (p.armors.includes(item.armor)) {
        pushLog(state, `这件${ARMORS[item.armor].name}你已经有了一件。`, 'plain');
        return;
      }
      p.armors.push(item.armor);
      if (item.level) p.armorLevels[item.armor] = Math.max(armorLevel(p, item.armor), item.level);
      const a = ARMORS[item.armor];
      state.effects.pickup(item.x, item.y, a.name, true);
      pushLog(state, `你捡起${a.name}。${a.desc}（按 I 打开装备面板换上）`, 'good');
      break;
    }
    case 'ring': {
      if (!item.ring) break;
      if (ownsRing(state, item.ring)) {
        pushLog(state, `你已经有一枚${RINGS[item.ring].name}，这枚先留在地上。`, 'plain');
        return;
      }
      p.ringInventory.push(item.ring);
      const ring = RINGS[item.ring];
      state.effects.pickup(item.x, item.y, ring.name, true);
      pushLog(state, `你捡起${ring.name}。${ring.desc}`, 'good');
      break;
    }
    case 'material': {
      if (!item.material) break;
      addToInventory(state, 'material', item.amount, undefined, item.material);
      const name = MATERIAL_NAMES[item.material];
      state.effects.pickup(item.x, item.y, `+${item.amount} ${name}`);
      pushLog(state, `你捡起${name}，用油纸包好。（按 I 查看材料与配方）`, 'good');
      break;
    }
    case 'gold': {
      p.gold += item.amount;
      state.effects.pickup(item.x, item.y, `+${item.amount} 金镑`, true);
      pushLog(state, `你在砖缝里摸到 ${item.amount} 金镑。上面的头像不是现任国王。`, 'plain');
      break;
    }
    case 'lore': {
      if (!item.lore) break;
      const lore = LORE[item.lore];
      if (!p.lore.includes(item.lore)) p.lore.push(item.lore);
      state.pendingLore = item.lore;
      state.effects.pickup(item.x, item.y, lore.title, true);
      state.effects.cast(item.x, item.y, '#e0bd6c');
      pushLog(state, `你展开《${lore.title}》。墨迹没有干，像刚有人写完。`, 'system');
      break;
    }
    case 'relic': {
      if (!item.relic) break;
      if (p.relics.includes(item.relic) || p.relicBox.includes(item.relic)) {
        pushLog(state, `又是一具同一件封印物的仿制品。它不认你。`, 'plain');
        return;
      }
      p.relics.push(item.relic);
      const relic = RELICS[item.relic];
      if (relic.charges) p.relicCharges[item.relic] = item.charges ?? relic.charges;
      state.effects.pickup(item.x, item.y, relic.name, true);
      state.effects.cast(item.x, item.y, relic.mode === 'curse' ? '#6c537d' : '#e0bd6c');
      pushLog(state, `你拿起${relic.name}。${relic.effect}${relic.drawback}`, 'system');
      if (item.relic === 'doll') addCraze(state, 10);
      if (item.relic === 'hair') {
        p.maxSpirit = Math.max(8, p.maxSpirit - 4);
        p.spirit = Math.min(p.spirit, p.maxSpirit);
      }
      if (relic.mode === 'curse') {
        state.effects.triggerShake(3);
        pushLog(state, '它在你手上收紧了一格。取不下来了。', 'bad');
        if (item.relic === 'ring') triggerMystery(state, 'watched', relic.name);
      }
      break;
    }
    case 'potion': {
      if (p.potion !== null) {
        pushLog(state, `你怀里已经有一瓶没喝的魔药。这瓶先留在地上。`, 'plain');
        return;
      }
      p.potion = item.seq ?? null;
      p.hasPotion = true;
      const name = POTION_NAMES[item.seq ?? 8];
      state.effects.pickup(item.x, item.y, name, true);
      state.effects.cast(item.x, item.y, '#9b83b5');
      pushLog(state, `你捡起${name}。玻璃瓶是温的，像刚从谁手里拿出来。`, 'system');
      break;
    }
  }
  state.items = state.items.filter((i) => i.id !== item.id);
}

function stepOn(state: GameState): void {
  const item = itemAt(state, state.player.x, state.player.y);
  if (item) pickUp(state, item);
  const bones = state.bones.find((b) => !b.looted && b.x === state.player.x && b.y === state.player.y);
  if (bones) lootBones(state, bones);
  triggerTrap(state);
  const tile = tileAt(state.map, state.player.x, state.player.y);
  if (tile?.kind === 'stairs') {
    pushLog(state, '石阶向下。按 E，或者点「向下」。', 'system');
  }
  checkBossIntro(state);
}

/** 踩中的陷阱：各有各的疼法，触发一次就废了 */
function triggerTrap(state: GameState): void {
  const p = state.player;
  const trap = state.traps.find((t) => t.armed && t.x === p.x && t.y === p.y);
  if (!trap) return;
  trap.armed = false;
  trap.revealed = true;

  if (trap.kind === 'spike') {
    state.effects.triggerShake(3);
    state.effects.burst(p.x + 0.5, p.y + 0.5, '#9a907c', 10, 2);
    hurtPlayer(state, 12, '地刺', 3);
    pushLog(state, '地板塌下去半寸，铁刺从缝里弹出来。', 'bad');
  } else if (trap.kind === 'snare') {
    state.effects.triggerShake(2);
    hurtPlayer(state, 5, '捕兽夹', 2);
    addStatus(state, 'bleed', 4, 2);
    pushLog(state, '脚下的钢齿咬住了你的小腿。走一步，它就更紧一点。', 'bad');
  } else {
    state.effects.burst(p.x + 0.5, p.y + 0.5, '#5b6c4f', 12, 2);
    addStatus(state, 'poison', 5, 3);
    addCraze(state, 8);
    pushLog(state, '砖缝里冒出一股甜得发腻的雾。你吸了一口，就不太确定自己是谁了。', 'bad');
  }
}

/** 翻骸骨堆：大多数时候能摸出点东西，少数时候只剩一句遗言 */
function lootBones(state: GameState, bones: Bones): void {
  bones.looted = true;
  const p = state.player;
  const corpse = p.background === 'corpse';
  const roll = int(state.rng, 0, 99);
  if (roll < 55) {
    const gold = Math.round(int(state.rng, 6, 18) * (corpse ? 1.5 : 1));
    p.gold += gold;
    state.effects.float(p.x, p.y, `+${gold} 金镑`, '#e0bd6c', 11);
    pushLog(state, `你从骨头缝里抠出 ${gold} 金镑。他还攥着，只是手已经松了。`, 'good');
  } else if (roll < 80) {
    const kind = pick(state.rng, ['heal', 'sedative', 'candle'] as ItemKind[]);
    addToInventory(state, kind, 1);
    const info = describeItem(kind);
    state.effects.pickup(p.x, p.y, info.name);
    pushLog(state, `他怀里还塞着一样东西：${info.name}。`, 'good');
  } else if (roll < 92 && !corpse) {
    state.effects.burst(p.x + 0.5, p.y + 0.5, '#5b6c4f', 10, 2);
    addStatus(state, 'poison', 3, 3);
    pushLog(state, '你刚碰到他的肋骨，就有东西顺着指尖钻进来了。', 'bad');
  } else {
    pushLog(state, '只剩一堆没有名字的骨头。你替他把眼窝合上。', 'plain');
  }
}

/** 走近就看得出地板的松动；开着灵视时看得更远。 */
function revealNearbyTraps(state: GameState): void {
  const p = state.player;
  const range = state.player.statuses.some((s) => s.kind === 'sight') ? 5 : 2;
  for (const t of state.traps) {
    if (!t.armed || t.revealed) continue;
    const d = Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y));
    if (d <= range) {
      t.revealed = true;
      state.effects.float(t.x, t.y, '？', '#9a907c', 9);
    }
  }
}

/** 玩家走近收账人时，放一次入场演出：它先醒来，门在身后合上。 */
function checkBossIntro(state: GameState): void {
  if (state.bossIntro) return;
  const boss = state.enemies.find((e) => e.kind === 'collector');
  if (!boss) return;
  const p = state.player;
  const d = Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y));
  if (d > 7) return;

  state.bossIntro = true;
  boss.state = 'hunting';
  boss.react = 0;
  boss.lostTurns = 0;
  state.effects.triggerShake(5);
  state.effects.cast(boss.x, boss.y, '#b6473a');
  pushLog(state, '背后的门自己合上了。锁舌落下去的声音，比你心跳还清楚。', 'warn');
  pushLog(state, '收账人抬起头。他没有五官，脸上只有一行行还没结清的账。', 'whisper');
  triggerMystery(state, 'watched', '收账人的账本');
}

export function movePlayer(state: GameState, dx: number, dy: number): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  const nx = p.x + dx;
  const ny = p.y + dy;
  const enemy = state.enemies.find((e) => e.x === nx && e.y === ny);
  if (enemy) {
    attackWithWeapon(state, enemy);
    endTurn(state, 6);
    return true;
  }
  // 长柄与远程武器：沿这个方向打到射程内第一个敌人，中途被墙挡住就打不到
  const reach = WEAPONS[p.weapon].range;
  if (reach >= 2) {
    for (let d = 2; d <= reach; d++) {
      const tx = p.x + dx * d;
      const ty = p.y + dy * d;
      if (!isWalkable(state.map, tx, ty)) break;
      const far = state.enemies.find((e) => e.x === tx && e.y === ty);
      if (far) {
        attackWithWeapon(state, far);
        endTurn(state, 6);
        return true;
      }
    }
  }
  if (!isWalkable(state.map, nx, ny)) return false;
  p.x = nx;
  p.y = ny;
  state.effects.step(0, dx, dy);
  stepOn(state);
  const tile = tileAt(state.map, p.x, p.y);
  // 生活区：门就是门。踩上去就进屋，踩到出口就回到街上，不占用回合。
  if (state.floor === 0 && tile) {
    if (tile.exit) {
      leaveShop(state);
      return true;
    }
    if (tile.shop) {
      enterShop(state, tile.shop);
      return true;
    }
  }
  // 踩过门框会响得比脚步更远一点
  endTurn(state, tile?.kind === 'door' ? 4 : 3);
  return true;
}

function attackWithWeapon(state: GameState, enemy: Enemy): void {
  const p = state.player;
  const crit = playerHas(state, 'insight');
  if (crit) p.statuses = p.statuses.filter((s) => s.kind !== 'insight');
  const dx = Math.sign(enemy.x - p.x);
  const dy = Math.sign(enemy.y - p.y);
  const weapon = WEAPONS[p.weapon];
  state.effects.playerAttack(weapon.attack, dx, dy);
  const color = weapon.rarity === '非凡' ? weapon.id === 'whisper_blade' ? '#9b83b5' : '#e0bd6c' : '#e8dfc6';
  if (weapon.attack === 'shot') {
    state.effects.muzzle(p.x, p.y, dx, dy);
    state.effects.streak(p.x, p.y, enemy.x, enemy.y, color);
  } else if (weapon.attack === 'pulse') {
    state.effects.pulse(p.x, p.y, '#5d8a7e', 2.4);
    state.effects.streak(p.x, p.y, enemy.x, enemy.y, '#5d8a7e');
  } else if (weapon.attack === 'thrust') {
    state.effects.thrust(p.x, p.y, enemy.x, enemy.y, color);
  } else {
    state.effects.slash(p.x, p.y, dx, dy, color, weapon.attack === 'smash' ? 2 : weapon.id === 'rapier' ? 0.7 : 1);
    if (weapon.attack === 'smash') state.effects.triggerShake(4);
  }
  state.effects.enemyHit(enemy.id, dx, dy);
  const unseen = !canSeePlayer(state, enemy) && enemy.kind !== 'collector';
  const pierce = weapon.pierce ?? 0;
  const targetDef = unseen ? 0 : Math.max(0, enemy.def - pierce);
  let dmg = p.atk + weaponDamage(p, p.weapon) + ringBonus(p, 'atk') + int(state.rng, 0, 2) + (ownsPassive(state, 'ring') ? 2 : 0) - targetDef;
  // 「纸牌」走向：距离越远，牌越准
  if (p.branch === 'cards' && weapon.range >= 3) dmg += 2;
  if (crit) dmg *= 2;
  if (unseen) dmg = Math.ceil(dmg * 1.5);
  if (unseen && p.background === 'thief') dmg += 1;
  dmg = Math.max(1, dmg);
  if (weapon.craze) addCraze(state, weapon.craze);
  if (unseen) {
    state.effects.float(enemy.x, enemy.y, '偷袭', '#e0bd6c', 12);
    state.effects.triggerShake(2);
    pushLog(state, '它还没把你看清。', 'good');
  }
  const label = unseen
    ? `你从它没看见的角度把${weapon.name}送进去。`
    : crit
      ? `你从预见的缝隙里把${weapon.name}送进去。`
      : `你的${weapon.name}命中。`;
  damageEnemy(state, enemy, dmg, label, crit || unseen);

  if (weapon.bleed && enemy.hp > 0) {
    const old = enemy.statuses.find((s) => s.kind === 'bleed');
    if (old) old.turns = Math.max(old.turns, weapon.bleed);
    else enemy.statuses.push({ kind: 'bleed', turns: weapon.bleed, power: 2 });
    state.effects.float(enemy.x, enemy.y, `流血 ${weapon.bleed}`, '#b6473a', 11);
  }
  if (weapon.cleave) {
    const others = state.enemies
      .filter((other) => other.id !== enemy.id && Math.max(Math.abs(other.x - enemy.x), Math.abs(other.y - enemy.y)) <= 1)
      .slice(0, weapon.cleave);
    for (const other of others) {
      state.effects.slash(p.x, p.y, Math.sign(other.x - p.x), Math.sign(other.y - p.y), color, 1.4);
      damageEnemy(state, other, Math.max(1, Math.floor(dmg * 0.55)), '沉重的横扫波及', false);
    }
  }
  if (weapon.chain) {
    const others = state.enemies
      .filter((other) => other.id !== enemy.id && Math.max(Math.abs(other.x - enemy.x), Math.abs(other.y - enemy.y)) <= 3)
      .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))
      .slice(0, weapon.chain);
    for (const other of others) {
      state.effects.streak(enemy.x, enemy.y, other.x, other.y, '#8fc7d8');
      damageEnemy(state, other, 4, '雷嗣电弧跳跃，无视护甲', false);
    }
  }
  p.digestion = Math.min(100, p.digestion + 1);
}

/** 换武器/护甲：不占回合，但只能在面板里慢慢挑 */
export function equipWeapon(state: GameState, id: WeaponId): boolean {
  const p = state.player;
  if (!p.weapons.includes(id) || p.weapon === id) return false;
  p.weapon = id;
  state.effects.pulse(p.x, p.y, '#e0bd6c', 1.3);
  state.effects.float(p.x, p.y, WEAPONS[id].name, '#e0bd6c', 11);
  pushLog(state, `你换上了${WEAPONS[id].name}。手感和刚才不一样了。`, 'system');
  return true;
}

export function equipArmor(state: GameState, id: ArmorId): boolean {
  const p = state.player;
  if (!p.armors.includes(id) || p.armor === id) return false;
  p.armor = id;
  state.effects.pulse(p.x, p.y, '#5d8a7e', 1.3);
  state.effects.float(p.x, p.y, ARMORS[id].name, '#5d8a7e', 11);
  pushLog(state, `你换上了${ARMORS[id].name}。`, 'system');
  return true;
}

export function unequipWeapon(state: GameState): boolean {
  const p = state.player;
  if (p.weapon === 'fists') return false;
  pushLog(state, `你收起${gearName(WEAPONS[p.weapon].name, weaponLevel(p, p.weapon))}，现在空手。`, 'system');
  p.weapon = 'fists';
  return true;
}

export function unequipArmor(state: GameState): boolean {
  const p = state.player;
  if (p.armor === 'clothes') return false;
  pushLog(state, `你脱下${gearName(ARMORS[p.armor].name, armorLevel(p, p.armor))}，只剩便服。`, 'system');
  p.armor = 'clothes';
  return true;
}

function putGround(state: GameState, item: Omit<GroundItem, 'id' | 'x' | 'y' | 'amount'> & { amount?: number }): void {
  const id = state.items.reduce((max, ground) => Math.max(max, ground.id), 0) + 1;
  state.items.push({ ...item, id, x: state.player.x, y: state.player.y, amount: item.amount ?? 1 });
}

/** 每次丢一份；不会删除装备成长，走开后回来还能捡起。 */
export function dropInventoryItem(state: GameState, kind: ItemKind, material?: MaterialId): boolean {
  const p = state.player;
  const stack = p.inventory.find((s) => s.kind === kind && (!material || s.material === material));
  if (!stack || stack.amount <= 0 || ['gold', 'weapon', 'armor', 'ring', 'relic', 'potion', 'lore'].includes(kind)) return false;
  stack.amount -= 1;
  p.inventory = p.inventory.filter((s) => s.amount > 0);
  putGround(state, { kind, amount: 1, material: stack.material, seq: stack.seq });
  pushLog(state, `你把一份${kind === 'material' && stack.material ? MATERIAL_NAMES[stack.material] : itemLabel(kind)}放在脚下。`, 'plain');
  return true;
}

export function dropPotion(state: GameState): boolean {
  const p = state.player;
  if (p.potion === null) return false;
  const seq = p.potion;
  p.potion = null;
  putGround(state, { kind: 'potion', seq });
  pushLog(state, `你把${POTION_NAMES[seq]}封好，放在脚下。`, 'plain');
  return true;
}

export function dropWeapon(state: GameState, id: WeaponId): boolean {
  const p = state.player;
  if (id === 'fists' || !p.weapons.includes(id)) return false;
  const level = weaponLevel(p, id);
  p.weapons = p.weapons.filter((weapon) => weapon !== id);
  if (p.weapon === id) p.weapon = 'fists';
  putGround(state, { kind: 'weapon', weapon: id, level });
  pushLog(state, `你把${gearName(WEAPONS[id].name, level)}放在脚下。`, 'plain');
  return true;
}

export function dropArmor(state: GameState, id: ArmorId): boolean {
  const p = state.player;
  if (id === 'clothes' || !p.armors.includes(id)) return false;
  const level = armorLevel(p, id);
  p.armors = p.armors.filter((armor) => armor !== id);
  if (p.armor === id) p.armor = 'clothes';
  putGround(state, { kind: 'armor', armor: id, level });
  pushLog(state, `你把${gearName(ARMORS[id].name, level)}放在脚下。`, 'plain');
  return true;
}

export function dropRelic(state: GameState, id: RelicId): boolean {
  const p = state.player;
  const def = RELICS[id];
  if (def.mode === 'curse') {
    pushLog(state, `${def.name}缠着你不放。只能去圣堂净化。`, 'bad');
    return false;
  }
  const carried = p.relics.includes(id);
  if (!carried && !p.relicBox.includes(id)) return false;
  p.relics = p.relics.filter((relic) => relic !== id);
  p.relicBox = p.relicBox.filter((relic) => relic !== id);
  const charges = p.relicCharges[id];
  delete p.relicCharges[id];
  if (id === 'hair') {
    p.maxSpirit += 4;
    p.spirit = Math.min(p.maxSpirit, p.spirit + 4);
  }
  putGround(state, { kind: 'relic', relic: id, charges });
  pushLog(state, `你把${def.name}留在脚下。它与你的联系断开了。`, 'plain');
  return true;
}

export function ownsRing(state: GameState, id: RingId): boolean {
  const p = state.player;
  return p.ringInventory.includes(id) || p.rings.includes(id);
}

export function equipRing(state: GameState, id: RingId, requestedSlot?: number): boolean {
  const p = state.player;
  if (!p.ringInventory.includes(id)) return false;
  const slot = requestedSlot ?? p.rings.findIndex((ring) => ring === null);
  if (slot < 0 || slot > 1) {
    pushLog(state, '两个戒指槽都占着。先卸下一枚。', 'plain');
    return false;
  }
  const replaced = p.rings[slot];
  p.ringInventory = p.ringInventory.filter((ring) => ring !== id);
  if (replaced) p.ringInventory.push(replaced);
  p.rings[slot] = id;
  pushLog(state, `你把${RINGS[id].name}戴到${slot === 0 ? '左' : '右'}手。${RINGS[id].desc}`, 'system');
  return true;
}

export function unequipRing(state: GameState, slot: number): boolean {
  const p = state.player;
  if (slot < 0 || slot > 1 || !p.rings[slot]) return false;
  const id = p.rings[slot]!;
  p.rings[slot] = null;
  p.ringInventory.push(id);
  pushLog(state, `你取下${RINGS[id].name}。它的加成已经失效。`, 'system');
  return true;
}

export function dropRing(state: GameState, id: RingId): boolean {
  const p = state.player;
  const slot = p.rings.indexOf(id);
  const carried = p.ringInventory.includes(id);
  if (slot < 0 && !carried) return false;
  if (slot >= 0) p.rings[slot] = null;
  else p.ringInventory = p.ringInventory.filter((ring) => ring !== id);
  putGround(state, { kind: 'ring', ring: id });
  pushLog(state, `你把${RINGS[id].name}放在脚下。`, 'plain');
  return true;
}

export function materialCount(state: GameState, id: MaterialId): number {
  return state.player.inventory
    .filter((s) => s.kind === 'material' && s.material === id)
    .reduce((n, s) => n + s.amount, 0);
}

export function hasRecipe(state: GameState, recipeId: string): boolean {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return false;
  if (!r.blueprint) return true;
  return state.player.recipes.includes(recipeId);
}

export function canCraft(state: GameState, recipeId: string): boolean {
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return false;
  if (!hasRecipe(state, recipeId)) return false;
  return r.need.every((n) => materialCount(state, n.material) >= n.n);
}

/** 按配方把材料熬成魔药 / 合剂。不占回合，只能在面板里慢慢弄。 */
export function craft(state: GameState, recipeId: string): boolean {
  if (state.phase !== 'playing') return false;
  const r = RECIPES.find((x) => x.id === recipeId);
  if (!r) return false;
  if (!hasRecipe(state, recipeId)) {
    pushLog(state, '你只知道它大概要什么，具体配比还差一张图纸。只能盲配。', 'bad');
    return false;
  }
  if (!canCraft(state, recipeId)) {
    pushLog(state, '材料不够。还差几样。', 'plain');
    return false;
  }
  if (r.out.kind === 'potion' && state.player.potion !== null) {
    pushLog(state, '你怀里已经有一瓶魔药了。先喝掉或者用掉它。', 'plain');
    return false;
  }

  for (const n of r.need) {
    let left = n.n;
    for (const s of state.player.inventory) {
      if (left <= 0) break;
      if (s.kind !== 'material' || s.material !== n.material) continue;
      const take = Math.min(s.amount, left);
      s.amount -= take;
      left -= take;
    }
  }
  state.player.inventory = state.player.inventory.filter((s) => s.amount > 0);

  if (r.out.kind === 'potion') {
    state.player.potion = r.out.seq ?? null;
    state.player.potionFlawed = false;
    pushLog(state, `材料在碗底沉下去，留下${r.name}。它自己在轻轻晃。`, 'system');
  } else {
    addToInventory(state, r.out.kind, r.out.amount);
    pushLog(state, `你按配方熬出 ${r.out.amount} 份${r.name}。`, 'good');
  }
  state.effects.cast(state.player.x, state.player.y, '#9b83b5');
  return true;
}

/**
 * 盲配：不看图纸，把三份材料倒进锅里。
 * 可能熬出真药，也可能把自己搭进去——这就是非凡世界的入场费。
 */
export function blindBrew(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  if (p.potion !== null) {
    pushLog(state, '你怀里已经有一瓶药。先把这瓶处理掉。', 'plain');
    return false;
  }
  const have = p.inventory.filter((s) => s.kind === 'material' && s.amount > 0);
  const total = have.reduce((n, s) => n + s.amount, 0);
  if (total < 3) {
    pushLog(state, '锅底太干净了。盲配至少要三份材料。', 'bad');
    return false;
  }

  // 先拿最常见、最便宜的材料，别让盲配把稀有货一口吃光
  const order: MaterialId[] = ['ash', 'salt', 'herb', 'moon', 'blood', 'ink', 'tear', 'stardust'];
  let left = 3;
  for (const id of order) {
    while (left > 0) {
      const stack = p.inventory.find((s) => s.kind === 'material' && s.material === id && s.amount > 0);
      if (!stack) break;
      stack.amount -= 1;
      left -= 1;
    }
    if (left === 0) break;
  }
  p.inventory = p.inventory.filter((s) => s.amount > 0);

  const roll = int(state.rng, 0, 99);
  state.effects.cast(p.x, p.y, '#9b83b5');
  state.effects.burst(p.x + 0.5, p.y + 0.5, '#9b83b5', 12, 2.2);

  if (roll < 6) {
    p.hp = 0;
    state.phase = 'dead';
    state.deathCause = 'potion';
    state.effects.triggerShake(7);
    pushLog(state, '三份材料在锅里变成一张嘴。它先尝了尝，然后把你整个人咽了下去。', 'bad');
    return true;
  }
  if (roll < 20) {
    p.monster = true;
    p.skills = [];
    p.atk += 4;
    p.maxHp += 20;
    p.hp = Math.min(p.maxHp, p.hp + 20);
    p.craze = Math.max(p.craze, 45);
    state.effects.triggerShake(6);
    pushLog(state, '药没有把你送上去，而是把你按了下去。你的影子站起来，替你接过了身体。', 'whisper');
    pushLog(state, '你成了半疯者：攻击 +4、生命上限 +20，但再也用不出非凡技能，失控会一直往上爬。', 'bad');
    return true;
  }
  if (roll < 45) {
    const next = nextSequence(p.seq);
    if (!next) {
      addCraze(state, 12);
      pushLog(state, '锅里的东西成了，但你已经没有下一个序列可去了。药自己蒸发掉了。', 'plain');
      return true;
    }
    p.potion = next;
    p.potionFlawed = true;
    pushLog(state, `你熬出一瓶浑的${POTION_NAMES[next]}，瓶底有没化开的絮状物。喝下去会付代价。`, 'whisper');
    return true;
  }
  if (roll < 80) {
    const next = nextSequence(p.seq);
    if (!next) {
      addCraze(state, 8);
      pushLog(state, '药成了，但你已经在序列的尽头。它安静地在锅里冷掉。', 'plain');
      return true;
    }
    p.potion = next;
    p.potionFlawed = false;
    pushLog(state, `锅里的颜色忽然对上了。你熬出一瓶真正的${POTION_NAMES[next]}。`, 'good');
    return true;
  }
  const dmg = Math.min(p.hp - 1, 12);
  p.hp = Math.max(1, p.hp - 12);
  addCraze(state, 22);
  state.effects.triggerShake(4);
  pushLog(state, `锅炸了。${dmg > 0 ? `碎片割进手臂（-${dmg}），` : ''}蒸汽里全是没成形的低语。（失控 +22）`, 'bad');
  return true;
}

export function waitTurn(state: GameState): void {
  if (state.phase !== 'playing') return;
  // 失控满的时候站着不动是最坏的选择：数呼吸也压不下去
  if (state.player.craze < 100) {
    addCraze(state, -3);
    pushLog(state, '你靠墙站了一会儿，数自己的心跳。', 'plain');
  } else {
    pushLog(state, '你试着数呼吸，数到第七下，听见有人在替你数。', 'whisper');
  }
  endTurn(state, 1);
}

function enemyAtk(state: GameState, enemy: Enemy): number {
  const doll = ownsPassive(state, 'doll') ? 2 : 0;
  return Math.max(1, enemy.atk - doll);
}

/** 第一次看清你：只来得及转头。这一回合它不出手，把先手让给玩家。 */
function spotPlayer(state: GameState, enemy: Enemy, name: string, woke: boolean): void {
  enemy.state = 'hunting';
  enemy.lostTurns = 0;
  enemy.heard = { x: state.player.x, y: state.player.y };
  enemy.react = 1;
  state.effects.float(enemy.x, enemy.y, '！', '#e0bd6c', 12);
  pushLog(state, woke ? `${name}醒了，但还没看清。` : `${name}看见你了。`, 'warn');
}

function enemyTurn(state: GameState, enemy: Enemy, dist: Map<number, number>): void {
  const p = state.player;
  const def = ENEMIES[enemy.kind];
  const tr = def.traits;
  const bleed = enemy.statuses.find((s) => s.kind === 'bleed');
  if (bleed) {
    enemy.hp -= bleed.power;
    bleed.turns -= 1;
    state.effects.damageToEnemy(enemy.x, enemy.y, bleed.power, false);
    pushLog(state, `${def.name}伤口里的低语继续往外渗血。（-${bleed.power}）`, 'plain');
    if (enemy.hp <= 0) { killEnemy(state, enemy); return; }
  }
  enemy.statuses = enemy.statuses.filter((s) => s.turns > 0);

  // 迟钝的种族隔一回合才动一次
  if (tr.slow) {
    if (enemy.slowTick) {
      enemy.slowTick = false;
      return;
    }
    enemy.slowTick = true;
  }

  const i = idx(state.map, enemy.x, enemy.y);
  const pathD = dist.get(i) ?? Infinity;
  const cheb = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
  const hair = ownsPassive(state, 'hair') ? 2 : 0;
  const aggro = Math.max(2, def.aggro - hair);
  // 门对活物是不透明的：你贴着门缝能看见它，它看不见你
  const sees = state.visible[i] === 1 && cheb <= aggro && lineOfSightEnemy(state.map, enemy.x, enemy.y, p.x, p.y);
  const noise = state.noise;
  const hearR = noise ? noise.radius * tr.hearing : 0;
  const heard =
    !!noise && !sees && Math.max(Math.abs(noise.x - enemy.x), Math.abs(noise.y - enemy.y)) <= hearR;

  // ---- 睡着：越近越容易醒；声音只让它起疑，不会让它知道你在哪 ----
  if (enemy.state === 'sleeping') {
    if (sees) {
      if (cheb <= 1 || int(state.rng, 0, cheb) === 0) spotPlayer(state, enemy, def.name, true);
    } else if (heard && chance(state.rng, 0.5)) {
      becomeSuspicious(state, enemy, { x: noise!.x, y: noise!.y }, 3 + int(state.rng, 0, 2));
      state.effects.float(enemy.x, enemy.y, '？', '#8f877a', 10);
    }
    return;
  }

  // ---- 游荡：听见动静就转成「怀疑」，朝那一带走，但不确认 ----
  if (enemy.state === 'wandering') {
    if (sees) {
      spotPlayer(state, enemy, def.name, false);
      return;
    }
    if (heard) {
      becomeSuspicious(state, enemy, { x: noise!.x, y: noise!.y }, 3 + int(state.rng, 0, 2));
      state.effects.float(enemy.x, enemy.y, '？', '#8f877a', 10);
      pushLog(state, `${def.name}停下脚步，朝你这边偏了偏头。`, 'plain');
      return;
    }
    wander(state, enemy);
    return;
  }

  // ---- 怀疑：只知道那一带有问题。它会在原地张望，最多探到门口 ----
  if (enemy.state === 'suspicious') {
    if (sees) {
      spotPlayer(state, enemy, def.name, false);
      return;
    }
    if (heard) {
      enemy.heard = { x: noise!.x, y: noise!.y };
      enemy.suspicionTurns = Math.max(enemy.suspicionTurns, 2);
    }
    enemy.suspicionTurns -= 1;
    const t = enemy.heard;
    if (enemy.suspicionTurns <= 0 || !t) {
      enemy.state = 'wandering';
      enemy.heard = null;
      enemy.anchor = undefined;
      pushLog(state, `${def.name}什么也没找到，慢慢转回原处。`, 'plain');
      return;
    }
    // 一半以上的回合只是转头、嗅空气——"疑惑"不等于"追"
    if (chance(state.rng, 0.55)) {
      if (chance(state.rng, 0.35)) state.effects.float(enemy.x, enemy.y, '…', '#8f877a', 10);
      return;
    }
    const anchor = enemy.anchor ?? { x: enemy.x, y: enemy.y };
    const field = distanceFieldFrom(state, t.x, t.y);
    const bx = enemy.x;
    const by = enemy.y;
    if (!stepToward(state, enemy, field)) {
      enemy.suspicionTurns = 0;
      return;
    }
    // 出了原来的房间、或离起疑的位置超过两格，就当没找到，缩回去
    const sameRoom = roomIdAt(state.map, enemy.x, enemy.y) === roomIdAt(state.map, anchor.x, anchor.y);
    const drift = Math.max(Math.abs(enemy.x - anchor.x), Math.abs(enemy.y - anchor.y));
    if (!sameRoom || drift > 2) {
      enemy.x = bx;
      enemy.y = by;
      enemy.suspicionTurns = 0;
      pushLog(state, `${def.name}在门口停住了，没有跨出来。`, 'plain');
    }
    return;
  }

  // ---- 逃跑：跑几步就得喘，否则同速的玩家永远追不上 ----
  if (enemy.state === 'fleeing') {
    fleeTurn(state, enemy, dist);
    return;
  }

  // ---- 追击 ----
  if (enemy.react > 0) {
    enemy.react -= 1;
    enemy.heard = { x: p.x, y: p.y };
    return;
  }

  if (sees) {
    enemy.lostTurns = 0;
    enemy.heard = { x: p.x, y: p.y };
  } else {
    enemy.lostTurns += 1;
    // 猎犬靠鼻子，丢了也更难甩掉
    if (enemy.lostTurns > (enemy.kind === 'hound' ? 9 : 5)) {
      becomeSuspicious(state, enemy, { x: p.x, y: p.y }, 4);
      enemy.lostTurns = 0;
      pushLog(state, `${def.name}跟丢了你，但还记得刚才的动静。`, 'plain');
      return;
    }
  }

  // 残血行为按种族来：不是所有怪都会狂暴，也不是所有怪都会逃
  if (!enemy.enraged && tr.frenzy && enemy.hp < enemy.maxHp * 0.4) {
    enemy.enraged = true;
    state.effects.float(enemy.x, enemy.y, '狂暴', '#c1493c', 12);
    state.effects.burst(enemy.x + 0.5, enemy.y + 0.5, '#8b302a', 6, 2);
    pushLog(state, `${def.name}不再躲。它的眼睛红了。`, 'bad');
  }
  if (tr.flee && !enemy.enraged && enemy.hp < enemy.maxHp * 0.35) {
    enemy.state = 'fleeing';
    enemy.fleeTurns = 0;
    if (!enemy.fleeLogged) {
      enemy.fleeLogged = true;
      state.effects.float(enemy.x, enemy.y, '逃', '#cdc3ad', 11);
      pushLog(state, `${def.name}不想再打了。`, 'plain');
    }
    fleeTurn(state, enemy, dist);
    return;
  }

  const rage = enemy.enraged ? 2 : 0;
  const adjacent = Math.abs(enemy.x - p.x) <= 1 && Math.abs(enemy.y - p.y) <= 1;

  if (def.behavior === 'boss') {
    bossTurn(state, enemy, pathD, adjacent);
    return;
  }
  if (def.behavior === 'ranged') {
    rangedTurn(state, enemy, adjacent, rage);
    return;
  }
  if (def.behavior === 'ghost') {
    ghostTurn(state, enemy, adjacent, rage);
    return;
  }

  if (adjacent) {
    if (def.behavior === 'coward') {
      const stolen = Math.min(p.gold, 6);
      p.gold -= stolen;
      enemyHurt(state, enemy, enemyAtk(state, enemy) + rage, def.name, def.crazeOnHit);
      if (stolen > 0) pushLog(state, `它顺手摸走了你 ${stolen} 金镑。`, 'bad');
      return;
    }
    enemyHurt(state, enemy, enemyAtk(state, enemy) + rage, def.name, def.crazeOnHit);

    // 每一族都有自己的"那一下"，不是同一个模板换了张皮
    switch (enemy.kind) {
      case 'rat':
        if (chance(state.rng, 0.2)) {
          addStatus(state, 'bleed', 3, 2);
          pushLog(state, '伤口不深，但止不住。', 'bad');
        }
        break;
      case 'hound':
        if (chance(state.rng, 0.35)) {
          addStatus(state, 'bleed', 3, 3);
          state.effects.float(p.x, p.y, '咬住不放', '#8b302a', 11);
          pushLog(state, '它咬住就不松口，血顺着裤脚往下滴。', 'bad');
        }
        break;
      case 'puppet':
        // 线缠上来，灵性被扯走
        if (p.spirit > 0) {
          const drain = Math.min(3, p.spirit);
          p.spirit -= drain;
          state.effects.float(p.x, p.y, `灵性 -${drain}`, '#6c8ad1', 11);
          pushLog(state, '袖口里伸出的线缠住你的手指，灵性被抽走一截。', 'bad');
        }
        break;
      case 'beggar':
        if (chance(state.rng, 0.3)) {
          addStatus(state, 'bleed', 2, 2);
          pushLog(state, '多出来的那两根指节在你身上划开一道口子。', 'bad');
        }
        break;
      case 'madman':
        // 尖叫会把不远处还在睡的同类叫起来
        if (chance(state.rng, 0.25)) {
          let woken = 0;
          for (const other of state.enemies) {
            if (other.id === enemy.id) continue;
            if (Math.max(Math.abs(other.x - enemy.x), Math.abs(other.y - enemy.y)) > 5) continue;
            if (other.state === 'sleeping') {
              other.state = 'wandering';
              woken += 1;
            }
          }
          if (woken > 0) {
            state.effects.float(enemy.x, enemy.y, '尖叫', '#c1493c', 12);
            pushLog(state, `他发出一声不像人的尖叫。附近有 ${woken} 只东西醒了。`, 'bad');
          }
        }
        break;
      default:
        break;
    }
    return;
  }

  // 路被堵死就别再贴着墙磨，退成怀疑
  if (pathD === Infinity) {
    becomeSuspicious(state, enemy, { x: p.x, y: p.y }, 3);
    return;
  }
  stepToward(state, enemy, dist);
}

/** 远程：隔着几格用声音打你；被贴脸就往后退 */
function rangedTurn(state: GameState, enemy: Enemy, adjacent: boolean, rage: number): void {
  const p = state.player;
  const def = ENEMIES[enemy.kind];
  const d = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
  if (adjacent && !enemy.enraged) {
    if (stepAway(state, enemy, distanceField(state))) return;
  }
  const los = lineOfSightEnemy(state.map, enemy.x, enemy.y, p.x, p.y);
  if (los && d <= 5) {
    enemyHurt(state, enemy, enemyAtk(state, enemy) + 2 + rage, def.name, def.crazeOnHit);
    pushLog(state, '它没有张嘴，但你的耳朵里响起了它的声音。', 'whisper');
    return;
  }
  if (d > 2) stepToward(state, enemy, distanceField(state));
}

/** 影子：没有门的概念，直接穿墙朝你来 */
function ghostTurn(state: GameState, enemy: Enemy, adjacent: boolean, rage: number): void {
  const p = state.player;
  const def = ENEMIES[enemy.kind];
  if (adjacent) {
    enemyHurt(state, enemy, enemyAtk(state, enemy) + rage, def.name, def.crazeOnHit);
    return;
  }
  const gx = Math.sign(p.x - enemy.x);
  const gy = Math.sign(p.y - enemy.y);
  const oldX = enemy.x;
  const oldY = enemy.y;
  if (Math.abs(p.x - enemy.x) >= Math.abs(p.y - enemy.y)) {
    if (p.x !== enemy.x) enemy.x += gx;
    else if (p.y !== enemy.y) enemy.y += gy;
  } else {
    if (p.y !== enemy.y) enemy.y += gy;
    else if (p.x !== enemy.x) enemy.x += gx;
  }
  enemy.x = Math.max(0, Math.min(state.map.w - 1, enemy.x));
  enemy.y = Math.max(0, Math.min(state.map.h - 1, enemy.y));
  state.effects.step(enemy.id, Math.sign(enemy.x - oldX), Math.sign(enemy.y - oldY));
}

/** 逃跑：两回合跑、一回合喘，把追上它的机会还给你 */
function fleeTurn(state: GameState, enemy: Enemy, dist: Map<number, number>): void {
  const p = state.player;
  const def = ENEMIES[enemy.kind];
  const adjacent = Math.abs(enemy.x - p.x) <= 1 && Math.abs(enemy.y - p.y) <= 1;
  const near = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y)) <= 8;
  enemy.fleeTurns += 1;
  // 跑远了就把你忘了，不会整层绕着圈一直喘气
  if (enemy.fleeTurns > 8) {
    enemy.state = 'wandering';
    enemy.fleeTurns = 0;
    return;
  }
  if (enemy.fleeTurns % 3 === 0) {
    if (adjacent) {
      enemyHurt(state, enemy, enemyAtk(state, enemy), def.name, def.crazeOnHit);
      pushLog(state, `${def.name}跑不动了，回身给你一下。`, 'bad');
    } else if (near && enemy.fleeTurns <= 3) {
      pushLog(state, `${def.name}扶着墙喘气，脚步慢下来。`, 'plain');
    }
    state.effects.float(enemy.x, enemy.y, '力竭', '#cdc3ad', 10);
    return;
  }
  if (stepAway(state, enemy, dist)) return;
  if (adjacent) {
    enemyHurt(state, enemy, enemyAtk(state, enemy), def.name, def.crazeOnHit);
    return;
  }
  wander(state, enemy);
}

/** 放松状态下的闲逛：不追人，只是在自己这一带活动。 */
function wander(state: GameState, enemy: Enemy): void {
  // 一半时间原地不动，免得整层敌人像在巡逻
  if (chance(state.rng, 0.5)) return;
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  // 这里要存绝对坐标：以前直接把方向当坐标写回去，敌人会瞬移到地图左上角
  const options = dirs
    .map((d) => ({ x: enemy.x + d.x, y: enemy.y + d.y }))
    .filter((c) => canStand(state, c.x, c.y, enemy.id));
  if (options.length === 0) return;
  const step = options[int(state.rng, 0, options.length - 1)];
  state.effects.step(enemy.id, Math.sign(step.x - enemy.x), Math.sign(step.y - enemy.y));
  enemy.x = step.x;
  enemy.y = step.y;
}

function canStand(state: GameState, x: number, y: number, selfId: number): boolean {
  if (!isWalkable(state.map, x, y)) return false;
  if (state.player.x === x && state.player.y === y) return false;
  if (state.merchants.some((m) => m.x === x && m.y === y)) return false;
  return !state.enemies.some((e) => e.id !== selfId && e.x === x && e.y === y);
}

function stepToward(state: GameState, enemy: Enemy, dist: Map<number, number>): boolean {
  const here = dist.get(idx(state.map, enemy.x, enemy.y)) ?? Infinity;
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  let best: { x: number; y: number } | null = null;
  let bestD = here;
  for (const d of dirs) {
    const nx = enemy.x + d.x;
    const ny = enemy.y + d.y;
    if (!canStand(state, nx, ny, enemy.id)) continue;
    const nd = dist.get(idx(state.map, nx, ny)) ?? Infinity;
    if (nd < bestD) {
      bestD = nd;
      best = { x: nx, y: ny };
    }
  }
  if (best) {
    state.effects.step(enemy.id, Math.sign(best.x - enemy.x), Math.sign(best.y - enemy.y));
    enemy.x = best.x;
    enemy.y = best.y;
    return true;
  }
  return false;
}

function stepAway(state: GameState, enemy: Enemy, dist: Map<number, number>): boolean {
  const here = dist.get(idx(state.map, enemy.x, enemy.y)) ?? 0;
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  let best: { x: number; y: number } | null = null;
  let bestD = here;
  for (const d of dirs) {
    const nx = enemy.x + d.x;
    const ny = enemy.y + d.y;
    if (!canStand(state, nx, ny, enemy.id)) continue;
    const nd = dist.get(idx(state.map, nx, ny)) ?? Infinity;
    if (nd > bestD && nd < Infinity) {
      bestD = nd;
      best = { x: nx, y: ny };
    }
  }
  if (!best) return false;
  state.effects.step(enemy.id, Math.sign(best.x - enemy.x), Math.sign(best.y - enemy.y));
  enemy.x = best.x;
  enemy.y = best.y;
  return true;
}

function bossTurn(state: GameState, boss: Enemy, _d: number, adjacent: boolean): void {
  const p = state.player;
  const distToPlayer = Math.max(Math.abs(boss.x - p.x), Math.abs(boss.y - p.y));

  if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase = 2;
    boss.atk += 4;
    boss.def += 1;
    state.effects.triggerShake(6);
    state.effects.cast(boss.x, boss.y, '#b6473a');
    pushLog(state, '收账人合上账本，抬起头。他的脸上没有五官，只有一行行账目。', 'whisper');
    for (let i = 0; i < 2; i++) {
      const cell = freeCellInRoom(
        state,
        { x: Math.max(0, boss.x - 2), y: Math.max(0, boss.y - 2), w: 5, h: 5 },
        new Set(),
      );
      if (cell) spawnEnemy(state, 'madman', cell.x, cell.y);
    }
    pushLog(state, '账本翻页的声音里，多出两双脚。', 'bad');
  }

  if (boss.charge) {
    boss.charge.turns -= 1;
    if (boss.charge.turns <= 0) {
      boss.charge = null;
      state.effects.triggerShake(5);
      if (distToPlayer <= 2) {
        enemyHurt(state, boss, 14 + boss.phase * 3, '收账人笔尖划下的那一条', 6);
        pushLog(state, '账本上多了一行。你身上也多了一道。', 'bad');
      } else {
        pushLog(state, '笔尖划空，砖地上留下一道白痕。', 'plain');
      }
      boss.cooldown = 2;
    }
    return;
  }

  if (boss.cooldown > 0) {
    boss.cooldown -= 1;
    if (adjacent) enemyHurt(state, boss, boss.atk, '收账人的手杖', 5);
    else stepToward(state, boss, distanceField(state));
    return;
  }

  if (distToPlayer <= 2) {
    boss.charge = { turns: 2, kind: 'sweep' };
    pushLog(state, '收账人翻开账本，笔尖悬在你名字上面。', 'warn');
    return;
  }
  if (adjacent) {
    enemyHurt(state, boss, boss.atk, '收账人的手杖', 5);
    return;
  }
  stepToward(state, boss, distanceField(state));
}

export function distanceField(state: GameState): Map<number, number> {
  return distanceFieldFrom(state, state.player.x, state.player.y);
}

/** 从任意一格出发的步数场：玩家用它追击，敌人用它去查可疑的位置。 */
function distanceFieldFrom(state: GameState, ox: number, oy: number): Map<number, number> {
  const { map } = state;
  const dist = new Map<number, number>();
  const key = (x: number, y: number) => idx(map, x, y);
  const queue: Vec[] = [{ x: ox, y: oy }];
  dist.set(key(ox, oy), 0);
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];
  while (queue.length) {
    const cur = queue.shift() as Vec;
    const d = dist.get(key(cur.x, cur.y)) as number;
    for (const dir of dirs) {
      const nx = cur.x + dir.x;
      const ny = cur.y + dir.y;
      if (!isWalkable(map, nx, ny)) continue;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

export type MysteryKind = 'watched' | 'whisper' | 'black_candle' | 'statue';

/** 位阶不是被高位者随手盯上的理由；必须先有一件东西或一个仪式把联系建立起来。 */
export function gazeSource(state: GameState): string | null {
  const p = state.player;
  if (p.relics.includes('ring')) return RELICS.ring.name;
  return null;
}

/** 异象使用独立随机流；普通池没有「被注视」，它只能由明确来源触发。 */
export function triggerMystery(state: GameState, forced?: MysteryKind, source?: string): void {
  if (state.phase !== 'playing' || state.floor === 0) return;
  const p = state.player;
  const kind = forced ?? pick(state.omenRng, ['whisper', 'black_candle', 'statue'] as MysteryKind[]);
  const origin = kind === 'watched' ? source ?? gazeSource(state) : null;
  if (kind === 'watched' && !origin) return;
  state.omenCooldown = 38 + int(state.omenRng, 0, 18);

  if (kind === 'watched') {
    addStatus(state, 'watched', 4);
    const watched = p.statuses.find((s) => s.kind === 'watched');
    if (watched) watched.source = origin ?? undefined;
    addCraze(state, 2);
    const drained = Math.min(2, p.spirit);
    p.spirit -= drained;
    state.effects.pulse(p.x, p.y, '#6c537d', 2.8);
    state.effects.float(p.x, p.y, '位置暴露', '#9b83b5', 14, 1100);
    state.effects.triggerShake(2);
    // 注视会把你的位置告诉附近的活物，而不是只叠一层紫色滤镜。
    for (const enemy of state.enemies) {
      const d = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
      if (d > 8) continue;
      enemy.heard = { x: p.x, y: p.y };
      if (enemy.state === 'hunting') enemy.lostTurns = 0;
      else if (enemy.state !== 'fleeing') becomeSuspicious(state, enemy, enemy.heard, 5);
    }
    pushLog(state, `${origin}忽然变冷。烛火同时弯向墙后，一只眼睛在那里睁开。`, 'whisper');
    pushLog(state, `视线钉住了你的位置：灵性 -${drained}，附近活物也察觉了这里。（来源：${origin}）`, 'bad');
    return;
  }
  if (kind === 'whisper') {
    const drained = Math.min(2, p.spirit);
    p.spirit -= drained;
    addCraze(state, 4);
    state.effects.pulse(p.x, p.y, '#6c537d', 1.7);
    state.effects.float(p.x, p.y, '别回答', '#9b83b5', 12);
    pushLog(state, '污染在墙里找到了你的声音。它喊你的名字，你没有回答，喉咙却自己动了一下。', 'whisper');
    if (drained > 0) pushLog(state, `那半个音节被拖走了。（灵性 -${drained}）`, 'bad');
    return;
  }
  if (kind === 'black_candle') {
    const before = p.candle;
    p.candle = Math.min(100, p.candle + 12);
    addCraze(state, 5);
    state.effects.pulse(p.x, p.y, '#9b83b5', 2.2);
    state.effects.float(p.x, p.y, `烛火 +${Math.round(p.candle - before)}`, '#9b83b5', 11);
    pushLog(state, '将熄的烛芯开出一朵黑色的花。周围亮了一点，可你的影子却彻底淡了。', 'whisper');
    return;
  }

  p.digestion = Math.min(100, p.digestion + 3);
  addCraze(state, 3);
  state.effects.cast(p.x, p.y, '#a97f38');
  state.effects.float(p.x, p.y, '扮演 +3', '#e0bd6c', 11);
  pushLog(state, '污染让旧墙上的神像短暂显形。你学着前人的姿势低头，忽然明白了「扮演」的另一层意思。', 'whisper');
  pushLog(state, '再抬头时，那里只有一堵从未动过的墙。', 'plain');
}

function mysteryTick(state: GameState): void {
  const p = state.player;
  if (state.omenCooldown > 0) state.omenCooldown -= 1;
  if (playerHas(state, 'watched')) {
    if (state.turn % 2 === 0) {
      addCraze(state, 1);
      p.spirit = Math.max(0, p.spirit - 1);
      state.effects.float(p.x, p.y, '灵性 -1', '#9b83b5', 10);
    }
    if (state.turn % 3 === 0) {
      const origin = p.statuses.find((s) => s.kind === 'watched')?.source ?? '未知联系';
      pushLog(state, `${origin}仍在维持那道视线。你的倒影慢了半拍。`, 'whisper');
    }
  }
  // 没有污染、黑暗或诅咒物作为媒介，低序列者不会无缘无故撞见异象。
  const susceptible = p.craze >= 45 || p.candle <= 0 || p.relics.some((id) => RELICS[id].mode === 'curse');
  if (state.turn < 16 || state.omenCooldown > 0 || playerHas(state, 'watched') || !susceptible) return;
  const origin = gazeSource(state);
  if (origin && chance(state.omenRng, 0.04)) triggerMystery(state, 'watched', origin);
  else if (chance(state.omenRng, 0.02)) triggerMystery(state);
}

function envTick(state: GameState): void {
  const p = state.player;

  for (const s of p.statuses) s.turns -= 1;
  p.statuses = p.statuses.filter((s) => s.turns > 0);

  for (const id of Object.keys(p.cooldowns) as SkillId[]) {
    const v = p.cooldowns[id] ?? 0;
    if (v <= 1) delete p.cooldowns[id];
    else p.cooldowns[id] = v - 1;
  }

  if (p.statuses.some((s) => s.kind === 'bleed')) {
    p.hp -= 2;
    pushLog(state, '血从袖口渗出来，滴在砖上。', 'bad');
  }

  if (state.turn > 0 && state.turn % 6 === 0) {
    p.spirit = Math.min(p.maxSpirit, p.spirit + (p.background === 'seer' ? 3 : 2));
  }

  // 街上不用点着白烛走路，也不会在路灯下失控
  if (state.floor === 0) {
    if (p.hp <= 0 && state.phase === 'playing') {
      p.hp = 0;
      state.phase = 'dead';
      state.deathCause = 'hp';
    }
    return;
  }

  mysteryTick(state);

  p.candle = Math.max(0, p.candle - 1);
  if (p.candle === 0) {
    addCraze(state, 1);
    if (state.turn % 4 === 0) pushLog(state, '烛火灭了。黑暗贴上来，像一块湿布。', 'bad');
  }

  if (p.craze >= 100) {
    // 被污染的那部分在吃你：每回合掉血，掉完才死
    p.hp -= 3;
    p.spirit = Math.max(0, p.spirit - 1);
    state.effects.crazeTick(p.x, p.y, 3);
    if (state.turn % 3 === 0) {
      pushLog(state, pick(state.rng, WHISPERS), 'whisper');
      state.effects.triggerShake(2);
    }
  } else if (p.craze >= 60 && chance(state.rng, 0.06)) {
    const line = pick(state.rng, WHISPERS);
    pushLog(state, line, 'whisper');
    addCraze(state, 3);
    p.hp -= 2;
  }

  if (ownsPassive(state, 'mirror') && state.turn % 8 === 0) {
    addCraze(state, 2);
    pushLog(state, '镜子在你脑子里笑了一声，很短。', 'whisper');
  }

  // 诅咒：戴上就一直在收利息
  if (ownsPassive(state, 'ring')) {
    addCraze(state, 1);
    if (state.turn % 5 === 0) pushLog(state, '戒指内侧的刻字换了一行。你不记得它原来写什么。', 'whisper');
  }

  if (p.hp <= 0 && state.phase === 'playing') {
    p.hp = 0;
    state.phase = 'dead';
    state.deathCause = 'hp';
  }
}

export function endTurn(state: GameState, noiseRadius = 3): void {
  if (state.phase !== 'playing') return;
  state.turn += 1;
  // 小偷走路轻：同一段路，传出去的声音更短
  const radius = state.player.background === 'thief' ? Math.max(1, Math.round(noiseRadius * 0.7)) : noiseRadius;
  // 你这一回合弄出的动静：敌人靠它起疑，而不是凭空知道你在哪
  state.noise = { x: state.player.x, y: state.player.y, radius };
  // 心魔不会等你：考核拖得越久，它越清楚你在哪
  if (state.promotion) {
    state.promotion.turns += 1;
    if (state.promotion.turns % 6 === 0) {
      pushLog(state, '心魔在你的影子里挪了挪脚。它开始记得你的习惯。', 'whisper');
    }
  }
  // 半疯者：药性一直在烧，失控只会往上走
  if (state.player.monster && state.turn % 2 === 0) addCraze(state, 1);
  envTick(state);
  revealNearbyTraps(state);
  checkBossIntro(state);

  if (state.phase === 'playing') {
    const dist = distanceField(state);
    const snapshot = [...state.enemies];
    for (const e of snapshot) {
      if (state.phase !== 'playing') break;
      if (!state.enemies.includes(e)) continue;
      enemyTurn(state, e, dist);
      if (state.phase !== 'playing' || !state.enemies.includes(e)) continue;
      // 活物也会踩陷阱：地板不认人
      const trap = state.traps.find((t) => t.armed && t.x === e.x && t.y === e.y);
      if (trap) {
        trap.armed = false;
        trap.revealed = true;
        const dmg =
          trap.kind === 'spike'
            ? int(state.rng, 10, 16)
            : trap.kind === 'snare'
              ? int(state.rng, 5, 9)
              : int(state.rng, 4, 7);
        e.hp -= dmg;
        state.effects.damageToEnemy(e.x, e.y, dmg, false);
        state.effects.burst(e.x + 0.5, e.y + 0.5, '#9a907c', 8, 1.8);
        pushLog(
          state,
          `${ENEMIES[e.kind].name}踩中了${trap.kind === 'spike' ? '地刺' : trap.kind === 'snare' ? '捕兽夹' : '毒雾'}，疼得弓起背。`,
          'good',
        );
        if (e.hp <= 0) killEnemy(state, e);
      }
    }
  }

  state.noise = null;
  recomputeFov(state);
}

export function useSkill(state: GameState, id: SkillId, target?: Vec): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  const skill = SKILLS.find((s) => s.id === id);
  if (!skill) return false;
  if (!p.skills.includes(id)) return false;
  if (p.monster) {
    pushLog(state, '那些手势你还记得，但手已经不听你的了。', 'bad');
    return false;
  }
  if ((p.cooldowns[id] ?? 0) > 0) return false;
  if (p.spirit < skill.cost) {
    pushLog(state, '灵性不够。你再伸手，指尖只有凉意。', 'bad');
    return false;
  }

  const ok = applySkill(state, skill, target);
  if (!ok) return false;

  p.spirit -= skill.cost;
  p.cooldowns[id] = skill.cooldown;
  p.digestion = Math.min(100, p.digestion + 6);
  addCraze(state, id === 'mask' ? 0 : skill.id === 'sight' ? 2 : 3);
  pushLog(state, `${skill.name}。${skill.flavor}`, 'system');
  endTurn(state, 5);
  return true;
}

function applySkill(state: GameState, skill: SkillDef, target?: Vec): boolean {
  const p = state.player;

  if (skill.id === 'sight') {
    addStatus(state, 'sight', 6);
    state.effects.cast(p.x, p.y, '#5d8a7e');
    pushLog(state, '你睁开灵视。墙后面有几团不属于人的颜色，正在慢慢移动。', 'good');
    return true;
  }

  if (skill.id === 'divine') {
    addStatus(state, 'insight', 3);
    state.effects.cast(p.x, p.y, '#e0bd6c');
    pushLog(state, '你看见三秒后的自己：躲开，抬手，扎进去。', 'good');
    return true;
  }

  if (skill.id === 'mask') {
    addStatus(state, 'mask', 5);
    addCraze(state, -8);
    state.effects.cast(p.x, p.y, '#9b83b5');
    pushLog(state, '你把脸抹成另一副表情。疼的地方忽然隔了一层。', 'good');
    return true;
  }

  if (skill.id === 'finale') {
    const targets = state.enemies.filter((e) => Math.abs(e.x - p.x) <= 1 && Math.abs(e.y - p.y) <= 1);
    state.effects.shock(p.x, p.y, '#e0bd6c', 1.9);
    if (targets.length === 0) {
      pushLog(state, '你鞠了一躬，周围没有人看。', 'plain');
      return true;
    }
    for (const e of [...targets]) {
      const dx = Math.sign(e.x - p.x);
      const dy = Math.sign(e.y - p.y);
      state.effects.enemyHit(e.id, dx, dy);
      damageEnemy(state, e, 9, '谢幕的掌风。');
      const nx = e.x + dx;
      const ny = e.y + dy;
      if (canStand(state, nx, ny, e.id)) {
        e.x = nx;
        e.y = ny;
      }
    }
    return true;
  }

  if (skill.id === 'cards') {
    if (!target) return false;
    const enemy = state.enemies.find((e) => e.x === target.x && e.y === target.y);
    if (!enemy) return false;
    const d = Math.max(Math.abs(enemy.x - p.x), Math.abs(enemy.y - p.y));
    if (d > 6 || !lineOfSight(state.map, p.x, p.y, enemy.x, enemy.y)) return false;
    const crit = playerHas(state, 'insight');
    if (crit) p.statuses = p.statuses.filter((s) => s.kind !== 'insight');
    state.effects.streak(p.x, p.y, enemy.x, enemy.y, '#e0bd6c');
    state.effects.enemyHit(enemy.id, Math.sign(enemy.x - p.x), Math.sign(enemy.y - p.y));
    damageEnemy(state, enemy, crit ? 16 : 10, '纸牌飞刃。', crit);
    return true;
  }

  if (skill.id === 'flame') {
    if (!target) return false;
    const d = Math.max(Math.abs(target.x - p.x), Math.abs(target.y - p.y));
    if (d > 5 || !isWalkable(state.map, target.x, target.y) || occupied(state, target.x, target.y)) return false;
    if (!lineOfSight(state.map, p.x, p.y, target.x, target.y)) return false;
    const fromX = p.x;
    const fromY = p.y;
    p.x = target.x;
    p.y = target.y;
    state.effects.streak(fromX, fromY, target.x, target.y, '#e08a3c');
    state.effects.cast(target.x, target.y, '#e08a3c');
    state.effects.burst(target.x + 0.5, target.y + 0.5, '#e08a3c', 10, 2.4);
    pushLog(state, '火焰在两端同时亮了一下。你站到了刚才看着的位置。', 'good');
    for (const e of [...state.enemies]) {
      if (Math.abs(e.x - p.x) <= 1 && Math.abs(e.y - p.y) <= 1) {
        state.effects.enemyHit(e.id, Math.sign(e.x - p.x), Math.sign(e.y - p.y));
        damageEnemy(state, e, p.branch === 'flame' ? 8 : 6, '落点的火光。');
      }
    }
    stepOn(state);
    return true;
  }

  return false;
}

/** 技能可选的格子（渲染层高亮用）。 */
export function skillTargets(state: GameState, id: SkillId): Vec[] {
  const p = state.player;
  const skill = SKILLS.find((s) => s.id === id);
  if (!skill) return [];
  if (skill.targeting === 'self') return [{ x: p.x, y: p.y }];
  if (skill.targeting === 'enemy') {
    return state.enemies
      .filter((e) => {
        const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
        return d <= 6 && lineOfSight(state.map, p.x, p.y, e.x, e.y);
      })
      .map((e) => ({ x: e.x, y: e.y }));
  }
  const cells: Vec[] = [];
  for (let y = p.y - 5; y <= p.y + 5; y++) {
    for (let x = p.x - 5; x <= p.x + 5; x++) {
      if (x === p.x && y === p.y) continue;
      const d = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
      if (d > 5) continue;
      if (!isWalkable(state.map, x, y)) continue;
      if (occupied(state, x, y)) continue;
      if (!lineOfSight(state.map, p.x, p.y, x, y)) continue;
      cells.push({ x, y });
    }
  }
  return cells;
}

export function availableSkills(state: GameState): SkillDef[] {
  return SKILLS.filter((s) => state.player.skills.includes(s.id));
}

/** 刚晋升时，这一步能选的两条走向。没在等选择就返回空。 */
export function promotionOptions(state: GameState): BranchDef[] {
  const target = state.player.pendingChoice;
  if (target !== 8 && target !== 7) return [];
  return BRANCH_BY_SEQ[target].map((id) => BRANCHES[id]);
}

/** 选定晋升走向：技能、专武、基础能力和被动一起落地。 */
export function choosePath(state: GameState, id: SkillId): boolean {
  const p = state.player;
  const target = p.pendingChoice;
  if (target !== 8 && target !== 7) return false;
  const branch = branchOfSkill(id);
  if (!branch || branch.seq !== target) return false;

  if (!p.skills.includes(id)) p.skills.push(id);
  p.pendingChoice = null;
  p.branch = branch.id;
  p.branches.push(branch.id);
  if (!p.weapons.includes(branch.weapon)) p.weapons.push(branch.weapon);
  p.weapon = branch.weapon;

  const g = branch.gains;
  if (g.hp) {
    p.maxHp += g.hp;
    p.hp = Math.min(p.maxHp, p.hp + g.hp);
  }
  if (g.spirit) {
    p.maxSpirit += g.spirit;
    p.spirit = Math.min(p.maxSpirit, p.spirit + g.spirit);
  }
  if (g.atk) p.atk += g.atk;
  if (g.def) p.def += g.def;

  state.effects.promotion(p.x, p.y, branch.color);
  state.effects.float(p.x, p.y, branch.title, branch.color, 16, 1200);
  pushLog(state, `你选了「${branch.title}」。${branch.flavor}`, 'system');
  pushLog(state, `你接过${WEAPONS[branch.weapon].name}。${branch.perk}`, 'good');
  return true;
}

export function canDescend(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  // 心魔还在，楼梯不会让你走：晋升考核只能在这里了结
  if (state.promotion) return false;
  const tile = tileAt(state.map, state.player.x, state.player.y);
  if (tile?.kind !== 'stairs') return false;
  // 屋里的地板不是石阶，别在店里就往下掉
  if (state.floor === 0 && state.shopId !== null) return false;
  if (state.floor === 0) return true;
  if (state.floor >= state.maxFloor && !state.bossDead) return false;
  return true;
}

/** 第一层站在入口格（出生点）时，可以原路回生活区。 */
export function canAscend(state: GameState): boolean {
  if (state.phase !== 'playing' || state.floor !== 1) return false;
  if (state.promotion) return false;
  return state.player.x === state.entrance.x && state.player.y === state.entrance.y;
}

export function ascend(state: GameState): void {
  if (!canAscend(state)) return;
  state.effects.burst(state.player.x + 0.5, state.player.y + 0.5, '#e0bd6c', 10, 2);
  state.effects.triggerShake(2);
  state.pendingFloorIntro = true;
  enterHub(state);
  // 回到街心的石阶口，而不是被扔在街角
  state.player.x = STREET_STAIRS.x;
  state.player.y = STREET_STAIRS.y - 1;
  state.entrance = { x: state.player.x, y: state.player.y };
  recomputeFov(state);
  pushLog(state, '你锁上身后的门。街上有人拖着椅子走过，木头响了一声。', 'system');
}

/** 睡一觉的价钱：换过床以后半价。 */
export function restCost(): number {
  return hasUpgrade('bed') ? 6 : 12;
}

/** 在自己的床上睡一觉：只能在住处，花金镑，把伤、灵性和烛火都睡回来。 */
export function restAtHome(state: GameState): boolean {
  if (state.phase !== 'playing' || state.floor !== 0) return false;
  if (state.shopId !== 'home') {
    pushLog(state, '街上没法睡。回自己的住处，门在街南边。', 'plain');
    return false;
  }
  const p = state.player;
  const cost = restCost();
  if (p.gold < cost) {
    pushLog(state, '你数了数口袋。今晚还是别睡了，靠着墙眯一会儿吧。', 'plain');
    return false;
  }
  p.gold -= cost;
  p.hp = p.maxHp;
  p.spirit = p.maxSpirit;
  p.candle = 100;
  p.craze = Math.max(0, p.craze - 25);
  p.statuses = p.statuses.filter((s) => s.kind !== 'bleed' && s.kind !== 'poison');
  state.effects.cast(p.x, p.y, '#5d8a7e');
  pushLog(state, '你在自己的床上睡了一觉。醒来时天还没亮，但手不抖了。', 'good');
  return true;
}

/** 在生活区添置东西：钱是这个世界的，屋子是你自己的。 */
export function buyHubUpgrade(state: GameState, id: string): boolean {
  if (state.phase !== 'playing' || state.floor !== 0) return false;
  const up = HUB_UPGRADES.find((u) => u.id === id);
  if (!up) return false;
  if (hasUpgrade(id)) return false;
  if (state.player.gold < up.price) {
    pushLog(state, '你把口袋翻了个底朝天。还差一点。', 'plain');
    return false;
  }
  state.player.gold -= up.price;
  buyUpgrade(id);
  state.effects.cast(state.player.x, state.player.y, '#e0bd6c');
  pushLog(state, `你添置了${up.name}。${up.effect}。`, 'good');
  return true;
}

/** 搜索：贴着墙听，把附近的陷阱找出来。会弄出动静。 */
export function searchArea(state: GameState): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  let found = 0;
  for (const t of state.traps) {
    if (!t.armed || t.revealed) continue;
    const d = Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y));
    if (d <= 3) {
      t.revealed = true;
      found += 1;
      state.effects.float(t.x, t.y, '？', '#9a907c', 10);
    }
  }
  state.effects.pulse(p.x, p.y, '#8a8172', 1.2);
  pushLog(
    state,
    found > 0 ? `你敲了敲墙，听出 ${found} 处空响。` : '你贴着墙听了一会儿。只有自己的心跳。',
    found > 0 ? 'good' : 'plain',
  );
  endTurn(state, 4);
  return true;
}

export function descend(state: GameState): void {
  if (state.phase !== 'playing') return;
  const tile = tileAt(state.map, state.player.x, state.player.y);
  if (tile?.kind !== 'stairs') return;
  if (state.floor === 0) {
    enterFloor(state, 1);
    state.pendingFloorIntro = true;
    pushLog(state, '你锁上门，台阶往下两百级。风从下面吹上来。', 'system');
    return;
  }
  if (state.floor >= state.maxFloor && !state.bossDead) {
    pushLog(state, STAIRS_LOCKED, 'bad');
    return;
  }
  if (state.floor >= state.maxFloor) {
    state.phase = 'won';
    pushLog(state, '你推开最后一道铁门，风里有河水的腥味。', 'good');
    return;
  }
  state.player.craze = Math.max(0, state.player.craze - 10);
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + Math.round(state.player.maxHp * 0.1));
  state.player.spirit = Math.min(state.player.maxSpirit, state.player.spirit + 5);
  state.player.candle = Math.min(100, state.player.candle + 15);
  // 台阶塌下去的一瞬间，先让画面抖一下
  state.effects.burst(state.player.x + 0.5, state.player.y + 0.5, '#e0bd6c', 12, 2.2);
  state.effects.triggerShake(3);
  state.pendingFloorIntro = true;
  enterFloor(state, state.floor + 1);
  pushLog(state, `你下到${FLOOR_NAMES[state.floor]}。`, 'system');
}

export function drinkPotion(state: GameState): boolean {
  const p = state.player;
  if (p.potion === null || state.phase !== 'playing') return false;
  if (state.promotion) {
    pushLog(state, `先解决${ENEMIES[state.promotion.seq === 8 ? 'trial_8' : 'trial_7'].name}。它还在。`, 'warn');
    return false;
  }
  const next = nextSequence(p.seq);
  if (!next || next === 9 || p.potion !== next) return false;

  const req = PROMOTION_REQUIREMENT[next];
  if (p.digestion < req.digestion) {
    pushLog(
      state,
      `药在你手里发热，但你还没活成它要的样子。（扮演 ${p.digestion}/${req.digestion}）`,
      'bad',
    );
    return false;
  }
  if (state.floor < req.floor) {
    pushLog(state, '这里太浅了。再往下走，药效才压得住。', 'bad');
    return false;
  }
  if (state.enemies.some((e) => Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y)) <= 1)) {
    pushLog(state, '身边还有活物。现在喝下去，只会把两件事一起搞砸。', 'bad');
    return false;
  }
  const spot = trialSpot(state);
  if (!spot) {
    pushLog(state, '四周没有能让它站出来的空地。换个开阔点的地方再喝。', 'bad');
    return false;
  }

  const flawed = p.potionFlawed;
  p.potion = null;
  p.hasPotion = false;
  p.potionFlawed = false;
  p.digestion = 0;

  state.effects.promotion(p.x, p.y, '#9b83b5');
  pushLog(state, `你把${POTION_NAMES[next]}灌下去。喉咙里先是冷的，然后开始发烫。`, 'system');
  if (flawed) {
    addCraze(state, 15);
    p.hp = Math.max(1, p.hp - 8);
    state.effects.float(p.x, p.y, '药性不纯', '#b6473a', 13);
    pushLog(state, '瓶底那层杂质没有化开，正沿着血管往上爬。（失控 +15，生命 -8）', 'bad');
  }
  // 晋升不是瞬间完成：先过心魔这一关，序列才算真的换上去。
  spawnTrial(state, next, spot);
  return true;
}

/** 玩家身边有没有商人（用于按 F 交易 / 显示提示）。屋里隔着柜台也算。 */
export function merchantNear(state: GameState): Merchant | null {
  const p = state.player;
  const reach = state.floor === 0 ? 2 : 1;
  for (const m of state.merchants) {
    if (Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) <= reach) return m;
  }
  return null;
}

/** 脚边那扇门：店门或出口。用于按 E 进屋 / 出门，以及 HUD 上的一句提示。 */
export function doorNear(state: GameState): { shopId?: string; exit?: boolean } | null {
  const p = state.player;
  for (let y = p.y - 1; y <= p.y + 1; y++) {
    for (let x = p.x - 1; x <= p.x + 1; x++) {
      const t = tileAt(state.map, x, y);
      if (!t) continue;
      if (t.shop) return { shopId: t.shop };
      if (t.exit) return { exit: true };
    }
  }
  return null;
}

/** 律师能把价钱谈下来。 */
export function shopPrice(state: GameState, entry: ShopEntry): number {
  if (state.player.background !== 'lawyer') return entry.price;
  return Math.max(1, Math.round(entry.price * 0.8));
}

// ---------- 封印物 ----------

/** 被动封印物：带在身上，或者收进收容盒里，都照样生效。 */
export function ownsPassive(state: GameState, id: RelicId): boolean {
  const p = state.player;
  return p.relics.includes(id) || p.relicBox.includes(id);
}

export function relicCharges(state: GameState, id: RelicId): number {
  const max = RELICS[id].charges ?? 0;
  const v = state.player.relicCharges[id];
  return v === undefined ? max : v;
}

/** 主动封印物：按下去才生效，次数用完就是一块废铁。 */
export function useRelic(state: GameState, id: RelicId): boolean {
  if (state.phase !== 'playing') return false;
  const p = state.player;
  const def = RELICS[id];
  if (def.mode !== 'active') {
    pushLog(state, `${def.name}不需要你动它。`, 'plain');
    return false;
  }
  if (!p.relics.includes(id)) {
    pushLog(state, `${def.name}还在收容盒里。先把它取出来。`, 'plain');
    return false;
  }
  const left = relicCharges(state, id);
  if (left <= 0) {
    pushLog(state, `${def.name}已经空了，纸面一片白。`, 'plain');
    return false;
  }

  if (id === 'pen') {
    let target: Enemy | null = null;
    let best = Infinity;
    for (const e of state.enemies) {
      const k = idx(state.map, e.x, e.y);
      if (state.visible[k] !== 1) continue;
      const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
      if (d > 8 || d >= best) continue;
      best = d;
      target = e;
    }
    if (!target) {
      pushLog(state, '纸上找不到可以落笔的地方。你合上了笔帽。', 'plain');
      return false;
    }
    target.hp -= 7;
    state.effects.damageToEnemy(target.x, target.y, 7, true);
    state.effects.float(p.x, p.y, '书写', '#e8dcc0', 12);
    pushLog(state, `你在纸上写下七道口子。${ENEMIES[target.kind].name}身上的伤同时裂开。（7 点，无视护甲）`, 'good');
    addCraze(state, 4);
    triggerMystery(state, 'watched', RELICS.pen.name);
    if (target.hp <= 0) killEnemy(state, target);
  } else if (id === 'lamp') {
    p.candle = Math.min(100, p.candle + 30);
    p.craze = Math.max(0, p.craze - 6);
    state.effects.pulse(p.x, p.y, '#e0bd6c', 2.4);
    pushLog(state, '你拧开灯罩。火苗没有变大，但周围亮了一圈。（烛火 +30，失控 -6）', 'good');
  } else if (id === 'key') {
    addStatus(state, 'sight', 8);
    p.spirit = Math.min(p.maxSpirit, p.spirit + 6);
    state.effects.cast(p.x, p.y, '#5d8a7e');
    pushLog(state, '钥匙在掌心转了一圈。你忽然看见了很多本来不该看见的东西。（灵视 8 回合，灵性 +6）', 'good');
  }

  p.relicCharges[id] = left - 1;
  return true;
}

/** 把封印物收进盒子：被动效果留着，主动的就不能用了。诅咒收不进去。 */
export function stashRelic(state: GameState, id: RelicId): boolean {
  const p = state.player;
  if (!p.relics.includes(id)) return false;
  if (RELICS[id].mode === 'curse') {
    pushLog(state, `${RELICS[id].name}勒紧了一点。它不打算走。`, 'bad');
    return false;
  }
  if (p.relicBox.length >= 4) {
    pushLog(state, '收容盒满了。盒盖压不下去。', 'plain');
    return false;
  }
  p.relics = p.relics.filter((r) => r !== id);
  p.relicBox.push(id);
  pushLog(state, `你把${RELICS[id].name}放进铅衬的收容盒。它安静下来了。`, 'plain');
  return true;
}

/** 从收容盒里取回身上。 */
export function takeRelic(state: GameState, id: RelicId): boolean {
  const p = state.player;
  if (!p.relicBox.includes(id)) return false;
  p.relicBox = p.relicBox.filter((r) => r !== id);
  p.relics.push(id);
  pushLog(state, `你重新带上${RELICS[id].name}。它贴上来，像认出了你。`, 'plain');
  return true;
}

/** 净化：把诅咒封印物从身上剥下来。只有圣堂做得到。 */
export function purifyCurses(state: GameState): number {
  const p = state.player;
  const cursed = p.relics.filter((id) => RELICS[id].mode === 'curse');
  const cursedBox = p.relicBox.filter((id) => RELICS[id].mode === 'curse');
  const all = [...cursed, ...cursedBox];
  if (all.length === 0) return 0;
  p.relics = p.relics.filter((id) => RELICS[id].mode !== 'curse');
  p.relicBox = p.relicBox.filter((id) => RELICS[id].mode !== 'curse');
  for (const id of all) delete p.relicCharges[id];
  return all.length;
}

/** 在商人处购买第 index 件货。不消耗回合——交易时商人护着你。 */
function unreadLore(state: GameState): LoreId[] {
  return (Object.keys(LORE) as LoreId[]).filter((id) => !state.player.lore.includes(id));
}

export function buyFromMerchant(state: GameState, index: number): boolean {
  if (state.phase !== 'playing') return false;
  const m = merchantNear(state);
  if (!m) return false;
  const entry: ShopEntry | undefined = m.stock[index];
  if (!entry) return false;
  const p = state.player;
  const price = shopPrice(state, entry);

  if (entry.kind === 'weapon' && p.weapons.includes(entry.weapon)) {
    pushLog(state, '这样的家伙你手上已经有一把了。', 'plain');
    return false;
  }
  if (entry.kind === 'armor' && p.armors.includes(entry.armor)) {
    pushLog(state, '这件衣服你已经有一件了。', 'plain');
    return false;
  }
  if (entry.kind === 'ring' && ownsRing(state, entry.ring)) {
    pushLog(state, '这枚戒指你已经有了。', 'plain');
    return false;
  }
  if (entry.kind === 'recipe' && p.recipes.includes(entry.recipe)) {
    pushLog(state, '这张图纸你已经会了。商人把它收回柜台底下。', 'plain');
    return false;
  }
  if (entry.kind === 'item' && entry.item === 'potion') {
    if (p.potion !== null) {
      pushLog(state, '你怀里已经有一瓶魔药了。先喝掉它。', 'plain');
      return false;
    }
    if (!entry.seq) return false;
  }
  if (entry.kind === 'item' && entry.item === 'relic' && entry.relic && ownsPassive(state, entry.relic)) {
    pushLog(state, '同一件封印物不会认你两次。', 'plain');
    return false;
  }
  if (entry.kind === 'service' && entry.service === 'pawn' && !p.inventory.some((s) => s.kind === 'material')) {
    pushLog(state, '背包里没有可以变卖的材料。当铺老板把放大镜收了回去。', 'plain');
    return false;
  }
  if (entry.kind === 'service' && entry.service === 'news' && unreadLore(state).length === 0) {
    pushLog(state, '资料室里的这批档案你都读过了。', 'plain');
    return false;
  }
  if (entry.kind === 'service' && entry.service === 'travel' && state.shopId !== 'carriage') {
    return false;
  }
  if (p.gold < price) {
    pushLog(state, '金镑不够。商人把货收了回去。', 'bad');
    return false;
  }
  p.gold -= price;

  if (entry.kind === 'item') {
    if (entry.item === 'potion') {
      if (!entry.seq) return false;
      p.potion = entry.seq;
      p.hasPotion = true;
      p.potionFlawed = false;
      state.effects.pickup(p.x, p.y, entry.name, true);
      pushLog(state, `你花 ${price} 金镑买下${entry.name}。瓶身还带着别人的体温。`, 'good');
      return true;
    }
    if (entry.item === 'relic') {
      if (!entry.relic) return false;
      if (p.relics.includes(entry.relic) || p.relicBox.includes(entry.relic)) {
        pushLog(state, '同一件封印物不会认你两次。商人把它收了回去。', 'plain');
        return false;
      }
      p.relics.push(entry.relic);
      const relic = RELICS[entry.relic];
      if (relic.charges) p.relicCharges[entry.relic] = relic.charges;
      state.effects.cast(p.x, p.y, relic.mode === 'curse' ? '#6c537d' : '#9b83b5');
      pushLog(state, `你花 ${price} 金镑买下${entry.name}。它比看上去沉。`, 'good');
      if (relic.mode === 'curse') {
        state.effects.triggerShake(3);
        pushLog(state, '商人没有提醒你。他只是把手缩回了袖子里。', 'bad');
      }
    } else {
      addToInventory(state, entry.item, 1, entry.seq, entry.material);
      state.effects.pickup(p.x, p.y, `+1 ${entry.name}`, true);
      pushLog(state, `你花 ${price} 金镑买下${entry.name}，收进背包。`, 'good');
    }
  } else if (entry.kind === 'weapon') {
    p.weapons.push(entry.weapon);
    state.effects.pickup(p.x, p.y, entry.name, true);
    pushLog(state, `你花 ${price} 金镑买下${entry.name}。（打开背包就能换上）`, 'good');
  } else if (entry.kind === 'armor') {
    p.armors.push(entry.armor);
    state.effects.pickup(p.x, p.y, entry.name, true);
    pushLog(state, `你花 ${price} 金镑买下${entry.name}。`, 'good');
  } else if (entry.kind === 'ring') {
    p.ringInventory.push(entry.ring);
    state.effects.pickup(p.x, p.y, entry.name, true);
    pushLog(state, `你花 ${price} 金镑买下${entry.name}。（装备页选择戒指槽）`, 'good');
  } else if (entry.kind === 'recipe') {
    p.recipes.push(entry.recipe);
    state.effects.pickup(p.x, p.y, entry.name, true);
    pushLog(state, `你把图纸摊开又折好。配比记住了，配方页现在能看到完整用量。`, 'system');
  } else if (entry.service === 'pawn') {
    let count = 0;
    for (const stack of p.inventory) {
      if (stack.kind === 'material') count += stack.amount;
    }
    p.inventory = p.inventory.filter((s) => s.kind !== 'material');
    const earned = count * 6;
    p.gold += earned;
    state.effects.pickup(p.x, p.y, `+${earned} 金镑`, true);
    pushLog(state, `老板逐件看完，把 ${count} 份材料收进抽屉。折价 £${earned}，扣除鉴定费后两清。`, 'good');
  } else if (entry.service === 'news') {
    const unread = unreadLore(state);
    const id = pick(state.omenRng, unread);
    p.lore.push(id);
    state.pendingLore = id;
    state.effects.pickup(p.x, p.y, LORE[id].title, true);
    pushLog(state, `艾米从旧报纸底下抽出一页《${LORE[id].title}》。这不是对外卖的版本。`, 'system');
  } else if (entry.service === 'travel') {
    leaveShop(state);
    p.x = STREET_STAIRS.x;
    p.y = STREET_STAIRS.y - 1;
    state.entrance = { x: p.x, y: p.y };
    recomputeFov(state);
    pushLog(state, '马车绕过两段湿滑的街，在下水道石阶旁停住。车铃响了两声。', 'good');
  } else if (entry.service === 'reveal') {
    revealFloor(state);
    state.effects.cast(p.x, p.y, '#5d8a7e');
    pushLog(state, `商人收了 ${price} 金镑，在你地图上画了几处。`, 'good');
  } else if (entry.service === 'cleanse') {
    const before = p.craze;
    p.craze = Math.max(0, p.craze - 40);
    p.statuses = p.statuses.filter((s) => s.kind !== 'bleed' && s.kind !== 'poison');
    p.candle = Math.min(100, p.candle + 20);
    state.effects.cast(p.x, p.y, '#9b83b5');
    state.effects.pulse(p.x, p.y, '#9b83b5', 2.2);
    pushLog(state, `你在圣母像前跪下。低语退到墙外去了。（失控 ${before} → ${p.craze}）`, 'good');
  } else if (entry.service === 'purify') {
    const n = purifyCurses(state);
    p.craze = Math.max(0, p.craze - 30);
    state.effects.cast(p.x, p.y, '#9b83b5');
    state.effects.burst(p.x + 0.5, p.y + 0.5, '#e0bd6c', 12, 2.2);
    if (n > 0) {
      pushLog(state, `修女用银钳把那东西取了下来。它在圣水里叫了一声，然后不动了。（净化 ${n} 件诅咒物，失控 -30）`, 'system');
    } else {
      pushLog(state, '你身上没有挂着不该挂的东西。修女只替你续了一段烛。（失控 -30）', 'plain');
    }
  } else {
    p.maxHp += 4;
    p.hp = Math.min(p.maxHp, p.hp + 4);
    p.spirit = p.maxSpirit;
    p.candle = 100;
    p.craze = 0;
    state.effects.cast(p.x, p.y, '#e0bd6c');
    state.effects.burst(p.x + 0.5, p.y + 0.5, '#e0bd6c', 14, 2.4);
    pushLog(state, '修女把手按在你额头上。你听见很远的地方有一扇门关上。（生命上限 +4，失控清零）', 'system');
  }

  if (m.thanks) pushLog(state, m.thanks, 'whisper');
  return true;
}

function revealFloor(state: GameState): void {
  addStatus(state, 'sight', 12);
  for (const e of state.enemies) {
    for (let y = e.y - 2; y <= e.y + 2; y++) {
      for (let x = e.x - 2; x <= e.x + 2; x++) {
        if (!inBounds(state.map, x, y)) continue;
        state.seen[idx(state.map, x, y)] = 1;
      }
    }
  }
  recomputeFov(state);
}

export function getWinLines(): string[] {
  return WIN_LINES;
}




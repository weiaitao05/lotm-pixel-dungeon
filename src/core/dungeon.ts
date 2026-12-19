import type { MapGrid, Rect, Tile, TileKind, Vec } from './types';
import type { Rng } from './rng';
import { int, shuffle } from './rng';

export interface FloorLayout {
  map: MapGrid;
  rooms: Rect[];
  start: Vec;
  stairs: Vec;
  bossRoom: Rect | null;
}

/** 屋内布局：柜台、老板站的位置、通回街上的门。 */
export interface InteriorLayout {
  map: MapGrid;
  start: Vec;
  keeper: Vec | null;
  exit: Vec;
}

/** 走不进去的地块。生活和地牢共用一套判定，别让房屋立面变成能穿的门。 */
const SOLID: TileKind[] = ['wall', 'facade', 'counter', 'shelf'];

const FLOOR_SIZE: Record<number, { w: number; h: number }> = {
  1: { w: 46, h: 32 },
  2: { w: 52, h: 36 },
  3: { w: 58, h: 40 },
};

export function idx(map: { w: number }, x: number, y: number): number {
  return y * map.w + x;
}

export function inBounds(map: { w: number; h: number }, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < map.w && y < map.h;
}

export function tileAt(map: MapGrid, x: number, y: number): Tile | null {
  if (!inBounds(map, x, y)) return null;
  return map.tiles[idx(map, x, y)];
}

export function isWalkable(map: MapGrid, x: number, y: number): boolean {
  const t = tileAt(map, x, y);
  return !!t && !SOLID.includes(t.kind);
}

export function blocksSight(map: MapGrid, x: number, y: number): boolean {
  const t = tileAt(map, x, y);
  return !t || SOLID.includes(t.kind);
}

/** 这一格属于哪个房间；走廊返回 -1。用来拦住"起疑就追出房间"的怪。 */
export function roomIdAt(map: MapGrid, x: number, y: number): number {
  for (let i = 0; i < map.rooms.length; i++) {
    const r = map.rooms[i];
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

export function roomCenter(r: Rect): Vec {
  return { x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) };
}

function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x - 1 < b.x + b.w &&
    a.x + a.w + 1 > b.x &&
    a.y - 1 < b.y + b.h &&
    a.y + a.h + 1 > b.y
  );
}

function roomTiles(r: Rect): Vec[] {
  const out: Vec[] = [];
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.w; x++) out.push({ x, y });
  }
  return out;
}

/**
 * 真正的门洞：这一格左右都是墙（竖直通行），或者上下都是墙（水平通行）。
 * 只有这种单格通道才配装门，贴边走廊不会整排变成门，也不会出现"门后是墙"。
 */
function isDoorway(map: MapGrid, x: number, y: number): boolean {
  const wallL = !isWalkable(map, x - 1, y);
  const wallR = !isWalkable(map, x + 1, y);
  const wallU = !isWalkable(map, x, y - 1);
  const wallD = !isWalkable(map, x, y + 1);
  const verticalPass = wallL && wallR && (!wallU || !wallD);
  const horizontalPass = wallU && wallD && (!wallL || !wallR);
  return verticalPass || horizontalPass;
}

export function generateFloor(rng: Rng, floor: number): FloorLayout {
  const size = FLOOR_SIZE[floor] ?? FLOOR_SIZE[3];
  const map: MapGrid = {
    w: size.w,
    h: size.h,
    tiles: Array.from({ length: size.w * size.h }, () => ({ kind: 'wall', shade: int(rng, 0, 3) }) as Tile),
    rooms: [],
  };

  const rooms: Rect[] = [];
  const targetRooms = 8 + floor;
  for (let attempt = 0; attempt < 260 && rooms.length < targetRooms; attempt++) {
    const w = int(rng, 5, 10);
    const h = int(rng, 4, 7);
    const x = int(rng, 1, map.w - w - 2);
    const y = int(rng, 1, map.h - h - 2);
    const r: Rect = { x, y, w, h };
    if (rooms.some((o) => overlaps(o, r))) continue;
    rooms.push(r);
  }
  map.rooms = rooms;

  const carve = (x: number, y: number) => {
    const t = map.tiles[idx(map, x, y)];
    if (t.kind === 'wall') t.kind = 'floor';
  };

  for (const r of rooms) {
    for (const p of roomTiles(r)) carve(p.x, p.y);
  }

  const sorted = [...rooms].sort((a, b) => roomCenter(a).x - roomCenter(b).x);
  const link = (a: Rect, b: Rect) => {
    const ca = roomCenter(a);
    const cb = roomCenter(b);
    const horizontalFirst = int(rng, 0, 1) === 0;
    if (horizontalFirst) {
      for (let x = Math.min(ca.x, cb.x); x <= Math.max(ca.x, cb.x); x++) carve(x, ca.y);
      for (let y = Math.min(ca.y, cb.y); y <= Math.max(ca.y, cb.y); y++) carve(cb.x, y);
    } else {
      for (let y = Math.min(ca.y, cb.y); y <= Math.max(ca.y, cb.y); y++) carve(ca.x, y);
      for (let x = Math.min(ca.x, cb.x); x <= Math.max(ca.x, cb.x); x++) carve(x, cb.y);
    }
  };

  for (let i = 0; i + 1 < sorted.length; i++) link(sorted[i], sorted[i + 1]);
  // 额外的回路：让地图不是一棵树，走位才有选择
  for (let i = 0; i < 2 + floor && rooms.length > 3; i++) {
    const a = rooms[int(rng, 0, rooms.length - 1)];
    const b = rooms[int(rng, 0, rooms.length - 1)];
    if (a !== b) link(a, b);
  }

  // 门：只开在单格门洞上，每间房最多两扇，且彼此不相邻
  for (const r of rooms) {
    const openings: Vec[] = [];
    const inside = new Set(roomTiles(r).map((p) => `${p.x},${p.y}`));
    const consider = (x: number, y: number) => {
      if (!inBounds(map, x, y) || inside.has(`${x},${y}`)) return;
      const t = map.tiles[idx(map, x, y)];
      if (t.kind !== 'floor') return;
      if (!isDoorway(map, x, y)) return;
      openings.push({ x, y });
    };
    for (let x = r.x; x < r.x + r.w; x++) {
      consider(x, r.y - 1);
      consider(x, r.y + r.h);
    }
    for (let y = r.y; y < r.y + r.h; y++) {
      consider(r.x - 1, y);
      consider(r.x + r.w, y);
    }
    shuffle(rng, openings);
    const chosen: Vec[] = [];
    for (const p of openings) {
      if (chosen.some((c) => Math.abs(c.x - p.x) + Math.abs(c.y - p.y) <= 1)) continue;
      chosen.push(p);
      if (chosen.length >= 2) break;
    }
    for (const p of chosen) {
      const t = map.tiles[idx(map, p.x, p.y)];
      if (t.kind === 'floor') t.kind = 'door';
    }
  }

  const startRoom = sorted[0];
  const start = roomCenter(startRoom);
  let far = sorted[sorted.length - 1];
  let farDist = -1;
  for (const r of sorted) {
    const c = roomCenter(r);
    const d = Math.abs(c.x - start.x) + Math.abs(c.y - start.y);
    if (d > farDist) {
      farDist = d;
      far = r;
    }
  }
  const stairs = roomCenter(far);
  const stairsTile = map.tiles[idx(map, stairs.x, stairs.y)];
  stairsTile.kind = 'stairs';

  return {
    map,
    rooms: sorted,
    start,
    stairs,
    bossRoom: floor === 3 ? far : null,
  };
}

/** 生活区街面上每扇店门的位置。坐标固定，走出去再走回来还是同一扇门。 */
export const STREET_SHOPS: { id: string; x: number; y: number }[] = [
  { id: 'apothecary', x: 5, y: 4 },
  { id: 'exchange', x: 14, y: 4 },
  { id: 'forge', x: 24, y: 4 },
  { id: 'newspaper', x: 34, y: 4 },
  { id: 'home', x: 5, y: 23 },
  { id: 'temple', x: 14, y: 23 },
  { id: 'blackmarket', x: 24, y: 23 },
  { id: 'pawn', x: 33, y: 23 },
  { id: 'carriage', x: 40, y: 23 },
];

export const STREET_SIZE = { w: 45, h: 27 };
/** 中央广场那口通往下水道的石阶 */
export const STREET_STAIRS: Vec = { x: 22, y: 14 };

/**
 * 生活区：一条街，两排房子。
 * 北面是药铺、交易行、铁匠铺，南面是家、圣堂、后巷黑市，街心一口下地牢的石阶。
 * 没有活物、没有陷阱——这里不杀人，只收钱。
 */
export function generateHub(rng: Rng): FloorLayout {
  const { w, h } = STREET_SIZE;
  const map: MapGrid = {
    w,
    h,
    tiles: Array.from({ length: w * h }, () => ({ kind: 'facade', shade: int(rng, 0, 3) }) as Tile),
    rooms: [],
  };

  const put = (x: number, y: number, kind: TileKind, extra?: Partial<Tile>) => {
    if (!inBounds(map, x, y)) return;
    const t = map.tiles[idx(map, x, y)];
    t.kind = kind;
    if (extra) Object.assign(t, extra);
  };

  // 外圈是城市本身：看不见尽头的砖墙
  for (let x = 0; x < w; x++) {
    put(x, 0, 'wall');
    put(x, h - 1, 'wall');
  }
  for (let y = 0; y < h; y++) {
    put(0, y, 'wall');
    put(w - 1, y, 'wall');
  }

  // 南北两条主街由中央大道连接；中间的住宅岛把街区切出转弯与门牌。
  for (let y = 5; y <= 22; y++) {
    for (let x = 1; x < w - 1; x++) put(x, y, 'street');
  }
  for (let y = 11; y <= 16; y++) {
    for (let x = 2; x <= 9; x++) put(x, y, 'facade');
    for (let x = 32; x <= 42; x++) put(x, y, 'facade');
  }
  // 住宅岛的后墙、侧巷与中央广场都留足两格，不能堵死任何一家店。
  for (let y = 10; y <= 17; y++) {
    for (let x = 19; x <= 25; x++) put(x, y, 'street');
  }

  // 店门：嵌在房屋立面上，踩上去就进屋
  for (const s of STREET_SHOPS) {
    const t = map.tiles[idx(map, s.x, s.y)];
    t.kind = 'door';
    t.shop = s.id;
    // 门框两边的墙脚，别让门悬在路中间
    put(s.x - 1, s.y, 'facade');
    put(s.x + 1, s.y, 'facade');
  }

  // 街心血路：通往下水道的石阶
  put(STREET_STAIRS.x, STREET_STAIRS.y, 'stairs');

  const start: Vec = { x: 22, y: 20 };
  const room: Rect = { x: 1, y: 5, w: w - 2, h: 18 };
  map.rooms = [room];

  return { map, rooms: [room], start, stairs: STREET_STAIRS, bossRoom: null };
}

/** 店门的坐标；找不到就返回 null（比如地牢里的门）。 */
export function doorSpot(map: MapGrid, shopId: string): Vec | null {
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const t = map.tiles[idx(map, x, y)];
      if (t.kind === 'door' && t.shop === shopId) return { x, y };
    }
  }
  return null;
}

/**
 * 店里：一间自己的屋子。柜台横在中间，老板站在柜台后面，
 * 两边是货架，脚底下一扇通回街上的门。
 * 数字固定，玩家出门再进来，看见的还是同一间铺子。
 */
export function generateInterior(shopId: string): InteriorLayout {
  const w = 17;
  const h = 13;
  const map: MapGrid = {
    w,
    h,
    tiles: Array.from({ length: w * h }, () => ({ kind: 'wall', shade: 0 }) as Tile),
    rooms: [],
  };
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) map.tiles[idx(map, x, y)].kind = 'floor';
  }
  const room: Rect = { x: 1, y: 1, w: w - 2, h: h - 2 };
  map.rooms = [room];

  const put = (x: number, y: number, kind: TileKind, extra?: Partial<Tile>) => {
    const t = map.tiles[idx(map, x, y)];
    t.kind = kind;
    if (extra) Object.assign(t, extra);
  };

  // 柜台：横在屋子中段，留一个口子给愿意绕到后面的人
  for (let x = 3; x <= 13; x++) put(x, 5, 'counter');
  put(8, 5, 'floor');

  // 靠墙的货架：这些格子走不进去，看得见货
  for (const x of [2, 14]) {
    for (const y of [2, 3, 4]) put(x, y, 'shelf');
  }
  put(2, 8, 'shelf');
  put(14, 8, 'shelf');

  // 底边一扇门回街上
  const exit: Vec = { x: 8, y: h - 1 };
  put(exit.x, exit.y, 'door', { exit: true });

  const start: Vec = { x: 8, y: h - 2 };
  let keeper: Vec | null = { x: 8, y: 4 };

  if (shopId === 'home') {
    // 自己家：一张床、一张书桌、一排书。没有老板。
    keeper = null;
    put(13, 2, 'counter');
    put(13, 3, 'counter');
    put(3, 2, 'counter');
    put(3, 1, 'shelf');
    put(4, 1, 'shelf');
    put(13, 1, 'shelf');
  }

  return { map, start, keeper, exit };
}

/** 随机取房间内的空地（排除起点房间与已占用格子）。 */export function randomFloorInRoom(rng: Rng, layout: FloorLayout, room: Rect, taken: Set<number>): Vec | null {
  const cells = roomTiles(room).filter(
    (p) => isWalkable(layout.map, p.x, p.y) && !taken.has(idx(layout.map, p.x, p.y)),
  );
  if (cells.length === 0) return null;
  return cells[int(rng, 0, cells.length - 1)];
}

export function floorTiles(layout: FloorLayout): Vec[] {
  const out: Vec[] = [];
  for (let y = 0; y < layout.map.h; y++) {
    for (let x = 0; x < layout.map.w; x++) {
      if (isWalkable(layout.map, x, y)) out.push({ x, y });
    }
  }
  return out;
}

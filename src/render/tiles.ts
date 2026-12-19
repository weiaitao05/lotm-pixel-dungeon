import type { TileKind } from '../core/types';

/** 一格 48 像素；地图采用低对比大块纹理，角色以 32×32 逻辑像素分部位绘制。 */
export const TILE = 48;

const C = {
  floorA: '#28241f',
  floorB: '#2c2721',
  floorC: '#302a23',
  floorMortar: '#1c1814',
  wallA: '#191612',
  wallB: '#2a251e',
  wallCap: '#493e30',
  wallMortar: '#100e0c',
  wood: '#432f1f',
  woodLight: '#6b4930',
  woodSeam: '#291a10',
  iron: '#a97f38',
  step: '#40382e',
  stepRiser: '#1e1a15',
  stepTop: '#100e0b',
  cobbleA: '#38332c',
  cobbleB: '#322e27',
  cobbleC: '#3e382f',
  cobbleSeam: '#1c1915',
  plasterA: '#3a3227',
  plasterB: '#463c2e',
  plasterTrim: '#65543d',
  counterTop: '#5b4128',
  counterEdge: '#8d6638',
  counterGrain: '#352316',
  shelfWood: '#452f1c',
  shelfBack: '#21170f',
  shelfBrass: '#b38a43',
};

function hash(x: number, y: number, v: number): number {
  let h = x * 374761393 + y * 668265263 + v * 2147483647;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function makeCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = TILE;
  c.height = TILE;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

/** 2×2 块低对比旧石砖，纹理退到人物后面，只保留少量缺损。 */
function floorTile(variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.floorMortar;
  ctx.fillRect(0, 0, TILE, TILE);
  const cell = 24;
  for (let gy = 0; gy < 2; gy++) {
    for (let gx = 0; gx < 2; gx++) {
      const ox = gx * cell;
      const oy = gy * cell;
      const n = hash(gx + 3, gy + 7, variant);
      ctx.fillStyle = n > 0.72 ? C.floorC : n > 0.3 ? C.floorB : C.floorA;
      ctx.fillRect(ox + 1, oy + 1, cell - 2, cell - 2);
      ctx.fillStyle = 'rgba(236,218,180,0.035)';
      ctx.fillRect(ox + 2, oy + 2, cell - 5, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(ox + 2, oy + cell - 3, cell - 4, 1);
      if (n > 0.38) {
        const dx = ox + 5 + Math.floor(hash(gx * 9, gy + 11, variant) * 13);
        const dy = oy + 5 + Math.floor(hash(gx + 5, gy * 7, variant) * 13);
        ctx.fillStyle = 'rgba(0,0,0,0.16)';
        ctx.fillRect(dx, dy, 2, 1);
      }
      if (n > 0.84) {
        ctx.fillStyle = C.floorMortar;
        ctx.fillRect(ox + 8, oy + 11, 6, 1);
        ctx.fillRect(ox + 13, oy + 12, 1, 3);
      }
    }
  }
  return c;
}

function wallTile(variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.wallMortar;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = C.wallA;
  ctx.fillRect(0, 4, TILE, TILE - 4);
  // 墙帽保留体积，砖面降低密度和明暗差，避免与人物轮廓争夺注意力。
  ctx.fillStyle = '#584a38';
  ctx.fillRect(0, 0, TILE, 2);
  ctx.fillStyle = C.wallCap;
  ctx.fillRect(0, 2, TILE, 3);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, 5, TILE, 2);
  const brickH = 8;
  for (let row = 0; row < 6; row++) {
    const y = 7 + row * brickH;
    if (y >= TILE - 2) break;
    const offset = row % 2 === 0 ? 0 : 8;
    for (let bx = -offset; bx < TILE; bx += 16) {
      const n = hash(bx + 48, row, variant);
      ctx.fillStyle = n > 0.84 ? '#332b21' : n > 0.22 ? C.wallB : '#242019';
      ctx.fillRect(bx + 1, y, 14, brickH - 1);
      ctx.fillStyle = 'rgba(238,210,160,0.04)';
      ctx.fillRect(bx + 2, y + 1, 10, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(bx + 2, y + brickH - 2, 11, 1);
      if (n > 0.86) {
        ctx.fillStyle = '#191511';
        ctx.fillRect(bx + 6, y + 3, 1, 2);
        ctx.fillRect(bx + 7, y + 4, 3, 1);
      }
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(0, TILE - 3, TILE, 3);
  return c;
}

function doorTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.wallA;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = C.wallCap;
  ctx.fillRect(0, 0, TILE, 5);
  ctx.fillStyle = '#19110c';
  ctx.fillRect(5, 6, 38, 42);
  ctx.fillStyle = C.wood;
  ctx.fillRect(7, 7, 34, 41);
  for (let x = 8; x < 41; x += 6) {
    ctx.fillStyle = C.woodLight;
    ctx.fillRect(x, 8, 4, 38);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(x + 4, 8, 1, 38);
  }
  // 上下两块嵌板、铜钉和门把手。
  for (const y of [12, 29]) {
    ctx.fillStyle = C.woodSeam;
    ctx.fillRect(11, y, 25, 12);
    ctx.fillStyle = '#513621';
    ctx.fillRect(13, y + 2, 21, 8);
    ctx.fillStyle = 'rgba(255,220,160,0.09)';
    ctx.fillRect(14, y + 3, 18, 1);
  }
  ctx.fillStyle = '#20150e';
  ctx.fillRect(7, 25, 34, 2);
  ctx.fillStyle = C.iron;
  for (const x of [9, 38]) for (const y of [10, 26, 43]) ctx.fillRect(x, y, 2, 2);
  ctx.fillRect(33, 25, 4, 4);
  ctx.fillStyle = '#e0bd6c';
  ctx.fillRect(34, 25, 2, 1);
  return c;
}

function stairsTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.stepTop;
  ctx.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 6; i++) {
    const y = 4 + i * 7;
    const inset = 3 + i;
    ctx.fillStyle = i % 2 === 0 ? C.step : '#373028';
    ctx.fillRect(inset, y, TILE - inset * 2, 4);
    ctx.fillStyle = 'rgba(238,220,180,0.12)';
    ctx.fillRect(inset + 1, y, TILE - inset * 2 - 2, 1);
    ctx.fillStyle = C.stepRiser;
    ctx.fillRect(inset, y + 4, TILE - inset * 2, 3);
  }
  ctx.fillStyle = C.iron;
  ctx.fillRect(21, 0, 6, 2);
  ctx.fillStyle = 'rgba(224,189,108,0.18)';
  ctx.fillRect(19, 2, 10, 2);
  return c;
}

/** 街面：大块低对比鹅卵石，湿光稀疏，避免密集成网格。 */
function streetTile(variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.cobbleSeam;
  ctx.fillRect(0, 0, TILE, TILE);
  const hgt = 12;
  for (let row = 0; row < 4; row++) {
    const offset = (row % 2) * 8;
    for (let col = -1; col < 4; col++) {
      const n = hash(col + 11, row + 5, variant);
      const w = 14 + Math.floor(hash(col, row, variant + 3) * 2);
      const x = col * 16 + offset;
      const y = row * hgt;
      ctx.fillStyle = n > 0.72 ? C.cobbleC : n > 0.28 ? C.cobbleA : C.cobbleB;
      ctx.fillRect(x + 1, y + 1, w - 1, hgt - 2);
      ctx.fillStyle = 'rgba(230,218,184,0.04)';
      ctx.fillRect(x + 2, y + 2, Math.max(2, w - 4), 1);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x + 1, y + hgt - 2, w - 1, 1);
      if (n > 0.88) {
        ctx.fillStyle = 'rgba(150,170,165,0.09)';
        ctx.fillRect(x + 4, y + 4, Math.max(2, w - 7), 1);
      }
    }
  }
  return c;
}

function facadeTile(variant: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = variant % 2 === 0 ? C.plasterA : C.plasterB;
  ctx.fillRect(0, 0, TILE, TILE);
  for (let i = 0; i < 8; i++) {
    const px = Math.floor(hash(i, variant, 1) * TILE);
    const py = Math.floor(hash(variant, i, 2) * TILE);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,235,200,0.025)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, i % 4 === 0 ? 3 : 2, 1);
  }
  ctx.fillStyle = '#746044';
  ctx.fillRect(0, 0, TILE, 2);
  ctx.fillStyle = C.plasterTrim;
  ctx.fillRect(0, 2, TILE, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.48)';
  ctx.fillRect(0, 6, TILE, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, TILE - 4, TILE, 4);

  if (variant === 1 || variant === 2) {
    const wx = variant === 1 ? 8 : 23;
    const wy = variant === 1 ? 13 : 20;
    ctx.fillStyle = '#21150e';
    ctx.fillRect(wx - 3, wy - 3, 20, 25);
    ctx.fillStyle = '#5a3d27';
    ctx.fillRect(wx - 1, wy - 1, 16, 21);
    ctx.fillStyle = '#11181d';
    ctx.fillRect(wx + 1, wy + 1, 12, 17);
    ctx.fillStyle = 'rgba(224,189,108,0.22)';
    ctx.fillRect(wx + 2, wy + 2, 4, 6);
    ctx.fillStyle = 'rgba(143,179,166,0.13)';
    ctx.fillRect(wx + 8, wy + 10, 4, 6);
    ctx.fillStyle = '#432f1f';
    ctx.fillRect(wx + 6, wy, 2, 19);
    ctx.fillRect(wx, wy + 8, 14, 2);
    ctx.fillStyle = '#1b120c';
    ctx.fillRect(wx - 3, wy + 21, 20, 2);
    ctx.fillStyle = '#65543d';
    ctx.fillRect(wx - 4, wy + 23, 22, 2);
  } else {
    const px = variant === 0 ? 7 : 36;
    ctx.fillStyle = '#211a14';
    ctx.fillRect(px, 5, 5, TILE - 10);
    ctx.fillStyle = '#554839';
    ctx.fillRect(px + 1, 5, 1, TILE - 10);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = '#17120e';
      ctx.fillRect(px - 2, 9 + i * 6, 9, 2);
      ctx.fillStyle = '#6b5b46';
      ctx.fillRect(px - 1, 9 + i * 6, 7, 1);
    }
    ctx.fillStyle = 'rgba(20,15,11,0.25)';
    ctx.fillRect(variant === 0 ? 25 : 12, 29, 12, 8);
    ctx.fillStyle = 'rgba(110,88,60,0.15)';
    ctx.fillRect(variant === 0 ? 26 : 13, 30, 10, 1);
  }
  return c;
}

function counterTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.counterGrain;
  ctx.fillRect(0, 0, TILE, TILE);
  for (let y = 5; y < TILE; y += 7) {
    ctx.fillStyle = C.counterTop;
    ctx.fillRect(0, y, TILE, 5);
    ctx.fillStyle = 'rgba(239,204,145,0.08)';
    ctx.fillRect(0, y + 1, TILE, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillRect(0, y + 5, TILE, 2);
  }
  for (let i = 0; i < 11; i++) {
    const x = Math.floor(hash(i, 3, 7) * TILE);
    const y = 7 + Math.floor(hash(i, 9, 2) * 34);
    ctx.fillStyle = 'rgba(25,14,8,0.34)';
    ctx.fillRect(x, y, 1, 5 + (i % 5));
    if (i % 3 === 0) ctx.fillRect(x + 1, y + 3, 3, 1);
  }
  ctx.fillStyle = '#b18148';
  ctx.fillRect(0, 0, TILE, 2);
  ctx.fillStyle = C.counterEdge;
  ctx.fillRect(0, 2, TILE, 3);
  ctx.fillStyle = 'rgba(255,225,170,0.24)';
  ctx.fillRect(0, 1, TILE, 1);
  return c;
}

function shelfTile(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas();
  ctx.fillStyle = C.shelfBack;
  ctx.fillRect(0, 0, TILE, TILE);
  ctx.fillStyle = 'rgba(255,230,180,0.025)';
  for (let y = 3; y < TILE; y += 5) ctx.fillRect(4, y, TILE - 8, 1);
  ctx.fillStyle = C.shelfWood;
  ctx.fillRect(0, 0, 4, TILE);
  ctx.fillRect(TILE - 4, 0, 4, TILE);
  ctx.fillStyle = '#6b4729';
  ctx.fillRect(1, 0, 1, TILE);
  ctx.fillRect(TILE - 4, 0, 1, TILE);
  for (const y of [14, 30, 45]) {
    ctx.fillStyle = C.shelfWood;
    ctx.fillRect(3, y, TILE - 6, 3);
    ctx.fillStyle = '#765033';
    ctx.fillRect(4, y, TILE - 8, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(3, y + 3, TILE - 6, 2);
  }
  const goods: [number, number, number, number, string][] = [
    [7, 6, 5, 8, '#5b6c4f'], [15, 4, 6, 10, '#6c537d'], [25, 7, 5, 7, '#8b302a'], [34, 3, 5, 11, '#8fb3a6'],
    [6, 21, 7, 9, '#a97f38'], [17, 23, 5, 7, '#3b564e'], [26, 19, 8, 11, '#5b4f66'], [37, 22, 4, 8, '#872e27'],
    [8, 35, 5, 10, '#877257'], [18, 38, 8, 7, '#c9c0aa'], [30, 34, 6, 11, '#493a56'],
  ];
  for (const [x, y, w, h, col] of goods) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 1);
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x + 1, y + 1, 1, Math.max(1, h - 3));
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x + w - 2, y + 1, 1, h - 1);
  }
  ctx.fillStyle = C.shelfBrass;
  ctx.fillRect(4, 0, TILE - 8, 1);
  return c;
}

let tilesetCache: Record<TileKind, HTMLCanvasElement[]> | null = null;

export function tileset(): Record<TileKind, HTMLCanvasElement[]> {
  if (tilesetCache) return tilesetCache;
  tilesetCache = {
    floor: [0, 1, 2, 3].map(floorTile),
    wall: [0, 1, 2, 3].map(wallTile),
    door: [doorTile()],
    stairs: [stairsTile()],
    street: [0, 1, 2, 3].map(streetTile),
    facade: [0, 1, 2, 3].map(facadeTile),
    counter: [counterTile()],
    shelf: [shelfTile()],
  };
  return tilesetCache;
}

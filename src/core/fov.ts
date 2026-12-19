import type { MapGrid, Player } from './types';
import { blocksSight, idx } from './dungeon';

function trace(map: MapGrid, x0: number, y0: number, x1: number, y1: number, doorBlocks: boolean): boolean {
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  let x = x0;
  let y = y0;
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  while (!(x === x1 && y === y1)) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
    if (x === x1 && y === y1) break;
    const t = map.tiles[idx(map, x, y)];
    if (blocksSight(map, x, y)) return false;
    if (doorBlocks && t && t.kind === 'door') return false;
  }
  return true;
}

/** 从 (x0,y0) 到 (x1,y1) 之间有没有挡视线的东西（不含两端自身）。 */
export function lineOfSight(map: MapGrid, x0: number, y0: number, x1: number, y1: number): boolean {
  return trace(map, x0, y0, x1, y1, false);
}

/**
 * 活物的视线：门对它们是不透明的。
 * 你贴着门缝能看见屋里的人，他看不见你——这就是门后偷袭的由来。
 */
export function lineOfSightEnemy(map: MapGrid, x0: number, y0: number, x1: number, y1: number): boolean {
  return trace(map, x0, y0, x1, y1, true);
}

export function lightRadius(player: Player): number {
  const mirror =
    player.relics.includes('mirror') || player.relicBox.includes('mirror') ? 1 : 0;
  const sight = player.statuses.some((s) => s.kind === 'sight') ? 2 : 0;
  if (player.candle <= 0) return 2 + mirror + sight;
  if (player.candle <= 25) return 4 + mirror + sight;
  if (player.candle <= 60) return 6 + mirror + sight;
  return 7 + mirror + sight;
}

/** 返回本次可见集合，同时把看见过的格子写进 seen。 */
export function computeFov(map: MapGrid, px: number, py: number, radius: number, seen: Uint8Array): Uint8Array {
  const visible = new Uint8Array(map.w * map.h);
  const r = Math.max(1, Math.floor(radius));
  const r2 = (r + 0.5) * (r + 0.5);
  for (let y = py - r; y <= py + r; y++) {
    for (let x = px - r; x <= px + r; x++) {
      if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
      const d2 = (x - px) * (x - px) + (y - py) * (y - py);
      if (d2 > r2) continue;
      if (x === px && y === py) {
        visible[idx(map, x, y)] = 1;
        seen[idx(map, x, y)] = 1;
        continue;
      }
      if (lineOfSight(map, px, py, x, y)) {
        visible[idx(map, x, y)] = 1;
        seen[idx(map, x, y)] = 1;
      }
    }
  }
  return visible;
}

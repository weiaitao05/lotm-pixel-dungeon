import type { WeaponId } from '../core/types';

/**
 * 地面与背包外的武器剪影。
 * 每把武器用自己的轮廓说话：刀是刀、矛是矛、枪是枪，而不是统一的"武器图标"。
 */
const PALETTE = {
  k: '#0a0908',
  steel: '#c9c0aa',
  bright: '#ece4d1',
  wood: '#66553f',
  gold: '#e0bd6c',
  dark: '#3a3129',
  purple: '#8a6fa0',
  silver: '#dfe7e0',
  ember: '#d2783f',
  card: '#f0e8d6',
  blood: '#b6473a',
};

export function drawGroundWeapon(
  ctx: CanvasRenderingContext2D,
  id: WeaponId,
  px: number,
  py: number,
  size: number,
  time: number,
  alpha = 1,
): void {
  if (id === 'fists') return;
  const unit = size / 16;
  const x0 = px + size * 0.5;
  const y0 = py + size * 0.5;
  const bob = Math.round(Math.sin(time / 620 + px * 0.05) * 0.5);
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x0 + x * unit), Math.round(y0 + (y + bob) * unit), Math.max(1, Math.round(w * unit)), Math.max(1, Math.round(h * unit)));
  };

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;

  // 所有武器脚下都有同一条影子，先让它们落在同一个地面上
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(Math.round(x0 - 5 * unit), Math.round(y0 + 6 * unit), Math.round(10 * unit), Math.max(1, Math.round(unit)));

  switch (id) {
    case 'dagger':
      rect(-0.5, -7, 1, 9, PALETTE.k);
      rect(0, -6, 1, 7, PALETTE.steel);
      rect(-2, 2, 4, 1, PALETTE.gold);
      rect(-0.5, 3, 1, 3, PALETTE.wood);
      break;
    case 'rapier':
      rect(-0.5, -9, 1, 12, PALETTE.k);
      rect(0, -8, 1, 10, PALETTE.bright);
      rect(-2, 3, 4, 1, PALETTE.gold);
      rect(-0.5, 4, 1, 3, PALETTE.wood);
      break;
    case 'mask_rapier':
      rect(-0.5, -9, 1, 12, PALETTE.k);
      rect(0, -8, 1, 10, PALETTE.silver);
      rect(-2, 2, 5, 3, PALETTE.k);
      rect(-1, 3, 3, 1, PALETTE.silver);
      rect(-0.5, 5, 1, 3, PALETTE.wood);
      break;
    case 'cane':
      rect(-0.5, -8, 1, 14, PALETTE.k);
      rect(0, -7, 1, 12, PALETTE.wood);
      rect(-1.5, -9, 4, 2, PALETTE.k);
      rect(-1, -9, 2, 1, PALETTE.gold);
      break;
    case 'spear':
    case 'sun_spear': {
      const sun = id === 'sun_spear';
      rect(-0.5, -4, 1, 11, PALETTE.k);
      rect(0, -3, 1, 9, PALETTE.wood);
      rect(-1, -9, 3, 6, PALETTE.k);
      rect(-0.5, -8, 2, 4, sun ? PALETTE.gold : PALETTE.steel);
      rect(0, -8, 1, 3, PALETTE.bright);
      if (sun) rect(-2, -7, 1, 1, PALETTE.gold);
      break;
    }
    case 'cleaver':
      rect(-0.5, -3, 1, 9, PALETTE.wood);
      rect(-5, -9, 8, 7, PALETTE.k);
      rect(-4, -8, 6, 5, PALETTE.steel);
      rect(-4, -8, 5, 1, PALETTE.bright);
      rect(-4, -3, 6, 1, PALETTE.dark);
      break;
    case 'revolver':
    case 'storm_revolver': {
      const storm = id === 'storm_revolver';
      rect(-5, -4, 11, 3, PALETTE.k);
      rect(-4, -3, 8, 1, storm ? PALETTE.purple : PALETTE.dark);
      rect(-1, -1, 3, 5, PALETTE.k);
      rect(0, 0, 1, 4, PALETTE.wood);
      rect(-3, -3, 3, 3, PALETTE.k);
      rect(-3, -3, 2, 2, storm ? PALETTE.purple : PALETTE.gold);
      rect(4, -3, 2, 1, PALETTE.bright);
      break;
    }
    case 'bell':
      rect(-1, -6, 2, 1, PALETTE.k);
      rect(-2, -5, 4, 1, PALETTE.gold);
      rect(-3, -4, 6, 5, PALETTE.k);
      rect(-2, -4, 4, 4, PALETTE.gold);
      rect(-3, 1, 6, 1, PALETTE.bright);
      rect(-0.5, 2, 1, 2, PALETTE.k);
      break;
    case 'whisper_blade':
      rect(-0.5, -8, 1, 12, PALETTE.k);
      rect(0, -7, 1, 10, PALETTE.purple);
      rect(0, -7, 1, 2, PALETTE.bright);
      rect(-2, 3, 4, 1, PALETTE.dark);
      rect(-0.5, 4, 1, 3, PALETTE.wood);
      break;
    case 'finale_scythe':
      rect(-0.5, -2, 1, 9, PALETTE.wood);
      rect(-4, -9, 8, 2, PALETTE.k);
      rect(-5, -10, 4, 3, PALETTE.k);
      rect(-4, -9, 8, 1, PALETTE.steel);
      rect(-5, -9, 2, 2, PALETTE.steel);
      rect(-6, -7, 2, 1, PALETTE.blood);
      break;
    case 'card_fan':
      for (let i = -1; i <= 1; i++) {
        rect(i * 3 - 1.5, -6 + Math.abs(i) * 2, 3, 5, PALETTE.k);
        rect(i * 3 - 1, -5 + Math.abs(i) * 2, 2, 3, PALETTE.card);
        rect(i * 3, -4 + Math.abs(i) * 2, 1, 1, PALETTE.blood);
      }
      rect(-2, 2, 4, 1, PALETTE.dark);
      break;
    case 'flame_staff':
      rect(-0.5, -6, 1, 13, PALETTE.k);
      rect(0, -5, 1, 11, PALETTE.ember);
      rect(-2, -9, 4, 3, PALETTE.k);
      rect(-1, -8, 2, 1, PALETTE.gold);
      rect(-1, -10, 1, 1, PALETTE.ember);
      break;
    default:
      break;
  }
  ctx.restore();
}

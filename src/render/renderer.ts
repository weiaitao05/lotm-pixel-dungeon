import type { Enemy, GameState, SkillId, Vec } from '../core/types';
import { idx, tileAt } from '../core/dungeon';
import { isVisible, skillTargets } from '../core/game';
import { TILE, tileset } from './tiles';
import { drawSprite } from './sprites';
import { drawActor } from './actor';
import type { ActorMotion } from './actor';
import { drawGroundWeapon } from './weaponArt';
import { WEAPONS } from '../data/gear';
import { describeItem } from '../data/items';
import { ENEMIES } from '../data/pathways';
import { SHOPS } from '../data/shop';
import { LORE } from '../data/lore';

/** 招牌上的一枚小图形：药瓶、钱袋、刀、封印物、烛。 */
const SHOP_GLYPH: Record<string, string> = {
  apothecary: 'heal',
  exchange: 'gold',
  forge: 'weapon',
  blackmarket: 'relic_mirror',
  temple: 'candle',
  pawn: 'gold',
  newspaper: 'lore',
  carriage: 'candle',
  home: 'heart',
};

const ENEMY_SPRITE: Record<string, string> = {
  rat: 'rat',
  madman: 'madman',
  scavenger: 'scavenger',
  whisper: 'whisper',
  beggar: 'beggar',
  ghost: 'ghost',
  hound: 'hound',
  puppet: 'puppet',
  collector: 'collector',
  // 心魔借你的轮廓站起来，但颜色和动作都不对
  trial_8: 'madman',
  trial_7: 'puppet',
};

const PLAYER_SPRITE: Record<number, string> = { 9: 'player', 8: 'player8', 7: 'player7' };
const SPRITE_SCALE = TILE / 32;

export interface RenderOptions {
  time: number;
  preview: Vec[];
  targeting: boolean;
  hover: Vec | null;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private cols = 21;
  private rows = 15;
  private camX = 0;
  private camY = 0;
  private readonly facing = new Map<number, Vec>([[0, { x: 1, y: 0 }]]);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    canvas.width = this.cols * TILE;
    canvas.height = this.rows * TILE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas 2d unavailable');
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
  }

  setViewport(cols: number, rows: number): void {
    if (cols === this.cols && rows === this.rows) return;
    this.cols = cols;
    this.rows = rows;
    this.canvas.width = cols * TILE;
    this.canvas.height = rows * TILE;
    this.ctx.imageSmoothingEnabled = false;
  }

  toTile(clientX: number, clientY: number): Vec | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.floor(((clientX - rect.left) / rect.width) * this.cols);
    const y = Math.floor(((clientY - rect.top) / rect.height) * this.rows);
    return { x: this.camX + x, y: this.camY + y };
  }

  draw(state: GameState, opts: RenderOptions): void {
    const { ctx } = this;
    const { map, player } = state;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#080706';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    state.effects.tick(opts.time);

    this.camX = Math.max(0, Math.min(map.w - this.cols, player.x - Math.floor(this.cols / 2)));
    this.camY = Math.max(0, Math.min(map.h - this.rows, player.y - Math.floor(this.rows / 2)));
    if (map.w < this.cols) this.camX = Math.floor((map.w - this.cols) / 2);
    if (map.h < this.rows) this.camY = Math.floor((map.h - this.rows) / 2);

    const shake = state.effects.shakeOffset();

    const set = tileset();
    const sightActive = player.statuses.some((s) => s.kind === 'sight');
    const lit = (x: number, y: number) => isVisible(state, x, y);

    ctx.save();
    ctx.translate(shake.x, shake.y);

    // 地块
    for (let sy = 0; sy < this.rows; sy++) {
      for (let sx = 0; sx < this.cols; sx++) {
        const x = this.camX + sx;
        const y = this.camY + sy;
        if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
        const k = idx(map, x, y);
        const seen = state.seen[k] === 1;
        const vis = state.visible[k] === 1;
        if (!seen && !vis) continue;
        const tile = tileAt(map, x, y);
        if (!tile) continue;
        const variants = set[tile.kind];
        const img = variants[tile.shade % variants.length];
        const px = sx * TILE;
        const py = sy * TILE;
        ctx.drawImage(img, px, py);
        // 墙脚阴影：让地板有纵深，不做渐变
        if (tile.kind !== 'wall') {
          const above = tileAt(map, x, y - 1);
          if (above && above.kind === 'wall' && state.seen[idx(map, x, y - 1)] === 1) {
            ctx.fillStyle = 'rgba(0,0,0,0.42)';
            ctx.fillRect(px, py, TILE, 4);
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(px, py, TILE, 1);
          }
          const left = tileAt(map, x - 1, y);
          if (left && left.kind === 'wall') {
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(px, py, 2, TILE);
          }
        }
        if (!vis) {
          ctx.fillStyle = 'rgba(6,5,4,0.6)';
          ctx.fillRect(px, py, TILE, TILE);
        } else if (tile.kind !== 'wall') {
          const d = Math.hypot(x - player.x, y - player.y);
          // 街上挂着煤气灯，远处不该黑成一片；地牢里才让距离吃掉光
          const outdoor = state.floor === 0 && state.shopId === null;
          const cap = outdoor ? 0.18 : 0.46;
          const shade = Math.min(cap, Math.max(0, (d - 1.5) / 8) * cap);
          if (shade > 0.02) {
            ctx.fillStyle = `rgba(6,5,4,${shade.toFixed(3)})`;
            ctx.fillRect(px, py, TILE, TILE);
          }
        }
      }
    }

    // 店里铺一块主色地毯：进门先认出这是哪家店
    if (state.floor === 0 && state.shopId) {
      const shop = SHOPS[state.shopId];
      if (shop && state.shopId !== 'home') {
        const rx = (4 - this.camX) * TILE;
        const ry = (7 - this.camY) * TILE;
        const rw = 9 * TILE;
        const rh = 3 * TILE;
        ctx.globalAlpha = 0.07;
        ctx.fillStyle = shop.accent;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.globalAlpha = 0.2;
        ctx.strokeStyle = shop.accent;
        ctx.lineWidth = 2;
        ctx.strokeRect(rx + 3, ry + 3, rw - 6, rh - 6);
        ctx.globalAlpha = 1;
      }
      this.drawShopProps(state, opts.time);
    }

    // 地面遗留物
    for (const item of state.items) {
      const vis = lit(item.x, item.y);
      const seen = state.seen[idx(map, item.x, item.y)] === 1;
      if (!vis && !seen) continue;
      const spriteId =
        item.kind === 'relic' && item.relic
          ? `relic_${item.relic}`
          : item.kind === 'weapon' || item.kind === 'whetstone'
            ? 'weapon'
            : item.kind === 'armor' || item.kind === 'ward'
              ? 'armor'
              : item.kind === 'ring'
                ? 'relic_ring'
                : item.kind === 'vigor'
                  ? 'heal'
                  : item.kind === 'clarity' || item.kind === 'potion'
                    ? 'potion'
                    : item.kind;
      if (item.kind === 'weapon' && item.weapon) {
        // 地上掉的武器按自己的轮廓画，捡之前就能认出是哪一把
        const px = (item.x - this.camX) * TILE;
        const py = (item.y - this.camY) * TILE;
        drawGroundWeapon(ctx, item.weapon, px, py, TILE, opts.time, vis ? 1 : 0.5);
      } else {
        this.spriteAt(item.x, item.y, spriteId, vis ? 1 : 0.5);
      }
    }

    // 骸骨堆（可以翻找）
    for (const b of state.bones) {
      if (b.looted) continue;
      const vis = lit(b.x, b.y);
      if (!vis && state.seen[idx(map, b.x, b.y)] !== 1) continue;
      this.spriteAt(b.x, b.y, 'bones', vis ? 1 : 0.5);
    }

    // 入口：第一层站在这里能原路回生活区
    if (state.floor === 1) {
      const ent = state.entrance;
      const known = lit(ent.x, ent.y) || state.seen[idx(map, ent.x, ent.y)] === 1;
      if (known) {
        const px = (ent.x - this.camX) * TILE;
        const py = (ent.y - this.camY) * TILE;
        const pulse = 0.4 + Math.sin(opts.time / 420) * 0.18;
        ctx.fillStyle = `rgba(224,189,108,${pulse * 0.3})`;
        ctx.fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
        ctx.strokeStyle = `rgba(224,189,108,${pulse})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 5, py + 5, TILE - 10, TILE - 10);
      }
    }

    // 陷阱：要看得出是"地板的异样"，所以画在地块上、稍暗
    for (const t of state.traps) {
      if (!t.revealed) continue;
      const vis = lit(t.x, t.y);
      if (!vis && state.seen[idx(map, t.x, t.y)] !== 1) continue;
      const spriteId = t.armed ? (t.kind === 'spike' ? 'spike' : t.kind === 'snare' ? 'snare' : 'gasvent') : 'spike';
      this.spriteAt(t.x, t.y, spriteId, t.armed ? (vis ? 0.85 : 0.4) : 0.25);
    }

    // 施法环（在实体下方，像脚下的光晕）
    for (const r of state.effects.rings) {
      const age = state.effects.now - r.born;
      const k = age / r.ttl;
      const px = (r.x - this.camX) * TILE;
      const py = (r.y - this.camY) * TILE;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, r.maxR * TILE * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Boss 蓄力范围：斜线红纹
    for (const e of state.enemies) {
      if (!e.charge) continue;
      const radius = 2;
      for (let y = e.y - radius; y <= e.y + radius; y++) {
        for (let x = e.x - radius; x <= e.x + radius; x++) {
          if (Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) > radius) continue;
          if (x < this.camX || y < this.camY || x >= this.camX + this.cols || y >= this.camY + this.rows) continue;
          const px = (x - this.camX) * TILE;
          const py = (y - this.camY) * TILE;
          ctx.fillStyle = 'rgba(135,46,39,0.16)';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.strokeStyle = 'rgba(182,71,58,0.65)';
          ctx.lineWidth = 1;
          for (let i = -TILE; i < TILE; i += 8) {
            ctx.beginPath();
            ctx.moveTo(px + Math.max(0, i), py + Math.max(0, -i));
            ctx.lineTo(px + Math.min(TILE, i + TILE), py + Math.min(TILE, TILE - i));
            ctx.stroke();
          }
        }
      }
    }

    // 商人
    for (const m of state.merchants) {
      const vis = lit(m.x, m.y);
      const seen = state.seen[idx(map, m.x, m.y)] === 1;
      if (!vis && !seen) continue;
      const px = (m.x - this.camX) * TILE;
      const py = (m.y - this.camY) * TILE;
      this.shadowAt(m.x, m.y, vis ? 0.65 : 0.25);
      drawActor(this.ctx, m.sprite ?? 'merchant', px, py, TILE, {
        kind: 'idle',
        phase: 0,
        direction: { x: 1, y: 0 },
        time: opts.time + m.x * 97 + m.y * 53,
      }, vis ? 1 : 0.5);
      // 老板头上那盏小灯：有人在柜台后面，不是一张海报
      const glow = 0.28 + Math.sin(opts.time / 620) * 0.06;
      ctx.fillStyle = `rgba(224,189,108,${glow})`;
      ctx.fillRect(px + 15, py + 3, 18, 3);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(px + 21, py - 6, 6, 6);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(px + 23, py - 4, 2, 2);
    }

    // 店门：一块招牌、一道门帘。街上"哪家店"要一眼看得出来。
    if (state.floor === 0) {
      for (let sy = 0; sy < this.rows; sy++) {
        for (let sx = 0; sx < this.cols; sx++) {
          const x = this.camX + sx;
          const y = this.camY + sy;
          if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
          const t = map.tiles[idx(map, x, y)];
          if (t.kind !== 'door') continue;
          const k = idx(map, x, y);
          const known = state.seen[k] === 1 || state.visible[k] === 1;
          if (!known) continue;
          const dim = state.visible[k] !== 1;
          if (t.shop) this.drawShopFront(x, y, t.shop, dim, opts.time);
          else if (t.exit) this.drawExitDoor(x, y, dim);
        }
      }
    }

    if (state.floor === 0 && state.shopId === null) this.drawStreetProps(state, opts.time);

    // 活物
    for (const e of state.enemies) {
      const vis = lit(e.x, e.y);
      if (!vis && !sightActive) continue;
      if (!vis && sightActive && Math.hypot(e.x - player.x, e.y - player.y) > 11) continue;
      const alpha = vis ? 1 : 0.55;
      const n = state.effects.nudgeProgress(e.id);
      const step = state.effects.stepProgress(e.id);
      const attack = state.effects.attackProgress(e.id);
      if (attack && (attack.dx !== 0 || attack.dy !== 0)) {
        this.facing.set(e.id, { x: attack.dx, y: attack.dy });
      } else if (!attack && step && (step.dx !== 0 || step.dy !== 0)) {
        this.facing.set(e.id, { x: -Math.sign(step.dx), y: -Math.sign(step.dy) });
      }
      const direction = this.facing.get(e.id) ?? { x: 1, y: 0 };
      const motion: ActorMotion = attack
        ? { kind: 'attack', phase: attack.phase, direction, attack: attack.kind, time: opts.time }
        : step
          ? { kind: 'walk', phase: 1 - step.alpha, direction, time: opts.time }
          : n
            ? { kind: 'hurt', phase: 1 - n.alpha, direction, time: opts.time }
            : { kind: 'idle', phase: 0, direction, time: opts.time };
      // 出手中也保留格间位移，否则会在抬手瞬间被拉回格心，看起来像一跳
      const stepX = step?.dx ?? 0;
      const stepY = step?.dy ?? 0;
      const ox = (n?.dx ?? 0) + stepX;
      const oy = (n?.dy ?? 0) + stepY;
      this.shadowAt(e.x, e.y, alpha * 0.65, stepX, stepY);
      const px = (e.x - this.camX) * TILE + ox;
      const py = (e.y - this.camY) * TILE + oy;
      drawActor(this.ctx, ENEMY_SPRITE[e.kind] ?? 'rat', px, py, TILE, motion, alpha);
      if (e.hp < e.maxHp || e.state !== 'sleeping') {
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = '#0a0908';
        ctx.fillRect(px + 8, py - 8, 32, 5);
        ctx.fillStyle = e.kind === 'collector' ? '#b6473a' : '#872e27';
        ctx.fillRect(px + 9, py - 7, Math.round(30 * ratio), 3);
      }
      this.drawEnemyState(e, px, py, ctx, opts.time);
      if (e.charge) {
        ctx.fillStyle = '#e0bd6c';
        ctx.fillRect(px + 21, py - 16, 6, 6);
      }
      if (n) {
        ctx.fillStyle = `rgba(255,255,255,${0.5 * n.alpha})`;
        ctx.fillRect(px, py, TILE, TILE);
      }
    }

    // 玩家：位移只负责从旧格滑入；呼吸、跨步与抬手全部由分部位动作完成。
    const playerStep = state.effects.stepProgress(0);
    const playerAttack = state.effects.attackProgress(0);
    const pflash = state.effects.nudgeProgress(0);
    if (playerAttack && (playerAttack.dx !== 0 || playerAttack.dy !== 0)) {
      this.facing.set(0, { x: playerAttack.dx, y: playerAttack.dy });
    } else if (!playerAttack && playerStep && (playerStep.dx !== 0 || playerStep.dy !== 0)) {
      this.facing.set(0, { x: -Math.sign(playerStep.dx), y: -Math.sign(playerStep.dy) });
    }
    const playerDirection = this.facing.get(0) ?? { x: 1, y: 0 };
    const playerMotion: ActorMotion = playerAttack
      ? {
          kind: 'attack',
          phase: playerAttack.phase,
          direction: playerDirection,
          attack: playerAttack.kind,
          time: opts.time,
          weapon: player.weapon,
          extraordinary: WEAPONS[player.weapon].rarity === '非凡',
        }
      : playerStep
        ? { kind: 'walk', phase: 1 - playerStep.alpha, direction: playerDirection, time: opts.time, weapon: player.weapon }
        : pflash
          ? { kind: 'hurt', phase: 1 - pflash.alpha, direction: playerDirection, time: opts.time, weapon: player.weapon }
          : { kind: 'idle', phase: 0, direction: playerDirection, time: opts.time, weapon: player.weapon };
    const playerDx = (playerStep?.dx ?? 0) + (pflash?.dx ?? 0);
    const playerDy = (playerStep?.dy ?? 0) + (pflash?.dy ?? 0);
    this.shadowAt(player.x, player.y, 0.8, playerStep?.dx ?? 0, playerStep?.dy ?? 0);
    drawActor(
      this.ctx,
      PLAYER_SPRITE[player.seq] ?? 'player',
      (player.x - this.camX) * TILE + playerDx,
      (player.y - this.camY) * TILE + playerDy,
      TILE,
      playerMotion,
    );

    // 技能瞄准
    if (opts.targeting) {
      for (const cell of opts.preview) {
        const px = (cell.x - this.camX) * TILE;
        const py = (cell.y - this.camY) * TILE;
        if (px < -TILE || py < -TILE || px > this.canvas.width || py > this.canvas.height) continue;
        ctx.fillStyle = 'rgba(224,189,108,0.14)';
        ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(224,189,108,0.75)';
        ctx.lineWidth = 2;
        const c = 7;
        for (const [cx, cy, dx, dy] of [
          [px + 1, py + 1, 1, 1],
          [px + TILE - 1, py + 1, -1, 1],
          [px + 1, py + TILE - 1, 1, -1],
          [px + TILE - 1, py + TILE - 1, -1, -1],
        ] as const) {
          ctx.beginPath();
          ctx.moveTo(cx, cy + dy * c);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx + dx * c, cy);
          ctx.stroke();
        }
      }
      // 悬停到有效格：连线 + 高亮
      if (opts.hover && opts.preview.some((c) => c.x === opts.hover!.x && c.y === opts.hover!.y)) {
        const px = (opts.hover.x - this.camX) * TILE + TILE / 2;
        const py = (opts.hover.y - this.camY) * TILE + TILE / 2;
        const ppx = (player.x - this.camX) * TILE + TILE / 2;
        const ppy = (player.y - this.camY) * TILE + TILE / 2;
        ctx.strokeStyle = 'rgba(224,189,108,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ppx, ppy);
        ctx.lineTo(px, py);
        ctx.stroke();
        const hx = (opts.hover.x - this.camX) * TILE;
        const hy = (opts.hover.y - this.camY) * TILE;
        ctx.fillStyle = 'rgba(224,189,108,0.28)';
        ctx.fillRect(hx, hy, TILE, TILE);
      }
    }

    if (opts.hover && !opts.targeting) {
      const px = (opts.hover.x - this.camX) * TILE;
      const py = (opts.hover.y - this.camY) * TILE;
      ctx.strokeStyle = 'rgba(201,192,170,0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
    }

    // 粒子（在实体之上）
    for (const p of state.effects.particles) {
      const age = state.effects.now - p.born;
      const k = age / p.ttl;
      const px = (p.x - this.camX) * TILE;
      const py = (p.y - this.camY) * TILE;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.fillStyle = p.color;
      ctx.fillRect(px, py, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 浮动文字（最上层，黑边描边保证可读）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of state.effects.floats) {
      const age = state.effects.now - f.born;
      const k = age / f.ttl;
      const px = (f.x - this.camX) * TILE;
      const py = (f.y - this.camY) * TILE - f.rise * k;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.font = `bold ${f.size}px "Microsoft YaHei","PingFang SC",sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.strokeText(f.text, px, py);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, px, py);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    ctx.restore();

    // 晋升那一下：整屏先亮再退，压在场景之上、UI 之下
    const flash = state.effects.flash();
    if (flash.alpha > 0.004) {
      ctx.globalAlpha = flash.alpha;
      ctx.fillStyle = flash.color;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }

    const watched = player.statuses.find((s) => s.kind === 'watched');
    if (watched) this.drawGaze(opts.time, watched.turns);

    // 失控：低语扫描线（屏幕空间，不随震动）
    if (player.craze >= 60) {
      const lines = player.craze >= 85 ? 9 : 5;
      ctx.fillStyle = 'rgba(108,83,125,0.10)';
      for (let i = 0; i < lines; i++) {
        const h = (state.turn * 37 + i * 61) % this.canvas.height;
        ctx.fillRect(0, h, this.canvas.width, 1);
      }
    }

    // 悬停信息卡（屏幕空间，不随震动）
    if (opts.hover) {
      this.drawHoverInfo(state, opts.hover, lit, sightActive);
    }
  }

  private spriteAt(x: number, y: number, id: string, alpha: number, dy = 0, dx = 0): void {
    const px = (x - this.camX) * TILE + dx;
    const py = (y - this.camY) * TILE + dy;
    if (px < -TILE || py < -TILE || px > this.canvas.width || py > this.canvas.height) return;
    drawSprite(this.ctx, id, px, py, TILE, alpha);
  }

  /** 无名的眼睛悬在视野上方，偶尔眨一下；它不属于地图上的任何一格。 */
  private drawGaze(time: number, turns: number): void {
    const ctx = this.ctx;
    const size = Math.min(120, this.canvas.width * 0.2);
    const phase = time % 4300;
    const openness = phase > 4050 ? Math.max(0.12, Math.abs(phase - 4175) / 125) : 1;
    const x = this.canvas.width * (0.5 + Math.sin(turns * 1.7) * 0.09);
    const y = this.canvas.height * 0.16;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(1, openness);
    drawSprite(ctx, 'gaze', -size / 2, -size / 2, size, 0.48 + Math.sin(time / 360) * 0.09);
    ctx.restore();
  }

  /** 像素阶梯阴影留在地面，只跟随格间位移，不随局部呼吸或抬手漂移。 */
  private shadowAt(x: number, y: number, alpha: number, dx = 0, dy = 0): void {
    const px = (x - this.camX) * TILE + dx;
    const py = (y - this.camY) * TILE + dy;
    const ctx = this.ctx;
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.65, alpha * 0.42)})`;
    ctx.fillRect(px + 12, py + TILE - 8, TILE - 24, 3);
    ctx.fillRect(px + 16, py + TILE - 10, TILE - 32, 2);
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.45, alpha * 0.22)})`;
    ctx.fillRect(px + 8, py + TILE - 6, TILE - 16, 2);
  }

  /** 街灯、长椅、报栏和停靠的马车：生活区不是只有能付钱的门。 */
  private drawStreetProps(state: GameState, time: number): void {
    const ctx = this.ctx;
    const known = (x: number, y: number) => state.visible[idx(state.map, x, y)] === 1;
    const at = (x: number, y: number): [number, number] => [
      (x - this.camX) * TILE,
      (y - this.camY) * TILE,
    ];
    for (const [x, y] of [[12, 8], [29, 8], [17, 18], [28, 18], [38, 8]]) {
      if (!known(x, y)) continue;
      const [px, py] = at(x, y);
      const glow = 0.1 + Math.sin(time / 540 + x) * 0.025;
      ctx.fillStyle = `rgba(224,189,108,${glow})`;
      ctx.fillRect(px + 8, py + 2, TILE - 16, 18);
      ctx.fillStyle = '#17120e';
      ctx.fillRect(px + 22, py + 13, 4, TILE - 15);
      ctx.fillRect(px + 18, py + TILE - 4, 12, 3);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(px + 19, py + 5, 10, 10);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(px + 21, py + 7, 6, 6);
      ctx.fillStyle = '#2b241a';
      ctx.fillRect(px + 18, py + 3, 12, 3);
    }
    for (const [x, y] of [[17, 15], [27, 15]]) {
      if (!known(x, y)) continue;
      const [px, py] = at(x, y);
      ctx.fillStyle = '#241910';
      ctx.fillRect(px + 6, py + 27, TILE - 12, 5);
      ctx.fillRect(px + 8, py + 18, TILE - 16, 4);
      ctx.fillStyle = '#5a3e27';
      ctx.fillRect(px + 7, py + 26, TILE - 14, 2);
      ctx.fillRect(px + 10, py + 31, 3, 9);
      ctx.fillRect(px + TILE - 13, py + 31, 3, 9);
    }
    if (known(20, 11)) {
      const [px, py] = at(20, 11);
      ctx.fillStyle = '#2b1c11';
      ctx.fillRect(px + 7, py + 7, TILE - 14, TILE - 11);
      ctx.fillStyle = '#6b4930';
      ctx.fillRect(px + 9, py + 9, TILE - 18, 3);
      drawSprite(ctx, 'lore', px + 11, py + 10, TILE - 22, 0.9);
    }
    if (known(38, 20)) {
      const [px, py] = at(38, 20);
      ctx.fillStyle = '#21150e';
      ctx.fillRect(px + 4, py + 14, 58, 22);
      ctx.fillStyle = '#5a3e27';
      ctx.fillRect(px + 8, py + 10, 42, 22);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(px + 12, py + 14, 30, 3);
      ctx.fillStyle = '#0a0908';
      ctx.fillRect(px + 9, py + 32, 12, 12);
      ctx.fillRect(px + 43, py + 32, 12, 12);
      ctx.fillStyle = '#8a8172';
      ctx.fillRect(px + 13, py + 36, 4, 4);
      ctx.fillRect(px + 47, py + 36, 4, 4);
    }
  }

  /** 店里的陈设：床、柜台上的药瓶、铁砧、圣母像、后巷的木箱。
   *  只画在墙和柜台上，不改地图，玩家不会被看不见的东西挡住。 */
  private drawShopProps(state: GameState, time: number): void {
    const id = state.shopId;
    if (!id) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const TILE = 32;
    const at = (x: number, y: number): [number, number] => [
      (x - this.camX) * TILE,
      (y - this.camY) * TILE,
    ];
    const bottle = (x: number, y: number, col: string, h: number) => {
      const [px, py] = at(x, y);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(px + 10, py + TILE - 6 - h, 10, h + 2);
      ctx.fillStyle = col;
      ctx.fillRect(px + 11, py + TILE - 7 - h, 8, h);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(px + 12, py + TILE - 6 - h, 2, h - 2);
      ctx.fillStyle = '#241910';
      ctx.fillRect(px + 13, py + TILE - 9 - h, 4, 3);
    };

    if (id === 'home') {
      // 床：横跨两格，被子是旧的紫
      const [bx, by] = at(13, 2);
      ctx.fillStyle = '#2c1d12';
      ctx.fillRect(bx + 1, by + 1, TILE - 2, TILE * 2 - 2);
      ctx.fillStyle = '#cdc3ad';
      ctx.fillRect(bx + 3, by + 3, TILE - 6, TILE * 2 - 6);
      ctx.fillStyle = '#e8e0cc';
      ctx.fillRect(bx + 5, by + 4, TILE - 10, 9);
      ctx.fillStyle = '#5b4f66';
      ctx.fillRect(bx + 3, by + 15, TILE - 6, TILE * 2 - 18);
      ctx.fillStyle = '#3f3547';
      ctx.fillRect(bx + 3, by + 21, TILE - 6, 2);
      // 书桌与摊开的纸
      const [dx, dy] = at(3, 2);
      ctx.fillStyle = '#3f2c1b';
      ctx.fillRect(dx + 2, dy + 4, TILE - 4, TILE - 8);
      ctx.fillStyle = '#5a3e27';
      ctx.fillRect(dx + 2, dy + 4, TILE - 4, 3);
      ctx.fillStyle = '#e8dcc0';
      ctx.fillRect(dx + 6, dy + 9, 12, 9);
      ctx.fillStyle = '#9a907c';
      ctx.fillRect(dx + 8, dy + 12, 10, 1);
      ctx.fillRect(dx + 8, dy + 15, 7, 1);
      // 烛台
      const [cx, cy] = at(4, 2);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(cx + 14, cy + 8, 4, 8);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(cx + 14, cy + 2, 4, 6);
      return;
    }

    if (id === 'apothecary') {
      bottle(3, 5, '#8b302a', 12);
      bottle(4, 5, '#5b6c4f', 9);
      bottle(12, 5, '#7a5f8c', 14);
      bottle(13, 5, '#8fb3a6', 10);
      // 研钵
      const [px, py] = at(7, 5);
      ctx.fillStyle = '#4b3b58';
      ctx.fillRect(px + 10, py + TILE - 12, 12, 8);
      ctx.fillStyle = '#7a5f8c';
      ctx.fillRect(px + 11, py + TILE - 13, 10, 3);
      return;
    }

    if (id === 'forge') {
      // 铁砧，砧面上还有一点红
      const [ax, ay] = at(11, 5);
      ctx.fillStyle = '#15120f';
      ctx.fillRect(ax + 4, ay + 10, 22, 8);
      ctx.fillStyle = '#3a342c';
      ctx.fillRect(ax + 3, ay + 7, 26, 4);
      ctx.fillRect(ax + 12, ay + 18, 8, 9);
      ctx.fillStyle = '#b6473a';
      ctx.fillRect(ax + 15, ay + 6, 8, 1);
      // 炉口的光
      const glow = 0.32 + Math.sin(time / 320) * 0.1;
      ctx.fillStyle = `rgba(211,92,52,${glow})`;
      ctx.fillRect(ax + 2, ay + 2, 8, 6);
      ctx.fillStyle = '#d35c34';
      ctx.fillRect(ax + 4, ay + 4, 4, 3);
      return;
    }

    if (id === 'temple') {
      // 圣母像：立在最里侧的墙上，白袍与紫边
      const [sx, sy] = at(8, 0);
      ctx.fillStyle = 'rgba(155,131,181,0.16)';
      ctx.fillRect(sx + 4, sy + 6, 24, 24);
      ctx.fillStyle = '#cdc3ad';
      ctx.fillRect(sx + 13, sy + 4, 6, 6);
      ctx.fillStyle = '#e8e0cc';
      ctx.fillRect(sx + 10, sy + 10, 12, 18);
      ctx.fillStyle = '#9b83b5';
      ctx.fillRect(sx + 10, sy + 18, 12, 3);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(sx + 14, sy + 22, 4, 6);
      ctx.fillRect(sx + 13, sy + 24, 6, 2);
      // 两边的烛
      const [lx, ly] = at(3, 5);
      const [rx2, ry2] = at(13, 5);
      for (const [px, py] of [
        [lx, ly],
        [rx2, ry2],
      ]) {
        ctx.fillStyle = '#a97f38';
        ctx.fillRect(px + 14, py + TILE - 12, 4, 8);
        const flick = 0.6 + Math.sin(time / 200 + px) * 0.25;
        ctx.fillStyle = `rgba(224,189,108,${flick})`;
        ctx.fillRect(px + 14, py + TILE - 18, 4, 6);
      }
      return;
    }

    if (id === 'newspaper') {
      // 柜台上是成叠的校样，最上面那张还有没干的标题。
      for (const [x, y] of [[4, 5], [11, 5], [13, 5]]) {
        const [px, py] = at(x, y);
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#c9c0aa' : '#9a907c';
          ctx.fillRect(px + 5 + i, py + 18 - i * 2, 19, 8);
          ctx.fillStyle = '#4b4438';
          ctx.fillRect(px + 8 + i, py + 20 - i * 2, 12, 1);
        }
      }
      return;
    }

    if (id === 'pawn') {
      // 铜秤与鸟笼：当铺收的不一定都是物件。
      const [sx, sy] = at(11, 5);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(sx + 15, sy + 8, 2, 18);
      ctx.fillRect(sx + 7, sy + 10, 18, 2);
      ctx.fillRect(sx + 6, sy + 17, 7, 2);
      ctx.fillRect(sx + 20, sy + 17, 7, 2);
      const [cx, cy] = at(3, 5);
      ctx.strokeStyle = '#8a8172';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx + 7.5, cy + 5.5, 17, 23);
      for (let x = 10; x < 25; x += 4) {
        ctx.beginPath();
        ctx.moveTo(cx + x, cy + 6);
        ctx.lineTo(cx + x, cy + 28);
        ctx.stroke();
      }
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(cx + 13, cy + 20, 6, 4);
      return;
    }

    if (id === 'carriage') {
      // 拆下来修理的轮子与一幅旧挽具。
      const [wx, wy] = at(4, 5);
      ctx.strokeStyle = '#8a6a41';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(wx + 16, wy + 17, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 4) * i;
        ctx.beginPath();
        ctx.moveTo(wx + 16 - Math.cos(a) * 10, wy + 17 - Math.sin(a) * 10);
        ctx.lineTo(wx + 16 + Math.cos(a) * 10, wy + 17 + Math.sin(a) * 10);
        ctx.stroke();
      }
      const [hx, hy] = at(12, 5);
      ctx.strokeStyle = '#877257';
      ctx.strokeRect(hx + 6.5, hy + 5.5, 18, 20);
      return;
    }

    if (id === 'blackmarket') {
      // 木箱、盖布和一只没点着的灯
      const [bx, by] = at(3, 5);
      ctx.fillStyle = '#3f2c1b';
      ctx.fillRect(bx + 4, by + 8, 16, 14);
      ctx.fillStyle = '#5a3e27';
      ctx.fillRect(bx + 4, by + 8, 16, 2);
      ctx.fillRect(bx + 4, by + 14, 16, 1);
      ctx.fillStyle = '#2b2420';
      ctx.fillRect(bx + 8, by + 4, 15, 5);
      const [lx, ly] = at(12, 5);
      ctx.fillStyle = '#241d16';
      ctx.fillRect(lx + 13, ly + 6, 6, 8);
      ctx.fillStyle = '#6c537d';
      ctx.fillRect(lx + 14, ly + 8, 4, 5);
    }
    ctx.restore();
  }
  private drawShopFront(x: number, y: number, shopId: string, dim: boolean, time: number): void {
    const shop = SHOPS[shopId];
    if (!shop) return;
    const ctx = this.ctx;
    const screenX = (x - this.camX) * (32 * SPRITE_SCALE);
    const screenY = (y - this.camY) * (32 * SPRITE_SCALE);
    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const TILE = 32;
    const px = 0;
    const py = 0;
    const a = dim ? 0.42 : 1;
    ctx.globalAlpha = a;

    // 雨棚：斜条纹，压住门楣
    for (let i = 0; i < TILE; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? shop.accent : '#241d15';
      ctx.fillRect(px + 1 + i, py + 1, 4, 5);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(px + 1, py + 6, TILE - 2, 1);

    // 招牌：深底、彩边、一个图形标记
    ctx.fillStyle = '#0f0c09';
    ctx.fillRect(px + 2, py + 8, TILE - 4, 12);
    ctx.strokeStyle = shop.accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2.5, py + 8.5, TILE - 5, 11);
    ctx.fillStyle = shop.accent;
    ctx.fillRect(px + 3, py + 9, TILE - 6, 1);
    const glyph = SHOP_GLYPH[shopId] ?? 'gold';
    drawSprite(ctx, glyph, px + 4, py + 10, 9, 0.95);

    // 灯：只有招牌下的一点黄，不照亮整条街
    if (!dim) {
      const glow = 0.22 + Math.sin(time / 700 + x) * 0.05;
      ctx.fillStyle = `rgba(224,189,108,${glow})`;
      ctx.fillRect(px + 6, py + 20, TILE - 12, 6);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(px + 14, py - 2, 4, 4);
      ctx.fillStyle = '#a97f38';
      ctx.fillRect(px + 15, py - 1, 2, 2);
    }

    // 店名的字：挂在门楣上，站在街对面也读得出来
    ctx.font = 'bold 10px "Songti SC","SimSun",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,6,4,0.95)';
    ctx.strokeText(shop.name, px + TILE / 2, py - 7);
    ctx.fillStyle = dim ? '#8a8172' : '#e8dcc0';
    ctx.fillText(shop.name, px + TILE / 2, py - 7);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** 屋里的出口：一块写着「街」的铜牌往上指。 */
  private drawExitDoor(x: number, y: number, dim: boolean): void {
    const ctx = this.ctx;
    const screenX = (x - this.camX) * (32 * SPRITE_SCALE);
    const screenY = (y - this.camY) * (32 * SPRITE_SCALE);
    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const TILE = 32;
    const px = 0;
    const py = 0;
    ctx.globalAlpha = dim ? 0.4 : 1;
    ctx.fillStyle = 'rgba(224,189,108,0.16)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(224,189,108,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    // 向上的箭头
    ctx.fillStyle = '#e0bd6c';
    ctx.fillRect(px + 15, py + 8, 2, 10);
    ctx.fillRect(px + 12, py + 11, 8, 2);
    ctx.fillRect(px + 13, py + 9, 6, 2);
    ctx.fillRect(px + 14, py + 7, 4, 2);
    ctx.fillStyle = '#0f0c09';
    ctx.fillRect(px + 9, py + 21, 14, 2);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /** 敌人头顶的状态标记：睡着 z、察觉 !、狂暴红眼与黑烟。 */
  private drawEnemyState(e: Enemy, px: number, py: number, ctx: CanvasRenderingContext2D, time: number): void {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    const TILE = 32;
    px = 0;
    py = 0;
    if (e.state === 'sleeping') {
      const bob = Math.round(Math.sin(time / 520 + e.id) * 1);
      ctx.fillStyle = '#6b6152';
      ctx.fillRect(px + 19, py - 15 + bob, 7, 2);
      ctx.fillRect(px + 24, py - 11 + bob, 2, 2);
      ctx.fillRect(px + 19, py - 9 + bob, 7, 2);
      ctx.fillRect(px + 13, py - 6 + bob, 4, 2);
      ctx.restore();
      return;
    }

    // 怀疑：只有一个灰色的问号。它听见了什么，但确定不了方向。
    if (e.state === 'suspicious') {
      const bob = Math.round(Math.sin(time / 280 + e.id) * 2);
      const pattern = ['01110', '10001', '00001', '00010', '00100', '00000', '00100'];
      ctx.fillStyle = '#8f877a';
      for (let y = 0; y < pattern.length; y++) {
        for (let x = 0; x < pattern[y].length; x++) {
          if (pattern[y][x] === '1') ctx.fillRect(px + 13 + x * 2, py - 23 + bob + y * 2, 2, 2);
        }
      }
    }

    // 追击：金色的感叹号
    if (e.state === 'hunting') {
      const bob = Math.round(Math.sin(time / 240 + e.id) * 1.6);
      ctx.fillStyle = '#0a0908';
      ctx.fillRect(px + 13, py - 18 + bob, 6, 11);
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(px + 14, py - 17 + bob, 4, 7);
      ctx.fillRect(px + 14, py - 8 + bob, 4, 3);
    }

    // 逃跑：脚下的灰
    if (e.state === 'fleeing') {
      for (let i = 0; i < 3; i++) {
        const phase = time / 300 + e.id + i * 1.7;
        const rise = (phase * 5) % 12;
        const drift = Math.round(Math.sin(phase) * 5);
        ctx.fillStyle = `rgba(160,150,132,${Math.max(0, 0.32 - rise * 0.02)})`;
        ctx.fillRect(px + 10 + drift, py + TILE - rise, 3, 3);
      }
    }

    // 狂暴：只有天生会发疯的种族才配这点红眼和黑烟
    if (e.enraged) {
      ctx.fillStyle = '#d8553f';
      ctx.fillRect(px + 10, py + 12, 3, 2);
      ctx.fillRect(px + 20, py + 12, 3, 2);
      const t = time / 460 + e.id * 2;
      for (let i = 0; i < 3; i++) {
        const phase = t + i * 2.1;
        const rise = ((phase * 6) % 16) | 0;
        const drift = Math.round(Math.sin(phase) * 4);
        const size = 3 - Math.floor(rise / 7);
        ctx.fillStyle = `rgba(120,52,44,${0.28 - rise * 0.012})`;
        ctx.fillRect(px + 12 + drift, py + TILE - rise, size, size);
      }
    }
    ctx.restore();
  }

  private drawHoverInfo(
    state: GameState,
    hv: Vec,
    lit: (x: number, y: number) => boolean,
    sightActive: boolean,
  ): void {
    const px = (hv.x - this.camX) * TILE;
    const py = (hv.y - this.camY) * TILE;
    if (px < -TILE || py < -TILE || px > this.canvas.width || py > this.canvas.height) return;
    const vis = lit(hv.x, hv.y);
    const seen = state.seen[idx(state.map, hv.x, hv.y)] === 1;

    let card: { title: string; color: string; lines: string[] } | null = null;
    const enemy = state.enemies.find((e) => e.x === hv.x && e.y === hv.y);
    if (enemy && (vis || sightActive)) {
      const def = ENEMIES[enemy.kind];
      const stateLabel: Record<string, string> = {
        sleeping: '沉睡',
        wandering: '游荡',
        suspicious: '疑惑（未确认你在哪）',
        hunting: '追击',
        fleeing: '逃跑',
      };
      card = {
        title: def.name,
        color: enemy.kind === 'collector' ? '#e0bd6c' : '#b6473a',
        lines: [
          `生命 ${enemy.hp}/${enemy.maxHp} · 攻击 ${enemy.atk} · 防御 ${enemy.def}`,
          `状态：${stateLabel[enemy.state] ?? enemy.state}`,
          def.habit,
        ],
      };
    }
    if (!card) {
      const item = state.items.find((i) => i.x === hv.x && i.y === hv.y);
      if (item && (vis || seen)) {
        if (item.kind === 'lore' && item.lore) {
          const lore = LORE[item.lore];
          card = { title: lore.title, color: '#e0bd6c', lines: [lore.source, '走上去捡起并阅读。'] };
        } else {
          const info = describeItem(item.kind, item.relic, item.seq);
          card = { title: info.name, color: '#e0bd6c', lines: [info.desc] };
        }
      }
    }
    if (!card) {
      const merchant = state.merchants.find((m) => m.x === hv.x && m.y === hv.y);
      if (merchant && (vis || seen)) {
        card = {
          title: merchant.name ?? '神秘商人',
          color: '#e0bd6c',
          lines: [merchant.greet ?? '走过去，按 F 交易。'],
        };
      }
    }
    if (!card) {
      const tile = state.map.tiles[idx(state.map, hv.x, hv.y)];
      if (tile && tile.kind === 'door' && tile.shop && (vis || seen)) {
        const shop = SHOPS[tile.shop];
        if (shop) {
          card = {
            title: shop.name,
            color: shop.accent,
            lines: [
              shop.keeper ? `老板：${shop.keeper}（${shop.sex === 'female' ? '女' : shop.sex === 'male' ? '男' : '看不清'}）` : '你自己的屋子',
              shop.keeper ? '走上门槛就进屋；屋里能看货、讲价。' : '走进去，按 B 布置屋子，也可以睡一觉。',
            ],
          };
        }
      } else if (tile && tile.kind === 'door' && tile.exit && (vis || seen)) {
        card = { title: '门', color: '#e0bd6c', lines: ['走出去就回到街上。'] };
      }
    }
    if (!card) {
      const bones = state.bones.find((b) => !b.looted && b.x === hv.x && b.y === hv.y);
      if (bones && (vis || seen)) {
        card = { title: '骸骨堆', color: '#cdc3ad', lines: ['走得上去就能翻一翻。里面可能是钱，也可能只剩一句遗言。'] };
      }
    }
    if (!card) {
      const trap = state.traps.find((t) => t.revealed && t.x === hv.x && t.y === hv.y);
      if (trap && (vis || seen)) {
        const info =
          trap.kind === 'spike'
            ? { name: '地刺', desc: '地板塌下去半寸，铁刺从缝里弹出来。已经弹出过一次了。' }
            : trap.kind === 'snare'
              ? { name: '捕兽夹', desc: '钢齿咬住小腿，走一步就紧一点。绕着走。' }
              : { name: '毒气孔', desc: '砖缝里冒出的甜雾。吸一口，就不太确定自己是谁。' };
        card = {
          title: trap.armed ? `${info.name}（未触发）` : info.name,
          color: trap.armed ? '#c1493c' : '#6b6152',
          lines: [trap.armed ? '别踩上去。' : info.desc],
        };
      }
    }
    if (!card) return;
    this.drawCard(px, py, card.title, card.color, card.lines);
  }

  private drawCard(px: number, py: number, title: string, color: string, lines: string[]): void {
    const ctx = this.ctx;
    const maxW = 184;
    ctx.font = '11px "Microsoft YaHei","PingFang SC",sans-serif';
    const wrapped: string[] = [];
    for (const line of lines) wrapped.push(...this.wrapText(line, maxW - 18, ctx));
    const pad = 8;
    const titleH = 18;
    const lineH = 15;
    const cardW = maxW;
    const cardH = pad * 2 + titleH + wrapped.length * lineH;
    let cx = px + TILE + 6;
    let cy = py - 2;
    if (cx + cardW > this.canvas.width) cx = px - cardW - 6;
    if (cx < 2) cx = 2;
    if (cy + cardH > this.canvas.height) cy = this.canvas.height - cardH - 4;
    if (cy < 2) cy = 2;

    ctx.fillStyle = 'rgba(14,11,8,0.96)';
    ctx.fillRect(cx, cy, cardW, cardH);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);
    ctx.fillStyle = color;
    ctx.fillRect(cx + 1, cy + 1, cardW - 2, 2);

    ctx.textBaseline = 'top';
    ctx.fillStyle = color;
    ctx.font = 'bold 13px "Microsoft YaHei","PingFang SC",sans-serif';
    ctx.fillText(title, cx + pad, cy + pad + 1);
    ctx.fillStyle = '#c9c0aa';
    ctx.font = '11px "Microsoft YaHei","PingFang SC",sans-serif';
    let y = cy + pad + titleH;
    for (const w of wrapped) {
      ctx.fillText(w, cx + pad, y);
      y += lineH;
    }
    ctx.textBaseline = 'alphabetic';
  }

  private wrapText(text: string, maxW: number, ctx: CanvasRenderingContext2D): string[] {
    const out: string[] = [];
    let cur = '';
    for (const ch of text) {
      const test = cur + ch;
      if (cur.length > 0 && ctx.measureText(test).width > maxW) {
        out.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
    }
    if (cur) out.push(cur);
    return out;
  }
}

export function previewFor(state: GameState, skill: SkillId | null): Vec[] {
  if (!skill) return [];
  return skillTargets(state, skill);
}


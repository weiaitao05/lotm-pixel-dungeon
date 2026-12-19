import { describe, expect, it } from 'vitest';
import { generateFloor, generateHub, idx, isWalkable, STREET_SHOPS, STREET_STAIRS } from '../core/dungeon';
import { makeRng } from '../core/rng';
import { computeFov, lineOfSight } from '../core/fov';
import { createGame, movePlayer, useSkill, waitTurn, distanceField, canDescend, descend, drinkPotion, merchantNear, buyFromMerchant, useItem, choosePath, promotionOptions, availableSkills, ascend, canAscend, restAtHome, searchArea, enterShop, leaveShop, useRelic, stashRelic, takeRelic, purifyCurses, relicCharges, triggerMystery, endTurn, dropInventoryItem, dropWeapon, dropArmor, unequipWeapon, unequipArmor, equipRing, unequipRing, dropRelic, blindBrew, hasRecipe, canCraft, craft, materialCount } from '../core/game';
import { ringBonus, weaponDamage, armorDefense } from '../data/gear';
import { SHOPS } from '../data/shop';
import { lightRadius } from '../core/fov';
import type { MapGrid } from '../core/types';

function bfsReach(map: MapGrid, from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const seen = new Set<number>([idx(map, from.x, from.y)]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const d of [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ]) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      if (!isWalkable(map, nx, ny)) continue;
      const k = idx(map, nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x: nx, y: ny });
    }
  }
  return false;
}

describe('地牢生成', () => {
  it('楼梯一定能从出生点走到', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const floor of [1, 2, 3]) {
        const layout = generateFloor(makeRng(seed * 31 + floor), floor);
        expect(layout.rooms.length).toBeGreaterThanOrEqual(6);
        expect(isWalkable(layout.map, layout.start.x, layout.start.y)).toBe(true);
        expect(isWalkable(layout.map, layout.stairs.x, layout.stairs.y)).toBe(true);
        expect(bfsReach(layout.map, layout.start, layout.stairs)).toBe(true);
      }
    }
  });

  it('每一扇门都是单格门洞，不会门后就是墙', () => {
    for (let seed = 1; seed <= 25; seed++) {
      for (const floor of [1, 2, 3]) {
        const layout = generateFloor(makeRng(seed * 17 + floor), floor);
        const map = layout.map;
        for (let y = 0; y < map.h; y++) {
          for (let x = 0; x < map.w; x++) {
            if (map.tiles[idx(map, x, y)].kind !== 'door') continue;
            const wallL = !isWalkable(map, x - 1, y);
            const wallR = !isWalkable(map, x + 1, y);
            const wallU = !isWalkable(map, x, y - 1);
            const wallD = !isWalkable(map, x, y + 1);
            const verticalPass = wallL && wallR && (!wallU || !wallD);
            const horizontalPass = wallU && wallD && (!wallL || !wallR);
            expect(verticalPass || horizontalPass, `floor ${floor} door at ${x},${y}`).toBe(true);
            // 门必须真的能通过：至少一个方向是路
            expect(wallU && wallD && wallL && wallR, `door ${x},${y} is sealed`).toBe(false);
          }
        }
      }
    }
  });

  it('同样的种子产出同样的地图', () => {    const a = generateFloor(makeRng(12345), 2);
    const b = generateFloor(makeRng(12345), 2);
    expect(a.map.tiles.map((t) => t.kind).join('')).toBe(b.map.tiles.map((t) => t.kind).join(''));
  });

  it('不同种子的地图不同', () => {
    const a = generateFloor(makeRng(1), 1);
    const b = generateFloor(makeRng(2), 1);
    expect(a.map.tiles.map((t) => t.kind).join('')).not.toBe(b.map.tiles.map((t) => t.kind).join(''));
  });
});

describe('视野', () => {
  it('墙会挡住视线，但墙本身可见', () => {
    const map: MapGrid = {
      w: 7,
      h: 7,
      tiles: Array.from({ length: 49 }, () => ({ kind: 'floor' as const, shade: 0 })),
      rooms: [],
    };
    map.tiles[idx(map, 2, 2)].kind = 'wall';
    expect(lineOfSight(map, 0, 0, 2, 2)).toBe(true);
    expect(lineOfSight(map, 0, 0, 4, 4)).toBe(false);
  });

  it('烛火越短，看得越近', () => {
    const game = createGame(7);
    const full = lightRadius(game.player);
    game.player.candle = 0;
    expect(lightRadius(game.player)).toBeLessThan(full);
  });
});

describe('回合与资源', () => {
  it('撞墙不算一回合', () => {
    const game = createGame(99);
    const before = game.turn;
    // 找一面墙
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const wall = dirs.find((d) => !isWalkable(game.map, game.player.x + d.x, game.player.y + d.y));
    if (wall) {
      movePlayer(game, wall.x, wall.y);
      expect(game.turn).toBe(before);
    }
  });

  it('等待会消耗烛火并降低失控', () => {
    const game = createGame(5);
    game.player.craze = 20;
    const candle = game.player.candle;
    waitTurn(game);
    expect(game.player.candle).toBe(candle - 1);
    expect(game.player.craze).toBeLessThan(20);
  });

  it('灵性不够时技能不生效', () => {
    const game = createGame(11);
    game.player.spirit = 0;
    const cd = game.player.cooldowns.divine;
    expect(useSkill(game, 'divine')).toBe(false);
    expect(game.player.cooldowns.divine).toBe(cd);
  });

  it('占卜给出洞察并扣灵性', () => {
    const game = createGame(12);
    const spirit = game.player.spirit;
    const turn = game.turn;
    expect(useSkill(game, 'divine')).toBe(true);
    expect(game.player.spirit).toBe(spirit - 4);
    expect(game.player.statuses.some((s) => s.kind === 'insight')).toBe(true);
    expect(game.turn).toBeGreaterThan(turn);
  });

  it('序列 9 用不了序列 8 的技能', () => {
    const game = createGame(13);
    game.player.spirit = 99;
    expect(useSkill(game, 'mask')).toBe(false);
  });
});

describe('地图与进度', () => {
  it('出生点不在楼梯上，且距离场可达全部房间', () => {
    const game = createGame(2024);
    expect(canDescend(game)).toBe(false);
    const field = distanceField(game);
    for (const room of game.map.rooms) {
      const cx = Math.floor(room.x + room.w / 2);
      const cy = Math.floor(room.y + room.h / 2);
      expect(field.has(idx(game.map, cx, cy))).toBe(true);
    }
  });

  it('视野不会超出地图', () => {
    const game = createGame(3);
    const vis = computeFov(game.map, game.player.x, game.player.y, 8, game.seen);
    expect(vis.length).toBe(game.map.w * game.map.h);
    expect(vis.filter((v) => v === 1).length).toBeGreaterThan(3);
  });

  it('踩上楼梯可以下到第 2 层', () => {
    const game = createGame(77);
    const stairs = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = stairs % game.map.w;
    game.player.y = Math.floor(stairs / game.map.w);
    expect(canDescend(game)).toBe(true);
    descend(game);
    expect(game.floor).toBe(2);
    expect(game.enemies.length).toBeGreaterThan(0);
  });

  it('第 3 层有收账人，且它在死前压着楼梯', () => {
    const game = createGame(88);
    game.floor = 2;
    const stairs = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = stairs % game.map.w;
    game.player.y = Math.floor(stairs / game.map.w);
    descend(game);
    expect(game.floor).toBe(3);
    expect(game.enemies.some((e) => e.kind === 'collector')).toBe(true);
    const s3 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s3 % game.map.w;
    game.player.y = Math.floor(s3 / game.map.w);
    expect(canDescend(game)).toBe(false);
    game.bossDead = true;
    expect(canDescend(game)).toBe(true);
  });

  it('扮演未完成、楼层太浅时，魔药不会让你晋升', () => {
    const game = createGame(101);
    game.player.potion = 8;
    game.player.digestion = 40;
    // 还在第一层，且扮演不够
    expect(drinkPotion(game)).toBe(false);
    expect(game.player.seq).toBe(9);
    expect(game.player.potion).toBe(8);

    game.floor = 2;
    expect(drinkPotion(game)).toBe(false);
    expect(game.player.seq).toBe(9);
  });

  it('远程武器沿方向打到射程内的敌人，短兵够不着', () => {
    const game = createGame(55);
    const p = game.player;
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const dir = dirs.find((d) => [1, 2, 3].every((k) => isWalkable(game.map, p.x + d.x * k, p.y + d.y * k)));
    expect(dir).toBeTruthy();

    const target = game.enemies[0];
    target.x = p.x + dir!.x * 3;
    target.y = p.y + dir!.y * 3;
    target.hp = 99;
    target.maxHp = 99;
    target.state = 'sleeping';

    p.weapons = [...p.weapons, 'revolver'];
    p.weapon = 'revolver';
    const startX = p.x;
    const startY = p.y;
    const hp = target.hp;
    movePlayer(game, dir!.x, dir!.y);
    expect(p.x).toBe(startX);
    expect(p.y).toBe(startY);
    expect(target.hp).toBeLessThan(hp);

    // 换成只有 1 格射程的短刃：同一距离打不到，只会往前走
    const other = game.enemies[1] ?? game.enemies[0];
    other.x = startX + dir!.x * 3;
    other.y = startY + dir!.y * 3;
    other.hp = 99;
    other.maxHp = 99;
    other.state = 'sleeping';
    p.weapons = [...p.weapons, 'dagger'];
    p.weapon = 'dagger';
    movePlayer(game, dir!.x, dir!.y);
    expect(other.hp).toBe(99);
    expect(p.x).toBe(startX + dir!.x);
    expect(p.y).toBe(startY + dir!.y);
  });

  it('相邻的活物会攻击玩家', () => {
    const game = createGame(55);
    const enemy = game.enemies[0];
    enemy.x = game.player.x + 1;
    enemy.y = game.player.y;
    enemy.state = 'hunting';
    const hp = game.player.hp;
    waitTurn(game);
    expect(game.player.hp).toBeLessThan(hp);
  });
});

describe('整局模拟', () => {
  it('自动打完/死在 3000 回合内，不抛异常', () => {
    const game = createGame(4242);
    let steps = 0;

    const field = (tx: number, ty: number) => {
      const dist = new Map<number, number>();
      const q = [{ x: tx, y: ty }];
      dist.set(idx(game.map, tx, ty), 0);
      while (q.length) {
        const c = q.shift()!;
        const d = dist.get(idx(game.map, c.x, c.y))!;
        for (const dir of [
          { x: 1, y: 0 },
          { x: -1, y: 0 },
          { x: 0, y: 1 },
          { x: 0, y: -1 },
        ]) {
          const nx = c.x + dir.x;
          const ny = c.y + dir.y;
          if (!isWalkable(game.map, nx, ny)) continue;
          const k = idx(game.map, nx, ny);
          if (dist.has(k)) continue;
          dist.set(k, d + 1);
          q.push({ x: nx, y: ny });
        }
      }
      return dist;
    };

    while (game.phase === 'playing' && steps < 3000) {
      steps++;
      if (canDescend(game)) {
        descend(game);
        continue;
      }
      const p = game.player;
      const nearest = [...game.enemies].sort(
        (a, b) =>
          Math.abs(a.x - p.x) + Math.abs(a.y - p.y) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)),
      )[0];

      let tx = 0;
      let ty = 0;
      if (nearest) {
        tx = nearest.x;
        ty = nearest.y;
        if (Math.max(Math.abs(nearest.x - p.x), Math.abs(nearest.y - p.y)) === 1) {
          movePlayer(game, Math.sign(nearest.x - p.x), Math.sign(nearest.y - p.y));
          continue;
        }
      } else {
        const s = game.map.tiles.findIndex((t) => t.kind === 'stairs');
        tx = s % game.map.w;
        ty = Math.floor(s / game.map.w);
      }

      const dist = field(tx, ty);
      const dirs = [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 },
      ];
      const here = dist.get(idx(game.map, p.x, p.y)) ?? Infinity;
      let moved = false;
      for (const d of dirs) {
        const nx = p.x + d.x;
        const ny = p.y + d.y;
        if (!isWalkable(game.map, nx, ny)) continue;
        const nd = dist.get(idx(game.map, nx, ny)) ?? Infinity;
        if (nd < here) {
          movePlayer(game, d.x, d.y);
          moved = true;
          break;
        }
      }
      if (!moved) waitTurn(game);
    }

    expect(steps).toBeLessThan(3000);
    expect(['playing', 'dead', 'won']).toContain(game.phase);
    expect(game.floor).toBeGreaterThanOrEqual(1);
  });

  it('Boss 被打死后楼梯放行，可以通关', () => {
    const game = createGame(321);
    game.floor = 2;
    const s2 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s2 % game.map.w;
    game.player.y = Math.floor(s2 / game.map.w);
    descend(game);
    expect(game.floor).toBe(3);

    const boss = game.enemies.find((e) => e.kind === 'collector')!;
    game.player.hp = 500;
    game.player.maxHp = 500;
    game.player.atk = 60;
    game.player.def = 50;

    for (let i = 0; i < 30 && game.enemies.includes(boss); i++) {
      if (Math.max(Math.abs(boss.x - game.player.x), Math.abs(boss.y - game.player.y)) > 1) {
        game.player.x = boss.x + 1;
        game.player.y = boss.y;
      }
      movePlayer(game, Math.sign(boss.x - game.player.x), Math.sign(boss.y - game.player.y));
    }
    expect(game.bossDead).toBe(true);

    const s3 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s3 % game.map.w;
    game.player.y = Math.floor(s3 / game.map.w);
    expect(canDescend(game)).toBe(true);
    descend(game);
    expect(game.phase).toBe('won');
  });
});

describe('商人与背包', () => {
  it('第 1 层生成商人，相邻可交易，购买消耗品进背包', () => {
    const game = createGame(202406);
    expect(game.floor).toBe(1);
    expect(game.merchants.length).toBeGreaterThan(0);

    const m = game.merchants[0];
    game.player.gold = 50;
    game.player.x = m.x + 1;
    game.player.y = m.y;

    expect(merchantNear(game)).not.toBeNull();

    const goldBefore = game.player.gold;
    expect(buyFromMerchant(game, 0)).toBe(true); // 止血合剂
    expect(game.player.gold).toBe(goldBefore - 12);
    expect(game.player.inventory.some((s) => s.kind === 'heal' && s.amount > 0)).toBe(true);

    // 金币不足时买不了
    game.player.gold = 0;
    expect(buyFromMerchant(game, 0)).toBe(false);
  });

  it('购买活物图鉴服务后获得灵视，背包消耗品可使用并占回合', () => {
    const game = createGame(7788);
    const m = game.merchants[0];
    game.player.gold = 99;
    game.player.x = m.x + 1;
    game.player.y = m.y;

    const svc = m.stock.findIndex((e) => e.kind === 'service');
    expect(svc).toBeGreaterThanOrEqual(0);
    expect(buyFromMerchant(game, svc)).toBe(true);
    expect(game.player.statuses.some((s) => s.kind === 'sight')).toBe(true);

    // 塞进一个止血合剂再用掉
    game.player.inventory = [{ kind: 'heal', amount: 2 }];
    game.player.hp = 5;
    const turnBefore = game.turn;
    expect(useItem(game, 'heal')).toBe(true);
    expect(game.player.hp).toBeGreaterThan(5);
    expect(game.player.inventory.find((s) => s.kind === 'heal')!.amount).toBe(1);
    expect(game.turn).toBe(turnBefore + 1); // 使用消耗品占一回合

    // 空背包使用失败，不占回合
    game.player.inventory = [];
    const t2 = game.turn;
    expect(useItem(game, 'heal')).toBe(false);
    expect(game.turn).toBe(t2);
  });
});

describe('敌人逃跑', () => {
  it('低血的拾荒人会累积逃跑回合，并在第三回合力竭', () => {
    const game = createGame(777);
    const scav = game.enemies.find((e) => e.kind === 'scavenger');
    expect(scav).toBeTruthy();
    if (!scav) return;

    scav.hp = 1;
    scav.state = 'hunting';
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const spot = dirs.map((d) => ({ x: scav.x + d.x, y: scav.y + d.y })).find((c) => isWalkable(game.map, c.x, c.y));
    expect(spot).toBeTruthy();
    if (!spot) return;

    game.player.x = spot.x;
    game.player.y = spot.y;

    for (let i = 0; i < 2; i++) waitTurn(game);
    expect(scav.fleeTurns).toBe(2);

    // 第三回合力竭：不该再退开（原地或反击）
    const before = { x: scav.x, y: scav.y };
    waitTurn(game);
    expect(scav.fleeTurns).toBe(3);
    expect(scav.x).toBe(before.x);
    expect(scav.y).toBe(before.y);
  });
});

describe('探索要素', () => {
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  it('踩中地刺会触发一次，之后失效', () => {
    const game = createGame(555);
    const trap = game.traps.find((t) => t.kind === 'spike' && t.armed);
    expect(trap).toBeTruthy();
    if (!trap) return;

    const spot = dirs
      .map((d) => ({ x: trap.x + d.x, y: trap.y + d.y }))
      .find((c) => isWalkable(game.map, c.x, c.y));
    expect(spot).toBeTruthy();
    if (!spot) return;

    game.player.x = spot.x;
    game.player.y = spot.y;
    game.player.hp = 40;
    const hp = game.player.hp;

    movePlayer(game, trap.x - spot.x, trap.y - spot.y);
    expect(trap.armed).toBe(false);
    expect(game.player.hp).toBeLessThan(hp);

    // 已经废掉的陷阱不会再伤一次
    const hp2 = game.player.hp;
    movePlayer(game, -trap.x + spot.x, -trap.y + spot.y);
    movePlayer(game, trap.x - spot.x, trap.y - spot.y);
    expect(game.player.hp).toBe(hp2);
  });

  it('翻开骸骨堆只会给一次东西', () => {
    const game = createGame(556);
    const bones = game.bones[0];
    expect(bones).toBeTruthy();
    if (!bones) return;

    const spot = dirs
      .map((d) => ({ x: bones.x + d.x, y: bones.y + d.y }))
      .find((c) => isWalkable(game.map, c.x, c.y));
    expect(spot).toBeTruthy();
    if (!spot) return;

    game.player.x = spot.x;
    game.player.y = spot.y;
    movePlayer(game, bones.x - spot.x, bones.y - spot.y);
    expect(bones.looted).toBe(true);
  });

  it('游荡的影子能穿过墙', () => {
    const game = createGame(557);
    game.floor = 1;
    const s1 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s1 % game.map.w;
    game.player.y = Math.floor(s1 / game.map.w);
    descend(game);
    expect(game.floor).toBe(2);
    const ghost = game.enemies.find((e) => e.kind === 'ghost');
    expect(ghost).toBeTruthy();
    if (!ghost) return;

    // 把它放到墙格里，它应该能走出来
    let placed = false;
    for (let y = 1; y < game.map.h - 1 && !placed; y++) {
      for (let x = 1; x < game.map.w - 1 && !placed; x++) {
        if (!isWalkable(game.map, x, y)) {
          ghost.x = x;
          ghost.y = y;
          placed = true;
        }
      }
    }
    const from = { x: ghost.x, y: ghost.y };
    waitTurn(game);
    expect(ghost.x !== from.x || ghost.y !== from.y).toBe(true);
  });
});

describe('晋升转职', () => {
  it('喝下魔药先过心魔考核，心魔倒下才晋升，之后选一条专武路线', () => {
    const game = createGame(4242);
    const p = game.player;
    game.floor = 2;
    game.enemies = [];
    p.potion = 8;
    p.digestion = 60;

    expect(drinkPotion(game)).toBe(true);
    // 药已经喝掉，但序列还没变：心魔才是门槛
    expect(p.potion).toBe(null);
    expect(p.seq).toBe(9);
    expect(game.promotion?.seq).toBe(8);
    expect(p.pendingChoice).toBe(null);

    const trial = game.enemies.find((e) => e.kind === 'trial_8');
    expect(trial).toBeTruthy();

    // 把心魔放到身边并打掉
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const dir = dirs.find((d) => isWalkable(game.map, p.x + d.x, p.y + d.y))!;
    trial!.x = p.x + dir.x;
    trial!.y = p.y + dir.y;
    trial!.hp = 1;
    p.weapon = 'dagger';
    p.statuses = [];
    movePlayer(game, dir.x, dir.y);

    expect(p.seq).toBe(8);
    expect(p.pendingChoice).toBe(8);
    expect(game.promotion).toBe(null);
    expect(game.enemies.some((e) => e.kind === 'trial_8')).toBe(false);

    // 还没选之前，序列 8 的两个技能都不在手上
    const ids = availableSkills(game).map((s) => s.id);
    expect(ids).not.toContain('mask');
    expect(ids).not.toContain('finale');

    const opts = promotionOptions(game);
    expect(opts.map((b) => b.id).sort()).toEqual(['finale', 'mask']);
    expect(opts.find((b) => b.id === 'mask')?.weapon).toBe('mask_rapier');

    const hpBefore = p.maxHp;
    const defBefore = p.def;
    expect(choosePath(game, 'mask')).toBe(true);
    expect(p.pendingChoice).toBe(null);
    expect(p.branch).toBe('mask');
    expect(p.skills).toContain('mask');
    expect(p.skills).not.toContain('finale');
    // 专武直接进背包并装备，基础能力同时提高
    expect(p.weapons).toContain('mask_rapier');
    expect(p.weapon).toBe('mask_rapier');
    expect(p.maxHp).toBe(hpBefore + 10);
    expect(p.def).toBe(defBefore + 1);

    // 选过之后不能再选
    expect(choosePath(game, 'finale')).toBe(false);
    expect(promotionOptions(game)).toEqual([]);
  });

  it('没在晋升状态时不能选路线', () => {
    const game = createGame(99);
    expect(promotionOptions(game)).toEqual([]);
    expect(choosePath(game, 'mask')).toBe(false);
  });

  it('心魔没倒下之前，楼梯不会放你走', () => {
    const game = createGame(306);
    game.floor = 2;
    game.enemies = [];
    game.player.potion = 8;
    game.player.digestion = 60;
    expect(drinkPotion(game)).toBe(true);
    const stairs = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = stairs % game.map.w;
    game.player.y = Math.floor(stairs / game.map.w);
    expect(canDescend(game)).toBe(false);
  });

  it('没有图纸时不能按配比熬药，拿到图纸后才行', () => {
    const game = createGame(303);
    const p = game.player;
    expect(hasRecipe(game, 'joker')).toBe(true);
    expect(hasRecipe(game, 'magician')).toBe(false);

    p.potion = null;
    p.inventory.push(
      { kind: 'material', amount: 2, material: 'blood' },
      { kind: 'material', amount: 2, material: 'herb' },
      { kind: 'material', amount: 1, material: 'ink' },
      { kind: 'material', amount: 1, material: 'stardust' },
    );
    expect(canCraft(game, 'magician')).toBe(false);
    expect(craft(game, 'magician')).toBe(false);
    expect(p.potion).toBe(null);

    p.recipes.push('magician');
    expect(canCraft(game, 'magician')).toBe(true);
    expect(craft(game, 'magician')).toBe(true);
    expect(p.potion).toBe(7);
    expect(p.potionFlawed).toBe(false);
    expect(materialCount(game, 'stardust')).toBe(0);
  });

  it('盲配至少要三份材料，并且会真的消耗掉', () => {
    const game = createGame(304);
    const p = game.player;
    p.potion = null;
    p.inventory = [{ kind: 'material', amount: 2, material: 'ash' }];
    expect(blindBrew(game)).toBe(false);

    p.inventory = [{ kind: 'material', amount: 3, material: 'ash' }];
    const before = materialCount(game, 'ash');
    expect(blindBrew(game)).toBe(true);
    expect(materialCount(game, 'ash')).toBe(before - 3);
  });

  it('半疯者用不出非凡技能', () => {
    const game = createGame(305);
    const p = game.player;
    p.skills = ['divine'];
    p.spirit = 20;
    p.monster = true;
    expect(useSkill(game, 'divine')).toBe(false);
    expect(p.spirit).toBe(20);
  });
});

describe('晋升体系', () => {
  it('收账人掉落晋升材料与魔术师图纸', () => {
    const game = createGame(88);
    game.floor = 2;
    const stairs = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = stairs % game.map.w;
    game.player.y = Math.floor(stairs / game.map.w);
    descend(game);
    expect(game.floor).toBe(3);

    const collector = game.enemies.find((e) => e.kind === 'collector')!;
    game.enemies = [collector];
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const dir = dirs.find((d) => isWalkable(game.map, game.player.x + d.x, game.player.y + d.y))!;
    collector.x = game.player.x + dir.x;
    collector.y = game.player.y + dir.y;
    collector.hp = 1;
    collector.def = 0;
    game.player.weapon = 'dagger';
    game.player.statuses = [];

    movePlayer(game, dir.x, dir.y);
    expect(game.bossDead).toBe(true);
    expect(materialCount(game, 'tear')).toBeGreaterThan(0);
    expect(materialCount(game, 'stardust')).toBeGreaterThan(0);
    expect(game.player.recipes).toContain('magician');
  });

  it('密修会货架上摆着晋升材料、图纸和成品魔药', () => {
    const stock = SHOPS.blackmarket.stock;
    expect(stock.some((e) => e.kind === 'item' && e.item === 'material' && e.material === 'tear')).toBe(true);
    expect(stock.some((e) => e.kind === 'item' && e.item === 'material' && e.material === 'stardust')).toBe(true);
    expect(stock.some((e) => e.kind === 'recipe' && e.recipe === 'magician')).toBe(true);
    expect(stock.some((e) => e.kind === 'item' && e.item === 'potion' && e.seq === 8)).toBe(true);
    expect(stock.some((e) => e.kind === 'item' && e.item === 'potion' && e.seq === 7)).toBe(true);
  });
});

describe('敌人感知', () => {
  const dirs = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  it('偷袭：没看见你的目标，防御不生效、伤害更高', () => {
    const game = createGame(901);
    const p = game.player;
    const e = game.enemies[0];
    const dir = dirs.find((d) => isWalkable(game.map, p.x + d.x, p.y + d.y))!;
    e.x = p.x + dir.x;
    e.y = p.y + dir.y;
    e.hp = 99;
    e.maxHp = 99;
    e.def = 9;
    e.state = 'sleeping';

    movePlayer(game, dir.x, dir.y);
    const sneak = 99 - e.hp;
    expect(sneak).toBeGreaterThan(1);

    // 短刃贯穿 1 点防御，流血还会在同回合继续造成真实伤害。
    e.hp = 99;
    e.def = 9;
    e.state = 'hunting';
    e.react = 0;
    e.x = p.x + dir.x;
    e.y = p.y + dir.y;
    movePlayer(game, dir.x, dir.y);
    const normal = 99 - e.hp;
    expect(normal).toBeGreaterThan(0);
    expect(sneak).toBeGreaterThan(normal);
  });

  it('刚发现你的那一回合只转头，下一回合才出手', () => {
    const game = createGame(902);
    const p = game.player;
    const e = game.enemies[0];
    const dir = dirs.find((d) => isWalkable(game.map, p.x + d.x, p.y + d.y))!;
    e.x = p.x + dir.x;
    e.y = p.y + dir.y;
    e.state = 'hunting';
    e.react = 1;
    const hp = p.hp;

    waitTurn(game);
    expect(p.hp).toBe(hp);
    waitTurn(game);
    expect(p.hp).toBeLessThan(hp);
  });
});

describe('生活区', () => {
  it('第一层入口能回家；街上没活物，回住处睡一觉回满，石阶能回地牢', () => {
    const game = createGame(1234);
    const p = game.player;
    expect(canAscend(game)).toBe(true);

    ascend(game);
    expect(game.floor).toBe(0);
    expect(game.shopId).toBe(null);
    expect(game.enemies.length).toBe(0);
    expect(game.merchants.length).toBe(0);

    // 铺子在门后：先进屋，才见得到老板
    expect(enterShop(game, 'apothecary')).toBe(true);
    expect(game.shopId).toBe('apothecary');
    expect(game.merchants.length).toBe(1);
    expect(leaveShop(game)).toBe(true);
    expect(game.shopId).toBe(null);

    // 睡觉得回自己的住处
    expect(restAtHome(game)).toBe(false);
    p.hp = 5;
    p.gold = 100;
    expect(enterShop(game, 'home')).toBe(true);
    expect(restAtHome(game)).toBe(true);
    expect(p.hp).toBe(p.maxHp);
    expect(p.gold).toBe(88);
    leaveShop(game);

    const s = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    p.x = s % game.map.w;
    p.y = Math.floor(s / game.map.w);
    expect(canDescend(game)).toBe(true);
    descend(game);
    expect(game.floor).toBe(1);
    expect(game.enemies.length).toBeGreaterThan(0);
  });

  it('生活区的旧货商在店里，能买到武器和护甲', () => {
    const game = createGame(555);
    ascend(game);
    const p = game.player;
    p.gold = 200;
    expect(enterShop(game, 'exchange')).toBe(true);
    const m = game.merchants[0];
    expect(m.name?.includes('老陶')).toBe(true);

    // 柜台隔着两格也算在谈生意
    p.x = 8;
    p.y = 6;
    expect(merchantNear(game)).toBe(m);

    const wi = m.stock.findIndex((e) => e.kind === 'weapon');
    const ai = m.stock.findIndex((e) => e.kind === 'armor');
    expect(buyFromMerchant(game, wi)).toBe(true);
    expect(buyFromMerchant(game, ai)).toBe(true);
    expect(p.weapons.length).toBe(2);
    expect(p.armors.length).toBe(2);
    expect(p.gold).toBeLessThan(200);
  });

  it('圣堂的安魂祈祷能把失控压下去', () => {
    const game = createGame(2024);
    ascend(game);
    const p = game.player;
    p.gold = 100;
    p.craze = 80;
    expect(enterShop(game, 'temple')).toBe(true);
    p.x = 8;
    p.y = 6;
    const m = game.merchants[0];
    const ci = m.stock.findIndex((e) => e.kind === 'service' && e.service === 'cleanse');
    expect(ci).toBeGreaterThanOrEqual(0);
    expect(buyFromMerchant(game, ci)).toBe(true);
    expect(p.craze).toBe(40);
  });

  it('踩上店门就进屋，踩到出口就回到街上原位', () => {
    const game = createGame(4321);
    ascend(game);
    const p = game.player;
    p.x = 5;
    p.y = 5;
    movePlayer(game, 0, -1); // 走上 (5,4) 的白鸢尾药铺门
    expect(game.shopId).toBe('apothecary');
    expect(game.merchants[0].name?.includes('莉亚')).toBe(true);

    p.x = 8;
    p.y = 11;
    movePlayer(game, 0, 1); // 底下那扇门
    expect(game.shopId).toBe(null);
    expect(p.x).toBe(5);
    expect(p.y).toBe(5);
  });

  it('不在入口时不能回家', () => {
    const game = createGame(1235);
    game.player.x = game.entrance.x + 3;
    game.player.y = game.entrance.y;
    expect(canAscend(game)).toBe(false);
  });

  it('扩展街区里九家店和中央石阶都能从出生点走到', () => {
    const hub = generateHub(makeRng(42));
    expect(STREET_SHOPS).toHaveLength(9);
    for (const shop of STREET_SHOPS) {
      expect(isWalkable(hub.map, shop.x, shop.y)).toBe(true);
      expect(bfsReach(hub.map, hub.start, shop)).toBe(true);
    }
    expect(bfsReach(hub.map, hub.start, STREET_STAIRS)).toBe(true);
  });

  it('当铺真的移除材料并折成金镑', () => {
    const game = createGame(606);
    ascend(game);
    const p = game.player;
    p.gold = 20;
    p.inventory = [{ kind: 'material', amount: 2, material: 'ash' }];
    expect(enterShop(game, 'pawn')).toBe(true);
    p.x = 8;
    p.y = 6;
    expect(buyFromMerchant(game, 0)).toBe(true);
    expect(p.inventory.some((s) => s.kind === 'material')).toBe(false);
    expect(p.gold).toBe(28); // 20 - 4 鉴定费 + 2 × 6 折价款
  });

  it('报社提供未读档案，马车把玩家送到石阶旁', () => {
    const game = createGame(607);
    ascend(game);
    const p = game.player;
    p.gold = 40;
    expect(enterShop(game, 'newspaper')).toBe(true);
    p.x = 8;
    p.y = 6;
    expect(buyFromMerchant(game, 0)).toBe(true);
    expect(game.pendingLore).not.toBeNull();
    expect(p.lore).toHaveLength(2);
    leaveShop(game);

    expect(enterShop(game, 'carriage')).toBe(true);
    p.x = 8;
    p.y = 6;
    expect(buyFromMerchant(game, 0)).toBe(true);
    expect(game.shopId).toBe(null);
    expect(p.x).toBe(STREET_STAIRS.x);
    expect(p.y).toBe(STREET_STAIRS.y - 1);
  });
});

describe('搜索与预感', () => {
  it('搜索能找出三格内的陷阱', () => {
    const game = createGame(777);
    const p = game.player;
    const trap = game.traps[0];
    expect(trap).toBeTruthy();
    p.x = Math.min(game.map.w - 1, trap.x + 2);
    p.y = trap.y;
    trap.revealed = false;
    searchArea(game);
    expect(trap.revealed).toBe(true);
  });

  it('地牢每层都有预感，生活区没有', () => {
    const game = createGame(778);
    expect(game.feeling).not.toBeNull();
    ascend(game);
    expect(game.feeling).toBeNull();
  });
});

describe('Boss 关卡', () => {
  it('收账人走到近处会入场，被打死后开门', () => {
    const game = createGame(321);
    game.floor = 2;
    const s2 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s2 % game.map.w;
    game.player.y = Math.floor(s2 / game.map.w);
    descend(game);
    expect(game.floor).toBe(3);
    expect(game.bossIntro).toBe(false);

    const boss = game.enemies.find((e) => e.kind === 'collector')!;
    // 挪到 Boss 隔壁，一进去就该有入场演出
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    const spot = dirs.map((d) => ({ x: boss.x + d.x, y: boss.y + d.y })).find((c) => isWalkable(game.map, c.x, c.y))!;
    game.player.x = spot.x;
    game.player.y = spot.y;
    waitTurn(game);
    expect(game.bossIntro).toBe(true);

    // 用晋升后的正常数值打：能赢，但要花上一些回合
    game.player.hp = 300;
    game.player.maxHp = 300;
    game.player.atk = 12;
    game.player.def = 8;
    game.player.inventory = [
      { kind: 'sedative', amount: 10 },
      { kind: 'heal', amount: 5 },
    ];
    let turns = 0;
    while (game.enemies.includes(boss) && turns < 200) {
      turns++;
      // 真打 Boss 得靠镇静剂把失控压回去，否则先死于低语
      if (game.player.craze > 55 && useItem(game, 'sedative')) continue;
      if (game.player.hp < 120 && useItem(game, 'heal')) continue;
      const dx = Math.sign(boss.x - game.player.x);
      const dy = Math.sign(boss.y - game.player.y);
      if (Math.max(Math.abs(boss.x - game.player.x), Math.abs(boss.y - game.player.y)) > 1) {
        game.player.x = boss.x - dx;
        game.player.y = boss.y - dy;
      }
      movePlayer(game, Math.sign(boss.x - game.player.x), Math.sign(boss.y - game.player.y));
    }
    expect(turns).toBeLessThan(200);
    expect(game.bossDead).toBe(true);

    const s3 = game.map.tiles.findIndex((t) => t.kind === 'stairs');
    game.player.x = s3 % game.map.w;
    game.player.y = Math.floor(s3 / game.map.w);
    expect(canDescend(game)).toBe(true);
  });
});

describe('封印物与失控', () => {
  it('失控满不立刻死，而是每回合流血，血掉完才死', () => {
    const game = createGame(777);
    const p = game.player;
    game.player.craze = 100;
    p.hp = 30;
    waitTurn(game);
    expect(game.phase).toBe('playing');
    expect(p.hp).toBeLessThan(30);

    p.hp = 2;
    waitTurn(game);
    expect(game.phase).toBe('dead');
  });

  it('主动封印物用一次才生效，用完次数就空了', () => {
    const game = createGame(888);
    const p = game.player;
    p.relics.push('lamp');
    p.relicCharges.lamp = 2;
    p.candle = 40;
    p.craze = 20;

    expect(useRelic(game, 'lamp')).toBe(true);
    expect(p.candle).toBe(70);
    expect(p.craze).toBe(14);
    expect(relicCharges(game, 'lamp')).toBe(1);

    expect(useRelic(game, 'lamp')).toBe(true);
    expect(useRelic(game, 'lamp')).toBe(false);

    // 收进盒子就按不动了
    expect(stashRelic(game, 'lamp')).toBe(true);
    expect(p.relicBox).toContain('lamp');
    expect(p.relics).not.toContain('lamp');
    expect(useRelic(game, 'lamp')).toBe(false);
    expect(takeRelic(game, 'lamp')).toBe(true);
    expect(p.relics).toContain('lamp');
  });

  it('被动封印物放进收容盒照样生效', () => {
    const game = createGame(999);
    const p = game.player;
    const before = lightRadius(p);
    p.relicBox.push('mirror');
    expect(lightRadius(p)).toBe(before + 1);
  });

  it('诅咒封印物取不下来，只有圣堂能净化', () => {
    const game = createGame(1000);
    const p = game.player;
    p.relics.push('ring');
    expect(stashRelic(game, 'ring')).toBe(false);
    expect(p.relics).toContain('ring');
    expect(purifyCurses(game)).toBe(1);
    expect(p.relics).not.toContain('ring');
  });
});

describe('装备与强化', () => {
  it('消耗品能丢到脚下，走开再回来可以捡回', () => {
    const game = createGame(810);
    const p = game.player;
    game.enemies = [];
    game.traps = [];
    game.bones = [];
    const before = p.inventory.find((s) => s.kind === 'heal')!.amount;
    expect(dropInventoryItem(game, 'heal')).toBe(true);
    expect(p.inventory.find((s) => s.kind === 'heal')?.amount).toBe(before - 1);
    const dir = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
      .find((d) => isWalkable(game.map, p.x + d.x, p.y + d.y))!;
    movePlayer(game, dir.x, dir.y);
    movePlayer(game, -dir.x, -dir.y);
    expect(p.inventory.find((s) => s.kind === 'heal')?.amount).toBe(before);
  });

  it('武器护甲可卸下，强化装备丢弃后捡回仍保留等级', () => {
    const game = createGame(811);
    const p = game.player;
    game.enemies = [];
    game.traps = [];
    game.bones = [];
    p.weaponLevels.dagger = 2;
    expect(unequipWeapon(game)).toBe(true);
    expect(p.weapon).toBe('fists');
    expect(unequipArmor(game)).toBe(true);
    expect(p.armor).toBe('clothes');
    expect(dropWeapon(game, 'dagger')).toBe(true);
    expect(game.items.find((i) => i.kind === 'weapon' && i.x === p.x && i.y === p.y)?.level).toBe(2);
    const dir = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }]
      .find((d) => isWalkable(game.map, p.x + d.x, p.y + d.y))!;
    movePlayer(game, dir.x, dir.y);
    movePlayer(game, -dir.x, -dir.y);
    expect(p.weapons).toContain('dagger');
    expect(weaponDamage(p, 'dagger')).toBe(7);
    expect(dropArmor(game, 'coat')).toBe(true);
    expect(p.armors).not.toContain('coat');
  });

  it('两个戒指槽能佩戴和卸下，并实际参与属性计算', () => {
    const game = createGame(812);
    const p = game.player;
    p.ringInventory = ['iron', 'ember'];
    expect(equipRing(game, 'iron', 0)).toBe(true);
    expect(equipRing(game, 'ember', 1)).toBe(true);
    expect(ringBonus(p, 'def')).toBe(1);
    expect(ringBonus(p, 'atk')).toBe(1);
    expect(unequipRing(game, 0)).toBe(true);
    expect(ringBonus(p, 'def')).toBe(0);
    expect(p.ringInventory).toContain('iron');
  });

  it('附魔强化装备，自身强化药剂提高本局上限', () => {
    const game = createGame(813);
    const p = game.player;
    game.enemies = [];
    p.inventory.push({ kind: 'whetstone', amount: 1 }, { kind: 'ward', amount: 1 }, { kind: 'vigor', amount: 1 }, { kind: 'clarity', amount: 1 });
    const damage = weaponDamage(p, p.weapon);
    const defense = armorDefense(p, p.armor);
    const hp = p.maxHp;
    const spirit = p.maxSpirit;
    expect(useItem(game, 'whetstone')).toBe(true);
    expect(weaponDamage(p, p.weapon)).toBe(damage + 2);
    expect(useItem(game, 'ward')).toBe(true);
    expect(armorDefense(p, p.armor)).toBe(defense + 1);
    expect(useItem(game, 'vigor')).toBe(true);
    expect(p.maxHp).toBe(hp + 6);
    expect(useItem(game, 'clarity')).toBe(true);
    expect(p.maxSpirit).toBe(spirit + 4);
  });

  it('非凡低语之刃造成持续流血，每回合真实扣血', () => {
    const game = createGame(815);
    const p = game.player;
    const target = game.enemies[0];
    game.enemies = [target];
    p.weapons.push('whisper_blade');
    p.weapon = 'whisper_blade';
    p.statuses = [];
    target.x = p.x + 1;
    target.y = p.y;
    target.hp = 200;
    target.maxHp = 200;
    target.def = 0;
    target.state = 'hunting';

    movePlayer(game, 1, 0);
    expect(target.statuses.find((s) => s.kind === 'bleed')?.turns).toBe(3);
    const afterHit = target.hp;
    waitTurn(game);
    expect(target.hp).toBe(afterHit - 2);
    expect(target.statuses.find((s) => s.kind === 'bleed')?.turns).toBe(2);
  });

  it('剥皮刀横扫只波及目标附近的一名额外敌人', () => {
    const game = createGame(816);
    const p = game.player;
    const [target, near, far] = game.enemies;
    game.enemies = [target, near, far];
    p.weapons.push('cleaver');
    p.weapon = 'cleaver';
    p.statuses = [];
    target.x = p.x + 1;
    target.y = p.y;
    near.x = target.x;
    near.y = target.y + 1;
    far.x = target.x + 5;
    far.y = target.y;
    for (const enemy of game.enemies) {
      enemy.hp = 100;
      enemy.maxHp = 100;
      enemy.def = 0;
      enemy.state = 'hunting';
    }

    movePlayer(game, 1, 0);
    expect(target.hp).toBeLessThan(100);
    expect(near.hp).toBeLessThan(100);
    expect(far.hp).toBe(100);
  });

  it('雷嗣左轮的电弧最多跳两次，固定伤害无视护甲', () => {
    const game = createGame(817);
    const p = game.player;
    const [target, near1, near2, far] = game.enemies;
    game.enemies = [target, near1, near2, far];
    p.weapons.push('storm_revolver');
    p.weapon = 'storm_revolver';
    p.statuses = [];
    target.x = p.x + 1;
    target.y = p.y;
    near1.x = target.x + 1;
    near1.y = target.y;
    near2.x = target.x;
    near2.y = target.y + 2;
    far.x = target.x + 6;
    far.y = target.y;
    for (const enemy of game.enemies) {
      enemy.hp = 100;
      enemy.maxHp = 100;
      enemy.def = 99;
      enemy.state = 'hunting';
    }

    movePlayer(game, 1, 0);
    expect(near1.hp).toBe(96);
    expect(near2.hp).toBe(96);
    expect(far.hp).toBe(100);
  });

  it('镜银内甲只反伤真正伤到玩家的近战攻击者', () => {
    const game = createGame(818);
    const p = game.player;
    const enemy = game.enemies[0];
    game.enemies = [enemy];
    p.armors.push('mirror_coat');
    p.armor = 'mirror_coat';
    p.statuses = [];
    enemy.x = p.x + 1;
    enemy.y = p.y;
    enemy.hp = 50;
    enemy.maxHp = 50;
    enemy.state = 'hunting';
    enemy.react = 0;
    const hp = p.hp;

    waitTurn(game);
    expect(p.hp).toBeLessThan(hp);
    expect(enemy.hp).toBe(48);
  });

  it('普通封印物可以丢弃，诅咒物仍必须由圣堂净化', () => {
    const game = createGame(814);
    const p = game.player;
    p.relics = ['key', 'ring'];
    p.relicCharges.key = 1;
    expect(dropRelic(game, 'ring')).toBe(false);
    expect(dropRelic(game, 'key')).toBe(true);
    expect(game.items.find((i) => i.kind === 'relic' && i.relic === 'key')?.charges).toBe(1);
    expect(p.relics).toEqual(['ring']);
  });
});

describe('诡秘异象', () => {
  it('普通序列9没有污染或诅咒媒介时不会无故被注视', () => {
    const game = createGame(706);
    game.enemies = [];
    triggerMystery(game, 'watched');
    expect(game.player.statuses.some((s) => s.kind === 'watched')).toBe(false);
    for (let i = 0; i < 120; i++) endTurn(game);
    expect(game.player.statuses.some((s) => s.kind === 'watched')).toBe(false);
    expect(game.log.some((l) => l.text.includes('被注视') || l.text.includes('来源：'))).toBe(false);
  });

  it('诅咒物建立的注视有来源，并实际消耗灵性、累积失控', () => {
    const game = createGame(707);
    game.enemies = [];
    game.player.craze = 0;
    game.player.relics.push('ring');
    triggerMystery(game, 'watched');
    const watched = game.player.statuses.find((s) => s.kind === 'watched');
    expect(watched?.turns).toBe(4);
    expect(watched?.source).toContain('无名婚戒');
    expect(game.player.craze).toBe(2);
    const spirit = game.player.spirit;
    endTurn(game);
    endTurn(game);
    expect(game.player.statuses.find((s) => s.kind === 'watched')?.turns).toBe(2);
    expect(game.player.spirit).toBeLessThan(spirit);
    expect(game.omenCooldown).toBeGreaterThan(0);
  });
  it('注视会暴露位置，让八格内活物起疑而不惊动远处敌人', () => {
    const game = createGame(708);
    const p = game.player;
    const [near, far] = game.enemies;
    game.enemies = [near, far];
    near.x = p.x + 3;
    near.y = p.y;
    near.state = 'sleeping';
    near.heard = null;
    far.x = p.x + 12;
    far.y = p.y;
    far.state = 'sleeping';
    far.heard = null;

    triggerMystery(game, 'watched', '残破仪式');
    expect(near.heard).toEqual({ x: p.x, y: p.y });
    expect(near.state).not.toBe('sleeping');
    expect(far.heard).toBeNull();
    expect(far.state).toBe('sleeping');
    expect(p.statuses.find((s) => s.kind === 'watched')?.source).toBe('残破仪式');
  });
});

describe('地牢文献', () => {
  it('每层生成两份档案，走上去后收进文献夹并等待阅读', () => {
    const game = createGame(202406);
    game.enemies = [];
    const pages = game.items.filter((i) => i.kind === 'lore');
    expect(pages).toHaveLength(2);
    const page = pages[0];
    expect(page.lore).toBeTruthy();

    const spot = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ].map((d) => ({ x: page.x + d.x, y: page.y + d.y })).find((c) => isWalkable(game.map, c.x, c.y))!;
    game.player.x = spot.x;
    game.player.y = spot.y;
    movePlayer(game, page.x - spot.x, page.y - spot.y);

    expect(game.player.lore).toContain(page.lore!);
    expect(game.pendingLore).toBe(page.lore);
    expect(game.items.some((i) => i.id === page.id)).toBe(false);
  });
});

/**
 * 瞬时视觉特效：纯表现层，不影响游戏逻辑，也不参与确定性。
 * 引擎在结算时调用 push 方法，渲染层每帧 tick + draw。
 * 所有时间戳用 rAF 的 time（毫秒），born=0 表示"刚出生，下一帧盖戳"。
 */

export interface FloatText {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
  ttl: number;
  size: number;
  rise: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  born: number;
  ttl: number;
  color: string;
  size: number;
}

export interface Ring {
  x: number;
  y: number;
  born: number;
  ttl: number;
  color: string;
  maxR: number;
}

export interface Nudge {
  born: number;
  ttl: number;
  dx: number;
  dy: number;
  color: string;
}

export type AttackKind = 'slash' | 'thrust' | 'smash' | 'shot' | 'pulse';
interface AttackMotion extends Nudge {
  kind: AttackKind;
}

const COLOR = {
  white: '#ece4d1',
  gold: '#e0bd6c',
  brass: '#a97f38',
  blood: '#b6473a',
  bloodDark: '#872e27',
  good: '#7f9463',
  craze: '#9b83b5',
  spirit: '#5d8a7e',
};

export class Effects {
  now = 0;
  private last = 0;
  floats: FloatText[] = [];
  particles: Particle[] = [];
  rings: Ring[] = [];
  /** enemyId -> 受击偏移/闪白；0 号留给玩家受击 */
  nudges = new Map<number, Nudge>();
  /** 玩家攻击前冲（与受击分开，避免互相覆盖） */
  lunge: Nudge | null = null;
  /** 0 号为玩家，其余为敌人：走路从旧格滑入，攻击向前压一下再回来。 */
  private steps = new Map<number, Nudge>();
  /** 分部位攻击动作：准备、挥出、收势，由渲染层按 phase 播放。 */
  private attacks = new Map<number, AttackMotion>();
  private shakeState = { born: 0, ttl: 1, mag: 0 };
  /** 晋升时整屏一闪；这是唯一会影响全屏的瞬时表现，不参与结算。 */
  private flashState = { born: 0, ttl: 1, color: '#e0bd6c', peak: 0 };

  tick(time: number): void {
    if (this.last === 0) this.last = time;
    const dt = Math.min(0.05, (time - this.last) / 1000);
    this.last = time;
    this.now = time;

    const stamp = (o: { born: number }) => {
      if (o.born === 0) o.born = time;
    };
    for (const f of this.floats) stamp(f);
    for (const p of this.particles) {
      stamp(p);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const r of this.rings) stamp(r);
    for (const n of this.nudges.values()) stamp(n);
    for (const n of this.steps.values()) stamp(n);
    for (const n of this.attacks.values()) stamp(n);
    if (this.lunge) stamp(this.lunge);
    stamp(this.shakeState);

    this.floats = this.floats.filter((f) => time - f.born < f.ttl);
    this.particles = this.particles.filter((p) => time - p.born < p.ttl);
    this.rings = this.rings.filter((r) => time - r.born < r.ttl);
    for (const [id, n] of this.nudges) {
      if (time - n.born > n.ttl) this.nudges.delete(id);
    }
    for (const [id, n] of this.steps) {
      if (time - n.born > n.ttl) this.steps.delete(id);
    }
    for (const [id, n] of this.attacks) {
      if (time - n.born > n.ttl) this.attacks.delete(id);
    }
    if (this.lunge && time - this.lunge.born > this.lunge.ttl) this.lunge = null;
  }

  /** 屏幕震动偏移（像素），渲染层加到相机上。 */
  shakeOffset(): { x: number; y: number } {
    const age = this.now - this.shakeState.born;
    if (age >= this.shakeState.ttl) return { x: 0, y: 0 };
    const k = 1 - age / this.shakeState.ttl;
    const m = this.shakeState.mag * k;
    return { x: (Math.random() * 2 - 1) * m, y: (Math.random() * 2 - 1) * m };
  }

  nudgeProgress(id: number): { dx: number; dy: number; alpha: number; color: string } | null {
    const n = this.nudges.get(id);
    if (!n) return null;
    const age = this.now - n.born;
    if (age >= n.ttl) return null;
    const k = 1 - age / n.ttl;
    return { dx: n.dx * k, dy: n.dy * k, alpha: k, color: n.color };
  }

  lungeProgress(): { dx: number; dy: number } {
    if (!this.lunge) return { dx: 0, dy: 0 };
    const age = this.now - this.lunge.born;
    if (age >= this.lunge.ttl) return { dx: 0, dy: 0 };
    const k = 1 - age / this.lunge.ttl;
    return { dx: this.lunge.dx * k, dy: this.lunge.dy * k };
  }

  stepProgress(id: number): { dx: number; dy: number; alpha: number } | null {
    const n = this.steps.get(id);
    if (!n) return null;
    const age = this.now - n.born;
    if (age >= n.ttl) return null;
    const k = 1 - age / n.ttl;
    // smoothstep：起步和落点都收住，格子之间不会突然一顿
    const eased = k * k * (3 - 2 * k);
    return { dx: n.dx * eased, dy: n.dy * eased, alpha: k };
  }

  /** 晋升那一下的整屏闪光，由渲染层叠在场景上。 */
  flash(): { color: string; alpha: number } {
    const age = this.now - this.flashState.born;
    if (age < 0 || age >= this.flashState.ttl) return { color: this.flashState.color, alpha: 0 };
    const k = 1 - age / this.flashState.ttl;
    return { color: this.flashState.color, alpha: this.flashState.peak * k * k };
  }

  /** 晋升仪式：三层扩散环 + 大量碎光 + 震屏，让"换了一个人"看得见。 */
  promotion(x: number, y: number, color: string): void {
    this.flashState = { born: this.now || 1, ttl: 620, color, peak: 0.42 };
    for (let i = 0; i < 3; i++) {
      this.rings.push({ x: x + 0.5, y: y + 0.5, born: 0, ttl: 420 + i * 220, color, maxR: 1.6 + i * 1.1 });
    }
    this.burst(x + 0.5, y + 0.5, color, 26, 3.4);
    this.burst(x + 0.5, y + 0.5, '#ece4d1', 12, 2.1);
    this.triggerShake(6);
  }

  attackProgress(id: number): { kind: AttackKind; phase: number; dx: number; dy: number } | null {
    const attack = this.attacks.get(id);
    if (!attack) return null;
    const age = this.now - attack.born;
    if (age < 0 || age >= attack.ttl) return null;
    return { kind: attack.kind, phase: age / attack.ttl, dx: attack.dx, dy: attack.dy };
  }

  playerAttack(kind: AttackKind, dx: number, dy: number): void {
    this.attacks.set(0, { born: 0, ttl: 380, kind, dx, dy, color: COLOR.white });
  }

  /** 普通移动从新格往旧格偏一点，随时间滑回；攻击则向前压。 */
  step(id: number, dx: number, dy: number, attack = false): void {
    const sign = attack ? 1 : -1;
    const distance = attack ? 7 : 14;
    this.steps.set(id, {
      born: 0,
      ttl: attack ? 150 : 200,
      dx: dx * distance * sign,
      dy: dy * distance * sign,
      color: COLOR.white,
    });
  }

  // ---------- 业务入口 ----------

  /** 浮动文字。x,y 是格子坐标。 */
  float(x: number, y: number, text: string, color: string, size = 13, ttl = 720): void {
    this.floats.push({ x: x + 0.5, y: y + 0.2, text, color, born: 0, ttl, size, rise: 26 });
  }

  damageToEnemy(x: number, y: number, amount: number, crit = false): void {
    this.float(x, y, `${amount}`, crit ? COLOR.gold : COLOR.white, crit ? 16 : 13);
    this.burst(x + 0.5, y + 0.5, crit ? COLOR.gold : '#d9cfb8', crit ? 9 : 5, 2.2);
    if (crit) this.triggerShake(3);
  }

  damageToPlayer(x: number, y: number, amount: number): void {
    this.float(x, y, `-${amount}`, COLOR.blood, 14);
    this.nudges.set(0, { born: 0, ttl: 170, dx: 0, dy: 0, color: COLOR.blood });
    this.triggerShake(4);
  }

  crazeTick(x: number, y: number, amount: number): void {
    this.float(x, y, `失控 +${amount}`, COLOR.craze, 11, 760);
  }

  heal(x: number, y: number, amount: number): void {
    this.float(x, y, `+${amount}`, COLOR.good, 13);
    this.burst(x + 0.5, y + 0.5, COLOR.good, 7, 1.8);
  }

  pickup(x: number, y: number, text: string, gold = false): void {
    this.float(x, y - 0.2, text, gold ? COLOR.gold : COLOR.white, 11, 760);
  }

  cast(x: number, y: number, color = COLOR.spirit): void {
    this.rings.push({ x: x + 0.5, y: y + 0.5, born: 0, ttl: 360, color, maxR: 1.4 });
    this.burst(x + 0.5, y + 0.5, color, 8, 1.6);
  }

  /** 近战挥砍：weight 越大弧越宽、粒子越多（剥皮刀那种）。dir 是目标方向。 */
  slash(fromX: number, fromY: number, dx: number, dy: number, color = '#e8dfc6', weight = 1): void {
    this.lunge = { born: 0, ttl: 110, dx: dx * 5 * weight, dy: dy * 5 * weight, color: COLOR.white };
    const cx = fromX + 0.5 + dx * 0.5;
    const cy = fromY + 0.5 + dy * 0.5;
    const count = Math.round(5 + weight * 3);
    const spread = 0.9 + weight * 0.4;
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * spread * 2;
      const sp = (1.6 + Math.random() * 2.2) * weight;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: 0,
        born: 0,
        ttl: 220 + weight * 40,
        color,
        size: weight >= 1.8 ? 3 : 2,
      });
    }
  }

  /** 长柄武器突刺：一条笔直的光线贯穿到目标格。 */
  thrust(x0: number, y0: number, x1: number, y1: number, color = COLOR.white): void {
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    this.lunge = { born: 0, ttl: 120, dx: dx * 3, dy: dy * 3, color };
    const steps = Math.max(6, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 6));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.particles.push({
        x: x0 + 0.5 + (x1 - x0) * t,
        y: y0 + 0.5 + (y1 - y0) * t,
        vx: 0,
        vy: 0,
        gravity: 0,
        born: 0,
        ttl: 190 + i * 8,
        color,
        size: 2,
      });
    }
    this.rings.push({ x: x1 + 0.5, y: y1 + 0.5, born: 0, ttl: 260, color, maxR: 0.9 });
  }

  /** 枪口火光：远程射击独有，短促白闪 + 后坐震屏。 */
  muzzle(x: number, y: number, dx: number, dy: number): void {
    const mx = x + 0.5 + dx * 0.45;
    const my = y + 0.5 + dy * 0.45;
    for (let i = 0; i < 5; i++) {
      const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.9;
      const sp = 3 + Math.random() * 3;
      this.particles.push({
        x: mx,
        y: my,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: 0,
        born: 0,
        ttl: 130,
        color: i % 2 === 0 ? '#e0bd6c' : '#fff3d0',
        size: 3,
      });
    }
    this.rings.push({ x: mx, y: my, born: 0, ttl: 150, color: '#e0bd6c', maxR: 0.6 });
    this.triggerShake(3);
  }

  /** 音波/控制：两道同心环，一眼区分于物理攻击。 */
  pulse(x: number, y: number, color = COLOR.spirit, maxR = 2.2): void {
    this.rings.push({ x: x + 0.5, y: y + 0.5, born: 0, ttl: 420, color, maxR });
    this.rings.push({ x: x + 0.5, y: y + 0.5, born: 0, ttl: 620, color, maxR: maxR * 0.6 });
  }

  /** 大范围冲击：重武器或首领出手。 */
  shock(x: number, y: number, color: string, maxR = 2.6): void {
    this.pulse(x, y, color, maxR);
    this.burst(x + 0.5, y + 0.5, color, 14, 3.2);
    this.triggerShake(5);
  }

  /** 怪物出手：按种类给完全不同的表现，让玩家一眼认出是谁打了他。 */
  enemyStrike(id: number, kind: string, x0: number, y0: number, x1: number, y1: number): void {
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    const attack: AttackKind = kind === 'scavenger' || kind === 'puppet' ? 'shot' : kind === 'whisper' || kind === 'ghost' ? 'pulse' : kind === 'beggar' || kind === 'collector' ? 'smash' : 'slash';
    this.attacks.set(id, { born: 0, ttl: 320, kind: attack, dx, dy, color: COLOR.white });
    this.step(id, dx, dy, true);
    if (kind === 'rat') {
      // 两下短促灰爪，几乎看不清
      for (let i = 0; i < 3; i++) {
        this.particles.push({
          x: x1 + 0.5 - dx * 0.25 + (Math.random() - 0.5) * 0.6,
          y: y1 + 0.5 + (Math.random() - 0.5) * 0.6,
          vx: -dx * (1 + Math.random()),
          vy: -dy * (1 + Math.random()) + 0.6,
          gravity: 0,
          born: 0,
          ttl: 200,
          color: '#8a8172',
          size: 2,
        });
      }
      return;
    }
    if (kind === 'madman') {
      // 大片红色划痕，方向朝玩家
      for (let i = 0; i < 7; i++) {
        const a = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.7;
        const sp = 1.8 + Math.random() * 2.4;
        this.particles.push({
          x: x1 + 0.5,
          y: y1 + 0.5,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          gravity: 0,
          born: 0,
          ttl: 260,
          color: '#b6473a',
          size: 3,
        });
      }
      this.triggerShake(2);
      return;
    }
    if (kind === 'scavenger') {
      this.streak(x0, y0, x1, y1, '#a97f38');
      return;
    }
    if (kind === 'beggar') {
      this.burst(x1 + 0.5, y1 + 0.5, '#877257', 10, 2.6);
      this.triggerShake(3);
      return;
    }
    if (kind === 'whisper') {
      this.streak(x0, y0, x1, y1, '#6c537d');
      this.pulse(x1, y1, '#6c537d', 1.8);
      return;
    }
    if (kind === 'ghost') {
      this.pulse(x1, y1, '#8fb3a6', 1.6);
      this.burst(x1 + 0.5, y1 + 0.5, '#8fb3a6', 7, 1.4);
      return;
    }
    // 收账人：整间屋子都在响
    this.shock(x1, y1, '#b6473a', 2.2);
  }

  /** 远程弹道路径：从 (x0,y0) 到 (x1,y1) 的一串粒子。 */
  streak(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.particles.push({
        x: x0 + 0.5 + (x1 - x0) * t + 0.5 * (t - 0.5),
        y: y0 + 0.5 + (y1 - y0) * t,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.5,
        gravity: 0,
        born: 0,
        ttl: 300,
        color,
        size: 2,
      });
    }
  }

  enemyHit(enemyId: number, dx: number, dy: number): void {
    this.nudges.set(enemyId, { born: 0, ttl: 130, dx: dx * 4, dy: dy * 4, color: COLOR.white });
  }

  deathBurst(x: number, y: number, color = COLOR.bloodDark): void {
    this.burst(x + 0.5, y + 0.5, color, 12, 3);
    this.triggerShake(2);
  }

  burst(x: number, y: number, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random());
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: 1.5,
        born: 0,
        ttl: 320 + Math.random() * 180,
        color,
        size: 1 + Math.floor(Math.random() * 2),
      });
    }
  }

  triggerShake(mag: number): void {
    const cur = this.shakeState.mag * (1 - (this.now - this.shakeState.born) / this.shakeState.ttl);
    if (mag > cur) {
      this.shakeState = { born: this.now || 1, ttl: 240, mag };
    }
  }

  clear(): void {
    this.floats = [];
    this.particles = [];
    this.rings = [];
    this.nudges.clear();
    this.steps.clear();
    this.attacks.clear();
    this.lunge = null;
    this.shakeState = { born: 0, ttl: 1, mag: 0 };
    this.flashState = { born: 0, ttl: 1, color: '#e0bd6c', peak: 0 };
  }
}

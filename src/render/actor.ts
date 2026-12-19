import { sprite } from './sprites';

export type ActorAttackKind = 'slash' | 'thrust' | 'smash' | 'shot' | 'pulse';

export interface ActorMotion {
  kind: 'idle' | 'walk' | 'attack' | 'hurt';
  phase: number;
  direction: { x: number; y: number };
  attack?: ActorAttackKind;
  time: number;
  weapon?: string;
  extraordinary?: boolean;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Part extends Rect {
  /** 旋转支点：颈、腰、肩或胯，而不是贴图中心。 */
  px: number;
  py: number;
}

interface Pose {
  dx: number;
  dy: number;
  angle: number;
  scaleX: number;
}

interface Layout {
  head: Part;
  torso: Part;
  leftArm: Part;
  rightArm: Part;
  leftLeg: Part;
  rightLeg: Part;
}

type PoseMap = Record<keyof Layout, Pose>;

interface Point {
  x: number;
  y: number;
}

interface AttackState {
  kind: ActorAttackKind;
  progress: number;
  aim: number;
  release: number;
  impact: number;
  active: boolean;
}

const TAU = Math.PI * 2;
const HALF_PI = Math.PI / 2;
const PLAYER_IDS = new Set(['player', 'player8', 'player7']);
const HUMANOID_IDS = new Set([
  ...PLAYER_IDS,
  'madman',
  'scavenger',
  'beggar',
  'puppet',
  'collector',
  'merchant',
  'keeper_lea',
  'keeper_tao',
  'keeper_greta',
  'keeper_voice',
  'keeper_marg',
  'keeper_pawn',
  'keeper_news',
  'keeper_driver',
]);

/** 主角源图按真实接缝切开；手掌、袖口和鞋都留在各自肢体中。 */
const PLAYER_LAYOUT: Layout = {
  head: { x: 6, y: 0, w: 20, h: 13, px: 16, py: 11 },
  torso: { x: 9, y: 13, w: 14, h: 9, px: 16, py: 21 },
  leftArm: { x: 4, y: 13, w: 5, h: 8, px: 8, py: 14 },
  rightArm: { x: 23, y: 13, w: 5, h: 8, px: 24, py: 14 },
  leftLeg: { x: 9, y: 22, w: 7, h: 10, px: 13, py: 22 },
  rightLeg: { x: 16, y: 22, w: 8, h: 10, px: 19, py: 22 },
};

/** 旧 NPC 与类人怪物也按相同的 32 格逻辑坐标裁切，源图可为 16 或 24 像素。 */
const GENERIC_LAYOUT: Layout = {
  head: { x: 4, y: 0, w: 24, h: 13, px: 16, py: 12 },
  torso: { x: 7, y: 13, w: 18, h: 9, px: 16, py: 21 },
  leftArm: { x: 0, y: 13, w: 7, h: 9, px: 7, py: 14 },
  rightArm: { x: 25, y: 13, w: 7, h: 9, px: 25, py: 14 },
  leftLeg: { x: 5, y: 22, w: 10, h: 10, px: 12, py: 22 },
  rightLeg: { x: 16, y: 22, w: 11, h: 10, px: 20, py: 22 },
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function mod(value: number, divisor: number): number {
  return ((value % divisor) + divisor) % divisor;
}

function ease(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/** 所有攻击共用明确的三段关键帧：预备 32%，挥出 26%，收势 42%。 */
function keys(progress: number, rest: number, windup: number, strike: number): number {
  const p = clamp01(progress);
  if (p < 0.32) return rest + (windup - rest) * ease(p / 0.32);
  if (p < 0.58) return windup + (strike - windup) * ease((p - 0.32) / 0.26);
  return strike + (rest - strike) * ease((p - 0.58) / 0.42);
}

function pose(dx = 0, dy = 0, angle = 0, scaleX = 1): Pose {
  return { dx, dy, angle, scaleX };
}

function restPoses(): PoseMap {
  return {
    head: pose(),
    torso: pose(),
    leftArm: pose(),
    rightArm: pose(),
    leftLeg: pose(),
    rightLeg: pose(),
  };
}

function idOffset(id: string): number {
  let value = 0;
  for (let i = 0; i < id.length; i++) value = (value * 31 + id.charCodeAt(i)) % 997;
  return value;
}

function quantizeAngle(angle: number): number {
  const step = Math.PI / 36;
  return Math.round(angle / step) * step;
}

/** 以统一逻辑坐标调用绘制，保证脸和武器能与运动后的头部、手掌对齐。 */
function inPartSpace(
  ctx: CanvasRenderingContext2D,
  part: Part,
  partPose: Pose,
  draw: (ox: number, oy: number) => void,
): void {
  const angle = quantizeAngle(partPose.angle);
  ctx.save();
  ctx.translate(Math.round(part.px + partPose.dx), Math.round(part.py + partPose.dy));
  ctx.rotate(angle);
  ctx.scale(partPose.scaleX, 1);
  draw(-part.px, -part.py);
  ctx.restore();
}

function drawPart(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  part: Part,
  partPose: Pose,
): void {
  const ratio = image.width / 32;
  const sx = Math.round(part.x * ratio);
  const sy = Math.round(part.y * ratio);
  const sw = Math.max(1, Math.round((part.x + part.w) * ratio) - sx);
  const sh = Math.max(1, Math.round((part.y + part.h) * ratio) - sy);
  inPartSpace(ctx, part, partPose, (ox, oy) => {
    ctx.drawImage(
      image,
      sx,
      sy,
      sw,
      sh,
      Math.round(part.x + ox),
      Math.round(part.y + oy),
      part.w,
      part.h,
    );
  });
}

function transformedHand(part: Part, partPose: Pose, isPlayer: boolean): Point {
  const handX = part.px + (isPlayer ? 1.5 : 2);
  const handY = part.y + part.h - 1;
  const angle = quantizeAngle(partPose.angle);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const x = handX - part.px;
  const y = handY - part.py;
  return {
    x: Math.round(part.px + partPose.dx + x * cos - y * sin),
    y: Math.round(part.py + partPose.dy + x * sin + y * cos),
  };
}

function isBlinking(clock: number): boolean {
  const phase = mod(clock, 4600);
  return (phase >= 4170 && phase <= 4260) || (phase >= 4380 && phase <= 4435);
}

function idleLook(clock: number, id: string): number {
  const phase = mod(clock, 7800);
  if (phase < 6150 || phase > 7010) return 0;
  return idOffset(id) % 2 === 0 ? 1 : -1;
}

function localAim(direction: { x: number; y: number }): number {
  if (Math.hypot(direction.x, direction.y) < 0.001) return 0;
  // 人物已按左右朝向镜像，所以这里只需计算其局部前方的角度。
  const angle = Math.atan2(direction.y, Math.abs(direction.x));
  return Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
}

function attackForWeapon(weapon: string | undefined): ActorAttackKind {
  switch (weapon) {
    case 'rapier':
      return 'thrust';
    case 'cane':
      return 'smash';
    case 'revolver':
      return 'shot';
    case 'bell':
      return 'pulse';
    default:
      return 'slash';
  }
}

function applyWalk(poses: PoseMap, phase: number): void {
  const stride = Math.sin(clamp01(phase) * TAU);
  const leftAngle = -stride * 0.3;
  const rightAngle = stride * 0.3;
  const leftLift = Math.max(0, stride) * 1.4;
  const rightLift = Math.max(0, -stride) * 1.4;

  // 旋转造成的脚底升高会被反向补偿，仅摆动腿真正离地。
  poses.leftLeg = pose(0, (1 - Math.cos(leftAngle)) * 9 - leftLift, leftAngle);
  poses.rightLeg = pose(0, (1 - Math.cos(rightAngle)) * 9 - rightLift, rightAngle);
  poses.leftArm = pose(0, 0, -leftAngle * 0.82);
  poses.rightArm = pose(0, 0, -rightAngle * 0.82);
  poses.torso.angle = Math.cos(clamp01(phase) * TAU * 2) * 0.025;
}

function applyHurt(poses: PoseMap, phase: number): void {
  const recoil = Math.sin(clamp01(phase) * Math.PI);
  const dx = -2.2 * recoil;
  poses.torso = pose(dx, 0, -0.12 * recoil);
  poses.head = pose(dx - recoil, 0, -0.2 * recoil);
  poses.leftArm = pose(dx, 0, 0.65 * recoil);
  poses.rightArm = pose(dx, 0, -0.8 * recoil);
  // 脚仍踩在原位，只有胯以上的部位后仰。
  poses.leftLeg.angle = 0.07 * recoil;
  poses.rightLeg.angle = -0.07 * recoil;
}

function applyAttack(poses: PoseMap, attack: AttackState): void {
  const p = attack.progress;
  const armAim = attack.aim - HALF_PI;
  const forwardX = Math.cos(attack.aim);
  const forwardY = Math.sin(attack.aim);
  let bodyX = keys(p, 0, -0.8, 1.5) * forwardX;
  let bodyY = keys(p, 0, -0.8, 1.5) * forwardY * 0.35;
  let rightDistance = 0;
  let leftDistance = 0;

  switch (attack.kind) {
    case 'slash':
      poses.rightArm.angle = keys(p, 0.08, armAim - 1.25, armAim + 0.55);
      poses.leftArm.angle = keys(p, 0, 0.55, -0.35);
      rightDistance = keys(p, 0, -1, 2);
      poses.torso.angle = keys(p, 0, -0.09, 0.11);
      poses.head.angle = keys(p, 0, 0.06, -0.06);
      break;
    case 'thrust':
      poses.rightArm.angle = keys(p, 0, 0.85, armAim);
      poses.leftArm.angle = keys(p, 0, 0.35, armAim + 0.42);
      rightDistance = keys(p, 0, -2, 4);
      leftDistance = keys(p, 0, 0, 1.5);
      bodyX = keys(p, 0, -1, 2) * forwardX;
      bodyY = keys(p, 0, -1, 2) * forwardY * 0.35;
      poses.torso.angle = keys(p, 0, -0.05, 0.08);
      break;
    case 'smash':
      poses.rightArm.angle = keys(p, 0, -2.75, armAim + 0.35);
      poses.leftArm.angle = keys(p, 0, 2.35, armAim + 0.1);
      rightDistance = keys(p, 0, -1, 2);
      leftDistance = keys(p, 0, -1, 1);
      bodyY = keys(p, 0, -1, 1);
      poses.torso.angle = keys(p, 0, -0.13, 0.14);
      poses.head.angle = keys(p, 0, 0.08, -0.1);
      break;
    case 'shot':
      poses.rightArm.angle = keys(p, 0, 0.45, armAim) + attack.impact * 0.12;
      poses.leftArm.angle = keys(p, 0, 0.3, armAim + 0.28);
      rightDistance = keys(p, 0, -1.5, 2) - attack.impact;
      leftDistance = keys(p, 0, 0, 1);
      bodyX -= attack.impact * forwardX;
      bodyY -= attack.impact * forwardY * 0.35;
      poses.torso.angle = -attack.impact * 0.06;
      break;
    case 'pulse':
      poses.rightArm.angle = keys(p, 0, -2.2, armAim);
      poses.leftArm.angle = keys(p, 0, 2.2, armAim);
      rightDistance = keys(p, 0, -1, 2.5);
      leftDistance = keys(p, 0, -1, 2.5);
      bodyX = keys(p, 0, -0.5, 1) * forwardX;
      bodyY = keys(p, 0, -0.5, 1) * forwardY * 0.35;
      poses.torso.scaleX = 1 + Math.sin(clamp01(p / 0.58) * Math.PI) * 0.06;
      break;
  }

  poses.torso.dx = bodyX;
  poses.torso.dy = bodyY;
  poses.head.dx = bodyX;
  poses.head.dy = bodyY;
  poses.rightArm.dx = bodyX + forwardX * rightDistance;
  poses.rightArm.dy = bodyY + forwardY * rightDistance;
  poses.leftArm.dx = bodyX + forwardX * leftDistance;
  poses.leftArm.dy = bodyY + forwardY * leftDistance;

  // 攻击时两脚分立，髋部可以送出去，鞋底不随躯干滑动。
  poses.leftLeg.angle = keys(p, 0, 0.04, -0.09);
  poses.rightLeg.angle = keys(p, 0, -0.04, 0.07);
  poses.leftLeg.dy = (1 - Math.cos(poses.leftLeg.angle)) * 9;
  poses.rightLeg.dy = (1 - Math.cos(poses.rightLeg.angle)) * 9;
}

function drawFace(
  ctx: CanvasRenderingContext2D,
  part: Part,
  headPose: Pose,
  blink: boolean,
  extraordinary: boolean,
): void {
  inPartSpace(ctx, part, headPose, (ox, oy) => {
    // 主角两只眼位于 (11,7) 与 (19,7)；只改眼部，不重画整张脸。
    for (const x of [11, 19]) {
      ctx.fillStyle = '#dcae7d';
      ctx.fillRect(Math.round(x + ox), Math.round(7 + oy), 2, 1);
      if (blink) {
        ctx.fillStyle = '#0a0908';
        ctx.fillRect(Math.round(x + ox), Math.round(7 + oy), 2, 1);
      } else {
        ctx.fillStyle = '#ece4d1';
        ctx.fillRect(Math.round(x + ox), Math.round(7 + oy), 1, 1);
        ctx.fillStyle = extraordinary ? '#8fb3a6' : '#293b36';
        ctx.fillRect(Math.round(x + 1 + ox), Math.round(7 + oy), 1, 1);
      }
    }
  });
}

/** 用整数 Bresenham 风格步进画线，避免旋转 fillRect 产生半透明毛边。 */
function pixelLine(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  color: string,
  thickness = 1,
): void {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  const offset = Math.floor(thickness / 2);
  ctx.fillStyle = color;
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(from.x + (dx * i) / steps) - offset;
    const y = Math.round(from.y + (dy * i) / steps) - offset;
    ctx.fillRect(x, y, thickness, thickness);
  }
}

function pointAlong(point: Point, angle: number, distance: number): Point {
  return {
    x: Math.round(point.x + Math.cos(angle) * distance),
    y: Math.round(point.y + Math.sin(angle) * distance),
  };
}

function drawBlade(
  ctx: CanvasRenderingContext2D,
  hand: Point,
  angle: number,
  weapon: string,
  extraordinary: boolean,
): void {
  const rapier = weapon === 'rapier';
  const cleaver = weapon === 'cleaver';
  const cane = weapon === 'cane' || weapon === 'flame_staff';
  const maskRapier = weapon === 'mask_rapier';
  const scythe = weapon === 'finale_scythe';
  const length = maskRapier ? 14 : rapier ? 14 : weapon === 'dagger' ? 8 : scythe ? 16 : cleaver ? 10 : cane ? 13 : 11;
  const guard = pointAlong(hand, angle, 2);
  const bladeStart = pointAlong(hand, angle, 3);
  const tip = pointAlong(hand, angle, length);
  const handleEnd = pointAlong(hand, angle, -3);
  const normal = angle + HALF_PI;

  pixelLine(ctx, handleEnd, guard, '#0a0908', 3);
  pixelLine(ctx, handleEnd, guard, '#66553f', 1);
  pixelLine(ctx, pointAlong(guard, normal, -3), pointAlong(guard, normal, 3), '#0a0908', 3);
  pixelLine(ctx, pointAlong(guard, normal, -2), pointAlong(guard, normal, 2), '#e0bd6c', 1);

  if (cane) {
    pixelLine(ctx, bladeStart, tip, '#0a0908', 3);
    pixelLine(ctx, bladeStart, tip, weapon === 'flame_staff' ? '#6b3f2a' : '#877257', 1);
    const knob = pointAlong(tip, angle, -1);
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(knob.x - 2, knob.y - 2, 4, 4);
    ctx.fillStyle = weapon === 'flame_staff' ? '#d2783f' : '#e0bd6c';
    ctx.fillRect(knob.x - 1, knob.y - 1, 2, 2);
    if (weapon === 'flame_staff') {
      // 杖头的余烬：不发光也不熄灭
      ctx.fillStyle = '#e0bd6c';
      ctx.fillRect(knob.x, knob.y - 2, 1, 1);
      ctx.fillRect(knob.x + 2, knob.y, 1, 1);
    }
    return;
  }

  // 假面细剑：护手是一小块面具，银白刃身比普通细剑更窄
  if (maskRapier) {
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(guard.x - 3, guard.y - 3, 6, 6);
    ctx.fillStyle = '#b9c7bf';
    ctx.fillRect(guard.x - 2, guard.y - 2, 4, 4);
    ctx.fillStyle = '#2f3d4b';
    ctx.fillRect(guard.x - 1, guard.y - 1, 1, 1);
    ctx.fillRect(guard.x + 1, guard.y - 1, 1, 1);
    pixelLine(ctx, bladeStart, tip, '#0a0908', 3);
    pixelLine(ctx, bladeStart, tip, '#dfe7e0', 1);
    pixelLine(ctx, bladeStart, pointAlong(tip, angle, -3), '#ffffff', 1);
    return;
  }

  // 终幕之镰：长而弯的暗刃，末端有一道缺口
  if (scythe) {
    const bend = pointAlong(tip, normal, 3);
    pixelLine(ctx, bladeStart, tip, '#0a0908', 5);
    pixelLine(ctx, bladeStart, tip, '#4a4a52', 3);
    pixelLine(ctx, pointAlong(tip, angle, -4), bend, '#0a0908', 4);
    pixelLine(ctx, pointAlong(tip, angle, -4), bend, '#8a8a96', 2);
    ctx.fillStyle = '#b6473a';
    ctx.fillRect(bend.x, bend.y, 2, 2);
    return;
  }

  const outerWidth = cleaver ? 5 : 3;
  const innerWidth = cleaver ? 3 : 1;
  pixelLine(ctx, bladeStart, tip, '#0a0908', outerWidth);
  pixelLine(ctx, bladeStart, tip, extraordinary ? '#8fb3a6' : '#c9c0aa', innerWidth);
  pixelLine(ctx, bladeStart, pointAlong(tip, angle, -2), '#ece4d1', 1);
  if (cleaver) {
    const shoulder = pointAlong(tip, normal, 2);
    ctx.fillStyle = '#0a0908';
    ctx.fillRect(shoulder.x - 1, shoulder.y - 1, 3, 3);
    ctx.fillStyle = '#c9c0aa';
    ctx.fillRect(shoulder.x, shoulder.y, 1, 1);
  }
}

/** 命运纸牌：手里是一叠灌铅的牌，出手时甩成一条线。 */
function drawCards(ctx: CanvasRenderingContext2D, hand: Point, angle: number, active: boolean): void {
  const normal = angle + HALF_PI;
  for (let i = -1; i <= 1; i++) {
    const spread = pointAlong(hand, normal, i * 3);
    const tip = pointAlong(spread, angle, 7);
    pixelLine(ctx, spread, tip, '#0a0908', 3);
    pixelLine(ctx, spread, tip, i === 0 ? '#f0e8d6' : '#cdc3ad', 2);
    ctx.fillStyle = '#b6473a';
    const mark = pointAlong(tip, angle, -2);
    ctx.fillRect(mark.x, mark.y, 1, 1);
  }
  if (!active) return;
  const card = pointAlong(hand, angle, 13);
  pixelLine(ctx, pointAlong(card, angle, -3), pointAlong(card, angle, 2), '#f0e8d6', 2);
  ctx.fillStyle = '#e0bd6c';
  ctx.fillRect(card.x, card.y, 2, 1);
}

function drawGun(ctx: CanvasRenderingContext2D, hand: Point, angle: number, flash: boolean): void {
  const normal = angle + HALF_PI;
  const breech = pointAlong(hand, angle, -2);
  const muzzle = pointAlong(hand, angle, 10);
  const chamber = pointAlong(hand, angle, 2);
  const grip = pointAlong(hand, normal, 4);
  pixelLine(ctx, breech, muzzle, '#0a0908', 5);
  pixelLine(ctx, pointAlong(hand, angle, 3), muzzle, '#8a8172', 2);
  pixelLine(ctx, hand, grip, '#0a0908', 3);
  pixelLine(ctx, hand, grip, '#66553f', 1);
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(chamber.x - 3, chamber.y - 3, 6, 6);
  ctx.fillStyle = '#57503f';
  ctx.fillRect(chamber.x - 2, chamber.y - 2, 4, 4);
  ctx.fillStyle = '#c9c0aa';
  ctx.fillRect(chamber.x - 1, chamber.y - 1, 2, 2);
  if (!flash) return;

  const spark = pointAlong(muzzle, angle, 3);
  pixelLine(ctx, pointAlong(spark, angle, -3), pointAlong(spark, angle, 5), '#b6473a', 3);
  pixelLine(ctx, pointAlong(spark, angle, -2), pointAlong(spark, angle, 4), '#e0bd6c', 1);
  pixelLine(ctx, pointAlong(spark, normal, -3), pointAlong(spark, normal, 3), '#ece4d1', 1);
}

function drawBell(ctx: CanvasRenderingContext2D, hand: Point): void {
  const x = Math.round(hand.x) - 3;
  const y = Math.round(hand.y) - 5;
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(x + 2, y, 3, 2);
  ctx.fillRect(x + 1, y + 2, 5, 4);
  ctx.fillRect(x, y + 5, 7, 2);
  ctx.fillStyle = '#a97f38';
  ctx.fillRect(x + 2, y + 2, 3, 3);
  ctx.fillStyle = '#e0bd6c';
  ctx.fillRect(x + 1, y + 5, 5, 1);
  ctx.fillStyle = '#0a0908';
  ctx.fillRect(x + 3, y + 7, 1, 2);
}

function pixelDiamond(ctx: CanvasRenderingContext2D, center: Point, radius: number, color: string): void {
  const r = Math.max(1, Math.round(radius));
  ctx.fillStyle = color;
  for (let x = -r; x <= r; x++) {
    const y = r - Math.abs(x);
    ctx.fillRect(Math.round(center.x + x), Math.round(center.y + y), 1, 1);
    if (y !== 0) ctx.fillRect(Math.round(center.x + x), Math.round(center.y - y), 1, 1);
  }
}

function drawPulse(ctx: CanvasRenderingContext2D, attack: AttackState, extraordinary: boolean): void {
  const center = pointAlong({ x: 16, y: 15 }, attack.aim, 10);
  ctx.save();
  if (attack.progress < 0.32) {
    const charge = ease(attack.progress / 0.32);
    ctx.globalAlpha *= 0.45 + charge * 0.55;
    pixelDiamond(ctx, center, 2 + charge * 2, extraordinary ? '#8fb3a6' : '#6c537d');
    ctx.fillStyle = '#ece4d1';
    ctx.fillRect(center.x, center.y, 1, 1);
  } else if (attack.active) {
    ctx.globalAlpha *= 0.7 * attack.impact;
    pixelDiamond(ctx, center, 4 + attack.release * 10, extraordinary ? '#8fb3a6' : '#6c537d');
    pixelDiamond(ctx, center, 2 + attack.release * 6, '#e0bd6c');
  }
  ctx.restore();
}

function drawSwingTrail(ctx: CanvasRenderingContext2D, attack: AttackState, weaponAngle: number): void {
  if (!attack.active) return;
  ctx.save();
  ctx.globalAlpha *= attack.impact * 0.55;
  const start = attack.aim - 1.15;
  for (let i = 0; i <= 12; i++) {
    const angle = start + (weaponAngle - start) * (i / 12);
    const point = pointAlong({ x: 16, y: 15 }, angle, 15);
    ctx.fillStyle = i % 3 === 0 ? '#ece4d1' : '#8fb3a6';
    ctx.fillRect(point.x, point.y, i % 3 === 0 ? 2 : 1, 1);
  }
  ctx.restore();
}

function drawAttack(
  ctx: CanvasRenderingContext2D,
  attack: AttackState,
  hand: Point,
  armAngle: number,
  weapon: string | undefined,
  extraordinary: boolean,
): void {
  if (attack.kind === 'pulse') {
    if (weapon === 'bell') drawBell(ctx, hand);
    drawPulse(ctx, attack, extraordinary);
    return;
  }

  if (attack.kind === 'shot') {
    if (weapon === 'card_fan') {
      drawCards(ctx, hand, attack.aim, attack.active && attack.progress < 0.62);
    } else {
      drawGun(ctx, hand, attack.aim, attack.active && attack.progress < 0.55);
    }
    return;
  }

  const weaponAngle = attack.kind === 'thrust' ? attack.aim : armAngle + HALF_PI;
  drawBlade(ctx, hand, weaponAngle, weapon ?? '', extraordinary);
  if (attack.kind === 'slash') drawSwingTrail(ctx, attack, weaponAngle);

  if (attack.active && attack.kind !== 'slash') {
    const tip = pointAlong(hand, weaponAngle, attack.kind === 'thrust' ? 16 : 13);
    ctx.save();
    ctx.globalAlpha *= attack.impact * 0.7;
    pixelLine(ctx, pointAlong(tip, weaponAngle + HALF_PI, -3), pointAlong(tip, weaponAngle + HALF_PI, 3), '#ece4d1');
    ctx.restore();
  }
}

function drawHumanoid(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  id: string,
  motion: ActorMotion,
): void {
  const isPlayer = PLAYER_IDS.has(id);
  const layout = isPlayer ? PLAYER_LAYOUT : GENERIC_LAYOUT;
  const poses = restPoses();
  const clock = motion.time + idOffset(id) * 19;
  let look = 0;

  if (motion.kind === 'idle') {
    // 只让胸腔横向起伏一像素，头、手掌和脚不做整块上下浮动。
    const breath = Math.round((Math.sin(clock / 540) + 1) * 0.5);
    poses.torso.scaleX = (layout.torso.w + breath) / layout.torso.w;
    poses.leftArm.angle = breath * 0.025;
    poses.rightArm.angle = -breath * 0.025;
    look = idleLook(clock, id);
    poses.head.dx = look;
    poses.head.angle = look * 0.055;
  } else if (motion.kind === 'walk') {
    applyWalk(poses, motion.phase);
  } else if (motion.kind === 'hurt') {
    applyHurt(poses, motion.phase);
  }

  const attackKind = motion.kind === 'attack'
    ? motion.attack ?? attackForWeapon(motion.weapon)
    : null;
  const progress = clamp01(motion.phase);
  const release = clamp01((progress - 0.32) / 0.3);
  const attack: AttackState | null = attackKind
    ? {
        kind: attackKind,
        progress,
        aim: localAim(motion.direction),
        release,
        impact: progress >= 0.32 && progress <= 0.62 ? Math.sin(release * Math.PI) : 0,
        active: progress >= 0.32 && progress <= 0.62,
      }
    : null;
  if (attack) applyAttack(poses, attack);

  drawPart(ctx, image, layout.leftLeg, poses.leftLeg);
  drawPart(ctx, image, layout.rightLeg, poses.rightLeg);
  drawPart(ctx, image, layout.leftArm, poses.leftArm);
  drawPart(ctx, image, layout.torso, poses.torso);
  drawPart(ctx, image, layout.head, poses.head);
  if (isPlayer) drawFace(ctx, layout.head, poses.head, isBlinking(clock), motion.extraordinary === true);
  drawPart(ctx, image, layout.rightArm, poses.rightArm);

  if (attack) {
    const hand = transformedHand(layout.rightArm, poses.rightArm, isPlayer);
    drawAttack(ctx, attack, hand, poses.rightArm.angle, motion.weapon, motion.extraordinary === true);
  }
}

/** 非人怪物只拆上身、肋腹、左右下肢，不套用人形大动作，也不整块呼吸。 */
function drawSimpleActor(
  ctx: CanvasRenderingContext2D,
  image: HTMLCanvasElement,
  id: string,
  motion: ActorMotion,
): void {
  const top: Part = { x: 0, y: 0, w: 32, h: 15, px: 16, py: 15 };
  const middle: Part = { x: 0, y: 15, w: 32, h: 8, px: 16, py: 22 };
  const left: Part = { x: 0, y: 23, w: 16, h: 9, px: 8, py: 31 };
  const right: Part = { x: 16, y: 23, w: 16, h: 9, px: 24, py: 31 };
  const topPose = pose();
  const middlePose = pose();
  const leftPose = pose();
  const rightPose = pose();
  const clock = motion.time + idOffset(id) * 23;

  if (motion.kind === 'idle') {
    topPose.dx = Math.round(Math.sin(clock / 880) * 0.6);
    topPose.angle = Math.sin(clock / 1100) * 0.018;
    middlePose.scaleX = 1 + Math.round((Math.sin(clock / 620) + 1) * 0.5) / 70;
    leftPose.dx = Math.round(Math.sin(clock / 970) * 0.6);
    rightPose.dx = -leftPose.dx;
  } else if (motion.kind === 'walk') {
    const stride = Math.sin(clamp01(motion.phase) * TAU);
    topPose.dx = Math.round(stride);
    middlePose.dx = Math.round(stride * 0.5);
    leftPose.dx = Math.round(stride * 1.5);
    rightPose.dx = -leftPose.dx;
  } else if (motion.kind === 'hurt') {
    const recoil = Math.sin(clamp01(motion.phase) * Math.PI);
    topPose.dx = -2 * recoil;
    topPose.angle = -0.12 * recoil;
    middlePose.dx = -recoil;
  } else {
    const aim = localAim(motion.direction);
    const drive = keys(motion.phase, 0, -1, 3);
    topPose.dx = Math.cos(aim) * drive;
    topPose.dy = Math.sin(aim) * drive * 0.5;
    topPose.angle = keys(motion.phase, 0, -0.08, 0.12);
    middlePose.dx = topPose.dx * 0.55;
    middlePose.dy = topPose.dy * 0.55;
  }

  drawPart(ctx, image, left, leftPose);
  drawPart(ctx, image, right, rightPose);
  drawPart(ctx, image, middle, middlePose);
  drawPart(ctx, image, top, topPose);
}

/**
 * 在 px/py 指定的左上角绘制一个逻辑 32×32 角色。
 * phase 是当前动作的归一化进度；time 使用毫秒，用于呼吸、眨眼和偶尔转头。
 */
export function drawActor(
  ctx: CanvasRenderingContext2D,
  id: string,
  px: number,
  py: number,
  size: number,
  motion: ActorMotion,
  alpha = 1,
): void {
  const image = sprite(id);
  ctx.save();
  ctx.globalAlpha *= clamp01(alpha);
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(px), Math.round(py));
  ctx.scale(size / 32, size / 32);
  if (motion.direction.x < -0.001) {
    ctx.translate(32, 0);
    ctx.scale(-1, 1);
  }

  if (HUMANOID_IDS.has(id)) drawHumanoid(ctx, image, id, motion);
  else drawSimpleActor(ctx, image, id, motion);
  ctx.restore();
}

import type { ArmorId, Player, RingId, WeaponId } from '../core/types';

export type WeaponAttack = 'slash' | 'thrust' | 'smash' | 'shot' | 'pulse';
export type GearRarity = '普通' | '精良' | '非凡';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  /** 加在玩家基础攻击上的伤害 */
  dmg: number;
  /** 1 = 贴脸；2 = 隔一格；3 以上 = 直线远程 */
  range: number;
  /** 每次挥动额外累积的失控 */
  craze: number;
  attack: WeaponAttack;
  rarity: GearRarity;
  /** 无视目标护甲的点数 */
  pierce?: number;
  /** 命中后造成数回合流血 */
  bleed?: number;
  /** 横扫可波及的额外目标数 */
  cleave?: number;
  /** 射击后跳跃到附近目标的数量 */
  chain?: number;
  desc: string;
}

export interface ArmorDef {
  id: ArmorId;
  name: string;
  def: number;
  /** 每受一次击额外累积的失控，越厚的衣服越闷 */
  craze: number;
  rarity: GearRarity;
  /** 近战反伤 */
  reflect?: number;
  desc: string;
}

export interface RingDef {
  id: RingId;
  name: string;
  atk: number;
  def: number;
  healing: number;
  desc: string;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: { id: 'fists', name: '空手', dmg: 0, range: 1, craze: 0, attack: 'smash', rarity: '普通', desc: '没有武器。仍然能搏斗，但没有射程、穿透和附加效果。' },
  dagger: {
    id: 'dagger', name: '值夜者短刃', dmg: 3, range: 1, craze: 0,
    attack: 'slash', rarity: '普通', bleed: 2, pierce: 1,
    desc: '制式短刃。伤害不高，但窄刃能绕过 1 点护甲，并造成 2 回合流血。',
  },
  rapier: {
    id: 'rapier', name: '细剑', dmg: 4, range: 1, craze: 0,
    attack: 'thrust', rarity: '普通', pierce: 3,
    desc: '精准的突刺武器，无视 3 点护甲；面对重甲目标比短刃更可靠。',
  },
  cane: {
    id: 'cane', name: '包铜手杖', dmg: 5, range: 2, craze: 1,
    attack: 'smash', rarity: '普通', pierce: 1,
    desc: '两格距离的钝击，出手略慢，会让使用非凡能力的一方累积 1 点失控。',
  },
  spear: {
    id: 'spear', name: '守夜长矛', dmg: 6, range: 2, craze: 0,
    attack: 'thrust', rarity: '精良', pierce: 2,
    desc: '保持距离的直线突刺武器，攻击两格内第一个目标并贯穿 2 点护甲。',
  },
  cleaver: {
    id: 'cleaver', name: '剥皮刀', dmg: 7, range: 1, craze: 3,
    attack: 'smash', rarity: '精良', cleave: 1,
    desc: '沉重的扇形劈砍，会同时扫到目标侧后方的一个敌人；每次攻击失控 +3。',
  },
  revolver: {
    id: 'revolver', name: '旧式左轮', dmg: 6, range: 5, craze: 2,
    attack: 'shot', rarity: '精良', pierce: 1,
    desc: '五格直线射击，弹道被墙阻挡；枪声会惊醒附近的活物。',
  },
  bell: {
    id: 'bell', name: '铜铃', dmg: 3, range: 3, craze: 2,
    attack: 'pulse', rarity: '非凡', pierce: 99,
    desc: '音波无视护甲，沿直线影响三格内的目标，但直接伤害较低。',
  },
  whisper_blade: {
    id: 'whisper_blade', name: '低语之刃', dmg: 8, range: 1, craze: 2,
    attack: 'slash', rarity: '非凡', pierce: 2, bleed: 4,
    desc: '非凡武器。切开伤口的同时留下低语，造成 4 回合流血并贯穿 2 点护甲。',
  },
  sun_spear: {
    id: 'sun_spear', name: '晨辉刺枪', dmg: 10, range: 3, craze: 1,
    attack: 'thrust', rarity: '非凡', pierce: 5,
    desc: '非凡武器。三格直线光刺，贯穿 5 点护甲，对高防目标尤其有效。',
  },
  storm_revolver: {
    id: 'storm_revolver', name: '雷嗣左轮', dmg: 9, range: 6, craze: 3,
    attack: 'shot', rarity: '非凡', pierce: 2, chain: 2,
    desc: '非凡武器。六格射击后电弧跳向目标附近最多两个活物，各造成 4 点伤害。',
  },
  mask_rapier: {
    id: 'mask_rapier', name: '假面细剑', dmg: 6, range: 1, craze: 0,
    attack: 'thrust', rarity: '非凡', pierce: 2,
    desc: '「假面」走向的专武。细剑从面具的视线死角递进去，贯穿 2 点护甲，出手不增加失控。',
  },
  finale_scythe: {
    id: 'finale_scythe', name: '终幕之镰', dmg: 9, range: 1, craze: 2,
    attack: 'slash', rarity: '非凡', cleave: 1, bleed: 2,
    desc: '「终幕」走向的专武。沉重的谢幕一斩会扫到旁边的活物，并留下 2 回合流血。',
  },
  card_fan: {
    id: 'card_fan', name: '命运纸牌', dmg: 7, range: 4, craze: 1,
    attack: 'shot', rarity: '非凡', pierce: 3,
    desc: '「纸牌」走向的专武。四格内掷出灌铅纸牌，无视 3 点护甲；纸牌会自己找缝。',
  },
  flame_staff: {
    id: 'flame_staff', name: '火种手杖', dmg: 7, range: 2, craze: 1,
    attack: 'smash', rarity: '非凡', cleave: 1,
    desc: '「火焰」走向的专武。两格距离砸出火星，火焰溅到旁边一个活物身上。',
  },
};

export const ARMORS: Record<ArmorId, ArmorDef> = {
  clothes: { id: 'clothes', name: '便服', def: 0, craze: 0, rarity: '普通', desc: '没有额外防护。卸下护甲后只剩随身衣物。' },
  coat: { id: 'coat', name: '旧风衣', def: 1, craze: 0, rarity: '普通', desc: '下摆沾着洗不掉的灰。提供 1 点减伤，不增加失控。' },
  leather: { id: 'leather', name: '硬皮外套', def: 3, craze: 1, rarity: '普通', desc: '内衬缝了铁片。提供 3 点减伤，但每受一次击失控 +1。' },
  vestment: { id: 'vestment', name: '值夜者礼服', def: 2, craze: 0, rarity: '精良', desc: '黑底银线。提供 2 点减伤，兼顾行动与防护。' },
  mirror_coat: { id: 'mirror_coat', name: '镜银内甲', def: 4, craze: 1, rarity: '非凡', reflect: 2, desc: '非凡护甲。提供 4 点减伤，近战攻击者会受到 2 点镜银反刺。' },
};

export const RINGS: Record<RingId, RingDef> = {
  iron: { id: 'iron', name: '铁鳞戒', atk: 0, def: 1, healing: 0, desc: '普通戒指。佩戴时防御 +1，可与另一枚戒指同时装备。' },
  ember: { id: 'ember', name: '余烬戒', atk: 1, def: 0, healing: 0, desc: '精良戒指。佩戴时所有武器攻击 +1。' },
  coral: { id: 'coral', name: '血珊瑚戒', atk: 0, def: 0, healing: 6, desc: '非凡戒指。止血合剂与恢复效果额外恢复 6 点生命。' },
};

export const MAX_GEAR_LEVEL = 3;

export function weaponLevel(p: Player, id: WeaponId): number {
  return p.weaponLevels[id] ?? 0;
}

export function armorLevel(p: Player, id: ArmorId): number {
  return p.armorLevels[id] ?? 0;
}

export function weaponDamage(p: Player, id: WeaponId): number {
  return WEAPONS[id].dmg + weaponLevel(p, id) * 2;
}

export function armorDefense(p: Player, id: ArmorId): number {
  return ARMORS[id].def + armorLevel(p, id);
}

export function gearName(name: string, level: number): string {
  return level > 0 ? `${name} +${level}` : name;
}

export function ringBonus(p: Player, key: 'atk' | 'def' | 'healing'): number {
  return p.rings.reduce((sum, id) => sum + (id ? RINGS[id][key] : 0), 0);
}

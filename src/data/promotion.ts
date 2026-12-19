import type { BranchId, EnemyKind, Sequence, SkillId, WeaponId } from '../core/types';

/**
 * 晋升走向。
 * 魔药把你推到下一个序列，但「怎么用这份力量」要你自己选。
 * 每条走向都绑定：一个技能、一把专武、一组基础能力、一次心魔考核。
 */
export interface BranchDef {
  id: BranchId;
  seq: 8 | 7;
  /** 走向名，例如「假面」 */
  title: string;
  /** 一句话说明这条路在战斗里是什么手感 */
  aspect: string;
  skill: SkillId;
  weapon: WeaponId;
  trial: EnemyKind;
  gains: { hp?: number; spirit?: number; atk?: number; def?: number };
  /** 选完之后常驻的被动效果，写给人看，也写进战斗结算 */
  perk: string;
  color: string;
  flavor: string;
}

export const BRANCHES: Record<BranchId, BranchDef> = {
  mask: {
    id: 'mask',
    seq: 8,
    title: '假面',
    aspect: '守势 · 反制',
    skill: 'mask',
    weapon: 'mask_rapier',
    trial: 'trial_8',
    gains: { hp: 10, def: 1 },
    perk: '受到的伤害额外 -1；「面具」生效时再 -1。',
    color: '#8fb3a6',
    flavor: '笑着的人不会疼。你把脸借给了别的东西。',
  },
  finale: {
    id: 'finale',
    seq: 8,
    title: '终幕',
    aspect: '爆发 · 收割',
    skill: 'finale',
    weapon: 'finale_scythe',
    trial: 'trial_8',
    gains: { atk: 2, hp: 4 },
    perk: '每击杀一个活物恢复 3 点生命。',
    color: '#b6473a',
    flavor: '鞠躬的时候，手里要有东西。你选了最重的那件。',
  },
  cards: {
    id: 'cards',
    seq: 7,
    title: '纸牌',
    aspect: '远程 · 穿透',
    skill: 'cards',
    weapon: 'card_fan',
    trial: 'trial_7',
    gains: { atk: 2, spirit: 4 },
    perk: '射程三格以上的攻击额外造成 2 点伤害。',
    color: '#e0bd6c',
    flavor: '牌面朝下时，命运还能改一次。',
  },
  flame: {
    id: 'flame',
    seq: 7,
    title: '火焰',
    aspect: '机动 · 范围',
    skill: 'flame',
    weapon: 'flame_staff',
    trial: 'trial_7',
    gains: { spirit: 6, hp: 6 },
    perk: '每击杀一个活物恢复 1 点灵性；火焰跳跃伤害 +2。',
    color: '#d2783f',
    flavor: '火焰认得你。这才是最麻烦的地方。',
  },
};

export const BRANCH_BY_SEQ: Record<8 | 7, BranchId[]> = {
  8: ['mask', 'finale'],
  7: ['cards', 'flame'],
};

export function branchOptions(seq: 8 | 7): BranchDef[] {
  return BRANCH_BY_SEQ[seq].map((id) => BRANCHES[id]);
}

export function branchOfSkill(skill: SkillId): BranchDef | null {
  const hit = (Object.values(BRANCHES) as BranchDef[]).find((b) => b.skill === skill);
  return hit ?? null;
}

/**
 * 晋升门槛。
 * 不是「有药就能喝」：扮演要够、楼层要够，还得先凑出一瓶真正的晋升魔药。
 * 这两个数字决定整局的节奏——一层最多只让你跨一次门槛。
 */
export const PROMOTION_REQUIREMENT: Record<8 | 7, { digestion: number; floor: number; potionSeq: Sequence }> = {
  8: { digestion: 60, floor: 2, potionSeq: 8 },
  7: { digestion: 60, floor: 3, potionSeq: 7 },
};

/** 图纸掉落：首领与密修会出售，不在普通材料池里。 */
export const RECIPE_DROP: Record<8 | 7, string> = {
  8: 'joker',
  7: 'magician',
};

import type { ArmorId, BackgroundId, ItemKind, SkillId, WeaponId } from '../core/types';

/**
 * 开局身份：不是职业，是「你从哪儿来」。
 * 同一个序列 9，四种活法；被动只影响玩法手感，不影响主线。
 */
export interface BackgroundDef {
  id: BackgroundId;
  name: string;
  title: string;
  desc: string;
  perk: string;
  hp: number;
  spirit: number;
  atk: number;
  def: number;
  weapon: WeaponId;
  armor: ArmorId;
  gold: number;
  skills: SkillId[];
  items: { kind: ItemKind; amount: number }[];
  /** 选择卡片上的图标 */
  icon: string;
}

export const BACKGROUNDS: BackgroundDef[] = [
  {
    id: 'seer',
    name: '占卜家',
    title: '看见一秒之后',
    desc: '眼睛比手快。你总能在别人抬手之前让开半步。',
    perk: '灵性恢复更快；开局就会「灵视」与「占卜」。',
    hp: 44,
    spirit: 26,
    atk: 4,
    def: 0,
    weapon: 'dagger',
    armor: 'coat',
    gold: 0,
    skills: ['sight', 'divine'],
    items: [
      { kind: 'heal', amount: 2 },
      { kind: 'candle', amount: 1 },
    ],
    icon: 'divine',
  },
  {
    id: 'corpse',
    name: '收尸人',
    title: '在死人身上练出来的手',
    desc: '你不怕脏。翻骸骨堆的时候，别人捂着鼻子，你在数钱。',
    perk: '翻骸骨堆多拿一半金镑，也不会被尸毒伤到。',
    hp: 54,
    spirit: 18,
    atk: 5,
    def: 1,
    weapon: 'dagger',
    armor: 'leather',
    gold: 0,
    skills: ['sight'],
    items: [
      { kind: 'heal', amount: 1 },
      { kind: 'candle', amount: 2 },
    ],
    icon: 'heart',
  },
  {
    id: 'lawyer',
    name: '律师',
    title: '把价钱谈到骨头里',
    desc: '你不太会打架。但你知道怎么让每一镑都花得更值。',
    perk: '所有交易打八折；灵性上限更高。',
    hp: 38,
    spirit: 30,
    atk: 3,
    def: 0,
    weapon: 'rapier',
    armor: 'coat',
    gold: 20,
    skills: ['sight', 'divine'],
    items: [
      { kind: 'heal', amount: 2 },
      { kind: 'sedative', amount: 1 },
    ],
    icon: 'trade',
  },
  {
    id: 'thief',
    name: '小偷',
    title: '比影子早一步',
    desc: '你走路很轻。地牢里的东西经常到死都不知道你从哪边过来的。',
    perk: '脚步更轻（敌人听觉范围 -30%），偷袭再多 1 点伤害。',
    hp: 40,
    spirit: 22,
    atk: 4,
    def: 0,
    weapon: 'dagger',
    armor: 'coat',
    gold: 10,
    skills: ['sight', 'divine'],
    items: [
      { kind: 'candle', amount: 2 },
      { kind: 'heal', amount: 1 },
    ],
    icon: 'cards',
  },
];

export function backgroundOf(id: BackgroundId): BackgroundDef {
  return BACKGROUNDS.find((b) => b.id === id) ?? BACKGROUNDS[0];
}

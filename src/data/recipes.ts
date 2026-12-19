import type { MaterialId, Sequence } from '../core/types';

export const MATERIAL_NAMES: Record<MaterialId, string> = {
  moon: '月光石粉',
  ash: '骨灰',
  blood: '稀释血',
  salt: '白盐',
  herb: '苦艾',
  ink: '黑墨',
  tear: '凝住的泪珠',
  stardust: '第四纪星尘',
};

export const MATERIAL_DESC: Record<MaterialId, string> = {
  moon: '磨得很细的灰白色粉末，在暗处会泛一点冷光。配药的人说，它记得月亮的样子。',
  ash: '从骸骨堆里筛出来的细灰。谁都不愿意问是谁的。',
  blood: '颜色淡得不对劲，像被兑过水。揭开塞子能闻到铁锈和甜味。',
  salt: '粗粒白盐，混着几根干草。能压住很多东西，包括不想让你睡着的东西。',
  herb: '苦艾，干了也还是苦。气味很冲，能盖过魔药本身的腥。',
  ink: '黑得发蓝的墨。写下去的账，擦不掉。',
  tear: '一小颗凝固的眼泪，捏在手里还是温的。只有真正哭过的非凡者才留得下它，普通商人拿不到。',
  stardust: '第四纪旧城墙缝里的银灰色细尘，在黑暗里自己发亮。首领与密修会之外几乎见不到。',
};

export interface Recipe {
  id: string;
  name: string;
  desc: string;
  need: { material: MaterialId; n: number }[];
  /** 产出的东西；魔药要带目标序列 */
  out: { kind: 'potion' | 'heal' | 'sedative'; amount: number; seq?: Sequence };
  /** 晋升魔药必须知道图纸才能熬；不知道只能盲配 */
  blueprint?: boolean;
  /** 图纸从哪来，显示在配方页 */
  source?: string;
}

export const RECIPES: Recipe[] = [
  {
    id: 'joker',
    name: '小丑魔药',
    desc: '喝下去，你会开始在小事上失控，在小事上活下来。需要一颗凝住的泪珠——它比配方上写的更难找。',
    need: [
      { material: 'moon', n: 2 },
      { material: 'ash', n: 1 },
      { material: 'salt', n: 1 },
      { material: 'tear', n: 1 },
    ],
    out: { kind: 'potion', amount: 1, seq: 8 },
    blueprint: true,
    source: '初始图纸 · 灰环互助会留下的残页',
  },
  {
    id: 'magician',
    name: '魔术师魔药',
    desc: '你会在别人看不见的地方多出一双手。代价是那双手不总是听你的。星尘只在收账人身上见过。',
    need: [
      { material: 'blood', n: 2 },
      { material: 'herb', n: 2 },
      { material: 'ink', n: 1 },
      { material: 'stardust', n: 1 },
    ],
    out: { kind: 'potion', amount: 1, seq: 7 },
    blueprint: true,
    source: '收账人的账本 / 密修会出售',
  },
  {
    id: 'calm',
    name: '止血合剂',
    desc: '血止得住，低语止不住。但至少你能站着把它喝完。',
    need: [
      { material: 'herb', n: 1 },
      { material: 'salt', n: 1 },
    ],
    out: { kind: 'heal', amount: 2 },
  },
];

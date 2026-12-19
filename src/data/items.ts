import type { ItemKind, RelicId, Sequence } from '../core/types';

export const ITEM_NAMES: Record<ItemKind, string> = {
  heal: '止血合剂',
  sedative: '镇静剂',
  candle: '白烛',
  gold: '金镑',
  relic: '封印物',
  potion: '魔药',
  weapon: '武器',
  armor: '护甲',
  ring: '戒指',
  material: '材料',
  lore: '文献',
  whetstone: '附魔磨刀石',
  ward: '银线护甲符',
  vigor: '巨人血统合剂',
  clarity: '灵智蒸馏液',
};

export const RELIC_NAMES: Record<RelicId, string> = {
  pen: '0-08 阿勒苏霍德之笔',
  mirror: '魔镜阿罗德斯',
  doll: '2-049 安提哥努斯木偶',
  hair: '3-0611 安静发丝',
  lamp: '0-35 永燃的灯',
  key: '旧宅的黄铜钥匙',
  ring: '无名婚戒（受诅咒）',
};

export const POTION_NAMES: Record<Sequence, string> = {
  9: '占卜家魔药',
  8: '小丑魔药',
  7: '魔术师魔药',
};

export function itemLabel(kind: ItemKind, relic?: RelicId, seq?: Sequence): string {
  if (kind === 'relic' && relic) return RELIC_NAMES[relic];
  if (kind === 'potion' && seq) return POTION_NAMES[seq];
  return ITEM_NAMES[kind];
}

/** 面向玩家的物品说明：悬停、背包、商店统一从这里取，不散落各处。 */
export const ITEM_DESC: Record<ItemKind, string> = {
  heal: '深褐色的玻璃管，贴着半褪色的标签。拧开灌下，伤口会以肉眼可见的速度收拢（恢复 18 点生命）。',
  sedative: '值夜者发的白色药片，舌下发苦。能把贴在耳朵后面的低语按回去一点（降低 35 点失控）。',
  candle: '一截没烧完的白烛，烛芯还是黑的。在黑暗里点起来，光会替你挡住一部分东西（烛火 +60）。',
  gold: '金镑，头像不是现任国王。在贝克兰德地下，旧钱反而比新钱好使。',
  relic: '封印物。它能帮你，也会记住你。拿起来之前先想好代价。',
  potion: '魔药。喝下去你会更像它——扮演不完整就晋升，失控会替你补齐。',
  weapon: '武器。握在手里的东西，决定攻击距离、方式与附加效果。',
  armor: '护甲。提供明确减伤，也可能带来失控代价或反击效果。',
  ring: '可佩戴在两个戒指槽中的装备，不与诅咒封印物共用槽位。',
  material: '配魔药用的材料。单独吃下去只会让你难受。',
  lore: '前人留下的档案与残页。它们解释这里发生过什么，也会记下你读到了哪一页。',
  whetstone: '对当前武器进行一级附魔强化：每级伤害 +2，最高 +3。空手或已满级时不能使用。',
  ward: '把银线织进当前护甲：每级减伤 +1，最高 +3。便服或已满级时不能使用。',
  vigor: '永久强化本局生命上限 +6，并立即恢复 6 点生命。不是晋升魔药，可以安全饮用。',
  clarity: '永久强化本局灵性上限 +4，并立即恢复 4 点灵性。不是晋升魔药，可以安全饮用。',
};

export interface ItemInfo {
  name: string;
  desc: string;
}

export function describeItem(kind: ItemKind, relic?: RelicId, seq?: Sequence): ItemInfo {
  return { name: itemLabel(kind, relic, seq), desc: ITEM_DESC[kind] };
}

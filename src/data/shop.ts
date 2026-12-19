import type { Merchant, ShopEntry } from '../core/types';
import { ITEM_DESC, itemLabel } from './items';
import { describeItem } from './items';
import { ARMORS, WEAPONS, RINGS } from './gear';
import { MATERIAL_DESC, MATERIAL_NAMES } from './recipes';

/**
 * 店铺：街上有门，门后才是铺子。
 * 每家店的老板有自己的名字、性别、一张脸和一句待客的话——
 * 生活区不是一排自动售货机。
 */
export interface ShopDef {
  id: string;
  name: string;
  keeper: string;
  sex: 'male' | 'female' | 'unknown';
  /** 像素立绘 id（sprites.ts） */
  sprite: string;
  /** 招牌与货架的主色 */
  accent: string;
  greet: string;
  thanks: string;
  /** 站在门口时的一句话 */
  street: string;
  stock: ShopEntry[];
}

const mat = (id: keyof typeof MATERIAL_NAMES, price: number): ShopEntry => ({
  kind: 'item',
  item: 'material',
  material: id,
  price,
  name: MATERIAL_NAMES[id],
  desc: MATERIAL_DESC[id],
});

export const SHOPS: Record<string, ShopDef> = {
  apothecary: {
    id: 'apothecary',
    name: '白鸢尾药铺',
    keeper: '莉亚',
    sex: 'female',
    sprite: 'keeper_lea',
    accent: '#7f9463',
    greet: '「把手伸出来我看看。伤口在愈合，但你的手还在抖。」',
    thanks: '「拿好。下次回来，别带着新的口子。」',
    street: '白鸢尾药铺',
    stock: [
      { kind: 'item', item: 'heal', price: 9, name: itemLabel('heal'), desc: ITEM_DESC.heal },
      { kind: 'item', item: 'sedative', price: 14, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
      { kind: 'item', item: 'candle', price: 6, name: itemLabel('candle'), desc: ITEM_DESC.candle },
      { kind: 'item', item: 'vigor', price: 26, name: itemLabel('vigor'), desc: ITEM_DESC.vigor },
      { kind: 'item', item: 'clarity', price: 24, name: itemLabel('clarity'), desc: ITEM_DESC.clarity },
      mat('herb', 8),
      mat('salt', 9),
    ],
  },
  exchange: {
    id: 'exchange',
    name: '橡木交易行',
    keeper: '老陶',
    sex: 'male',
    sprite: 'keeper_tao',
    accent: '#a97f38',
    greet: '「刀是旧的，人是新的。挑吧，别挑花眼。」',
    thanks: '「收好。出门右转，别走暗巷。」',
    street: '橡木交易行',
    stock: [
      { kind: 'weapon', weapon: 'rapier', price: 42, name: WEAPONS.rapier.name, desc: WEAPONS.rapier.desc },
      { kind: 'weapon', weapon: 'spear', price: 48, name: WEAPONS.spear.name, desc: WEAPONS.spear.desc },
      { kind: 'weapon', weapon: 'whisper_blade', price: 72, name: WEAPONS.whisper_blade.name, desc: WEAPONS.whisper_blade.desc },
      { kind: 'ring', ring: 'iron', price: 16, name: RINGS.iron.name, desc: RINGS.iron.desc },
      { kind: 'ring', ring: 'ember', price: 28, name: RINGS.ember.name, desc: RINGS.ember.desc },
      { kind: 'weapon', weapon: 'cane', price: 58, name: WEAPONS.cane.name, desc: WEAPONS.cane.desc },
      { kind: 'armor', armor: 'leather', price: 40, name: ARMORS.leather.name, desc: ARMORS.leather.desc },
      { kind: 'armor', armor: 'vestment', price: 52, name: ARMORS.vestment.name, desc: ARMORS.vestment.desc },
    ],
  },
  forge: {
    id: 'forge',
    name: '铁砧与钉',
    keeper: '格蕾塔',
    sex: 'female',
    sprite: 'keeper_greta',
    accent: '#b6473a',
    greet: '「炉子刚压下去。要什么，直接说，别碰我的钳子。」',
    thanks: '「钝了就回来。别把断掉的刀带来，难看。」',
    street: '铁砧与钉',
    stock: [
      { kind: 'weapon', weapon: 'dagger', price: 24, name: WEAPONS.dagger.name, desc: WEAPONS.dagger.desc },
      { kind: 'weapon', weapon: 'cleaver', price: 55, name: WEAPONS.cleaver.name, desc: WEAPONS.cleaver.desc },
      { kind: 'weapon', weapon: 'revolver', price: 88, name: WEAPONS.revolver.name, desc: WEAPONS.revolver.desc },
      { kind: 'weapon', weapon: 'storm_revolver', price: 118, name: WEAPONS.storm_revolver.name, desc: WEAPONS.storm_revolver.desc },
      { kind: 'item', item: 'whetstone', price: 18, name: itemLabel('whetstone'), desc: ITEM_DESC.whetstone },
      { kind: 'item', item: 'ward', price: 20, name: itemLabel('ward'), desc: ITEM_DESC.ward },
      { kind: 'armor', armor: 'coat', price: 30, name: ARMORS.coat.name, desc: ARMORS.coat.desc },
    ],
  },
  blackmarket: {
    id: 'blackmarket',
    name: '后巷',
    keeper: '哑嗓子',
    sex: 'unknown',
    sprite: 'keeper_voice',
    accent: '#6c537d',
    greet: '「别站在灯底下。……你要的东西，我这有。」',
    thanks: '「钱留下，话忘掉。我们没见过。」',
    street: '后巷（黑市）',
    stock: [
      { kind: 'item', item: 'sedative', price: 20, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
      { kind: 'weapon', weapon: 'sun_spear', price: 96, name: WEAPONS.sun_spear.name, desc: WEAPONS.sun_spear.desc },
      mat('moon', 14),
      mat('ash', 12),
      mat('blood', 16),
      mat('ink', 11),
      mat('tear', 58),
      mat('stardust', 96),
      {
        kind: 'recipe',
        recipe: 'magician',
        price: 74,
        name: '图纸 · 魔术师魔药',
        desc: '密修会抄出来的配比：稀释血 2、苦艾 2、黑墨 1、第四纪星尘 1。买下后配方页才会显示完整用量。',
      },
      {
        kind: 'item',
        item: 'potion',
        seq: 8,
        price: 168,
        name: '小丑魔药（成品）',
        desc: '不用自己熬，也不用赌盲配。哑嗓子把瓶子推过来时，没有看你的眼睛。',
      },
      {
        kind: 'item',
        item: 'potion',
        seq: 7,
        price: 252,
        name: '魔术师魔药（成品）',
        desc: '瓶底有一层银灰色的沉淀。他说这不是星尘，是上一个喝它的人留下的。',
      },
      {
        kind: 'item',
        item: 'relic',
        relic: 'lamp',
        price: 78,
        name: '0-35 永燃的灯',
        desc: '拧开灯罩：烛火 +30，失控 -6。可用 2 次。',
      },
      {
        kind: 'item',
        item: 'relic',
        relic: 'ring',
        price: 42,
        name: '无名婚戒（受诅咒）',
        desc: '攻击 +2，但每回合失控 +1，戴上就取不下来。圣堂能净化。',
      },
      {
        kind: 'service',
        service: 'reveal',
        price: 30,
        name: '活物图鉴',
        desc: '把这一层活物的位置标在你的地图上，并借你十二回合的灵视。',
      },
    ],
  },
  temple: {
    id: 'temple',
    name: '黑夜圣母堂',
    keeper: '玛格丽特修女',
    sex: 'female',
    sprite: 'keeper_marg',
    accent: '#9b83b5',
    greet: '「圣母看着你。……你的影子比上次多了一道。」',
    thanks: '「去吧。夜里别回头。」',
    street: '黑夜圣母堂',
    stock: [
      {
        kind: 'service',
        service: 'cleanse',
        price: 40,
        name: '安魂祈祷',
        desc: '在圣母像前跪一会儿。失控 -40，身上的血与毒一并洗掉。',
      },
      {
        kind: 'service',
        service: 'bless',
        price: 60,
        name: '黑夜庇佑',
        desc: '圣母应你一次。生命上限 +4，灵性与烛火补满，失控清零。',
      },
      {
        kind: 'service',
        service: 'purify',
        price: 80,
        name: '净化诅咒',
        desc: '用银钳与圣水剥下受诅咒的封印物。失控 -30。只有这里做得到。',
      },
      { kind: 'item', item: 'heal', price: 12, name: itemLabel('heal'), desc: ITEM_DESC.heal },
    ],
  },
  pawn: {
    id: 'pawn',
    name: '灰羽毛当铺',
    keeper: '伊恩·怀特',
    sex: 'male',
    sprite: 'keeper_pawn',
    accent: '#8a8172',
    greet: '「活人的东西、死人的东西，都往柜台上放。先说好，我不收麻烦。」',
    thanks: '「两清。别问下一位会把它买去做什么。」',
    street: '灰羽毛当铺',
    stock: [
      { kind: 'service', service: 'pawn', price: 4, name: '鉴定并变卖材料', desc: '付 £4 鉴定费，把背包里全部魔药材料按每件 £6 折成金镑。材料会真的从背包移除。' },
      { kind: 'item', item: 'relic', relic: 'key', price: 46, name: '旧宅的黄铜钥匙', desc: '主动使用：灵视 8 回合、灵性 +6。收进收容盒后不能发动。' },
      { kind: 'armor', armor: 'coat', price: 26, name: ARMORS.coat.name, desc: ARMORS.coat.desc },
      { kind: 'armor', armor: 'mirror_coat', price: 68, name: ARMORS.mirror_coat.name, desc: ARMORS.mirror_coat.desc },
      { kind: 'ring', ring: 'coral', price: 34, name: RINGS.coral.name, desc: RINGS.coral.desc },
    ],
  },
  newspaper: {
    id: 'newspaper',
    name: '贝克兰德邮报',
    keeper: '艾米·维尔',
    sex: 'female',
    sprite: 'keeper_news',
    accent: '#8fb3a6',
    greet: '「新闻一便士，秘密另算。你看起来就像明天头版上的人。」',
    thanks: '「读完再烧掉。尤其别让孩子看见最后一版。」',
    street: '贝克兰德邮报',
    stock: [
      { kind: 'service', service: 'news', price: 7, name: '旧档案合订本', desc: '从报社资料室挑一份你尚未读过的地牢档案，立即展开阅读，并永久收进本局文献夹。' },
      { kind: 'service', service: 'reveal', price: 22, name: '下水道内线图', desc: '标出这一层活物附近区域，并获得十二回合灵视。' },
      { kind: 'item', item: 'sedative', price: 12, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
    ],
  },
  carriage: {
    id: 'carriage',
    name: '铜铃马车行',
    keeper: '老本',
    sex: 'male',
    sprite: 'keeper_driver',
    accent: '#b9895d',
    greet: '「去哪儿？东区不走，太远不加钱也不走。……石阶口？那个可以。」',
    thanks: '「坐稳。别跟车窗外穿白衣服的人招手。」',
    street: '铜铃马车行',
    stock: [
      { kind: 'service', service: 'travel', price: 8, name: '雇车到街心石阶', desc: '从店里出来，直接坐马车到通往下水道的石阶旁。不自动下地牢，去不去仍由你决定。' },
      { kind: 'item', item: 'heal', price: 10, name: itemLabel('heal'), desc: ITEM_DESC.heal },
      { kind: 'item', item: 'candle', price: 7, name: itemLabel('candle'), desc: ITEM_DESC.candle },
    ],
  },
  home: {
    id: 'home',
    name: '你的住处',
    keeper: '',
    sex: 'unknown',
    sprite: '',
    accent: '#a97f38',
    greet: '',
    thanks: '',
    street: '你的住处',
    stock: [],
  },
};

/** 地牢里遇到的流动商人：货少、价高，但能救急。 */
export const MERCHANT_STOCK: Record<number, ShopEntry[]> = {
  1: [
    { kind: 'item', item: 'heal', price: 12, name: itemLabel('heal'), desc: ITEM_DESC.heal },
    { kind: 'item', item: 'sedative', price: 18, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
    { kind: 'item', item: 'candle', price: 10, name: itemLabel('candle'), desc: ITEM_DESC.candle },
    {
      kind: 'service',
      service: 'reveal',
      price: 30,
      name: '活物图鉴',
      desc: '商人把这一层的活物位置标在你的地图上，并借你十二回合的灵视。',
    },
  ],
  2: [
    { kind: 'item', item: 'heal', price: 15, name: itemLabel('heal'), desc: ITEM_DESC.heal },
    { kind: 'item', item: 'sedative', price: 22, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
    { kind: 'item', item: 'candle', price: 12, name: itemLabel('candle'), desc: ITEM_DESC.candle },
    mat('tear', 72),
    {
      kind: 'service',
      service: 'reveal',
      price: 38,
      name: '活物图鉴',
      desc: '商人把这一层的活物位置标在你的地图上，并借你十二回合的灵视。',
    },
  ],
  3: [
    { kind: 'item', item: 'heal', price: 18, name: itemLabel('heal'), desc: ITEM_DESC.heal },
    { kind: 'item', item: 'sedative', price: 26, name: itemLabel('sedative'), desc: ITEM_DESC.sedative },
    mat('stardust', 112),
    mat('tear', 80),
    {
      kind: 'service',
      service: 'reveal',
      price: 42,
      name: '活物图鉴',
      desc: '商人把这一层的活物位置标在你的地图上，并借你十二回合的灵视。',
    },
  ],
};

export const MERCHANT_GREET = [
  '「又来了个把命别在腰上的。要看看货吗？」',
  '「下面的东西不爱金镑，但我爱。挑吧。」',
  '「白烛、药、还有……一点消息。你出得起价吗？」',
];

export function describeShopEntry(entry: ShopEntry): { name: string; desc: string } {
  if (entry.kind === 'service' || entry.kind === 'weapon' || entry.kind === 'armor' || entry.kind === 'ring' || entry.kind === 'recipe') {
    return { name: entry.name, desc: entry.desc };
  }
  if (entry.item === 'material' && entry.material) {
    return { name: MATERIAL_NAMES[entry.material], desc: MATERIAL_DESC[entry.material] };
  }
  return describeItem(entry.item, entry.relic, entry.seq);
}

/** 把店铺定义变成屋里的那个老板。 */
export function merchantOf(shopId: string, keeper: { x: number; y: number }): Merchant | null {
  const shop = SHOPS[shopId];
  if (!shop || !shop.keeper) return null;
  return {
    x: keeper.x,
    y: keeper.y,
    name: `${shop.keeper} · ${shop.name}`,
    greet: shop.greet,
    thanks: shop.thanks,
    sprite: shop.sprite,
    sex: shop.sex,
    shopId: shop.id,
    accent: shop.accent,
    stock: shop.stock.map((s) => ({ ...s })),
  };
}

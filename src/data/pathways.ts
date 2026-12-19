import type { EnemyDef, EnemyKind, SkillDef, Sequence, RelicId, SkillId } from '../core/types';

/** 占卜家 → 小丑 → 魔术师。序列数字越小，位阶越高。 */
export const SEQUENCE_NAMES: Record<Sequence, string> = {
  9: '占卜家',
  8: '小丑',
  7: '魔术师',
};

export const SEQUENCE_ORDER: Sequence[] = [9, 8, 7];

export function nextSequence(seq: Sequence): Sequence | null {
  if (seq === 9) return 8;
  if (seq === 8) return 7;
  return null;
}

export const SKILLS: SkillDef[] = [
  {
    id: 'sight',
    name: '灵视',
    minSeq: 9,
    cost: 3,
    cooldown: 7,
    targeting: 'self',
    desc: '六回合内烛光扩散，隔墙看见所有活物。',
    flavor: '你看见的不是它们，是它们身上不属于自己的颜色。',
  },
  {
    id: 'divine',
    name: '占卜',
    minSeq: 9,
    cost: 4,
    cooldown: 6,
    targeting: 'self',
    desc: '获得「洞察」三回合：下一击必定命中要害，并躲开一次伤害。',
    flavor: '影子比人先动。你只是提前看见了那一秒。',
  },
  {
    id: 'mask',
    name: '面具',
    minSeq: 8,
    cost: 5,
    cooldown: 8,
    targeting: 'self',
    desc: '五回合内承受的伤害减半，失控下降 8。',
    flavor: '笑着的人不会疼。这是小丑唯一的守则。',
  },
  {
    id: 'finale',
    name: '谢幕',
    minSeq: 8,
    cost: 5,
    cooldown: 5,
    targeting: 'self',
    desc: '对相邻的所有活物造成 9 点伤害，并把他们震开一格。',
    flavor: '鞠躬的时候，手里要有东西。',
  },
  {
    id: 'cards',
    name: '纸牌飞刃',
    minSeq: 7,
    cost: 4,
    cooldown: 2,
    targeting: 'enemy',
    desc: '六格之内，对一名活物造成 10 点伤害。',
    flavor: '红桃 A，切进第三根肋骨。',
  },
  {
    id: 'flame',
    name: '火焰跳跃',
    minSeq: 7,
    cost: 7,
    cooldown: 6,
    targeting: 'tile',
    desc: '跳跃到五格内的空地，落点四周的活物受到 6 点伤害。',
    flavor: '火焰认得你，这才是问题所在。',
  },
];

/**
 * 晋升即转职：每升高一个序列，只在两条路里选一条，选中即锁死。
 * 序列 8 —— 挨打的（面具）还是贴脸的（谢幕）；
 * 序列 7 —— 隔空切人的（纸牌）还是烧场地的（火焰）。
 */
export const PROMOTIONS: Record<8 | 7, SkillId[]> = {
  8: ['mask', 'finale'],
  7: ['cards', 'flame'],
};

/** 开局就会的两个技能。 */
export const STARTING_SKILLS: SkillId[] = ['sight', 'divine'];

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  rat: {
    kind: 'rat',
    name: '灰雾鼠',
    hp: 10,
    atk: 3,
    def: 0,
    aggro: 5,
    behavior: 'melee',
    crazeOnHit: 0,
    traits: { frenzy: false, flee: true, pack: true, slow: false, phasing: false, hearing: 1 },
    habit: '从不单独拼命。一只挨打，一窝都竖起耳朵；同伴倒下，剩下的会四散。',
    desc: '比猫大，比狗小。眼睛上蒙着一层灰。',
  },
  madman: {
    kind: 'madman',
    name: '失控的住户',
    hp: 18,
    atk: 5,
    def: 1,
    aggro: 6,
    behavior: 'melee',
    crazeOnHit: 2,
    traits: { frenzy: true, flee: false, pack: false, slow: false, phasing: false, hearing: 1 },
    habit: '不会退，也不会想。你把它打疼，它只会更用力。',
    desc: '他还记得怎么系领结，也记得怎么咬人。',
  },
  scavenger: {
    kind: 'scavenger',
    name: '拾荒人',
    hp: 16,
    atk: 4,
    def: 1,
    aggro: 5,
    behavior: 'coward',
    crazeOnHit: 1,
    traits: { frenzy: false, flee: true, pack: false, slow: false, phasing: false, hearing: 1.3 },
    habit: '耳朵尖，胆子小。挨两下就抱着袋子跑，跑两步还得扶着墙喘。',
    desc: '背上那只袋子比他的命值钱。',
  },
  whisper: {
    kind: 'whisper',
    name: '雾中低语',
    hp: 14,
    atk: 4,
    def: 0,
    aggro: 8,
    behavior: 'ranged',
    crazeOnHit: 7,
    traits: { frenzy: false, flee: false, pack: false, slow: false, phasing: false, hearing: 0 },
    habit: '不需要看见你，也不需要听见你。它一直在你耳朵里。',
    desc: '你看不清它。它一直很清楚地看见你。',
  },
  beggar: {
    kind: 'beggar',
    name: '变异的乞丐',
    hp: 32,
    atk: 7,
    def: 2,
    aggro: 7,
    behavior: 'melee',
    crazeOnHit: 3,
    traits: { frenzy: true, flee: false, pack: false, slow: true, phasing: false, hearing: 0.7 },
    habit: '动作慢半拍。但被打急了，会彻底变成另一个人。',
    desc: '他的右手比左手多出两根指节，而且还在长。',
  },
  ghost: {
    kind: 'ghost',
    name: '游荡的影子',
    hp: 20,
    atk: 6,
    def: 0,
    aggro: 14,
    behavior: 'ghost',
    crazeOnHit: 9,
    traits: { frenzy: false, flee: false, pack: false, slow: false, phasing: true, hearing: 0 },
    habit: '墙对它只是慢一点的空气。它从来不走门。',
    desc: '它没有脚，也不需要门。墙对它来说只是慢一点的空气。',
  },
  hound: {
    kind: 'hound',
    name: '雾猎犬',
    hp: 22,
    atk: 6,
    def: 1,
    aggro: 7,
    behavior: 'melee',
    crazeOnHit: 3,
    traits: { frenzy: false, flee: false, pack: true, slow: false, phasing: false, hearing: 2 },
    habit: '鼻子比眼睛灵。你还没看见它，它已经蹲在你门口了。',
    desc: '毛是湿的，像刚从雾里捞出来。它不叫，只喘。',
  },
  puppet: {
    kind: 'puppet',
    name: '提线木偶',
    hp: 26,
    atk: 5,
    def: 3,
    aggro: 6,
    behavior: 'ranged',
    crazeOnHit: 5,
    traits: { frenzy: false, flee: false, pack: false, slow: true, phasing: false, hearing: 0.5 },
    habit: '它不走近。线从袖口伸出来，隔着三格也能缠住你的手脚。',
    desc: '关节处露着发黑的木纹。有人还在上面提着线。',
  },
  collector: {
    kind: 'collector',
    name: '收账人',
    hp: 100,
    atk: 10,
    def: 4,
    aggro: 12,
    behavior: 'boss',
    crazeOnHit: 6,
    traits: { frenzy: false, flee: false, pack: false, slow: false, phasing: false, hearing: 1 },
    habit: '从不出门。账会自己走到他面前。',
    desc: '他不是来杀你的。他是来收你欠下的那部分自己。',
  },
  trial_8: {
    kind: 'trial_8',
    name: '心魔 · 旧笑',
    hp: 44,
    atk: 7,
    def: 2,
    aggro: 30,
    behavior: 'melee',
    crazeOnHit: 3,
    traits: { frenzy: true, flee: false, pack: false, slow: false, phasing: false, hearing: 0 },
    habit: '它穿着你还没穿上的那张脸，笑得比你先一步。',
    desc: '魔药在你身体里问了一个问题：你确定要成为它吗？这只东西就是你的犹豫。',
  },
  trial_7: {
    kind: 'trial_7',
    name: '心魔 · 旧我',
    hp: 60,
    atk: 9,
    def: 3,
    aggro: 30,
    behavior: 'melee',
    crazeOnHit: 4,
    traits: { frenzy: true, flee: false, pack: false, slow: false, phasing: false, hearing: 0 },
    habit: '它记得你所有没走的路，并且会替你把它们走一遍。',
    desc: '第二次晋升时，拦住你的不是怪物，是那个还没喝药的自己。',
  },
};

/**
 * 封印物（遗物）。
 * - active：带在身上，用一次才生效，用完要再找机会补回次数
 * - passive：被动生效，放不放进收容盒都一样有效
 * - curse：强力但取不下来，只能去圣堂净化
 */
export interface RelicDef {
  name: string;
  effect: string;
  drawback: string;
  level: string;
  mode: 'active' | 'passive' | 'curse';
  /** 主动封印物的可用次数 */
  charges?: number;
  /** 按一下会发生什么 */
  use?: string;
}

export const RELICS: Record<RelicId, RelicDef> = {
  pen: {
    name: '0-08 阿勒苏霍德之笔',
    effect: '写下的事会成真：对最近的活物造成 7 点无视护甲的伤害。',
    drawback: '每写一次，笔记住你一个名字（失控 +4）。',
    use: '在纸上写下伤口',
    level: '0 级封印物',
    mode: 'active',
    charges: 3,
  },
  mirror: {
    name: '魔镜阿罗德斯',
    effect: '烛光照得更远：视野 +1，并指出活物的位置。',
    drawback: '每八回合，你听见它复述一句你不想听的话：失控 +2。',
    level: '1 级封印物',
    mode: 'passive',
  },
  doll: {
    name: '2-049 安提哥努斯木偶',
    effect: '贴身的活物动作变钝：相邻敌人攻击 -2。',
    drawback: '拿起它的瞬间，失控 +10。',
    level: '2 级封印物',
    mode: 'passive',
  },
  hair: {
    name: '3-0611 安静发丝',
    effect: '敌人更晚发现你：仇恨范围 -2。',
    drawback: '灵性上限 -4，你总是差一点点。',
    level: '3 级封印物',
    mode: 'passive',
  },
  lamp: {
    name: '0-35 永燃的灯',
    effect: '拧开灯罩：烛火 +30，失控 -6。',
    drawback: '灯光会引来雾里的东西——用完这一层的声音传得更远。',
    use: '拧开灯罩',
    level: '0 级封印物',
    mode: 'active',
    charges: 2,
  },
  key: {
    name: '旧宅的黄铜钥匙',
    effect: '握住它：获得 8 回合灵视，灵性 +6。',
    drawback: '它记得每一个用过它的门，也记得你。',
    use: '握住钥匙',
    level: '3 级封印物',
    mode: 'active',
    charges: 2,
  },
  ring: {
    name: '无名婚戒（受诅咒）',
    effect: '戴在手上，攻击 +2，伤口不容易合上——但这是它的意思。',
    drawback: '每回合失控 +1，戴上就取不下来，只有圣堂能净化。',
    level: '1 级封印物',
    mode: 'curse',
  },
};

export const RELIC_FLOOR: Record<number, RelicId> = {
  1: 'mirror',
  2: 'doll',
  3: 'pen',
};

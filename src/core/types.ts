import type { Rng } from './rng';
import type { Effects } from './effects';

export type Vec = { x: number; y: number };

/**
 * 地块种类。地牢只有墙/地/门/梯；
 * 生活区多出街面、房屋立面，屋内多出柜台与货架——它们都是实心的。
 */
export type TileKind = 'wall' | 'floor' | 'door' | 'stairs' | 'street' | 'facade' | 'counter' | 'shelf';

export interface Tile {
  kind: TileKind;
  /** 0..3 的确定性噪点种子，用于地块纹理变化 */
  shade: number;
  /** 生活区的店门：这一格通向哪家店 */
  shop?: string;
  /** 屋内的出口门：踩上去回到街上 */
  exit?: boolean;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MapGrid {
  w: number;
  h: number;
  tiles: Tile[];
  rooms: Rect[];
}

export type Sequence = 9 | 8 | 7;

/** 开局身份：同一个起点，四种活法。 */
export type BackgroundId = 'seer' | 'corpse' | 'lawyer' | 'thief';

/** 晋升走向：每条都对应一套技能、一把专武和一次心魔考核。 */
export type BranchId = 'mask' | 'finale' | 'cards' | 'flame';

export type SkillId = 'sight' | 'divine' | 'mask' | 'finale' | 'cards' | 'flame';

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 需要达到的序列（数字越小位阶越高） */
  minSeq: Sequence;
  cost: number;
  cooldown: number;
  targeting: 'self' | 'enemy' | 'tile';
  desc: string;
  flavor: string;
}

export type StatusKind = 'bleed' | 'poison' | 'insight' | 'mask' | 'sight' | 'watched';

export interface Status {
  kind: StatusKind;
  turns: number;
  power: number;
  /** 异常状态的明确来源；没有来源的序列 9 不会被凭空注视。 */
  source?: string;
}

export type EnemyKind =
  | 'rat'
  | 'madman'
  | 'scavenger'
  | 'whisper'
  | 'beggar'
  | 'ghost'
  | 'hound'
  | 'puppet'
  | 'collector'
  /** 晋升考核里从你身体里走出来的东西 */
  | 'trial_8'
  | 'trial_7';

export type EnemyBehavior = 'melee' | 'ranged' | 'coward' | 'ghost' | 'boss';

/**
 * 每一个种族自己的脾气。不许全员一个模板：
 * 老鼠成群、住户发疯、拾荒人怕死、乞丐迟钝、影子穿墙。
 */
export interface EnemyTraits {
  /** 残血会狂暴（只有这类才会红眼） */
  frenzy: boolean;
  /** 残血会逃跑 */
  flee: boolean;
  /** 同族联动：一只被打，附近的同类会一起起疑 */
  pack: boolean;
  /** 迟钝：隔一回合才行动一次 */
  slow: boolean;
  /** 无视墙壁（影子） */
  phasing: boolean;
  /** 听觉倍率，0 表示根本不用耳朵 */
  hearing: number;
}

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  hp: number;
  atk: number;
  def: number;
  aggro: number;
  behavior: EnemyBehavior;
  /** 命中时追加的失控值 */
  crazeOnHit: number;
  traits: EnemyTraits;
  /** 这个种族的行事方式，给玩家看的一句话 */
  habit: string;
  desc: string;
}

/**
 * 敌人的感知状态：
 * 睡眠 → 游荡 → 怀疑（听到了什么，但不确认） → 追击 → 逃跑。
 * 「怀疑」是最关键的一态：它只知道那一带有人，不敢确定，这时挨打就是被偷袭。
 */
export type EnemyState = 'sleeping' | 'wandering' | 'suspicious' | 'hunting' | 'fleeing';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  state: EnemyState;
  /** 追击时连续几回合没看见玩家 */
  lostTurns: number;
  /** 怀疑还剩几回合，归零就放弃 */
  suspicionTurns: number;
  /** 最后一次听到 / 看到玩家的位置（怀疑时朝那边查） */
  /** 起疑时站在哪：它只在这附近张望，不会追出房间 */
  anchor?: Vec;
  heard: Vec | null;
  /** 是否已经狂暴（只有 traits.frenzy 的种族会触发） */
  enraged: boolean;
  /** 刚发现玩家的那一回合只转头、不动手，把先手让给你 */
  react: number;
  /** 迟钝种族的行动节拍 */
  slowTick: boolean;
  cooldown: number;
  statuses: Status[];
  /** Boss 蓄力：turns 归零时结算 */
  charge: { turns: number; kind: 'sweep' | 'summon' } | null;
  phase: number;
  /** 已经连续逃跑几回合（拾荒人）：跑久了要喘气，否则玩家永远差一格 */
  fleeTurns: number;
  /** 逃跑的台词只播一次，免得来回拉锯时刷屏 */
  fleeLogged: boolean;
}

export type ItemKind =
  | 'heal'
  | 'sedative'
  | 'candle'
  | 'gold'
  | 'relic'
  | 'potion'
  | 'weapon'
  | 'armor'
  | 'ring'
  | 'material'
  | 'lore'
  | 'whetstone'
  | 'ward'
  | 'vigor'
  | 'clarity';

/**
 * 魔药材料。前六种能在街上买到；
 * 泪珠与星尘只从首领、秘藏箱和密修会流出，是晋升的真正门槛。
 */
export type MaterialId = 'moon' | 'ash' | 'blood' | 'salt' | 'herb' | 'ink' | 'tear' | 'stardust';

export type WeaponId =
  | 'fists'
  | 'dagger'
  | 'rapier'
  | 'cane'
  | 'spear'
  | 'cleaver'
  | 'revolver'
  | 'bell'
  | 'whisper_blade'
  | 'sun_spear'
  | 'storm_revolver'
  /** 以下四把是晋升专武，拿到就走上了对应分支 */
  | 'mask_rapier'
  | 'finale_scythe'
  | 'card_fan'
  | 'flame_staff';

export type ArmorId = 'clothes' | 'coat' | 'leather' | 'vestment' | 'mirror_coat';

export type RingId = 'iron' | 'coral' | 'ember';

export type TrapKind = 'spike' | 'snare' | 'gas';

/** 一层的「预感」：不只是台词，真的会改这一层生成的东西。 */
export type FloorFeeling = 'quiet' | 'traps' | 'loot' | 'dark' | 'elite';

/** 地板上的陷阱：踩中才触发，走近能被看出来 */
export interface Trap {
  x: number;
  y: number;
  kind: TrapKind;
  armed: boolean;
  /** 玩家是否已经注意到它（走近或灵视） */
  revealed: boolean;
}

/** 可以翻找的骸骨堆 */
export interface Bones {
  x: number;
  y: number;
  looted: boolean;
}

/** 背包里可堆叠的消耗品。 */
export interface InventoryStack {
  kind: ItemKind;
  amount: number;
  /** 魔药对应的目标序列（仅 potion 有） */
  seq?: Sequence;
  /** 材料种类（仅 material 有） */
  material?: MaterialId;
}

export type RelicId = 'pen' | 'mirror' | 'doll' | 'hair' | 'lamp' | 'key' | 'ring';

export type LoreId =
  | 'watch_order'
  | 'cellar_ledger'
  | 'mourner_letter'
  | 'mural_rubbing'
  | 'bell_keeper'
  | 'confession'
  | 'fourth_epoch'
  | 'collector_page'
  | 'blank_receipt';

/** 商店条目：可买的物品、可换的装备，或一项服务（如活物情报）。 */
export type ShopEntry =
  | {
      kind: 'item';
      item: ItemKind;
      relic?: RelicId;
      seq?: Sequence;
      material?: MaterialId;
      price: number;
      name: string;
      desc: string;
    }
  | { kind: 'weapon'; weapon: WeaponId; price: number; name: string; desc: string }
  | { kind: 'armor'; armor: ArmorId; price: number; name: string; desc: string }
  | { kind: 'ring'; ring: RingId; price: number; name: string; desc: string }
  /** 魔药图纸：买下后才会在配方页出现完整配比 */
  | { kind: 'recipe'; recipe: string; price: number; name: string; desc: string }
  | { kind: 'service'; service: ServiceId; price: number; name: string; desc: string };

/** 商人提供的服务：买情报、在圣堂净化失控、求一次庇佑。 */
export type ServiceId = 'reveal' | 'cleanse' | 'bless' | 'purify' | 'pawn' | 'news' | 'travel';

export interface Merchant {
  x: number;
  y: number;
  /** 生活区里的摊主各有名字，地牢里遇到的就是「神秘商人」 */
  name?: string;
  greet?: string;
  /** 买完东西之后的一句话，让交易有来回 */
  thanks?: string;
  /** 立绘用的像素精灵 id */
  sprite?: string;
  /** 看得出来是男是女，别让所有人共用一张脸 */
  sex?: 'male' | 'female' | 'unknown';
  /** 店铺 id 与招牌颜色，用于门头与货架标题 */
  shopId?: string;
  accent?: string;
  stock: ShopEntry[];
}

export interface GroundItem {
  id: number;
  kind: ItemKind;
  x: number;
  y: number;
  amount: number;
  relic?: RelicId;
  /** 主动封印物掉在地上也保留剩余次数。 */
  charges?: number;
  /** 魔药对应的目标序列 */
  seq?: Sequence;
  weapon?: WeaponId;
  armor?: ArmorId;
  ring?: RingId;
  /** 地面装备保留强化等级，丢弃不会洗掉成长。 */
  level?: number;
  material?: MaterialId;
  lore?: LoreId;
}

export interface Player {
  x: number;
  y: number;
  /** 开局选的身份，决定初始属性与被动 */
  background: BackgroundId;
  hp: number;
  maxHp: number;
  spirit: number;
  maxSpirit: number;
  craze: number;
  candle: number;
  gold: number;
  seq: Sequence;
  digestion: number;
  atk: number;
  def: number;
  weapon: WeaponId;
  armor: ArmorId;
  /** 已拥有的武器/护甲，可在装备面板切换；空手与便服不占背包格。 */
  weapons: WeaponId[];
  armors: ArmorId[];
  /** 每件装备独立强化，0 为未强化，上限 3。 */
  weaponLevels: Partial<Record<WeaponId, number>>;
  armorLevels: Partial<Record<ArmorId, number>>;
  /** 两个普通戒指槽，与诅咒封印物分开计算。 */
  rings: [RingId | null, RingId | null];
  ringInventory: RingId[];
  statuses: Status[];
  /** 带在身上、可以主动使用的封印物 */
  relics: RelicId[];
  /** 收容盒：被动封印物放进来也照样生效，主动的不行 */
  relicBox: RelicId[];
  /** 主动封印物的剩余次数 */
  relicCharges: Partial<Record<RelicId, number>>;
  potion: Sequence | null;
  /** 盲配或失败熬出来的药不纯：喝下去要付额外代价 */
  potionFlawed: boolean;
  /** 已掌握的技能（晋升时二选一，选完才加进来） */
  skills: SkillId[];
  /** 刚晋升、还没选路线时的目标序列；选完置空 */
  pendingChoice: Sequence | null;
  /** 已经定下的走向：假面 / 终幕 / 纸牌 / 火焰 */
  branch: BranchId | null;
  /** 本局走过的全部走向，用来在面板里讲清你成了什么 */
  branches: BranchId[];
  /** 已经知道的魔药图纸；没有图纸只能盲配 */
  recipes: string[];
  /** 盲配失败后的半疯状态：不再是完整的非凡者 */
  monster: boolean;
  cooldowns: Partial<Record<SkillId, number>>;
  /** 已经使用过的复活机会（本局没有复活，只用于文本） */
  hasPotion: boolean;
  /** 背包：可堆叠的消耗品与未饮下的魔药 */
  inventory: InventoryStack[];
  /** 已经读懂并收进文献夹的档案 */
  lore: LoreId[];
}

export type LogTone = 'plain' | 'good' | 'bad' | 'whisper' | 'system' | 'warn';

export interface LogEntry {
  text: string;
  tone: LogTone;
}

export type Phase = 'playing' | 'dead' | 'won';

export interface GameState {
  rng: Rng;
  floor: number;
  maxFloor: number;
  /** 生活区当前进的是哪家店；null 表示站在街上（或在地牢里） */
  shopId: string | null;
  /** 从店里出来时回到街上的哪一格 */
  hubReturn: Vec | null;
  /** 这一层的入口格：第一层站在这里可以原路回生活区 */
  entrance: Vec;
  /** 这一层进场时的预感；生活区没有 */
  feeling: FloorFeeling | null;
  map: MapGrid;
  player: Player;
  enemies: Enemy[];
  items: GroundItem[];
  merchants: Merchant[];
  traps: Trap[];
  bones: Bones[];
  visible: Uint8Array;
  seen: Uint8Array;
  log: LogEntry[];
  turn: number;
  phase: Phase;
  deathCause: string;
  bossDead: boolean;
  /** 收账人入场演出是否已经放过 */
  bossIntro: boolean;
  /** 进入新楼层后尚未看过的开场文本 */
  pendingFloorIntro: boolean;
  /** 刚捡到、等待展开阅读的文献 */
  pendingLore: LoreId | null;
  /** 诡秘事件独立随机流，不消耗敌人的 AI / 伤害随机数 */
  omenRng: Rng;
  /** 距离下一次可能遭遇异象的回合数 */
  omenCooldown: number;
  /** 玩家这一回合弄出的动静，敌人靠它起疑；回合结束清空 */
  noise: { x: number; y: number; radius: number } | null;
  /** 晋升仪式：喝下药之后、心魔倒下之前，序列尚未真正改变 */
  promotion: PromotionTrial | null;
  /** 瞬时表现特效（不影响逻辑与确定性） */
  effects: Effects;
}

/** 正在进行的晋升考核。trialId 是那只心魔，杀掉它才算晋升完成。 */
export interface PromotionTrial {
  seq: 8 | 7;
  trialId: number;
  /** 已过去的回合，用于面板上的压迫感 */
  turns: number;
}

export interface TargetPreview {
  skill: SkillId;
  cells: Vec[];
  enemies: number[];
}

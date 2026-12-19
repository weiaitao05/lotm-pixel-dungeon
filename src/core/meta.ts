import type { EnemyKind } from './types';

/**
 * 生活区的长期记录：升级、图鉴、战绩。
 * 只存浏览器本地，和本局状态无关——死了也还在。
 */
export interface MetaState {
  /** 已经买下的屋子升级 */
  upgrades: string[];
  /** 每种活物累计击杀 */
  kills: Partial<Record<EnemyKind, number>>;
  runs: number;
  bestFloor: number;
  totalKills: number;
}

export interface HubUpgrade {
  id: string;
  name: string;
  price: number;
  desc: string;
  /** 买下之后立刻能看到的效果；纯记录类写空 */
  effect: string;
}

const KEY = 'lotm-meta-v1';

function store(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function empty(): MetaState {
  return { upgrades: [], kills: {}, runs: 0, bestFloor: 0, totalKills: 0 };
}

export function loadMeta(): MetaState {
  const s = store();
  if (!s) return empty();
  try {
    const raw = s.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw) as Partial<MetaState>;
    return {
      upgrades: Array.isArray(parsed.upgrades) ? parsed.upgrades : [],
      kills: parsed.kills ?? {},
      runs: parsed.runs ?? 0,
      bestFloor: parsed.bestFloor ?? 0,
      totalKills: parsed.totalKills ?? 0,
    };
  } catch {
    return empty();
  }
}

export function saveMeta(m: MetaState): void {
  store()?.setItem(KEY, JSON.stringify(m));
}

export function hasUpgrade(id: string): boolean {
  return loadMeta().upgrades.includes(id);
}

export function buyUpgrade(id: string): boolean {
  const m = loadMeta();
  if (m.upgrades.includes(id)) return false;
  m.upgrades.push(id);
  saveMeta(m);
  return true;
}

export function recordKill(kind: EnemyKind): void {
  const m = loadMeta();
  m.kills[kind] = (m.kills[kind] ?? 0) + 1;
  m.totalKills += 1;
  saveMeta(m);
}

export function recordRunEnd(floor: number): void {
  const m = loadMeta();
  m.runs += 1;
  m.bestFloor = Math.max(m.bestFloor, floor);
  saveMeta(m);
}

/**
 * 生活区能添置的东西。
 * 原则是「横向」而不是「更强」：多给方便和记录，不直接塞数值。
 */
export const HUB_UPGRADES: HubUpgrade[] = [
  {
    id: 'bed',
    name: '换一张更软的床',
    price: 60,
    desc: '床垫里塞了新干的稻草，睡一觉从 £12 降到 £6。',
    effect: '休息半价',
  },
  {
    id: 'case',
    name: '备用手提箱',
    price: 70,
    desc: '出门前能多塞一瓶止血剂和一截白烛。',
    effect: '每次出发多带补给（下一局生效）',
  },
  {
    id: 'desk',
    name: '书桌与图鉴',
    price: 80,
    desc: '把这阵子见过的活物一只只记下来，写清它们的脾气。',
    effect: '解锁图鉴：查看每种活物的习性与击杀数',
  },
  {
    id: 'shelf',
    name: '战利品架',
    price: 50,
    desc: '一排空玻璃罐。每回来一件东西，你就知道这一趟没白下。',
    effect: '记录最深层与总击杀',
  },
];

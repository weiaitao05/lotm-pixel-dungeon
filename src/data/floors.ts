import type { EnemyKind, FloorFeeling } from '../core/types';

export interface SpawnGroup {
  kind: EnemyKind;
  count: number;
}

export const FLOOR_SPAWNS: Record<number, SpawnGroup[]> = {
  1: [
    { kind: 'rat', count: 4 },
    { kind: 'madman', count: 2 },
    { kind: 'scavenger', count: 2 },
  ],
  2: [
    { kind: 'rat', count: 2 },
    { kind: 'madman', count: 2 },
    { kind: 'scavenger', count: 2 },
    { kind: 'whisper', count: 2 },
    { kind: 'beggar', count: 2 },
    { kind: 'hound', count: 2 },
    { kind: 'puppet', count: 1 },
  ],
  3: [
    { kind: 'madman', count: 2 },
    { kind: 'whisper', count: 2 },
    { kind: 'beggar', count: 2 },
    { kind: 'hound', count: 2 },
    { kind: 'puppet', count: 2 },
  ],
};

export const FLOOR_HP_SCALE: Record<number, number> = { 1: 1, 2: 1.15, 3: 1.3 };

/** 进场时的预感。前四个真的会改生成内容，quiet 会让这一层少两只活物。 */
export const FEELINGS: Record<FloorFeeling, { label: string; line: string }> = {
  quiet: {
    label: '过分安静',
    line: '这一层安静得不对。活物比平时少，连风都停在原地。',
  },
  traps: {
    label: '地板发虚',
    line: '每踩一步，地板都像在等你多踩一寸。',
  },
  loot: {
    label: '有人来过',
    line: '有人在你之前翻过这里。东西多，说明他也可能还在这层。',
  },
  dark: {
    label: '光不够用',
    line: '烛火被什么东西压着，只肯照亮脚边的一圈。',
  },
  elite: {
    label: '东西很壮',
    line: '这一层的活物个头偏大，皮也厚。它们像是吃过什么不该吃的。',
  },
};

export const FLOOR_NAMES: Record<number, string> = {
  0: '贝克兰德 · 旧城街区',
  1: '贝克兰德 · 废弃酒窖',
  2: '贝克兰德 · 地下墓穴',
  3: '贝克兰德 · 第四纪旧城',
};

export const FLOOR_INTRO: Record<number, string> = {
  0: '街灯刚点上。石板缝里还留着白天的雨，铺子的招牌在风里轻轻撞墙。街心石阶下面，是值夜者封了八十年的旧案。',
  1: '这里是灰环互助会藏过封印物的酒窖。昨夜，失踪者的名字出现在一本地下账本上——下一页写着你的名字。',
  2: '酒窖下面连着无名公墓。灰环会把被污染的人和物一起葬在这里，再凿掉名字；石阶在无人注视时会改变方向。',
  3: '公墓之下不是更深的墓穴，而是第四纪的旧城。收账人守着那本账，也守着所有被地上世界忘掉的人。',
};

import './style.css';
import type { ArmorId, BackgroundId, EnemyKind, GameState, ItemKind, LoreId, MaterialId, RelicId, RingId, ShopEntry, SkillId, Vec, WeaponId } from './core/types';
import {
  ascend,
  availableSkills,
  buyFromMerchant,
  canAscend,
  canDescend,
  canCraft,
  choosePath,
  craft,
  createGame,
  descend,
  doorNear,
  drinkPotion,
  enterShop,
  equipArmor,
  dropInventoryItem,
  dropPotion,
  dropWeapon,
  dropArmor,
  dropRelic,
  dropRing,
  unequipWeapon,
  unequipArmor,
  unequipRing,
  equipRing,
  equipWeapon,
  leaveShop,
  merchantNear,
  materialCount,
  movePlayer,
  promotionOptions,
  relicCharges,
  restAtHome,
  restCost,
  searchArea,
  stashRelic,
  takeRelic,
  useRelic,
  buyHubUpgrade,
  blindBrew,
  hasRecipe,
  shopPrice,
  skillTargets,
  useItem,
  useSkill,
  waitTurn,
} from './core/game';
import { isWalkable } from './core/dungeon';
import { WEAPONS, ARMORS, RINGS, weaponDamage, weaponLevel, armorDefense, armorLevel, gearName } from './data/gear';
import { MATERIAL_DESC, MATERIAL_NAMES, RECIPES } from './data/recipes';
import { RELICS, SEQUENCE_NAMES, SKILLS } from './data/pathways';
import { BACKGROUNDS } from './data/backgrounds';
import { BRANCHES, PROMOTION_REQUIREMENT } from './data/promotion';
import { HUB_UPGRADES, loadMeta, recordRunEnd } from './core/meta';
import { ENEMIES } from './data/pathways';
import { FLOOR_INTRO, FLOOR_NAMES, FEELINGS } from './data/floors';
import { POTION_NAMES, describeItem } from './data/items';
import { MERCHANT_GREET, SHOPS, describeShopEntry } from './data/shop';
import { LORE } from './data/lore';
import { Renderer } from './render/renderer';
import { ITEM_ICON, iconUrl } from './render/icons';
import type { IconId } from './render/icons';
import { spriteUrl } from './render/sprites';

/** 每件封印物都有自己的图标，别让背包里一排一模一样的印章 */
const RELIC_ICON: Record<RelicId, IconId> = {
  pen: 'relic_pen',
  mirror: 'relic_mirror',
  doll: 'relic_doll',
  hair: 'relic_hair',
  lamp: 'relic_lamp',
  key: 'relic_key',
  ring: 'relic_ring',
};
import {
  CONTROLS,
  DEATH_BY_CRAZE,
  DEATH_BY_HP,
  INTRO_LINES,
  SUBTITLE,
  TITLE,
  WIN_LINES,
} from './data/text';

const root = document.querySelector<HTMLDivElement>('#app');
if (!root) throw new Error('#app not found');

root.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <div class="floor">
        <span id="floor-name">第 1 层</span>
        <span class="floor-sub" id="floor-sub">贝克兰德 · 废弃酒窖</span>
      </div>
      <div class="bars">
        <div class="bar" data-kind="hp">
          <span class="bar-label">生命</span>
          <div class="track"><i id="hp-fill"></i></div>
          <span class="bar-num" id="hp-text">42</span>
        </div>
        <div class="bar" data-kind="spirit">
          <span class="bar-label">灵性</span>
          <div class="track"><i id="spirit-fill"></i></div>
          <span class="bar-num" id="spirit-text">24</span>
        </div>
        <div class="bar" data-kind="craze">
          <span class="bar-label">失控</span>
          <div class="track"><i id="craze-fill"></i></div>
          <span class="bar-num" id="craze-text">0</span>
        </div>
        <div class="bar" data-kind="candle">
          <span class="bar-label">白烛</span>
          <div class="track"><i id="candle-fill"></i></div>
          <span class="bar-num" id="candle-text">100</span>
        </div>
      </div>
      <div class="right-hud">
        <div class="seq"><span id="seq-name">序列 9 · 占卜家</span></div>
        <div class="digest"><span>扮演</span><div class="track thin"><i id="digest-fill"></i></div><span id="digest-text">0%</span></div>
        <div class="gold">£ <span id="gold">0</span></div>
        <div class="zoom">
          <button id="zoom-out" title="缩小画面（滚轮向下）">−</button>
          <span id="zoom-label">100%</span>
          <button id="zoom-in" title="放大画面（滚轮向上）">＋</button>
        </div>
      </div>
    </header>

    <main class="stage">
      <canvas id="game"></canvas>
      <canvas id="minimap"></canvas>
      <div class="grain"></div>
      <div class="vision low"></div>
      <div class="vision corrupt"></div>
      <div class="vision watched"></div>
    </main>

    <section class="statusrow" id="statuses"></section>

    <section class="invbar" id="invbar"></section>

    <section class="dock">
      <div class="skills" id="skills"></div>
      <div class="log" id="log"></div>
    </section>

    <div class="modal" id="modal" hidden>
      <div class="modal-card" id="modal-card"></div>
    </div>
  </div>
`;

function $<T extends HTMLElement>(sel: string): T {
  const el = document.querySelector<T>(sel);
  if (!el) throw new Error(`${sel} not found`);
  return el;
}

const canvas = $<HTMLCanvasElement>('#game');
const renderer = new Renderer(canvas);

let state: GameState | null = null;

function fitCanvas(): void {
  const stage = canvas.parentElement;
  if (!stage) return;
  // canvas 绝对定位在 stage 内，尺寸变化不会反过来撑开 stage，这里取的就是稳定值。
  const w = Math.floor(stage.clientWidth - 24);
  const h = Math.floor(stage.clientHeight - 24);
  if (w <= 0 || h <= 0) return;
  const aspect = w / h;
  // 缩放只改"看得见多少格"：格子少则每格视觉更大，格子多则视野更广。
  const baseRows = aspect < 1.0 ? 19 : 15;
  const baseCols = Math.min(31, Math.round(baseRows * aspect));
  let cols = Math.max(10, Math.min(34, Math.round(baseCols / mapZoom)));
  let rows = Math.max(7, Math.min(22, Math.round(baseRows / mapZoom)));
  // 店里一屋铺满；街区不再整张缩小，改用跟随镜头，才能看清行人和门脸。
  if (state && state.floor === 0 && state.shopId !== null) {
    cols = state.map.w;
    rows = state.map.h;
  } else if (state && state.floor === 0) {
    cols = Math.min(cols, state.map.w);
    rows = Math.min(rows, state.map.h);
  }
  renderer.setViewport(cols, rows);
  const scale = Math.min(w / canvas.width, h / canvas.height);
  const nextW = `${Math.max(180, Math.round(canvas.width * scale))}px`;
  const nextH = `${Math.max(118, Math.round(canvas.height * scale))}px`;
  if (canvas.style.width !== nextW) canvas.style.width = nextW;
  if (canvas.style.height !== nextH) canvas.style.height = nextH;
}

// 只在 stage 的真实尺寸变化时才重算，堵住 ResizeObserver 的自触发回路。
let stageW = -1;
let stageH = -1;
const stageEl = canvas.parentElement;
if (stageEl) {
  new ResizeObserver(() => {
    if (stageEl.clientWidth === stageW && stageEl.clientHeight === stageH) return;
    stageW = stageEl.clientWidth;
    stageH = stageEl.clientHeight;
    fitCanvas();
  }).observe(stageEl);
}
window.addEventListener('resize', fitCanvas);

// ---------- 地图缩放 ----------
// 只缩放游戏画面本身（可见格数），HUD、技能卡、日志一律不动。
const ZOOM_MIN = 0.8;
const ZOOM_MAX = 2;
const ZOOM_STEP = 0.15;
const ZOOM_KEY = 'lotm-map-zoom';

function clampZoom(v: number): number {
  return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(v * 100) / 100));
}

const storedZoom = Number(localStorage.getItem(ZOOM_KEY));
let mapZoom = Number.isFinite(storedZoom) && storedZoom > 0 ? clampZoom(storedZoom) : 1;

function syncZoomLabel(): void {
  const label = document.querySelector('#zoom-label');
  if (label) label.textContent = `${Math.round(mapZoom * 100)}%`;
}

function setMapZoom(v: number): void {
  const next = clampZoom(v);
  if (next === mapZoom) return;
  mapZoom = next;
  localStorage.setItem(ZOOM_KEY, String(mapZoom));
  syncZoomLabel();
  fitCanvas();
}

// 鼠标滚轮直接缩放画面，不需要按 Ctrl
stageEl?.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    setMapZoom(mapZoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
  },
  { passive: false },
);

syncZoomLabel();
fitCanvas();

let targeting: SkillId | null = null;
let hover: Vec | null = null;
let lastLogLen = 0;

const modal = $<HTMLDivElement>('#modal');
const modalCard = $<HTMLDivElement>('#modal-card');

interface StatusMeta {
  label: string;
  icon: IconId;
  tone: 'good' | 'bad';
  desc: string;
}

const STATUS_META: Record<string, StatusMeta> = {
  bleed: { label: '失血', icon: 'bleed', tone: 'bad', desc: '每走一步都在掉血，直到血自己止住。' },
  poison: { label: '中毒', icon: 'poison', tone: 'bad', desc: '甜腻的东西还在血管里走，会持续掉血。' },
  insight: { label: '洞察', icon: 'insight', tone: 'good', desc: '下一次出手必定扎进要害，伤害翻倍。' },
  mask: { label: '面具', icon: 'mask', tone: 'good', desc: '疼痛被隔在一层表情后面，受到的伤害减半。' },
  sight: { label: '灵视', icon: 'sight', tone: 'good', desc: '看得见墙后面的活物，也看得见脚下的陷阱。' },
  watched: { label: '被注视', icon: 'insight', tone: 'bad', desc: '由明确来源建立的联系：持续消耗灵性与失控，并向附近活物暴露位置。' },
};

/** 状态出现/消失时在地图上方打一张牌子，进入退出都看得见。 */
function statusBanner(kind: string, on: boolean): void {
  const meta = STATUS_META[kind];
  const stage = document.querySelector('.stage');
  if (!meta || !stage) return;
  const el = document.createElement('div');
  el.className = `status-banner ${meta.tone}`;
  el.innerHTML = `<img src="${iconUrl(meta.icon)}" alt="" draggable="false"><span>${meta.label} ${on ? '生效' : '结束'}</span>`;
  el.style.top = `${12 + stage.querySelectorAll('.status-banner').length * 30}px`;
  stage.appendChild(el);
  window.setTimeout(() => el.remove(), 1150);
}

let prevStatus = new Set<string>();

function diffStatuses(next: Set<string>): void {
  for (const k of next) {
    if (!prevStatus.has(k)) statusBanner(k, true);
  }
  for (const k of prevStatus) {
    if (!next.has(k)) statusBanner(k, false);
  }
  prevStatus = next;
}

/** 楼层在人话里的叫法：0 层不是层，是家。 */
function floorLabel(floor: number): string {
  return floor === 0 ? '生活区' : `第 ${floor} 层`;
}

function pct(v: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, (v / max) * 100));
}

const lastBars: Record<string, number> = {};

function setBar(id: string, value: number, max: number): void {
  $(`#${id}-fill`).style.width = `${pct(value, max)}%`;
  // 数值变了就让这条槽闪一下，不用盯着数字也知道自己掉血了
  if (lastBars[id] !== undefined && lastBars[id] !== value) {
    const bar = document.querySelector<HTMLElement>(`.bar[data-kind="${id}"]`);
    if (bar) {
      bar.classList.remove('bump');
      void bar.offsetWidth;
      bar.classList.add('bump');
      window.setTimeout(() => bar.classList.remove('bump'), 420);
    }
  }
  lastBars[id] = value;
}

function updateHud(): void {
  if (!state) return;
  const p = state.player;
  const shop = state.floor === 0 && state.shopId ? SHOPS[state.shopId] : null;
  $('#floor-name').textContent = shop ? shop.name : floorLabel(state.floor);
  const feelTag = state.feeling ? ` · ${FEELINGS[state.feeling].label}` : '';
  $('#floor-sub').textContent = shop
    ? `生活区 · 屋里${shop.keeper ? ` · ${shop.keeper}` : ''}`
    : `${FLOOR_NAMES[state.floor] ?? ''}${feelTag}`;
  setBar('hp', p.hp, p.maxHp);
  setBar('spirit', p.spirit, p.maxSpirit);
  setBar('craze', p.craze, 100);
  setBar('candle', p.candle, 100);
  setBar('digest', p.digestion, 100);
  $('#hp-text').textContent = `${Math.max(0, p.hp)}/${p.maxHp}`;
  $('#spirit-text').textContent = `${p.spirit}/${p.maxSpirit}`;
  $('#craze-text').textContent = `${p.craze}`;
  $('#candle-text').textContent = `${p.candle}`;
  $('#digest-text').textContent = `${p.digestion}%`;
  $('#gold').textContent = `${p.gold}`;
  $('#seq-name').textContent = `序列 ${p.seq} · ${SEQUENCE_NAMES[p.seq]}`;

  // 濒死与失控直接糊在视线上：不用看数字也知道自己快不行了
  const stage = document.querySelector('.stage');
  if (stage) {
    stage.classList.toggle('lowhp', p.hp > 0 && p.hp / p.maxHp <= 0.3);
    stage.classList.toggle('corrupt', p.craze >= 60);
    stage.classList.toggle('insane', p.craze >= 100);
    stage.classList.toggle('watched', p.statuses.some((s) => s.kind === 'watched'));
  }

  const statusEl = $('#statuses');
  statusEl.innerHTML = '';
  const chips: string[] = [];
  const active = new Set<string>();
  for (const s of p.statuses) {
    const meta = STATUS_META[s.kind];
    if (!meta) continue;
    active.add(s.kind);
    const soon = s.turns <= 1 ? ' soon' : '';
    chips.push(
      `<span class="chip ${meta.tone}${soon}" title="${s.source ? `来源：${s.source}。` : ''}${meta.desc}">` +
        `<img class="chip-icon" src="${iconUrl(meta.icon)}" alt="" draggable="false">` +
        `<span class="chip-name">${meta.label}</span><b>${s.turns}</b></span>`,
    );
  }
  diffStatuses(active);
  const relicTotal = p.relics.length + p.relicBox.length;
  if (relicTotal > 0) chips.push(`<span class="chip relic">封印物 × ${relicTotal}</span>`);
  if (p.potion !== null) chips.push(`<span class="chip potion">持有 ${POTION_NAMES[p.potion]}</span>`);
  // 晋升考核压在头上时，先把"还没结束"说清楚
  if (state.promotion) {
    const trial = state.promotion.seq === 8 ? '心魔 · 旧笑' : '心魔 · 旧我';
    chips.push(`<span class="chip danger">晋升考核：${trial}（第 ${state.promotion.turns} 回合）</span>`);
  }
  if (p.branch) chips.push(`<span class="chip relic">走向 · ${BRANCHES[p.branch].title}</span>`);
  if (p.monster) chips.push(`<span class="chip danger">半疯者 · 无法使用技能</span>`);
  if (p.candle <= 15) chips.push(`<span class="chip danger">烛火将尽</span>`);
  if (p.craze >= 100) {
    chips.push(`<span class="chip danger">正在失控 · 每回合掉血</span>`);
  } else if (p.craze >= 60) {
    chips.push(`<span class="chip danger">听见低语</span>`);
  }
  if (p.hp > 0 && p.hp / p.maxHp <= 0.3) chips.push(`<span class="chip danger">重伤</span>`);
  if (merchantNear(state)) chips.push(`<span class="chip shop">商人：按 F 交易</span>`);
  if (state.floor === 0) {
    const door = doorNear(state);
    if (door?.shopId) {
      const d = SHOPS[door.shopId];
      chips.push(`<span class="chip shop">按 E 进「${d?.name ?? '店'}」</span>`);
    } else if (door?.exit) {
      chips.push(`<span class="chip">按 E 出门</span>`);
    } else if (state.shopId === null) {
      chips.push(`<span class="chip">街心石阶：站上去按 E 下地牢</span>`);
    }
  }
  statusEl.innerHTML = chips.join('');

  renderInv();
  renderSkills();
  renderLog();
}

function renderInv(): void {
  if (!state) return;
  const inv = state.player.inventory;
  const box = $('#invbar');
  const kinds: ItemKind[] = ['heal', 'sedative', 'candle'];
  const chips = kinds.map((kind) => {
    const stack = inv.find((s) => s.kind === kind);
    const n = stack?.amount ?? 0;
    const info = describeItem(kind);
    const off = n <= 0 ? ' off' : '';
    return `<button class="inv-chip${off}" data-use-item="${kind}" title="${info.name} —— ${escapeHtml(info.desc)}">
      <img class="inv-icon" src="${iconUrl(ITEM_ICON[kind])}" alt="${info.name}" draggable="false">
      <span class="inv-count">${n}</span>
    </button>`;
  });
  const total = inv.reduce((a, s) => a + s.amount, 0);
  const bag = `<button class="inv-bag" data-open-bag title="打开背包（I）">
    <img class="inv-icon" src="${iconUrl('bag')}" alt="" draggable="false">
    <span class="inv-count">${total}</span>
    <span class="inv-key">I</span>
  </button>`;
  box.innerHTML = `<div class="inv-row">${chips.join('')}${bag}</div>`;
}

function renderSkills(): void {
  if (!state) return;
  const p = state.player;
  const list = availableSkills(state);
  const box = $('#skills');
  box.innerHTML = '';
  list.forEach((skill, i) => {
    const cd = p.cooldowns[skill.id] ?? 0;
    const usable = cd <= 0 && p.spirit >= skill.cost;
    const btn = document.createElement('button');
    btn.className = 'skill';
    btn.dataset.skill = skill.id;
    if (!usable) btn.classList.add('off');
    if (cd > 0) btn.classList.add('cooling');
    if (targeting === skill.id) btn.classList.add('aiming');
    const enough = p.spirit >= skill.cost;
    btn.innerHTML = `
      <span class="skill-key">${i + 1}</span>
      <img class="skill-icon" src="${iconUrl(skill.id as IconId)}" alt="" draggable="false">
      <span class="skill-name">${skill.name}</span>
      <span class="skill-pips${enough ? '' : ' dry'}">${'<i></i>'.repeat(skill.cost)}</span>
      ${cd > 0 ? `<span class="skill-cd">${cd}</span>` : ''}
    `;
    btn.title = `${skill.name}｜灵性 ${skill.cost}${cd > 0 ? `｜冷却 ${cd}` : ''}\n${skill.desc}\n${skill.flavor}`;
    btn.addEventListener('click', () => selectSkill(skill.id));
    box.appendChild(btn);
  });

  const actions = document.createElement('div');
  actions.className = 'actions';
  const potionBtn = document.createElement('button');
  potionBtn.className = 'action';
  if (p.potion === null) {
    potionBtn.innerHTML = `<img class="action-icon" src="${iconUrl('potion')}" alt="" draggable="false">魔药：无`;
    potionBtn.disabled = true;
  } else {
    potionBtn.innerHTML = `<img class="action-icon" src="${iconUrl('potion')}" alt="" draggable="false">饮下${POTION_NAMES[p.potion]}`;
    potionBtn.title =
      p.digestion >= 100 ? '扮演已完成，可以安全晋升。' : `扮演 ${p.digestion}%，强行晋升会累积失控。`;
    potionBtn.addEventListener('click', () => {
      act(() => {
        drinkPotion(state as GameState);
      });
    });
  }
  actions.appendChild(potionBtn);

  const stairBtn = document.createElement('button');
  stairBtn.className = 'action';
  const inHub = state.floor === 0;
  const inShop = inHub && state.shopId !== null;
  if (inShop) {
    stairBtn.innerHTML = `<img class="action-icon" src="${iconUrl('stair')}" alt="" draggable="false">出门回街上（E）`;
    stairBtn.title = '门在屋子南边，也可以点这里直接出去。';
    stairBtn.addEventListener('click', () => {
      leaveRun();
    });
    actions.appendChild(stairBtn);
  } else {
    stairBtn.innerHTML = `<img class="action-icon" src="${iconUrl('stair')}" alt="" draggable="false">${
      inHub ? '回地牢（E）' : '向下（E）'
    }`;
    const onStairs = canDescend(state);
    if (!onStairs) {
      stairBtn.disabled = true;
      stairBtn.title = inHub
        ? '站到街心的石阶上才能下去。'
        : state.floor >= state.maxFloor && !state.bossDead
          ? '账本压着路，先了结收账人。'
          : '站在石阶上才能向下。';
    } else {
      stairBtn.addEventListener('click', () => {
        descendRun();
      });
    }
    actions.appendChild(stairBtn);
  }

  if (inHub) {
    if (state.shopId === 'home') {
      const restBtn = document.createElement('button');
      restBtn.className = 'action';
      restBtn.innerHTML = `<img class="action-icon" src="${iconUrl('heart')}" alt="" draggable="false">睡一觉（£${restCost()}）`;
      restBtn.title = '把生命、灵性、烛火睡满，失控降一些。只有在自己的床上才行。';
      restBtn.addEventListener('click', () => {
        act(() => {
          if (state) restAtHome(state);
        });
      });
      actions.appendChild(restBtn);
    }

    const hubBtn = document.createElement('button');
    hubBtn.className = 'action';
    hubBtn.innerHTML = `<img class="action-icon" src="${iconUrl('trade')}" alt="" draggable="false">布置屋子（B）`;
    hubBtn.title = '添置家具、翻图鉴、看战绩。';
    hubBtn.addEventListener('click', () => openHub());
    actions.appendChild(hubBtn);
  } else if (state.floor === 1) {
    const homeBtn = document.createElement('button');
    homeBtn.className = 'action';
    homeBtn.innerHTML = `<img class="action-icon" src="${iconUrl('trade')}" alt="" draggable="false">回家（Q）`;
    const ok = canAscend(state);
    if (!ok) {
      homeBtn.disabled = true;
      homeBtn.title = '回到下地牢的入口（出生点），才能原路回家。';
    } else {
      homeBtn.title = '返回生活区：补给、交易、睡一觉。';
      homeBtn.addEventListener('click', () => ascendRun());
    }
    actions.appendChild(homeBtn);
  }

  const searchBtn = document.createElement('button');
  searchBtn.className = 'action';
  searchBtn.innerHTML = `<img class="action-icon" src="${iconUrl('sight')}" alt="" draggable="false">搜索（R）`;
  searchBtn.title = '贴着墙听三格内的陷阱。会弄出动静。';
  searchBtn.addEventListener('click', () => {
    act(() => {
      if (state) searchArea(state);
    });
  });
  actions.appendChild(searchBtn);

  const waitBtn = document.createElement('button');
  waitBtn.className = 'action';
  waitBtn.innerHTML = `<img class="action-icon" src="${iconUrl('wait')}" alt="" draggable="false">等待（空格）`;
  waitBtn.addEventListener('click', () => {
    act(() => {
      if (state) waitTurn(state);
    });
  });
  actions.appendChild(waitBtn);

  box.appendChild(actions);
}

function renderLog(): void {
  if (!state) return;
  if (state.log.length === lastLogLen) return;
  lastLogLen = state.log.length;
  const log = $('#log');
  const lines = state.log.slice(-16);
  log.innerHTML = lines
    .map((e, i) => `<p class="log-line ${e.tone}${i === lines.length - 1 ? ' just-added' : ''}">${escapeHtml(e.text)}</p>`)
    .join('');
  log.scrollTop = log.scrollHeight;
  const last = log.querySelector<HTMLParagraphElement>('.just-added');
  if (last) {
    window.setTimeout(() => last.classList.remove('just-added'), 520);
  }
}

function flashSkill(id: SkillId): void {
  const btn = document.querySelector<HTMLButtonElement>(`.skill[data-skill="${id}"]`);
  if (btn) {
    btn.classList.add('used');
    window.setTimeout(() => btn.classList.remove('used'), 240);
  }
  if (!state) return;
  const skill = availableSkills(state).find((s) => s.id === id);
  if (skill) skillBanner(skill.id as IconId, skill.name);
}

/** 技能释放时在地图上方打出一张只存在一秒的牌子，让"我用了技能"有实体感。 */
function skillBanner(icon: IconId, name: string): void {
  const stage = document.querySelector('.stage');
  if (!stage) return;
  const el = document.createElement('div');
  el.className = 'skill-banner';
  el.innerHTML = `<img src="${iconUrl(icon)}" alt="" draggable="false"><span>${name}</span>`;
  stage.appendChild(el);
  window.setTimeout(() => el.remove(), 1000);
}

function escapeHtml(s: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
  return s.replace(/[&<>"]/g, (c) => map[c] ?? c);
}

function selectSkill(id: SkillId): void {
  if (!state || state.phase !== 'playing') return;
  const skill = availableSkills(state).find((s) => s.id === id);
  if (!skill) return;
  if ((state.player.cooldowns[id] ?? 0) > 0) return;
  if (state.player.spirit < skill.cost) return;

  if (skill.targeting === 'self') {
    targeting = null;
    flashSkill(id);
    act(() => {
      if (state) useSkill(state, id);
    });
    return;
  }
  targeting = targeting === id ? null : id;
  updateHud();
}

function act(fn: () => void): void {
  if (!state || state.phase !== 'playing') return;
  fn();
  // 进出店铺会换一张尺寸不同的地图，视口要跟着重新算
  fitCanvas();
  syncPhaseUI();
  updateHud();
  checkLore();
  checkPromotion();
}

/** 换层时的黑场与层名牌：先黑下去，再亮出这一层的名字和一句话。 */
const FLOOR_ART = ['hub', 'cellar', 'catacomb', 'oldcity'];

function showFloorCurtain(floor: number): void {
  const el = document.createElement('div');
  el.className = 'floor-curtain';
  const art = FLOOR_ART[floor] ?? 'cellar';
  el.style.setProperty('--bg', `url('/art/bg-${art}.jpg')`);
  const feel = state?.feeling ? `预感：${FEELINGS[state.feeling].line}` : '';
  el.innerHTML = `<div class="floor-card">
      <span class="floor-card-kicker">${floor === 0 ? '回 家' : `第 ${floor} 层`}</span>
      <h2>${FLOOR_NAMES[floor] ?? '更深处'}</h2>
      <p>${FLOOR_INTRO[floor] ?? ''}</p>
      ${feel ? `<p class="floor-feel">${feel}</p>` : ''}
    </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  window.setTimeout(() => el.classList.add('out'), 1750);
  window.setTimeout(() => el.remove(), 2450);
}

/** 下楼梯：换层后盖一层黑场，别让画面硬切。 */
function descendRun(): void {
  if (!state) return;
  const before = state.floor;
  act(() => {
    if (state) descend(state as GameState);
  });
  if (!state) return;
  if (state.phase === 'won') return;
  if (state.floor !== before) showFloorCurtain(state.floor);
}

/** 回生活区：同样的黑场，换一张层名牌。 */
function ascendRun(): void {
  if (!state) return;
  const before = state.floor;
  act(() => {
    if (state) ascend(state as GameState);
  });
  if (!state) return;
  if (state.floor !== before) showFloorCurtain(state.floor);
}

/** 推门进屋 / 出门回街：也盖一层薄黑场，别让画面直接跳。 */
function showShopCurtain(shopId: string | null): void {
  if (!state) return;
  const el = document.createElement('div');
  el.className = 'floor-curtain shop-curtain';
  el.style.setProperty('--bg', `url('/art/bg-hub.jpg')`);
  const shop = shopId ? SHOPS[shopId] : null;
  el.innerHTML = shop
    ? `<div class="floor-card">
        <span class="floor-card-kicker">推 门</span>
        <h2>${shop.name}</h2>
        <p>${shop.greet}</p>
      </div>`
    : `<div class="floor-card">
        <span class="floor-card-kicker">街 上</span>
        <h2>贝克兰德 · 旧城</h2>
        <p>门在身后合上。石板路是湿的，有人刚洒过水。</p>
      </div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  window.setTimeout(() => el.classList.add('out'), 900);
  window.setTimeout(() => el.remove(), 1500);
}

/** 从店里出去。 */
function leaveRun(): void {
  if (!state) return;
  const before = state.shopId;
  act(() => {
    if (state) leaveShop(state);
  });
  if (!state) return;
  if (before !== null && state.shopId === null) showShopCurtain(null);
}

/** 捡到残页就直接展开；合上以后仍可在背包的文献页重读。 */
function checkLore(): void {
  if (!state || state.pendingLore === null || state.phase !== 'playing') return;
  const id = state.pendingLore;
  state.pendingLore = null;
  openLore(id);
}

function openLore(id: LoreId): void {
  if (!state) return;
  const lore = LORE[id];
  showModal(
    `<div class="modal-head">
      <h1>${lore.title}</h1>
      <p class="modal-sub">文献 ${state.player.lore.length}/${Object.keys(LORE).length} · ${lore.source}</p>
    </div>
    <div class="modal-body">
      <article class="lore-paper">
        <div class="lore-source">${lore.source}</div>
        ${lore.body.map((line) => `<p>${escapeHtml(line)}</p>`).join('')}
        <span class="lore-seal" aria-hidden="true">夜</span>
      </article>
    </div>
    <button class="primary" data-close>收进文献夹</button>`,
    null,
  );
}

/** 晋升后如果有待选路线，就把转职面板顶上来。 */
function checkPromotion(): void {
  if (!state) return;
  if (state.player.pendingChoice === null) return;
  if (!modal.hidden && modalPrimary !== null) return;
  showPromotion();
}

function showPromotion(): void {
  if (!state) return;
  const p = state.player;
  const opts = promotionOptions(state);
  if (opts.length === 0) return;
  const gainText = (g: { hp?: number; spirit?: number; atk?: number; def?: number }) =>
    [
      g.hp ? `生命 +${g.hp}` : '',
      g.spirit ? `灵性 +${g.spirit}` : '',
      g.atk ? `攻击 +${g.atk}` : '',
      g.def ? `防御 +${g.def}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  const cards = opts
    .map((b) => {
      const skill = SKILLS.find((s) => s.id === b.skill);
      return `<button class="promo-card" data-path="${b.skill}" style="--promo:${b.color}">
        <img src="${iconUrl(b.skill as IconId)}" alt="" draggable="false">
        <span class="promo-name">${b.title}</span>
        <span class="promo-aspect">${b.aspect}</span>
        <span class="promo-weapon">专武 · ${WEAPONS[b.weapon].name}</span>
        <span class="promo-gain">${gainText(b.gains)}</span>
        <span class="promo-desc">${skill?.desc ?? ''}</span>
        <span class="promo-perk">${b.perk}</span>
        <span class="promo-flavor">${b.flavor}</span>
      </button>`;
    })
    .join('');
  showModal(
    `<div class="modal-head">
      <h1>挑一条路</h1>
      <p class="modal-sub">序列 ${p.seq} · ${SEQUENCE_NAMES[p.seq]} · 另一条会永远关上</p>
    </div>
    <div class="modal-body">
      <p>魔药在你身体里分了岔。每条路都给一把专武和一种活法，但你只能带一样出去。</p>
      <div class="promo-grid">${cards}</div>
    </div>`,
    null,
  );
}

function syncPhaseUI(): void {
  if (!state) return;
  if (state.phase === 'dead') {
    targeting = null;
    recordRunEnd(state.floor);
    showDeath();
  } else if (state.phase === 'won') {
    targeting = null;
    recordRunEnd(state.floor);
    showWin();
  }
}

let modalPrimary: (() => void) | null = null;

function showModal(html: string, primary: (() => void) | null): void {
  modalCard.innerHTML = html;
  modalPrimary = primary;
  modal.hidden = false;
  const btn = modalCard.querySelector<HTMLButtonElement>('button.primary');
  if (btn && primary) btn.addEventListener('click', primary);
}

function hideModal(): void {
  modal.hidden = true;
  modalPrimary = null;
}

function statLine(): string {
  if (!state) return '';
  const p = state.player;
  return `<div class="statline">
    <span>抵达 第 ${state.floor} 层</span>
    <span>回合 ${state.turn}</span>
    <span>金镑 ${p.gold}</span>
    <span>序列 ${p.seq} · ${SEQUENCE_NAMES[p.seq]}</span>
  </div>`;
}

function showTitle(): void {
  showModal(
    `
    <div class="modal-head">
      <h1>${TITLE}</h1>
      <p class="modal-sub">${SUBTITLE}</p>
    </div>
    <div class="modal-body">
      ${INTRO_LINES.map((l) => `<p>${l}</p>`).join('')}
      <ul class="controls">
        ${CONTROLS.map((c) => `<li><b>${c.key}</b><span>${c.text}</span></li>`).join('')}
      </ul>
      <p class="warnline">喝下魔药会让你更像它。扮演不完整就晋升，失控会替你补齐。</p>
    </div>
    <button class="primary">点燃白烛，走进酒窖</button>
  `,
    () => showCharacterSelect(),
  );
}

/** 开局先选身份：同一个酒窖，四种走法。 */
function showCharacterSelect(): void {
  const cards = BACKGROUNDS.map(
    (b) => `<button class="bg-card" data-background="${b.id}">
      <img class="bg-portrait" src="/art/portrait-${b.id}.jpg" alt="" draggable="false">
      <span class="bg-body">
        <span class="bg-head"><img class="bg-icon" src="${iconUrl(b.icon as IconId)}" alt="" draggable="false"><span class="bg-name">${b.name}</span></span>
        <span class="bg-title">${b.title}</span>
        <span class="bg-desc">${b.desc}</span>
        <span class="bg-perk">${b.perk}</span>
        <span class="bg-stats">生命 ${b.hp} · 灵性 ${b.spirit} · 攻击 ${b.atk} · 防御 ${b.def}</span>
        <span class="bg-start">选这个 →</span>
      </span>
    </button>`,
  ).join('');
  showModal(
    `<div class="modal-head">
      <h1>你是谁</h1>
      <p class="modal-sub">同一座酒窖，四种活法</p>
    </div>
    <div class="modal-body">
      <div class="bg-grid">${cards}</div>
    </div>
    <button class="primary" data-back>再想想</button>`,
    null,
  );
}

function startRun(background: BackgroundId = 'seer'): void {
  const seedParam = Number(new URLSearchParams(location.search).get('seed'));
  const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : Date.now();
  state = createGame(seed, background);
  targeting = null;
  lastLogLen = 0;
  prevStatus = new Set();
  hideModal();
  updateHud();
}

function showDeath(): void {
  if (!state) return;
  const lines = state.deathCause === 'craze' ? DEATH_BY_CRAZE : DEATH_BY_HP;
  showModal(
    `
    <div class="modal-head">
      <h1 class="bad">这次的账，记在你身上</h1>
      <p class="modal-sub">${state.deathCause === 'craze' ? '失控' : '失血'}</p>
    </div>
    <div class="modal-body">
      ${lines.map((l) => `<p>${l}</p>`).join('')}
      ${statLine()}
      <p class="warnline">白烛没有传下去。下一次，你会更早学会数自己的心跳。</p>
    </div>
    <button class="primary">换个人，再走一遍</button>
  `,
    () => showCharacterSelect(),
  );
}

function showWin(): void {
  if (!state) return;
  showModal(
    `
    <div class="modal-head">
      <h1 class="good">账本合上了</h1>
      <p class="modal-sub">贝克兰德 · 第 ${state.floor} 层</p>
    </div>
    <div class="modal-body">
      ${WIN_LINES.map((l) => `<p>${l}</p>`).join('')}
      ${statLine()}
      <p class="warnline">你保住了自己这一份。剩下的，环会再来收。</p>
    </div>
    <button class="primary">换个人，再走一遍</button>
  `,
    () => showCharacterSelect(),
  );
}

// ---------- 背包 / 商店 ----------

type BagTab = 'gear' | 'items' | 'material' | 'craft' | 'relics' | 'lore';

/** 背包当前页签与选中项。选中项用 key 记录，重绘后还能保持选中。 */
let bagTab: BagTab = 'gear';
let bagSel = '';

interface BagEntry {
  key: string;
  icon: IconId;
  name: string;
  count: string;
  desc: string;
  dim?: boolean;
}

interface BagDetail {
  icon: IconId;
  name: string;
  sub: string;
  desc: string;
  action: string;
}

function weaponIcon(id: WeaponId): IconId {
  if (id === 'fists') return 'heart';
  if (id === 'spear' || id === 'sun_spear') return 'cane';
  if (id === 'whisper_blade' || id === 'mask_rapier') return 'dagger';
  if (id === 'storm_revolver') return 'revolver';
  if (id === 'finale_scythe') return 'cleaver';
  if (id === 'card_fan') return 'cards';
  if (id === 'flame_staff') return 'flame';
  return id;
}

function armorIcon(id: ArmorId): IconId {
  return id === 'clothes' ? 'bag' : id === 'mirror_coat' ? 'vestment' : id;
}

const ATTACK_LABEL = { slash: '挥砍', thrust: '突刺', smash: '重击', shot: '射击', pulse: '音波' } as const;

function ringDetail(id: RingId, where: string): BagDetail {
  const ring = RINGS[id];
  const stats = [ring.atk ? `攻击 +${ring.atk}` : '', ring.def ? `防御 +${ring.def}` : '', ring.healing ? `治疗 +${ring.healing}` : ''].filter(Boolean).join(' · ');
  return {
    icon: 'relic_ring',
    name: ring.name,
    sub: `${where} · ${stats}`,
    desc: ring.desc,
    action: where.includes('槽')
      ? `<button class="mini" data-unequip-ring="${where.includes('左') ? 0 : 1}">取下</button><button class="mini danger" data-drop-ring="${id}">丢弃</button>`
      : `<button class="mini" data-equip-ring="${id}" data-ring-slot="0">戴左手</button><button class="mini" data-equip-ring="${id}" data-ring-slot="1">戴右手</button><button class="mini danger" data-drop-ring="${id}">丢弃</button>`,
  };
}

function bagTabEntries(): BagEntry[] {
  if (!state) return [];
  const p = state.player;
  const countOf = (kind: ItemKind): number => p.inventory.find((s) => s.kind === kind)?.amount ?? 0;

  if (bagTab === 'gear') {
    const weapons: WeaponId[] = ['fists', ...p.weapons];
    const armors: ArmorId[] = ['clothes', ...p.armors];
    return [
      ...weapons.map((id) => ({ key: `weapon:${id}`, icon: weaponIcon(id), name: gearName(WEAPONS[id].name, weaponLevel(p, id)), count: p.weapon === id ? '已装备' : WEAPONS[id].rarity, desc: WEAPONS[id].desc })),
      ...armors.map((id) => ({ key: `armor:${id}`, icon: armorIcon(id), name: gearName(ARMORS[id].name, armorLevel(p, id)), count: p.armor === id ? '已穿着' : ARMORS[id].rarity, desc: ARMORS[id].desc })),
      ...p.rings.flatMap((id, slot) => id ? [{ key: `ring:slot:${slot}`, icon: 'relic_ring' as IconId, name: RINGS[id].name, count: slot === 0 ? '左手' : '右手', desc: RINGS[id].desc }] : []),
      ...p.ringInventory.map((id) => ({ key: `ring:bag:${id}`, icon: 'relic_ring' as IconId, name: RINGS[id].name, count: '未佩戴', desc: RINGS[id].desc })),
    ];
  }

  if (bagTab === 'items') {
    const list: BagEntry[] = (['heal', 'sedative', 'candle', 'whetstone', 'ward', 'vigor', 'clarity'] as const).map((kind) => {
      const info = describeItem(kind);
      const n = countOf(kind);
      return { key: `item:${kind}`, icon: ITEM_ICON[kind] ?? 'potion', name: info.name, count: `×${n}`, desc: info.desc, dim: n <= 0 };
    });
    if (p.potion !== null) {
      list.push({
        key: 'potion',
        icon: 'potion',
        name: POTION_NAMES[p.potion],
        count: '×1',
        desc: describeItem('potion').desc,
      });
    }
    return list;
  }

  if (bagTab === 'material') {
    return (['moon', 'ash', 'blood', 'salt', 'herb', 'ink'] as MaterialId[]).map((id) => {
      const n = materialCount(state!, id);
      return { key: `mat:${id}`, icon: id, name: MATERIAL_NAMES[id], count: `×${n}`, desc: MATERIAL_DESC[id], dim: n <= 0 };
    });
  }

  if (bagTab === 'lore') {
    return p.lore.map((id) => {
      const lore = LORE[id];
      return { key: `lore:${id}`, icon: 'lore', name: lore.title, count: '已读', desc: lore.body[0] };
    });
  }

  if (bagTab === 'craft') {
    return RECIPES.map((r) => {
      const ok = canCraft(state!, r.id);
      return {
        key: `recipe:${r.id}`,
        icon: 'potion',
        name: r.name,
        count: ok ? '可熬' : '缺料',
        desc: r.desc,
        dim: !ok,
      };
    });
  }

  return [
    ...p.relics.map((id) => {
      const r = RELICS[id];
      const count =
        r.mode === 'active'
          ? `${relicCharges(state!, id)}/${r.charges ?? 0} 次`
          : r.mode === 'curse'
            ? '诅咒 · 取不下'
            : '被动';
      return { key: `relic:carry:${id}`, icon: RELIC_ICON[id], name: r.name, count, desc: `${r.effect}${r.drawback}` };
    }),
    ...p.relicBox.map((id) => {
      const r = RELICS[id];
      return { key: `relic:box:${id}`, icon: RELIC_ICON[id], name: r.name, count: '收容盒', desc: `${r.effect}${r.drawback}` };
    }),
  ];
}

function bagDetails(): Map<string, BagDetail> {
  const out = new Map<string, BagDetail>();
  if (!state) return out;
  const p = state.player;

  for (const id of ['fists', ...p.weapons] as WeaponId[]) {
    const w = WEAPONS[id];
    const level = weaponLevel(p, id);
    const on = p.weapon === id;
    const extras = [
      w.pierce ? `穿透 ${w.pierce}` : '',
      w.bleed ? `流血 ${w.bleed} 回合` : '',
      w.cleave ? `横扫 +${w.cleave} 目标` : '',
      w.chain ? `电弧跳跃 ${w.chain} 次` : '',
    ].filter(Boolean).join(' · ');
    out.set(`weapon:${id}`, {
      icon: weaponIcon(id),
      name: gearName(w.name, level),
      sub: `${w.rarity} · ${ATTACK_LABEL[w.attack]} · 伤害 ${weaponDamage(p, id)} · 射程 ${w.range}${w.craze ? ` · 失控 +${w.craze}` : ''}${extras ? ` · ${extras}` : ''}`,
      desc: `${w.desc}${level ? ` 附魔强化 +${level}：已增加 ${level * 2} 点伤害。` : ''}`,
      action: id === 'fists'
        ? '<span class="bag-on">当前没有武器</span>'
        : `${on ? '<button class="mini" data-unequip-weapon>卸下</button>' : `<button class="mini" data-equip-weapon="${id}">装备</button>`}<button class="mini danger" data-drop-weapon="${id}">丢到脚下</button>`,
    });
  }
  for (const id of ['clothes', ...p.armors] as ArmorId[]) {
    const a = ARMORS[id];
    const level = armorLevel(p, id);
    const on = p.armor === id;
    out.set(`armor:${id}`, {
      icon: armorIcon(id),
      name: gearName(a.name, level),
      sub: `${a.rarity} · 减伤 ${armorDefense(p, id)}${a.craze ? ` · 受击失控 +${a.craze}` : ''}${a.reflect ? ` · 近战反伤 ${a.reflect}` : ''}`,
      desc: `${a.desc}${level ? ` 银线强化 +${level}：已增加 ${level} 点减伤。` : ''}`,
      action: id === 'clothes'
        ? '<span class="bag-on">当前没有护甲</span>'
        : `${on ? '<button class="mini" data-unequip-armor>脱下</button>' : `<button class="mini" data-equip-armor="${id}">穿上</button>`}<button class="mini danger" data-drop-armor="${id}">丢到脚下</button>`,
    });
  }
  p.rings.forEach((id, slot) => {
    if (id) out.set(`ring:slot:${slot}`, ringDetail(id, `${slot === 0 ? '左' : '右'}手戒指槽`));
  });
  for (const id of p.ringInventory) out.set(`ring:bag:${id}`, ringDetail(id, '未佩戴'));

  for (const entry of bagTabEntries()) {
    if (entry.key.startsWith('item:')) {
      const kind = entry.key.slice(5) as ItemKind;
      const n = p.inventory.find((s) => s.kind === kind)?.amount ?? 0;
      out.set(entry.key, {
        icon: entry.icon,
        name: entry.name,
        sub: `剩 ${n} 个 · 使用占一回合`,
        desc: entry.desc,
        action: `<button class="mini" data-use-item="${kind}" ${n <= 0 ? 'disabled' : ''}>用掉</button><button class="mini danger" data-drop-item="${kind}" ${n <= 0 ? 'disabled' : ''}>丢弃一份</button>`,
      });
    } else if (entry.key === 'potion') {
      const next = p.seq === 9 ? 8 : p.seq === 8 ? 7 : null;
      const req = next ? PROMOTION_REQUIREMENT[next] : null;
      const matches = next !== null && p.potion === next;
      const ready = matches && req !== null && p.digestion >= req.digestion && state.floor >= req.floor;
      const label = !matches
        ? '序列不符'
        : !req
          ? '没有下一阶'
          : p.digestion < req.digestion
            ? `扮演 ${p.digestion}/${req.digestion}`
            : state.floor < req.floor
              ? `需第 ${req.floor} 层`
              : '饮下 · 开始考核';
      out.set('potion', {
        icon: 'potion',
        name: entry.name,
        sub: `${p.potionFlawed ? '药性不纯 · ' : ''}喝下去要过心魔这一关`,
        desc: entry.desc,
        action: `<button class="mini" data-drink ${ready ? '' : 'disabled'}>${label}</button><button class="mini danger" data-drop-potion>放到脚下</button>`,
      });
    } else if (entry.key.startsWith('mat:')) {
      out.set(entry.key, {
        icon: entry.icon,
        name: entry.name,
        sub: '魔药材料',
        desc: entry.desc,
        action: `<span class="bag-on">配方页里熬制</span><button class="mini danger" data-drop-material="${entry.key.slice(4)}">丢弃一份</button>`,
      });
    } else if (entry.key.startsWith('recipe:')) {
      const r = RECIPES.find((x) => x.id === entry.key.slice(7));
      if (!r) continue;
      const known = hasRecipe(state, r.id);
      const ok = canCraft(state, r.id);
      const needs = known
        ? r.need.map((n) => `${MATERIAL_NAMES[n.material]} ${materialCount(state!, n.material)}/${n.n}`).join(' · ')
        : '图纸缺失 · 配比未知';
      out.set(entry.key, {
        icon: known ? 'potion' : 'lore',
        name: known ? r.name : `${r.name}（未掌握）`,
        sub: needs,
        desc: known ? r.desc : `${r.desc}\n\n${r.source ? `图纸来源：${r.source}` : ''}`,
        action: known
          ? `<button class="mini" data-craft="${r.id}" ${ok ? '' : 'disabled'}>${ok ? '熬制' : '缺材料'}</button>`
          : '<span class="bag-on">缺图纸 · 只能盲配</span>',
      });
    } else if (entry.key.startsWith('lore:')) {
      const id = entry.key.slice(5) as LoreId;
      const lore = LORE[id];
      out.set(entry.key, {
        icon: 'lore',
        name: lore.title,
        sub: lore.source,
        desc: lore.body[0],
        action: `<button class="mini" data-lore-read="${id}">展开阅读</button>`,
      });
    } else if (entry.key.startsWith('relic:')) {
      const [, where, id] = entry.key.split(':') as [string, 'carry' | 'box', RelicId];
      const relic = RELICS[id];
      let action = '';
      if (where === 'box') {
        action = `<button class="mini" data-relic-take="${id}">取出来带上</button>`;
      } else if (relic.mode === 'curse') {
        action = '<span class="bag-on">受诅咒 · 只有圣堂能净化</span>';
      } else if (relic.mode === 'active') {
        const left = relicCharges(state!, id);
        action = `<button class="mini" data-relic-use="${id}" ${left > 0 ? '' : 'disabled'}>${
          left > 0 ? `使用（${left}）` : '已用完'
        }</button><button class="mini" data-relic-stash="${id}">收进盒子</button>`;
      } else {
        action = `<button class="mini" data-relic-stash="${id}">收进盒子</button><span class="bag-on">被动 · 带着就生效</span>`;
      }
      if (relic.mode !== 'curse') action += `<button class="mini danger" data-drop-relic="${id}">丢到脚下</button>`;
      out.set(entry.key, {
        icon: RELIC_ICON[id],
        name: entry.name,
        sub: `${entry.count} · ${relic.level}`,
        desc: entry.desc,
        action,
      });
    }
  }
  return out;
}

/** 生活区的「布置屋子」：添置、图鉴、战绩。 */
function openHub(): void {
  if (!state || state.floor !== 0) return;
  const p = state.player;
  const meta = loadMeta();

  const rows = HUB_UPGRADES.map((u) => {
    const owned = meta.upgrades.includes(u.id);
    const afford = p.gold >= u.price;
    return `<div class="bag-row hub-row">
      <div class="bag-main">
        <span class="bag-name">${u.name}</span>
        <span class="bag-price">${owned ? '已添置' : `£ ${u.price}`}</span>
      </div>
      <p class="bag-desc">${u.desc}</p>
      <div class="hub-foot">
        <span class="hub-effect">${u.effect}</span>
        ${owned ? '<span class="bag-on">已拥有</span>' : `<button class="mini" data-upgrade="${u.id}" ${afford ? '' : 'disabled'}>添置</button>`}
      </div>
    </div>`;
  }).join('');

  let bestiary = '<p class="muted">书桌还没添置。买了它，才看得见自己杀过什么、它们各自怕什么。</p>';
  if (meta.upgrades.includes('desk')) {
    bestiary = `<div class="beast-list">${(Object.keys(ENEMIES) as EnemyKind[])
      .map((k) => {
        const d = ENEMIES[k];
        const n = meta.kills[k] ?? 0;
        const tags = [
          d.traits.frenzy ? '残血狂暴' : '',
          d.traits.flee ? '残血逃跑' : '',
          d.traits.pack ? '同族联动' : '',
          d.traits.slow ? '迟钝' : '',
          d.traits.phasing ? '穿墙' : '',
          d.traits.hearing > 1 ? '听觉敏锐' : d.traits.hearing === 0 ? '不靠听觉' : '',
        ]
          .filter(Boolean)
          .join('、');
        return `<div class="beast-row">
          <div class="beast-head"><span>${d.name}</span><span class="beast-kills">击杀 ${n}</span></div>
          <p>${d.habit}</p>
          <p class="beast-tags">${tags || '没有特别的脾气'}</p>
        </div>`;
      })
      .join('')}</div>`;
  }

  const record = meta.upgrades.includes('shelf')
    ? `<h2>战绩</h2><p class="hub-record">下过 ${meta.runs} 次地牢 · 最深到过第 ${meta.bestFloor} 层 · 累计击杀 ${meta.totalKills}</p>`
    : '';

  showModal(
    `<div class="modal-head"><h1>你的住处</h1><p class="modal-sub">金镑 ${p.gold} · 添置的东西会一直留着</p></div>
     <div class="modal-body">
       <h2>添置</h2>
       ${rows}
       ${record}
       <h2>图鉴</h2>
       ${bestiary}
     </div>
     <button class="primary" data-close>合上</button>`,
    null,
  );
}

function openInventory(): void {
  if (!state) return;
  const p = state.player;
  if (p.hp <= 0) return;

  const entries = bagTabEntries();
  const details = bagDetails();
  const fallback = entries[0]?.key ?? '';

  // 选中项不在当前页、或者已经不在了，就退回第一个
  if (!details.has(bagSel) || !entries.some((e) => e.key === bagSel)) bagSel = fallback;

  const tabs: { id: BagTab; label: string }[] = [
    { id: 'gear', label: '装备' },
    { id: 'items', label: '物件' },
    { id: 'material', label: '材料' },
    { id: 'craft', label: '配方' },
    { id: 'relics', label: '封印物' },
    { id: 'lore', label: `文献 ${p.lore.length}` },
  ];
  const tabHtml = tabs
    .map((t) => `<button class="bag-tab ${bagTab === t.id ? 'on' : ''}" data-bag-tab="${t.id}">${t.label}</button>`)
    .join('');

  // 没有图纸时唯一的出路：把三份材料直接倒进锅，赌一次
  const craftBar =
    bagTab === 'craft'
      ? `<div class="craft-bar">
           <span>缺图纸也能盲配。三份材料，可能是药，也可能是一条回不来的路。</span>
           <button class="mini danger" data-blind-brew>盲配三份材料</button>
         </div>`
      : '';

  const cellHtml = entries
    .map((e) => {
      const cls = ['slot'];
      if (bagSel === e.key) cls.push('on');
      if (e.dim) cls.push('dim');
      return `<button class="${cls.join(' ')}" data-bag-select="${e.key}" title="${e.name}">
        <img src="${iconUrl(e.icon)}" alt="" draggable="false">
        <span class="slot-count">${e.count}</span>
        <span class="slot-name">${e.name}</span>
      </button>`;
    })
    .join('');

  // 固定 20 格：空位也画出来，一眼看得出背包还剩多少空
  const empties = Math.max(0, 20 - entries.length);
  const emptyHtml = Array.from({ length: empties }, () => '<div class="slot empty"></div>').join('');

  const current = details.get(bagSel);
  const detailHtml = current
    ? `<div class="detail-head">
         <img class="detail-icon" src="${iconUrl(current.icon)}" alt="" draggable="false">
         <div>
           <h3>${current.name}</h3>
           <p class="detail-sub">${current.sub}</p>
         </div>
       </div>
       <p class="detail-desc">${current.desc}</p>
       <div class="detail-action">${current.action}</div>`
    : '<p class="muted">这一页是空的。回去再翻翻。</p>';

  const slotHtml = (key: string, label: string): string => {
    const d = details.get(key);
    if (!d) {
      return `<div class="equip-slot empty"><span class="equip-label">${label}</span><span class="muted">空</span></div>`;
    }
    return `<button class="equip-slot ${bagSel === key ? 'on' : ''}" data-bag-select="${key}">
      <img src="${iconUrl(d.icon)}" alt="" draggable="false">
      <span class="equip-label">${label}</span>
      <span class="equip-name">${d.name}</span>
    </button>`;
  };

  const branchLine = p.branch
    ? `走向 ${BRANCHES[p.branch].title} · 专武 ${WEAPONS[BRANCHES[p.branch].weapon].name}`
    : p.monster
      ? '半疯者 · 已无法使用非凡技能'
      : '还未选定走向';

  showModal(
    `<div class="modal-head"><h1>背包</h1><p class="modal-sub">金镑 ${p.gold} · ${floorLabel(state.floor)} · 生命 ${p.hp}/${p.maxHp} · ${branchLine}</p></div>
     <div class="modal-body bag2">
       <div class="bag2-left">
         <div class="equip-row">
           ${slotHtml(`weapon:${p.weapon}`, '武器')}
           ${slotHtml(`armor:${p.armor}`, '护甲')}
           ${slotHtml(p.rings[0] ? 'ring:slot:0' : '', '左戒指')}
           ${slotHtml(p.rings[1] ? 'ring:slot:1' : '', '右戒指')}
         </div>
         <div class="bag-tabs">${tabHtml}</div>
         ${craftBar}
         <div class="bag-grid2">${cellHtml}${emptyHtml}</div>
       </div>
       <div class="bag2-right">${detailHtml}</div>
     </div>
     <button class="primary" data-close>合上</button>`,
    null,
  );
}

// ---------- 货架式商店 ----------

/** 当前正在谈的老板与货架光标。第一次进店会重置，出门再进来又是干净的。 */
let shopKey = '';
let shopSel = 0;
let shopSay = '';
let shopSayTone: 'plain' | 'good' | 'bad' = 'plain';
let shopFlash = -1;
let shopBought: Record<number, number> = {};

function shopEntryIcon(entry: ShopEntry): IconId {
  if (entry.kind === 'service') {
    if (entry.service === 'reveal') return 'sight';
    if (entry.service === 'cleanse') return 'mask';
    if (entry.service === 'pawn') return 'gold';
    if (entry.service === 'news') return 'lore';
    if (entry.service === 'travel') return 'stair';
    return 'divine';
  }
  if (entry.kind === 'weapon') return weaponIcon(entry.weapon);
  if (entry.kind === 'armor') return armorIcon(entry.armor);
  if (entry.kind === 'ring') return 'relic_ring';
  if (entry.kind === 'recipe') return 'lore';
  if (entry.kind !== 'item') return 'gold';
  if (entry.item === 'relic' && entry.relic) return RELIC_ICON[entry.relic];
  if (entry.item === 'material' && entry.material) return entry.material;
  return ITEM_ICON[entry.item] ?? 'gold';
}

function shopGearCompare(entry: ShopEntry): string {
  if (!state || (entry.kind !== 'weapon' && entry.kind !== 'armor')) return '';
  const p = state.player;
  const current = entry.kind === 'weapon' ? WEAPONS[p.weapon] : ARMORS[p.armor];
  const next = entry.kind === 'weapon' ? WEAPONS[entry.weapon] : ARMORS[entry.armor];
  const rows: { label: string; a: number; b: number; invert?: boolean }[] = entry.kind === 'weapon'
    ? [
        { label: '伤害', a: weaponDamage(p, p.weapon), b: weaponDamage(p, entry.weapon) },
        { label: '射程', a: WEAPONS[p.weapon].range, b: WEAPONS[entry.weapon].range },
        { label: '失控', a: WEAPONS[p.weapon].craze ?? 0, b: WEAPONS[entry.weapon].craze ?? 0, invert: true },
      ]
    : [
        { label: '减伤', a: armorDefense(p, p.armor), b: armorDefense(p, entry.armor) },
        { label: '失控', a: ARMORS[p.armor].craze ?? 0, b: ARMORS[entry.armor].craze ?? 0, invert: true },
      ];
  const statHtml = rows.map((row) => {
    const delta = row.b - row.a;
    const cls = delta === 0 ? 'same' : (delta > 0) !== Boolean(row.invert) ? 'better' : 'worse';
    const sign = delta > 0 ? `+${delta}` : `${delta}`;
    return `<div class="compare-stat"><span>${row.label}</span><b>${row.a}</b><i>→</i><b>${row.b}</b><em class="${cls}">${delta === 0 ? '不变' : sign}</em></div>`;
  }).join('');
  return `<div class="gear-compare">
    <div class="compare-head"><span>身上：${current.name}</span><span>选中：${next.name}</span></div>
    ${statHtml}
  </div>`;
}

function shopEntryOwned(entry: ShopEntry): boolean {
  if (!state) return false;
  const p = state.player;
  if (entry.kind === 'weapon') return p.weapons.includes(entry.weapon);
  if (entry.kind === 'armor') return p.armors.includes(entry.armor);
  if (entry.kind === 'ring') return p.ringInventory.includes(entry.ring) || p.rings.includes(entry.ring);
  return false;
}

/** 货架：一排排摆着货，每格带价签。上下左右看，选中了再谈。 */
function openShop(): void {
  if (!state) return;
  const m = merchantNear(state);
  if (!m || m.stock.length === 0) return;
  const p = state.player;
  const key = `${m.name ?? 'wanderer'}@${state.shopId ?? state.floor}`;
  if (key !== shopKey) {
    shopKey = key;
    shopSel = 0;
    shopSay = '';
    shopSayTone = 'plain';
    shopFlash = -1;
    shopBought = {};
  }
  if (shopSel >= m.stock.length) shopSel = 0;
  const shop = m.shopId ? SHOPS[m.shopId] : null;
  const accent = shop?.accent ?? '#a97f38';
  const cols = 4;

  const slots = m.stock
    .map((entry, i) => {
      const price = shopPrice(state!, entry);
      const owned = shopEntryOwned(entry);
      const bought = shopBought[i] ?? 0;
      const cls = ['shelf-slot'];
      if (i === shopSel) cls.push('on');
      if (owned) cls.push('sold');
      if (i === shopFlash) cls.push('bought');
      if (p.gold < price && !owned) cls.push('poor');
      return `<button class="${cls.join(' ')}" data-shop-slot="${i}" title="${describeShopEntry(entry).name}">
        <img src="${iconUrl(shopEntryIcon(entry))}" alt="" draggable="false">
        <span class="shelf-label">${describeShopEntry(entry).name}</span>
        <span class="shelf-price">${owned ? '已有' : `£ ${price}`}</span>
        ${bought > 0 && !owned ? `<span class="shelf-bought">已购 ×${bought}</span>` : ''}
      </button>`;
    })
    .join('');
  const pad = Math.max(0, Math.ceil(m.stock.length / cols) * cols - m.stock.length);
  const empties = Array.from({ length: pad }, () => '<div class="shelf-slot empty"></div>').join('');

  const entry = m.stock[shopSel];
  const info = describeShopEntry(entry);
  const price = shopPrice(state, entry);
  const owned = shopEntryOwned(entry);
  const afford = p.gold >= price && !owned;
  const action = owned
    ? '<span class="bag-on">你已经有一件了</span>'
    : `<button class="mini buy" data-buy="${shopSel}" ${afford ? '' : 'disabled'}>${afford ? `付 £${price}` : '金镑不够'}</button>`;

  const say = shopSay || m.greet || MERCHANT_GREET[state.turn % MERCHANT_GREET.length];
  const sexLabel = m.sex === 'female' ? '女' : m.sex === 'male' ? '男' : '看不清脸';
  const keeper = m.sprite
    ? `<img class="keeper-sprite" src="${spriteUrl(m.sprite)}" alt="" draggable="false">`
    : '<div class="keeper-sprite empty"></div>';

  showModal(
    `<div class="modal-head shop-head">
       <h1>${shop?.name ?? m.name ?? '神秘商人'}</h1>
       <p class="modal-sub">${m.name ?? '流动商人'} · ${sexLabel} · <span class="shop-gold-num">£ ${p.gold}</span></p>
     </div>
     <div class="modal-body shop2" style="--shop-accent:${accent}">
       <div class="shop2-keeper">
         ${keeper}
         <div class="keeper-meta">
           <span class="keeper-name">${m.name?.split(' · ')[0] ?? '商人'}</span>
           <span class="keeper-sex">${shop?.keeper ? `${sexLabel} · ${shop.name}老板` : sexLabel}</span>
         </div>
         <p class="keeper-line ${shopSayTone}">${say}</p>
       </div>
       <div class="shop2-main">
         <div class="shelf" data-shop-grid>
           <div class="shelf-row">${slots}${empties}</div>
         </div>
         <div class="shelf-detail">
           <div class="detail-head">
             <img class="detail-icon" src="${iconUrl(shopEntryIcon(entry))}" alt="" draggable="false">
             <div>
               <h3>${info.name}</h3>
               <p class="detail-sub">用途 · ${entry.kind === 'service' ? '服务' : entry.kind === 'weapon' ? '武器' : entry.kind === 'armor' ? '护甲' : '消耗品'}</p>
             </div>
             <span class="price-tag">£ ${price}</span>
           </div>
           <p class="detail-desc">${info.desc}</p>
           ${shopGearCompare(entry)}
           <div class="detail-action">${action}</div>
         </div>
       </div>
     </div>
     <div class="shop-foot">
       <span class="shop-hint">◀ ▶ 翻看 · ↑ ↓ 换行 · E / 回车 买下 · Esc 离开</span>
       <button class="primary" data-close>离开（Esc）</button>
     </div>`,
    null,
  );
}

/** 键盘在货架上来回走，别逼玩家一直摸鼠标。 */
function moveShopSel(delta: number): void {
  if (!state) return;
  const m = merchantNear(state);
  if (!m) return;
  const n = m.stock.length;
  shopSel = ((shopSel + delta) % n + n) % n;
  shopSay = '';
  openShop();
}

function buyShopSel(): void {
  if (!state) return;
  const m = merchantNear(state);
  if (!m) return;
  const entry = m.stock[shopSel];
  if (!entry) return;
  const price = shopPrice(state, entry);
  const name = describeShopEntry(entry).name;
  const shopBefore = state.shopId;
  const ok = buyFromMerchant(state, shopSel);
  let toast: { text: string; tone: 'good' | 'bad' } | null = null;
  if (ok) {
    shopBought[shopSel] = (shopBought[shopSel] ?? 0) + 1;
    shopSay = m.thanks ?? '「拿好，别在街上晃太久。」';
    shopSayTone = 'good';
    shopFlash = shopSel;
    toast = { text: `-£${price} · ${name} ${entry.kind === 'service' ? '已办妥' : '已放进背包'}`, tone: 'good' };
  } else {
    shopSay = state.player.gold < price ? '「差得不是一点。去下面挣了再来。」' : '「这个你带不走。」';
    shopSayTone = 'bad';
    toast = {
      text: state.player.gold < price ? `还差 £${price - state.player.gold}` : '买不了这一件',
      tone: 'bad',
    };
  }
  updateHud();
  // 买旧档案会直接摊开报纸；雇车则会换地图，不能重绘已经不存在的商店。
  if (state.pendingLore !== null) {
    checkLore();
    return;
  }
  if (state.shopId !== shopBefore) {
    hideModal();
    fitCanvas();
    showShopCurtain(null);
    return;
  }
  if (!modal.hidden) openShop();
  // 面板会整块重绘，回执必须等重绘之后再挂上去
  if (toast) shopToast(toast.text, toast.tone);
}

/** 交易回执：一行小字从货架底下冒出来，买没买到一眼就看见。 */
function shopToast(text: string, tone: 'good' | 'bad'): void {
  const host = modalCard.querySelector('.shop2-main');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `shop-toast ${tone}`;
  el.textContent = text;
  host.appendChild(el);
  window.setTimeout(() => el.remove(), 1600);
}

// 弹窗内按钮统一委托：关闭 / 用物品 / 买货 / 喝药 / 选晋升路线
modalCard.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  // 选人 / 回标题发生在开局之前，那时 state 还是空的，要放在守卫前面
  const bgBtn = t.closest<HTMLElement>('[data-background]');
  if (bgBtn) {
    startRun(bgBtn.getAttribute('data-background') as BackgroundId);
    return;
  }
  const back = t.closest('[data-back]');
  if (back) {
    showTitle();
    return;
  }
  if (!state) return;
  const close = t.closest('[data-close]');
  if (close) {
    hideModal();
    return;
  }
  const path = t.closest<HTMLElement>('[data-path]');
  if (path) {
    const id = path.getAttribute('data-path') as SkillId;
    choosePath(state, id);
    hideModal();
    updateHud();
    return;
  }
  const loreBtn = t.closest<HTMLElement>('[data-lore-read]');
  if (loreBtn) {
    openLore(loreBtn.getAttribute('data-lore-read') as LoreId);
    return;
  }
  const tab = t.closest<HTMLElement>('[data-bag-tab]');
  if (tab) {
    bagTab = tab.getAttribute('data-bag-tab') as BagTab;
    bagSel = '';
    openInventory();
    return;
  }
  const sel = t.closest<HTMLElement>('[data-bag-select]');
  if (sel) {
    bagSel = sel.getAttribute('data-bag-select') as string;
    openInventory();
    return;
  }
  const useRelicBtn = t.closest<HTMLElement>('[data-relic-use]');
  if (useRelicBtn) {
    const id = useRelicBtn.getAttribute('data-relic-use') as RelicId;
    if (state) {
      useRelic(state, id);
      updateHud();
      openInventory();
    }
    return;
  }
  const stashBtn = t.closest<HTMLElement>('[data-relic-stash]');
  if (stashBtn) {
    const id = stashBtn.getAttribute('data-relic-stash') as RelicId;
    if (state) {
      stashRelic(state, id);
      updateHud();
      openInventory();
    }
    return;
  }
  const takeBtn = t.closest<HTMLElement>('[data-relic-take]');
  if (takeBtn) {
    const id = takeBtn.getAttribute('data-relic-take') as RelicId;
    if (state) {
      takeRelic(state, id);
      updateHud();
      openInventory();
    }
    return;
  }
  const upBtn = t.closest<HTMLElement>('[data-upgrade]');
  if (upBtn) {
    const id = upBtn.getAttribute('data-upgrade') as string;
    if (state && buyHubUpgrade(state, id)) {
      openHub();
      updateHud();
    }
    return;
  }
  const craftBtn = t.closest<HTMLElement>('[data-craft]');
  if (craftBtn) {
    const id = craftBtn.getAttribute('data-craft') as string;
    const ok = craft(state, id);
    updateHud();
    if (ok) openInventory();
    return;
  }
  const blindBtn = t.closest<HTMLElement>('[data-blind-brew]');
  if (blindBtn) {
    // 失败也要刷新，否则"材料不够"只进了日志数据，没进日志面板
    const ok = blindBrew(state);
    updateHud();
    if (ok) {
      syncPhaseUI();
      if (state.phase === 'playing') openInventory();
    }
    return;
  }
  const unequipWeaponBtn = t.closest('[data-unequip-weapon]');
  if (unequipWeaponBtn) {
    if (unequipWeapon(state)) { openInventory(); updateHud(); }
    return;
  }
  const unequipArmorBtn = t.closest('[data-unequip-armor]');
  if (unequipArmorBtn) {
    if (unequipArmor(state)) { openInventory(); updateHud(); }
    return;
  }
  const dropItemBtn = t.closest<HTMLElement>('[data-drop-item]');
  if (dropItemBtn) {
    if (dropInventoryItem(state, dropItemBtn.dataset.dropItem as ItemKind)) { openInventory(); updateHud(); }
    return;
  }
  const dropMaterialBtn = t.closest<HTMLElement>('[data-drop-material]');
  if (dropMaterialBtn) {
    if (dropInventoryItem(state, 'material', dropMaterialBtn.dataset.dropMaterial as MaterialId)) { openInventory(); updateHud(); }
    return;
  }
  if (t.closest('[data-drop-potion]')) {
    if (dropPotion(state)) { openInventory(); updateHud(); }
    return;
  }
  const dropWeaponBtn = t.closest<HTMLElement>('[data-drop-weapon]');
  if (dropWeaponBtn) {
    if (dropWeapon(state, dropWeaponBtn.dataset.dropWeapon as WeaponId)) { openInventory(); updateHud(); }
    return;
  }
  const dropArmorBtn = t.closest<HTMLElement>('[data-drop-armor]');
  if (dropArmorBtn) {
    if (dropArmor(state, dropArmorBtn.dataset.dropArmor as ArmorId)) { openInventory(); updateHud(); }
    return;
  }
  const dropRelicBtn = t.closest<HTMLElement>('[data-drop-relic]');
  if (dropRelicBtn) {
    dropRelic(state, dropRelicBtn.dataset.dropRelic as RelicId);
    openInventory(); updateHud();
    return;
  }
  const equipRingBtn = t.closest<HTMLElement>('[data-equip-ring]');
  if (equipRingBtn) {
    if (equipRing(state, equipRingBtn.dataset.equipRing as RingId, Number(equipRingBtn.dataset.ringSlot))) { openInventory(); updateHud(); }
    return;
  }
  const unequipRingBtn = t.closest<HTMLElement>('[data-unequip-ring]');
  if (unequipRingBtn) {
    if (unequipRing(state, Number(unequipRingBtn.dataset.unequipRing))) { openInventory(); updateHud(); }
    return;
  }
  const dropRingBtn = t.closest<HTMLElement>('[data-drop-ring]');
  if (dropRingBtn) {
    if (dropRing(state, dropRingBtn.dataset.dropRing as RingId)) { openInventory(); updateHud(); }
    return;
  }
  const wsel = t.closest<HTMLElement>('[data-equip-weapon]');
  if (wsel) {
    const id = wsel.getAttribute('data-equip-weapon') as WeaponId;
    if (equipWeapon(state, id)) {
      openInventory();
      updateHud();
    }
    return;
  }
  const asel = t.closest<HTMLElement>('[data-equip-armor]');
  if (asel) {
    const id = asel.getAttribute('data-equip-armor') as ArmorId;
    if (equipArmor(state, id)) {
      openInventory();
      updateHud();
    }
    return;
  }
  const use = t.closest<HTMLElement>('[data-use-item]');
  if (use) {
    const kind = use.getAttribute('data-use-item') as ItemKind;
    act(() => {
      if (state) useItem(state, kind);
    });
    if (!modal.hidden) openInventory();
    return;
  }
  const slot = t.closest<HTMLElement>('[data-shop-slot]');
  if (slot) {
    shopSel = Number(slot.getAttribute('data-shop-slot'));
    shopSay = '';
    shopFlash = -1;
    openShop();
    return;
  }
  const buy = t.closest<HTMLElement>('[data-buy]');
  if (buy) {
    shopSel = Number(buy.getAttribute('data-buy'));
    buyShopSel();
    return;
  }
  const drink = t.closest('[data-drink]');
  if (drink) {
    act(() => {
      if (state) drinkPotion(state);
    });
    if (!modal.hidden) openInventory();
  }
});

// 快捷物品栏：点消耗品直接使用，点背包按钮打开面板
$('#invbar').addEventListener('click', (e) => {
  if (!state || state.phase !== 'playing') return;
  const t = e.target as HTMLElement;
  const bag = t.closest('[data-open-bag]');
  if (bag) {
    openInventory();
    return;
  }
  const use = t.closest<HTMLElement>('[data-use-item]');
  if (use) {
    const kind = use.getAttribute('data-use-item') as ItemKind;
    act(() => {
      if (state) useItem(state, kind);
    });
  }
});

// ---------- 输入 ----------

const SKILL_KEYS = ['1', '2', '3', '4', '5', '6'];

$('#zoom-in').addEventListener('click', () => setMapZoom(mapZoom + ZOOM_STEP));
$('#zoom-out').addEventListener('click', () => setMapZoom(mapZoom - ZOOM_STEP));

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  // 缩放不受弹窗限制，任何界面下都能调
  if (e.ctrlKey || e.metaKey) {
    if (key === '=' || key === '+') {
      e.preventDefault();
      setMapZoom(mapZoom + ZOOM_STEP);
      return;
    }
    if (key === '-') {
      e.preventDefault();
      setMapZoom(mapZoom - ZOOM_STEP);
      return;
    }
    if (key === '0') {
      e.preventDefault();
      setMapZoom(1);
      return;
    }
  }

  if (!modal.hidden) {
    // 货架开着时，方向键就是在货架之间走，回车就是付钱
    if (modalCard.querySelector('[data-shop-grid]')) {
      const k = e.key.toLowerCase();
      const step: Record<string, number> = {
        arrowleft: -1,
        a: -1,
        arrowright: 1,
        d: 1,
        arrowup: -4,
        w: -4,
        arrowdown: 4,
        s: 4,
      };
      if (step[k] !== undefined) {
        e.preventDefault();
        moveShopSel(step[k]);
        return;
      }
      if (k === 'enter' || k === ' ' || k === 'e') {
        e.preventDefault();
        buyShopSel();
        return;
      }
      if (k === 'escape') {
        hideModal();
        return;
      }
    }
    if (e.key === 'Escape' && modalPrimary === null) {
      // 转职面板必须选一条，不能 Esc 逃掉
      if (state && state.player.pendingChoice !== null) return;
      hideModal();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      modalPrimary?.();
    }
    return;
  }
  if (!state || state.phase !== 'playing') return;

  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();

  if (k === 'escape') {
    targeting = null;
    updateHud();
    return;
  }

  if (targeting && (k === 'enter' || k === 'escape')) {
    targeting = null;
    updateHud();
    return;
  }

  if (k === 'arrowup' || k === 'w') return doMove(0, -1);
  if (k === 'arrowdown' || k === 's') return doMove(0, 1);
  if (k === 'arrowleft' || k === 'a') return doMove(-1, 0);
  if (k === 'arrowright' || k === 'd') return doMove(1, 0);
  if (k === ' ' || k === '.') return act(() => waitTurn(state as GameState));
  if (k === 'e' || k === '>') {
    enterOrDescend();
    return;
  }
  if (k === 'q') {
    ascendRun();
    return;
  }
  if (k === 'i') {
    openInventory();
    return;
  }
  if (k === 'l') {
    bagTab = 'lore';
    bagSel = '';
    openInventory();
    return;
  }
  if (k === 'f') {
    if (merchantNear(state)) openShop();
    return;
  }
  if (k === 'r') {
    act(() => {
      if (state) searchArea(state);
    });
    return;
  }
  if (k === 'b') {
    if (state.floor === 0) openHub();
    return;
  }

  const idx = SKILL_KEYS.indexOf(k);
  if (idx >= 0) {
    const list = availableSkills(state);
    if (idx < list.length) selectSkill(list[idx].id);
  }
});

function doMove(dx: number, dy: number): void {
  if (!state) return;
  targeting = null;
  const beforeShop = state.shopId;
  act(() => {
    if (state) movePlayer(state, dx, dy);
  });
  if (state && state.shopId !== beforeShop) showShopCurtain(state.shopId);
}

/** E：在街上推门，在店里出门，在街心石阶上往下。 */
function enterOrDescend(): void {
  if (!state) return;
  if (state.floor === 0) {
    if (state.shopId !== null) {
      leaveRun();
      return;
    }
    const door = doorNear(state);
    if (door?.shopId) {
      const shopId = door.shopId;
      act(() => {
        if (state) enterShop(state, shopId);
      });
      if (state.shopId === shopId) showShopCurtain(shopId);
      return;
    }
  }
  descendRun();
}

canvas.addEventListener('mousemove', (e) => {
  hover = renderer.toTile(e.clientX, e.clientY);
});
canvas.addEventListener('mouseleave', () => {
  hover = null;
});

canvas.addEventListener('click', (e) => {
  if (!state) return;
  const cell = renderer.toTile(e.clientX, e.clientY);
  if (!cell) return;

  if (targeting) {
    const skillId = targeting;
    const valid = skillTargets(state, skillId).some((c) => c.x === cell.x && c.y === cell.y);
    if (!valid) return;
    targeting = null;
    flashSkill(skillId);
    act(() => {
      if (state) useSkill(state, skillId, cell);
    });
    return;
  }

  const dx = cell.x - state.player.x;
  const dy = cell.y - state.player.y;
  if (Math.abs(dx) + Math.abs(dy) === 1) doMove(dx, dy);
});

// 触屏方向键
const dpad = document.createElement('div');
dpad.className = 'dpad';
dpad.innerHTML = `
  <button data-dir="up" aria-label="上">▲</button>
  <button data-dir="left" aria-label="左">◀</button>
  <button data-dir="wait" aria-label="等待">·</button>
  <button data-dir="right" aria-label="右">▶</button>
  <button data-dir="down" aria-label="下">▼</button>
`;
document.querySelector('.stage')?.appendChild(dpad);
dpad.addEventListener('pointerdown', (e) => {
  const target = e.target as HTMLElement;
  const dir = target.dataset.dir;
  if (!dir) return;
  e.preventDefault();
  if (dir === 'up') doMove(0, -1);
  else if (dir === 'down') doMove(0, 1);
  else if (dir === 'left') doMove(-1, 0);
  else if (dir === 'right') doMove(1, 0);
  else if (state) act(() => waitTurn(state as GameState));
});

// ---------- 小地图 ----------

const mini = $<HTMLCanvasElement>('#minimap');
let miniTurn = -1;
let miniFloor = -1;

/** 把整层缩成一张小图，只画走过的地方；门和楼梯给足对比度。 */
function drawMinimap(): void {
  if (!state) return;
  // 生活区整条街都看得见，小地图只会挡住店门，收起来
  if (state.floor === 0) {
    mini.style.display = 'none';
    miniTurn = -1;
    miniFloor = -1;
    return;
  }
  mini.style.display = 'block';
  if (state.turn === miniTurn && state.floor === miniFloor) return;
  miniTurn = state.turn;
  miniFloor = state.floor;

  const map = state.map;
  const cell = 5;
  const W = map.w * cell;
  const H = map.h * cell;
  if (mini.width !== W || mini.height !== H) {
    mini.width = W;
    mini.height = H;
    mini.style.width = `${W}px`;
    mini.style.height = `${H}px`;
  }
  const ctx = mini.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#070605';
  ctx.fillRect(0, 0, W, H);

  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      if (!state.seen[i]) continue;
      const tile = map.tiles[i];
      const lit = state.visible[i] === 1;
      const px = x * cell;
      const py = y * cell;
      if (tile.kind === 'wall' || tile.kind === 'facade') {
        ctx.fillStyle = lit ? '#4a4036' : '#2a241d';
        ctx.fillRect(px, py, cell, cell);
      } else if (tile.kind === 'counter' || tile.kind === 'shelf') {
        ctx.fillStyle = lit ? '#7c5a33' : '#453218';
        ctx.fillRect(px, py, cell, cell);
      } else if (tile.kind === 'street') {
        ctx.fillStyle = lit ? '#6b6152' : '#3a352c';
        ctx.fillRect(px, py, cell, cell);
      } else if (tile.kind === 'door') {
        // 门：铜色门框 + 中间一道暗缝，远看也认得出是门
        ctx.fillStyle = lit ? '#d9a15c' : '#8a6a41';
        ctx.fillRect(px, py, cell, cell);
        ctx.fillStyle = '#241a10';
        const vertical = !isWalkable(map, x - 1, y) && !isWalkable(map, x + 1, y);
        if (vertical) ctx.fillRect(px + cell / 2 - 1, py, 2, cell);
        else ctx.fillRect(px, py + cell / 2 - 1, cell, 2);
      } else if (tile.kind === 'stairs') {
        ctx.fillStyle = lit ? '#8fc7d8' : '#4e7783';
        ctx.fillRect(px, py, cell, cell);
        ctx.fillStyle = '#0b1114';
        ctx.fillRect(px + 1, py + 2, cell - 2, 1);
        ctx.fillRect(px + 1, py + cell - 3, cell - 2, 1);
      } else {
        ctx.fillStyle = lit ? '#9a8f78' : '#4f473c';
        ctx.fillRect(px, py, cell, cell);
      }
    }
  }

  // 商人：走过就记住，金色方块 + 黑边
  for (const m of state.merchants) {
    if (!state.seen[m.y * map.w + m.x]) continue;
    ctx.fillStyle = '#0b0906';
    ctx.fillRect(m.x * cell - 1, m.y * cell - 1, cell + 2, cell + 2);
    ctx.fillStyle = '#e0bd6c';
    ctx.fillRect(m.x * cell, m.y * cell, cell, cell);
  }

  // 敌人：只有当前能看见的才画
  for (const e of state.enemies) {
    const i = e.y * map.w + e.x;
    if (state.visible[i] !== 1) continue;
    ctx.fillStyle = '#241110';
    ctx.fillRect(e.x * cell - 1, e.y * cell - 1, cell + 2, cell + 2);
    ctx.fillStyle = e.kind === 'collector' ? '#e86a50' : '#c1493c';
    ctx.fillRect(e.x * cell, e.y * cell, cell, cell);
  }

  // 玩家：亮点 + 金色描边
  const p = state.player;
  ctx.fillStyle = '#f6efdd';
  ctx.fillRect(p.x * cell, p.y * cell, cell, cell);
  ctx.fillStyle = '#e0bd6c';
  ctx.fillRect(p.x * cell - 1, p.y * cell - 1, cell + 2, 1);
  ctx.fillRect(p.x * cell - 1, p.y * cell + cell, cell + 2, 1);
  ctx.fillRect(p.x * cell - 1, p.y * cell - 1, 1, cell + 2);
  ctx.fillRect(p.x * cell + cell, p.y * cell - 1, 1, cell + 2);
}

// ---------- 渲染循环 ----------

function frame(time: number): void {
  if (state) {
    renderer.draw(state, {
      time,
      preview: targeting ? skillTargets(state, targeting) : [],
      targeting: targeting !== null,
      hover,
    });
    drawMinimap();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

showTitle();

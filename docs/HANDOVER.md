# 交接文档 HANDOVER

> 最后更新：2026-12-19

## 1. 项目用途与完成度

**项目名**：`lotm-pixel-dungeon`（诡秘灰雾之下 · 网页版）

《诡秘之主》主题的网页像素地牢原型。以 Canvas 即时渲染，包含地图生成、视野、六途径职业、装备/物品、商店、进阶、存档元进度等系统。

**当前规模**：`src/` 共 25 个文件、约 15,600 行（含 1,203 行单元测试）。

| 文件 | 行数 | 职责 |
|---|---|---|
| `src/core/game.ts` | 2765 | 主游戏循环与状态机 |
| `src/main.ts` | 2017 | 入口、UI 与输入 |
| `src/render/sprites.ts` | 1390 | 精灵绘制 |
| `src/test/core.test.ts` | 1203 | 单元测试 |
| `src/render/renderer.ts` | 1070 | 主渲染 |
| `src/render/icons.ts` | 898 | 图标 |
| `src/render/actor.ts` | 676 | 角色绘制 |
| `src/core/effects.ts` | 412 | 效果系统 |
| `src/core/types.ts` | 393 | 类型定义 |
| `src/render/tiles.ts` | 335 | 地块绘制 |
| `src/data/shop.ts` | 332 | 商店 |
| `src/core/dungeon.ts` | 329 | 地图生成 |
| `src/data/pathways.ts` | 310 | 六途径数据 |
| `src/render/weaponArt.ts` | 141 | 武器外观 |
| `src/data/gear.ts` | 147 | 装备 |
| `src/data/lore.ts` | 118 | 世界观文本 |
| `src/data/backgrounds.ts` | 108 | 背景 |
| `src/data/promotion.ts` | 101 | 进阶 |
| `src/core/meta.ts` | 110 | 元进度/存档 |
| `src/data/recipes.ts` | 73 | 合成配方 |
| `src/core/fov.ts` | 70 | 视野 |
| `src/data/floors.ts` | 64 | 楼层配置 |
| `src/data/items.ts` | 62 | 物品 |
| `src/data/text.ts` | 54 | 文案 |
| `src/core/rng.ts` | 29 | 随机数 |

**完成度**：网页版原型可运行、可构建、有单元测试。美术资源仍处于「AI 生图定调 + 程序化动画」的中间阶段（详见第 6 节）。

## 2. 安装与启动

环境要求：Node.js 18+（建议 20+）、npm。

```bash
# 安装依赖
npm install

# 开发模式（端口 5173）
npm run dev
# 打开 http://localhost:5173

# 生产构建（先 tsc --noEmit 类型检查，再 vite build）
npm run build

# 预览构建产物（端口 4173）
npm run preview

# 单元测试
npm run test
```

技术栈：Vite 6 + TypeScript 5.7 + Vitest 2，无后端、无数据库。

## 3. 目录结构

```
E:\ai类工具\地牢
├─ index.html              入口 HTML
├─ package.json            依赖与脚本
├─ vite.config.ts          Vite 配置
├─ tsconfig.json           TS 配置
├─ public/                 静态资源（8 个文件，约 0.5 MB）
├─ src/
│  ├─ main.ts              入口 / UI / 输入
│  ├─ style.css            UI 样式（2350 行）
│  ├─ core/                游戏核心：game / dungeon / fov / effects / meta / rng / types
│  ├─ render/              渲染层：renderer / actor / tiles / sprites / icons / weaponArt
│  ├─ data/                数据层：pathways / gear / items / floors / lore / shop / recipes / promotion / backgrounds / text
│  └─ test/                单元测试
├─ dist/                   构建产物（已 gitignore）
├─ 发布/                   桌面/安卓发布包与预览图（已 gitignore，约 393 MB）
├─ 美术资源/                AI 生成的美术源文件
├─ 验证截图/                调试截图（已 gitignore）
└─ docs/HANDOVER.md        本文档
```

**注意**：Java 版 Shattered Pixel Dungeon 改皮源码**不在本仓库**，位于 `E:\shpd-web`（独立 git 仓库，分支 `main`）。本仓库是它的网页版衍生原型。

## 4. 环境变量清单

本项目为纯前端，**运行时不读取任何环境变量**，无 `.env` 依赖。

若后续要让出图流程自动化，需要以下变量（仅占位，请勿提交真实值）：

| 变量名 | 占位值 | 说明 |
|---|---|---|
| `XG_API_KEY` | `<YOUR_XG_API_KEY>` | 小怪 API 鉴权密钥，形如 `sk-xg-...` |
| `XG_BASE_URL` | `https://www.xiaoguai123.com/v1` | 出图服务基址（实际使用见第 5 节） |
| `XG_MODEL` | `nano-banana-3` | 默认图生图模型 |

`.gitignore` 已排除 `.env` 与 `.env.*`，仅允许 `.env.example` 入库。

## 5. 已接入的出图 / 第三方 API

### 5.1 服务概览

| 项 | 值 |
|---|---|
| 服务商 | 小怪 API（`xiaoguai123.com`），OpenAI 风格兼容网关 |
| Base URL | `https://www.xiaoguai123.com/v1` |
| 已用模型 | `nano-banana-3`（图生图主力）、`seedream-5.5`、`gpt-image-2.6` |
| 鉴权方式 | HTTP Header：`Authorization: Bearer <XG_API_KEY>` |
| 计费 | 按次计费，套餐 500 次系列共享；同步调用 1 次，部分异步任务按 3 次（`requested_units`） |
| 当前是否真跑通 | **是**。同步 200 与异步 202→轮询两条链路均已验证出图 |

### 5.2 接口与请求示例

**图生图（同步）**

```
POST {BASE_URL}/images/edits
Content-Type: multipart/form-data
Authorization: Bearer <XG_API_KEY>

model=nano-banana-3
prompt=<提示词>
image=@ref.png
n=1
```

成功响应（HTTP 200）：

```json
{
  "data": [
    { "url": "https://www.xiaoguai123.com/media/xxxx.png" }
  ]
}
```

**异步（任务队列）**

当服务端返回 HTTP 202 时：

```json
{
  "task_id": "fb0393b7-3425-471b-bec4-144ba60bea26",
  "status": "processing",
  "usage": { "unit": "次", "requested_units": 3, "reserved_units": 3 }
}
```

轮询：

```
GET {BASE_URL}/images/async/{task_id}
Authorization: Bearer <XG_API_KEY>
```

`status` 变为 `completed` 后从返回的 `url` 下载图片。

### 5.3 调用代码位置

脚本位于 **`E:\shpd-web\tools\pixfx\style_transfer\`**（跨仓库依赖，未复制到本仓库）：

| 脚本 | 用途 |
|---|---|
| `xg_gen.ps1` | 主生成入口，`-Key -PromptFile -Refs -Out` |
| `xg_poll.ps1` | 轮询异步任务，`-Key -TaskId -Out` |
| `xg_edits.ps1` | `/images/edits` 直连封装 |
| `xg_img2img.ps1` | 图生图备选通道 |
| `xg_chat_img.ps1` | 走 chat 接口出图的备选通道 |
| `crop_cell.ps1` | 从图集裁出单只作为参考图 |
| `quantize_palette.ps1` | 125 色中位切分调色板量化（定稿必经步骤） |
| `pixel_hardness.ps1` | 像素质感验收（纯色块占比、过渡色比例） |
| `measure_ratio.ps1` | 头身比测量验收 |
| `batch_idle.ps1` | 批量生成「待机 4 帧」，含异步自动轮询 |

### 5.4 生成结果保存路径

| 类型 | 路径 |
|---|---|
| API 原始出图 | `E:\shpd-web\tools\pixfx\style_transfer\gen\*.png` |
| 裁切参考图 | `E:\shpd-web\tools\pixfx\style_transfer\anim_ref_*.png` |
| 量化成品（预览） | `E:\ai类工具\地牢\发布\预览\Q版风格\*.png`（已 gitignore） |
| 图集源文本 | `E:\shpd-web\tools\pixfx\*.txt`（80px 网格 ASCII 美术） |

### 5.5 出图规范（定稿流程）

1. **生成**：以已定稿的 125 色图集作为 `ref`，提示词固定写入 2 头身、平涂、粗描边、光源不重复等硬约束。
2. **量化**：`quantize_palette.ps1 -Colors 125`，**不缩放、不改分辨率**，只压过渡色。
3. **验收**：纯色块占比 ≥90%、过渡色 ≈0%、头身比落在基准区间。
4. **动画**：先 `crop_cell.ps1` 裁出单只，再一次调用生成 4 帧待机；除已有光源与布片外禁止新增任何元素。

## 6. 已知问题

1. **发布物未入库**：`发布/` 共约 393 MB，含超过 50 MB 的单文件（`诡秘灰雾之下-Windows.zip` 96.9 MB、`runtime/lib/modules` 96.2 MB、`desktop-3.3.8.jar` 51.6 MB、安卓 apk 34.6 MB），已全部 gitignore。这些都是 Java 桌面版产物，不属于网页版仓库。
2. **双仓库结构**：游戏逻辑有两套——网页版（本仓库）与 Java 改皮版（`E:\shpd-web`）。改皮、图集、构建脚本都在后者，交接时需要一并移交。
3. **异步任务必须轮询**：服务端会间歇返回 HTTP 202，`xg_gen.ps1` 只负责提交，必须用 `xg_poll.ps1` 取图后再量化。`batch_idle.ps1` 已加入自动轮询与失败抛出，但早期版本会静默中断。
4. **量化性能**：`quantize_palette.ps1` 为纯 PowerShell 逐像素 LUT，2720×1530 单张约 40 秒；批量生成时为主要瓶颈。
5. **待机动画未全部完成**：第三批 6 只已完成；第四批完成 1-4（格 4 的量化因进程异常中断，需重跑）；第四批 5-6、第五批 6 只尚未生成。
6. **生图额度**：套餐 500 次共享，已消耗约 50 次。

## 7. 下一步待办

1. 补齐第四批 5-6、第五批 6 只的待机 4 帧，并对第四批格 4 重新执行量化。
2. 六职业角色形象定稿（当前为「神秘诡异版」待确认）。
3. 补行走 / 攻击 / 受击 / 死亡帧，统一为固定帧数与格位映射。
4. 将定稿图集接入网页版 `src/render/sprites.ts` 与 `src/render/actor.ts`。
5. 补充 `README.md`、构建脚本说明，以及出图脚本从 `E:\shpd-web` 迁入本仓库（或改为 submodule）。
6. 建立 CI：`npm run build` + `npm run test`。

## 8. 配套仓库与美术索引

| 仓库 | 内容 |
|---|---|
| https://github.com/weiaitao05/lotm-pixel-dungeon | **本仓库**：网页版原型（TypeScript + Vite） |
| https://github.com/weiaitao05/shpd-lotm | Java 改皮源码、80px 图集、出图脚本、**全部定稿美术预览** |

美术入口：`shpd-lotm` 仓库的 `docs/ART-PIPELINE.md`，包含

- 完整管线（AI 生成 → 125 色量化 → 单帧裁切 → 待机 4 帧 → 80px 图集 → 装机）
- 风格锁定表（头身比、色块、描边、配色、光源唯一性、禁止项）
- 已定稿内容：**5 批 × 6 只 = 30 只怪物** + **6 个职业角色**，预览图在 `art/preview/`
- 已装机图集：`dm100 / guard / tengu / necromancer / swarm / spectral_necromancer` 及六个职业
- 待机动画进度：第一/二/三批各 6/6 完成；第四批 3/6；第五批 0/6
- 复现命令与踩坑记录

**注意版本差异**：目前只有上述 6 个怪物完成 80px 替换，`rat / gnoll / brute / monk` 等仍是旧 40px 图集；新出的 30 只怪物形象尚未装进游戏。


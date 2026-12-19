# 《诡秘灰雾之下》整体重制规格（Spec）

## 0. 结论先行
现有项目是 Shattered Pixel Dungeon 3.3.8 的换皮版：名词换了，机制、美术、界面仍是原版。
本次重制不再做“改名字”，而是按《诡秘之主》维多利亚蒸汽朋克世界观重建
**界面信息、资源循环、消耗品、环境美术、技能机制、初始装备、敌人表现** 七个层面。
一次交付、一次构建、一次发布，不中途停。

代码根目录：`E:\shpd-web`（Java + LibGDX，桌面 + 安卓）
工作/发布目录：`e:\ai类工具\地牢`

---

## 1. 世界观与美术基线
- 时代：维多利亚末期，煤气灯、铸铁、黄铜、煤烟、灰雾、砖石街道。
- 地点：灰雾笼罩的雾都与其地下秘域，不再是“地牢/下水道/监狱”的石砖地牢。
- 色调：暖煤气灯琥珀 + 冷灰雾蓝绿 + 锈铁褐 + 黄铜金；高光偏暖，阴影偏青灰。
- 六条途径（沿用现有职业映射）：
  - WARRIOR = 水手（风暴/海洋/咸雾）
  - MAGE = 占卜家（灵性/预知/灰雾）
  - ROGUE = 偷盗者（阴影/错位/窃取）
  - HUNTRESS = 收尸人（死亡/魂火/埋葬）
  - DUELIST = 律师（判词/规则/庭辩）
  - CLERIC = 歌颂者（圣咏/太阳/净化）

---

## 2. 术语总表（全局替换，按“长词优先”顺序执行）
作用范围：`core/src/main/assets/messages/**/*_zh.properties` 的所有 `=` 右侧值。

| 旧 | 新 |
|---|---|
| 像素地牢 | 诡秘灰雾之下 |
| 魔法武器 | 非凡武器 |
| 魔法能量 / 魔力 / 魔能 | 灵性 |
| 魔法斗篷 | 非凡斗篷 |
| 魔法装置 | 神秘装置 |
| 魔法钥匙 | 非凡钥匙 |
| 魔法 | 神秘学 |
| 力量药剂 | 序列晋升药剂 |
| 力量（属性/需求） | 灵性 |
| 充能（名词/动词） | 灵性 |
| 灵性充能（卷轴名） | 灵性回响（先单独替换，避免重复） |
| 地牢 | 秘域 |
| 饥饿 / 饱腹度 / 饱腹感 | 灵性枯竭 / 灵性 |
| 食物 | 灵性补给 |
| 种子 | 灵性晶种 |
| 种植 | 培育 |
| 植物 | 灵植 |
| 水袋 | 灵性容器 |
| 露珠 | 灵性凝露 |
| 收集（露珠语境） | 汲取 |

注意：
- 只替换值，不动键名。
- 保留 `%d`、`%s`、`%%`、`_下划线_`、`\n` 等格式符。
- 特殊句（饥饿描述、水袋描述、种子描述）在批量替换后逐条改写为世界观文案。

术语改写后必须逐文件抽查：
`items_zh.properties`、`actors_zh.properties`、`plants_zh.properties`、
`levels_zh.properties`、`ui_zh.properties`、`windows_zh.properties`、
`misc_zh.properties`、`journal_zh.properties`、`scenes_zh.properties`。

---

## 3. 界面：灵性条 + 污染条（用户反复强调）
### 3.1 `actors/hero/Hero.java`
新增只读方法（`Hunger` 已 import）：
```java
public int spiritValue();      // 0~100，由 Hunger.level 反算
public float spiritPercent();  // 0~1
public static int spiritMax(); // 100
```
映射：`灵性% = 1 - Hunger.hunger() / Hunger.STARVING`。
当 `Hunger` 不存在（教学层/保险库）视为 100%。

### 3.2 `ui/StatusPane.java`
- 状态栏高度由 38 提升到 **46**（两种模式一致），`bg.size(..., 46)`。
- 底部新增两行 2px 彩色条（`ColorBlock`，无需新贴图）：
  - 第一行：**灵性**，紫色 `0xFF8A6CFF`，底 `0xFF241E30`，文字 `灵性 82`。
  - 第二行：**污染**，洋红 `0xFFD23A6B`，底 `0xFF2A1420`，文字 `污染 1/3`。
- 布局：`y+38`、`y+42`，标签 0.5 倍像素字，条从 `x+20` 到面板右缘 `-2`。
- `update()` 每帧刷新条宽与数字；污染 ≥1 时文字变红提示。
- `alpha(float)` 同步新元素透明度。

### 3.3 `scenes/GameScene.java`
`status.setRect(..., uiCamera.height-39-insets.bottom, ...)` 中的 `39` 改为 `46`，
避免状态栏增高后被屏幕下缘裁掉。

### 3.4 `windows/WndHero.java`（StatsTab）
在“力量/生命/经验”之后新增四行：
- `灵性`：`hero.spiritValue()%`
- `污染`：`Pollution.count(hero)/Pollution.MAX`
- `魔药`：背包中 `Potion` 实例总数量
- `灵性材料`：背包中 `Seed` 实例总数量
高度仍在 120 内，无需滚动。

---

## 4. 消耗品与资源循环重做
### 4.1 魔药饮用白圈
问题来源：`items/potions/Potion.java:362` 调用 `MysteriesAura.skill()`，
其 `CircleArc` 颜色取自 `CORE`（近白色），形成白色圆环。

修改：
- `effects/MysteriesAura.java` 新增 `auraColor(style)`（高饱和调色板），
  `skill/ground/rise` 改用 `auraColor`。
- 新增 `mist(Char, style)`：只喷 `MysteriesBolt.Tint` 粒子 + 一次小 `Flare`，**不画圆环**。
- `Potion.drink()` 改调 `MysteriesAura.mist(hero, mysteriesStyle())`。

### 4.2 食物 → 灵性补给
- `items/food/Food.java`：动作 `AC_EAT` 保留键名，仅文案改为“汲取”；
  `SpellSprite.FOOD` 改为 `SpellSprite.HEAL` 风格的灵性吸收表现（无食物图标）。
- 物品改名（`items_zh.properties`）：
  - 口粮 → 灵性补给剂
  - 小包口粮 → 小型灵性补给
  - 备用口粮 → 军用灵性补给
  - 压缩口粮/糕点 → 灵性膏
  - 肉干/炖肉/生肉 → 凝灵干、浓缩灵性膏、原始灵性体
  - 浆果/ Blandfruit → 灵性浆果 / 灵性果实
- 食物图标：批量重着色 `sprites/items.png` 中食物格，改为琥珀色小瓶/晶体外观
  （用调色板重映射，保持像素轮廓不乱）。
- 天赋“盈能一餐”等 6 个进食天赋：保留机制，名称/描述改为“汲取灵性补给后……”。

### 4.3 种子 → 灵性晶种
- `plants_zh.properties` 全部“种子”改“灵性晶种”，“种植”改“培育”，“植物”改“灵植”。
- 种子图标（items.png 中 SEED 区域）统一加青紫色结晶高光。
- 袋子：`items/bags/VelvetPouch` 文案改“灵性材料袋”，描述改“收纳灵性晶种、符石与仪式材料”。

### 4.4 水袋 → 灵性容器
- `items/Waterskin.java` 机制保留（收集环境灵性凝露、按比例回复），但：
  - 名称/描述/状态文案全改为“灵性容器/灵性凝露/汲取”。
  - `Dewdrop` 文案改“灵性凝露”。
  - 图标重绘为黄铜小罐（items.png 对应格）。
- 删除“水”的措辞：`desc_water` 改写为“容器中空无一滴凝露”。

---

## 5. 环境美术：维多利亚蒸汽朋克
### 5.1 目标资产
`core/src/main/assets/environment/`
- `tiles_sewers.png` → 雾巷暗渠：湿砖 + 铜管 + 青灰雾
- `tiles_prison.png` → 铸铁监牢：蓝灰铁 + 锈斑 + 煤气灯暖点
- `tiles_caves.png` → 煤矿坑道：深褐岩 + 煤黑 + 矿灯橙
- `tiles_caves_crystal.png` → 灵性矿脉：青紫晶 + 冷雾
- `tiles_caves_gnoll.png` → 废弃工坊：砖 + 黄铜机械
- `tiles_city.png` → 雾都街区：暖砖 + 铸铁栏杆 + 琥珀灯
- `tiles_halls.png` → 大教堂/机械神殿：大理石 + 黄铜 + 彩窗
- `terrain_features.png` 同步重着色（门、草、火、水等）

### 5.2 方法
用 PowerShell + System.Drawing 写一次性脚本（不留在仓库）：
1. 逐像素转 HSL；
2. 按亮度映射到每个区域专属的 5 段渐变（暗→亮：青灰→砖褐→黄铜→琥珀）；
3. 保留少量原始色相扰动（±8°）以维持材质区分；
4. 输出覆盖原 PNG，保持尺寸与透明通道。

验收：进入第 1 层截图，地面/墙面不再是冷灰石砖，呈暖砖+铜色+青灰雾。

---

## 6. 技能：从“改名字”到“改机制”
18 个护甲技能类位于
`actors/hero/abilities/{warrior,mage,rogue,huntress,duelist,cleric}/`。
逐技能加入与途径一致的机制钩子（不改变原平衡框架，只加特征效果与特效）：

### 水手（warrior）
- `HeroicLeap` 风暴跃迁：落点周围 1 格产生 `MysteriesAura.ground(GALE)` 风压，
  路径上的敌人受 2~4 点雷击伤害并 `Cripple` 1 回合。
- `Shockwave` 雷鸣震击：命中目标附加 `Wet`（新增轻量 buff：受雷伤害 +30%，2 回合）。
- `Endure` 受难坚忍：忍耐期间获得“盐壳”减伤视觉（`ShieldHalo` 蓝色）。

### 占卜家（mage）
- `ElementalBlast` 凝弹齐鸣：中心追加一次 `Identification` 灵视提示（显示周围敌人数）。
- `WildMagic` 灰雾低语：每次随机施法伴随 `MysteriesAura.mist(FOG)`。
- `WarpBeacon` 灵界锚点：传送时 `MysteriesAura.rise(VOID)`。

### 偷盗者（rogue）
- `SmokeBomb` 错位闪现：烟幕改为灰紫雾粒子（`FOG`），失明目标额外 -10% 闪避 3 回合。
- `DeathMark` 致命破绽：标记目标显形 3 回合（`Revealed`），伤害加成不变。
- `ShadowClone` 暗影替身：替身出现时 `MysteriesAura.rise(VOID)`。

### 收尸人（huntress）
- `SpectralBlades` 引魂箭：命中后 1 格内敌人受 2 点魂火伤害。
- `NaturesPower` 死境疾行：持续期间击杀回复 3 点灵性。
- `SpiritHawk` 引魂鸦：召唤时 `MysteriesAura.rise(SOUL)`。

### 律师（duelist）
- `Challenge` 庭上对决：决斗开始全场 `MysteriesAura.ground(WARD)`。
- `ElementalStrike` 判词裁决：无附魔时改为“判词”金白冲击（`WARD`），伤害 6~12 不变。
- `Feint` 诡辩虚招：残影出现时 `MysteriesAura.mist(PRISM)`。

### 歌颂者（cleric）
- `AscendedForm` 升格：变身时金色光柱（`EMBER`）。
- `Trinity` 三位一体：链接目标身上显示 `ShieldHalo` 暖金。
- `PowerOfMany` 众志成城：治疗时 `MysteriesAura.rise(SPIRIT)`。

所有技能描述中的“魔法/魔力/充能/力量”由第 2 节术语表统一清理。

---

## 7. 初始武器与护甲：专属化 + 穿着变化
### 7.1 起始武器（`actors/hero/HeroClass.java` 六个 `initXxx`）
| 途径 | 原武器 | 新命名 | 微调 |
|---|---|---|---|
| 水手 | WornShortsword | 咸潮弯刀 | 伤害 1~10，命中 +2 |
| 占卜家 | MagesStaff | 凝弹短哨 | 不变（已定制） |
| 偷盗者 | Dagger | 影刃短匕 | 暴击 +2% |
| 收尸人 | Gloves | 掘墓手套 | 不变 |
| 律师 | Rapier | 判词细剑 | 不变 |
| 歌颂者 | Cudgel | 圣咏权杖 | 不变 |

仅改显示名与轻量数值，不新增类，避免存档不兼容。

### 7.2 初始护甲
- 新增 `items/armor/PathArmor extends ClothArmor`（6 个途径用 `path` 字段区分名称与图标格）。
- `HeroClass.initHero` 用 `new PathArmor(this)` 替换 `new ClothArmor()`。
- 外观：`sprites/HeroSprite` 增加 `armorTint`，按 `PathArmor.path` 给角色披风/肩部叠色
  （水手海蓝、占卜家紫、偷盗者墨黑、收尸人青白、律师酒红、歌颂者金）。
- 图标：items.png 护甲格按 6 色重绘（同一轮廓，不同配色与徽记）。

### 7.3 武器图标
items.png 中一阶武器 6 格已重绘，本轮只校正颜色与世界观的统一（黄铜/暗钢/锈迹）。

---

## 8. 敌人：外形、命名、攻击表现
### 8.1 命名
`actors_zh.properties` 中 `actors.mobs.*.name/desc` 逐条改写为雾都生物：
- 老鼠 → 疫巷鼠群；蝙蝠 → 煤烟蝠；螃蟹 → 铸铁钳蟹；史莱姆 → 雾胶；
- 地精 → 雾巷扒手；守卫 → 铸铁巡警；骷髅 → 枯骨仆役；法师 → 灰雾术士；
- 石像鬼 → 教堂石像鬼；魔像 → 蒸汽傀儡；恶魔 → 灰雾眷属；等等。
描述改为“煤气灯下/灰雾中/铸铁管道里”的雾都生态。

### 8.2 外形
对 `core/src/main/assets/sprites/*.png` 怪物图做调色板重映射：
- 皮肤/外壳 → 灰绿、锈褐、煤黑；
- 高光 → 煤气灯琥珀；
- 眼睛/核心 → 幽紫灵光。
保持轮廓与帧布局，避免动画错位。

### 8.3 攻击表现
- 远程怪（`Shaman`、`Eye`、`Necromancer` 等）的弹道统一换用
  `MysteriesBolt` 对应风格（FOG/VOID/WHISPER），替换原版 `MagicMissile`。
- 近战怪命中附加 `MysteriesAura` 小火花（对应颜色），不再纯像素打击。

---

## 9. 交付与验证
### 9.1 构建
```powershell
cd E:\shpd-web
.\gradlew.bat desktop:release android:assembleDebug --console=plain --offline
```
要求：`BUILD SUCCESSFUL`，无新增编译错误。

### 9.2 发布
- `E:\shpd-web\desktop\build\libs\desktop-3.3.8.jar`
  → `e:\ai类工具\地牢\发布\诡秘灰雾之下-Windows\诡秘灰雾之下-Windows\app\`
- `android/build/outputs/apk/debug/*.apk`
  → `e:\ai类工具\地牢\发布\诡秘灰雾之下-安卓.apk`
- 重新压缩 `诡秘灰雾之下-Windows.zip`（不得用 dist 旧 jar 覆盖）。

### 9.3 自查清单（逐项截图/日志）
1. 状态栏出现紫色灵性条与洋红污染条，数值随进食/技能变化。
2. 角色面板可见灵性、污染、魔药、灵性材料四项。
3. 喝魔药不再出现白色圆环，只有对应颜色雾粒。
4. 第 1 层环境为暖砖 + 铜管 + 青灰雾，不再是冷灰石砖。
5. 任意物品/技能描述中不再出现“魔法/魔力/魔能/充能/力量/地牢/种子/水袋/露珠/口粮”。
6. 六个途径初始武器与护甲名称专属，护甲穿着后角色有配色变化。
7. 敌人名称与外形为雾都风格，远程弹道为灵性特效。

---

## 10. 风险与边界
- 不修改存档结构；`PathArmor` 继承 `ClothArmor`，旧存档可正常读取（旧布甲仍存在）。
- 不改数值平衡框架，只加特征效果；避免破坏原版关卡可通关性。
- 所有图片重着色保持原尺寸、原透明通道、原帧布局。
- 不新增任何 Markdown 文档到代码仓库；本 spec 仅存放于工作目录。

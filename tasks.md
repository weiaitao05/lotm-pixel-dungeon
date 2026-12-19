# 任务清单（tasks.md）

> 规格见 `e:\ai类工具\地牢\spec.md`。全部完成后统一构建、发布、自查。

## 阶段 A：界面信息（最高优先）
- [ ] A1 `actors/hero/Hero.java`：新增 `spiritValue()`、`spiritPercent()`、`spiritMax()`
  - 依赖 `Hunger.hunger()` 与 `Hunger.STARVING`
  - 验证：编译通过；灵性 100 时 Hunger.level=0
- [ ] A2 `ui/StatusPane.java`：状态栏高度 38→46，新增灵性条/污染条（ColorBlock + BitmapText）
  - 新增字段：`spiritBg/spiritBar/spiritLabel`、`polBg/polBar/polLabel`
  - `layout()` 定位 y+38 / y+42；`update()` 刷新宽度与文字；`alpha()` 同步
  - 验证：桌面窗口底部可见两条彩色条与数字
- [ ] A3 `scenes/GameScene.java`：`uiCamera.height-39` → `-46`
  - 验证：状态栏未被裁切，工具栏不重叠
- [ ] A4 `windows/WndHero.java`：StatsTab 增加灵性、污染、魔药、灵性材料四行
  - 导入 `Potion`、`Seed`
  - 验证：打开角色面板即可看到四项

## 阶段 B：魔药与白圈
- [ ] B1 `effects/MysteriesAura.java`：新增 `auraColor()` 与 `mist()`，替换 `signatureColor` 调用
- [ ] B2 `items/potions/Potion.java`：`drink()` 改调 `MysteriesAura.mist(...)`
  - 验证：喝药水只有彩色雾粒，无白色圆环

## 阶段 C：术语与消耗品
- [ ] C1 批量术语替换（按 spec 第 2 节顺序）覆盖 9 个 `_zh.properties`
  - 保留 `%d/%s/%%/_..._/\n`
  - 验证：`Select-String` 搜索旧词为 0（白名单除外）
- [ ] C2 食物改名 + 描述改写，`Food.java` 动作文案“汲取”
- [ ] C3 种子→灵性晶种、种植→培育、植物→灵植（`plants_zh.properties` + `plants/*.java` 文案键）
- [ ] C4 水袋→灵性容器、露珠→灵性凝露（`items_zh.properties` 对应键）
- [ ] C5 袋子文案（绒布袋→灵性材料袋等）与图标重着色
- [ ] C6 六个进食天赋改名/改描述（`actors_zh.properties`）

## 阶段 D：环境美术
- [ ] D1 临时 PowerShell 脚本：HSL 亮度映射重着色 7 张 `tiles_*.png`
- [ ] D2 同脚本处理 `terrain_features.png` 与 `custom_tiles/*.png`
- [ ] D3 校验尺寸/透明通道不变；游戏内第 1 层截图确认暖砖铜管灰雾

## 阶段 E：技能机制
- [ ] E1 水手三技能：落点风压+路径雷伤；`Wet` buff；盐壳视觉
- [ ] E2 占卜家三技能：灵视提示、雾粒、虚空光柱
- [ ] E3 偷盗者三技能：紫雾烟幕、标记显形、虚空光柱
- [ ] E4 收尸人三技能：魂火溅射、击杀回灵、魂火召唤
- [ ] E5 律师三技能：全场符文、判词冲击、棱光残影
- [ ] E6 歌颂者三技能：金色光柱、暖金链接、灵性上升
- [ ] E7 技能描述术语复查（无“魔法/魔力/充能/力量”）

## 阶段 F：装备
- [ ] F1 `HeroClass` 六把起始武器改专属名与轻量数值
- [ ] F2 新增 `items/armor/PathArmor`，六个途径配色/名称/图标
- [ ] F3 `HeroSprite.armorTint` 按途径叠色，穿甲外观可见
- [ ] F4 校验旧存档读取（旧 ClothArmor 仍可用）

## 阶段 G：敌人
- [ ] G1 `actors_zh.properties` 怪物名称与描述改写为雾都生态
- [ ] G2 `sprites/*.png` 怪物调色板重映射（灰绿/锈褐/煤黑 + 琥珀高光 + 幽紫核心）
- [ ] G3 远程怪弹道换 `MysteriesBolt`（FOG/VOID/WHISPER）
- [ ] G4 近战命中加 `MysteriesAura` 小火花

## 阶段 H：构建与发布
- [ ] H1 `.\gradlew.bat desktop:release android:assembleDebug --console=plain --offline` → BUILD SUCCESSFUL
- [ ] H2 桌面 jar → 发布目录 app；APK → `诡秘灰雾之下-安卓.apk`
- [ ] H3 重新打包 `诡秘灰雾之下-Windows.zip`
- [ ] H4 按 spec 9.3 八项自查并截图
- [ ] H5 向用户汇报：改了什么 / 怎么验证 / 还剩什么

## 完成定义（DoD）
1. 构建与发布成功。
2. spec 9.3 八项全部通过。
3. 代码仓库内无新增 Markdown 文档。
4. 用户可直接启动桌面版验证，无需额外配置。

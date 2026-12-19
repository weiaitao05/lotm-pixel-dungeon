---
name: shpd-pathway-branch
description: 在 SHPD 诡秘改皮代码库中给六途径（水手/占卜家/偷盗者/收尸人/律师/歌颂者）的天赋层新增专属分支天赋、差异化攻击形态，或让 PathWeapon 武器外观随分支变换。触发词包括加 T1/T2/T3/T4 途径分支、改 PathPassive 命中形态、武器形态 morph。不要用于原版像素逻辑或其他代码库。
---

# SHPD 诡秘改皮 · 途径分支开发流程

代码库根目录：`E:\shpd-web`（TRAE 工作目录是 `e:\ai类工具\地牢`，二者不同）。
六途径映射：WARRIOR=水手、MAGE=占卜家、ROGUE=偷盗者、HUNTRESS=收尸人、DUELIST=律师、CLERIC=歌颂者。
硬约束：不启动游戏人工实测战斗、不新增 Markdown 文档、不破坏存档、注释中文、最终交付 Windows zip + 安卓 apk 到 `e:\ai类工具\地牢\发布\`。

## 1. 天赋常量（Talent.java）

- 新增常量放在合适位置，格式 `NAME(icon, maxPoints)`：途径分支用 `(0, 2)`，icon=0 走途径色图标。
- `icon()` 的 switch 里给新常量加 `return pathwayT4Icon();`（与 T3/T4 已有分支同组）。
- `initClassTalents`：T1 写 `talents.get(0)`、T2 写 `talents.get(1)`、T3 写 `talents.get(2)`；T4 在 `initArmorTalents` 写 `talents.get(3)`。每个 case 的 `Collections.addAll` 追加入口。
- 关键机制：`MAX_TALENT_TIERS=4`，索引 0/1/2/3=T1/T2/T3/T4；`tierLevelThresholds={0,2,7,13,21,31}` → T1 在 2 级、T2 在 7 级解锁；T1/T2 不需要先选子类就有点数。不强制代码互斥，靠点数不够全点形成取舍。

## 2. 攻击形态（PathPassive.java，命中侧）

- 主钩子：`Hero.attackProc` → `PathPassive.proc(Hero hero, Char enemy, int damage)`，方法开头已有 `meter/surge/full/growth` 可用（`growth = hero.lvl/3`）。
- 每个 `case PATHWAY:` 的 `break` 之前注入 `// ===== 途径 T1/T2 分支攻击形态 =====` 块，用 `hero.pointsInTalent(Talent.XXX)` 取 1~2 点渐进值，变量名统一 `t1xxx`/`t2xxx` 前缀。
- 击杀侧钩子：`PathPassive.onKill`（如魂火死亡爆炸、击杀回灵）。
- 特效系统：`MysteriesAura`（spark/mist/ground/bolt/rise/skill）+ `MysteriesBolt` 15 种灵性签名。

## 3. 武器形态变换（PathWeapon.java）

- 单一状态源：`private int morph`（0=基础，1/2=两个分支），只此一处。
- `applyMorph()` 按 `path + morph` 决定 `image`（复用 `ItemSpriteSheet` 现有图标，不画新图）；morph 0 必须与原 `applyPath` 图标一致，保证基础外观不变。
- `applyPath()` 只管 tier/DLY/hitSound，末尾调 `applyMorph()`。
- `refreshMorph(Hero)` 是唯一写入口：按 T1 分支天赋点数重算 morph，变化才刷新。
- `name()`/`desc()`：morph 0 用原 key（`name_<path>`），morph 1/2 加后缀 `_m1`/`_m2`。
- 接入点：`Talent.onTalentUpgraded(Hero, Talent)` 开头——装备着 PathWeapon 就调 `refreshMorph`（选非 T1 天赋无副作用）。
- 存档：`storeInBundle` 存 `morph`，`restoreFromBundle` 用 `bundle.contains(MORPH) ? bundle.getInt(MORPH) : 0` 兼容旧档。

## 4. properties 文案（中+英）

- 天赋文案在 `messages/actors/actors_zh.properties` / `actors.properties`，key：`actors.hero.talent.<lowercase_name>.title/.desc`。
- 武器文案在 `messages/items/items_zh.properties` / `items.properties`，key：`items.weapon.melee.pathweapon.name_<path>[_mN]/.desc_<path>[_mN]`。
- 中文安全写法（必须走临时文件，不能 PowerShell 内联中文，会乱码）：
  1. Write 工具生成 UTF-8 临时 txt（内容以换行开头）。
  2. PowerShell 追加：
     ```powershell
     $utf8 = New-Object System.Text.UTF8Encoding $false
     [System.IO.File]::AppendAllText($target, [System.IO.File]::ReadAllText($tmp, [System.Text.Encoding]::UTF8), $utf8)
     Remove-Item $tmp
     ```

## 5. 构建与发布

```powershell
# 编译验证
$env:JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8"; cd E:\shpd-web
.\gradlew.bat core:compileJava --console=plain --offline 2>&1 | Select-String -Pattern "\.java:|error:|BUILD|FAILED"
# 完整构建（约 60-90s）
.\gradlew.bat desktop:release android:assembleDebug --console=plain --offline 2>&1 | Select-String -Pattern "\.java:|error:|BUILD|FAILED"
# 发布
Get-Process java -ErrorAction SilentlyContinue | Stop-Process -Force
Copy-Item "E:\shpd-web\desktop\build\libs\desktop-3.3.8.jar" "e:\ai类工具\地牢\发布\诡秘灰雾之下-Windows\诡秘灰雾之下-Windows\app\desktop-3.3.8.jar" -Force
Copy-Item "E:\shpd-web\android\build\outputs\apk\debug\android-debug.apk" "e:\ai类工具\地牢\发布\诡秘灰雾之下-安卓.apk" -Force
Remove-Item "e:\ai类工具\地牢\发布\诡秘灰雾之下-Windows.zip" -Force
Compress-Archive -Path "e:\ai类工具\地牢\发布\诡秘灰雾之下-Windows\诡秘灰雾之下-Windows" -DestinationPath "e:\ai类工具\地牢\发布\诡秘灰雾之下-Windows.zip" -CompressionLevel Optimal -Force
```
zip 顶层应为 `诡秘灰雾之下-Windows\`（源目录取内部子目录）。验证大小：zip 约 96MB、apk 约 35MB。

## 6. 踩坑清单（必看）

- `MysteriesAura.rise(Char c, int style)` 第一个参数是 **Char 不是 int cell**；`ground(int cell, int style)` 才是 cell。写错编译报类型转换错误。
- switch 内局部变量名必须**全局唯一**，不能在另一个 case 重复声明同名变量，否则编译报"已定义"。统一 `t1xxx`/`t2xxx` 前缀。
- PowerShell 5 不支持 `&&`/`||`，用 `;` 或 `if ($LASTEXITCODE -eq 0)`。
- javac 中文输出乱码：设 `$env:JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8"` 后用 `Select-String` 过滤。
- 中文 properties 追加**禁止**在 PowerShell 命令里直接写中文字符串，必须走临时文件（见第 4 节）。
- 循环 import 合法：PathWeapon ↔ Talent 互相 import 类不会有初始化问题（普通类/枚举的静态调用）。
- 存档兼容：新字段一律 `bundle.contains(KEY) ? 读取 : 默认值`，旧档无此字段不崩溃。
- 向后兼容：新增的天赋常量/武器 morph 对旧存档默认 0/基础，不破坏存档。

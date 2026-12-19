# 将技能与职业描述改写为《诡秘之主》途径能力语言
$path = 'E:\shpd-web\core\src\main\assets\messages\actors\actors_zh.properties'

$map = @{
 # —— 水手 / 暴君途径 ——
 'actors.hero.abilities.warrior.heroicleap.name' = '风眷者的跃迁'
 'actors.hero.abilities.warrior.heroicleap.short_desc' = '水手借暴君途径的狂风向指定地点_跃迁_，越过敌人与险地；落地风压震伤沿途之敌。'
 'actors.hero.abilities.warrior.shockwave.name' = '航海家的怒涛'
 'actors.hero.abilities.warrior.shockwave.short_desc' = '水手以弯刀顿地，掀起_怒涛震击_前方锥形区域，敌人受创并残废。'
 'actors.hero.abilities.warrior.endure.name' = '暴怒之民的坚忍'
 'actors.hero.abilities.warrior.endure.short_desc' = '水手_坚忍_数回合大幅减伤，随后把承受的痛楚化作一记重击。'

 # —— 占卜家 / 愚者途径 ——
 'actors.hero.abilities.mage.elementalblast.name' = '占卜家的灵界齐鸣'
 'actors.hero.abilities.mage.elementalblast.short_desc' = '占卜家吹响短哨引动灵界_齐鸣_，席卷周身大范围，并随灌注之物变幻。'
 'actors.hero.abilities.mage.wildmagic.name' = '魔术师的灰雾低语'
 'actors.hero.abilities.mage.wildmagic.short_desc' = '占卜家放任灰雾中的_低语_代施法术，一回合内随机释放持有的神物。'
 'actors.hero.abilities.mage.warpbeacon.name' = '旅行家的灵界锚点'
 'actors.hero.abilities.mage.warpbeacon.short_desc' = '占卜家在原地钉下_灵界锚点_，随时可瞬移返回。'

 # —— 偷盗者 / 错误途径 ——
 'actors.hero.abilities.rogue.smokebomb.name' = '盗火人的错位闪现'
 'actors.hero.abilities.rogue.smokebomb.short_desc' = '偷盗者炸开灰雾_错位闪现_离去，并令周遭敌人失明。'
 'actors.hero.abilities.rogue.deathmark.name' = '解密学者的致命破绽'
 'actors.hero.abilities.rogue.deathmark.short_desc' = '偷盗者以飞刀划开目标的_致命破绽_，使其额外受伤，且标记期间不死。'
 'actors.hero.abilities.rogue.shadowclone.name' = '秘偶大师的暗影替身'
 'actors.hero.abilities.rogue.shadowclone.short_desc' = '偷盗者召出_暗影替身_，并可驱使它在战斗中行动。'

 # —— 收尸人 / 死神途径 ——
 'actors.hero.abilities.huntress.spectralblades.name' = '收尸人的引魂箭'
 'actors.hero.abilities.huntress.spectralblades.short_desc' = '收尸人射出一支_引魂箭_，伤害依近战武器结算，魂火溅及近敌。'
 'actors.hero.abilities.huntress.naturespower.name' = '通灵者的死境疾行'
 'actors.hero.abilities.huntress.naturespower.short_desc' = '收尸人踏入_死境疾行_，短时提升移速与灵能弓射速，击杀汲取灵性。'
 'actors.hero.abilities.huntress.spirithawk.name' = '摆渡人的引魂鸦'
 'actors.hero.abilities.huntress.spirithawk.short_desc' = '收尸人召来_引魂鸦_，协助侦查并吸引敌人注意。'

 # —— 律师 / 黑皇帝途径 ——
 'actors.hero.abilities.duelist.challenge.name' = '律师的庭上对决'
 'actors.hero.abilities.duelist.challenge.short_desc' = '律师以细剑指认敌人提出_庭上对决_，短时冻结其余敌人的时间。'
 'actors.hero.abilities.duelist.elementalstrike.name' = '混乱导师的判词裁决'
 'actors.hero.abilities.duelist.elementalstrike.short_desc' = '律师挥出_判词裁决_，依武器附魔在扇形范围降下律令冲击。'
 'actors.hero.abilities.duelist.feint.name' = '贿赂者的诡辩虚招'
 'actors.hero.abilities.duelist.feint.short_desc' = '律师以_诡辩虚招_佯攻冲刺，诱敌攻击残影而露出破绽。'

 # —— 歌颂者 / 太阳途径 ——
 'actors.hero.abilities.cleric.ascendedform.name' = '太阳神格·降临'
 'actors.hero.abilities.cleric.ascendedform.short_desc' = '歌颂者颂唱圣典，_太阳神格_降临，获得全新法术、射程与护盾。'
 'actors.hero.abilities.cleric.trinity.name' = '太阳神官的三位一体'
 'actors.hero.abilities.cleric.trinity.short_desc' = '歌颂者以_三位一体_借用他人的附魔、封印物与法术之力。'
 'actors.hero.abilities.cleric.powerofmany.name' = '光之祭司的众志成城'
 'actors.hero.abilities.cleric.powerofmany.short_desc' = '歌颂者颂唱_众志成城_，以日光治愈并庇护周围同伴。'

 # —— 职业描述：修正途径名与装备名 ——
 'actors.hero.heroclass.warrior_desc' = '水手是暴君途径的序列9，初始携带一枚_独特的破损纹章_，可使他在生命值半数以下时获得爆发性护盾。纹章可以在护甲之间转移，并且可以携带一级升级。\n\n同时，水手初始携带一柄_咸潮弯刀_，_三块投石_，途径专属布甲，灵性容器与绒布包。\n\n水手开局鉴定的物品有：\n_-_鉴定符咒\n_-_安宁灵液\n_-_盛怒符咒'
 'actors.hero.heroclass.rogue_desc' = '偷盗者是错误途径的序列9，初始携带一件_独特的暗影斗篷_。披上后，偷盗者可以随时隐去身形。\n\n偷盗者能从更远的距离_感知暗门与机关_。\n\n同时，偷盗者初始携带_一柄影刃短匕_，_三把飞刀_，途径专属布甲，灵性容器与绒布包。\n\n偷盗者开局鉴定的物品有：\n_-_鉴定符咒\n_-_隐匿灵液\n_-_探地符咒'
 'actors.hero.heroclass.huntress_desc' = '收尸人是死神途径的序列9，初始携带一把_独特的灵能弓_，可以无限射出灵性箭矢。\n\n收尸人可以穿过高草而_不会将其践踏成草地_。\n\n同时，收尸人初始携带一副_掘墓手套_，途径专属布甲，灵性容器与绒布包。\n\n收尸人开局鉴定的物品有：\n_-_鉴定符咒\n_-_灵视灵液\n_-_催眠符咒'
 'actors.hero.heroclass.duelist_desc' = '律师是黑皇帝途径的序列9，初始携带一柄_独特的判词细剑_，拥有随时间自然灵性的特殊武技。\n\n律师持有城中的任何武器时都将拥有_不同的武技_。\n\n律师初始还携带有_两件飞刺_、途径专属布甲、灵性容器以及绒布袋。\n\n律师开局鉴定的物品有：\n_-_鉴定符咒\n_-_淬体灵液\n_-_镜像符咒'
 'actors.hero.heroclass.cleric_desc' = '歌颂者是太阳途径的序列9，初始携带一本_独特的神圣法典_，可以施放各式各样的咒文。\n\n歌颂者的大多数天赋专注于学习或升级咒文。\n\n歌颂者初始还携带有_一柄圣咏权杖_、途径专属布甲、灵性容器以及绒布袋。\n\n歌颂者开局鉴定的物品有：\n_-_鉴定符咒\n_-_涤罪灵液\n_-_祛邪符咒'
}

$lines = [System.IO.File]::ReadAllLines($path, [System.Text.Encoding]::UTF8)
$changed = 0
for ($i = 0; $i -lt $lines.Count; $i++) {
    $line = $lines[$i]
    $idx = $line.IndexOf('=')
    if ($idx -gt 0) {
        $k = $line.Substring(0, $idx)
        if ($map.ContainsKey($k)) {
            $lines[$i] = $k + '=' + $map[$k]
            $changed++
        }
    }
}
$enc = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllLines($path, $lines, $enc)
Write-Output ("changed: " + $changed)

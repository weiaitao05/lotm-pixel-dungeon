$f = 'E:\shpd-web\core\src\main\assets\messages\items\items_zh.properties'
$t = [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8)

$pairs = @(
  @('items.weapon.melee.cudgel.name=执事短杖','items.weapon.melee.cudgel.name=圣咏权杖'),
  @('items.weapon.melee.cudgel.desc=执事随身的小铜锤，本是贵族自卫的体面物件，砸在太阳穴上却一点也不体面。','items.weapon.melee.cudgel.desc=歌颂者随身的小铜杖，杖头铸着一轮太阳。它本用于在晨祷时敲响铜盘，砸在异端额头上时也照样能敲出回音。'),
  @('执事短杖','圣咏权杖'),
  @('items.weapon.melee.dagger.name=暗巷匕首','items.weapon.melee.dagger.name=影刃短匕'),
  @('items.weapon.melee.dagger.desc=暗巷里最常见的那种短匕。木柄被无数只手磨得发亮，刃口永远朝着背光的一侧。','items.weapon.melee.dagger.desc=偷盗者的随身短匕。木柄被无数只手磨得发亮，刃口永远朝着背光的一侧，出手时连影子都来不及跟上。'),
  @('暗巷匕首','影刃短匕'),
  @('items.weapon.melee.gloves.name=拳斗手套','items.weapon.melee.gloves.name=掘墓手套'),
  @('items.weapon.melee.gloves.desc=拳斗士的镶钉手套。钉尖磨圆了，防不住什么，却能把拳头变成一件像样的凶器。','items.weapon.melee.gloves.desc=收尸人的镶铁手套，指节处留着撬开棺盖的磨痕。钉尖磨圆了，防不住什么，却能把拳头变成一件像样的凶器。'),
  @('拳斗手套','掘墓手套'),
  @('items.weapon.melee.rapier.name=决斗刺剑','items.weapon.melee.rapier.name=判词细剑'),
  @('items.weapon.melee.rapier.desc=决斗场上讨回名誉用的刺剑。它不擅长劈砍，却很擅长在人身上留下一枚精准的孔。','items.weapon.melee.rapier.desc=律师在庭上讨回名誉用的细剑。它不擅长劈砍，却很擅长在对方身上留下一枚精准的孔——像在判决书上盖章。'),
  @('决斗刺剑','判词细剑'),
  @('items.weapon.melee.wornshortsword.name=锈蚀短剑','items.weapon.melee.wornshortsword.name=咸潮弯刀'),
  @('items.weapon.melee.wornshortsword.desc=某个死在灰雾边缘的巡查员留下的佩剑。剑身锈迹斑斑，握柄上却还缠着替人祈祷的麻绳。','items.weapon.melee.wornshortsword.desc=某个死在灰雾边缘的水手留下的弯刀。刃上结着洗不净的盐霜，握柄缠着防滑的旧帆布，挥动时带起一股咸涩的海风。'),
  @('锈蚀短剑','咸潮弯刀')
)

foreach ($p in $pairs) { $t = $t.Replace($p[0], $p[1]) }
[System.IO.File]::WriteAllText($f, $t, (New-Object System.Text.UTF8Encoding($false)))
Write-Output 'weapons renamed'

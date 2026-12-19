$ErrorActionPreference = 'Stop'
$root = 'E:\shpd-web\core\src\main\assets\messages'
$files = @(
  'items\items_zh.properties',
  'actors\actors_zh.properties',
  'plants\plants_zh.properties',
  'levels\levels_zh.properties',
  'ui\ui_zh.properties',
  'windows\windows_zh.properties',
  'misc\misc_zh.properties',
  'journal\journal_zh.properties',
  'scenes\scenes_zh.properties'
)

# 顺序敏感：长词 / 例外先替换
$pairs = @(
  @('像素地牢','诡秘灰雾之下'),
  @('灵性充能','灵性回响'),
  @('魔法武器','非凡武器'),
  @('魔法能量','灵性'),
  @('魔法斗篷','非凡斗篷'),
  @('魔法装置','神秘装置'),
  @('魔法钥匙','非凡钥匙'),
  @('魔法','神秘学'),
  @('魔力','灵性'),
  @('魔能','灵性'),
  @('力量药剂','序列晋升药剂'),
  @('力量','灵性'),
  @('充能','灵性'),
  @('自定义种子','自定义印记'),
  @('随机种子','随机印记'),
  @('种子码','印记码'),
  @('地牢','秘域'),
  @('饥饿','灵性枯竭'),
  @('饱腹度','灵性'),
  @('饱腹感','灵性'),
  @('食物','灵性补给'),
  @('种子','灵性晶种'),
  @('种植','培育'),
  @('植物','灵植'),
  @('水袋','灵性容器'),
  @('露珠','灵性凝露')
)

$enc = New-Object System.Text.UTF8Encoding($false)
$bomEnc = New-Object System.Text.UTF8Encoding($true)

foreach ($f in $files) {
  $path = Join-Path $root $f
  $bytes = [System.IO.File]::ReadAllBytes($path)
  $hasBom = ($bytes.Length -ge 3 -and $bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
  $text = [System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)
  $before = $text
  foreach ($p in $pairs) {
    $text = $text.Replace($p[0], $p[1])
  }
  if ($text -ne $before) {
    if ($hasBom) { [System.IO.File]::WriteAllText($path, $text, $bomEnc) }
    else { [System.IO.File]::WriteAllText($path, $text, $enc) }
    Write-Output ("updated: " + $f)
  } else {
    Write-Output ("unchanged: " + $f)
  }
}

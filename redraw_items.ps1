Add-Type -AssemblyName System.Drawing

$atlas = 'E:\shpd-web\core\src\main\assets\sprites\items.png'
$loaded = [System.Drawing.Bitmap]::FromFile($atlas)
$bmp = New-Object System.Drawing.Bitmap($loaded.Width, $loaded.Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.DrawImage($loaded, 0, 0, $loaded.Width, $loaded.Height)
$g.Dispose()
$loaded.Dispose()

function Cell-Origin([int]$index) {
    $col = $index % 16
    $row = [Math]::Floor($index / 16)
    return @(($col * 16), ($row * 16))
}

function Px([int]$x, [int]$y, [int]$rgb, [int]$a) {
    if ($x -lt 0 -or $y -lt 0 -or $x -ge $bmp.Width -or $y -ge $bmp.Height) { return }
    $r = ($rgb -shr 16) -band 255; $gg = ($rgb -shr 8) -band 255; $b = $rgb -band 255
    $bmp.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($a, $r, $gg, $b))
}

function Clear-Cell([int]$ox, [int]$oy) {
    for ($y = 0; $y -lt 16; $y++) {
        for ($x = 0; $x -lt 16; $x++) {
            Px ($ox + $x) ($oy + $y) 0 0
        }
    }
}

function Rect([int]$ox, [int]$oy, [int]$x0, [int]$y0, [int]$x1, [int]$y1, [int]$rgb, [int]$a) {
    for ($y = $y0; $y -le $y1; $y++) {
        for ($x = $x0; $x -le $x1; $x++) {
            Px ($ox + $x) ($oy + $y) $rgb $a
        }
    }
}

function Draw-Vial([int]$index, [int]$liquid) {
    $o = Cell-Origin $index
    $ox = $o[0]; $oy = $o[1]
    Clear-Cell $ox $oy
    # cork
    Rect $ox $oy 6 1 9 2 0x6B4A2A 255
    Rect $ox $oy 6 1 9 1 0x8A6338 255
    # neck
    Rect $ox $oy 6 3 9 5 0x2E3A40 255
    Rect $ox $oy 6 3 6 5 0x4A5C66 255
    # body glass
    Rect $ox $oy 4 6 11 14 0x28343A 255
    Rect $ox $oy 4 9 11 14 0x1E282C 255
    # liquid
    Rect $ox $oy 5 10 10 13 $liquid 255
    Rect $ox $oy 5 9 10 9 $liquid 200
    # glass highlight
    Rect $ox $oy 5 7 5 13 0x9FD8E0 170
    Rect $ox $oy 10 7 10 8 0x7FB8C0 120
    # base
    Rect $ox $oy 4 14 11 15 0x141C20 255
}

function Draw-Crystal([int]$index, [int]$core) {
    $o = Cell-Origin $index
    $ox = $o[0]; $oy = $o[1]
    Clear-Cell $ox $oy
    # diamond shard
    for ($y = 0; $y -lt 14; $y++) {
        $half = 0
        if ($y -le 3) { $half = $y + 1 }
        elseif ($y -le 9) { $half = 4 }
        else { $half = 13 - $y }
        if ($half -lt 0) { $half = 0 }
        for ($x = -$half; $x -le $half; $x++) {
            $rgb = $core
            if ($x -lt 0) { $rgb = 0x5A3A8A }
            if ($x -eq -1 -and $y -lt 8) { $rgb = 0xE8D8FF }
            Px ($ox + 8 + $x) ($oy + 1 + $y) $rgb 255
        }
    }
    Px ($ox + 8) ($oy + 2) 0xFFFFFF 255
}

function Draw-Canister([int]$index) {
    $o = Cell-Origin $index
    $ox = $o[0]; $oy = $o[1]
    Clear-Cell $ox $oy
    Rect $ox $oy 6 1 9 2 0x8A6A2A 255
    Rect $ox $oy 7 0 8 0 0x5E4618 255
    Rect $ox $oy 4 3 11 14 0xA07A34 255
    Rect $ox $oy 4 3 4 14 0xC8A050 255
    Rect $ox $oy 4 6 11 6 0x6E4E1E 255
    Rect $ox $oy 4 12 11 12 0x6E4E1E 255
    Rect $ox $oy 5 8 10 11 0x8A6828 255
    Px ($ox + 7) ($oy + 9) 0xF0D070 255
    Px ($ox + 8) ($oy + 10) 0xF0D070 255
    Rect $ox $oy 5 14 10 15 0x4A3410 255
}

function Draw-Pouch([int]$index) {
    $o = Cell-Origin $index
    $ox = $o[0]; $oy = $o[1]
    Clear-Cell $ox $oy
    Rect $ox $oy 4 5 11 14 0x5A3A22 255
    Rect $ox $oy 5 4 10 5 0x6E4A2C 255
    Rect $ox $oy 6 2 9 4 0x7A5432 255
    Rect $ox $oy 5 6 5 14 0x7A5432 255
    Rect $ox $oy 5 7 10 7 0xC8A050 255
    Rect $ox $oy 7 8 8 9 0xE8C060 255
    Rect $ox $oy 4 14 11 15 0x3A2412 255
}

$vials = @(0xC98A34, 0xB03A3A, 0x6FA04A, 0x8A5AC8, 0xD8D0B8, 0xC86A2A, 0x3A8AA0)
# 普通食物 + 节日食物
for ($i = 432; $i -le 459; $i++) { Draw-Vial $i $vials[$i % $vials.Length] }
# 灵性晶种
for ($i = 384; $i -le 399; $i++) { Draw-Crystal $i 0x8A5AC8 }
# 灵性容器 / 灵性材料袋
Draw-Canister 480
Draw-Pouch 482
# 灵性凝露：小颗凝露
for ($i = 21; $i -le 23; $i++) { Draw-Crystal $i 0x6FD8C8 }

$tmp = $atlas + '.tmp.png'
$bmp.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Move-Item -Force $tmp $atlas
Write-Output 'items icons updated'

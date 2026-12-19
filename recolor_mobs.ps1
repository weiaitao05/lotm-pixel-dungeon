Add-Type -AssemblyName System.Drawing

function StopColor([double]$t, [int[]]$stops) {
    if ($t -le 0) { return $stops[0] }
    if ($t -ge 1) { return $stops[$stops.Length - 1] }
    $seg = $t * ($stops.Length - 1)
    $i = [Math]::Floor($seg)
    $f = $seg - $i
    $a = $stops[$i]; $b = $stops[$i + 1]
    $ar = ($a -shr 16) -band 255; $ag = ($a -shr 8) -band 255; $ab = $a -band 255
    $br = ($b -shr 16) -band 255; $bg = ($b -shr 8) -band 255; $bb = $b -band 255
    return ([int]($ar + ($br - $ar) * $f) -shl 16) -bor ([int]($ag + ($bg - $ag) * $f) -shl 8) -bor ([int]($ab + ($bb - $ab) * $f))
}

$stops = @(0x1A2420,0x2E3C31,0x4A5442,0x6E6A50,0x9C8A5E,0xD4B87C)
$dir = 'E:\shpd-web\core\src\main\assets\sprites'
$skip = @('warrior.png','mage.png','rogue.png','huntress.png','duelist.png','cleric.png','avatars.png','items.png','item_icons.png','amulet.png','wards.png','blacksmith.png','shopkeeper.png','wandmaker.png','ninja_log.png')

Get-ChildItem $dir -Filter *.png | ForEach-Object {
    if ($skip -contains $_.Name) { return }
    $path = $_.FullName
    $src = [System.Drawing.Bitmap]::FromFile($path)
    $w = $src.Width; $h = $src.Height
    $dst = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    for ($y = 0; $y -lt $h; $y++) {
        for ($x = 0; $x -lt $w; $x++) {
            $c = $src.GetPixel($x, $y)
            if ($c.A -lt 8) { continue }
            $rf = $c.R / 255.0; $gf = $c.G / 255.0; $bf = $c.B / 255.0
            $lum = 0.299 * $rf + 0.587 * $gf + 0.114 * $bf
            $lift = 0.18 + 0.82 * $lum
            $pc = StopColor $lift $stops
            $pr = (($pc -shr 16) -band 255) / 255.0
            $pg = (($pc -shr 8) -band 255) / 255.0
            $pb = ($pc -band 255) / 255.0
            $pr = $pr * 0.68 + $rf * 0.32
            $pg = $pg * 0.68 + $gf * 0.32
            $pb = $pb * 0.68 + $bf * 0.32
            if ($lum -gt 0.78) {
                $pr = $pr * 0.30 + 0.58
                $pg = $pg * 0.30 + 0.38
                $pb = $pb * 0.30 + 0.88
            }
            $nr = [int][Math]::Min(255, [Math]::Max(0, $pr * 255))
            $ng = [int][Math]::Min(255, [Math]::Max(0, $pg * 255))
            $nb = [int][Math]::Min(255, [Math]::Max(0, $pb * 255))
            $dst.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $nr, $ng, $nb))
        }
    }
    $tmp = $path + '.tmp.png'
    $src.Dispose()
    $dst.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
    $dst.Dispose()
    Move-Item -Force $tmp $path
    Write-Output ('recolored: ' + $_.Name)
}

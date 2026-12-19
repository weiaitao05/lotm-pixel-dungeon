Add-Type -AssemblyName System.Drawing

function Get-StopColor([double]$t, [int[]]$stops) {
    if ($t -le 0) { return $stops[0] }
    if ($t -ge 1) { return $stops[$stops.Length - 1] }
    $seg = $t * ($stops.Length - 1)
    $i = [Math]::Floor($seg)
    $f = $seg - $i
    $a = $stops[$i]
    $b = $stops[$i + 1]
    $ar = ($a -shr 16) -band 255; $ag = ($a -shr 8) -band 255; $ab = $a -band 255
    $br = ($b -shr 16) -band 255; $bg = ($b -shr 8) -band 255; $bb = $b -band 255
    $r = [int]($ar + ($br - $ar) * $f)
    $g = [int]($ag + ($bg - $ag) * $f)
    $bl = [int]($ab + ($bb - $ab) * $f)
    return ($r -shl 16) -bor ($g -shl 8) -bor $bl
}

function Recolor-File([string]$path, [int[]]$stops, [double]$keep) {
    if (-not (Test-Path $path)) { Write-Output ("missing: " + $path); return }
    $src = [System.Drawing.Bitmap]::FromFile($path)
    $w = $src.Width; $h = $src.Height
    $dst = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    for ($y = 0; $y -lt $h; $y++) {
        for ($x = 0; $x -lt $w; $x++) {
            $c = $src.GetPixel($x, $y)
            if ($c.A -lt 8) { continue }
            $rf = $c.R / 255.0; $gf = $c.G / 255.0; $bf = $c.B / 255.0
            $lum = 0.299 * $rf + 0.587 * $gf + 0.114 * $bf
            $maxc = [Math]::Max($rf, [Math]::Max($gf, $bf))
            $minc = [Math]::Min($rf, [Math]::Min($gf, $bf))
            $sat = 0.0
            if ($maxc -gt 0.001) { $sat = ($maxc - $minc) / $maxc }

            $pr = $rf; $pg = $gf; $pb = $bf

            $greenish = ($gf -ge $rf -and $gf -ge $bf -and ($gf - $rf) -gt 0.10 -and ($gf - $bf) -gt 0.10)
            $blueish = ($bf -ge $rf -and $bf -ge $gf -and ($bf - $rf) -gt 0.10)

            if ($greenish -and $sat -gt 0.25) {
                # keep vegetation, dry it toward olive
                $pr = $rf * 0.82 + 0.10; $pg = $gf * 0.86 + 0.10; $pb = $bf * 0.55
            } elseif ($blueish -and $sat -gt 0.25) {
                # keep water/ice, shift to cold fog teal
                $pr = $rf * 0.55 + 0.04; $pg = $gf * 0.80 + 0.10; $pb = $bf * 0.95 + 0.05
            } else {
                $pc = Get-StopColor $lum $stops
                $pr = (($pc -shr 16) -band 255) / 255.0
                $pg = (($pc -shr 8) -band 255) / 255.0
                $pb = ($pc -band 255) / 255.0
                # blend a little original texture back
                $pr = $pr * (1 - $keep) + $rf * $keep
                $pg = $pg * (1 - $keep) + $gf * $keep
                $pb = $pb * (1 - $keep) + $bf * $keep
            }

            $nr = [int][Math]::Min(255, [Math]::Max(0, $pr * 255))
            $ng = [int][Math]::Min(255, [Math]::Max(0, $pg * 255))
            $nb = [int][Math]::Min(255, [Math]::Max(0, $pb * 255))
            $dst.SetPixel($x, $y, [System.Drawing.Color]::FromArgb($c.A, $nr, $ng, $nb))
        }
    }
    $tmp = $path + ".tmp.png"
    $src.Dispose()
    $dst.Save($tmp, [System.Drawing.Imaging.ImageFormat]::Png)
    $dst.Dispose()
    Move-Item -Force $tmp $path
    Write-Output ("recolored: " + [System.IO.Path]::GetFileName($path))
}

$env = 'E:\shpd-web\core\src\main\assets\environment'

# sewers: wet brick + brass + fog
Recolor-File "$env\tiles_sewers.png"  @(0x14181A,0x2A2E2A,0x4A443A,0x6E5C42,0x8C7048,0xB99A63) 0.20
# prison: cast iron + rust
Recolor-File "$env\tiles_prison.png"  @(0x12151A,0x262C33,0x3E4650,0x5C5A52,0x7A6A50,0xA38A5E) 0.18
# caves: coal + lamp amber
Recolor-File "$env\tiles_caves.png"   @(0x0E0C0A,0x241C14,0x3C2C1C,0x5A4128,0x7A5A34,0xA8824A) 0.18
# crystal: violet spirit vein
Recolor-File "$env\tiles_caves_crystal.png" @(0x0C1014,0x1C2430,0x30384A,0x4A4A62,0x6A5A7A,0x9A86B0) 0.20
# gnoll: workshop brass
Recolor-File "$env\tiles_caves_gnoll.png"   @(0x101010,0x2A241C,0x463A28,0x62503A,0x86694A,0xB08E62) 0.18
# city: warm brick + gaslight
Recolor-File "$env\tiles_city.png"    @(0x121014,0x2A1E1A,0x4A3026,0x6E4632,0x94643E,0xC08E5A) 0.19
# halls: marble + brass cathedral
Recolor-File "$env\tiles_halls.png"   @(0x0E0E12,0x262430,0x403C4A,0x5E5648,0x8A7448,0xC0A060) 0.18

Recolor-File "$env\terrain_features.png" @(0x121014,0x2A1E1A,0x4A3026,0x6E4632,0x94643E,0xC08E5A) 0.20

Get-ChildItem "$env\custom_tiles" -Filter *.png | ForEach-Object {
    Recolor-File $_.FullName @(0x121014,0x2A1E1A,0x4A3026,0x6E4632,0x94643E,0xC08E5A) 0.20
}

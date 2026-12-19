Add-Type -AssemblyName System.Drawing

$src = [System.Drawing.Image]::FromFile("e:\ai类工具\地牢\生图测试\tide_trident.jpg")

# 裁剪出武器主体（中心竖长区域）
$cropX = 660; $cropY = 180; $cropW = 600; $cropH = 1560
$cropRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)

# 先缩到 16 像素宽、按比例的高
$targetW = 10
$targetH = 16
$bmp16 = New-Object System.Drawing.Bitmap($targetW, $targetH)
$g = [System.Drawing.Graphics]::FromImage($bmp16)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.DrawImage($src, (New-Object System.Drawing.Rectangle(0, 0, $targetW, $targetH)), $cropRect, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()

# 贴到 16x16 画布（水平居中）
$bmpFinal = New-Object System.Drawing.Bitmap(16, 16)
$g2 = [System.Drawing.Graphics]::FromImage($bmpFinal)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g2.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g2.Clear([System.Drawing.Color]::Transparent)
$g2.DrawImage($bmp16, (New-Object System.Drawing.Point(3, 0)))
$g2.Dispose()

# 放大 20 倍做预览（最近邻，保持像素块）
$preview = New-Object System.Drawing.Bitmap(320, 320)
$g3 = [System.Drawing.Graphics]::FromImage($preview)
$g3.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
$g3.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
$g3.Clear([System.Drawing.Color]::FromArgb(255, 20, 24, 40))
$g3.DrawImage($bmpFinal, (New-Object System.Drawing.Rectangle(0, 0, 320, 320)))
$g3.Dispose()

$preview.Save("e:\ai类工具\地牢\生图测试\tide_trident_16_preview.png", [System.Drawing.Imaging.ImageFormat]::Png)
$bmpFinal.Save("e:\ai类工具\地牢\生图测试\tide_trident_16.png", [System.Drawing.Imaging.ImageFormat]::Png)

$bmp16.Dispose(); $bmpFinal.Dispose(); $preview.Dispose(); $src.Dispose()
"done"

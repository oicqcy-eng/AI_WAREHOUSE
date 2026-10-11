<#
.SYNOPSIS
    Render text to a PNG slide image using Windows System.Drawing (GDI+).
.DESCRIPTION
    Pure local rendering, no external model or service required. Supports a
    title line plus body lines, a gradient background, and optional footer.
    Chinese text uses Microsoft YaHei (微软雅黑) with Arial fallback.
.PARAMETER Title
    Main title text (large, centered top area)
.PARAMETER Lines
    Array of body lines rendered below the title (each on its own row)
.PARAMETER Footer
    Optional small footer line at the bottom (e.g. project name / date)
.PARAMETER Out
    Output PNG path (required)
.PARAMETER Width
    Image width in pixels (default 1920)
.PARAMETER Height
    Image height in pixels (default 1080)
.PARAMETER Theme
    Background gradient theme: 'mes' (deep blue), 'light' (white/grey), 'amber' (warning)
.EXAMPLE
    .\slide-render.ps1 -Title "三厂小簧报工" -Lines @("今日报工 32 台","异常 2 台") -Out slide.png
    .\slide-render.ps1 -Title "告警" -Lines @("设备停机") -Theme amber -Out warn.png
#>
param(
    [string]$Title = "",
    [string]$Lines = "",        # comma-separated string, split internally
    [string]$Footer = "",
    [Parameter(Mandatory = $true)]
    [string]$Out,
    [int]$Width = 1920,
    [int]$Height = 1080,
    [ValidateSet('mes', 'light', 'amber')]
    [string]$Theme = 'mes'
)

# Parse Lines: accept both comma-separated string and array
if ($Lines -is [string] -and $Lines -match ',') {
    $Lines = $Lines -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }
} elseif ($Lines -is [string] -and $Lines) {
    $Lines = @($Lines)
} elseif (-not $Lines) {
    $Lines = @()
}

Add-Type -AssemblyName System.Drawing

# --- Resolve the Chinese font, fall back when unavailable ---
$fontFamily = 'Microsoft YaHei'
try {
    if (-not [System.Drawing.FontFamily]::Families.Contains($fontFamily)) {
        $fontFamily = 'Arial'
    }
} catch {
    $fontFamily = 'Arial'
}

# --- Theme palettes (top gradient color, bottom gradient color, text, accent) ---
$themeMap = @{
    mes   = @{ Top = [System.Drawing.Color]::FromArgb(15, 32, 68);     Bottom = [System.Drawing.Color]::FromArgb(30, 90, 140);   Text = [System.Drawing.Color]::White; Accent = [System.Drawing.Color]::FromArgb(90, 200, 210) }
    light = @{ Top = [System.Drawing.Color]::FromArgb(255, 255, 255);  Bottom = [System.Drawing.Color]::FromArgb(232, 238, 244); Text = [System.Drawing.Color]::FromArgb(20, 40, 70); Accent = [System.Drawing.Color]::FromArgb(22, 110, 190) }
    amber = @{ Top = [System.Drawing.Color]::FromArgb(90, 58, 6);      Bottom = [System.Drawing.Color]::FromArgb(196, 138, 30); Text = [System.Drawing.Color]::White; Accent = [System.Drawing.Color]::FromArgb(255, 220, 120) }
}
$pal = $themeMap[$Theme]

$bitmap = New-Object System.Drawing.Bitmap $Width, $Height
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

try {
    # Background gradient
    $grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        [System.Drawing.PointF]::new(0, 0),
        [System.Drawing.PointF]::new($Width, $Height),
        $pal.Top, $pal.Bottom)
    $graphics.FillRectangle($grad, 0, 0, $Width, $Height)
    $grad.Dispose()

    # Font sizes scale with canvas, with a floor for short text
    $titleSize = [Math]::Max(34, [int]($Height / 8))
    $bodySize = [Math]::Max(22, [int]($Height / 16))
    $footSize = [Math]::Max(16, [int]($Height / 32))
    $titleFont = New-Object System.Drawing.Font($fontFamily, $titleSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $bodyFont = New-Object System.Drawing.Font($fontFamily, $bodySize, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $footFont = New-Object System.Drawing.Font($fontFamily, $footSize, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $titleBrush = New-Object System.Drawing.SolidBrush($pal.Text)
    $bodyBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(225, 255, 255, 255))
    $footBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(170, 255, 255, 255))
    $shadowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(110, 0, 0, 0))

    # --- Layout: title block vertically centered slightly above middle ---
    $margin = [int]($Width * 0.06)
    $contentWidth = $Width - ($margin * 2)

    # Measure total content height to vertically center the group
    $titleRect = New-Object System.Drawing.StringFormat
    $titleRect.Alignment = [System.Drawing.StringAlignment]::Center
    $titleRect.LineAlignment = [System.Drawing.StringAlignment]::Near
    $titleRect.FormatFlags = [System.Drawing.StringFormatFlags]::LineLimit

    # Use a simple rectangle for title measurement
    $titleRectF = [System.Drawing.RectangleF]::new($margin, 0, $contentWidth, $titleSize * 2.2)
    $titleSizeF = $graphics.MeasureString($Title, $titleFont, $titleRectF, $titleRect)

    $lineGap = [int]($bodySize * 1.9)
    $groupHeight = $titleSizeF.Height + $Lines.Count * $lineGap + 40

    $groupTop = ([int](($Height - $groupHeight) / 2))
    if ($groupTop -lt $margin) { $groupTop = $margin }

    # Accent rule under the title
    $ruleWidth = [Math]::Min([int]($contentWidth * 0.28), [int]$titleSizeF.Width)
    $ruleX = ([int](($Width - $ruleWidth) / 2))
    $ruleY = ($groupTop + [int]$titleSizeF.Height + 18)
    $rulePen = New-Object System.Drawing.Pen($pal.Accent, 4)
    $graphics.DrawLine($rulePen, $ruleX, $ruleY, ($ruleX + $ruleWidth), $ruleY)
    $rulePen.Dispose()

    # Draw title with soft shadow
    $titlePos = [System.Drawing.RectangleF]::new($margin, $groupTop, $contentWidth, $titleSize * 2.2)
    $graphics.DrawString($Title, $titleFont, $shadowBrush, ($titlePos.X + 2), ($titlePos.Y + 2), $titleRect)
    $graphics.DrawString($Title, $titleFont, $titleBrush, $titlePos, $titleRect)

    # Draw body lines, centered
    $bodyRect = New-Object System.Drawing.StringFormat
    $bodyRect.Alignment = [System.Drawing.StringAlignment]::Center
    $bodyRect.LineAlignment = [System.Drawing.StringAlignment]::Near
    $bodyRect.FormatFlags = [System.Drawing.StringFormatFlags]::LineLimit
    $bodyBox = [System.Drawing.RectangleF]::new($margin, 0, $contentWidth, $bodySize * 2)

    $y = $ruleY + 44
    foreach ($line in $Lines) {
        $graphics.DrawString($line, $bodyFont, $shadowBrush, $margin, ($y + 2), $bodyBox)
        $graphics.DrawString($line, $bodyFont, $bodyBrush, $margin, $y, $bodyBox)
        $y += $lineGap
    }

    # Footer pinned to the bottom
    if ($Footer) {
        $footRect = New-Object System.Drawing.StringFormat
        $footRect.Alignment = [System.Drawing.StringAlignment]::Center
        $footRect.LineAlignment = [System.Drawing.StringAlignment]::Near
        $footBox = [System.Drawing.RectangleF]::new($margin, 0, $contentWidth, $footSize * 2)
        $footY = ($Height - $footSize * 2.6)
        $graphics.DrawString($Footer, $footFont, $footBrush, $margin, $footY, $footBox)
    }

    $bitmap.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)

    $titleFont.Dispose(); $bodyFont.Dispose(); $footFont.Dispose()
    $titleBrush.Dispose(); $bodyBrush.Dispose(); $footBrush.Dispose(); $shadowBrush.Dispose()
} finally {
    $graphics.Dispose()
    $bitmap.Dispose()
}

Write-Host "Slide rendered: $Out (${Width}x$Height, theme=$Theme, font=$fontFamily, lines=$($Lines.Count))"

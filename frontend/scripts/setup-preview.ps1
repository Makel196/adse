$ErrorActionPreference = 'Stop'
$frontendDir = Split-Path -Parent $PSScriptRoot
$cacheDir = Join-Path $frontendDir 'node_modules\.cache\adse-preview'
$desktopDir = [Environment]::GetFolderPath('Desktop')
$iconPath = Join-Path $cacheDir 'adse.ico'
$sourcePath = Join-Path $frontendDir 'public\icons\icon-512.png'
New-Item -ItemType Directory -Path $cacheDir -Force | Out-Null

if ((Test-Path -LiteralPath $sourcePath) -and ((-not (Test-Path -LiteralPath $iconPath)) -or ((Get-Item -LiteralPath $sourcePath).LastWriteTimeUtc -gt (Get-Item -LiteralPath $iconPath).LastWriteTimeUtc))) {
    Add-Type -AssemblyName System.Drawing
    $source = [System.Drawing.Bitmap]::new($sourcePath)
    $bitmap = [System.Drawing.Bitmap]::new(256, 256)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $memory = [System.IO.MemoryStream]::new()
    try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.DrawImage($source, [System.Drawing.Rectangle]::new(0, 0, 256, 256))
        $bitmap.Save($memory, [System.Drawing.Imaging.ImageFormat]::Png)
        $pngBytes = $memory.ToArray()
        $iconFile = [System.IO.File]::Create($iconPath)
        $writer = [System.IO.BinaryWriter]::new($iconFile)
        try {
            $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]1)
            $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0); $writer.Write([byte]0)
            $writer.Write([uint16]1); $writer.Write([uint16]32)
            $writer.Write([uint32]$pngBytes.Length); $writer.Write([uint32]22)
            $writer.Write($pngBytes)
        } finally { $writer.Dispose(); $iconFile.Dispose() }
    } finally { $graphics.Dispose(); $source.Dispose(); $bitmap.Dispose(); $memory.Dispose() }
}

$shell = New-Object -ComObject WScript.Shell
$shortcutPath = Join-Path $desktopDir 'ADSE - Adil ve Sevgi.lnk'
$shortcut = $shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath = Join-Path $env:WINDIR 'System32\WindowsPowerShell\v1.0\powershell.exe'
$launchPath = Join-Path $PSScriptRoot 'launch-preview.ps1'
$shortcut.Arguments = '-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $launchPath + '"'
$shortcut.WorkingDirectory = $frontendDir
$shortcut.Description = 'Adil ve Sevgi - telefon onizlemesini ac'
$shortcut.WindowStyle = 7
if (Test-Path -LiteralPath $iconPath) { $shortcut.IconLocation = $iconPath + ',0' }
$shortcut.Save()

# Replace only the legacy launcher belonging to this checkout.
$legacyPath = Join-Path $desktopDir 'ADSE-Telefon-Onizleme.cmd'
if (Test-Path -LiteralPath $legacyPath) {
    $legacyText = Get-Content -LiteralPath $legacyPath -Raw
    $projectDir = Split-Path -Parent $frontendDir
    if ($legacyText.Contains($projectDir)) { Remove-Item -LiteralPath $legacyPath }
}
Write-Output ('Masaustu kisayolu hazir: ' + $shortcutPath)

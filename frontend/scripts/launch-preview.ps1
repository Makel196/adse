$ErrorActionPreference = 'Stop'
try {
    $frontendDir = Split-Path -Parent $PSScriptRoot
    $node = Get-Command node -ErrorAction Stop
    if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules\esbuild\package.json'))) {
        throw 'Ilk kurulum icin proje klasorundeki ADSE-Baslat.cmd dosyasini acin.'
    }
    & (Join-Path $PSScriptRoot 'setup-preview.ps1') | Out-Null
    $launcher = Join-Path $PSScriptRoot 'launch-preview.mjs'
    $result = & $node.Source $launcher 2>&1
    if ($LASTEXITCODE -ne 0) { throw ($result -join [Environment]::NewLine) }
} catch {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show(
        ('ADSE acilamadi.' + [Environment]::NewLine + [Environment]::NewLine + $_.Exception.Message),
        'ADSE - Adil ve Sevgi',
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Information
    ) | Out-Null
    exit 1
}

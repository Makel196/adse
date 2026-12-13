[CmdletBinding()]
param(
    [string]$ConfigPath = '',
    [ValidateRange(1, 900)][int]$WaitSeconds = 600
)
$ErrorActionPreference = 'Stop'
$releaseRoot = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
if ([string]::IsNullOrWhiteSpace($ConfigPath)) { $ConfigPath = Join-Path $releaseRoot '.local\push-publisher.json' }
try {
    if (-not (Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
        Write-Host 'Telefon bildirim yayini henuz yapilandirilmadi; yeni surum push bildirimi gonderilmedi.'
        exit 0
    }
    $configuration = [IO.File]::ReadAllText($ConfigPath) | ConvertFrom-Json
    $endpoint = 'https://kyohigqvchetmnijjpuh.supabase.co/functions/v1/push-dispatch'
    if ($configuration.url -cne $endpoint -or $configuration.secret -cnotmatch '^[a-f0-9]{64}$') {
        throw 'Bildirim yayincisi ayari gecersiz. Gizli degerler yazdirilmadi.'
    }
    $releaseMeta = [IO.File]::ReadAllText((Join-Path $releaseRoot 'frontend\dist\version.json')) | ConvertFrom-Json
    if ($releaseMeta.buildId -cnotmatch '^[A-Za-z0-9.-]{1,128}$') { throw 'Yayin surumu okunamadi.' }
    $deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
    $interval = 3
    $visible = $false
    do {
        try {
            $live = Invoke-RestMethod -Uri ('https://makel196.github.io/adse/version.json?t=' + [Guid]::NewGuid().ToString('N')) -Headers @{ 'Cache-Control' = 'no-cache' } -TimeoutSec 10
            $visible = $live.buildId -ceq $releaseMeta.buildId
        } catch { $visible = $false }
        $remaining = ($deadline - [DateTime]::UtcNow).TotalSeconds
        if ($visible -or $remaining -le 0) { break }
        Start-Sleep -Milliseconds ([int][Math]::Ceiling(1000 * [Math]::Min([double]$interval, $remaining)))
        $interval = [Math]::Min(15, $interval + 2)
    } while ($true)
    if (-not $visible) {
        Write-Host 'Pages yayini henuz hazir degil. Bildirim gonderilmedi. Yayin tamamlaninca Notify-ADSERelease.ps1 dosyasini yeniden calistirin.'
        exit 1
    }
    $headers = @{ 'x-adse-push-secret' = [string]$configuration.secret }
    $created = Invoke-RestMethod -Method Post -Uri $endpoint -Headers $headers -ContentType 'application/json' -Body '{"action":"release"}' -TimeoutSec 20 -MaximumRedirection 0
    if ($created.pushReady -ne $true) { throw 'Surum kaydi olusturuldu, fakat telefon bildirim saglayicisi henuz hazir degil.' }
    $dispatch = Invoke-RestMethod -Method Post -Uri $endpoint -Headers $headers -ContentType 'application/json' -Body '{"action":"dispatch"}' -TimeoutSec 55 -MaximumRedirection 0
    Write-Host ('Yeni surum bildirim kaydi: ' + [int]$created.created + '; gonderilen telefon bildirimi: ' + [int]$dispatch.sent)
} catch {
    Write-Host 'Bildirim yayini tamamlanamadi. Web yayini korunuyor; ayarlari kontrol edip Notify-ADSERelease.ps1 dosyasini yeniden calistirin.'
    exit 1
} finally {
    $headers = $null
    $configuration = $null
}

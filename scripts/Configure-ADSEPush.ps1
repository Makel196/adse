[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$notificationRoot = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$notificationConfig = $null
$notificationHeaders = $null
try {
    $notificationConfig = [IO.File]::ReadAllText((Join-Path $notificationRoot '.local\push-publisher.json')) | ConvertFrom-Json
    $notificationEndpoint = 'https://kyohigqvchetmnijjpuh.supabase.co/functions/v1/push-dispatch'
    if ($notificationConfig.url -cne $notificationEndpoint -or $notificationConfig.secret -cnotmatch '^[a-f0-9]{64}$') { throw 'Invalid private configuration.' }
    $notificationHeaders = @{ 'x-adse-push-secret' = [string]$notificationConfig.secret }
    $notificationConfigured = Invoke-RestMethod -Method Post -Uri $notificationEndpoint -Headers $notificationHeaders -ContentType 'application/json' -Body '{"action":"configure"}' -TimeoutSec 20 -MaximumRedirection 0
    if ($notificationConfigured.configured -ne $true) { throw 'Configuration not confirmed.' }
    $notificationDelivery = Invoke-RestMethod -Method Post -Uri $notificationEndpoint -Headers $notificationHeaders -ContentType 'application/json' -Body '{"action":"dispatch"}' -TimeoutSec 55 -MaximumRedirection 0
    if ($null -eq $notificationDelivery.sent) { throw 'Provider not confirmed.' }
    Write-Host ('Bildirim sunucusu baglandi. Google yetkisi dogrulandi; gonderilen bildirim: ' + [int]$notificationDelivery.sent)
} catch {
    Write-Host 'Bildirim sunucusu henuz dogrulanamadi. ADSE Supabase Edge Secrets alanindaki iki ozel degeri kontrol edin; sirlar yazdirilmadi.'
    exit 1
} finally {
    $notificationConfig = $null
    $notificationHeaders = $null
}

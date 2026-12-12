[CmdletBinding()]
param(
    [switch]$ValidateOnly,
    [switch]$Actions,
    [string]$Message = ''
)

$ErrorActionPreference = 'Stop'
$projectDir = [System.IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$frontendDir = Join-Path $projectDir 'frontend'
$git = (Get-Command git.exe -ErrorAction Stop).Source
$npm = (Get-Command npm.cmd -ErrorAction Stop).Source
$node = (Get-Command node.exe -ErrorAction Stop).Source

function Invoke-CheckedNative {
    param([string]$File, [string[]]$ArgumentList, [string]$Failure)
    & $File @ArgumentList
    if ($LASTEXITCODE -ne 0) { throw $Failure }
}

function Assert-PublishableFiles {
    param([string[]]$Paths)
    $privatePath = '(?i)(^|/)(node_modules|dist|artifacts|\.git|\.cache|\.local|\.gradle|build)/|(^|/)\.env($|\.(?!example$))|(^|/)(local|signing)\.properties$|\.(pem|key|p12|pfx|keystore|jks)$|(^|/)(service[-_]?account|credentials)[^/]*\.json$'
    $secretValue = '(?:sb_secret_[A-Za-z0-9_-]{16,}|sbp_[A-Za-z0-9]{25,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)'
    foreach ($relative in $Paths) {
        if ([string]::IsNullOrWhiteSpace($relative)) { continue }
        if ($relative.StartsWith('"')) { throw 'Alisilmadik dosya adi var. Git durumunu elle inceleyin; gonderim yapilmadi.' }
        $normalized = $relative.Replace('\', '/')
        if ($normalized -match $privatePath) { throw ('Yayina dahil edilemeyen ozel/uretilmis dosya: ' + $normalized) }
        $file = Join-Path $projectDir $relative
        if ((Test-Path -LiteralPath $file -PathType Leaf) -and $normalized -match '\.(ts|tsx|js|mjs|json|sql|yaml|yml|md|txt|cmd|ps1|html|css)$') {
            if ((Get-Item -LiteralPath $file).Length -gt 5MB) { throw ('Beklenmedik buyuk metin dosyasi: ' + $normalized) }
            $content = [System.IO.File]::ReadAllText($file)
            if ([regex]::IsMatch($content, $secretValue)) { throw ('Gizli anahtar olabilecek bir deger bulundu: ' + $normalized + '. Deger ekrana yazilmadi; gonderim yapilmadi.') }
        }
    }
}

Push-Location $projectDir
try {
    $branch = (& $git branch --show-current | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or $branch -ne 'main') { throw 'Yayin icin main dalinda olun. Dal otomatik degistirilmedi.' }

    $origin = ''
    if (-not $ValidateOnly) {
        $origin = (& $git remote get-url origin | Out-String).Trim()
        if ($LASTEXITCODE -ne 0 -or $origin -notmatch '^(?:https://github\.com/|git@github\.com:)([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$') {
            throw 'Bu projeye GitHub origin deposu baglayin. Ornek: git remote add origin https://github.com/KULLANICI/adse.git'
        }
        $repository = $Matches[1] + '/' + $Matches[2]
        Write-Host ('Yayin deposu: ' + $repository)
    }

    Write-Host '[1/5] Tur kontrolu, testler ve derleme yapiliyor...'
    Push-Location $frontendDir
    try {
        if (-not (Test-Path -LiteralPath (Join-Path $frontendDir 'node_modules\esbuild\package.json'))) {
            Invoke-CheckedNative $npm @('ci', '--no-audit', '--no-fund') 'Paket kurulumu tamamlanamadi.'
        }
        Invoke-CheckedNative $npm @('run', 'typecheck') 'Tur kontrolu basarisiz; yayin yapilmadi.'
        Invoke-CheckedNative $npm @('test') 'Testler basarisiz; yayin yapilmadi.'
        Invoke-CheckedNative $npm @('run', 'test:voice') 'Ses aktarici testleri basarisiz; yayin yapilmadi.'
        Invoke-CheckedNative $npm @('run', 'test:push') 'Bildirim aktarici testleri basarisiz; yayin yapilmadi.'
        Invoke-CheckedNative $node @('--test', 'scripts/build.test.mjs', 'scripts/publish-pages.test.mjs') 'Yayin yapilandirma testleri basarisiz; yayin yapilmadi.'
        $previousCloudRequirement = $env:ADSE_REQUIRE_CLOUD
        try {
            $env:ADSE_REQUIRE_CLOUD = 'true'
            Invoke-CheckedNative $npm @('run', 'build') 'Derleme basarisiz; yayin yapilmadi.'
        } finally {
            if ($null -eq $previousCloudRequirement) { Remove-Item Env:ADSE_REQUIRE_CLOUD -ErrorAction SilentlyContinue }
            else { $env:ADSE_REQUIRE_CLOUD = $previousCloudRequirement }
        }
    } finally { Pop-Location }

    Invoke-CheckedNative $node @('frontend/scripts/publish-pages.mjs', '--dry-run') 'Statik yayin paketi dogrulanamadi.'

    if ($ValidateOnly) {
        Write-Host 'Yerel kontroller tamamlandi. Git index, commit ve uzak depo degistirilmedi.'
        exit 0
    }

    Write-Host '[2/5] Gonderilecek dosyalar denetleniyor...'
    $candidatePaths = @(& $git -c core.quotepath=false ls-files --cached --others --exclude-standard)
    if ($LASTEXITCODE -ne 0) { throw 'Dosya listesi okunamadi.' }
    Assert-PublishableFiles $candidatePaths
    Invoke-CheckedNative $git @('diff', '--check') 'Dosyalarda bosluk/cakisma sorunu var; yayin yapilmadi.'
    & $git status --short
    if ($LASTEXITCODE -ne 0) { throw 'Git durumu okunamadi.' }

    $allowedRoots = @('.github', 'frontend', 'android-app', 'shared', 'supabase', 'docs', 'scripts', 'README.md', '.gitignore')
    $stagePaths = @($allowedRoots | Where-Object { Test-Path -LiteralPath (Join-Path $projectDir $_) })
    $stagePaths += @(Get-ChildItem -LiteralPath $projectDir -File -Filter 'ADSE-*.cmd' | ForEach-Object { $_.Name })
    if (Test-Path -LiteralPath (Join-Path $projectDir '.gitattributes')) { $stagePaths += '.gitattributes' }
    Invoke-CheckedNative $git (@('add', '--all', '--') + $stagePaths) 'Degisiklikler kaydedilecek alana alinamadi.'

    $stagedPaths = @(& $git -c core.quotepath=false diff --cached --name-only)
    if ($LASTEXITCODE -ne 0) { throw 'Kaydedilecek dosyalar okunamadi.' }
    Assert-PublishableFiles $stagedPaths
    foreach ($item in $stagedPaths) {
        if ($item -notmatch '^(\.github/|frontend/|android-app/|shared/|supabase/|docs/|scripts/|README\.md$|\.gitignore$|\.gitattributes$|ADSE-[^/]+\.cmd$)') {
            throw ('Bu guncelleme akisina ait olmayan dosya kaydedilecek alanda: ' + $item + '. Elle inceleyin; gonderim yapilmadi.')
        }
    }
    Invoke-CheckedNative $git @('diff', '--cached', '--check') 'Kaydedilecek degisikliklerde sorun bulundu; yayin yapilmadi.'
    & $git diff --cached --stat
    if ($LASTEXITCODE -ne 0) { throw 'Degisiklik ozeti alinamadi.' }

    & $git diff --cached --quiet
    $hasChanges = $LASTEXITCODE
    if ($hasChanges -gt 1) { throw 'Git degisiklik denetimi basarisiz.' }
    if ($hasChanges -eq 1) {
        if ([string]::IsNullOrWhiteSpace($Message)) {
            $Message = Read-Host 'Kisa guncelleme aciklamasi (bos birakilabilir)'
            if ([string]::IsNullOrWhiteSpace($Message)) { $Message = 'ADSE guncellemesi - ' + (Get-Date -Format 'yyyy-MM-dd HH:mm') }
        }
        $messageFile = [System.IO.Path]::GetTempFileName()
        try {
            [System.IO.File]::WriteAllText($messageFile, $Message, [System.Text.UTF8Encoding]::new($false))
            Write-Host '[3/5] Guncelleme kaydediliyor...'
            Invoke-CheckedNative $git @('commit', '--file', $messageFile) 'Commit olusturulamadi; GitHub gonderimi yapilmadi.'
        } finally { Remove-Item -LiteralPath $messageFile -ErrorAction SilentlyContinue }
    } else {
        Write-Host '[3/5] Yeni dosya degisikligi yok; mevcut main gonderilecek.'
    }

    Write-Host '[4/5] GitHub main dalina gonderiliyor...'
    Invoke-CheckedNative $git @('push', '--porcelain', 'origin', 'main') 'GitHub gonderimi basarisiz. Kimlik bilgilerini ve uzak main durumunu kontrol edin; zorla gonderim yapilmadi.'
    if ($Actions) {
        Write-Host '[5/5] Istege bagli Actions yolu secildi. Workflow otomatik baslamaz; Actions ekranindan Run workflow gerekir.'
        Write-Host 'Bu yolu kullanmadan once Pages kaynagini GitHub Actions yapin. Hesap kilidi varsa dogrudan yayin yolunu kullanin.'
        Write-Host ('Is akisini izleyin: https://github.com/' + $repository + '/actions')
    } else {
        Write-Host '[5/5] Hazir dosyalar dogrudan codex/pages yayin dalina gonderiliyor...'
        Invoke-CheckedNative $node @('frontend/scripts/publish-pages.mjs') 'Statik yayin gonderilemedi. main kaydi korunuyor; sorunu duzeltip yeniden calistirin.'
        Write-Host 'Pages kaynagi codex/pages / olmalidir. Dagitim tamamlaninca telefonlar yeni surumu algilar.'
        $powershell = (Get-Command powershell.exe -ErrorAction Stop).Source
        Invoke-CheckedNative $powershell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'Notify-ADSERelease.ps1')) 'Web yayini gonderildi, fakat yeni surum bildirim yayini tamamlanamadi.'
    }
    Write-Host 'Yeniden kurulum gerekmez. GitHub Pages adresini kontrol edin.'
} catch {
    Write-Host ('[!] ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
} finally { Pop-Location }

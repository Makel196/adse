[CmdletBinding()]
param(
    [string]$VersionName = '2.19.0',
    [ValidateRange(1, 2100000000)][int]$VersionCode = 22,
    [ValidateSet('direct', 'play')][string]$Distribution = 'direct',
    [string]$JdkPath = 'C:\Program Files\Android\Android Studio\jbr',
    [string]$SdkPath = (Join-Path $env:LOCALAPPDATA 'Android\Sdk'),
    [switch]$Online,
    [switch]$AllowUnconfiguredPush
)
$ErrorActionPreference = 'Stop'
$projectDir = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$androidDir = Join-Path $projectDir 'android-app'
$privateDir = Join-Path $androidDir '.local'
$keystorePath = Join-Path $privateDir 'adse-release.jks'
$signingPath = Join-Path $privateDir 'signing.properties'
$javaExe = Join-Path $JdkPath 'bin\java.exe'
$keytoolExe = Join-Path $JdkPath 'bin\keytool.exe'
$javacExe = Join-Path $JdkPath 'bin\javac.exe'
$buildTools = Join-Path $SdkPath 'build-tools\35.0.0'
$previousJavaHome = $env:JAVA_HOME
$previousAndroidHome = $env:ANDROID_HOME
$previousPassword = $null
$restoreSigningPassword = $false

function Invoke-AndroidTool {
    param([string]$File, [string[]]$ArgumentList)
    & $File @ArgumentList
    if ($LASTEXITCODE -ne 0) { throw ('Android araci basarisiz: ' + [IO.Path]::GetFileName($File)) }
}
try {
    if ($VersionName -notmatch '^\d+\.\d+\.\d+(?:\.\d+)?$') { throw 'Gecerli bir surum adi gerekli.' }
    $firebaseConfig = Join-Path $androidDir 'app\google-services.json'
    if (-not (Test-Path -LiteralPath $firebaseConfig -PathType Leaf) -and -not $AllowUnconfiguredPush) {
        throw 'Firebase google-services.json eksik. Bildirim kurulumu tamamlanmadan release APK hazirlanamaz. Yalniz derleme/lint kontrolu icin -AllowUnconfiguredPush kullanin; bu secenek APK veya yayin dosyasi uretmez.'
    }
    if ($AllowUnconfiguredPush) { Write-Output 'Yalniz push derleme/lint kontrolu: release imzasi okunmaz ve APK/yayin dosyasi uretilmez.' }
    if (-not $AllowUnconfiguredPush) {
        $previousPassword = $env:ADSE_ANDROID_STORE_PASSWORD
        $restoreSigningPassword = $true
    }
    foreach ($file in @($javaExe, $javacExe, $keytoolExe, (Join-Path $buildTools 'aapt.exe'), (Join-Path $buildTools 'apksigner.bat'), (Join-Path $SdkPath 'platforms\android-36\android.jar'))) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw ('Kurulu Android araci bulunamadi: ' + $file) }
    }
    $env:JAVA_HOME = $JdkPath
    $env:ANDROID_HOME = $SdkPath
    if (-not $AllowUnconfiguredPush) {
    New-Item -ItemType Directory -Force -Path $privateDir | Out-Null
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    $userGrant = '*' + $identity + ':(OI)(CI)F'
    Invoke-AndroidTool (Join-Path $env:WINDIR 'System32\icacls.exe') @($privateDir, '/inheritance:r', '/grant:r', $userGrant, '*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F')
    $hasKey = Test-Path -LiteralPath $keystorePath
    $hasSettings = Test-Path -LiteralPath $signingPath
    if ($hasKey -ne $hasSettings) { throw 'Imza anahtari ve yerel ayarlari birlikte gerekli. Varolan imza dosyasi degistirilmedi; yedeginizi geri yukleyin.' }
    if (-not $hasKey) {
        $randomBytes = [byte[]]::new(32)
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($randomBytes) } finally { $rng.Dispose() }
        $password = -join ($randomBytes | ForEach-Object { $_.ToString('x2') })
        $env:ADSE_ANDROID_STORE_PASSWORD = $password
        Invoke-AndroidTool $keytoolExe @('-genkeypair', '-noprompt', '-keystore', $keystorePath, '-alias', 'adse', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=ADSE, OU=Adil ve Sevgi, O=ADSE, C=TR', '-storepass:env', 'ADSE_ANDROID_STORE_PASSWORD', '-keypass:env', 'ADSE_ANDROID_STORE_PASSWORD')
        $settings = 'storeFile=' + $keystorePath.Replace('\', '/').Replace(':', '\:') + "`nstorePassword=" + $password + "`nkeyAlias=adse`nkeyPassword=" + $password + "`n"
        [IO.File]::WriteAllText($signingPath, $settings, [Text.UTF8Encoding]::new($false))
        $password = $null
    }
    }
    [IO.File]::WriteAllText((Join-Path $androidDir 'local.properties'), ('sdk.dir=' + $SdkPath.Replace('\', '/').Replace(':', '\:') + "`n"), [Text.UTF8Encoding]::new($false))
    $classes = Join-Path $androidDir 'build\navigation-checks'
    New-Item -ItemType Directory -Force -Path $classes | Out-Null
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-d', $classes, (Join-Path $androidDir 'app\src\main\java\app\adse\couple\TrustedNavigation.java'), (Join-Path $androidDir 'app\src\main\java\app\adse\couple\IntroSoundSession.java'), (Join-Path $androidDir 'app\src\main\java\app\adse\couple\IntroSoundPcm.java'), (Join-Path $androidDir 'app\src\main\java\app\adse\couple\PushBridgePolicy.java'), (Join-Path $androidDir 'app\src\main\java\app\adse\couple\NotificationTapQueue.java'), (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\UpdatePolicy.java'), (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\SiteWatchPolicy.java'), (Join-Path $androidDir 'tests\NavigationChecks.java'), (Join-Path $androidDir 'tests\IntroSoundChecks.java'), (Join-Path $androidDir 'tests\PushNotificationChecks.java'), (Join-Path $androidDir 'tests\UpdatePolicyChecks.java'), (Join-Path $androidDir 'tests\SiteWatchChecks.java'))
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-classpath', $classes, '-d', $classes, (Join-Path $androidDir 'app\src\main\java\app\adse\couple\FullscreenControls.java'), (Join-Path $androidDir 'tests\FullscreenControlsChecks.java'))
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.NavigationChecks')
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.IntroSoundChecks')
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.PushNotificationChecks')
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.UpdatePolicyChecks')
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.SiteWatchChecks')
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.FullscreenControlsChecks')
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-classpath', $classes, '-d', $classes, (Join-Path $androidDir 'app\src\main\java\app\adse\couple\StepBridgePolicy.java'), (Join-Path $androidDir 'tests\StepBridgeChecks.java'))
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.StepBridgeChecks')
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-classpath', $classes, '-d', $classes, (Join-Path $androidDir 'app\src\main\java\app\adse\couple\PlayerQuietPolicy.java'), (Join-Path $androidDir 'app\src\main\java\app\adse\couple\PlayerQuietState.java'), (Join-Path $androidDir 'tests\PlayerQuietChecks.java'))
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.PlayerQuietChecks')
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-classpath', $classes, '-d', $classes, (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\SiteCastPolicy.java'), (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\CastLease.java'), (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\CastPlaybackFilter.java'), (Join-Path $androidDir 'tests\SiteCastChecks.java'))
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.SiteCastChecks')
    Invoke-AndroidTool $javacExe @('--release', '17', '-encoding', 'UTF-8', '-classpath', $classes, '-d', $classes, (Join-Path $androidDir 'app\src\direct\java\app\adse\couple\PlayerChromeMetrics.java'), (Join-Path $androidDir 'tests\PlayerChromeMetricsChecks.java'))
    Invoke-AndroidTool $javaExe @('-cp', $classes, 'app.adse.couple.PlayerChromeMetricsChecks')
    Invoke-AndroidTool (Get-Command node.exe -ErrorAction Stop).Source @('--test', (Join-Path $androidDir 'tests\site-watch-observer.test.cjs'))
    Invoke-AndroidTool (Get-Command node.exe -ErrorAction Stop).Source @((Join-Path $projectDir 'frontend\scripts\generate-player-glyphs.mjs'), '--check')
    $javaHomeArgument = '-Dorg.gradle.java.home=' + $JdkPath
    $wrapperJar = Join-Path $androidDir 'gradle\wrapper\gradle-wrapper.jar'
    if (Test-Path -LiteralPath $wrapperJar -PathType Leaf) {
        $arguments = @($javaHomeArgument, '-classpath', $wrapperJar, 'org.gradle.wrapper.GradleWrapperMain', '--no-daemon', '-p', $androidDir)
    } else {
        $gradleRoot = Join-Path $env:USERPROFILE '.gradle\wrapper\dists\gradle-8.13-bin'
        $launcher = Get-ChildItem -LiteralPath $gradleRoot -Filter 'gradle-launcher-8.13.jar' -Recurse -File | Select-Object -First 1 -ExpandProperty FullName
        if (-not $launcher) { throw 'Gradle 8.13 kurulu degil ve proje wrapper dosyasi bulunamadi.' }
        $arguments = @($javaHomeArgument, '-classpath', $launcher, 'org.gradle.launcher.GradleMain', '--no-daemon', '-p', $androidDir)
    }
    if (-not $Online) { $arguments += '--offline' }
    $versionNameArgument = '-PappVersionName=' + $VersionName
    $versionCodeArgument = '-PappVersionCode=' + $VersionCode
    $arguments += @($versionNameArgument, $versionCodeArgument)
    $variant = if ($Distribution -eq 'direct') { 'Direct' } else { 'Play' }
    if ($AllowUnconfiguredPush) { $arguments += @('-PunconfiguredPushChecks=true', (':app:compile' + $variant + 'DebugJavaWithJavac'), (':app:lint' + $variant + 'Debug')) }
    else {
        $arguments += @((':app:assemble' + $variant + 'Release'), (':app:lint' + $variant + 'Release'))
        if ($Distribution -eq 'play') { $arguments += ':app:bundlePlayRelease' }
    }
    Invoke-AndroidTool $javaExe $arguments
    if ($AllowUnconfiguredPush) { Write-Output 'Push derleme/lint kontrolu tamamlandi; release APK ve artifacts degistirilmedi.'; return }
    $apk = Join-Path $androidDir ('app\build\outputs\apk\' + $Distribution + '\release\app-' + $Distribution + '-release.apk')
    if (-not (Test-Path -LiteralPath $apk)) { throw 'Imzali APK olusmadi.' }
    $outDir = Join-Path $androidDir 'artifacts'
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    $artifactPrefix = if ($Distribution -eq 'direct') { 'ADSE-' } else { 'ADSE-Play-' }
    $versioned = Join-Path $outDir ($artifactPrefix + $VersionName + '.apk')
    Copy-Item -LiteralPath $apk -Destination $versioned -Force
    if ($Distribution -eq 'direct') { Copy-Item -LiteralPath $apk -Destination (Join-Path $outDir 'ADSE.apk') -Force }
    Invoke-AndroidTool (Join-Path $buildTools 'apksigner.bat') @('verify', '--verbose', '--print-certs', $versioned)
    Invoke-AndroidTool (Join-Path $buildTools 'zipalign.exe') @('-c', '4', $versioned)
    Invoke-AndroidTool (Join-Path $buildTools 'aapt.exe') @('dump', 'badging', $versioned)
    $digest = (Get-FileHash -LiteralPath $versioned -Algorithm SHA256).Hash.ToLowerInvariant()
    $downloadUrl = if ($Distribution -eq 'direct') { 'https://github.com/Makel196/adse/releases/download/v' + $VersionName + '/ADSE.apk' } else { $null }
    if ($Distribution -eq 'play') {
        # The Play edition must never carry website playback, casting or package installation code.
        & (Get-Command node.exe -ErrorAction Stop).Source (Join-Path $PSScriptRoot 'Check-PlayPackage.mjs') $versioned (Join-Path $buildTools 'aapt.exe') (Join-Path $JdkPath 'bin\jar.exe')
        if ($LASTEXITCODE -ne 0) { throw 'Play paketi denetimi gecmedi.' }
        $bundle = Join-Path $androidDir 'app\build\outputs\bundle\playRelease\app-play-release.aab'
        if (-not (Test-Path -LiteralPath $bundle)) { throw 'Play paketi (AAB) olusmadi.' }
        $bundleCopy = Join-Path $outDir ('ADSE-Play-' + $VersionName + '.aab')
        Copy-Item -LiteralPath $bundle -Destination $bundleCopy -Force
        Invoke-AndroidTool (Join-Path $JdkPath 'bin\jarsigner.exe') @('-verify', $bundleCopy)
        Write-Output ('Play paketi hazir: ' + $bundleCopy)
    }
    $record = @{ applicationId='app.adse.couple'; versionName=$VersionName; versionCode=$VersionCode; distribution=$Distribution; sha256=$digest; size=(Get-Item -LiteralPath $versioned).Length; url=$downloadUrl; builtAt=[DateTime]::UtcNow.ToString('o') }
    $infoName = if ($Distribution -eq 'direct') { 'build-info.json' } else { 'build-info-play.json' }
    [IO.File]::WriteAllText((Join-Path $outDir $infoName), ($record | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
    Write-Output ('APK hazir: ' + $versioned)
    Write-Output ('SHA256: ' + $digest)
} catch {
    Write-Error $_.Exception.Message
    exit 1
} finally {
    $restoreVariables = @(@('JAVA_HOME', $previousJavaHome), @('ANDROID_HOME', $previousAndroidHome))
    if ($restoreSigningPassword) { $restoreVariables += ,@('ADSE_ANDROID_STORE_PASSWORD', $previousPassword) }
    foreach ($item in $restoreVariables) {
        if ($null -eq $item[1]) { [Environment]::SetEnvironmentVariable($item[0], $null, 'Process') }
        else { [Environment]::SetEnvironmentVariable($item[0], $item[1], 'Process') }
    }
}

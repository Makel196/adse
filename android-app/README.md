# ADSE Android APK

`app.adse.couple` kimlikli, imzalı Android uygulaması. Android 8.0 ve üzerini hedefler; açılışta yalnızca [ADSE'nin HTTPS yayınını](https://makel196.github.io/adse/) yükler. Web arayüzü ve ortak özellikler bu adresten güncellenir. Kamera, mikrofon, konum veya dosya erişimi istemez; tek uygulama izni internettir.

## Kurma ve davete katılma

1. Yayımlanan `ADSE.apk` dosyasını telefona indirip açın. Android isterse dosyayı açtığınız tarayıcı/dosya uygulaması için bu APK'nın kurulmasına izin verin.
2. ADSE ikonunu açın. İlk kişi kendi adını ve sevgilisinin adını yazarak **Dünyamızı oluştur** desin; **Sevgilini davet et** üzerinden bağlantıyı paylaşsın. Diğer kişi bu davetten **Davetle katıl** düğmesine dokunsun. Her çift ayrı dünyadadır; e-posta veya şifre gerekmez. İsimler daha sonra ayarlardan değiştirilebilir.
3. Davet Chrome'da açıldıysa **Android uygulamasında aç** düğmesi `adse://join?invite=…` üzerinden kurulu ADSE'ye aktarır. Davet bağlantısı uygulamaya elle de yapıştırılabilir.

APK'nın oturumu Chrome'dan ayrıdır; Chrome'da giriş yapılmış olması APK'da oturum açıldığı anlamına gelmez. Doğrulanmış HTTPS App Links iddiası yoktur. Dış uygulamalara kayıtlı özel şema yalnızca `adse://open` ve 64 hexadecimal karakterli `adse://join?invite=…` biçimini kabul eder; başka bir adresi uygulamanın içine taşımaz.

## Yakınlaştırma ve tema

1.9.2 / versionCode 3 paketi WebView yakınlaştırma desteğini ve yakınlaştırma kontrollerini kapatır. Metin ölçeği ve başlangıç ölçeği değiştirilmez; kaydırma ve dokunma davranışları korunur.

Paket web görünümüyle birlikte pencere arka planını, yükleme/hata alanını, yeniden deneme düğmesini ve sistem çubuğu simgelerini de temaya uyarlar. Açık/koyu tercihi sonraki açılışlarda korunur. Sistem seçeneği Android’in gece modunu izler; özel tema tercihi sistem değişince değiştirilmez. Normal APK güncellemesinde eşleşme ve uygulama verisi korunur.

Yeni native sürüm ADSEAndroid/2.0 işaretini gönderir. Güvenilir ADSE sayfasının üst çerçevesinden gelen adse://theme mesajı yalnızca üç tercih ve iki renk modu kabul eder; dış intent filtresine kayıtlı değildir. Yanlış kaynak, alt çerçeve, ilave/tekrarlanan parametreler ve tutarsız tercihler reddedilir. JavaScript–Java nesne köprüsü eklenmez. Android’in gerçek sistem modu, güvenilir sayfaya yalnızca sabit bir boolean DOM olayıyla bildirilir; böylece WebView’ın Activity temasına bağlı renk modu sinyali sistem tercihini yanlış yönlendirmez. Otomatik renk ters çevirme kullanılmaz.

## Yeniden derleme

Windows için JDK ve Android SDK kurulu olmalıdır. Bu bilgisayardaki Android Studio JBR 21, SDK 36 / Build Tools 35.0.0, Android Gradle Plugin 8.12.0 ve Gradle 8.13 kullanılmıştır. Resmî Gradle wrapper dosyaları projededir; dağıtımın SHA-256 özeti sabitlenmiştir. İlk kullanımda Gradle önbellekte yoksa resmî dağıtım indirilir ve özeti doğrulanır. Yeni SDK lisansları otomatik kabul edilmez.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Build-Android.ps1 -VersionName 1.9.2 -VersionCode 3
```

APK'lar `android-app/artifacts/ADSE-1.9.2.apk` ve `android-app/artifacts/ADSE.apk` olarak hazırlanır. Script yerel URL/davet kontrollerini, release derlemesini ve lint'i çalıştırır; APK imzasını, hizalamasını ve manifest bilgisini doğrular. `build-info.json` dosyasında APK'nın SHA-256 özeti bulunur. Eksik önbellek bağımlılıklarını resmî Maven depolarından almak gerekirse `-Online` kullanılabilir; SDK paketi indirme kapalıdır. Farklı kurulumlarda `-JdkPath` ve `-SdkPath` verilebilir.

Android kabuğu değiştiğinde aynı imza anahtarı ve artırılmış `VersionCode` ile yeni APK üretin. Yalnızca web uygulaması değiştiğinde yeniden APK kurmak gerekmez. Kaldırıp yeniden kurmak yerel WebView oturumunu silebilir; normal APK güncellemesi hesabı korur.

Telefon değiştirmeden veya uygulama verilerini silmeden önce **Telefon değiştirirken** alanından kendi giriş anahtarınızı oluşturup saklayın. Yeni telefondaki **Cihazımı değiştirdim** alanı aynı profili taşır; anahtar tek kullanımlıktır ve eski cihaz kimliğinin oda erişimini kaldırır.

## İmzalama anahtarı

İlk derlemede `android-app/.local/` içinde kalıcı release anahtarı ve yerel imza ayarları oluşturulur. Bu klasör yalnızca mevcut Windows kullanıcısı, SYSTEM ve Administrators için izinlidir; Git'e dahil edilmez. Anahtar ve ayarlar birlikte korunmalı ve güvenli bir yedeği alınmalıdır. Bunlar kaybolursa mevcut APK'nın üzerine aynı imzayla güncelleme üretilemez. Anahtarlar, şifreler ve imza ayarları GitHub'a yüklenmez.

## Güvenlik ve test kapsamı

Uygulama içine yalnızca `https://makel196.github.io/adse/` altındaki yollar alınır. Diğer kullanıcı seçimiyle açılan HTTPS bağlantıları sistem tarayıcısına gider. HTTP, dosya/content erişimi, karma içerik ve sertifika hatasında devam etme kapalıdır; JavaScript–Java köprüsü yoktur. Ortak hesap oturumu WebView'ın kendi uygulama verisinde tutulur; Android yedekleme kapalıdır.

57 düz Java URL/davet/tema kontrolü ile derleme/lint, `aapt`, `apksigner` ve `zipalign` doğrulaması yapılır. Bunlar fiziksel telefonda test yerine geçmez. Cihaz kurulumu veya emülatör işlemi bu build scriptinin parçası değildir.

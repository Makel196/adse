# ADSE Android APK

`app.adse.couple` kimlikli, imzalı Android uygulaması. Android 8.0 ve üzerini hedefler; açılışta yalnızca [ADSE'nin HTTPS yayınını](https://makel196.github.io/adse/) yükler. Web arayüzü ve ortak özellikler bu adresten güncellenir. İnternet, uygulama içi sesli görüşme için mikrofon ve Chromium'un görüşme ses yönlendirmesi için normal MODIFY_AUDIO_SETTINGS izni kullanır. Mikrofon izni yalnızca görüşme başlatılırken Android tarafından sorulur; normal ses yönlendirme izni ayrı bir kullanıcı penceresi açmaz. Kamera, Bluetooth, konum veya dosya erişimi istemez.

## Kurma ve davete katılma

1. Yayımlanan `ADSE.apk` dosyasını telefona indirip açın. Android isterse dosyayı açtığınız tarayıcı/dosya uygulaması için bu APK'nın kurulmasına izin verin.
2. ADSE ikonunu açın. İlk kişi kendi adını ve sevgilisinin adını yazarak **Dünyamızı oluştur** desin; **Sevgilini davet et** üzerinden bağlantıyı paylaşsın. Diğer kişi bu davetten **Davetle katıl** düğmesine dokunsun. Her çift ayrı dünyadadır; e-posta veya şifre gerekmez. İsimler daha sonra ayarlardan değiştirilebilir.
3. Davet Chrome'da açıldıysa **Android uygulamasında aç** düğmesi `adse://join?invite=…` üzerinden kurulu ADSE'ye aktarır. Davet bağlantısı uygulamaya elle de yapıştırılabilir.

APK'nın oturumu Chrome'dan ayrıdır; Chrome'da giriş yapılmış olması APK'da oturum açıldığı anlamına gelmez. Doğrulanmış HTTPS App Links iddiası yoktur. Dış uygulamalara kayıtlı özel şema yalnızca `adse://open` ve 64 hexadecimal karakterli `adse://join?invite=…` biçimini kabul eder; başka bir adresi uygulamanın içine taşımaz.

## Yakınlaştırma ve tema

2.3.0 / versionCode 5 paketi WebView yakınlaştırma desteğini ve yakınlaştırma kontrollerini kapatır. Metin ölçeği ve başlangıç ölçeği değiştirilmez; kaydırma ve dokunma davranışları korunur.

Paket web görünümüyle birlikte pencere arka planını, yükleme/hata alanını, yeniden deneme düğmesini ve sistem çubuğu simgelerini de temaya uyarlar. Açık/koyu tercihi sonraki açılışlarda korunur. Sistem seçeneği Android’in gece modunu izler; özel tema tercihi sistem değişince değiştirilmez. Normal APK güncellemesinde eşleşme ve uygulama verisi korunur.

Yeni doğrudan native sürüm ADSEAndroid/2.19.0 işaretini gönderir. Güvenilir ADSE sayfasının üst çerçevesinden gelen adse://theme mesajı yalnızca üç tercih ve iki renk modu kabul eder; dış intent filtresine kayıtlı değildir. Yanlış kaynak, alt çerçeve, ilave/tekrarlanan parametreler ve tutarsız tercihler reddedilir. JavaScript–Java nesne köprüsü eklenmez. Android’in gerçek sistem modu, güvenilir sayfaya yalnızca sabit bir boolean DOM olayıyla bildirilir; böylece WebView’ın Activity temasına bağlı renk modu sinyali sistem tercihini yanlış yönlendirmez. Otomatik renk ters çevirme kullanılmaz.

## Açılış melodisi

2.3.0 sürümü, gerçek açılış ekranı gösterilirken uygulamadaki ses tercihini ve seviyesini kullanan kısa, özgün dört notalı bir melodi çalar. Minik Kalpler ve Ay Işığı temaları desteklenir. Melodi cihazda 44,1 kHz mono PCM olarak üretilir; ses dosyası veya üçüncü taraf isteği gerekmez. Sistem ses seviyesi, sessiz durumu ve hoparlör seçimi değiştirilmez; ek izin istenmez. WebView’ın medya için kullanıcı dokunuşu koşulu korunur.

Güvenilir üst sayfa tamamlandığında her sayfa için rastgele 128 bitlik bir açılış anahtarı `document.documentElement.dataset.introToken` alanına yazılır ve `adse-intro-ready` olayı gönderilir. Yalnızca bu anahtarı taşıyan, güvenilir ana çerçeveden gelen dar `adse://intro` play/stop istekleri kabul edilir. Bir sayfa için tek çalma hakkı vardır; bilinmeyen/tekrarlanan parametreler, geçersiz tema veya seviye, eski anahtar ve alt çerçeve reddedilir. Bu şema dış intent filtresine eklenmez. Java nesne köprüsü yoktur.

Sayfa değişimi, hata, dış bağlantı, uygulamadan ayrılma, ekran kilidi veya Activity kapanışı sesi hemen durdurup AudioTrack kaynağını bırakır. Normal tamamlanma da kısa bir zaman sınırıyla kaynağı bırakır. Sessiz veya sıfır seviyeli tercih web katmanında isteği engeller.

## Arka plan bildirimleri

2.5.0 / versionCode 6 paketi Firebase Cloud Messaging kullanır; arka planda sorgulama veya foreground service çalıştırmaz. Android 13 ve üzerinde `POST_NOTIFICATIONS` izni yalnızca uygulamadaki bildirimleri açma düğmesine gerçek dokunuşla istenir. Sistem bildirim ayarları ve ses seviyesi değiştirilmez. Firebase kurulmamış pakette izin penceresi açılmaz; `setup-required` durumu bildirilir.

Firebase projesine Android uygulaması `app.adse.couple` olarak eklenmeli ve istemci yapılandırması `android-app/app/google-services.json` konumuna konmalıdır. Bu istemci dosyası Git tarafından yok sayılır; servis hesabı anahtarı değildir. Sunucuya ait FCM kimlik bilgileri APK'ya veya bu dosyaya eklenmez. Sunucu göndericisinin ve bildirim veritabanı geçişinin de ayrıca kurulması gerekir. Kurulum tamamlanmadan gerçek FCM teslimatı doğrulanmış sayılmaz. FCM için Google Play hizmetleri bulunan bir cihaz gerekir.

Bağımlılıklar resmî [Firebase Android kurulum belgesi](https://firebase.google.com/docs/android/setup) ve Google Maven üzerinden doğrulanmıştır: BoM 35.3.0, Cloud Messaging 26.0.3, Google Services eklentisi 4.6.0. Token tabanlı HTTP v1 gönderimiyle uyumluluk için mevcut `getToken`/`onNewToken` yolu kullanılır; yeni FID tabanlı gönderime geçilmez. Analytics eklenmez; otomatik token kaydı başlangıçta kapalıdır.

Bildirim köprüsü aynı sayfanın 128 bitlik `introToken` anahtarını kullanır. `adse://notifications` yalnızca `status`, `enable`, `token`, `bind` ve `unbind` eylemlerini kabul eder. Güvenilir üst sayfa, ana çerçeve, GET, yönlendirme olmaması, güncel anahtar ve Activity'nin önde olması zorunludur. `enable` ayrıca gerçek kullanıcı dokunuşu ister. `bind` yalnızca `action`, küçük harf UUID `binding` ve `token`; diğer eylemler yalnızca `action` ve `token` alanlarını kabul eder. Java nesne köprüsü eklenmez.

İzin/kurulum sonucu `adse-push-status`, token ve kalıcı cihaz UUID'si `adse-push-token` DOM olayıyla yalnız güvenilir öndeki sayfaya aktarılır. Supabase oturumu Java'ya verilmez. Web katmanı token'ı kendi doğrulanmış oturumuyla kaydettikten sonra sunucunun döndürdüğü binding UUID'sini native katmana bağlar. Çıkışta `unbind` bu bağlantıyı internet gerektirmeden kalıcı olarak siler ve mevcut bildirimi kaldırır.

Sunucu HTTP v1 **yalnız data** mesajı göndermelidir: `type=adse-new-changes`, ilgili `bindingId`, UUID `eventId` ve en fazla 160 karakterli `title`. Üst düzey `notification` payload kullanılmaz; Android'in otomatik gösterimi uygulama filtresini atlayabilir. Native servis yalnız aktif bağlantıyla eşleşen mesajı, sabit “ADSE” üst başlığı ve “Adil yeni bir film ekledi” gibi kişi/işlem başlığıyla gösterir. Geçersiz metin genel açıklamaya döner; not, şiir, miktar, oda veya payload URL'si kullanılmaz. Her olayın ayrı bildirimi ve immutable PendingIntent'i vardır. Dokunma hedefi mevcut cihaz eşleşmesiyle tekrar doğrulanır. `adse-open-notifications` olayı, güvenilir sayfanın ilk `status` isteğiyle dinleyicileri hazır olduğunda `{eventId}` ile bir kez gönderilir; eski callback yeni dokunuşu tüketemez. Çıkış ADSE'nin görünen bildirimlerini temizler.

## Uygulama içinden Android güncellemesi

2.19.0 / versionCode 22 doğrudan APK sürümü `ADSEAndroid/2.19.0` işaretini gönderir; 2.6 ile eklenen uygulama içi güncelleyiciyi içerir. Kullanıcının **Güncellemeyi kontrol et** dokunuşu, sabit Pages manifestini kontrol eder, daha yeni APK'yı uygulamanın özel önbelleğine indirir ve sayfa hâlâ güvenilir/öndeyse Android'in kurulum onayını açar. APK'yı dosya yöneticisinde aramak veya tarayıcıya göndermek gerekmez. İlk kurulum veya bu yeteneği taşımayan eski bir APK'dan geçiş yine bir kez APK kurulmasını gerektirir.

Manifestin `android` nesnesi `version`, `versionCode`, küçük harf SHA-256 `sha256`, byte cinsinden `size` ve `url` alanlarını taşır. Tek kabul edilen başlangıç adresi `https://github.com/Makel196/adse/releases/download/v<version>/ADSE.apk` biçimidir; `latest` veya başka depo/dosya kabul edilmez. En fazla dört yönlendirme, yalnız resmî GitHub release CDN alanlarına ve HTTPS üzerinden izlenir. İndirme en fazla 80 MiB'dır; ağ bağlantısı/okuma zaman aşımı ve işlem süresi sınırlıdır. Dosya uzunluğu, hash, gerçek APK paket adı, manifestle aynı ve kurulu olandan büyük versionCode, sürüm adı ve kurulu APK'nın mevcut imzalayan sertifikaları ayrı ayrı doğrulanır. Manifestte yazılı bir sertifika kimliği güven kaynağı sayılmaz.

Kurulum Android `PackageInstaller` oturumu üzerinden yapılır. Android 12+ için kullanıcı onayı açıkça zorunlu tutulur; eski desteklenen Android sürümlerinde de uygulama sessiz kurulum yetkisi istemez. Android 8+ ADSE'nin uygulama yükleme iznini gerektirirse yalnız **ADSE'ye ait** izin sayfası açılır. Kullanıcı bu izni kendisi verir; aynı güvenilir sayfaya beş dakika içinde dönüş yalnız bekleyen açık güncelleme isteğini sürdürür. Son Android kurulum onayı yine kullanıcıya aittir. Başka arka plan/sayfa geçişi otomatik kurulum niyetini iptal eder; hazırlanmış APK için yeniden **Kur** dokunuşu gerekir. Activity veya süreç yeniden oluşturulduğunda eski kurulum niyeti sürdürülmez. Depolama izni, genel dosya sağlayıcısı veya bilinmeyen kaynak iznini atlayan bir yol kullanılmaz.

Dar `adse://update` köprüsü yalnız `action=check|status|install` ve geçerli sayfanın `token` alanını kabul eder. Güvenilir ana sayfa/ana çerçeve, GET, yönlendirme olmaması ve Activity'nin önde olması gerekir; `check` ve `install` gerçek dokunuş ister. `status` yalnız durum bildirir, indirme/kurulum başlatmaz. `adse-update-status` olayı kontrol, indirme yüzdesi, izin, hazır/kurulum/güncel/hata durumlarını bildirir. Kapalı uygulamaya yeni sürüm FCM bildirimi bu yoldan bağımsızdır; bildirim gelmesi kendiliğinden indirme veya kurulum yapmaz.

Varsayılan `direct` flavor, yalnız kendi manifestinde `REQUEST_INSTALL_PACKAGES` taşır. `-Distribution play` gelecekteki mağaza paketi için bu izni dışarıda bırakır, kendini `ADSEAndroid/<sürüm> ADSEDistribution/Play` olarak işaretler ve APK güncelleyiciyi kapatır. Doğrudan flavor dahi Google Play'den (`com.android.vending`) yüklenmişse bu yolu reddeder. Bu ayrım Google Play yayını veya Play In-App Updates desteğinin mevcut olduğu anlamına gelmez; Play Core akışı ayrıca uygulanmalıdır. Play çıktısı doğrudan dağıtımın `ADSE.apk` dosyasının yerine kopyalanmaz.

## Yerel tam ekran ve deneysel site oynatıcısı

Ana ADSE sayfasındaki izinli YouTube oynatıcısının ve normal HTML videonun kendi tam ekran düğmesi Android `WebChromeClient` custom-view yolunu kullanır. Aynı Activity içinde tek tam ekran sahibi vardır; Geri önce tam ekrandan çıkar. Önceki sistem çubukları ve pencere boşlukları geri yüklenir. Ekranı çevirmek Activity'yi yeniden oluşturmadan düzeni günceller; yön kilidi, ses seviyesi veya ses odağı zorlanmaz. Tam ekran her telefona özeldir; diğer kişiye tam ekran/volume/mute komutu gönderilmez ve yalnız tam ekrana girip çıkmak oynatma komutu üretmez.

Android 2.17.0 sürümünde tam ekran görünümü sistem çubuklarını gizler ve Android’in ekran boşluklarını iki kez uygulamasını önler. YouTube çerçevesi aynı oturumda genişletilir. ADSE açıklaması ve düğmeleri oynatıcı altında alan kaplamaz. Geri tuşu tam ekrandan çıkar.

Film açma paneli yerleştirme alanının içinde bulunur. Android böylece paneli başka bir iletişim kutusu sanmaz. İlk oynatmadan sonra site ekranında kalan kullanıcı **ADSE’ye dön** düğmesiyle hedefin konumunu yeniden ölçebilir. Yerleştirme isteği yalnızca o telefonda çalışır ve oda saatini değiştirmez.

Android 2.13.0, kullanıcının seçtiği herkese açık HTTPS video sayfasını ayrı bir WebView içinde açar. Site, ADSE ana sayfasının yerini almaz. Geri tuşu önce tam ekrandan çıkar. Oynatıcıyı kapatmak veya uygulamayı arka plana almak o cihazın izleme oturumunu bitirir.

Desteklenen kaynaklar arasında MP4, M4V, WebM, OGG, OGV ve M3U8 bağlantıları ile görünür bir HTML5 video sunan sayfalar bulunur. Gerçek oynatma WebView ve kodek desteğine bağlıdır. Ana sayfada ve açık Shadow DOM içinde tek, görünür, süre ve arama bilgisi hazır bir video aranır. Gömülü oynatıcı için kullanıcı **Oynatıcı seç** üzerinden görünür alt çerçevenin kaynağını seçer. Seçim gerektiğinde sayfa yeniden açılır. Kapalı bileşenler, belirsiz videolar ve korumalı içerik sınırlıdır. YouTube yalnız resmî oynatıcıya gider.

2.19.0 ile sayfada başka video yoksa, doğrulama adımı görünmüyorsa ve tek bir gömülü oynatıcı tam ekrana izin veriyorsa o oynatıcı kendiliğinden seçilir. Bir film açılışında aynı kaynak en çok iki kez, bütün kaynaklar toplam altı kez denenir. **Siteye dön** otomatik seçimi kapatır. Aynı kökenden gelen çerçevelerden biri diğerlerinin en az 1,5 katı büyükse listede o sunulur. Oynatıcının içindeki başka bir kökene ait çerçeveler ve başka kökene yönlenen oynatıcılar desteklenmez.

AndroidX WebKit 1.18.0 kullanılır; Google Maven AAR metadata'sı `minCompileSdk=33` olduğundan SDK 36 ile uyumludur. Çalışma anında `MULTI_PROFILE`, `DOCUMENT_START_SCRIPT` ve `WEB_MESSAGE_LISTENER` zorunludur. Film görünümü başka ayar/gezinti yapılmadan `ADSESiteWatch` adlı ayrı Profile'a bağlanır; varsayılan ADSE profiline fallback yoktur. Site kendi profil verisini kullanır; ana ADSE çerezi, WebStorage veya Supabase oturumu siteye aktarılmaz. [Resmî Profile API](https://developer.android.com/reference/androidx/webkit/Profile), [document-start/message API](https://developer.android.com/reference/androidx/webkit/WebViewCompat).

Yerel gözlemci seçilen sayfanın tam kökenine ve varsa seçilen oynatıcının tam kökenine bağlanır. Doğrudan video için yerel bir oynatıcı belgesi kullanılır. Önceden desteklenen .nl film bağlantıları kendi .mobi oynatıcı denetimini korur. WebKit kaynak kökenini ve çerçeveyi bildirir. Her komut güncel oynatıcı oturumu için değerlendirilir. Oda bilgileri ve ana ADSE oturumu siteyle paylaşılmaz.

Site penceresinde uygulama bağlantıları, popup, dosya seçimi, indirme ve mikrofon veya kamera erişimi kapalıdır. Üst sayfa seçilen adreste kalır. Sertifika, CSP, karma içerik ve DRM kuralları korunur.

Kod testleri video olaylarını, bağlantı kurallarını, yerleşimi ve oynatma yetkisini kapsar. Fiziksel telefonlar ve TV ile doğrulama ayrıca gerekir.

Yayımlanmış ADSE başka bir sayfanın çerçevesinde başlatılmaz; tema ve kimlik sağlayıcıları başlamadan kontrol edilir. Yerel masaüstü önizlemesi yalnız aynı kökenli loopback çerçevesinde çalışabilir.

## Birlikte izleme ve sesli görüşme

Güvenilir ADSE ana sayfası içinde yalnızca resmî `www.youtube.com/embed/<video-id>` ve `www.youtube-nocookie.com/embed/<video-id>` HTTPS oynatıcı alt çerçeveleri açılabilir. YouTube sayfası uygulamanın ana oturum sayfasının yerini alamaz. Diğer video sayfaları için genel iframe izni verilmez. Yönetici videoyu başlattığında diğer telefondaki oynatıcı otomatik olarak takip edebilir. Cihaz bir dokunuş gerektirirse kullanıcıya yerel başlatma seçeneği sunulur.

Sesli görüşmede yalnızca ADSE'nin tam HTTPS kökeninden, güvenilir ADSE ana sayfası açıkken gelen ses yakalama isteği kabul edilir. Android mikrofon izni verilmemişse işletim sistemi izni sorar; yalnızca ses kaynağı yetkilendirilir. Kamera, bilinmeyen kaynaklar ve üçüncü taraf oynatıcı mikrofon istekleri reddedilir. İstekler sayfa değişiminde, iptalde veya uygulama kapanışında bırakılır. Başka uygulamaya geçmek veya ekranı kilitlemek görüşmeyi durdurur; arka planda arama/servis yoktur. Native kabuk bu geçişte `adse-app-hidden` olayını gönderir; web katmanı mikrofon izlerini ve bağlantıyı kapatır. Android'in ilk izin penceresi bu kapatma olayını kendi başına tetiklemez.

Chromium'un iletişim cihazı seçimi hem RECORD_AUDIO hem MODIFY_AUDIO_SETTINGS ister; bu iki izin eksikse cihaz seçimi veya yankı giderme ile ses yakalama başarısız olabilir. MODIFY_AUDIO_SETTINGS Android'de normal koruma seviyesindedir. ADSE'nin kendi native kodu sistem ses seviyesini, sessiz durumunu veya hoparlör tercihini zorla değiştirmez; WebView görüşme yönlendirmesini kendi yönetir. [Chromium AudioManagerAndroid kaynağı](https://raw.githubusercontent.com/chromium/chromium/main/media/base/android/java/src/org/chromium/media/AudioManagerAndroid.java) ve [Android izin açıklaması](https://developer.android.com/reference/android/Manifest.permission#MODIFY_AUDIO_SETTINGS).

## 2.8 yükleme ve bildirim kurtarma

Aynı izinli film sayfasının yeniden yüklenmesi pencereyi kapatmaz; eski belge/proxy bağlantıları iptal edilip oynatıcı yeniden beklenir. HTTP veya ağ hatasında sayfa ve yerel Yeniden dene düğmesi görünür kalır; HTTP/ağ hata kodu açıklanır. Sertifika/SSL hatasında devam edilmez. Görünürlüğü yalnız CSS veya boyut değişikliğiyle açılan video tekrar değerlendirilir; bu değişiklikler ortak oynatma olayı üretmez.

Eski .nl akışında normal site doğrulamasının yüklenmesi için yalnız `https://challenges.cloudflare.com` alt çerçevesine izin verilir. Üst sayfa, betik ekleme ve mesaj köprüleri için izin genişletilmez. Doğrulama otomatik çözülmez ve erişim engelleri aşılmaz. [Cloudflare’ın gerekli çerçeve kökeni](https://developers.cloudflare.com/turnstile/reference/content-security-policy/).

Bildirim izni daha önce reddedilmişse mevcut gerçek dokunuş gerektiren enable eylemi yalnız ADSE'nin Android bildirim ayarlarını açar; başka uygulama veya serbest intent kabul edilmez. Yanıtsız native durum kontrolü 8 saniyede tekrar denenebilir hataya döner. İzin isteğinin gönderilememesi, çevrimdışı olma veya henüz hazır olmayan sayfa bağlantısı açıklanır. İzin verilmesi sunucu gönderiminin hazır olduğu anlamına gelmez; Supabase özel değerleri tamamlanmalıdır.

## ADSE içinde film oynatıcısı

Oynatma başladığında aynı izole WebView, ADSE izleme odasındaki 16:9 alana yerleşir. Video kendi belgesinde kalır. Sayfa ve seçilen çerçeve görsel odaklamayı onaylamazsa site görünümü korunur.

Hazırlık sayfasındaki başlık Manrope, ADSE simgesi, açık/koyu tema, düşük squircle köşeleri ve 44 dp dokunma alanlı 30 dp kapatma yüzeyi kullanır. Yerleşik görünümde ADSE'nin kendi yönetici düğmeleri, zaman ve yerel ses ayarı ile sesli görüşme alanı görünürdür. Native tam ekran aynı görünümü yerinde büyütür; yönetici kontrolleri mevcut ana sayfa protokolüne gider, izleyici ortak kontrol yayımlayamaz. Geri önce tam ekrandan çıkar. Aktivite veya video yeniden oluşturulmaz.

Ana WebView'daki `adseSiteLayout` yalnız tam ADSE HTTPS kökeninden, ana çerçevede, güncel güvenilir URL/ön plan/nesil/oturum/nonce ile sınırlı JSON geometri kabul eder. Açma veya oynatma yetkisi taşımaz. Kaydırma, kesen üst öğeler, başka panelin örtmesi, klavye ve ekran boyutu izlenir. Sayılar sınırlıdır; clip alanı video ve viewport içinde olmalıdır. Görünmeyen alan sıfır boyutla çizim/dokunmadan çıkarılırken video görünümünün kendi boyutları korunur; oynatma veya mikrofon komutu üretilmez.

Süre ve ses seviyesi yalnız yerel okunur bilgidir. Sonlu volume komutu sistem sesini değiştirmez; olağan başlangıç ayarı sitenin sessiz tercihini korur, açık kullanıcı ses ayarı ilk oynatma sonrasında yerel sessizi kaldırabilir. Bu bilgiler Realtime ortak duruma eklenmez. Tam ekran da yereldir. Kaynak/sertifika/CSP/SOP/DRM ve ilk kullanıcı dokunuşu koşulları korunur.

## Film için Google Cast hedefi

Android 2.13.0, uygun HTML5 film videosunu aynı Wi-Fi’deki Google Cast / Android TV’ye göndermek için uygulama içi cihaz listesi ekler. CAF22.3.1 ve Default Media Receiver kullanılır; ayrı domain/receiver kaydı gerekmez. İlk derlemede resmî Maven bağımlılıkları için `-Online` gerekebilir; Android36 ve mevcut AGP korunur. Kaydedilmiş Cast oturumu devamı, yeniden bağlama servisi ve SDK medya oturumu kapalıdır. 2.15.0 sürümünde Cast sağlayıcısı Android paket sorgularına eklendi. Arama, liste açıldığında başlar. Henüz yetenek bildirmeyen cihazların bilgileri geldikçe liste yenilenir.

TV seçimi yalnız gerçek kullanıcı işlemi, güncel ana sayfa/nonce ve bu telefondaki ilk gerçek oynatma sonrasında açılır. Seçilen normal HTML5 adresi yalnız bu aktarım isteğinde native belleğe alınır. Blob/DRM/doğrulama veya belirsiz kaynak reddedilir; çerez, başlık, proxy veya trafik yakalama kullanılmaz. Medya adresi ortak veri/ana WebView/durum olayına girmez. TV yükleme ve yerel duraklatma onayından sonra oynatma hedefi TV olur; mevcut ortak yönetici kontrolü ve izleyici düzeltmesi devam eder. Telemetri ayrı olayla gerçek TV zamanını ölçer. Oda/kaynak değişimi veya arka plan bu uygulamanın etiketlenmiş TV oturumunu sona erdirir; başka uygulamanın medya oturumu durdurulmaz.

Fiziksel TV testi ayrıca gerekir. [Google Cast sender rehberi](https://developers.google.com/cast/docs/android_sender/integrate).

## Yeniden derleme

Windows için JDK ve Android SDK kurulu olmalıdır. Bu bilgisayardaki Android Studio JBR 21, SDK 36 / Build Tools 35.0.0, Android Gradle Plugin 8.12.0 ve Gradle 8.13 kullanılmıştır. Resmî Gradle wrapper dosyaları projededir; dağıtımın SHA-256 özeti sabitlenmiştir. İlk kullanımda Gradle önbellekte yoksa resmî dağıtım indirilir ve özeti doğrulanır. Yeni SDK lisansları otomatik kabul edilmez.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Build-Android.ps1 -VersionName 2.19.0 -VersionCode 22
```

APK'lar `android-app/artifacts/ADSE-2.19.0.apk` ve `android-app/artifacts/ADSE.apk` olarak hazırlanır. Script yerel URL/davet, açılış, bildirim ve güncelleme istek politikası, dokunuş sırası, imza eşleme ve PCM kontrollerini, release derlemesini ve lint'i çalıştırır; APK imzasını, hizalamasını ve manifest bilgisini doğrular. `build-info.json` dosyasında APK'nın SHA-256 özeti, byte uzunluğu ve değişmez sürüm indirme adresi bulunur. Native sürüm varsayılanı web sürümünden bağımsızdır. Eksik önbellek bağımlılıklarını resmî Maven depolarından almak gerekirse `-Online` kullanılabilir; SDK paketi indirme kapalıdır. Farklı kurulumlarda `-JdkPath` ve `-SdkPath` verilebilir.

`google-services.json` eksikken release scripti durur. Yalnız yerel Java derleme/lint kontrolü için `-AllowUnconfiguredPush` kullanılabilir; bu seçenek release imzasını okumaz, APK hazırlamaz ve `artifacts` dosyalarını değiştirmez. Google Services eklentisi yalnız istemci dosyası mevcutken uygulanır; Firebase SDK bağımlılıkları dosya olmadan da derlenebilir.

Android kabuğu değiştiğinde aynı imza anahtarı ve artırılmış `VersionCode` ile yeni APK üretin. Yalnızca web uygulaması değiştiğinde yeniden APK kurmak gerekmez. Kaldırıp yeniden kurmak yerel WebView oturumunu silebilir; normal APK güncellemesi hesabı korur.

Telefon değiştirmeden veya uygulama verilerini silmeden önce **Telefon değiştirirken** alanından kendi giriş anahtarınızı oluşturup saklayın. Yeni telefondaki **Cihazımı değiştirdim** alanı aynı profili taşır; anahtar tek kullanımlıktır ve eski cihaz kimliğinin oda erişimini kaldırır.

## İmzalama anahtarı

İlk derlemede `android-app/.local/` içinde kalıcı release anahtarı ve yerel imza ayarları oluşturulur. Bu klasör yalnızca mevcut Windows kullanıcısı, SYSTEM ve Administrators için izinlidir; Git'e dahil edilmez. Anahtar ve ayarlar birlikte korunmalı ve güvenli bir yedeği alınmalıdır. Bunlar kaybolursa mevcut APK'nın üzerine aynı imzayla güncelleme üretilemez. Anahtarlar, şifreler ve imza ayarları GitHub'a yüklenmez.

## Güvenlik ve test kapsamı

Ana WebView içine yalnızca `https://makel196.github.io/adse/` altındaki yollar alınır; yukarıdaki resmî YouTube oynatıcıları yalnız alt çerçeve istisnasıdır. Diğer kullanıcı seçimiyle açılan HTTPS bağlantıları sistem tarayıcısına gider. HTTP, dosya/content erişimi, karma içerik ve sertifika hatasında devam etme kapalıdır; JavaScript–Java köprüsü yoktur. Ortak hesap oturumu WebView'ın kendi uygulama verisinde tutulur; Android yedekleme kapalıdır.

URL/davet/tema, YouTube alt çerçevesi ve mikrofon kökeni için düz Java kontrolleri ile derleme/lint, `aapt`, `apksigner` ve `zipalign` doğrulaması yapılır. Bunlar fiziksel telefonda test yerine geçmez. Cihaz kurulumu veya emülatör işlemi bu build scriptinin parçası değildir.


## Samsung Health adım yarışı

2.14.0 sürümü AndroidX Health Connect ile yalnızca adım okuma izni ister. Kullanıcı yarışa katılmayı seçtiğinde Android izin ekranı açılır. İzin açıklaması için çevrimdışı çalışan StepsRationaleActivity kullanılır. Android 14 ve sonrasında Health Connect sistemde bulunur. Önceki desteklenen sürümlerde sağlayıcı kurulumu gerekebilir. [Android kurulum rehberi](https://developer.android.com/health-and-fitness/health-connect/get-started)

2.18.0 ile **Bugün ve dünü göster** dokunuşu iki ayrı Samsung Health toplamı okur. Her sorgu bir yerel günün başlangıcından sonraki günün başlangıcına kadardır. Bu sorgular otomatik paylaşım izni vermez ve sonuçları saklanmaz. **Bugün** yarışı ayrı bir onayla tek günlük Samsung Health toplamını paylaşır. Önceki günün adımları yeni güne eklenmez. Her iki telefonun yerel gün sınırları aynı olmalıdır.

Süreli yarışlarda NativeSteps, `StepsRecord.COUNT_TOTAL` sorgusunu onaylanan yarışın başlangıcı ile o an veya yarışın sonu arasına sınırlar. 2.19.0 ile kaynaklar birlikte toplanmaz. `com.sec.android.app.shealth` verisi varsa kullanılır, yoksa en yüksek toplamı veren tek uygulama seçilir. Yanıt kaynağın türünü `samsung`, `phone` veya `other` olarak bildirir. Paket adı web tarafına verilmez.

Veri yoksa sıfır adım varsayılmaz. Uygulama arka planda okuma yapmaz. Ortak kayıtta kişi başına toplam ve zaman tutulur. Web tarafında kullanıcı, dünya, profil ve yarış değişince önceki isteklerin yanıtları kullanılmaz. Android’den dönüş ve elle yenileme sonrasında gecikmeli veriler için 15 ve 45 saniyede yeniden kontrol edilir. Doğal bitişten sonra yeni yarış başlamadığı sürece aynı aralık için en fazla 24 saat daha yenileme yapılabilir.

Gerçek cihaz kontrolünde iki telefonda [Samsung Health eşitlemesini](https://developer.samsung.com/health/health-connect-faq.html) etkinleştirin. İzin reddi, ilk okuma, eşitleme gecikmesi, lider değişimi, paylaşımı durdurma ve yeniden katılma senaryolarını ayrı ayrı deneyin.

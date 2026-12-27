# ADSE'yi yayınlama, telefona kurma ve güncelleme

Uygulama Android APK olarak kurulabilir; tarayıcıda PWA olarak da çalışır. Domain satın almak gerekmez. Android paketi GitHub Pages'teki HTTPS uygulamasını açar; bilgisayarın `127.0.0.1` önizleme adresine bağlanmaz.

## Hazırlanan bağlantılar

- GitHub deposu: [Makel196/adse](https://github.com/Makel196/adse). Yerel `origin` bu depoya bağlıdır; depo herkese açıktır.
- Actions işi, GitHub hesabındaki faturalama kilidi nedeniyle başlayamadı. Hazır dosyalar `codex/pages` dalına gönderildi ve Pages kaynağı **Deploy from a branch → codex/pages → / (root)** olarak kaydedildi. Canlı yayın HTTPS üzerinden doğrulanmıştır: **[ADSE’yi aç](https://makel196.github.io/adse/)**.
- Telefon uygulamasının adresi: [https://makel196.github.io/adse/](https://makel196.github.io/adse/).
- Supabase ADSE proje adresi: [https://kyohigqvchetmnijjpuh.supabase.co](https://kyohigqvchetmnijjpuh.supabase.co). Bu bir uygulama giriş sayfası değildir.

Supabase organizasyonunun adının Kestrim olması, uygulamaların aynı veritabanını kullandığı anlamına gelmez. ADSE için ayrı proje oluşturulmuş, oda şeması ve cihaz bazlı çevrimiçi migration'ı bu projeye uygulanmıştır. Kestrim uygulamasının projesi değiştirilmez.

## Hesap açma ayarı

Kullanıcının açık tercihiyle **Allow anonymous sign-ins açılmış ve API üzerinden doğrulanmıştır**. Uygulama e-posta veya şifre istemez. Profil seçimi sırasında Supabase cihaza özel kimlik üretir; veriler yine oda üyeliğiyle korunur. E-posta doğrulaması önceki açık onayla kapalıdır; yeni akış e-posta sağlayıcısını kullanmaz.

Her çift ayrı bir özel dünya oluşturur; bir dünya davetle iki kişiyle sınırlıdır. İlk kişi iki ismi ve isteğe bağlı ilişki tarihini girip **Dünyamızı oluştur** der. Diğer kişi özel davetten **Davetle katıl** düğmesine dokunur; diğer profil sunucu tarafından atanır. Her iki telefon kendi dünyasının ortak kayıtlarını görür ve kendi profilinde kalır. İsim değişikliği hesap yetkilerini değiştirmez. Gizli oturum ve giriş anahtarları repository'ye eklenmez.

Authentication → URL Configuration içinde Site URL ve izinli Redirect URL, **https://makel196.github.io/adse/** olarak kaydedilmiştir. Yerel deneme adresleri gerekiyorsa ayrıca izinli olmalıdır. Bu sürümde parola sıfırlama arayüzü yoktur; e-posta ile sıfırlama daha sonra eklenirse uygun SMTP kurulumu da gerekir. [Supabase SMTP açıklaması](https://supabase.com/docs/guides/auth/auth-smtp).

Güncel web ve Android sürümü `2.19.0`, Android versionCode `22`. [Canlı sürüm kaydı](https://makel196.github.io/adse/version.json), [Android sürümü](https://github.com/Makel196/adse/releases/tag/v2.19.0) ve [doğrulama kaydı](DOGRULAMA.md) üzerinden yayını kontrol edebilirsiniz. **Ayarlar → Güncellemeler → Güncellemeyi kontrol et** ile iki telefonu güncelleyin. Samsung Health adım yarışına katılmak için yeni Android paketini kurun ve [adım paylaşımını](../README.md#yarış-ve-adımlar) açın. Ses aktarıcısı için [kurulum notu](VOICE-RELAY.md) geçerlidir.

Ortak profil alanlarını okuyabilmek için iki telefon da uygulama içindeki güncelleme uyarısından 2.0.0'a geçmelidir. Eski web sürümü yeni profil alanlarını tanımaz; uygulamayı kaldırmak veya yeniden hesap açmak gerekmez.

## Doğrudan yayın

Varsayılan yol, uygulamayı bilgisayarda derleyip yalnızca hazır dosyaları `codex/pages` dalına göndermektir. Böylece yayın için kullanıcı Actions iş akışı başlatılmaz. İş akışının `main` push tetikleyicisi kaldırılmıştır; isteğe bağlı manuel workflow saklanır.

1. `ADSE-Guncelle-Yayinla.cmd` dosyasını açın. Tür kontrolü, testler ve üretim derlemesi yerelde çalışır; public Supabase bağlantısı eksikse işlem durur.
2. Kaynak kod normal commit/push ile `main` dalına gönderilir. Sonra `frontend/dist` içindeki izinli statik dosyalar, `.nojekyll` dosyasıyla birlikte `codex/pages` dalına gönderilir. Çalışma dalı, çalışma dosyaları ve index bu statik adımda değiştirilmez; yayın geçmişi korunur ve zorla push yapılmaz.
3. **Settings → Pages** içinde kaynak **Deploy from a branch**, dal **codex/pages**, klasör **/ (root)** olmalıdır. Git gönderimi başarılı olsa da dağıtım tamamlanana kadar site eski sürümde kalabilir. Bildirim aracı en fazla 10 dakika boyunca canlı sürüm kimliğini kontrol eder. Yalnızca yeni sürüm göründüğünde bildirimi gönderir. Süre aşılırsa yerel derlemeyi değiştirmeden yayın tamamlandıktan sonra `scripts/Notify-ADSERelease.ps1` dosyasını yeniden çalıştırın.
4. İki telefona da APK’yi kurun. İlk kişi iki isimle yeni dünya oluştursun; **Sevgilini davet et** üzerinden bağlantıyı paylaşsın. Diğer kişi bağlantıyı açıp tarayıcıdaysa **Android’de aç veya kur**, uygulamada **Davetle katıl** desin. Davet APK içindeki alana yapıştırılarak da kullanılabilir. Mevcut dünyası olan cihaz yeni dünya oluşturarak kayıtlarını sıfırlamaz; kendi dünyasına döner.

Yalnızca hazır yayını doğrulamak için (ağ/ref/index/push değiştirmez; yerel Git nesneleri oluşturur):

```powershell
node frontend/scripts/publish-pages.mjs --dry-run
```

Hazır derlemeyi açıkça göndermek için:

```powershell
node frontend/scripts/publish-pages.mjs
```

Bu komut yalnızca `github.com/Makel196/adse` origin deposuna ve sabit `codex/pages` dalına gönderir. Derleme sürümü ile HTML/bundle uyumu kontrol edilir; `.env`, kaynak dosyalar ve source map'ler statik yayına alınmaz.

Davet tek kullanımlıktır, 7 gün geçerlidir ve diğer profili sunucu atar. Uygulama GitHub erişim anahtarı istemez. Ortak listeler, birikim ve notlar oda üyeliğiyle korunur; oturumsuz istekler ve oda dışındaki cihaz kimlikleri bu verilere erişemez.

## Google Play öncesi

1. Supabase SQL Editor içinde `supabase/migrations/202612270007_account_safety.sql` dosyasını web yayınından **önce** çalıştırın. Mevcut dünyaları değiştirmez. Temiz bir deneme projesinde `supabase/verify-account-safety.sql` ile kontrol edilebilir.
2. `frontend/legal.json` içine yayıncı adını ve herkese açık olacak iletişim adresini yazın. Boşsa derleme uyarı verir ve sayfalarda iletişim bölümü görünmez.
3. Play Console adresleri: `gizlilik.html` (gizlilik politikası), `sartlar.html` (kullanım şartları), `hesap-sil.html` (hesap silme).
4. Şikâyetler Supabase → Table Editor → `adse_reports` tablosuna düşer; otomatik bildirim gönderilmez. İncelenen kaydın `status` alanını `closed` yapın. Bir hesabı kapatmak için Authentication → Users içinden kullanıcıyı silin; dünyasında kimse kalmazsa dünya da silinir.

## Telefona ekleme

- **Tek bağlantı:** [ADSE kurulumu](https://makel196.github.io/adse/kur.html). Ana düğme doğrudan APK’yi indirir. Dosyayı açıp Android’in **Yükle / Güncelle** adımını onaylayın; web sayfası bu Android onayını atlayamaz. Sayfada kurulu ADSE’yi açma bağlantısı da vardır. Uygulama içinden **Telefonuma ekle → Kurulum bağlantısını kopyala** ile bu adres paylaşılabilir.
- **Android APK:** [ADSE.apk indir](https://github.com/Makel196/adse/releases/latest/download/ADSE.apk). İndirilen dosyayı açın. Android bu kaynaktan kuruluma izin isterse, kurulum için ilgili tarayıcıya izin vermeniz gerekir. Paket aynı imzayla güncellendiğinde mevcut cihaz oturumu korunur.
- **Android:** HTTPS adresini Chrome'da açın; menüden **Yükle / Ana ekrana ekle** seçin.
- **iPhone:** HTTPS adresini Safari'de açın; **Paylaş → Ana Ekrana Ekle** seçin ve varsa **Web Uygulaması Olarak Aç** açık kalsın.

Karşılıklı çevrimiçi/son görülme uygulamadaki etkinliği gösterir. Ani ağ kesilmesinde durum en fazla 45 saniyede eskir. Kilitli telefona bildirim gönderme bu sürümün parçası değildir.

**Açık / Koyu / Sistem:** Ayarlar içindeki Görünüm alanından seçilir. Varsayılan Sistem’dir. Tercih her cihazın kendi deposunda tutulur ve işletim sistemi değişiklikleri izlenir. Android 1.5.0 paketi bu seçimi pencere ve sistem çubuklarına da uygular; eski APK kullananlar aynı imzalı güncel paketi mevcut uygulamanın üzerine kurabilir.

**Sabit telefon ölçeği:** 1.9.2 ile uygulamada iki parmakla ve çift dokunarak yakınlaştırma kapalıdır; normal kaydırma korunur. Android'in WebView kilidini almak için 1.9.2 / versionCode 3 APK'sını mevcut kurulumun üzerine güncelleyin. Uygulamayı kaldırmanız gerekmez.

## Sonraki güncellemeler

[ADSE-Guncelle-Yayinla.cmd](../ADSE-Guncelle-Yayinla.cmd) dosyasını çift tıklayın. `main` ve GitHub `origin` kontrol edilir; testler ve derleme çalışır. Dosya listesi ve değişiklik özeti görünür. Kısa açıklama yazabilir veya boş bırakabilirsiniz. Başarılı commit ardından kaynak `main`, hazır uygulama `codex/pages` dalına gönderilir. Hata varsa işlem durur; zorla push yapılmaz. Yeni kaynak değişikliği yoksa mevcut `main` gönderilir; statik dalda da aynı içerik varsa yeni yayın commit'i yapılmaz.

Telefon uygulaması açılışta, öne gelince, sayfaya geri dönünce, internet geri geldiğinde ve açıkken üç dakikada bir sürüm denetler. Yeni sürüm bildirimi geldiğinde **Güncelle** seçilir. Başarısız deneme “güncel” göstermez; daha önce bulunan sürüm ve son başarılı kontrol zamanı korunur. Aynı yayın adresi ve hesap kullanıldığı sürece web güncellemesi için yeniden kurulum gerekmez. Yeni worker kurulup etkinleşmeden çalışan çevrimdışı kopya silinmez. Başarılı etkinleşmeden sonra worker yalnız eski ADSE önbelleklerini temizler; Kestrim veya diğer uygulamaların cache'lerine dokunmaz. Uygulama kapalıyken push bildirimi gönderilmez.

Web sürümü ve Android paketi ayrı denetlenir. Web güncel olsa da eski bir Android kurulumu paket güncellemesini görür. Yeni APK mevcut kurulumun üzerine kurulur. Yayımlanan APK bilgisi `frontend/android-release.json` içinde tutulur ve `version.json` dosyasına eklenir. Her Android değişikliğinde UA sürüm işaretini, bu kaydı ve Build-Android varsayılanlarını birlikte güncelleyin. Yeni APK erişilebilir olduktan sonra Pages paketini yayınlayın.

Cihaz değiştirmeden veya uygulama verilerini silmeden önce **Ayarlar → Birlikte kullanalım → Telefon değiştirirken** içinden giriş anahtarınızı oluşturup yalnızca kendiniz saklayın. Yeni telefonda **Cihazımı değiştirdim** alanına yapıştırın. Anahtar tek kullanımlıktır; aynı profil yeni telefona taşınır, eski kimliğin oda erişimi kaldırılır. **Yedekle & taşı** kişisel veri yedeğidir, oturum anahtarı yerine geçmez. Aynı kaydın aynı anda düzenlenmesi zaman damgasıyla çözülür; ortak belge sürüm kontrolü bu alanları ayrı ayrı birleştirme garantisi vermez.

## Yayın yapılandırması

GitHub **Settings → Secrets and variables → Actions → Variables** altında şu iki public değer bulunur:

| Ad                              | Değer                                |
| ------------------------------- | ------------------------------------ |
| `ADSE_SUPABASE_URL`             | ADSE projesinin HTTPS adresi         |
| `ADSE_SUPABASE_PUBLISHABLE_KEY` | Projenin `sb_publishable_…` anahtarı |

Anahtarın gerçek değeri bu kılavuza yazılmaz. Gizli/`service_role` anahtarı veya veritabanı parolası tarayıcıya konmaz. Manuel Actions iş akışı bu iki repository variable'ı kullanır. Günlük doğrudan yayın yereldeki public yapılandırmayı kullanır ve bu iki değer eksikse durur. Yerelde `frontend/.env.example` dosyasını `.env.local` olarak kopyalayıp aynı iki public değeri doldurabilirsiniz; ortam değişkenleri dosyadan önceliklidir. Sunucu yapılandırması değişince önizlemeyi yeniden başlatın.

Yalnızca yerel doğrulama; commit, index veya push yapmaz:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Publish-ADSE.ps1 -ValidateOnly
```

GitHub hesabındaki Actions kilidi çözüldükten sonra isteğe bağlı workflow kullanılabilir: Pages kaynağını **GitHub Actions** seçip **Actions → ADSE yayinla → Run workflow** çalıştırın. `Publish-ADSE.ps1 -Actions` yalnızca bu manuel yolu seçer ve kaynağı gönderir; workflow'u otomatik başlatmaz. Normal çift tıklama yolu doğrudan yayın dalını kullanır.

Kaynaklar: [GitHub Pages workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Supabase anahtar türleri](https://supabase.com/docs/guides/getting-started/api-keys), [Android kurulum](https://support.google.com/chrome/answer/9658361?hl=tr&co=GENIE.Platform%3DAndroid), [iPhone kurulum](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios).
# 2.6 Android paket güncelleme sırası

Doğrudan dağıtım için `scripts/Build-Android.ps1` varsayılan `direct` paketini üretir. Önce imzalı APK'yı GitHub'da `v<version>` sürümünün `ADSE.apk` dosyası olarak yayımlayıp indirme adresinde özet/boyut doğrulayın. Ardından `frontend/android-release.json` içindeki `runtimeVersion`, `version`, `versionCode`, `sha256`, `size`, immutable `url` değerlerini aynı paketle eşleştirin ve web yayınını gönderin. En son yeni sürüm bildirimi oluşturulur. Geçersiz/eksik 2.6 metadata build'i durdurur; paket güncelleyici başka bir URL veya farklı imzalı uygulamayı kurmaz.

Telefonda 2.6 doğrudan kurulumundan sonra Kontrol Et yeni Android paketini indirip sistem kurulum onayını açar. Eski APK'ya bu native yetenek web güncellemesiyle eklenemez; bir kez 2.6 kurulmalıdır. Google Play için `-Distribution play` ayrı paket üretir; bu pakette dış APK kurulum izni/güncelleyicisi kapalıdır. Play sürümü henüz yayımlanmamıştır.

# 12 Aralık 2026 doğrulaması

ADSE 1.4.0 için tür kontrolü, **52 birim testi** ve **7 yayın yapılandırma/Git testi** başarılıdır. Testler kayıt birleştirme, tarih düzeltmesi, yavaş ağ yanıtları, cihaz oturumu, hesap/oda bazlı kayıtlar, geçersiz yedekler, para biçimlendirme, şiir saklama, sesler ve ADSE önbellek ayrımını kapsar.

## Arayüz ve yerel akışlar

Chromium ile 320, 360, 390 ve 430 px genişliklerde kontrol yapıldı. Ana ekran ve özellik ekranlarında yatay taşma veya JavaScript çalışma hatası görülmedi. Film ekleme/puanlama, birikim, yarışma, yer/yemek/not ekleme ve yeniden açılışta kayıtların korunması denendi. 123,45 TL katkı değişmeden saklandı.

Tarihler: ilk görme 11.10.2025, ilk konuşma 14.10.2025, sevgili olma 25.10.2025. Adil'in doğum günü 21 Şubat, Sevgi'nin 28 Kasım; doğum yılı gösterilmez. Eski örnek tarih bir kez düzeltilir ve diğer kayıtlar korunur.

Şiir köşesi başlık, dizeler ve isteğe bağlı şair alanını mevcut ortak notlar içinde saklar. Başlangıçtaki dört dize açıkça **ADSE’den küçük bir şiir** olarak etiketlidir. **Minik Kalpler** ve **Ay Işığı** ses temaları, açma/kapatma, seviye ve dinleme örnekleri bulunur. Ses motoru görünür kullanıcı etkileşimini bekler; cihazın sistem sesini değiştirmez.

1366 × 768 masaüstünde dört cihaz önizlemesi pencereye sığdı. Kısayol, sunucu tekrar kullanımı, otomatik yenileme ve yayın/önizleme çıktılarının ayrılması kontrol edildi. Service worker ve elle güncelleme testleri yalnızca `adse-cache-` kayıtlarını temizledi; Kestrim ve diğer cache'ler korundu. Yerel ekran görüntüleri `artifacts/` içindedir ve Git'e dahil edilmez.

## Canlı Supabase kontrolleri

ADSE projesi `kyohigqvchetmnijjpuh` üzerinde oda, cihaz bazlı çevrimiçi ve cihaz kurtarma migration'ları uygulandı. Bu, Kestrim organizasyonu içindeki ayrı ADSE projesidir.

Gerçek veritabanında geçici fikstürlerle yapılan işlemsel kontrol; oda üyeliği, oda dışı erişimin reddi, davetin diğer profili ataması, iki kişi sınırı, tek kullanımlık davet ve çakışan belge sürümünün reddini doğruladı. Aynı hesapta iki cihazın yaşam sinyali ve cihaz kapanışı senaryosu da geçti. İşlem sonunda **rollback** yapıldı; test kullanıcıları ve oda verileri kalıcı bırakılmadı.

Anonim REST istekleri `adse_rooms` ve `adse_members` için HTTP 401 / `42501` ile reddedildi. SQL'deki Realtime izin yardımcısı kontrol edildi; bu sonuç gerçek bir WebSocket istemcisinin bağlandığını kanıtlamaz.

## Yayın ve kalan doğrulamalar

GitHub [Makel196/adse](https://github.com/Makel196/adse) deposu, `origin` ve public yayın değişkenleri hazırdır. Actions işi faturalama kilidi nedeniyle hiç başlamadı. Bunun üzerine statik dosyalar `codex/pages` dalına gönderildi; Pages API kaynağı `legacy`, dalı `codex/pages` ve kök klasörü `/` olarak doğrulandı. **Canlı Pages dağıtımı doğrulanmıştır:** [https://makel196.github.io/adse/](https://makel196.github.io/adse/).

Pages API'nin son build kaydı `built` durumunu, `e719f68e0c72bf56a38e0700f642341295ca0a0e` commit'ini ve `20368 ms` süreyi bildirdi. HTTPS `/adse/version.json` HTTP 200 ile sürüm `1.3.0`, build `1.3.0-20261212115040640` döndürdü. Bu, statik yayının erişilebilir olduğunu doğrular; iki gerçek hesabın ortak veri/WebSocket akışının tamamlandığı anlamına gelmez.

Doğrudan yayın için üç yerel Git fikstür testi geçti: yalnızca doğru depo hedefi, binary dosyaların aynen korunması ve `.nojekyll` eklenmesi; source map'lerin dışarıda tutulması; `main`, index ve ref'lerin değişmemesi; beklenmedik/gizli içeriklerin reddi. Mevcut üretim derlemesinin dry-run doğrulaması geçti. Testler uzak depoya push yapmadı.

Kullanıcının açık onayıyla e-postasız cihaz girişi açılmıştır; Auth settings API `anonymousEnabled: true` döndürmüştür. Site URL ve izinli yönlendirme **https://makel196.github.io/adse/** olarak kaydedilmiştir. Kayıt için SMTP adımı gerekmez.

React StrictMode ile 320/390 px cihaz akışı ayrıca kontrol edildi: tek Adil tıklaması bir cihaz oturumu ve bir oda oluşturur; davetsiz Sevgi seçimi oda oluşturmaz; davetle Sevgi seçimi bir kez katılır; mevcut cihaz yeni oda oluşturmaz. E-posta/şifre ve çıkış arayüzü kaldırıldı. Android davetinde kullanıcı dokunuşuyla kurulu APK’ye aktarım bağlantısı bulunur.

Canlı veritabanında rollback ile cihaz kurtarma kontrolü geçti: anahtar yenileme, tek kullanım, aynı profilin taşınması, eski kimliğin erişiminin kaldırılması, diğer üyenin ve ortak kayıtların korunması doğrulandı. Bu işlemsel kontrolün kullanıcı/oda fikstürleri kalıcı bırakılmadı.

Fiziksel Android testi henüz yapılmadı. Kilitli telefon bildirimi ve mağaza dağıtımı bu sürümün özelliği değildir.

## Android paketi

`app.adse.couple`, sürüm `1.4.0`, versionCode `1`, minSdk `26`, targetSdk `36` için release derlemesi ve lint geçti. 27 URL/davet kontrolü, `apksigner`, `zipalign` ve `aapt` doğrulaması başarılıdır. Paket yalnızca INTERNET izni ister. Sabit yayın ve davet aktarımı kullanır; yeni web sürümleri için APK'yı yeniden kurmak gerekmez.

APK SHA-256: `798b8817c112411ce3d0358b468b5c083a0efb4e889d66ab51337643e2b9636a`. İmza sertifikası SHA-256: `dff6f317d30337ccc76efbca74e42bd9ee617d2f8fbe6b6ee632f0852cf6f76d`. İmza anahtarı ve ayarları yerelde, Git dışında tutulur. Mevcut Android 16 emülatörüne normal kurulum ve aynı imzayla güncelleme başarılı oldu; Activity soğuk başlangıcı `Status: ok` döndürdü. Uygulamanın AndroidRuntime/chromium hata kayıtlarında hata görülmedi. Bu, fiziksel telefon veya tüm ekranların Android WebView görsel testi değildir.

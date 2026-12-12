# 12 Aralık 2026 doğrulaması

ADSE 1.4.0 için tür kontrolü, **52 birim testi** ve **7 yayın yapılandırma/Git testi** başarılıdır. Testler kayıt birleştirme, tarih düzeltmesi, yavaş ağ yanıtları, cihaz oturumu, hesap/oda bazlı kayıtlar, geçersiz yedekler, para biçimlendirme, şiir saklama, sesler ve ADSE önbellek ayrımını kapsar.

## Arayüz ve yerel akışlar

Chromium ile 320, 360, 390 ve 430 px genişliklerde kontrol yapıldı. Ana ekran ve özellik ekranlarında yatay taşma veya JavaScript çalışma hatası görülmedi. Film ekleme/puanlama, birikim, yarışma, yer/yemek/not ekleme ve yeniden açılışta kayıtların korunması denendi. 123,45 TL katkı değişmeden saklandı.

Tarihler: ilk görme 11.10.2025, ilk konuşma 14.10.2025, sevgili olma 25.10.2025. Adil'in doğum günü 21 Şubat, Sevgi'nin 28 Kasım; doğum yılı gösterilmez. Eski örnek tarih bir kez düzeltilir ve diğer kayıtlar korunur.

Şiir köşesi başlık, dizeler ve isteğe bağlı şair alanını mevcut ortak notlar içinde saklar. 1.4.1 temiz başlangıç sürümünde başlangıç şiiri kaldırılmıştır; alan ilk kullanıcı şiirine kadar boştur. **Minik Kalpler** ve **Ay Işığı** ses temaları, açma/kapatma, seviye ve dinleme örnekleri bulunur. Ses motoru görünür kullanıcı etkileşimini bekler; cihazın sistem sesini değiştirmez.

1366 × 768 masaüstünde dört cihaz önizlemesi pencereye sığdı. Kısayol, sunucu tekrar kullanımı, otomatik yenileme ve yayın/önizleme çıktılarının ayrılması kontrol edildi. Service worker ve elle güncelleme testleri yalnızca `adse-cache-` kayıtlarını temizledi; Kestrim ve diğer cache'ler korundu. Yerel ekran görüntüleri `artifacts/` içindedir ve Git'e dahil edilmez.

## Canlı Supabase kontrolleri

ADSE projesi `kyohigqvchetmnijjpuh` üzerinde oda, cihaz bazlı çevrimiçi, cihaz kurtarma ve çevrimiçi zamanını anlık sunucu saatine bağlayan dört migration uygulandı. Bu, Kestrim organizasyonu içindeki ayrı ADSE projesidir.

Gerçek veritabanında geçici fikstürlerle yapılan işlemsel kontrol; oda üyeliği, oda dışı erişimin reddi, davetin diğer profili ataması, iki kişi sınırı, tek kullanımlık davet ve çakışan belge sürümünün reddini doğruladı. Aynı hesapta iki cihazın yaşam sinyali ve cihaz kapanışı senaryosu da geçti. İşlem sonunda **rollback** yapıldı; test kullanıcıları ve oda verileri kalıcı bırakılmadı.

Anonim REST istekleri `adse_rooms` ve `adse_members` için HTTP 401 / `42501` ile reddedildi. SQL'deki Realtime izin yardımcısı kontrol edildi; bu sonuç gerçek bir WebSocket istemcisinin bağlandığını kanıtlamaz.

## Yayın ve kalan doğrulamalar

GitHub [Makel196/adse](https://github.com/Makel196/adse) deposu, `origin` ve public yayın değişkenleri hazırdır. Actions işi faturalama kilidi nedeniyle hiç başlamadı. Bunun üzerine statik dosyalar `codex/pages` dalına gönderildi; Pages API kaynağı `legacy`, dalı `codex/pages` ve kök klasörü `/` olarak doğrulandı. **Canlı Pages dağıtımı doğrulanmıştır:** [https://makel196.github.io/adse/](https://makel196.github.io/adse/).

İlk Pages dağıtımı `built` olarak doğrulandı. Sonraki isim seçmeli sürümün kaynak commit'i `597b87e9802c35a7be059c9fdde3d81d5d6c80fc` ve HTTPS `/adse/version.json` kaydı `1.4.0`, build `1.4.0-20261212122423298` olarak doğrulandı. Index, JS, CSS, manifest, service worker ve 192/512 ikonları HTTP 200 döndürdü; içerikleri yerel üretim derlemesiyle birebir eşleşti. Canlı tarayıcı ekranında **Adil benim / Sevgi benim** düğmeleri ve APK bağlantısı görüldü; e-posta/şifre alanı veya JavaScript konsol hatası yoktu. 390 px ölçümünde sayfa ve uygulama genişliği 390 px idi.

Doğrudan yayın için üç yerel Git fikstür testi geçti: yalnızca doğru depo hedefi, binary dosyaların aynen korunması ve `.nojekyll` eklenmesi; source map'lerin dışarıda tutulması; `main`, index ve ref'lerin değişmemesi; beklenmedik/gizli içeriklerin reddi. Mevcut üretim derlemesinin dry-run doğrulaması geçti. Testler uzak depoya push yapmadı.

Kullanıcının açık onayıyla e-postasız cihaz girişi açılmıştır; Auth settings API `anonymousEnabled: true` döndürmüştür. Site URL ve izinli yönlendirme **https://makel196.github.io/adse/** olarak kaydedilmiştir. Kayıt için SMTP adımı gerekmez.

React StrictMode ile 320/390 px cihaz akışı ayrıca kontrol edildi: tek Adil tıklaması bir cihaz oturumu ve bir oda oluşturur; davetsiz Sevgi seçimi oda oluşturmaz; davetle Sevgi seçimi bir kez katılır; mevcut cihaz yeni oda oluşturmaz. E-posta/şifre ve çıkış arayüzü kaldırıldı. Android davetinde kullanıcı dokunuşuyla kurulu APK’ye aktarım bağlantısı bulunur.

Canlı veritabanında rollback ile cihaz kurtarma kontrolü geçti: anahtar yenileme, tek kullanım, aynı profilin taşınması, eski kimliğin erişiminin kaldırılması, diğer üyenin ve ortak kayıtların korunması doğrulandı. Bu işlemsel kontrolün kullanıcı/oda fikstürleri kalıcı bırakılmadı.

Resmî Supabase SDK ile ayrı oturumlar üzerinden canlı uçtan uca test de geçti: iki özel WebSocket gerçekten `SUBSCRIBED` oldu; Adil’in CAS yazımı Sevgi’ye gerçek `postgres_changes` olayıyla ulaştı ve okunan veri eşleşti. Eski sürümle yazma, oda dışı erişim ve üçüncü kişi katılımı reddedildi. Aktif/ayrılmış durum, iki cihazdan birini kapatma ve cihaz kurtarma geçti. Eski kimliğin sonraki RPC erişimi reddedildi; kurtarma sonrası yeni veri eski WebSocket’e ulaşmadı. Testte ilk saptanan milisaniyelik sunucu saati farkı 004 migration ile düzeltildi ve tam test tekrar geçti.

Bu SDK kontrolleri için kurulum testi olarak etiketli toplam sekiz izole anonim kimlik ve iki test odası oluşturuldu; yalnızca kendi test odalarına veri yazıldı. Bu fikstürler bırakıldı, gerçek kullanıcı odalarına dokunulmadı; oturum belirteçleri saklanmadı veya yazdırılmadı. Bunlar Adil ve Sevgi’nin telefon oturumları değildir.

Fiziksel Android testi henüz yapılmadı. Kilitli telefon bildirimi ve mağaza dağıtımı bu sürümün özelliği değildir.

## Android paketi

`app.adse.couple`, sürüm `1.4.0`, versionCode `1`, minSdk `26`, targetSdk `36` için release derlemesi ve lint geçti. 27 URL/davet kontrolü, `apksigner`, `zipalign` ve `aapt` doğrulaması başarılıdır. Paket yalnızca INTERNET izni ister. Sabit yayın ve davet aktarımı kullanır; yeni web sürümleri için APK'yı yeniden kurmak gerekmez.

APK SHA-256: `798b8817c112411ce3d0358b468b5c083a0efb4e889d66ab51337643e2b9636a`. İmza sertifikası SHA-256: `dff6f317d30337ccc76efbca74e42bd9ee617d2f8fbe6b6ee632f0852cf6f76d`. İmza anahtarı ve ayarları yerelde, Git dışında tutulur. Mevcut Android 16 emülatörüne normal kurulum ve aynı imzayla güncelleme başarılı oldu; Activity soğuk başlangıcı `Status: ok` döndürdü. Uygulamanın AndroidRuntime/chromium hata kayıtlarında hata görülmedi. Bu, fiziksel telefon veya tüm ekranların Android WebView görsel testi değildir.

[v1.4.0 Android sürümü](https://github.com/Makel196/adse/releases/tag/v1.4.0) yayımlandı. [Sabit APK indirme bağlantısı](https://github.com/Makel196/adse/releases/latest/download/ADSE.apk) HTTP 200 döndürdü; indirilen 45.210 baytlık dosyanın SHA-256 özeti yerel imzalı paketle birebir eşleşti.

## 1.4.1 temiz başlangıç

Yeni durumda tüm kullanıcı listeleri boş, birikim ve puanlar sıfırdır; varsayılan aylık hedef yoktur. Hazır şiir kaldırıldı, henüz paylaşılmamış ruh halleri bu şekilde etiketlenir. Birikim yokken grafik dolu sütun göstermez. İlişki tarihleri, doğum günleri ve cihaz/oda eşleşmesi korunur.

Eski sürümün bilinen örnekleri, sabit ilk zaman damgası ve tam içerik eşleşmesiyle ayırt edilip deterministik silinmiş kayıtlarla temizlenir. Kullanıcı düzenlemeleri ve yeni kayıtlar korunur. Tarihî başlangıç JSON fikstürüyle eski örneklerin temizlenmesi, iki yönde eski bulut birleştirmesinde geri gelmemesi ve tekrarın değişiklik oluşturmaması doğrulandı. Sıfır aylık hedef içeren yedeğin kabulü, negatif hedefin ve ay uyuşmazlığının reddi de kontrol edildi. İlgili 26 test ve tür kontrolü geçti.

Yerel izole React SSR kontrolü; boş ana sayfa, sıfır birikim/puan, boş yarışma/aktivite/şiir alanları ile gerçek kullanıcı katkısı, hedefi, şiiri ve seçilmiş ruh halinin korunmasını doğruladı. Bu kontrol yeni Supabase hesabı veya oda oluşturmadı. Android kabuğu değişmedi; mevcut APK yeni HTTPS sürümünü açar.

Son yayın kontrolünde 57 birim testi, 7 yayın/Git testi, tür kontrolü ve üretim derlemesi geçti. `1b6177c` kaynak commit'i yayımlandı; canlı sürüm kaydı HTTP 200 ile `1.4.1`, build `1.4.1-20261212123727352` döndürdü ve yerel derleme kaydıyla eşleşti.

## 1.4.2 kapatma düğmeleri

Ortak BottomSheet kapatma düğmesi 52 × 52 px, SVG alanı 28 × 28 px oldu. Önceki küçük X ve iç daire yerine daha büyük, yuvarlatılmış dolu X kullanılır. Başlık dar ekranda sarılır; diğer ikon düğmelerinin boyutları değişmez.

Gerçek bileşenle izole yerel tarayıcı kontrolünde 320 ve 390 px ekranlarda düğme 52 × 52, ikon 28 × 28 ölçüldü. Uzun başlık düğmeyle çakışmadı, yatay taşma görülmedi; tıklayarak kapatma, yeniden açma ve Escape ile kapatma çalıştı. Bu kontrol gerçek hesap veya oda oluşturmadı. Android paketi değişmedi; mevcut uygulama web güncellemesini alır.

Son yayın: kaynak commit `9de2d65`, sürüm `1.4.2`, build `1.4.2-20261212124559508`. Tür kontrolü, 57 birim ve 7 yayın/Git testi başarılıdır. Canlı sürüm kaydı, index, JS ve CSS HTTP 200 döndürdü; içerikleri yerel derlemeyle eşleşti.

## 1.4.3 telefon kenarlarına yerleşim

Telefon kabuğunun 430 px genişlik sınırı kaldırıldı. Dar masaüstü çerçevesi yalnızca en az 768 px, fare işaretçisi ve hover desteği olan tarayıcılara uygulanır; Android uygulaması bu çerçeveyi kullanmaz. Başlığın ve alt menünün fazladan boşlukları azaltıldı. Native Android zaten WebView çevresinde sistem/klavye/çentik paylarını verdiğinden web girişinde bu çalışma ortamı işaretlenir ve CSS güvenli payları ikinci kez eklemez. Tarayıcı/PWA güvenli alanları CSS üzerinden bir kez karşılar; sağ/sol çentik payları da başlık, içerik ve menüde dikkate alınır.

Gerçek MobileAppLayout/Header/BottomTabBar bileşenleriyle, izole yerel tarayıcıda Android pay sahipliği modellenerek 320×568, 390×786, 430×932, 600×900, 844×390 ve 1024×768 ölçülerinde tam genişlik/yükseklik doğrulandı. Başlık üst sınırda, menü alt sınırda kaldı; yatay taşma yoktu. Uzun içerik kaydırıldığında ve kısa içerikte konumları değişmedi. 24 px üst/34 px alt güvenli pay modeliyle PWA 390×844 ve native kullanılabilir alan 390×786 aynı içerik yüksekliğini ve fiziksel menü konumunu verdi. Masaüstü 1024×768 kontrolünde 430 px çerçeve korundu. Konsol hatası görülmedi. Bunlar tarayıcı ve inset modeli kontrolleridir; her fiziksel telefon modelinde test yapıldığı iddiası değildir. Android paketi değişmez; web güncellemesi yeterlidir.

Son yayın: kaynak commit `317e446`, sürüm `1.4.3`, build `1.4.3-20261212125447312`. Tür kontrolü, 57 birim ve 7 yayın/Git testi başarılıdır. HTTPS sürüm kaydı, index, JS ve CSS HTTP 200 döndürmüş ve yerel üretim dosyalarıyla eşleşmiştir.

## 1.5.0 kurulum bağlantısı ve görünüm

`kur.html` kimlik doğrulama/veri bağlantısı kurmadan APK indirmeyi ve kurulu uygulamayı açmayı sunar. Kurulum/güncelleme Android’in normal onayını gerektirir. Uygulamadaki Android intent bağlantıları paketi sabitler; özel davet yalnızca uygulama hedefine aktarılır, APK indirme adresine eklenmez. Üç bağlantı testi hedef sabitlemesini, geçersiz davet reddini ve indirme adresine davet sızmamasını doğruladı. Statik yayın doğrulaması kurulum sayfasını da kapsar.

Görünüm Açık/Koyu/Sistem seçeneklerini cihazda saklar. İlk boyama betiği React’ten önce temayı uygular; sistem ve sekmeler arası değişiklikler izlenir. Tema için filtre/invert kullanılmaz; semantik renkler, SVG dolguları, metinler, kartlar ve giriş alanları ayrı koyu renklerle değiştirilir. Dört tema testi tercih/çözümleme, ilk boyama ve kısıtlı depolama, işletim sistemi/depolama olayları ve native sistem sinyali önceliğini doğruladı.

Gerçek bileşenleri kullanan izole yerel galeride beş ana ekran, ayarlar, koyu film formu, dolu/boş kayıtlar ve 320/390 px genişlikler kontrol edildi. Koyu tema arka planı `rgb(27,21,30)`, metni `rgb(245,234,240)` ve meta rengi `#1B151E` olarak ölçüldü. Yenilemeden sonra seçim korundu; Açık ve Sistem geçişleri çalıştı. Koyu form alanları okunur metni korudu; yatay taşma veya konsol hatası görülmedi. Kurulum sayfası da koyu temayı saklayıp geri yükledi. Bu galeriler gerçek kullanıcı hesabı/oda oluşturmaz.

Android 1.5.0 / versionCode 2 aynı imzayla üretildi. Pencere, yükleme alanı ve sistem çubukları temaya uyar. Sonlu tema komutu yalnızca güvenilen üst sayfadan kabul edilir; yeni JavaScript–Java arayüzü veya tema için dış intent filtresi yoktur. Gerçek OS koyu tema sinyali WebView’ın uygulama temasından ayrılır; algoritmik renk tersine çevirme kapalıdır. 57 Java URL/davet/tema kontrolü, release derlemesi, lint, imza, hizalama ve manifest kontrolleri geçti. Mevcut Android 16 emülatörüne normal `-r` güncellemesi ve soğuk açılış `Status: ok` başarılıdır; bu fiziksel telefonlarda bütün tema/kurulum varyantlarının doğrulandığı anlamına gelmez.

APK SHA-256: `3f920da9282b4b992cf0e0a1907930cc6caa1717b2597e52b0b7b49fe5e61b30`. İmza sertifikası önceki sürümle aynı: `dff6f317d30337ccc76efbca74e42bd9ee617d2f8fbe6b6ee632f0852cf6f76d`.

Son yayın: kaynak commit `6765647`, sürüm `1.5.0`, build `1.5.0-20261212131525573`. Tür kontrolü, 64 birim ve 7 yayın/Git testi geçti. Canlı kurulum sayfası, sürüm kaydı, index, JS ve CSS HTTP 200 döndürüp yerel üretim dosyalarıyla eşleşti. `v1.5.0` GitHub Android sürümü yayımlandı; sabit en son APK bağlantısı HTTP 200 döndürdü. İndirilen 47.709 baytlık paketin SHA-256 özeti yerel imzalı APK ile eşleşti. Canlı kurulum sayfası tarayıcıda açılarak indirme düğmesi ve üç görünüm seçeneği görüldü.

## 1.6.0 ikonlar ve ADSE açılışı

Kırk SVG ikonun parçaları kendi anlamına göre hareket eder. Varsayılan `auto` ilk görünüşte bir kez oynar; dokunma ve klavye ile düğme etkinleştirmesi tekrar oynatır. Ortak görünürlük gözlemcisi, olay dinleyicisi, kare kuyruğu ve bitiş zamanlayıcısı kullanılır. Görünmeyen ve arka planda kalan döngüler durur; düğmenin eylemi animasyona bağlanmaz. Altı odaklı test görünürlük/tekrar, 80 ikon arasında kaynak paylaşımı, sökme/yeniden takma, döngüler, açık tetikleme ve 40 ikonun SVG/CSS kapsamını doğrular.

ADSE açılışı gerçek uygulama kabuğuna bağlanmıştır. Mevcut ikonun lavanta ve pembe karakterleri ayrı SVG katmanlarıyla buluşur; kalp, sarılma ve ADSE harfleri sırayla görünür. Açılış normalde 1.850 ms sürer; 44 px Geç düğmesi ve Escape ile geçilebilir. Kimlik sağlayıcıları açılış sırasında başlar ve davet adresi hemen yakalanır. Açılış boyunca alttaki giriş/ana ekran oluşturulmaz. Uygulamada hareketi azaltma seçeneği yoktur; platformun erişilebilirlik tercihi otomatik izlenir. Android kabuğu ve özel ortak kayıtlar değişmez; yeni APK kurmak gerekmez.

Gerçek bileşenleri kullanan izole StrictMode galerisinde 320×568 ve 390×844 ölçülerinde açık/koyu tema kontrol edildi. Kırk ikonun görünür olan parçalarında farklı animasyon adları ölçüldü; `sync` yükleme döngüsü görünürken `running/infinite`, ekran dışına çıktığında `paused` oldu. Tekil dokunma ve toplu tetikleme oynattı; kapatma sayacı animasyon sürerken hemen arttı. Açılış kendiliğinden bitti ve Geç ile kapandı; açılış sırasında tek düğme Geç idi, odak bu düğmedeydi ve yüksekliği 44 px ölçüldü. Yatay taşma veya uygulama konsol hatası görülmedi. Galeri Supabase/hesap/oda bağlantısı kurmaz; fiziksel telefon performans testi değildir.

1.6.0 yayınında kaynak commit `4bfcb9c`, build `1.6.0-20261212133915348`. Tür kontrolü, 70 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, kurulum sayfası, index, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla birebir eşleşti.

## 1.6.1 kapatma düğmesi dengesi

Kullanıcı geri bildirimiyle ortak alt panelin kapatma düğmesi 52×52 yerine 44×44 px, X ikonu 28 yerine 22 px oldu. Yuvarlatılmış dolu X korunur. Tüm ortak alt panellere aynı ölçü uygulanır; kapatma ve odak davranışı değişmez.

Gerçek BottomSheet bileşeniyle 320×568 açık ve 390×844 koyu temada düğme 44×44, SVG 22×22 px ölçüldü. Uzun başlık düğmeye değmeden sarıldı; yatay taşma görülmedi. Kapatma, yeniden açma, Escape ile kapatma ve odağın açan düğmeye dönmesi doğrulandı; konsol hatası yoktu. Yerel fikstür gerçek hesap veya ortak veri kullanmadı.

Son yayın: kaynak commit `c49e2db`, sürüm `1.6.1`, build `1.6.1-20261212134445334`. Tür kontrolü, 70 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Canlı uygulama sekmesi yenilenince ADSE açılışı görüldü; ardından Adil/Sevgi giriş ekranı açıldı ve konsol hatası yoktu. Profil düğmelerine dokunulmadı; gerçek kullanıcı hesabı veya oda oluşturulmadı. Android paketi 1.5.0 olarak kalır, güncel 1.6.1 web sürümünü açar.

## 1.7.0 özel splash sahneleri ve ADSE simgesi

Önceki sürümde tanımlı karşılama ve ortak alan yükleme geçişleri gerçek akışta çağrılmıyordu. Yeni profil girişi oda rolüne göre 1.300 ms karşılama gösterir. Önceden açık oturumda ikinci bir karşılama açılmaz; ilk oturum hâlâ yükleniyorsa başlangıç kaydı yükleme bitene kadar ertelenir. Bağlantı sırasında giriş bileşeni bağlı kalır; animasyon, cihaz girişi ile oda oluşturma/katılma arasındaki işlemi kesmez. Arka plandaki olağan eşitlemeler tam ekran bekleme sahnesi açmaz. Güncelleme iletişim kutusu yükleme sahnesinden önce kapanır.

Karşılama sahnesinde yaklaşan kalpler, yüklemede iki taraf arasında ilerleyen kalp, güncellemede birleşen dört renkli parça bulunur. Logonun karakter, göz, kol, kalp ve parıltıları her sahnede ayrı koreografi kullanır. Giriş/başlık/ayarlardaki ADSE simgesi 44 px en az dokunma alanıyla gerçek bir düğmedir; dokunma veya klavye etkinleştirmesi kısa sarılma/göz kırpma/kalp tepkisini tekrar oynatır. Yükleme animasyonları görünmeyen sayfada durur. Sahte dolum çubuğu kaldırıldı. Açılış 2.300 ms oldu; son harf 1.580 ms'de yerleşir, kapanış 2.040 ms'de başlar. Hareket azaltma ayarı eklenmedi. Android kabuğu, kurulum bağlantısı ve ortak kayıtlar değişmedi.

Gerçek bileşenlerle izole yerel galeride 320×568 açık, 390×844 koyu ve 844×390 kısa ekran kontrolü yapıldı. Sevgi karşılama adı, her sahneye ait farklı logo/çevre animasyon adları, güncelleme parçalarının döngüsü ve etkileşimli logo tepkisi doğrulandı. Sahte ilerleme çubuğu yoktu. Kısa ekranda sahne, metin ve bekleme noktaları ekrana sığdı; yatay taşma veya konsol hatası görülmedi. Bu kontrol gerçek hesap/oda oluşturmaz; Android ana ekranındaki statik kurulum simgesi veya native yükleme görseli değiştirilmedi.

Ayrıca gerçek AppShell, yalnızca hesap/veri sağlayıcıları ve içerik ekranları taklit edilen izole StrictMode fikstüründe denendi. DOM aşama kaydı yeni Sevgi girişinde `intro → login → syncing → welcome:sevgi → home:sevgi` sırasını ve yaklaşık 1.309 ms karşılama süresini doğruladı; ana ekran karşılama öncesi boyanmaz. Adil girişi de doğru rolü açtı. Bağlantı sırasında form bağlı ve alt içerik inert kaldı, işlem iptali sıfırdı. Üç saniyede çözülen önceden açık Sevgi oturumunda `intro → syncing → home:sevgi` görüldü; ek karşılama veya giriş denemesi olmadı. Mevcut oda korunarak arka plan yüklemesinde tam ekran sahne açılmadı. Bağlantı hatası formu yeniden erişilebilir yaptı, inert kaldırıldı. ADSE simgesi Enter ile tekrar oynadı; konsol hatası yoktu. Fikstür Supabase, gerçek kimlik veya kayıt kullanmadı.

Son yayın: kaynak commit `6e4f7bf`, sürüm `1.7.0`, build `1.7.0-20261212135708344`. Tür kontrolü, 70 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Canlı uygulama yenilenince açılış görüldü; girişteki ADSE simgesine dokununca gerçek karakter/kalp animasyon adları doğrulandı. Simge düğmesi 44×44 px idi; yatay taşma veya konsol hatası yoktu. Gerçek profil giriş düğmelerine dokunulmadı, hesap/oda oluşturulmadı. Android paketi değişmedi.

## 1.7.1 küçük ve nötr kapatma düğmesi

Alt panellerdeki büyük pembe kapatma zemini, 30×30 px nötr yüzeyle değiştirildi. X 18 px SVG içinde daha ince, yuvarlatılmış dolgu parçaları ve ikincil metin rengini kullanır. Görünmeyen dokunma alanı 44×44 px olarak korunur. Klavye odağının çizgisi de küçük yüzeyi çevreler; dış alanda ikinci büyük çizgi yoktur. Ortak BottomSheet'i kullanan tüm kapatma düğmelerine uygulanır; hata/yanlış cevap göstergelerinin boyutları değişmez.

Gerçek BottomSheet ile 390×844 açık ve 320×568 koyu temada kontrol edildi. Zemin 30×30, SVG 18×18, şeffaf düğme 44×44 px ölçüldü. Son odak kontrolünde dış çizgi 0 px, iç yüzey çizgisi 2 px idi. Uzun başlık düğmeyle çakışmadı; yatay taşma olmadı. Tıklama, yeniden açma, Enter ile açma ve Escape ile kapatma çalıştı; konsol hatası görülmedi. Yerel fikstür gerçek hesap veya ortak kayıt kullanmadı.

Son yayın: kaynak commit `84565c9`, sürüm `1.7.1`, build `1.7.1-20261212140357003`. Tür kontrolü, 70 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Android paketi değişmedi; uygulama web güncellemesiyle alır.

## 1.7.2 özel günler ve düğme hizalaması

Özel gün satırlarında metin uzunluğuna bağlı flex sıkışması ikon ve silme düğmelerini farklı konumlara taşıyordu. Eski gerçek bileşenle 320 px ölçümünde takvim yüzeyleri 29,6–39 px, silme düğmeleri 29–31 px genişliğe düşüyor; silme düğmelerinin sol konumu yaklaşık 258–267 px arasında değişiyordu. Metinde kalıcı dönüş yoktu.

Satır artık 46 px ikon, esnek metin ve 44 px silme sütunundan oluşur. Tarih ve gün sayacı metnin altında birlikte yer alır; dar alanda sarılır. Başlıkta açık satır yüksekliği ve ortak sol hizalama vardır. Ortak ikon düğmeleri 44 px altına sıkışmaz. Gezilecekler/lezzetler/notlar, kumbara ve yarış kartlarının metinleri de sabit düğme alanına saygı göstererek sarılır. Ana sayfanın takvim ve hikâye metinleri uzun başlıklara uyarlanmıştır.

Gerçek ExploreScreen ve MobileAppLayout ile yalnızca bellek içi hesap/kayıt kullanan izole galeride 320 px koyu, 390/430 px açık tema kontrol edildi. Tüm özel gün ikonları 46, silme düğmeleri 44 px oldu. 320 px'de beş başlığın sol konumu 87, silme sütunu 245 px; 390 px'de başlıklar 92, silme sütunu 310 px; 430 px'de silme sütunu 350 px olarak eşleşti. İlk konuşmamız metninde dönüş `none` idi. Uzun ve boşluksuz başlıklar taşmadan sarıldı; gezilecek/yemek başlığı ile silme düğmesi arasında 10 px boşluk korundu. Hikâye satırlarında uzun metinler sığdı, ikonlar 50 px kaldı. Kumbara ve yarış silme düğmeleri de 44 px kaldı; yatay taşma görülmedi. Geçici bir tarih eklenip kendi silme düğmesiyle kaldırıldı, kalan beş tarih korundu. Konsol hatası yoktu. Gerçek Supabase hesabı/oda/veri kullanılmadı; fiziksel telefon testi değildir.

Son yayın: kaynak commit `bf28e58`, sürüm `1.7.2`, build `1.7.2-20261212141442296`. Tür kontrolü, 70 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Android paketi değişmedi.

## 1.8.0 kayıtlı dünya, çevrimdışı kullanım ve düğmesiz açılış

Her açılış doğrudan 2.300 ms ADSE splash ile başlar; Geç düğmesi ve Escape ile geçme kaldırıldı. Mevcut oturum arka planda çözülür; gerekirse yükleme sahnesi bekler. Başlangıç sırasında profil formu oluşturulmaz. Sonraki giriş işlemlerinde form bağlı kalır ancak yükleme sırasında gizli ve inert olur. Kayıtlı dünyanın bağlantısı kurulamazsa yeni dünya oluşturma yerine tekrar bağlanma ve mevcut giriş anahtarı seçenekleri gösterilir. Hesap/oda durumunun yerel kapsamı ilk boyamadan önce yüklenir.

Çevrimdışı dünya tanımı yalnızca sunucunun doğruladığı proje/kullanıcı/oda/profil ve doğrulama zamanını saklar. SDK'nin saklanan kullanıcısı ve geçerli tam kapsam yedeği eşleşmeden açılmaz. Bu tanım gerçek cloud.room veya uzak üyelik olarak kullanılmaz; çevrimdışıyken eşitleme ve cihaz/davet işlemleri çalışmaz, çevrimiçi durumu uydurulmaz. Yerel düzenlemeler aynı kapsamda kalıcı saklanır. Yeniden bağlantıda sunucu doğrulaması tamamlanınca aynı hesap/oda için mevcut CAS/birleştirme akışı sürer. Başka hesaba ait yerel değişiklikler yeni hesaba gönderilmez; çıkış, proje/kimlik değişimi ve üyelik reddi yerel seçimi geçersiz kılar. Ağın bağlı görünmesine rağmen sunucuya erişilemeyen durumlarda hatayı otomatik üyelik kanıtı saymak yerine tekrar bağlanma ekranı kullanılır.

Service worker artık sürümlü JS/CSS dosyalarını da ilk kurulumda saklar. Eksik yeni önbellek kurulum hatası verir; çalışan önceki worker yerine geçmez. HTML geri dönüşü yalnızca sayfa isteğine uygulanır; eksik JS/CSS'ye HTML verilmez. Sürüm denetimi her zaman ağdan yapılır. İlk çevrimdışı kullanım için bu sürümle tamamlanmış en az bir çevrimiçi yükleme gerekir. Android kabuğu değişmedi; hiç önbelleklenmemiş ilk kurulumda native bağlantı ekranı geçerlidir.

Yerel gerçek AppShell/CloudAccess/MobileAppLayout fikstüründe 320 px'de splash sonrası kayıtlı Sevgi dünyası, çevrimdışı işareti ve taşmayan yerleşim doğrulandı; Geç düğmesi yoktu. Üç saniyelik, yerel profil ipucu olmayan oturumda dahi intro → yükleme → Sevgi ana ekranı görüldü, profil seçimi veya yeni dünya işlemi olmadı. Çevrimdışı yeni cihazda yalnız bağlantı ekranı açıldı; giriş/oda oluşturma sayaçları sıfır kaldı. Hatalı kayıtlı oturumda tekrar deneme yalnız yenileme çağırıp aynı dünyayı açtı. Bağlantı dönüşünde yerel kopya, gerçek oda doğrulanana kadar seçili kaldı.

Ayrı fikstürde gerçek AppProvider, depolama ve kapsam/birleştirme kodu kullanıldı; yalnız RPC ve hesap sağlayıcısı taklit edildi. Çevrimdışı eklenen Sevgi notu provider yeniden bağlanınca aynı kapsamdan okundu; elle eşitleme ve bağlantı doğrulanırken RPC sayısı sıfır kaldı. Doğrulama sonrası ilk RPC notu doğru sahibiyle taşıdı ve temiz uzak yanıtla birleşince yerel not korundu. Farklı hesap/oda seçilince eski not gösterilmedi veya yeni RPC'ye taşınmadı; eski kapsamda saklı kaldı. Konsol hatası yoktu. Bu fikstürler gerçek Supabase hesabı/oda kullanmadı. Worker olayları ayrıca taklit fetch/cache ile gerçek worker betiği üzerinden sınandı; fiziksel Android'de uçak modu ile uçtan uca test yapılmadı.

Son yayın: kaynak commit `36741b1`, sürüm `1.8.0`, build `1.8.0-20261212144336384`. Tür kontrolü, 81 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, service worker, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Worker içindeki sürümlü JS/CSS adresleri aynı build kimliğini taşıyor; çözülmemiş yer tutucu yok. Canlı tarayıcıda düğmesiz açılış görüldü; bu tarayıcıda kurulmuş hesap olmadığı için ilk giriş ekranı açıldı. Profil düğmelerine dokunulmadı; yeni hesap/oda oluşturulmadı. Konsol hatası ve yatay taşma yoktu.

## 1.9.0 ortak squircle yüzeyleri

Normal CSS köşesiyle çizilen avatarlar, başlık eylemleri, alt menü, seçili ikonlar, küçük zeminler, tarih/görev eylemleri, ayar seçimleri, ses anahtarı, etiketler, ilerleme çubukları, grafik sütunları, bağlantılar ve salt okunur alanlar ortak Squircle'a geçirildi. Yerleşim, metin, işlem ve kayıt mantığı korunur. Kapatma yüzeyi 30 px, dokunma alanı 44 px kalır. İllüstrasyonların iç şekilleri arayüz kabuğu değildir; logonun dış yüzeyi aynı .6 geometriye geçirildi.

Ortak bileşen span/a/details semantiğini destekler. Düz dolgular SVG yoluyla, CSS renk geçişleri aynı yola kırpılan boya katmanıyla çizilir. Çağıranın background stili artık altta normal yuvarlak kutu çizmez. Gölgeler dış kökte uygulanır; kapalı details boyası ilk summary içinde kalır ve açılıp kapanırken boyutunu izler. Klavye odağı aynı yol üzerinden çizilir. Döndürülmüş öğeler getBoundingClientRect yerine yerel offset ölçüleriyle hesaplanır; StrictMode yeniden bağlanışında gözlemci geri kurulur. Büyük yarıçap artık smoothing'i devre dışı bırakmaz. Ses kaydırıcısı native davranışını korur; izi ve tutacağı aynı köşe biçimine geçirildi.

Gerçek bileşenli izole galeride 320 ve 390 px, açık/koyu görünüm, beş ekran, özel günler, ayar paneli ve native açılır alan kontrol edildi. Renk geçişi gözle görüldü ve clip yolu beklenen .6 yoluyla eşleşti; normal arka planı değiştiren düğme doğru dolguyu gösterdi. Döndürülmüş 84×96 öğenin SVG viewBox'ı 84×96 kaldı. Grafik geçişi, 44 px silme ve 46 px tarih ikonu korundu; yatay taşma olmadı. Kapalı details 58, açık details 179 px boya yüksekliğiyle eşleşti; summary ilk eleman kaldı. Ses seviyesi klavyeyle 35'ten 36'ya değişti. Kapatma çalıştı. Kurulum sayfası aynı geometriyi bağımsız kullanır; 210 ölçü/yarıçap örneğinde figma-squircle ile koordinat farkı sıfır bulundu. 390 px koyu kurulum görünümünde taşma veya konsol hatası yoktu. Bunlar yerel tarayıcı kontrolleridir; gerçek hesap/oda kullanılmadı, fiziksel Android testi yapılmadı.

Masaüstü telefon çerçevesi de ortak 38 px squircle yoluyla kırpılır; mobil/native görünümde yarıçap 0 kalır ve ekranı doldurur. Son yayın: kaynak commit `0f1632b` (ana yüzey değişikliği `7ee45a4`), sürüm `1.9.0`, build `1.9.0-20261212151409889`. Tür kontrolü, 81 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, worker, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Canlı StrictMode uygulamasında 1280 px masaüstünde 38 px path kırpması ve 16 boya katmanı; 390 px telefonda 0 yarıçap ve 390 px tam genişlik ölçüldü. Konsol hatası veya taşma yoktu. Gerçek profil girişine dokunulmadı ve yeni hesap/oda oluşturulmadı. Android paketi değişmedi.

## 1.9.1 dengeli yemek eylemleri ve düşük radyuslar

Lezzet Ekle ve Ne Yesek aynı iki sütunlu grid içinde eşit genişliktedir. İki düğme de 50 px yüksekliğini korur; yerel yatay dolgu 12 px ve yazı tek satırdır. Geniş olan ilk düğmenin ikinciyi sıkıştırması kaldırıldı. Kullanıcı geri bildirimiyle ortak düğme radyusu 24'ten 12 px'e, kart/panel radyusları en fazla 18 px'e düşürüldü; squircle yumuşatma .6 olarak korunur. Ortak yüzey, verilmiş yüksek sayısal radyusları da 18 px ile sınırlar. Kurulum sayfasında aynı düşük radyuslar uygulanır. Arka plan shorthand/longhand çakışmasından oluşan React geliştirme uyarısı kaldırıldı.

Gerçek ExploreScreen'in boş lezzet görünümünde 320 px'de iki düğme 141×50, 390 px'de 171×50 px ölçüldü. İki başlık tek satırda 16,8 px yüksekliğinde ve üç yemek eyleminin radyusu 12 px idi. Ekrandaki ortak yüzeylerde 18 px üzeri değer yoktu; yatay taşma görülmedi. Ne Yesek boş liste uyarısını gösterdi; Lezzet Ekle formu açıldı ve kapatıldı. Son yenilemeden sonra konsol hatası/uyarısı yoktu. Fikstür gerçek hesap veya ortak kayıt kullanmadı.

Son yayın: kaynak commit `cd1b2d0`, sürüm `1.9.1`, build `1.9.1-20261212152459412`. Tür kontrolü, 81 birim ve 7 yayın/Git testi geçti. Canlı sürüm kaydı, index, kurulum sayfası, worker, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla eşleşti. Özel Gün Ekle ayrıca gerçek bileşende incelendi: 390×50 px, data-squircle-radius 12, CSS border-radius 0 ve boyanan SVG üzerinde .6 yumuşatmalı eğri yolu vardı. Böylece düşük radyus görünümünün normal CSS köşesine geri düşmediği doğrulandı.

## 1.9.2 sabit telefon ölçeği

Uygulama viewport'u minimum/maksimum ölçeği 1 olarak tutar ve kullanıcı yakınlaştırmasını kapatır. `html`, `body`, `#root` ve uygulama alt öğelerinde `touch-action: pan-x pan-y` uygulanır; pinch ve çift dokunma yakınlaştırması devre dışıdır. Eski manipulation kuralları kaldırıldı. Olayları iptal eden touch dinleyicisi eklenmez; kaydırma, metin düzenleme ve klavye etkileşimi korunur. Android WebView'da supportZoom, builtInZoomControls ve displayZoomControls ayrıca false yapılır. Başlangıç ölçeği ve sistem metin ölçeği değiştirilmez.

Gerçek ExploreScreen/MobileAppLayout/BottomSheet kullanan izole yerel galeride 320×568 ölçüsünde ana kaydırma alanı scrollTop 0'dan 504'e ulaştı; genişlik ve scrollWidth 320 px kaldı. Başlık düğmesi, ana kaydırıcı, alt menü, panel ve form alanlarının hesaplanan touch-action değeri pan-x pan-y idi. Form açıldı, 16 px girişe metin yazıldı ve panel kapatıldı; kayıt eklenmedi. Gerçek Supabase hesabı veya ortak veri kullanılmadı. Bu kontrol fiziksel pinch hareketini veya native kaydırıcı sürüklemesini sınamaz; tarayıcı erişilebilirlik tercihleri ve işletim sistemi büyüteci uygulama kilidinin dışındadır.

1.9.2 / versionCode 3 imzalı Android paketi üretildi. 57 Java gezinme kontrolü, assembleRelease, lintRelease, apksigner v2/v3, zipalign ve manifest doğrulaması geçti. Paket 47.738 bayt; SHA-256 `979f2ac7d9265c62ea367c849df180bd4c89a603d461ff2c0fdc00b88d0ee982`. İmzalayan sertifika önceki paketle aynıdır: `dff6f317d30337ccc76efbca74e42bd9ee617d2f8fbe6b6ee632f0852cf6f76d`. Mevcut anahtar dosyaları değiştirilmedi. Önce ro.kernel.qemu=1 doğrulanan Android 16 emulator-5554'e install -r başarılı oldu; uygulama COLD açılışta Status ok döndürdü ve kurulu sürüm 1.9.2/code 3 olarak okundu. Fiziksel telefon testi yapılmadı. Native kilit için güncel APK mevcut uygulamanın üzerine kurulmalıdır.

Son yayın: kaynak commit `06a751f`, sürüm `1.9.2`, build `1.9.2-20261212153518551`. Tür kontrolü, 81 birim ve 7 yayın/Git testi geçti. Canlı version.json, index, kurulum sayfası, worker, JS ve CSS HTTP 200 ile yerel üretim dosyalarına eşleşti. Canlı 390 px görünümde viewport ölçek sınırları ve tüm kök/düğme/form alanlarının pan-x pan-y değeri doğrulandı; clientWidth ve scrollWidth 390 px, konsol hata/uyarı listesi boştu. Profil düğmelerine basılmadı; hesap/oda oluşturulmadı. [v1.9.2 Android sürümü](https://github.com/Makel196/adse/releases/tag/v1.9.2), APK taslakta yüklenip boyut ve sunucu SHA-256 özeti doğrulandıktan sonra yayımlandı. Public latest sürümü v1.9.2 idi; sabit latest/download/ADSE.apk bağlantısından oturumsuz indirilen dosya HTTP 200, 47.738 bayt ve yukarıdaki yerel APK özetiyle aynıydı.

## 2.0.0 her çift için kişisel özel dünya

Uygulama adı ADSE kalır. Yeni dünya ekranı iki isim ve isteğe bağlı ilişki tarihi alır; yeni dünyalara kişisel isim/tarih, film, şiir veya örnek para eklenmez. Davetle katılımda diğer profil sunucu tarafından atanır; görünen isim hesap yetkisi değildir. İsimler, baş harfler, puanlar, değerlendirmeler, çevrimiçi etiketleri, karşılama ve paylaşım metinleri ortak profil verisinden okunur. İsimler ayarlardan değiştirilebilir; yalnızca düzenlenen kişinin alanı damgalanır. Kontrol karakterleri ve 40 Unicode karakterini aşan isimler reddedilir. Yeni manifest adı ADSE, sayfa/kurulum metinleri geneldir.

Mevcut adil/sevgi değerleri görünmeyen sabit kayıt sahipliği anahtarları olarak korunur. Önceki kişisel tarihlerin içerik iziyle tanınan dünyaların isimleri geri yüklenir; kaydedilmiş tarihler, kullanıcı kayıtları ve silinmiş tarih işaretleri değiştirilmez. Eski kısmi yedeklerde kişisel tarihler otomatik eklenmez. İsimler kişi başına güncelleme zamanıyla birleştirilir; boş veya eksik eski metadata dolu isimleri silemez. Boş yeni yerel tarih eski gerçek uzak tarihi silemez.

Yeni dünya temiz sunucu yüküyle oluşturulur; doğrulanan kullanıcı/oda kapsamına başlangıç kopyası oda React'e açılmadan bırakılır. Davet, kurtarma ve yerel kopyası olmayan oturum yenilemesi önce üyelikle izin verilen uzak dünyayı okur. Eski eşleşmemiş veya başka hesaba ait kayıtlar yeni dünyaya otomatik taşınmaz; ham eski yerel kayıt silinmez. Kayıtlı/çevrimdışı dünyanın aynı kapsamlı kopyası korunur. Ayarlardaki taslak kapsamı çevrimdışı kullanıcı ve oda kimliklerini de içerir. Supabase şeması, izinler veya mevcut veriler üzerinde değişiklik yapılmadı.

93 birim testi geçti. Yeni kontroller boş genel başlangıcı, kişisel eski kayıtların korunmasını, Unicode/Türkçe baş harfleri, kişi bazında eşzamanlı isim birleştirmesini, yedek doğrulamasını, yeni oda/hesap ayrımını ve tam kapsamlı veri aktarımını kapsar. Gerçek CloudProvider, AppProvider, CloudAccess, HomeScreen ve ayar paneli, yalnız bulut servisleri taklit edilerek izole yerel kökende denendi. Cihazda kasıtlı olarak başka dünyaya ait bir isim/not kopyası varken Ada/Can dünyası temiz oluşturuldu; oluşturma ve ilk eşitleme yükü yabancı not içermedi. İsim Ada'dan İpek'e değiştirildi; Can'ın alanı korunup yeniden açılışta İpek/Can kaldı ve ikinci dünya oluşturma çağrısı olmadı. Davetli cihaz, sunucunun ikinci profiliyle Deniz/Eylül dünyasına katıldı; 2024-05-12 tarihi ve yalnız o dünyadaki not seçildi. Yerel kopyası olmayan mevcut dünya uzak veriyi okuyup aynı tarih/notu korudu. Gerçek hesap veya Supabase kaydı oluşturulmadı.

320 px'de oluşturma formu ve kişiselleştirilmiş ana ekran kontrol edildi. 40'ar karakterli iki isimle beş ekran gezildi; film/kumbara/yarış/keşfet sayfalarında ana alanın genişliği ve scrollWidth 320 px kaldı, sayfa genişliği 320 px idi. Başlık/etiketler kendi alanlarında kalır; ana ekran çizimi kart içinde kırpılır. Konsol hatası veya uyarısı görülmedi. Fiziksel telefon testi yapılmadı. Android kabuğu 1.9.2/code 3 kalır ve bu web sürümünü yükler; yeni native izin veya APK değişikliği yoktur.

Son yayın: kaynak commit `cd03eef`, sürüm `2.0.0`, build `2.0.0-20261212155352639`. Tür kontrolü, 93 birim ve 7 yayın/Git testi geçti. Canlı version.json, index, kurulum sayfası, manifest, worker, JS ve CSS HTTP 200 ile yerel üretim dosyalarına birebir eşleşti. Canlı 390 px görünümde genel ADSE splash ve iki isim/isteğe bağlı tarih formu görüldü; eski sabit profil seçimleri yoktu. Sayfa ve scrollWidth 390 px; konsol hata/uyarı listesi boştu. Canlı oluşturma/katılma düğmelerine basılmadı; gerçek hesap, dünya veya ortak veri oluşturulmadı. İki telefonun yeni profil alanları için web güncellemesini alması gerekir.

## 2.0.1 film notlarında dokunulabilir bağlantılar

Film kartı ve rastgele film seçimi panelindeki notlar aynı LinkifiedText bileşenini kullanır. `https://` ve `www.` adresleri otomatik bağlantıya dönüşür; www adresine HTTPS eklenir. Notun özgün metni ve satır sonları korunur; sonda cümle noktalaması ve eşleşmeyen kapatma parantezleri bağlantının dışında kalır. URL ayrıştırmasıyla adres doğrulanır; kullanıcı adı/şifre içeren URL'ler ve diğer şemalar bağlantı olmaz. HTML ayrıştırılmaz; metin React tarafından kaçırılır. Bağlantılarda noopener/noreferrer ve no-referrer vardır. Android'in mevcut HTTPS dış bağlantı işleyicisi için native hedef _self, webde _blank kullanılır. HTTP bağlantılarını kabul etmek için native izinler genişletilmedi; HTTP metin olarak kalır.

Beş odaklı test; birden fazla URL, satır sonları, sorgu parametreleri, bitiş noktalaması, dengeli parantezler, Unicode/IDN, büyük harfli şema, geçersiz/gömülü adresler ve HTML'nin metin kalmasını doğruladı. Gerçek MoviesScreen ile izole yerel galeride 320×568 ölçüsünde film kartında üç bağlantı, rastgele film panelinde aynı üç bağlantı görüldü. www hedefi HTTPS idi ve cümle noktası adresin dışında kaldı. Uzun URL ile sayfa ve ana alan scrollWidth 320 px, panel genişliği 320 px kaldı. Paneldeki örnek HTTPS bağlantısına tıklanınca hedef adres ayrı sekmede açıldı; orijinal film ekranı kaldı ve panel kapatılabildi. Konsol hata/uyarı listesi boştu. Gerçek hesap/kayıt veya kullanıcı notu değiştirilmedi. Fiziksel Android tıklama testi yapılmadı; mevcut APK değiştirilmez.

Son yayın: kaynak commit `4c74166`, sürüm `2.0.1`, build `2.0.1-20261212160133634`. Tür kontrolü, 98 birim ve 7 yayın/Git testi geçti. Canlı version.json, index, kurulum sayfası, manifest, worker, JS ve CSS HTTP 200 döndürdü ve yerel üretim dosyalarıyla birebir eşleşti. Notlar veya paylaşılan veri biçimi değiştirilmedi; mevcut notlardaki desteklenen adresler de güncellemeden sonra dokunulabilir olur.

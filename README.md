# ADSE — İkimizin dünyası

ADSE; her çiftin kendi özel dünyasını kurup ortak film listesi, aylık birikim, küçük oyunlar, keşif planları ve şiir defterini paylaşabildiği telefona odaklanan bir uygulama. Kullanıcı isimleri kendi dünyasına aittir; uygulamanın adı ADSE olarak kalır. Yumuşak köşeler, Manrope yazı tipi, pastel renkler ve birbirine sarılan iki karakterden oluşan kendi ikonunu kullanır.

## Şu anki durum

[GitHub deposu](https://github.com/Makel196/adse) ve Supabase bağlantısı hazır. GitHub Pages, `codex/pages` dalının kökünü kullanır. [Web uygulaması](https://makel196.github.io/adse/), [kurulum sayfası](https://makel196.github.io/adse/kur.html) ve [Android paketi](https://github.com/Makel196/adse/releases/latest/download/ADSE.apk) **2.19.0** sürümündedir. Android sürüm kodu 22. Kurulu ADSE’de **Ayarlar → Güncellemeler → Güncellemeyi kontrol et** yolunu kullanın.

Ortak bildirim geçmişi ve uygulama içinden Android güncellemesi yayımlanmıştır. **Telefon bildirimi sunucusu bağlandı:** Supabase özel değerleri kullanıcı tarafından kaydedildi, sunucu yapılandırması ve Google gönderim yetkisi doğrulandı. Her telefonda güncel Android paketi, bildirim izni ve cihaz bağlantısı gerekir. 2.8.1 sürümünde bir cihaz için FCM gönderimi başarılı oldu; fiziksel telefonda görünme testi henüz tamamlanmadı. Deneysel film penceresi tüm katalog desteği anlamına gelmez; iki gerçek telefonda site/YouTube tam ekran ve eşzamanlı ses doğrulaması ayrıca gerekir.

ADSE'nin ayrı Supabase projesi `kyohigqvchetmnijjpuh` hazırlanmış, özel oda şeması ve cihaz bazlı çevrimiçi güncellemesi uygulanmıştır. Proje, **Kestrim adlı organizasyonun içinde ayrı bir veritabanıdır**; Kestrim uygulamasının tabloları veya kayıtları kullanılmaz.

**E-postasız cihaz girişi açıktır**. İlk kişi kendi adını ve sevgilisinin adını yazarak özel alanı oluşturur; diğer kişi özel davetle aynı alana gelir. Telefonlar kendi oturumunu hatırlar. İsteğe bağlı tek kullanımlık giriş anahtarı, telefon değiştirirken aynı profili taşır. [Yayın ve hesap kılavuzu](docs/YAYIN.md).

## Uygulamada neler var?

| Alan        | Kullanım                                                                                              |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Biz         | Birlikte geçen gün, hikâyenizin tarihleri, karşılıklı çevrimiçi/son görülme, ruh hali ve küçük notlar |
| İzle        | Düzenlenebilen ortak film listesi, kişisel puanlar, eşitlenen YouTube/video ve sesli sohbet odası |
| Kumbara     | TL, dolar, euro ve gram altın birikimi, kişi katkıları, geçmiş aylar ve ortak hayaller |
| Yarış       | Adım yarışı, özel yarışmalar, Refleks, Beni Tanı, Görev Çarkı ve tur skorları |
| Keşfet      | 24 aktivite önerisi, ortak planlar, gezilecek yerler, yemekler, özel günler ve notlar |
| Şiir köşesi | Başlık, dizeler ve isteğe bağlı şair adıyla ortak şiir defteri; mevcut şiirleri düzenleme |
| Müziklerimiz | Keşfet'te ortak şarkı listesi; sanatçı, dinleme bağlantısı ve size özel notlar |
| Sesler      | Minik Kalpler ve Ay Işığı temaları; ses açma/kapatma, seviye ve dinleme örnekleri                     |
| Görünüm     | Açık, koyu ve telefonun temasını izleyen sistem seçimi; her cihazda ayrı saklanır                  |

Kırk dört ikon kendi parçalarıyla hareket eder: kumbaraya para düşer, pusula yön bulur, kalp çift atar. Görünür olduklarında kısa bir kez oynar; düğmeye dokununca tekrar ederler. Yükleme döngüleri görünmeyen ekranda durur. Her tam açılışta iki karakter buluşur ve ADSE yazısı belirir; açılış kendiliğinden tamamlanır ve geçme düğmesi içermez. Uygulamada hareketi azaltma ayarı yoktur.

Düğmeler, alt menü, kapatma ve diğer semantik kontroller aynı dokunma sesini kullanır. Ses, tamamlanan gerçek tıklama/dokunma sırasında başlatılır; beklemede kalan eski ses açılışı sonraki dokunuşu engellemez. Telefonun arka planından dönüşte yeni dokunuş yeniden ses başlatabilir. Yazı yazma, kaydırıcı, devre dışı kontrol ve programatik tıklama ses çıkarmaz. Tema önizlemesi kendi melodisini bir kez çalar. Uygulama seslerini kapatma, sıfır seviye ve cihazın ses tercihi korunur; mikrofon izni gerekmez.

Açılış animasyonu kısa, özgün bir melodi çalar. Android 2.3.0 paketi bu melodiyi ilk dokunuş gerektirmeden, uygulamanın ses seviyesi ve seçili temasına göre üretir; internetten ses dosyası çekmez. Sesler kapalı veya seviye sıfırsa çalmaz. Açılışın bitmesi, uygulamanın arka plana alınması ve sayfa değişimi çalmayı durdurur. Eski APK veya tarayıcıda otomatik WebAudio denenir; tarayıcı bunu engellerse yalnız açılış görünürken gerçek dokunuşla yeniden denenebilir. Açılış süresi uzatılmaz ve Geç düğmesi eklenmez. Otomatik Android açılış sesi için yeni APK mevcut kurulumun üzerine kurulmalıdır.

ADSE simgesine giriş, başlık veya ayarlarda dokununca karakterler sarılır, göz kırpar ve kalp iki kez atar. Profil girişinde kişiye özel **Hoş geldin Adil/Sevgi** sahnesi görünür. İlk ortak alan yüklenirken iki taraf arasında kalp ilerler; güncellemede renkli parçalar birleşir. Bu sahnelerde logonun kendi katmanları ayrı hareket eder. Açılış 2,3 saniyedir; yazı tamamlandıktan sonra kısa süre görünür kalır. Arka plandaki olağan eşitlemeler tam ekran geçiş açmaz. Kayıtlı bir dünyaya dönüşte profil seçimi yeniden gösterilmez; oturum açılana kadar splash devamındaki yükleme sahnesi bekler.

Yeni dünyada isimler, ilişki tarihi ve özel günler hazır gelmez. Oluştururken iki isim ve isteğe bağlı başlangıç tarihi girilir. **Ayarlar → İsimlerimiz** üzerinden isimler; **Hikâyemiz ne zaman başladı?** alanından ilişki tarihi değiştirilebilir. Doğum günleri ve diğer tarihler **Keşfet → Özel günler** alanına eklenir. Eski kişisel dünyaların kayıtlı isimleri ve tarihleri korunur; bunlar yeni dünyalara taşınmaz.

Başlangıçta listeler boştur; birikimler ve oyun puanları sıfırdır. Hazır yarışma, aktivite, şiir ve 5.000 TL aylık hedef eklenmez. Şiir ve birikim alanları ilk kaydınızı bekler; paylaşılmamış ruh halleri seçilmiş gibi gösterilmez. Eski sürümlerin dokunulmamış örnekleri tam içerik ve ilk zaman damgasıyla tanınarak temizlenir; kullanıcı düzenlemeleri, gerçek kayıtlar ve cihaz eşleşmesi korunur. Temizlenen örnekler eski bulut kaydından geri gelmez.

Kart, düğme, avatar, etiket, giriş alanı, alt menü ve paneller aynı `0.6` köşe yumuşatmasına sahip squircle geometrisini kullanır. Düğme radyusu 12 px; diğer arayüz yüzeyleri en fazla 18 px olur. Düz renk, renk geçişi, kenarlık ve klavye odağı aynı yolu izler. Döndürülmüş öğelerin ölçüsü yerel kutudan alınır; şekil esnemez. Kurulum sayfası da aynı köşe hesabını kullanır.

Tarih alanları ADSE'nin açık/koyu temasına uyan bir takvim paneli açar. Ay ve yıl hızlı seçilebilir; hafta Pazartesi başlar, bugün ve seçili gün ayrı gösterilir. Bir gün seçmek alanı günceller; Bugün ve Temizle kısayolları bulunur. Takvim mevcut formun içinde açılır, dışarı dokunma veya Escape/Geri ile kapanır. Görünen tarih Türkçedir; kayıtlar aynı YYYY-AA-GG biçiminde korunur.

Uygulamanın telefon ölçeği sabittir; iki parmakla ve çift dokunarak yakınlaştırma kapalıdır. Normal yatay/dikey kaydırma ve form kullanımı korunur. Android 1.9.2 paketi WebView yakınlaştırmasını ayrıca kapatır; bu native değişiklik için yeni APK mevcut uygulamanın üzerine kurulmalıdır. Tarayıcı erişilebilirlik tercihleri web görünümündeki ölçek sınırını geçersiz kılabilir.

Film notlarındaki `https://…` ve `www.…` adresleri hem film kartında hem de rastgele seçim panelinde dokunulabilir. Webde yeni sekmede, Android uygulamasında sistem tarayıcısında açılır. Notun metni, satır sonları ve kayıtları korunur.

Film kartındaki kalem düğmesi adı, türü ve notu düzenler. Puanlar, durum ve ekleyen kişi korunur.

Notlara ve şiirlere altı ifadeden biri bırakılabilir. Herkesin tek ifadesi olur; başka bir ifade seçmek öncekini değiştirir. İfadeler için henüz telefon bildirimi gönderilmez.

**Kumbara** içinde TL, dolar, euro ve gram altın ayrı toplanır. ADSE kur çevirmez. Eski kayıtlar TL olarak kalır.

**Keşfet → Müziklerimiz** bölümüne sevdiğiniz şarkıları ekleyin. Şarkı adı zorunludur; sanatçı, HTTPS dinleme bağlantısı ve size özel not isteğe bağlıdır. İki kişi aynı listeyi görür, düzenleyebilir veya şarkıyı kaldırabilir. **Dinle**, kaydettiğiniz bağlantıyı açar; şarkı dosyası indirilmez ve otomatik oynatma yapılmaz. Yeni dünyalar boş başlar. Kayıtlar mevcut özel dünya eşitlemesi ve çevrimdışı saklama akışını kullanır; eski web sürümlerinin yedek/eşitleme biçimi korunur. Yeni arayüzde şarkılar aşk notlarından ayrı gösterilir.

## Güvenlik ve gizlilik

**Ayarlar → Güvenlik ve gizlilik** bölümünden partneri veya yazdığı bir notu şikâyet edebilir, partneri engelleyebilir ya da hesabınızı silebilirsiniz.

- **Engelle:** Engelleyen kişi kayıtlarının kopyasıyla yeni bir dünyaya geçer. Diğer kişi ortak listelerde kalır; engelleyenin adı, notları, ruh hâli, puanlamaları ve adımları onun dünyasından silinir.
- **Hesabımı sil:** Hesap ve kişisel kayıtlar hemen silinir. Partner varsa ortak listeler onda kalır, yoksa bütün dünya silinir. Uygulama yoksa `hesap-sil.html` sayfasında giriş anahtarıyla silinebilir.

## Yarış ve adımlar

1. İki telefonda da ADSE Android 2.19.0 veya daha yeni bir paketi kurun. Samsung Health → Ayarlar → Health Connect bölümünden Samsung Health için adım yazmayı açın. Android 13 ve önceki uyumlu sürümlerde Health Connect'i ayrıca yüklemek gerekebilir. [Samsung Health bağlantı rehberi](https://developer.samsung.com/health/health-connect-faq.html)
   - **Yarış → Adım yarışı → Bugün ve dünü göster** yalnız Samsung Health’in Health Connect’e gönderdiği günlük toplamları okur. Bu kontrol telefonunuzda kalır, yarışa katılmaz ve skoru değiştirmez.
2. Biriniz **Yarış → Adım yarışı** bölümünden **Bugün**, **24 saat**, **3 gün** veya **7 gün** seçip yarışı başlatsın. Her yarışta iki kişi de kendi telefonunda **Samsung Health’i bağla ve paylaş** düğmesiyle katılır ve istenirse adım okuma izni verir. Web sürümünde sonuçları görebilirsiniz.
   - **Bugün** telefonun yerel saatine göre 00.00’da başlar ve sonraki gece yarısında biter. Samsung Health’in gün içinde yarışa katılmadan önce kaydettiği adımlar da dahildir. İki telefonda aynı saat dilimini kullanın. Günün bir bölümü zaten bir yarışa dahilse yeni bir günlük yarış başlatılamaz.
   - **24 saat**, **3 gün** ve **7 gün** seçeneklerinde sayaç yarışı başlattığınız anda başlar ve gece yarısında sıfırlanmaz. Health Connect’in uzun bir kayıttan bu süreye düşen kısım için hesapladığı sayı günlük sayaçtan farklı olabilir.
3. Yeni ölçüm öncekinin yerini alır. Daha düşük bir ölçüm de puana yansır. Her 1.000 adım genel skora 1 puan katar. ADSE’ye dönünce ve elle yenileyince gecikmiş adımlar tekrar kontrol edilir. Uygulama açıkken yaklaşık iki dakikada bir yenileme sürer. Yeni yarış başlamadıysa ve yarış elle kapatılmadıysa sürenin bitiminden sonraki 24 saat içinde geç ulaşan kayıtlar işlenebilir.
   - Android 2.19.0 ile her okumada tek kaynak kullanılır. Samsung Health verisi varsa o seçilir. Yoksa en yüksek toplamı veren tek uygulama kullanılır. Telefon sayacı ile Samsung Health birbirine eklenmez. Önceki sürümde Health Connect toplamını paylaşanlardan bir kez yeniden bağlanmaları istenir.
   - Telefonunuz yanınızda değilse **Elle adım ekle** ile o yarışa adım girin. Elle girilen sayı ayrı tutulur, ikinize de **elle eklendi** olarak görünür ve yenilemede silinmez.
   - Sayı eksikse sağlık uygulamanızın Health Connect’e adım yazma iznini kontrol edip eşitleyin. [Android adım kaynakları](https://developer.android.com/health-and-fitness/health-connect/features/steps)
4. Ortak kayıtta yalnız yarış toplamı ve güncellenme saati yer alır. **Paylaşımı durdur** yeni okumaları durdurur. **Adımlarımı kaldır** o yarıştaki adım toplamınızı ve kazandırdığı puanları kaldırır. Samsung Health kayıtları değişmez.
5. **Sıfırla → Sıfırla ve yeni tura başla** ikinizin puanlarını sıfırlar ve devam eden adım yarışını kapatır. Son 10 turun skorlarını **Önceki turlar** bölümünde görebilirsiniz. Kişisel refleks rekorları ve soru geçmişi korunur. Tek bir özel yarışmayı yeniden başlatmak için kartın ayarlarından **Bu yarışı sıfırla** seçeneğini kullanın.

Şiir, fotoğraf ve müzik yarışlarını düzenleyebilir ya da kendi yarışmanızı oluşturabilirsiniz. Beni Tanı’da hazır veya özel bir sorunun doğru cevabı 5 puan, Refleks’te yeni bir kişisel rekor 3 puan kazandırır. Görev Çarkı önerileri ancak **Planlarımıza ekle** ile Keşfet’e kaydedilir.

## Aktivite planları

**Keşfet → Aktiviteler** ekranında uzaktan veya yan yana yapılabilecek 12’şer öneri arasında gezinebilirsiniz. İlk fikir, sırayla birer dize yazarak ortak bir şiir oluşturmak. Yalnız **Listemize ekle** ile seçilen fikirler ortak kayıtlara girer. Aynı öneriyi ikiniz de seçerseniz tek kart görünür. Kendi planlarınızı **Fikir ekle** ile yazın.

Yaptığınız aktivitede **Yaptık** düğmesine dokunun. Kart tamamlanma tarihini gösterir. Yanlışlıkla işaretlerseniz **Geri al** ile tekrar planlara alabilirsiniz. İkiniz de durumu değiştirebilirsiniz. **Listeden seç** yalnız tamamlanmamış planlardan birini önerir.

## Birlikte izleme ve sesli sohbet

1. **İzle → İzleme odasına gir** ile odayı açın. Bir film notundaki bağlantıyı da **Birlikte izle** ile forma taşıyabilirsiniz. Partneriniz henüz odada değilse **Birlikte izlemeye davet et** düğmesi görünür. Davet on dakika geçerlidir. **Katıl** odayı açar. Mikrofon ve video için ayrıca dokunmanız gerekir.
2. **Videoyu odaya getir** düğmesine basan kişi yönetici olur. Oynatmayı, duraklatmayı, zamanı, hızı ve video değişimini yalnız yönetici kontrol eder. Diğer telefon yöneticiyi takip eder. İkiniz de **Eşitle** ile aynı ana dönebilirsiniz. Yönetici ayrılırsa video duraklar. Yeni bir video açana kadar yönetim kendiliğinden değişmez.
3. YouTube bağlantıları kendi resmî oynatıcısında açılır. **Bu telefonda tam ekran** ile görüntüyü büyütün, çıkmak için Android’in geri hareketini veya tuşunu kullanın. Gerekirse odadan ayrılmadan **YouTube’u yeniden yükle** ile tekrar deneyin. Android 2.17.0’da HTTPS video sayfaları ve desteklenen doğrudan video bağlantıları için her telefonda **Filmi bu telefonda aç** düğmesine, ardından **Oynat** düğmesine dokunun. Android 2.19.0, sayfadaki tek tam ekran oynatıcıyı kendiliğinden hazırlar. Birden fazla oynatıcı varsa **Oynatıcı seç** ile kaynağı seçin. Yükleme tamamlandığında izleyici yöneticiye eşitlenir. Video site ekranında kalırsa üstteki **ADSE’ye dön** düğmesiyle tekrar deneyin. Bu işlem videonun zamanını değiştirmez.
4. ADSE oynatıcısında yönetici ±10 saniye ve 0,75×–2× hız seçeneklerini kullanabilir. Ses, tam ekran ve izleme sırasındaki bildirim tercihi her telefona özeldir. Tam ekranda boş bir yere dokunmak kontrolleri gizler veya gösterir. Oynatma sırasında kontroller üç saniye sonra kendiliğinden gizlenir.

### Videoyu televizyona gönderme

Videoyu telefonda başlatın. **Filmi TV’ye gönder** simgesine dokunup telefonla aynı Wi-Fi ağındaki Google Cast destekli TV’yi seçin. Yalnızca video aktarılır. TV hazır olunca o telefondaki oynatma TV’ye geçer. Oda yöneticisi değişmez. İki telefon farklı ağlarda olabilir. İzlerken ADSE’yi açık tutun. Odadan çıkmak veya uygulamayı arka plana almak bu aktarımı bitirir. TV görünmezse **TV’leri yeniden ara** ile taramayı yenileyin.

TV kaynağa erişebilmeli ve [video biçimini desteklemeli](https://developers.google.com/cast/docs/media). DRM, tarayıcıya özel blob adresleri ve oturum isteyen kaynaklar aktarımı engelleyebilir. Kapalı oynatıcılar ve her site için destek garantisi yoktur. Tarayıcıdaki doğrudan video oynatıcısında TV düğmesi yalnız tarayıcı medya aktarımı sunuyorsa görünür. YouTube kendi oynatıcısının özelliklerini kullanır.

### Sesli konuşma

**Sesli ara** karşı tarafa kabul/ret seçimi gösterir; mikrofon yalnız arama/kabul işleminden sonra istenir. Mikrofon kapatılabilir ve görüşme bitirilebilir. Odadan çıkma, başka sekmeye geçme veya uygulamayı arka plana alma ses oturumunu ve mikrofonu kapatır. Android 2.1.0 mikrofon izni ve iletişim sesi yönlendirmesi desteği içerir; kamera izni yoktur.

Görüşmenin ses verisi doğrudan iki cihaz arasında iletilir. İki telefonda da izleme odasını açın. WhatsApp gibi mikrofonu kullanan diğer görüşmeleri bitirip **Sesli ara** düğmesine dokunun. Karşı telefonda **Kabul et** seçeneğini kullanın ve istenirse mikrofon izni verin. TURN etkin değildir. Doğrudan bağlantıya izin vermeyen mobil ağlarda arama kurulamayabilir. [Ses bağlantısı hakkında](docs/VOICE-RELAY.md).

## İki telefondan birlikte kullanım

İlk kişi **Yeni dünya** alanına iki ismi yazar ve **Dünyamızı oluştur** düğmesine dokunur. Ardından **Sevgilini davet et** üzerinden özel bağlantıyı paylaşır. Diğer kişi bağlantıdan **Davetle katıl** der; diğer profil sunucu tarafından atanır. Bağlandıktan sonra telefonlar birbirinin profiline geçemez. Her çift ayrı bir özel dünyada ortak film, birikim ve planları görür; kayıt sahibi ve kişisel durum ayrı tutulur. Görünen isimleri değiştirmek hesap üyeliğini değiştirmez. E-posta, şifre veya GitHub token istenmez.

Ortak kayıtlar üyelikle korunan Supabase alanında tutulur. Yazım sırasında belge sürümü kontrol edilir; başka cihaz önce yazdıysa yeniden okunup birleştirilir. Aynı kayıttaki eşzamanlı alan değişiklikleri hâlâ zaman damgasıyla çözülür; alan bazında tam birleştirme garantisi verilmez.

Çevrimiçi bilgisi uygulamadaki görünür etkinliği gösterir. Her cihaz ayrı yaşam sinyali verir; bir cihazın kapanması diğer açık cihazın durumunu kapatmaz. Bağlantı aniden kesilirse durumun geçersiz olması en fazla 45 saniye sürer. Bağlantı doğrulanmadan çevrimiçi gösterilmez.

İnternet yokken bu telefonda daha önce doğrulanmış hesabın kayıtlı dünyası açılır. Çevrimdışı işareti gösterilir; değişiklikler aynı hesap/oda alanında telefona kaydedilir. Bağlantı geri gelince üyelik tekrar doğrulanır ve değişiklikler mevcut birleştirme akışıyla paylaşılır. İlk kullanım, cihaz değiştirme ve davet işlemleri internet gerektirir. Bu sürümü çevrimiçiyken bir kez açıp yüklemenin tamamlanmasını beklemek gerekir; önbellek veya cihaz verileri silinirse ilk açılış yine internet ister.

## Telefona kurma ve güncelleme

[Tek kurulum bağlantısını](https://makel196.github.io/adse/kur.html) telefonda açın. **Android’e kur / güncelle** düğmesi APK’yi indirir; dosyayı açıp Android’in kurulum onayını verin. Kurulu uygulamayı açma bağlantısı da bulunur. Mevcut ADSE’nin üzerine aynı imzayla güncelleme kurulabilir. [Doğrudan APK](https://github.com/Makel196/adse/releases/latest/download/ADSE.apk) bağlantısı da geçerlidir. Davet tarayıcıda açılırsa **Android uygulamasında aç** bağlantısı daveti kurulu ADSE’ye aktarır; tarayıcı ve APK ayrı cihaz oturumu kullanır. Alternatif olarak [HTTPS adresi](https://makel196.github.io/adse/) tarayıcıdan PWA olarak da kurulabilir. Android kaynak ve yeniden derleme yönergeleri [android-app](android-app/) içindedir.

**Ayarlar → Görünüm** içinden Açık, Koyu veya Sistem seçilir. Tema tercihi cihazda saklanır; diğer kişinin temasını veya ortak kayıtlarını değiştirmez. 1.5.0 Android paketi, sistem çubukları ve açılış alanını da seçilen temaya uyarlar. Eski Android paketi web temasını alır; tam native tema için güncel APK mevcut uygulamanın üzerine kurulmalıdır.

Android 2.6 doğrudan kurulumunda **Güncellemeyi Kontrol Et**, yeni Android paketi varsa ADSE içinde indirir ve Android'in kurulum onayını açar. Dosya yöneticisinden APK açmak gerekmez. İlerleme, bağlantı hatası ve kuruluma devam etme uygulamada görünür; paket boyutu, SHA-256, uygulama kimliği, daha yeni sürüm kodu ve mevcut imza doğrulanır. İlk kullanımda Android yalnız ADSE için kurulum izni isteyebilir; son sistem onayı kullanıcıya aittir. Arka plana geçiş veya başka sayfa, otomatik kuruluma devam yetkisini kaldırır. Uygulama açılması ya da sürüm bildirimi yalnız durum ekranını açar; indirmeyi kullanıcı başlatır. 2.3/2.5 gibi eski APK'lar bu yeteneği içermediği için 2.6 veya daha yeni bir pakete bir kez normal APK güncellemesi gerekir. Play dağıtımı ayrı derlenir, APK kurulum izni taşımaz ve Play Store'a yönelir; henüz Play Store yayını/Play Core entegrasyonu yoktur.

Sonraki değişiklikler için [ADSE-Guncelle-Yayinla.cmd](ADSE-Guncelle-Yayinla.cmd) dosyasını çalıştırın. Kontrollerden sonra kaynak kod `main` dalına, derlenmiş uygulama ise doğrudan `codex/pages` dalına gönderilir. Günlük yayın için kullanıcı Actions iş akışı çalıştırılmaz. Telefon uygulaması açılışta, öne gelince, internet geri geldiğinde ve açıkken üç dakikada bir yeni sürümü denetler. Üstteki güncelleme bildirimi web sürümünü yeniler; eski Android paketi için ayrıca APK indirme bağlantısı gösterilir. Başarısız kontrol “güncel” sayılmaz ve bulunan güncellemeyi gizlemez. Çalışan çevrimdışı kopya, yeni worker kurulup etkinleşene kadar korunur; ardından yalnız eski ADSE önbellekleri temizlenir. [Adım adım yayın ve güncelleme](docs/YAYIN.md).

Bildirim sürümünde başlıktaki zil, ortak kayıt değişikliklerini ve yeni ADSE sürümlerini tek listede toplar; okundu bilgisi kişiye özeldir. “Adil yeni bir film ekledi” gibi başlıklar kimin işlem yaptığını gösterir; dokunmak ilgili listeyi açıp mevcut kaydı görünür hale getirir. Önceden eklenmiş mevcut gerçek kayıtlar geçmişe bir kez eklenir; eski uygulama sürümleri eklenmez ve geçmiş kayıtlar yeni telefon uyarısı oluşturmaz. İki mevcut üyeye de haber verilir. Kapalı uygulamaya Android bildirimi için bağlı sunucu, telefondaki güncel APK ve bildirim izni gerekir; sunucu yetkisi doğrulandı, fiziksel telefona teslim henüz doğrulanmadı. Telefon uyarısı isim ve işlem türünü içerir; not, şiir, miktar veya film içeriği gönderilmez. [Kurulum ve doğrulama](docs/NOTIFICATIONS.md).

## Bilgisayarda önizleme

[ADSE-Baslat.cmd](ADSE-Baslat.cmd) ilk kurulumda paketleri ve masaüstündeki **ADSE - Adil ve Sevgi** kısayolunu hazırlar. Önizleme dört telefon ölçüsünü pencereye sığdırır. **Telefonumda aç** aynı Wi-Fi ağı için yerel deneme adresini gösterir; bu adres bilgisayar açıkken çalışır. [Önizleme kılavuzu](docs/ONIZLEME.md).

```powershell
cd frontend
npm ci
npm run typecheck
npm test
node --test scripts/build.test.mjs
npm run build
npm run dev
```

Kaynaklar `frontend/src` ve `shared` içindedir. Yayın çıktısı `frontend/dist`, önizleme çıktısı ayrı cache klasöründedir. Yalnızca public Supabase URL/anahtarı tarayıcı derlemesine girer; özel anahtarlar girmez.

[Doğrulama kaydı](docs/DOGRULAMA.md): birim/derleme testleri, canlı SQL izin/kurtarma kontrolleri, iki gerçek özel WebSocket oturumu arasında paylaşım ve Android emülatöründe kurulum/açılış geçti. Fiziksel Android cihaz testi henüz yapılmadı.

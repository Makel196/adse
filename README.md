# ADSE — İkimizin dünyası

ADSE; her çiftin kendi özel dünyasını kurup ortak film listesi, aylık birikim, küçük oyunlar, keşif planları ve şiir defterini paylaşabildiği telefona odaklanan bir uygulama. Kullanıcı isimleri kendi dünyasına aittir; uygulamanın adı ADSE olarak kalır. Yumuşak köşeler, Manrope yazı tipi, pastel renkler ve birbirine sarılan iki karakterden oluşan kendi ikonunu kullanır.

## Şu anki durum

[GitHub deposu](https://github.com/Makel196/adse) ve public Supabase yayın ayarları hazırdır. GitHub hesabındaki faturalama kilidi nedeniyle hazır uygulama dosyaları **`codex/pages` yayın dalından** sunulur; Pages kaynağı bu dalın köküdür. **Web ve Android 2.12.2 yayında:** [uygulamayı aç](https://makel196.github.io/adse/), [kurulum sayfası](https://makel196.github.io/adse/kur.html), [APK](https://github.com/Makel196/adse/releases/latest/download/ADSE.apk). Android paketi `code 15` sürümündedir. Ayarlar → Güncellemeyi kontrol et üzerinden mevcut kurulum güncellenebilir; tam ekran ikonları küçük oynatıcıyla aynı kaynaktan çizilir ve YouTube resmi oynatıcısında açılır.

Ortak bildirim geçmişi ve uygulama içinden Android güncellemesi yayımlanmıştır. **Telefon bildirimi sunucusu bağlandı:** Supabase özel değerleri kullanıcı tarafından kaydedildi, sunucu yapılandırması ve Google gönderim yetkisi doğrulandı. Her telefonda güncel Android paketi, bildirim izni ve cihaz bağlantısı gerekir. 2.8.1 sürümünde bir cihaz için FCM gönderimi başarılı oldu; fiziksel telefonda görünme testi henüz tamamlanmadı. Deneysel film penceresi tüm katalog desteği anlamına gelmez; iki gerçek telefonda site/YouTube tam ekran ve eşzamanlı ses doğrulaması ayrıca gerekir.

ADSE'nin ayrı Supabase projesi `kyohigqvchetmnijjpuh` hazırlanmış, özel oda şeması ve cihaz bazlı çevrimiçi güncellemesi uygulanmıştır. Proje, **Kestrim adlı organizasyonun içinde ayrı bir veritabanıdır**; Kestrim uygulamasının tabloları veya kayıtları kullanılmaz.

**E-postasız cihaz girişi açıktır**. İlk kişi kendi adını ve sevgilisinin adını yazarak özel alanı oluşturur; diğer kişi özel davetle aynı alana gelir. Telefonlar kendi oturumunu hatırlar. İsteğe bağlı tek kullanımlık giriş anahtarı, telefon değiştirirken aynı profili taşır. [Yayın ve hesap kılavuzu](docs/YAYIN.md).

## Uygulamada neler var?

| Alan        | Kullanım                                                                                              |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Biz         | Birlikte geçen gün, hikâyenizin tarihleri, karşılıklı çevrimiçi/son görülme, ruh hali ve küçük notlar |
| İzle        | Ortak film listesi, kişisel puanlar, eşitlenen YouTube/video ve sesli sohbet odası |
| Kumbara     | Aylık birikim, kişi katkıları, geçmiş aylar ve ortak hayaller                                         |
| Yarış       | Meydan okumalar, refleks oyunu, çift quizi ve görev çarkı                                             |
| Keşfet      | Aktiviteler, gezilecek yerler, yemekler, özel günler ve notlar                                        |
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

**Keşfet → Müziklerimiz** bölümüne sevdiğiniz şarkıları ekleyin. Şarkı adı zorunludur; sanatçı, HTTPS dinleme bağlantısı ve size özel not isteğe bağlıdır. İki kişi aynı listeyi görür, düzenleyebilir veya şarkıyı kaldırabilir. **Dinle**, kaydettiğiniz bağlantıyı açar; şarkı dosyası indirilmez ve otomatik oynatma yapılmaz. Yeni dünyalar boş başlar. Kayıtlar mevcut özel dünya eşitlemesi ve çevrimdışı saklama akışını kullanır; eski web sürümlerinin yedek/eşitleme biçimi korunur. Yeni arayüzde şarkılar aşk notlarından ayrı gösterilir.

## Birlikte izleme ve sesli sohbet

**İzle → İzleme odasına gir** üzerinden ikiniz de odayı açın. YouTube veya doğrudan HTTPS MP4/WebM/OGG bağlantısını odaya getirin. Videoyu odaya getiren kişi yöneticidir; yalnızca o başlatabilir, duraklatabilir, zaman ve hız değiştirebilir. Diğer telefon yöneticinin oynatmasını takip eder; kendi değişikliği ortak yayını değiştirmez. **Tam ekran ve ses seviyesi her telefonda bağımsızdır**; bir kişinin tam ekran açması diğer telefonun görünümünü değiştirmez. Aynı Wi-Fi gerekmez; her telefon videoyu kendi internetinden oynatır. Bir film kartının notundaki bağlantı **Birlikte izle** ile forma taşınabilir.

İzleme odasındaki **Birlikte izlemeye davet et** yalnızca ortak dünyanızdaki diğer kişiye davet gönderir. ADSE açıkken **Katıl / Şimdi değil** seçimi görünür; bildirim listesinden veya Android bildiriminden de davete dönülebilir. **Katıl**, daveti sunucuda doğrulayıp mevcut odayı açar; videoyu veya mikrofonu kendiliğinden başlatmaz. Davet 10 dakika geçerlidir. Telefon bildirimi için mevcut bildirim izni ve sunucu bağlantısı gerekir. Yeni davet göndermeden önce 30 saniye beklenir.

Android 2.7, `www.hdfilmcehennemi.nl/<film>/` sayfaları için deneysel **Film penceresini aç** seçeneği ekler. İkiniz de bu düğmeye ve ardından sitenin kendi **Oynat** düğmesine dokunmalısınız; uzaktaki komut diğer telefonda pencere açmaz veya ilk oynatmayı başlatmaz. Sitenin desteklenen HTML5 oynatıcısı bulunursa kontroller ortak ilerler; başka oynatıcılar ve tüm katalog için garanti verilmez. Tarayıcı/PWA ve eski APK bu özelliği içermez. Site penceresi ADSE ile aynı Activity içinde açılır; sesli görüşme akışı korunur, fakat gerçek iki telefonda eşzamanlı film/ses testi henüz yapılmadı. Yöneticinin pencereyi kapatması ortak filmi duraklatır; izleyenin kapatması diğer telefonu etkilemez; Tam ekrandan Geri ile çıkmak yalnız o telefonun görünümünü değiştirir. Diğer film sitelerinin kapalı oynatıcıları otomatik eşitlenmez.

Android 2.9’da desteklenen film ilk kez gerçekten oynadığında aynı izole oynatıcı ADSE izleme odasındaki 16:9 alana yerleşir. Film hazırlık başlığı ADSE’nin Manrope yazısı, renkleri, açık/koyu teması ve squircle kapatma düğmesini kullanır. Yönetici kontrolleri, süre, yerel ses ve sesli görüşme alanı uygulamada kalır. Tam ekran aynı görünümü yerinde büyütür. Bu yeni görünüm için 2.9 Android paketi gerekir; eski paket ayrı film penceresi akışını kullanır.

Android 2.10 sinema görünümünü ekler: tam ekranda kesintisiz oynatırken kontroller üç saniye sonra gizlenir, dokununca geri gelir; duraklatırken ve kontrolleri kullanırken görünür kalır. Yönetici ±10 saniye ve 0.75×–2× hız seçenekleriyle ortak yayını kontrol eder. YouTube resmi oynatıcısı korunur, ADSE kontrol şeridi onun dışında kalır. Ses, tam ekran ve **İzlerken ADSE bildirimlerini gizle** seçimi her telefona özeldir. Bu geçici sessizlik gelen kutusunu silmez; izleme kapatılınca normal uyarılar geri gelir. Android uygulaması arka plandayken bildirim teslimi normaldir.

Android 2.11, desteklenen film oynatıcısının dışındaki site menülerinin küçük video görünümüne karışmasını düzeltir. Küçük ekran ve tam ekran aynı kontrol sırasını kullanır: üstte **adse.**, TV ve tam ekran; ortada ±10 ve oynatma; altta zaman çizgisi ile eşit aralıklı ses, hız, eşitleme ve bildirim düğmeleri. Simgeler yuvarlak hatlıdır. Hız ve ses standart açılır menü yerine ADSE’nin koyu squircle panellerinde açılır. Yönetici ve izleyici eşitleme isteyebilir; oynatma, zaman ve hız yetkisi yöneticide kalır.

Android **2.12.0** desteklenen film oynatıcısında **Filmi TV’ye gönder** seçeneğini ekler. Filmi telefonda açıp bir kez Oynat’a dokunduktan sonra oynatıcının TV simgesinden aynı Wi-Fi’deki Google Cast / Android TV cihazını seçin. TV videoyu yükleyene kadar telefon oynatımı korunur. TV yüklemesi ve telefondaki geçiş onaylandıktan sonra TV bu telefonun oynatma hedefi olur; yönetici kimliği değişmez. Ortak başlatma, duraklatma, hız ve zaman takip edilir; TV’nin gerçek konumu ölçülerek kayma düzeltilir. Ses ve TV seçimi diğer telefondan bağımsızdır. Oynatıcıdaki **adse.** noktasının rengi ana başlıkla eşleşir.

TV’nin videoya doğrudan erişebilmesi ve biçimini desteklemesi gerekir. Korumalı veya geçici blob kaynakları aktarılmaz; desteklenmeyen kaynak veya bağlantı hatası açıklanır. Kaynak adresi ortak kayıtlara/bildirimlere eklenmez, oturum çerezi ya da şifre TV’ye kopyalanmaz. İzlerken ADSE açık kalmalıdır; odadan çıkınca veya uygulama arka plana geçince bu TV aktarımı kapanır. Bu entegrasyon Android film penceresi içindir; YouTube ve tarayıcıdaki oynatıcı için yeni bir Cast oturumu sağlamaz. Fiziksel TV ve iki telefonla son doğrulama ayrıca gerekir. [Google Cast rehberi](https://developers.google.com/cast/docs/android_sender/integrate).

Android **2.12.1**, tam ekrandaki simgeleri düğmelerin merkezine alır ve **adse.** yazısını küçük oynatıcıdaki 16sp Manrope800 boyutuna eşler. Yatay görünümün yardımcı düğmeleri ortada daha dar bir sıraya yerleşir; saatler `1:59:57`, hızlar `1×` biçimindedir. Hız menüsünde seçili seçenek pembe renkle gösterilir; tik bulunmaz. Tam ekranda boş alana kısa dokunuş kontrolleri gösterir veya gizler; duraklatılmış videoda da çalışır. Düğme, menü, sürükleme ve erişilebilirlik odağı sırasında kontroller korunur.

Android **2.12.2**, tam ekran ile küçük oynatıcıyı aynı 11 ikon çizimine bağlar. Ses, Hız, Eşitle ve Gizli düğmelerinde 22 birim simge, 3 birim aralık ve ortalanmış yazı kullanılır; tam ekranın saydam arka planı ve yerleşimi korunur. YouTube bağlantıları ADSE’nin ek oynatma/hız/ses paneli olmadan resmi YouTube oynatıcısında açılır. Ortak izleme takibi ve yönetici yetkisi devam eder; gerektiğinde ilk yerel oynatmayı etkinleştirme ve izleyiciye ait tam ekran düğmesi bulunur.

Diğer oynatıcılardaki **TV’ye ekranı yansıt** seçeneği Google Home veya telefonun yansıtma ayarlarını açar. Önce yansıtmayı başlatıp ADSE’ye dönün; başka uygulamaya geçiş mevcut film ve sesli görüşmeyi kapatır. [Google ekran yansıtma rehberi](https://support.google.com/chromecast/answer/6059461). Yeni native kontroller için Android 2.12.2 paketini mevcut kurulumun üzerine güncelleyin.

Android 2.8, aynı film sayfasının yeniden yüklenmesini korur; HTTP/ağ hatasında sayfayı kapatmak yerine hata ve Yeniden dene gösterir. Normal doğrulama çerçevesi yüklenebilir; erişim engelleri veya CAPTCHA aşılmaz. Birlikte başlat ve Duraklat aynı yüksekliktedir. Bildirim izni reddedilmişse Android ayarları açılabilir; yanıtsız kontroller açıklanır. Ayarlarda arayüz ile kurulu Android sürümü ayrı görünür.

Yönetici ayrılırsa izleyen beklemeye geçer; kontrol kendiliğinden devredilmez. Yönetici yokken açıkça yeni bir video seçmek yeni oturum açar. Yeni yönetim davranışı için iki telefonda da 2.8.1 veya daha yeni arayüz kullanılmalıdır. Android 2.8 için yeni APK gerekmez. İlk açılışta izleyen telefonun oynatmayı bir kez etkinleştirmesi gerekebilir.

**Sesli ara** karşı tarafa kabul/ret seçimi gösterir; mikrofon yalnız arama/kabul işleminden sonra istenir. Mikrofon kapatılabilir ve görüşme bitirilebilir. Odadan çıkma, başka sekmeye geçme veya uygulamayı arka plana alma ses oturumunu ve mikrofonu kapatır. Android 2.1.0 mikrofon izni ve iletişim sesi yönlendirmesi desteği içerir; kamera izni yoktur.

WebRTC ile doğrudan ses bağlantısı hazırlanmıştır. Farklı mobil ağlarda gereken ücretsiz Metered TURN hesabı ve canlı aktarıcı kurulumu **henüz tamamlanmamıştır**; sunucu kodu ve testleri hazırdır. [Ses aktarımı kurulumu](docs/VOICE-RELAY.md). Gerçek telefon mikrofonu ve farklı mobil ağlar arasında ses testi ayrıca gerekir.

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

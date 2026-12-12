# ADSE — Adil & Sevgi

ADSE 1.3.0; ortak film listesi, aylık birikim, küçük oyunlar, keşif planları ve şiir defteri için telefona odaklanan bir uygulama. Yumuşak köşeler, Manrope yazı tipi, pastel renkler ve birbirine sarılan iki karakterden oluşan kendi ikonunu kullanır.

## Şu anki durum

[GitHub deposu](https://github.com/Makel196/adse), Pages iş akışı ve iki public Supabase yayın ayarı hazırdır. Canlı Pages yayını henüz doğrulanmamıştır; hedef adres [makel196.github.io/adse](https://makel196.github.io/adse/) olacaktır.

ADSE'nin ayrı Supabase projesi `kyohigqvchetmnijjpuh` hazırlanmış, özel oda şeması ve cihaz bazlı çevrimiçi güncellemesi uygulanmıştır. Proje, **Kestrim adlı organizasyonun içinde ayrı bir veritabanıdır**; Kestrim uygulamasının tabloları veya kayıtları kullanılmaz.

İkinizin doğrudan hesap açabilmesi için kullanıcı tercihiyle **e-posta doğrulaması kapatılmıştır**. E-posta/şifre girişi açık, anonim giriş kapalıdır. Kayıt olmak için doğrulama e-postası veya SMTP kurulumu gerekmez; ortak alana katılım özel davetle yapılır. [Yayın ve hesap kılavuzu](docs/YAYIN.md).

## Uygulamada neler var?

| Alan        | Kullanım                                                                                              |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| Biz         | Birlikte geçen gün, hikâyenizin tarihleri, karşılıklı çevrimiçi/son görülme, ruh hali ve küçük notlar |
| İzle        | Film/dizi/anime listesi, izleme durumu ve iki kişiye ayrı yıldız puanı                                |
| Kumbara     | Aylık birikim, kişi katkıları, geçmiş aylar ve ortak hayaller                                         |
| Yarış       | Meydan okumalar, refleks oyunu, çift quizi ve görev çarkı                                             |
| Keşfet      | Aktiviteler, gezilecek yerler, yemekler, özel günler ve notlar                                        |
| Şiir köşesi | Başlık, dizeler ve isteğe bağlı şair adıyla ortak şiir defteri                                        |
| Sesler      | Minik Kalpler ve Ay Işığı temaları; ses açma/kapatma, seviye ve dinleme örnekleri                     |

İlk görme **11.10.2025**, ilk konuşma **14.10.2025**, sevgili olma **25.10.2025** olarak kayıtlıdır. Doğum günleri Adil için **21 Şubat**, Sevgi için **28 Kasım**; doğum yılı gösterilmez. Tarih düzeltmesi eski kurulumlara bir kez uygulanır, diğer kayıtlar korunur.

## İki telefondan birlikte kullanım

Yayın yapılandırılmış uygulama kendi e-posta/şifre hesabınızla giriş ister. İlk kişi Adil veya Sevgi profilini seçip ortak alanı oluşturur. Diğer kişi kendi hesabıyla **bir kez kullanılabilen davet bağlantısını** kabul eder; diğer profil sunucu tarafından atanır. Bağlandıktan sonra hesaplar birbirinin profiline geçemez. Bağlantı seçenekleri **Ayarlar → Ortak alanımız** içindedir; GitHub token veya eski anonim oda kurulumu gerekmez.

Ortak kayıtlar üyelikle korunan Supabase alanında tutulur. Yazım sırasında belge sürümü kontrol edilir; başka cihaz önce yazdıysa yeniden okunup birleştirilir. Aynı kayıttaki eşzamanlı alan değişiklikleri hâlâ zaman damgasıyla çözülür; alan bazında tam birleştirme garantisi verilmez.

Çevrimiçi bilgisi uygulamadaki görünür etkinliği gösterir. Her cihaz ayrı yaşam sinyali verir; bir cihazın kapanması diğer açık cihazın durumunu kapatmaz. Bağlantı aniden kesilirse durumun geçersiz olması en fazla 45 saniye sürer. Bağlantı doğrulanmadan çevrimiçi gösterilmez.

## Telefona kurma ve güncelleme

Canlı HTTPS yayını hazır olduğunda Android'de Chrome menüsünden **Yükle / Ana ekrana ekle**, iPhone'da Safari **Paylaş → Ana Ekrana Ekle** kullanılır. APK veya mağaza paketi gerekmez; proje PWA olarak hazırlanmıştır.

Sonraki değişiklikler için [ADSE-Guncelle-Yayinla.cmd](ADSE-Guncelle-Yayinla.cmd) dosyasını çalıştırın. Kontrollerden sonra GitHub'a gönderilir ve Pages dağıtımı başlar. Telefon uygulaması yeni sürümü algıladığında güncelleme bildirimi gösterir; yeniden kurulum gerekmez. Güncelleme yalnızca ADSE önbelleğini temizler; Kestrim ve diğer uygulamaların önbellekleri korunur. [Adım adım yayın ve güncelleme](docs/YAYIN.md).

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

[Doğrulama kaydı](docs/DOGRULAMA.md): birim/derleme testleri ve geri alınan canlı SQL izin kontrolleri geçti. Fiziksel iPhone/Android ve iki gerçek uygulama hesabıyla WebSocket uçtan uca testi henüz yapılmadı.

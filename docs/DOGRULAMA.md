# 12 Aralık 2026 doğrulaması

ADSE 1.3.0 için tür kontrolü, **50 birim testi**, **4 yayın yapılandırma testi** ve üretim derlemesi başarılıdır. Testler kayıt birleştirme, tarih düzeltmesi, yavaş ağ yanıtları, hesap/oda bazlı kayıtlar, geçersiz yedekler, para biçimlendirme, şiir saklama, sesler ve ADSE önbellek ayrımını kapsar.

## Arayüz ve yerel akışlar

Chromium ile 320, 360, 390 ve 430 px genişliklerde kontrol yapıldı. Ana ekran ve özellik ekranlarında yatay taşma veya JavaScript çalışma hatası görülmedi. Film ekleme/puanlama, birikim, yarışma, yer/yemek/not ekleme ve yeniden açılışta kayıtların korunması denendi. 123,45 TL katkı değişmeden saklandı.

Tarihler: ilk görme 11.10.2025, ilk konuşma 14.10.2025, sevgili olma 25.10.2025. Adil'in doğum günü 21 Şubat, Sevgi'nin 28 Kasım; doğum yılı gösterilmez. Eski örnek tarih bir kez düzeltilir ve diğer kayıtlar korunur.

Şiir köşesi başlık, dizeler ve isteğe bağlı şair alanını mevcut ortak notlar içinde saklar. Başlangıçtaki dört dize açıkça **ADSE’den küçük bir şiir** olarak etiketlidir. **Minik Kalpler** ve **Ay Işığı** ses temaları, açma/kapatma, seviye ve dinleme örnekleri bulunur. Ses motoru görünür kullanıcı etkileşimini bekler; cihazın sistem sesini değiştirmez.

1366 × 768 masaüstünde dört cihaz önizlemesi pencereye sığdı. Kısayol, sunucu tekrar kullanımı, otomatik yenileme ve yayın/önizleme çıktılarının ayrılması kontrol edildi. Service worker ve elle güncelleme testleri yalnızca `adse-cache-` kayıtlarını temizledi; Kestrim ve diğer cache'ler korundu. Yerel ekran görüntüleri `artifacts/` içindedir ve Git'e dahil edilmez.

## Canlı Supabase kontrolleri

ADSE projesi `kyohigqvchetmnijjpuh` üzerinde ilk şema ve cihaz bazlı çevrimiçi migration'ı uygulandı. Bu, Kestrim organizasyonu içindeki ayrı ADSE projesidir.

Gerçek veritabanında geçici fikstürlerle yapılan işlemsel kontrol; oda üyeliği, oda dışı erişimin reddi, davetin diğer profili ataması, iki kişi sınırı, tek kullanımlık davet ve çakışan belge sürümünün reddini doğruladı. Aynı hesapta iki cihazın yaşam sinyali ve cihaz kapanışı senaryosu da geçti. İşlem sonunda **rollback** yapıldı; test kullanıcıları ve oda verileri kalıcı bırakılmadı.

Anonim REST istekleri `adse_rooms` ve `adse_members` için HTTP 401 / `42501` ile reddedildi. SQL'deki Realtime izin yardımcısı kontrol edildi; bu sonuç gerçek bir WebSocket istemcisinin bağlandığını kanıtlamaz.

## Yayın ve kalan doğrulamalar

GitHub [Makel196/adse](https://github.com/Makel196/adse) deposu, `origin`, Pages workflow kaynağı ve public yayın değişkenleri hazırdır. **Canlı Pages dağıtımı henüz doğrulanmamıştır.**

Kullanıcının açık tercihiyle e-posta doğrulaması kapatılmış ve kayıtlı ayar doğrulanmıştır. E-posta/şifre girişi açık, anonim giriş kapalıdır. Site URL ve izinli yönlendirme **https://makel196.github.io/adse/** olarak kaydedilmiştir. Kayıt için SMTP adımı gerekmez. Parola sıfırlama arayüzü henüz yoktur.

Fiziksel iPhone/Android testi ve iki gerçek uygulama hesabıyla WebSocket/ortak veri uçtan uca testi henüz yapılmadı. Mevcut kanıtlar canlı SQL izin kontrolleri, yerel tarayıcı akışları ve otomatik testlerdir. Kilitli telefon bildirimi, mağaza paketi veya APK bu sürümde doğrulanmış özellik değildir.

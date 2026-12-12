# ADSE önizlemesi

Masaüstündeki **ADSE - Adil ve Sevgi** kısayolunu veya proje içindeki [ADSE-Baslat.cmd](../ADSE-Baslat.cmd) dosyasını açın. İlk kullanımda eksik paketler kurulur ve uygulama ikonuyla masaüstü kısayolu hazırlanır. Sonraki açılışlar bu projeye ait çalışan sunucuyu kullanır; masaüstü kısayolu konsol penceresi açmaz. Önceki `ADSE-Telefon-Onizleme.cmd` bu projeye aitse yeni kısayolla değiştirilir.

Önizleme panelinde **390 × 844**, **360 × 800**, **430 × 932** ve **320 × 568** ölçüleri seçilebilir. Telefonun ekran oranı korunur ve cihaz pencereye sığacak kadar küçültülür. Bu bir tarayıcı önizlemesidir; fiziksel iOS/Android cihazını taklit etmez. Yenile düğmesi kayıtları silmez. Kod ve görsel değişiklikleri otomatik görünür.

**Telefonumda aç** bölümündeki adres bilgisayarla aynı Wi-Fi ağındaki telefonda açılabilir. Bilgisayarın açık ve ADSE sunucusunun çalışıyor olması gerekir. Windows Güvenlik Duvarı bağlantıyı engellerse özel ağda Node.js erişimine izin verin. Bu HTTP bağlantısı yerel deneme içindir; kalıcı yayın ve PWA kurulumu için HTTPS yayın adresini kullanın.

Her tarayıcı ve adres kendi yerel kaydını tutar. Eski `5174` adresindeki kayıtlar yeni `5175` adresine kendiliğinden taşınmaz. Eski adreste **Ayarlar → Yedekle & taşı** ile yedeği hazırlayıp yeni adreste içe aktarın. İki telefonun ortak verisi için **Ayarlar → Ortak alanımız → İlk bağlantıyı kur** yolundaki bağlantıyı ayrıca kurmak gerekir; sınırlar ve Gist bağlantısının erişim bilgileri için [README](../README.md#iki-telefondan-birlikte-kullanım) açıklamasını okuyun.

`frontend` klasöründe `npm run dev` geliştirme sunucusunu, `npm run preview -- --no-open` tarayıcı açmadan önizlemeyi başlatır. Yeni bir sunucu terminalden başlatılmışsa **Ctrl+C** ile durdurulur; zaten çalışan arka plan sunucusu bulunmuşsa komut onun adresini yazıp kapanır. Başlatıcı uygun portu 5174–5184 aralığından seçer; geliştirme sunucusu 5173'ü de kullanabilir. Başka uygulamalar kapatılmaz.

Arka plan önizleme günlüğü `frontend/node_modules/.cache/adse-preview/server.log` dosyasındadır. Yayın derlemesi `frontend/dist`, yerel önizleme derlemesi `frontend/node_modules/.cache/adse-preview/dist` içindedir. Böylece yayın kontrolü yapılırken önizleme kesilmez.

Bu çalışma kapsamında GitHub Pages yayını yapılmadı. Domain gerektirmeyen yayın adımları [README](../README.md#domain-almadan-yayınlama) içindedir.

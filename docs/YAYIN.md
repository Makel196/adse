# ADSE'yi yayınlama, telefona kurma ve güncelleme

Uygulama telefona eklenebilen bir PWA'dır. Domain satın almak gerekmez. Telefonlara kurulacak adres, GitHub Pages'in HTTPS yayın adresidir; bilgisayarın `127.0.0.1` önizleme adresi değildir.

## Hazırlanan bağlantılar

- GitHub deposu: [Makel196/adse](https://github.com/Makel196/adse). Yerel `origin` bu depoya bağlıdır; depo herkese açıktır.
- Pages kaynağı GitHub Actions olarak seçilmiş ve yayın değişkenleri eklenmiştir. Canlı Pages dağıtımı henüz doğrulanmamıştır.
- Hedef telefon adresi: [https://makel196.github.io/adse/](https://makel196.github.io/adse/).
- Supabase ADSE proje adresi: [https://kyohigqvchetmnijjpuh.supabase.co](https://kyohigqvchetmnijjpuh.supabase.co). Bu bir uygulama giriş sayfası değildir.

Supabase organizasyonunun adının Kestrim olması, uygulamaların aynı veritabanını kullandığı anlamına gelmez. ADSE için ayrı proje oluşturulmuş, oda şeması ve cihaz bazlı çevrimiçi migration'ı bu projeye uygulanmıştır. Kestrim uygulamasının projesi değiştirilmez.

## Hesap açma ayarı

Kullanıcının açık tercihiyle **Confirm email kapatılmış ve kaydedilmiştir**. E-posta/şifre girişi açık, anonim giriş kapalıdır. Sen ve Sevgi kendi e-posta adresiniz ve şifrenizle kayıt olup doğrudan giriş yapabilirsiniz; doğrulama e-postası veya özel SMTP kurulumu bu kayıt akışı için gerekmez.

Ortak alan özel davetle iki kişiyle sınırlıdır. İlk kişi oluştururken profilini seçer; daveti kabul eden kişinin diğer profili sunucu tarafından atanır. Şifreler repository'ye veya proje dosyalarına eklenmez.

Authentication → URL Configuration içinde Site URL ve izinli Redirect URL, **https://makel196.github.io/adse/** olarak kaydedilmiştir. Yerel deneme adresleri gerekiyorsa ayrıca izinli olmalıdır. Bu sürümde parola sıfırlama arayüzü yoktur; e-posta ile sıfırlama daha sonra eklenirse uygun SMTP kurulumu da gerekir. [Supabase SMTP açıklaması](https://supabase.com/docs/guides/auth/auth-smtp).

## Yayının tamamlanması

1. `main` dalına değişiklikleri gönderin. Alternatif olarak [Actions](https://github.com/Makel196/adse/actions) altında **ADSE yayinla → Run workflow** seçin.
2. İş akışı paket kurulumu, tür kontrolü, birim testleri, yayın yapılandırma testleri ve derlemeyi çalıştırır. Ardından Pages dağıtımı yapılır.
3. Actions sayfasında dağıtım adımının başarılı olduğunu ve **Settings → Pages** altında adresin hazır olduğunu kontrol edin. Git gönderimi tek başına yayın tamamlandı anlamına gelmez.
4. HTTPS adresini iki telefonda açın. Önce biriniz hesap oluşturup giriş yapsın ve ortak alanı oluştursun. **Ayarlar → Ortak alanımız** içinden daveti paylaşsın. Diğeriniz kendi hesabıyla daveti kabul etsin.

Davet tek kullanımlıktır, 7 gün geçerlidir ve diğer profili sunucu atar. Uygulama GitHub erişim anahtarı istemez. Ortak listeler, birikim ve notlar oda üyeliğiyle korunur; anonim istekler bu tablolara erişemez.

## Telefona ekleme

- **Android:** HTTPS adresini Chrome'da açın; menüden **Yükle / Ana ekrana ekle** seçin.
- **iPhone:** HTTPS adresini Safari'de açın; **Paylaş → Ana Ekrana Ekle** seçin ve varsa **Web Uygulaması Olarak Aç** açık kalsın.

Karşılıklı çevrimiçi/son görülme uygulamadaki etkinliği gösterir. Ani ağ kesilmesinde durum en fazla 45 saniyede eskir. Kilitli telefona bildirim gönderme bu sürümün parçası değildir.

## Sonraki güncellemeler

[ADSE-Guncelle-Yayinla.cmd](../ADSE-Guncelle-Yayinla.cmd) dosyasını çift tıklayın. `main` ve GitHub `origin` kontrol edilir; testler ve derleme çalışır. Dosya listesi ve değişiklik özeti görünür. Kısa açıklama yazabilir veya boş bırakabilirsiniz. Başarılı commit ardından normal push yapılır. Hata varsa işlem durur; zorla push yapılmaz. Yeni dosya değişikliği yoksa mevcut `main` gönderilir.

Telefon uygulaması açılışta, öne gelince ve açıkken üç dakikada bir sürüm denetler. Yeni sürüm bildirimi geldiğinde **Güncelle** seçilir. Aynı yayın adresi ve hesap kullanıldığı sürece yeniden kurulum gerekmez. Güncelleme yerel kayıtları silmez ve yalnızca ADSE önbelleğini temizler; Kestrim veya diğer uygulamaların cache'lerine dokunmaz.

Cihaz veya adres değiştirmeden önce **Ayarlar → Yedekle & taşı** ile yedek alın. Yedekler kişisel veri içerir. Aynı kaydın aynı anda düzenlenmesi zaman damgasıyla çözülür; ortak belge sürüm kontrolü bu alanları ayrı ayrı birleştirme garantisi vermez.

## Yayın yapılandırması

GitHub **Settings → Secrets and variables → Actions → Variables** altında şu iki public değer bulunur:

| Ad                              | Değer                                |
| ------------------------------- | ------------------------------------ |
| `ADSE_SUPABASE_URL`             | ADSE projesinin HTTPS adresi         |
| `ADSE_SUPABASE_PUBLISHABLE_KEY` | Projenin `sb_publishable_…` anahtarı |

Anahtarın gerçek değeri bu kılavuza yazılmaz. Gizli/`service_role` anahtarı veya veritabanı parolası tarayıcıya konmaz. Yayın bu iki ayar eksikse durur. Yerelde `frontend/.env.example` dosyasını `.env.local` olarak kopyalayıp aynı iki public değeri doldurabilirsiniz; ortam değişkenleri dosyadan önceliklidir. Sunucu yapılandırması değişince önizlemeyi yeniden başlatın.

Yalnızca yerel doğrulama; commit, index veya push yapmaz:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/Publish-ADSE.ps1 -ValidateOnly
```

Kaynaklar: [GitHub Pages workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), [Supabase anahtar türleri](https://supabase.com/docs/guides/getting-started/api-keys), [Android kurulum](https://support.google.com/chrome/answer/9658361?hl=tr&co=GENIE.Platform%3DAndroid), [iPhone kurulum](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios).

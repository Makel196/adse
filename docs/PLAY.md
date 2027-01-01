# Google Play sürümü

Hazırlama: `scripts/Build-Android.ps1 -Distribution play`. Yüklenecek dosya `android-app/artifacts/ADSE-Play-<sürüm>.aab`; `.apk` yalnız deneme içindir. Komut hiçbir yere yükleme yapmaz.

## İki sürümün farkı

| | Doğrudan (APK) | Google Play |
|---|---|---|
| YouTube'u birlikte izleme | Var | Var, YouTube'un kendi oynatıcısında |
| Doğrudan video bağlantısı (.mp4, .webm, .m3u8) | Var | Var, ADSE oynatıcısında |
| Film sitesini uygulama içinde açma | Var | Yok; kod pakete girmez |
| APK indirip kurma | Var | Yok; güncelleme Play'den gelir |
| Adımları Health Connect'ten okuma | Var | Yok; kod ve izin pakete girmez, adımlar elle yazılır |

Ayrım `android-app/app/src/direct` ve `android-app/app/src/play` klasörlerindedir. `scripts/Check-PlayPackage.mjs` her Play derlemesinde yasaklı parçaları arar ve bulursa derlemeyi durdurur.

İki kişiden biri Play, diğeri doğrudan sürümdeyse YouTube ve doğrudan videolar birlikte izlenir. Doğrudan sürümden açılan film sitesi Play sürümünde açılmaz, nedeni ekranda yazar.

## Yüklemeden önce

1. Arayüz canlı sitede yayınlanmalı. Play paketi arayüzü siteden yükler; bu sürümün metinleri ve bağlantı denetimi yayına çıkmadan başvurulmaz.
2. `frontend/legal.json` içindeki yayıncı adı: **Lunapati** (dolduruldu). Satıcı beyanı "Tacir" olduğu için Play Console'da uygulamanın kullanım şartları bağlantısı da istenir: `sartlar.html`.
3. **İmza:** Play Console varsayılan olarak Google'ın ürettiği anahtarı seçer. İlk paketten önce Uygulama imzalama → Anahtarı değiştir ile mevcut ADSE imza anahtarı seçilmeli. Google yeni anahtar üretirse doğrudan sürümü kullananlar Play sürümünü üzerine kuramaz. Bu seçim ilk yayından önce yapılır.
4. Sürüm kodu her yüklemede artmalı.

## Play Console beyanları (taslak)

- **Uygulama erişimi:** Hesap, uygulama içinde rastgele kimlikle açılır. İnceleme ekibi ilk ekrandaki "Önce örnek dünyayı gez" düğmesiyle girer: uydurma kayıtlar bellekte durur, sunucuya ve telefona yazılmaz (`frontend/src/utils/demoWorld.ts`).
- **Hedef kitle:** 18 yaş ve üzeri. **Reklam:** yok.
- **Kullanıcı içeriği:** var; yalnız eşleşen iki kişi görür. Şartların kabulü, şikâyet ve engelleme uygulamada bulunur.
- **Sağlık:** Paket sağlık izni istemez ve sağlık verisi okumaz. Beyan formu yine doldurulur; elle yazılan adımların yarışı formda dürüstçe anlatılır. Otomatik okuma, Google desteğinden kişisel hesabın yeterli olduğu yanıtı gelmeden veya kuruluş hesabına geçmeden açılmaz.
- **Hesap silme:** uygulamada ve `hesap-sil.html` adresinde.
- **Veri güvenliği, toplanan:** ad, kullanıcı kimliği, (eski hesaplarda) e-posta, kullanıcının yazdığı içerik, elle yazılan adım sayısı, birikim tutarları, bildirim kimliği. Satılmaz, reklamda kullanılmaz, taşınırken şifrelenir, silinebilir.
- **Mikrofon:** sesli görüşme 2 Ocak 2027'de ekrandan kaldırıldı; izin pakette duruyor, kullanılmıyor.

Beyanlar form doldurulurken gizlilik politikasıyla bir kez daha karşılaştırılmalıdır.

## Dayanak

- [Cihaz ve ağın kötüye kullanımı](https://support.google.com/googleplay/android-developer/answer/9888379): Play dışından kendini güncelleme yasak.
- [Fikri mülkiyet](https://support.google.com/googleplay/android-developer/answer/9888072): telif ihlalini teşvik eden uygulama yasak.
- [YouTube oynatıcı kuralları](https://developers.google.com/youtube/terms/required-minimum-functionality): oynatıcının üstüne öğe konmaz.
- [Hedef API](https://support.google.com/googleplay/android-developer/answer/11926878): API 36; paket 36 hedefler.

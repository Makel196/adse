# ADSE bildirimleri

Bu dosya uygulama içi gelen kutusunu ve Android kapalıyken gerçek FCM bildirimlerini kuran geliştirici adımlarını açıklar. Kodun hazırlanması, Firebase hesabı/anahtarlarının tanımlandığı veya canlı SQL/Edge Function kurulumunun yapıldığı anlamına gelmez. Kurulum eksikse uygulama bunu açıkça gösterir; telefon arka planda WebView sorgulaması veya sürekli çalışan servis ile taklit bildirim üretmez.

13 Aralık 2026 kurulum durumu: Firebase `adse-913a9` Spark projesi/Android kaydı, sınırlı FCM servis hesabı ve Google’daki açık sertifika hazırdır. Migration, `push-dispatch`, `pg_net`, `pg_cron` ve tek yeniden deneme işi canlıdır. Kullanıcı iki özel Supabase değerini kaydetti; `scripts/Configure-ADSEPush.ps1` sunucu webhook’unu yapılandırdı ve Google OAuth/gönderim yetkisi kontrolünden geçti. İlk yapılandırma çağrısında gönderilen iş sayısı 0’dı; sonraki 2.8.1 sürüm yayını bir cihaz için başarılı FCM gönderimi döndürdü. Bu, telefonda bildirimin göründüğünün fiziksel doğrulaması değildir. Güncel Android APK her iki telefonda kurulmalı, bildirim izni ve uygulamadaki cihaz bağlantısı tamamlanmalıdır. Gerçek anahtarlar SQL Editor metnine, loglara, GitHub’a veya APK’ya yazılmaz.

## Kaynak ve kapsam

`202612120005_notifications.sql` mevcut `adse_write_state` imzasını ve ortak JSON belgesini değiştirmez. Başarılı, kimliği doğrulanmış bir üyenin `adse_states.payload` UPDATE işleminden sonra sunucu anlamlı alanları karşılaştırır. İlk INSERT ve migration kurulumu canlı uyarı oluşturmaz. Gelen kutusunun ilk doğrulanmış okunmasında, dünyadaki mevcut gerçek kayıtlar geçmiş olarak bir kez tamamlanır. Film, birikim/hedef, yarışma, soru/cevap, refleks, bonus, gezi, lezzet, aktivite, özel gün, not, şiir, müzik, isim, ruh hâli ve ilişki başlangıcı kapsanır. Yeni olayın yapanı istemcinin yazdığı `author` alanından değil `auth.uid()` üyeliğinden bulunur.

Kayıt sırası, sürüm ve değişiklik/oluşturma zaman damgaları olay sayılmaz. `watchedAt` ve `completedAt` gibi anlamlı tarihler korunur. Eksik kayıt silinmiş varsayılmaz; yeni tombstone, zaten silinmiş kayıt ve eski zaman damgalı tekrarlar sessizdir. İlişki başlangıcı ile ona bağlı özel gün tek olaydır. Soru/refleksin kazandırdığı bonus aynı olayda tutulur; bağımsız diğer bonuslar kaybolmaz. Aynı yazımda sekizden fazla değişiklik tek, sayısı sınırlı özet olur.

Ortak kayıt olayının gelen kutusu kaydı iki mevcut üyeye de görünür. Okunma durumu kullanıcıya özeldir. Eski kullanıcı cihaz anahtarıyla değiştirildiğinde yeni hesap yalnız kendi üyeliğinin izin verdiği dünya olaylarını okuyabilir. Olaylar ortak aşk notlarına veya başka JSON alanlarına yazılmaz.

2.9.1 izleme daveti yalnız diğer üyeye gider. `202612130006_watch_invites.sql` davet tablosu ile bildirim alıcısını ekler; gönderen/alıcı sunucu üyeliğinden türetilir. Davet 10 dakika geçerlidir, yeni davet için 30 saniye beklenir, aynı istek kimliği tekrar bildirim üretmez. Bildirime dokunmak kabul/ret seçimini açar; kabul RPC’si doğrulanınca izleme odasına gidilir. Kaynak URL yalnız özel davet RPC’sindedir; bildirim veya FCM verisine konmaz. Gelen kutusu geçmişi kabul/ret/süre dolmasından sonra korunur, push ise yalnız geçerli ve bekleyen davete gönderilir. Bu koşullar claim, resolve ve complete sırasında yeniden kontrol edilir. Mevcut özel Realtime kanalı yalnız gelen kutusunu yenileme işareti verir; 15 saniyelik görünür uygulama yoklaması yedektir.

Eski bir dünyada eksik koleksiyonların boş liste/harita ile tamamlanması ve sıfır zaman damgalı boş veya eski kişisel isim/ruh hâli metadata’sının ilk kez eklenmesi bildirim değildir. İlk gerçek isim/ruh hâli düzenlemesi pozitif düzenleme zamanı taşıdığında normal olay üretir.

Geçmiş tamamlama yalnız mevcut, silinmemiş ve gerçek tarih bilgisi bulunan kayıtları kapsar; ilk liste okumasında dünya bazlı kilit/işaret ile idempotent çalışır. `createdAt`, yoksa geçerli `updatedAt` kaynak zamanı kullanılır. Silinmiş/bilinmeyen geçmiş olaylar, boş varsayılanlar, eski örnek içerik ve geçmiş uygulama sürümleri uydurulmaz. Geçmiş satırları `historical=true`, iki üye için okunmuş olarak tutulur ve push kuyruğuna yazılmaz. Zaten canlı olayla kaydedilen aynı öğe ikinci kez eklenmez. Kendine ait kayıt zamanı olmayan ilişki/bonus toplamına yapay tarih verilmez; mevcut özel gün, soru ve refleks kayıtları kendi geçmişleriyle yer alır.

## Veritabanı kurulumu

Mevcut ADSE projesine önce `supabase/migrations/202612120005_notifications.sql`, ardından `supabase/migrations/202612130006_watch_invites.sql` dosyasını yönetici olarak uygulayın. Sıfırdan kurulumda `supabase/schema.sql` iki ek bölümü de içerir. Migration’lar mevcut dünyaları silmez ve geçmişten telefon bildirimi oluşturmaz. Canlı ADSE projesinde ikisi de uygulanmıştır.

Yeni tablolar:

- `adse_notifications`: dünyaya özel, sunucunun ürettiği kalıcı olaylar.
- `adse_notification_reads`: kullanıcıya özel okunma işaretleri.
- `adse_push_devices`: özel cihaz tokenları ve sunucu tarafından üretilen eşleşme kimlikleri.
- `adse_push_outbox` / `adse_push_deliveries`: kilitli iş kuyruğu, yeniden deneme ve cihaz bazlı teslim işaretleri.
- `adse_push_config` / `adse_release_builds`: yalnız sunucu/yönetici için webhook ve yayın bilgisi.
- `adse_notification_history_rooms`: dünya geçmişinin bir kez tamamlandığını gösteren özel işaret.

RLS açıktır; anonim erişim ve istemciden tablo yazımı verilmez. Bildirimler yalnız oda üyelerine, cihaz tokenları yalnız sahibine SELECT ile görünür. Gönderim/kuyruk/yayın RPC’leri yalnız service role içindir. `adse_notifications`, varsa `supabase_realtime` yayınına eklenir; uygulama oda filtresiyle INSERT olayını dinler ve doğrulanmış gelen kutusunu yeniler.

İstemci sözleşmesi (her çağrı önbellekteki **beklenen** `p_room` değerini de göndermelidir):

```text
adse_list_notifications(p_room uuid, p_limit integer default 100) -> JSON array
adse_mark_notifications_read(p_room uuid, p_ids uuid[]) -> void
adse_register_push_token(p_room uuid, p_token text, p_device uuid) -> {bindingId: UUID}
adse_unregister_push_token(p_room uuid, p_device uuid) -> void
```

Her RPC hem çağıranın üyeliğini hem mevcut dünyasının `p_room` ile aynı olduğunu doğrular. Eski dünya çağrısı yeni dünyanın verisi olarak kabul edilmez. Liste öğesi `{id,kind,category,action,title,body,actor,createdAt,read,version?,buildId?,targetTab?,entityId?,historical?}` biçimindedir; `kind` activity/release, `actor` adil/sevgi/null olabilir. Bu değerler kalıcı profil koltuklarıdır; ekranda dünyanın güncel isimleri kullanılır. En fazla 200 karakterli `entityId` ilgili gerçek kayda gitmek içindir. Liste en yeni 100 satırı, okundu yazımı en fazla 100 kimliği kapsar; daha büyük geçmişi dolaşmak için ileride sayfalama gerekir. Geçmiş tamamlama yeni/okunmamış sayacını veya telefon uyarısını artırmaz.

## Firebase ve Android

[Firebase Console](https://console.firebase.google.com/) içinde Spark planında bir proje oluşturup Android paketini `app.adse.couple` olarak kaydedin. `google-services.json` Android istemci yapılandırmasıdır; benzersiz ama gizli olmayan proje kimliklerini içerir. Ayrı **service account private key** dosyası ise sunucu sırrıdır; APK, GitHub, Pages, sohbet veya sürüm varlığı içine konmaz. Analytics, bu bildirim işlevinin gereği değildir.

FCM ücretsizdir; Spark için ödeme yöntemi gerekmez. Supabase Free Edge Function kotası bu kod yazılırken 500.000 çağrıdır. Firebase Cloud Functions/Blaze kullanılmaz; gönderim mevcut Supabase Edge ortamında çalışır. Büyüyen kullanımda geçerli kotaları ayrıca kontrol edin. [Firebase fiyatlandırma](https://firebase.google.com/pricing), [Supabase Edge fiyatlandırma](https://supabase.com/docs/guides/functions/pricing).

Native destekli yeni APK iki telefonda mevcut ADSE’nin üzerine kurulmalı ve en az bir kez açılmalıdır. Android 13+ bildirim izni her telefonda kullanıcı tarafından verilir. Sistem ses seviyesi, sessiz durumu, hoparlör seçimi veya pil/güvenlik ayarı zorla değiştirilmez. Google Play hizmetleri gerekir; Play Store’da yayımlamak gerekmez. Ayarlardan **Zorla durdur** yapılırsa Android uygulama tekrar açılana kadar FCM’yi engeller. [Android kurulumu/izin](https://firebase.google.com/docs/cloud-messaging/android/get-started), [FCM cihaz koşulları](https://firebase.google.com/docs/cloud-messaging/flutter/receive-messages).

Native kayıt başarılı olduktan sonra web katmanı dönen `bindingId` ile yalnız güvenilir sayfadan gelen dar bind mesajını gönderir. Kimlik aynı kullanıcı/dünya/cihazda sabittir, sahip veya dünya değiştiğinde yenilenir. Var olan cihaz kimliğinin başka hesap tarafından alınması aynı güncel FCM tokenının bilinmesini gerektirir; UUID tek başına yeterli değildir. Çıkış/dünya değişimi/bildirim kapatma sırasında native eşleşme ağ beklemeden silinir; sunucu kaydı uygun oturumla kaldırılır. Böylece çevrimdışı çıkışta dahi eski bildirim eşleşmesi görünür olmaz.

Gönderim **data-only** HTTP v1 biçimindedir: `data={type:'adse-new-changes',bindingId,eventId,title}`. Otomatik gösterilen FCM `notification` nesnesi kullanılmaz; bu nesne native çıkış filtresini atlayabilir. Native taraf yalnız özel depodaki aktif eşleşme kimliği aynıysa uyarı gösterir. Kullanıcı isteğiyle başlık, sunucunun güncel dünya profilinden çıkardığı kişi adı ve sabit işlem cümlesidir: örneğin “Adil yeni bir film ekledi”. Kontrol karakterli/aşırı uzun isimler nötr etikete düşer; başlık 160 karakterle sınırlıdır. Film adı, not/şiir içeriği, miktar, URL veya dünya kimliği kilit ekranına konmaz. Yayın duyurusu genel ADSE başlığı kullanır. FCM collapse anahtarı yoktur; farklı olaylar birbirinin üzerine yazılmaz. Bildirime dokunmak güvenli ADSE açılışı ve olay kimliği üzerinden uygulama içinde doğrulanan ilgili kayda gider; payload URL’si açılmaz.

## Edge Function ve özel webhook

Gerekli sunucu ortamı:

```text
SUPABASE_URL                    platformun proje URL’si
SUPABASE_SERVICE_ROLE_KEY       platformun yalnız sunucu anahtarı
FIREBASE_SERVICE_ACCOUNT_JSON  service account dosyasının JSON içeriği
ADSE_PUSH_WEBHOOK_SECRET        rastgele 32 bayttan 64 küçük hexadecimal karakter
```

Bu değerleri yalnız Supabase Edge Secrets veya Git dışındaki özel bir env dosyası üzerinden yükleyin. Özel anahtarları terminal çıktısına/loglara yazdırmayın. `supabase secrets set --env-file <özel-dosya>` kullanılabilir; gerçek dosya/sırlar depoya eklenmez. FCM için service account’a Firebase Cloud Messaging API Admin yetkisi ve etkin FCM HTTP v1 API gerekir. Anahtar değiştiğinde sunucu sırrını yenileyin. [FCM sunucu yetkilendirmesi](https://firebase.google.com/docs/cloud-messaging/send/v1-api).

Fonksiyon kendi güçlü başlığını her istekte zorunlu doğrular; tarayıcı Origin başlıklarını reddeder ve CORS izni vermez. Bir kullanıcı JWT’si veya public publishable key gönderim yetkisi değildir. `verify_jwt=false` yalnız bu zorunlu özel doğrulama ile kullanılır:

```text
supabase functions deploy push-dispatch --no-verify-jwt
```

Sunucu POST sözleşmesi:

```text
Header: x-adse-push-secret: <ADSE_PUSH_WEBHOOK_SECRET>
Content-Type: application/json
Body: {"action":"configure"}, {"action":"dispatch"} veya {"action":"release"}
```

Başlık eksik/yanlışsa hiçbir Google/Supabase gönderim çağrısı yapılmaz. İstemciden token, alıcı, başlık, gövde, sürüm veya URL kabul edilmez. OAuth erişim tokenı PKCS#8 anahtarla WebCrypto RS256 kullanılarak Google’ın sabit endpoint’i/scope’u için üretilir; kısa süre önbelleğe alınır. İstek/yanıt büyüklüğü, zaman aşımı ve iş/cihaz sayısı sınırlıdır; hatalarda provider içeriği veya sırlar dışarı yansıtılmaz.

## Kuyruk ve yeniden deneme

Database Extensions içinden `pg_net` ve `pg_cron` etkinleştirilmelidir. Her ikisini açmak ve aşağıdaki cron işini kurmak, kapalı uygulama tekrar tesliminin zorunlu kurulum adımıdır. Migration bunları kendiliğinden etkinleştirmez veya herkese açık, doğrulamasız bir webhook kurmaz. Özel Edge Secrets kaydından sonra güvenilir yerel yayın aracı, aynı gizli başlıkla yalnız `{"action":"configure"}` göndersin. Sunucu URL’yi doğruladığı `SUPABASE_URL` değerinden, sırrı kendi ortamından çıkarır ve kendi service anahtarıyla `adse_configure_push` çağırır; yalnız `{configured:true}` döndürür. Böylece gerçek webhook sırrını SQL Editor metnine yazmak gerekmez. İstekten URL/sır/ayar parametresi kabul edilmez. Yönetici tarafından `adse_configure_push(...,p_enabled=false)` gönderim tetiklemeyi kapatabilir; kalıcı gelen kutusu çalışmaya devam eder.

Yönetici olarak, kuyruk doluyken yeniden denemeyi tetikleyen sunucu cron işini kurun:

```sql
do $$
declare job integer;
begin
  for job in select jobid from cron.job
    where jobname='adse-push-retry' and username=current_user loop
    perform cron.unschedule(job);
  end loop;
  perform cron.schedule('adse-push-retry','* * * * *','select public.adse_kick_push();');
end $$;
```

Bu blok aynı yönetici rolüyle yeniden çalıştırıldığında eski aynı adlı işi kaldırıp tek iş oluşturur.

Bu, telefonda WebView/presence yoklaması değildir; kalıcı sunucu kuyruğunun tekrar zamanlayıcısıdır. Kuyruk boşsa HTTP çağrısı çıkarmaz. `pg_net` çağrısı yalnız transaction commit olursa gönderilir; webhook hatası ortak veri kaydını geri almaz. Kuyruk `FOR UPDATE SKIP LOCKED` ve iki dakikalık lease kullanır. Gönderimden hemen önce üyelik, aktif cihaz/eşleşme ve önceki teslim yeniden doğrulanır; iki mevcut üyeye de gider. Cihaz kurulmasından önceki işler geriye dönük push üretmez. Başarılı cihazlar tekrar denemede atlanır, geçici hata artan bekleme ile en fazla sekiz deneme alır, açık `UNREGISTERED` sonucu tokenı devre dışı bırakır. Token dönüşümü sırasında eski token hatası yeni tokenı kapatmaz. Handler veya lease yarıda kalırsa sonraki zamanlayıcı dener.

## Yeni sürüm bildirimi

Yayın başarıyla doğrulandıktan sonra güvenilir yayın akışı aynı özel uç noktaya `{"action":"release"}` gönderir. Sunucu yalnız sabit `https://makel196.github.io/adse/version.json` adresini okur. İstekten manifest/URL/başlık kabul etmez; manifestin serbest not metni bildirim gövdesine aktarılmaz. Yeni build bir kez kaydedilir, aynı/eski build tekrar duyurulmaz; her mevcut dünyaya bir sürüm olayı açılır. İlk migration veya uygulamayı açma bu eylemi kendiliğinden çağırmaz. Yayın webhook sırrı Pages/web bundle içine veya açık GitHub Actions dosyasına yazılmaz.

## Doğrulama

Normal birim kontrolleri:

```text
cd frontend
npm run test:push
```

Handler testleri gerçek WebCrypto ile sahte/geçici RSA anahtarında OAuth imzasını doğrular; tüm dış ağlar taklittir. Yetkisiz istekler, sabit hedefler, iki alıcı, eşleşme filtresi, üyelik kaldırma, hata gizliliği, süresi dolmuş token, yayın manifesti ve boyut/zaman sınırları kapsanır. SQL statik izin kontrolleri canlı PostgreSQL testi diye sunulmaz.

İsteğe bağlı izole PostgreSQL/WASM testi için resmi npm paketini uygulama bağımlılıklarına eklemeden geçici klasöre kurabilirsiniz:

```powershell
$fixture = Join-Path $env:TEMP 'adse-notifications-pglite'
npm install --prefix $fixture --no-save --ignore-scripts --no-audit --no-fund @electric-sql/pglite@0.6.3
$env:ADSE_PGLITE_MODULE = Join-Path $fixture 'node_modules\@electric-sql\pglite\dist\index.js'
cd frontend
npm run test:push
Remove-Item Env:\ADSE_PGLITE_MODULE
```

Bu seçenek migration’ı gerçek gömülü PostgreSQL’de, yalnız Supabase Auth kimlik fonksiyonları ve harici digest için fikstürlerle çalıştırır. CAS, no-op/sıra/tombstone, oyun bonusu/ilişki birleştirme, tüm veri türleri, iki üyenin bağımsız okunması, RLS, yanlış dünya, binding sahipliği, kuyruk lease/tekrar ve yayın tekrar koruması sınanır. Canlı Supabase JWT geçidi, pg_net ağı, Firebase teslimi ve fiziksel telefon izinleri bu yerel testin kapsamı değildir.

Canlı kurulum sonrası iki ayrı kullanıcı/dünya yetki testi ve iki fiziksel telefonda açık/arka plan/normal kapalı uygulama, çevrimdışı dönüş, çıkış sonrası eski bildirim ve yeni APK üzerine güncelleme doğrulanmalıdır. Firebase projesi/anahtarları tanımlanmadan kapalı uygulama teslimi tamamlandı diye işaretlenmez.

## İsteğe bağlı GitHub Actions yayını

Manuel `.github/workflows/deploy.yml` yolunu kullanıyorsanız, deponun **Settings → Secrets and variables → Actions → Repository secrets** bölümüne sunucuyla aynı `ADSE_PUSH_WEBHOOK_SECRET` sırrını ekleyin. Sırrı workflow dosyasına veya Pages değişkenlerine yazmayın. Başarılı Pages dağıtımından sonra iş akışı en fazla bir dakikalık beklemeyle sabit canlı manifestte kendi build kimliğini doğrular, ardından sabit `push-dispatch` adresine `release` ve `dispatch` isteklerini gönderir. Sır eksikse bu adım açıkça atlanır; web yayını korunur. Bildirim adımı hata verirse kurulum düzeltildikten sonra `deploy` işi yeniden çalıştırılabilir; aynı build tekrar sürüm olayı üretmez. Firebase/Edge/SQL ve sunucu tekrar zamanlayıcısı kurulumları bu yol için de gereklidir.

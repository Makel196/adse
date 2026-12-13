# ADSE sesli görüşme aktarıcısı

ADSE 2.15.0 yalnızca doğrudan WebRTC görüşmesi kullanır. İstemci ses aktarımı işlevini çağırmaz. STUN sunucuları bağlantının kurulmasına yardımcı olur. Doğrudan bağlantının engellendiği ağlarda görüşme kurulamayabilir. Ücretsiz TURN denemesi başlatılmadı, sunucu anahtarı eklenmedi ve işlev yayımlanmadı.

Aşağıdaki adımlar ileride bir aktarıcı etkinleştirilirse kullanılabilecek sunucu kodunu açıklar. Bunun için ayrıca istemcide `getRoomVoiceIceServers` işlevinin oda kimliğiyle `WatchVoiceSession` görüşmesine bağlanması gerekir.

## Gerekli sunucu ayarları

Değerleri Supabase Dashboard → Edge Functions → Secrets üzerinden ayarlayın. Anahtarları Git'e, istemci derlemesine, sohbete veya ekran görüntüsüne koymayın.

| Değişken | İçerik |
| --- | --- |
| `SUPABASE_URL` | Supabase'in sağladığı HTTPS proje adresi. |
| `SUPABASE_ANON_KEY` | Supabase'in sağladığı anon anahtarı veya publishable anahtar. Service-role/secret anahtar kabul edilmez. |
| `METERED_DOMAIN` | Metered Developers alanındaki tam `uygulama-adi.metered.live` alan adı; başında `https://`, sonunda yol veya port olmaz. |
| `METERED_TURN_API_KEY` | Önceden oluşturulmuş tek TURN credential için **Get credential → Show API Key** değeri. Developers sayfasındaki hesap genelindeki Secret key kullanılmaz. |
| `VOICE_ICE_ALLOW_LOCALHOST` | Yalnız geliştirme için isteğe bağlı `true`; normal yayında ayarlanmaz. |

Metered'da önce kullanıcı hesabını ve uygun ücretsiz TURN seçeneğini tamamlayın; ardından **TURN Server & SFU → Credentials → Create Credential** ile bir credential oluşturun. Yeni credential'ın ağa yayılması iki dakika sürebilir. Fonksiyon çağrı başına credential oluşturmaz; hazır olanı `GET https://<uygulama-adi>.metered.live/api/v1/turn/credentials?apiKey=…` üzerinden okur. [Metered başlangıç kılavuzu](https://www.metered.ca/docs/turn-server-service/quickstart/) ve [credential API açıklaması](https://www.metered.ca/docs/turn-rest-api/get-credential/).

## Dağıtım ve istemci çağrısı

Kaynaklar `supabase/functions/voice-ice/index.ts` ve `handler.ts` içindedir. Deno girişinde dış paket veya service-role istemcisi yoktur. Supabase CLI zaten bağlı ve yetkili olduğunda dağıtım komutu:

```powershell
supabase functions deploy voice-ice --project-ref kyohigqvchetmnijjpuh
```

Varsayılan `verify_jwt = true` kontrolünü açık tutun. Fonksiyon ayrıca kullanıcı Bearer oturumunu Supabase Auth `/auth/v1/user` üzerinden ve oda üyeliğini aynı kullanıcı yetkisiyle `adse_my_room` RPC'sinden doğrular. [Supabase kullanıcı fonksiyonlarının kimlik doğrulaması](https://supabase.com/docs/guides/functions/auth).

İstemci, mevcut cihaz oturumuyla `/functions/v1/voice-ice` adresine `POST` gönderir. Gövde boş veya `{}` olabilir. URL, proje, oda, anahtar ya da hedef alan adı istemci gövdesinden alınmaz. Başarılı yanıt:

```json
{ "iceServers": [], "relayConfigured": true }
```

Buradaki boş liste yalnız yanıt şeklini gösterir; gerçek başarılı yanıt doğrulanmış, en az bir TURN içeren dolu liste döndürür. `relayConfigured: true`, listenin alınmış ve doğrulanmış olduğunu gösterir; iki telefonda gerçek ses testi yerine geçmez. Yetkisiz oturum `401`, oda üyesi olmayan veya reddedilmiş tarayıcı kökeni `403`, geçersiz gövde `400`, hazırlanmamış ya da erişilemeyen relay `503` alır. Hazırlanmamış ayarın mesajı: **Sesli görüşme aktarıcısı henüz hazır değil.**

## Yetki, önbellek ve sınırlar

Tarayıcı CORS kökeni yalnız `https://makel196.github.io` olur. Geliştirme anahtarı açıksa `http://localhost` ve `http://127.0.0.1` yerel portlarla kabul edilir. Origin başlığı olmayan sunucu isteği de geçerli cihaz oturumu ve oda üyeliği gerektirir. OPTIONS ön kontrolü oturum istemez.

Her istekte kullanıcı ve oda tekrar doğrulanır. Sadece Metered'ın tüm ICE listesi Edge isolate belleğinde beş dakika saklanır; HTTP yanıtları `no-store` olur. Env değişince ilgili alan adı/anahtar eşleşmeyen önbellek kullanılmaz. Mevcut yapı önceden oluşturulmuş ortak bir TURN credential kullanır; kişiye veya odaya özel kısa ömürlü credential garantisi vermez. WebRTC bağlantısı için TURN kullanıcı adı ve parolası yetkili cihaza ulaşır; credential API anahtarı ve hesap genelindeki Secret key istemciye verilmez.

Giden istekler sabit HTTPS hedeflerine yapılır ve yönlendirme izlenmez. Süre sınırı istek başına beş saniyedir; gövde okuması da aynı sınıra dahildir. Uzak yanıt 64 KiB, ICE listesi 12 kayıt/24 URL ile sınırlıdır. Standart `.metered.ca` veya `.metered.live` relay adları, STUN/TURN şemaları, portlar ve yalnız `transport=udp|tcp` doğrulanır. Özel TURN alan adları bu sürümde kabul edilmez. Hatalar ve URL'ler günlüğe yazılmaz; API anahtarlarını veya oturum bilgisini yansıtan sağlayıcı yanıtları reddedilir.

## Yerel doğrulama

Proje kökünde, kurulu frontend araçlarıyla:

```powershell
& frontend/node_modules/.bin/tsx.cmd --test supabase/functions/voice-ice/handler.test.ts
& frontend/node_modules/.bin/tsc.cmd --noEmit --strict --target ES2022 --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --lib ES2022,DOM supabase/functions/voice-ice/handler.ts
```

Testler yalnız taklit Auth/RPC/Metered yanıtları kullanır; gerçek hesap, credential veya sunucu kaydı oluşturmaz. Canlı dağıtım, gerçek kota, iki farklı mobil ağ arasında TURN üzerinden iki yönlü ses ve izin reddi/yeniden bağlanma ayrıca doğrulanmalıdır.

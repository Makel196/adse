# ADSE — Adil & Sevgi Ortak Mobil Uygulaması

Adil & Sevgi için domain gerektirmeden GitHub Pages üzerinde ücretsiz çalışabilen, **Mobile-First PWA** çift uygulaması. Tasarım dili `D:\Kestrim` ile birebir uyumlu `figma-squircle` sürekli köşe radyusları, Manrope tipografisi, çentikli alt menü ve yumuşak kontursuz renk dolu özel vektör ikonlarla hazırlanmıştır.

## Özellikler

- **Biz (Ana Sayfa)**: Birlikte geçen gün sayacı, yaklaşan özel güne geri sayım, canlı ruh hali güncelleme, "Seni Özledim" sinyali, 2x2 özet istatistik kartları, "Bugün Ne Yapsak?" sürpriz seçicisi ve hızlı aşk notu.
- **İzle (Film / Dizi / Anime)**: Ortak izleme listesi, durum takibi (`İzlenecek` / `İzleniyor` / `İzlendi`), rastgele film çekme ve Adil & Sevgi için ayrı 1-5 yıldızlı puanlama.
- **Kumbara (Aylık Birikim)**: Ay seçici ile "Bu ay şu kadar biriktirebildik" özeti, aylık hedef barı, Adil vs Sevgi katkı oranı, tek tıkla `+100₺ / +250₺ / +500₺ / +1000₺` ekleme, son 6 ay grafiği ve ortak hayal hedefleri.
- **Yarış (Tatlı Yarışmalar)**: Canlı Adil vs Sevgi liderlik tablosu, özel mini yarışmalar, **Refleks Düellosu**, asenkron **Çift Quizi** (16 hazır şıklı soru) ve 18 görevlik **Görev Çarkı**.
- **Keşfet (Aktiviteler, Yerler, Yemekler)**: 28+ yaratıcı sevgili aktivitesi, gezilecek yerler (+ harita bağlantısı), yenilecek yemekler ("Ne Yesek?" rastgele seçici + puanlama), özel gün sayaçları ve aşk notları panosu.
- **Domain Olmadan Online Eşitleme**:
  1. **GitHub Secret Gist Sync**: Yalnızca `gist` yetkili bir GitHub PAT ile tek tıkla gizli oda oluşturup sevgiliye tek-tık kurulum linki (`#sync=...`) gönderme.
  2. **Supabase Sync**: İsteğe bağlı `supabase/schema.sql` ile ücretsiz bulut oda senkronizasyonu.
  3. **Offline-First + JSON Yedek**: Kurulumsuz da yerel hafızada çalışır, öğe bazlı zaman damgalı (`mergeAppState`) birleştirme yapar.

## Klasör Yapısı

```text
/AD-SE
├── /.github/workflows/deploy.yml   ← Ücretsiz GitHub Pages otomatik yayını
├── /supabase/schema.sql            ← Opsiyonel Supabase tablo ve RLS şeması
├── /shared
│   ├── /types                      ← Ortak domain TypeScript tipleri
│   └── /constants                  ← Partnerler, ruh halleri ve 28 sevgili aktivitesi
└── /frontend
    ├── /public                     ← PWA manifest, sw.js, Manrope fontları, ADSE ikonları
    ├── /scripts                    ← esbuild derleme ve yerel geliştirme sunucusu
    └── /src
        ├── /components
        │   ├── /atoms              ← Squircle, Icon (soft kontursuz), BrandLogo, Button, Input, Pill, Badge, ProgressBar, Surface
        │   ├── /molecules          ← ScreenHeading, SectionTitle, EmptyState, BottomSheet, PartnerSwitch, StatCard, ToastBanner, SyncStatusChip
        │   ├── /organisms          ← AppHeader, BottomTabBar, SyncSettingsSheet, MonthlySavingsChart, ReflexDuelGame, CoupleQuizGame, SpinDecisionWheel
        │   ├── /templates          ← MobileAppLayout
        │   └── /screens            ← OnboardingScreen, HomeScreen, MoviesScreen, SavingsScreen, GamesScreen, ExploreScreen
        ├── /services               ← localStorage, GitHub Gist Sync, Supabase Sync, SyncManager
        ├── /store                  ← AppContext (global state + otomatik sync)
        ├── /hooks                  ← useAppStore, useSquircle
        ├── /constants              ← Tema tokenları, navigasyon, quiz/çark soruları
        ├── /utils                  ← squircleGeometry, mergeState, format, id + testler
        └── /styles                 ← tokens.css, global.css
```

- **Parçalı Animasyonlu Soft İkon Paketi & Splash Ekranları**:
  - Tüm 40 ikon soft, kontursuz, renk dolu ve her anlamlı parçası ayrı animasyonlu katmanlardan oluşur.
  - Açılışta Kestrim estetiğinde `IntroBackdrop` + `SplashScreen`, profil seçiminde hoş geldin ara geçiş ekranı ve güncelleme uygulanırken ara splash ekranı yer alır.
- **Sürekli Otomatik Güncellenen Uygulama (PWA)**:
  - Her build'de `version.json` ve dinamik önbellek kimliği (`adse-cache-<buildId>`) üretilir.
  - Telefona kurulduktan sonra uygulama açılışta ve arka plandan dönüldüğünde yeni sürümü otomatik algılar; üstte tek-tık güncelleme bandı ve `UpdateDialog` penceresi sunar.
  - Yeni güncellemeleri tek tıkla göndermek için [ADSE-Guncelle-Yayinla.cmd](ADSE-Guncelle-Yayinla.cmd) dosyasını kullanabilirsiniz.

## Ücretsiz GitHub Pages Yayını

1. GitHub'da yeni bir repo oluşturun (ör. `adse`) ve bu projeyi `main` dalına push edin:
   ```bash
   git remote add origin https://github.com/<KULLANICI_ADIN>/<REPO_ADIN>.git
   git push -u origin main
   ```
2. GitHub Repo → **Settings → Pages → Source** bölümünden **GitHub Actions** seçin.
3. Workflow tamamlandığında `https://<KULLANICI_ADIN>.github.io/<REPO_ADIN>/` adresinden hem senin telefonundan hem Sevgi'nin telefonundan açıp **Ana Ekrana Ekle (Add to Home Screen)** diyerek uygulama gibi kullanabilirsiniz.

## Yerel Geliştirme ve Doğrulama

```bash
cd frontend
npm run typecheck
npm test
npm run build
npm run dev
```

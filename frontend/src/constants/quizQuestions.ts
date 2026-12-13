import type { WheelSection } from "@/components/organisms/SpinDecisionWheel";

export interface QuizPromptTemplate {
  id: string;
  question: string;
  options: string[];
}

export const QUIZ_TEMPLATES: QuizPromptTemplate[] = [
  {
    id: "q-1",
    question: "Akşam bir anda canım tatlı çekse ilk hangisini isterim?",
    options: ["San Sebastian", "Sıcak Künefe", "Dondurmalı Waffle", "Çikolatalı Sufle"],
  },
  {
    id: "q-2",
    question: "Pazar sabahı en ideal uyanma planım hangisi?",
    options: ["Geç kalkıp uzun kahvaltı", "Erken sahil yürüyüşü", "Yatakta film keyfi", "Dışarıda kahve & kruvasan"],
  },
  {
    id: "q-3",
    question: "Hafta sonu kaçamağı için seçeceğim rota hangisi?",
    options: ["Kapadokya balonları", "Sakin bir dağ kulübesi", "Ege sahil kasabası", "Yeni bir şehir keşfi"],
  },
  {
    id: "q-4",
    question: "Film gecesinde vazgeçilmez eşlikçim nedir?",
    options: ["Tereyağlı patlamış mısır", "Çikolata & kahve", "Cips & sos", "Meyve tabağı"],
  },
  {
    id: "q-5",
    question: "Beni en hızlı ne mutlu eder?",
    options: ["Plansız küçük bir sürpriz", "Uzun ve sıcak bir sarılma", "Sevdiğim yemeğin hazırlanması", "Tatlı bir sesli not"],
  },
  {
    id: "q-6",
    question: "Yağmurlu bir akşamı nasıl geçirmek isterim?",
    options: ["Battaniye altında dizi maratonu", "Cam kenarında sıcak salep", "Kutu oyunu düellosu", "Mutfakta yeni tarif"],
  },
  {
    id: "q-7",
    question: "Kahve siparişimde genelde hangisine yönelirim?",
    options: ["Soğuk Latte", "Türk Kahvesi", "Filtre Kahve", "Karamelli Macchiato"],
  },
  {
    id: "q-8",
    question: "Bana alınabilecek en tatlı küçük hediye?",
    options: ["El yazısı küçük bir mektup", "Birlikte çekilmiş fotoğraf", "Sürpriz çiçek", "Sevdiğim atıştırmalık kutusu"],
  },
  {
    id: "q-9",
    question: "Tatilde ilk neye dikkat ederim?",
    options: ["Güzel fotoğraf & manzara noktaları", "Meşhur yemek durakları", "Bol dinlenme ve uyku", "Macera ve yeni aktiviteler"],
  },
  {
    id: "q-10",
    question: "Müzik açtığımda modumu anında yükselten tür?",
    options: ["Akustik / Indie", "Türkçe Pop nostalji", "R&B / Chill", "Hareketli dans ritimleri"],
  },
  {
    id: "q-11",
    question: "Birlikte bir kursa gitsek hangisini seçerim?",
    options: ["Seramik & kil atölyesi", "Dünya mutfağı yemek kursu", "Dans dersi", "Fotoğrafçılık"],
  },
  {
    id: "q-12",
    question: "Gece acıkınca aklıma ilk düşen lezzet?",
    options: ["Sıcak kaşarlı tost", "Döner / Tantuni", "Ev yapımı makarna", "Mercimek çorbası"],
  },
  {
    id: "q-13",
    question: "Stresli bir günün sonunda bana en iyi ne gelir?",
    options: ["Sesini duymak & dertleşmek", "Sessizce sarılarak dinlenmek", "Komik videolar izleyip gülmek", "Açık havada kısa yürüyüş"],
  },
  {
    id: "q-14",
    question: "Evdeki favori köşemiz neresi olurdu?",
    options: ["Yumuşak minderli film köşesi", "Bitkili gün ışığı alan balkon", "Geniş yemek masası", "Müzik & kitaplık yanı"],
  },
  {
    id: "q-15",
    question: "İlk fırsatta birlikte denemek istediğim şey?",
    options: ["Gündoğumunda termos kahve", "Kendi pizzamızı yapmak", "Vapurda simit & martı", "Puzzle bitirip çerçeveletmek"],
  },
  {
    id: "q-16",
    question: "Bana göre mükemmel bir randevu kaç saat sürmeli?",
    options: ["Zamanı unutana kadar", "Yarım günlük yoğun keşif", "2 saatlik keyifli kahve", "Tüm hafta sonu kaçamağı"],
  },
  {
    id: "q-17",
    question: "Birlikte yazacağımız ilk şiirin adı ne olurdu?",
    options: ["İki Kıyı", "Bize Dair", "Bir Fincan Sabah", "Yolunu Beklerken"],
  },
  {
    id: "q-18",
    question: "Seni özlediğimde en çok hangisini yaparım?",
    options: ["Fotoğraflarımıza bakarım", "Eski mesajları okurum", "Şarkımızı açarım", "Seni ararım"],
  },
  {
    id: "q-19",
    question: "Aynı anda dışarı çıksak sana ilk neyin fotoğrafını yollarım?",
    options: ["Gökyüzünün", "Bir kedinin", "Vitrindeki kitapların", "Kendimin"],
  },
  {
    id: "q-20",
    question: "Zamanda geriye gidebilsem hangi anımıza dönerim?",
    options: ["İlk konuşmamız", "İlk buluşmamız", "İlk kahkahamız", "İlk günaydın mesajımız"],
  },
  {
    id: "q-21",
    question: "Bir günlüğüne yetenek seçsem sana nasıl sürpriz yaparım?",
    options: ["Şarkı bestelerim", "Portremizi çizerim", "Kısa film çekerim", "Pasta yaparım"],
  },
  {
    id: "q-22",
    question: "Yürüyüşümüzün son durağı neresi olsun isterim?",
    options: ["Deniz kenarı", "Sıcak bir kafe", "Küçük bir sahaf", "Parkta bir bank"],
  },
  {
    id: "q-23",
    question: "Birlikte bir evimiz olsa ilk hangisini seçmek isterim?",
    options: ["Kitaplığımızı", "Kahve fincanlarımızı", "Koltuğumuzu", "İlk bitkimizi"],
  },
  {
    id: "q-24",
    question: "Bana kısa bir mesaj yazacak olsan hangisiyle en çok gülümserim?",
    options: ["Seni çok özledim", "Bugün seni düşündüm", "İyi ki varsın", "Sana bir şiir buldum"],
  },
];

export const WHEEL_CHALLENGES: WheelSection[] = [
  {
    icon: "note", category: "yaratici", tasks: [
      { suggestionKey: "wheel-1", title: "Dört dizelik mektup", description: "İlk dizeyi sen yaz. Sırayla ekleyip dört dizelik bir şiir tamamlayın." },
      { suggestionKey: "wheel-2", title: "Sana bir şiir seçtim", description: "Sevdiğin bir şiirden iki dize oku ve neden onu seçtiğini anlat." },
      { suggestionKey: "wheel-3", title: "Üç kelimemiz", description: "Sevgilinden üç kelime iste. Üçünü de kullanarak ona minicik bir öykü yaz." },
    ],
  },
  {
    icon: "coffee", category: "evde", tasks: [
      { suggestionKey: "wheel-4", title: "Kahve molamız", description: "İçeceklerinizi hazırlayın. On dakika boyunca sadece günün en güzel anını konuşun." },
      { suggestionKey: "wheel-5", title: "Hayalimizdeki kahvaltı", description: "Sırayla birer lezzet söyleyerek hayalinizdeki kahvaltı masasını kurun." },
      { suggestionKey: "wheel-6", title: "Akşamın tatlısı", description: "Birbiriniz için birer tatlı seçin. İlk buluşmanızda hangisini paylaşacağınıza karar verin." },
    ],
  },
  {
    icon: "music", category: "romantik", tasks: [
      { suggestionKey: "wheel-7", title: "Bugünün şarkısı", description: "Bugün onu hatırlatan bir şarkı seç ve nedenini anlat." },
      { suggestionKey: "wheel-8", title: "İki kişilik konser", description: "Aynı şarkıyı açın. Nakaratını birlikte söyleyin." },
      { suggestionKey: "wheel-9", title: "Melodiyi bul", description: "Bir şarkıyı on saniye mırıldan. Sevgilin hangi şarkı olduğunu tahmin etsin." },
    ],
  },
  {
    icon: "camera", category: "yaratici", tasks: [
      { suggestionKey: "wheel-10", title: "Aynı anda bir kare", description: "Üçe kadar sayın, o anda önünüzde olan güzel bir ayrıntının fotoğrafını çekin." },
      { suggestionKey: "wheel-11", title: "Gizli ayrıntı", description: "Bir eşyanın yakından fotoğrafını çek. Sevgilin ne olduğunu bilmeye çalışsın." },
      { suggestionKey: "wheel-12", title: "Hikâyesi olan fotoğraf", description: "Eski bir fotoğraf seç ve o gün hissettiğin ama söylemediğin bir şeyi anlat." },
    ],
  },
  {
    icon: "heart", category: "romantik", tasks: [
      { suggestionKey: "wheel-13", title: "Bende iz bırakan", description: "Sevgilinin seni mutlu eden küçük bir davranışını hatırla ve ona teşekkür et." },
      { suggestionKey: "wheel-14", title: "Geleceğimize not", description: "Bir yıl sonra beraber okumak için bugünkü hayalinizden bir cümle yazın." },
      { suggestionKey: "wheel-15", title: "İyi ki sen", description: "Birbirinizde en çok sevdiğiniz üç özelliği sırayla söyleyin." },
    ],
  },
  {
    icon: "map-pin", category: "disarida", tasks: [
      { suggestionKey: "wheel-16", title: "Beş dakikalık keşif", description: "Bir sonraki yürüyüşünde daha önce fark etmediğin bir ayrıntı bul ve sevgiline anlat." },
      { suggestionKey: "wheel-17", title: "Gökyüzünün rengi", description: "İkiniz de dışarıya bakın. Gökyüzüne birer renk adı uydurun." },
      { suggestionKey: "wheel-18", title: "Bize bir rota çiz", description: "Bir sonraki buluşmanız için kısa bir yürüyüş rotası ve bir mola noktası seç." },
    ],
  },
  {
    icon: "film", category: "evde", tasks: [
      { suggestionKey: "wheel-19", title: "Üç ipucu, bir film", description: "En sevdiğin filmin adını söylemeden üç ipucu ver. Sevgilin tahmin etsin." },
      { suggestionKey: "wheel-20", title: "Bu akşam yönetmen sensin", description: "Birlikte izleyeceğiniz ilk filmin seçimini sevgiline bırak. Atıştırmalığı sen seç." },
      { suggestionKey: "wheel-21", title: "Filmin sonu bizde", description: "İkinizin de izlediği bir filme daha romantik bir son yazın." },
    ],
  },
  {
    icon: "gift", category: "romantik", tasks: [
      { suggestionKey: "wheel-22", title: "Günaydın sürprizi", description: "Yarın sabah uyandığında sevgiline küçük bir günaydın notu bırak." },
      { suggestionKey: "wheel-23", title: "Sesinden bir hediye", description: "Ona bugün başından geçen komik bir anı anlatan kısa bir sesli mesaj gönder." },
      { suggestionKey: "wheel-24", title: "Bir dilek hakkı", description: "Bir sonraki buluşmanız için sevgilinden küçük bir dilek iste. Onu nasıl gerçekleştireceğini planla." },
    ],
  },
];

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
];

export const WHEEL_CHALLENGES: string[] = [
  "Karşı tarafa 30 saniyelik en tatlı sesli notu gönder!",
  "Bu akşamki film seçimini tamamen diğerine bırak.",
  "Kumbaraya bugün ikiniz adına ekstra +100 TL ekle!",
  "Sevgilinin galerisinde en sevdiğin fotoğrafını söyle.",
  "Bir sonraki buluşmada ilk tatlı ikramı senden!",
  "Karşı taraf için 3 maddelik minik bir iltifat listesi yaz.",
  "Hemen şimdi birlikte yapacağınız bir aktiviteyi favorile.",
  "Bu turda +2 bonus yarışma puanı kazandın!",
  "Sevgiline neden onu çok sevdiğini anlatan tek cümlelik not bırak.",
  "Bir sonraki dışarı çıkışta mekan seçme hakkı diğerinin!",
  "İkiniz için yeni bir gezilecek yer araştırıp listeye ekle.",
  "Yarın sabah uyanır uyanmaz ilk günaydın mesajını sen at.",
  "Günün ruh halini ve küçük bir mesajı hemen güncelle.",
  "Listeden izlenecek bir film aç ve ortak puan hedefi koy.",
  "Hafta sonu için 15 dakikalık görüntülü kahve randevusu ayarla.",
  "Birlikte denemek istediğin yeni bir yemek tarifini ekle.",
  "Karşı tarafın en sevdiğin özelliğini aşk notuna yaz.",
  "Refleks oyununda tek denemede rekor kırmaya çalış!",
];

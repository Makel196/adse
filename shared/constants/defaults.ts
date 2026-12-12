import type {
  ActivityItem,
  CoupleAppState,
  MoodType,
  PartnerId,
} from "../types";

export const APP_STATE_VERSION = 1;

export const PARTNERS: Record<
  PartnerId,
  {
    id: PartnerId;
    name: string;
    initial: string;
    accent: string;
    soft: string;
    badgeText: string;
  }
> = {
  adil: {
    id: "adil",
    name: "Adil",
    initial: "A",
    accent: "#315EF5",
    soft: "#E9EDFF",
    badgeText: "#1E45CC",
  },
  sevgi: {
    id: "sevgi",
    name: "Sevgi",
    initial: "S",
    accent: "#F46B8A",
    soft: "#FDEAF0",
    badgeText: "#C63B5D",
  },
};

export const MOOD_OPTIONS: {
  id: MoodType;
  label: string;
  color: string;
  soft: string;
  icon: "smile" | "heart" | "spark" | "bolt" | "moon" | "coffee";
}[] = [
  { id: "mutlu", label: "Çok Mutlu", color: "#286B51", soft: "#C7EFDF", icon: "smile" },
  { id: "ozledim", label: "Seni Özledim", color: "#F46B8A", soft: "#FDEAF0", icon: "heart" },
  { id: "romantik", label: "Romantik", color: "#FF765C", soft: "#FCEBE2", icon: "spark" },
  { id: "enerjik", label: "Enerjik", color: "#DBA346", soft: "#FDF2D6", icon: "bolt" },
  { id: "sakin", label: "Huzurlu", color: "#315EF5", soft: "#E9EDFF", icon: "moon" },
  { id: "yorgun", label: "Kahve Lazım", color: "#8E72FF", soft: "#EEEAFF", icon: "coffee" },
];

export const QUICK_SAVING_AMOUNTS = [100, 250, 500, 1000] as const;

export const DEFAULT_MONTHLY_TARGET = 5000;

export const DEFAULT_ACTIVITIES: Omit<ActivityItem, "updatedAt">[] = [
  {
    id: "act-1",
    title: "Tema Gecesi + Ev Yapımı Pizza",
    description: "Bir ülke seçin, o ülkenin müziğini açın ve hamurundan itibaren birlikte pizza hazırlayın.",
    category: "evde",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-2",
    title: "Göz Kapalı Tat Testi",
    description: "Biri 6 farklı atıştırmalık veya içecek hazırlasın, diğeri gözleri bağlı tahmin etsin.",
    category: "evde",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-3",
    title: "5 Dakika Portre Çizimi",
    description: "Kronometreyi 5 dakikaya kurun, birbirinizin portresini çizip aynı anda gösterin.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-4",
    title: "Zaman Kapsülü Mektubu",
    description: "Gelecek yıl bugünkü kendinize ve birbirinize birer mektup yazıp tarih atarak saklayın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-5",
    title: "36 Soru Gecesi",
    description: "Loş ışık ve sıcak içecek eşliğinde sırayla derin ve eğlenceli tanışma sorularını cevaplayın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-6",
    title: "Gün Batımı Pikniği",
    description: "Termosta çay/kahve, sevdiğiniz meyveler ve battaniye ile manzaralı bir tepede gün batımı izleyin.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-7",
    title: "Fotoğraf Yürüyüşü Yarışması",
    description: "Aynı rotada yürürken gizlice 5 kare çekin, kahvecide oturup en iyi kareyi oylayın.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-8",
    title: "200 TL Gizli Hediye Görevi",
    description: "Aynı mağazada 10 dakika içinde birbirinize 200 TL altında en düşünceli sürprizi seçin.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-9",
    title: "3 Mekan Tatlı Tadım Rotası",
    description: "Tek yerde doymak yerine 3 farklı pastanede birer kaşık/dilim tatlı paylaşıp puanlayın.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-10",
    title: "Şehirden Uzak Yıldız İzleme",
    description: "Işıkların azaldığı bir noktaya gidip battaniye altında yıldız ve takımyıldız arayın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-11",
    title: "Antika & İkinci El Pazarı Keşfi",
    description: "Pazar sabahı erken çıkıp nostaljik plaklar, fincanlar veya küçük hatıralar bulun.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-12",
    title: "Plansız Vapur veya Otobüs Rotası",
    description: "İsmini beğendiğiniz rastgele bir durakta inin ve etrafı ilk kez görüyormuş gibi gezin.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-13",
    title: "Birlikte Büyük Puzzle veya Lego",
    description: "Arka planda podcast veya akustik müzikle tek oturuşta ortak bir eser tamamlayın.",
    category: "evde",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-14",
    title: "Ev Sineması & El Yapımı Bilet",
    description: "Işıkları kapatın, mısır patlatın ve birbiriniz için kağıttan özel sinema bileti kesin.",
    category: "evde",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-15",
    title: "MasterChef Tatlı/Yemek Düellosu",
    description: "Aynı 3 temel malzemeyle 30 dakikada en yaratıcı tabağı kim çıkaracak yarışın.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-16",
    title: "Çocukluk Albümü & Anı Gecesi",
    description: "Çocukluk fotoğraflarınızı sırayla açıp o günün en komik hikayesini anlatın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-17",
    title: "Hava ile Kuruyan Kil Atölyesi",
    description: "Evde bir paket kil alıp birbirinize anahtarlık, kupa altlığı veya kalp kase şekillendirin.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-18",
    title: "Ortak Şarkı Listesi Oluşturma",
    description: "Sadece ikinizin anılarını anlatan 15 şarkılık özel bir çalma listesi hazırlayın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-19",
    title: "Sabah Gün Doğumu Kahvesi",
    description: "Hafta sonu normalden erken uyanıp kimse yokken sahilde veya balkonda ilk kahveyi için.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-20",
    title: "Sahil Boyu Bisiklet Turu",
    description: "İki bisiklet kiralayıp mola vererek dondurma yiyerek uzun bir rota sürün.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-21",
    title: "İki Kişilik Kitap Kulübü",
    description: "İnce bir romanı veya aynı hikayeyi okuyup kahve eşliğinde en sevdiğiniz cümleleri tartışın.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-22",
    title: "İlk Buluşmayı Yeniden Canlandırma",
    description: "İlk konuştuğunuz veya buluştuğunuz konsepti bugüne uyarlayıp minik bir rol yapma gecesi yapın.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-23",
    title: "Yeni Bir Dilde 10 Tatlı Cümle",
    description: "İtalyanca veya İspanyolca 10 romantik ve günlük ifade öğrenip akşam boyunca kullanın.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-24",
    title: "Yağmurlu Gün Yürüyüşü",
    description: "Tek şemsiye altında yürüyüp eve dönünce sıcak çikolata veya salep için.",
    category: "romantik",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-25",
    title: "Gece Geç Saat Tost/Çorba Kaçamağı",
    description: "Gece yarısından sonra giyinip sadece birer sıcak çorba veya kaşarlı tost yemeye çıkın.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-26",
    title: "Ortak Hayal Panosu (Vision Board)",
    description: "Gelecek 2 yılda görmek istediğiniz yerleri ve hedefleri tek bir dijital veya kağıt panoda toplayın.",
    category: "yaratici",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-27",
    title: "Patili Dostları Besleme Yürüyüşü",
    description: "Yanınıza mama alıp mahallenin veya parkın kedilerine/köpeklerine birlikte ikram verin.",
    category: "disarida",
    completed: false,
    addedBy: "sistem",
  },
  {
    id: "act-28",
    title: "Telefonsuz 3 Saat Kutu Oyunu",
    description: "Bildirimleri kapatın; Uno, Tabu, Jenga veya kağıt oyunlarıyla 3 turluk kupa yapın.",
    category: "evde",
    completed: false,
    addedBy: "sistem",
  },
];

function currentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function createInitialAppState(): CoupleAppState {
  const baseTs = 1765500000000;
  const monthKey = currentMonthKey();
  const todayIso = new Date().toISOString().slice(0, 10);

  return {
    version: APP_STATE_VERSION,
    relationshipStartDate: "2025-06-14",
    partnerStatuses: {
      adil: {
        mood: "ozledim",
        message: "Akşam film seçelim mi?",
        updatedAt: baseTs,
      },
      sevgi: {
        mood: "mutlu",
        message: "Listeye yeni tatlı mekanı ekledim!",
        updatedAt: baseTs,
      },
    },
    movies: [
      {
        id: "mov-1",
        title: "Before Sunrise",
        mediaType: "film",
        genre: "Romantik / Dram",
        status: "watchlist",
        addedBy: "sevgi",
        note: "Viyana sokaklarında sabaha kadar yürüyüş hissi",
        ratings: {},
        updatedAt: baseTs,
      },
      {
        id: "mov-2",
        title: "About Time",
        mediaType: "film",
        genre: "Romantik / Fantastik",
        status: "watched",
        addedBy: "adil",
        note: "Her anın kıymetini hatırlatan sıcacık film",
        ratings: { adil: 5, sevgi: 5 },
        watchedAt: todayIso,
        updatedAt: baseTs,
      },
      {
        id: "mov-3",
        title: "Your Name (Kimi no Na wa)",
        mediaType: "anime",
        genre: "Animasyon / Romantik",
        status: "watchlist",
        addedBy: "adil",
        note: "Görselleri ve müzikleri için battaniye altı seçimi",
        ratings: {},
        updatedAt: baseTs,
      },
    ],
    savingEntries: [
      {
        id: "sav-1",
        amount: 1500,
        monthKey,
        addedBy: "adil",
        note: "Tatil kumbarasına ilk adım",
        goalId: "goal-1",
        createdAt: todayIso,
        updatedAt: baseTs,
      },
      {
        id: "sav-2",
        amount: 1250,
        monthKey,
        addedBy: "sevgi",
        note: "Kahve bütçesinden artanlar",
        goalId: "goal-1",
        createdAt: todayIso,
        updatedAt: baseTs,
      },
    ],
    savingGoals: [
      {
        id: "goal-1",
        title: "Yaz Tatili Kaçamağı",
        targetAmount: 25000,
        icon: "compass",
        accent: "#315EF5",
        updatedAt: baseTs,
      },
      {
        id: "goal-2",
        title: "Ortak Polaroid & Anı Kutusu",
        targetAmount: 4500,
        icon: "camera",
        accent: "#FF765C",
        updatedAt: baseTs,
      },
    ],
    monthlyTargets: {
      [monthKey]: {
        monthKey,
        amount: DEFAULT_MONTHLY_TARGET,
        updatedAt: baseTs,
      },
    },
    challenges: [
      {
        id: "chl-1",
        title: "İlk Günaydın Mesajı",
        description: "Sabah uyandığında karşı tarafa ilk günaydını atan +1 puan alır.",
        icon: "sun",
        scores: { adil: 4, sevgi: 5 },
        targetScore: 15,
        createdBy: "sevgi",
        updatedAt: baseTs,
      },
      {
        id: "chl-2",
        title: "Su İçme Hatırlatma Düellosu",
        description: "Günlük su hedefini tamamlayıp kanıtlayan puanı kapar.",
        icon: "spark",
        scores: { adil: 3, sevgi: 3 },
        targetScore: 10,
        createdBy: "adil",
        updatedAt: baseTs,
      },
      {
        id: "chl-3",
        title: "Online Kelime / Bilmece Turu",
        description: "Gün içindeki mini oyunlarda kazanan skoru yazar.",
        icon: "trophy",
        scores: { adil: 2, sevgi: 1 },
        targetScore: 10,
        createdBy: "adil",
        updatedAt: baseTs,
      },
    ],
    reflexRecords: {},
    quizRounds: [],
    bonusPoints: { adil: 0, sevgi: 0 },
    places: [
      {
        id: "plc-1",
        name: "Kapadokya Balon Vadisi",
        city: "Nevşehir",
        category: "tatil",
        visited: false,
        addedBy: "sevgi",
        note: "Gün doğumunda kahve ve balon manzarası",
        updatedAt: baseTs,
      },
      {
        id: "plc-2",
        name: "Moda Sahil & Gün Batımı",
        city: "İstanbul",
        category: "manzara",
        visited: false,
        addedBy: "adil",
        note: "Termos kahve + dondurma yürüyüşü",
        updatedAt: baseTs,
      },
      {
        id: "plc-3",
        name: "Şirince Taş Sokaklar",
        city: "İzmir",
        category: "kafe",
        visited: false,
        addedBy: "sevgi",
        note: "Kumda kahve ve manzaralı kahvaltı",
        updatedAt: baseTs,
      },
    ],
    foods: [
      {
        id: "fod-1",
        name: "San Sebastian Cheesecake",
        placeName: "Butik Pastane Keşfi",
        category: "tatli",
        tried: false,
        addedBy: "sevgi",
        ratings: {},
        note: "Belçika çikolata soslu olanından!",
        updatedAt: baseTs,
      },
      {
        id: "fod-2",
        name: "Odun Ateşinde Napoliten Pizza",
        placeName: "Mahalle Pizzacısı",
        category: "aksam",
        tried: false,
        addedBy: "adil",
        ratings: {},
        note: "Bir Margarita bir Trüflü paylaşmalı",
        updatedAt: baseTs,
      },
      {
        id: "fod-3",
        name: "Ev Yapımı Tiramisu Gecesi",
        placeName: "Bizim Mutfak",
        category: "evde",
        tried: false,
        addedBy: "adil",
        ratings: {},
        note: "Cumartesi akşamı birlikte yapacağız",
        updatedAt: baseTs,
      },
    ],
    activities: DEFAULT_ACTIVITIES.map((item) => ({
      ...item,
      updatedAt: baseTs,
    })),
    specialDates: [
      {
        id: "spd-1",
        title: "Bizim Yıldönümümüz",
        date: "2025-06-14",
        repeatYearly: true,
        icon: "heart",
        updatedAt: baseTs,
      },
      {
        id: "spd-2",
        title: "Sevgililer Günü Planı",
        date: "2027-02-14",
        repeatYearly: true,
        icon: "gift",
        updatedAt: baseTs,
      },
    ],
    loveNotes: [
      {
        id: "not-1",
        author: "adil",
        text: "İkimizin ortak dünyasına hoş geldin Sevgi, her hayalimizi buraya ekleyelim.",
        createdAt: todayIso,
        updatedAt: baseTs,
      },
      {
        id: "not-2",
        author: "sevgi",
        text: "Bu ay kumbara hedefimizi geçip kendimize tatlı ısmarlayalım!",
        createdAt: todayIso,
        updatedAt: baseTs,
      },
    ],
    lastModifiedAt: baseTs,
  };
}

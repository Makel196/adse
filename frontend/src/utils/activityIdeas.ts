import type { ActivityCategory, ActivityItem, PartnerId } from "@shared/types";
import type { IconName } from "@/components/atoms/Icon";
import { createId } from "./id";

export const activityLabels: Record<ActivityCategory | "all", string> = {
  all: "Tümü", evde: "Evde", disarida: "Dışarıda", romantik: "Romantik", yaratici: "Yaratıcı",
};

export type ActivityDraft = Pick<ActivityItem, "title" | "description" | "category"> & {
  suggestionKey?: string;
};

export interface ActivityIdea extends ActivityDraft {
  suggestionKey: string;
  minutes: number;
  icon: IconName;
}

// Keys stay stable across copy edits. Only ideas that a partner saves enter the shared world.
export const activityIdeas: Record<"remote" | "together", readonly ActivityIdea[]> = {
  remote: [
    {
      suggestionKey: "iki-dize", category: "romantik", minutes: 15, icon: "note",
      title: "Bir dize sen, bir dize ben",
      description: "Biriniz “Bugün seni en çok…” diye başlasın. Sırayla birer dize ekleyin, sonra şiirinizi birbirinize okuyun.",
    },
    {
      suggestionKey: "renk-avi", category: "yaratici", minutes: 10, icon: "camera",
      title: "Aynı rengin peşinde",
      description: "Bir renk seçin. Beş dakikada çevrenizde o renkten üç şey fotoğraflayın. En şaşırtıcı kareyi kim buldu?",
    },
    {
      suggestionKey: "ses-postasi", category: "evde", minutes: 10, icon: "mic",
      title: "Bu ses neyin sesi?",
      description: "Evinizdeki üç nesnenin sesini sırayla dinletin. İlk ipucu yalnızca ses olsun. Bilemeyene bir soru hakkı verin.",
    },
    {
      suggestionKey: "sarki-mektubu", category: "romantik", minutes: 20, icon: "music",
      title: "Üç şarkılık mektup",
      description: "Tanıştığınız gün, bugün ve hayalinizdeki bir gün için birer şarkı seçin. Seçimlerinizi anlatıp Müziklerimiz’e ekleyin.",
    },
    {
      suggestionKey: "tarif-takasi", category: "evde", minutes: 30, icon: "utensils",
      title: "İki mutfak, tek tarif",
      description: "İkinizin mutfağında da olan üç malzemeyi bulun. Görüntülü konuşurken aynı tarifi yapın ve tabaklarınıza isim koyun.",
    },
    {
      suggestionKey: "tarifle-ciz", category: "yaratici", minutes: 15, icon: "edit",
      title: "Görmeden çiz",
      description: "Biriniz bir fotoğraf seçip içindekileri tarif etsin. Diğeriniz çizsin. Aslıyla çizimi yan yana getirip rolleri değiştirin.",
    },
    {
      suggestionKey: "harita-rand", category: "romantik", minutes: 25, icon: "map-pin",
      title: "Bir sonraki buluşmamız",
      description: "Haritada aynı semti açın. Biriniz kahvaltı yerini, diğeriniz yürüyüş rotasını seçsin. İlk durağı Gezilecekler’e kaydedin.",
    },
    {
      suggestionKey: "pencere", category: "yaratici", minutes: 10, icon: "sun",
      title: "İki pencereden bir hikâye",
      description: "Pencerelerinizden gördüğünüz birer ayrıntıyı anlatın. Bu iki ayrıntının karşılaştığı minicik bir hikâye uydurun.",
    },
    {
      suggestionKey: "esya-anisi", category: "evde", minutes: 15, icon: "gift",
      title: "Odamdaki küçük müze",
      description: "Çocukluğunuzdan kalan ya da sizin için değerli birer eşya seçin. Önce hikâyesini tahmin edin, sonra gerçeğini anlatın.",
    },
    {
      suggestionKey: "film-finali", category: "yaratici", minutes: 20, icon: "film",
      title: "Finali biz yazsak",
      description: "Sevdiğiniz bir filmin son sahnesini beraber izleyin. İkiniz de farklı bir son yazın ve birbirinize seslendirin.",
    },
    {
      suggestionKey: "gece-radyo", category: "romantik", minutes: 10, icon: "moon",
      title: "İyi geceler radyosu",
      description: "Biriniz sunucu, diğeriniz tek dinleyici olsun. Günün güzel bir anını ve yarına bir dileği anlatıp bir şarkı armağan edin.",
    },
    {
      suggestionKey: "kahve-sorusu", category: "evde", minutes: 20, icon: "coffee",
      title: "Kahven soğumadan",
      description: "İçeceklerinizi hazırlayın. “Bir günlüğüne yer değiştirsek en çok neye şaşırırdın?” sorusuyla başlayıp sırayla birer soru sorun.",
    },
  ],
  together: [
    {
      suggestionKey: "siir-piknigi", category: "disarida", minutes: 45, icon: "heart",
      title: "Şiirli piknik",
      description: "Bir termos çay ve sevdiğiniz iki şiiri alıp sakin bir köşe bulun. Birbirinize okuyun, dönüşte bir dize de siz yazın.",
    },
    {
      suggestionKey: "ev-kafe", category: "evde", minutes: 30, icon: "coffee",
      title: "Salonumuzda küçük bir kafe",
      description: "Kâğıda üç içecekten oluşan bir menü çizin. Biriniz barista olsun, diğeriniz masanın müziğini seçsin. Sonra yer değiştirin.",
    },
    {
      suggestionKey: "tek-kullanimlik", category: "yaratici", minutes: 30, icon: "camera",
      title: "Altı karede biz",
      description: "Her birinizin üç fotoğraf hakkı olsun. Bir detay, bir portre ve bir komik an çekin. Altı kareye ortak bir başlık bulun.",
    },
    {
      suggestionKey: "zamana-not", category: "romantik", minutes: 20, icon: "calendar",
      title: "Gelecek bize bir zarf",
      description: "Bugün birbirinizde sevdiğiniz bir şeyi ve ortak bir hayalinizi yazın. Zarfı kapatıp açacağınız günü Özel günler’e ekleyin.",
    },
    {
      suggestionKey: "sapak", category: "disarida", minutes: 30, icon: "compass",
      title: "Sıradaki sokağı sen seç",
      description: "Tanıdık bir meydandan yürümeye başlayın. Her köşede sırayla yön seçin. En güzel bulduğunuz yere ikinize özel bir isim verin.",
    },
    {
      suggestionKey: "tat-tahmin", category: "evde", minutes: 15, icon: "utensils",
      title: "Gözler kapalı tadım",
      description: "İkinizin de sevdiği üç atıştırmalığı küçük tabaklara koyun. Sırayla tadıp ne olduğunu ve size hangi anıyı hatırlattığını söyleyin.",
    },
    {
      suggestionKey: "kapak", category: "yaratici", minutes: 25, icon: "music",
      title: "Albüm kapağımız",
      description: "Sizi anlatan bir şarkı seçin. Evdeki eşyalarla bir albüm kapağı tasarlayıp zamanlayıcıyla fotoğrafınızı çekin.",
    },
    {
      suggestionKey: "dans", category: "romantik", minutes: 10, icon: "star",
      title: "İki şarkılık dans molası",
      description: "Biriniz yavaş, diğeriniz hareketli bir şarkı açsın. Her şarkıya birlikte bir hareket ekleyip kendi dansınızı oluşturun.",
    },
    {
      suggestionKey: "sahaf", category: "disarida", minutes: 40, icon: "note",
      title: "Rafların arasında",
      description: "Bir kütüphanede ayrı raflara gidin. Birbirinize yakıştırdığınız birer kitap bulup ilk sayfasını sessizce okuyun ve neden seçtiğinizi anlatın.",
    },
    {
      suggestionKey: "masa-oyunu", category: "evde", minutes: 30, icon: "dice",
      title: "Kendi masa oyunumuz",
      description: "Kâğıda yirmi karelik bir yol çizin. Bazı karelere küçük sorular veya taklit görevleri yazın. Bir zar ve iki düğmeyle oynayın.",
    },
    {
      suggestionKey: "gun-batimi", category: "disarida", minutes: 25, icon: "sun",
      title: "Günün son ışığı",
      description: "Gökyüzünü görebildiğiniz bir yerde gün batımını izleyin. Her biriniz bugün için teşekkür etmek istediğiniz üç şeyi paylaşın.",
    },
    {
      suggestionKey: "ani-cizgisi", category: "yaratici", minutes: 20, icon: "edit",
      title: "Anılarımızın haritası",
      description: "Kâğıda ilk buluşmanızdan bugüne üç küçük sahne çizin. Aralarına yollar ekleyin. Son durağa birlikte gitmek istediğiniz yeri koyun.",
    },
  ],
};

function normalized(text: string) {
  return text.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
}

function suggestionId(key: string) {
  return `act-idea-${key}`;
}

export function hasActivity(activities: readonly ActivityItem[], draft: ActivityDraft): boolean {
  const title = normalized(draft.title);
  const description = normalized(draft.description);
  const id = draft.suggestionKey ? suggestionId(draft.suggestionKey) : null;
  return activities.some((item) => {
    if (item.deleted) return false;
    if (id && item.id === id) return true;
    if (normalized(item.title) !== title) return false;
    return !!id || (item.category === draft.category && normalized(item.description) === description);
  });
}

/** A shared ID coalesces simultaneous saves during the existing per-ID merge. */
export function planActivity(
  activities: ActivityItem[], draft: ActivityDraft, partner: PartnerId, now: number,
): ActivityItem[] {
  if (!draft.title.trim() || hasActivity(activities, draft)) return activities;
  const id = draft.suggestionKey ? suggestionId(draft.suggestionKey) : createId("act");
  const previous = activities.find((item) => item.id === id);
  return [{
    id, title: draft.title.trim(), description: draft.description.trim(), category: draft.category,
    completed: false, addedBy: partner, updatedAt: Math.max(now, (previous?.updatedAt ?? 0) + 1),
  }, ...activities.filter((item) => item.id !== id)];
}

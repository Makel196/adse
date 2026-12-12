import { useMemo, useState } from "react";
import type { ActivityCategory, FoodCategory, PlaceCategory } from "@shared/types";
import { PARTNERS } from "@shared/constants";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Pill } from "@/components/atoms/Pill";
import { ProgressBar } from "@/components/atoms/ProgressBar";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ScreenHeading } from "@/components/molecules/ScreenHeading";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { daysUntilNextOccurrence, formatShortDate } from "@/utils/format";

type ExploreSubTab = "activities" | "places" | "foods" | "dates" | "notes";

const ACTIVITY_CAT_LABELS: Record<ActivityCategory | "all", string> = {
  all: "Tümü",
  evde: "Evde",
  disarida: "Dışarıda",
  romantik: "Romantik",
  yaratici: "Yaratıcı",
};

const PLACE_CAT_LABELS: Record<PlaceCategory, string> = {
  doga: "Doğa",
  kafe: "Kafe",
  muze: "Müze",
  tatil: "Tatil",
  manzara: "Manzara",
};

const FOOD_CAT_LABELS: Record<FoodCategory, string> = {
  aksam: "Akşam Yemeği",
  tatli: "Tatlı",
  kahve: "Kahve",
  sokak: "Sokak Lezzeti",
  evde: "Evde Yapalım",
};

/**
 * Birlikte Keşfet ekranı: 28+ sevgili aktivitesi, gezilecek yerler, yenilecek yemekler, özel günler ve aşk notları.
 * Path: src/components/screens/ExploreScreen/ExploreScreen.tsx
 */
export function ExploreScreen() {
  const {
    state,
    activePartner,
    addActivity,
    toggleActivityCompleted,
    deleteActivity,
    addPlace,
    togglePlaceVisited,
    deletePlace,
    addFood,
    toggleFoodTried,
    rateFood,
    deleteFood,
    addSpecialDate,
    deleteSpecialDate,
    addLoveNote,
    deleteLoveNote,
    notify,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const [subTab, setSubTab] = useState<ExploreSubTab>("activities");
  const [actFilter, setActFilter] = useState<ActivityCategory | "all">("all");
  const [randomAct, setRandomAct] = useState<string | null>(null);
  const [randomFood, setRandomFood] = useState<string | null>(null);

  const [sheetKind, setSheetKind] = useState<ExploreSubTab | null>(null);

  // Form state'leri
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actCat, setActCat] = useState<ActivityCategory>("romantik");

  const [placeName, setPlaceName] = useState("");
  const [placeCity, setPlaceCity] = useState("");
  const [placeCat, setPlaceCat] = useState<PlaceCategory>("manzara");
  const [placeNote, setPlaceNote] = useState("");

  const [foodName, setFoodName] = useState("");
  const [foodPlace, setFoodPlace] = useState("");
  const [foodCat, setFoodCat] = useState<FoodCategory>("tatli");
  const [foodNote, setFoodNote] = useState("");

  const [dateTitle, setDateTitle] = useState("");
  const [dateIso, setDateIso] = useState("2027-06-14");
  const [dateYearly, setDateYearly] = useState(true);

  const [noteDraft, setNoteDraft] = useState("");

  const activeActivities = useMemo(
    () => state.activities.filter((a) => !a.deleted),
    [state.activities],
  );
  const filteredActivities = useMemo(
    () =>
      actFilter === "all"
        ? activeActivities
        : activeActivities.filter((a) => a.category === actFilter),
    [activeActivities, actFilter],
  );
  const completedActCount = activeActivities.filter((a) => a.completed).length;

  const activePlaces = useMemo(
    () => state.places.filter((p) => !p.deleted),
    [state.places],
  );
  const activeFoods = useMemo(
    () => state.foods.filter((f) => !f.deleted),
    [state.foods],
  );
  const activeDates = useMemo(
    () => state.specialDates.filter((d) => !d.deleted),
    [state.specialDates],
  );
  const activeNotes = useMemo(
    () => state.loveNotes.filter((n) => !n.deleted),
    [state.loveNotes],
  );

  function pickRandomActivity() {
    const pool = activeActivities.filter((a) => !a.completed);
    if (pool.length === 0) {
      notify("Tüm aktiviteleri tamamladınız! Yeni fikir ekleyebilirsiniz.", "success");
      return;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setRandomAct(`${chosen.title} — ${chosen.description}`);
  }

  function pickRandomFood() {
    const pool = activeFoods.filter((f) => !f.tried);
    const list = pool.length > 0 ? pool : activeFoods;
    if (list.length === 0) {
      notify("Henüz yemek eklenmemiş.");
      return;
    }
    const chosen = list[Math.floor(Math.random() * list.length)];
    setRandomFood(`${chosen.name} (${chosen.placeName || "Mekan"})`);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <ScreenHeading
        eyebrow="ANILAR & PLANLAR"
        title="Birlikte Keşfet"
        subtitle="Sevgili aktiviteleri, gezilecek rotalar, lezzet durakları ve özel günler."
        icon="compass"
        iconBg={colors.mintSoft}
      />

      <div style={{ display: "flex", gap: 8, overflowX: "auto" }} className="no-scrollbar">
        <Pill
          label="Aktiviteler"
          icon="spark"
          selected={subTab === "activities"}
          onClick={() => setSubTab("activities")}
        />
        <Pill
          label="Yerler"
          icon="map-pin"
          selected={subTab === "places"}
          onClick={() => setSubTab("places")}
        />
        <Pill
          label="Yemekler"
          icon="utensils"
          selected={subTab === "foods"}
          onClick={() => setSubTab("foods")}
        />
        <Pill
          label="Özel Günler"
          icon="calendar"
          selected={subTab === "dates"}
          onClick={() => setSubTab("dates")}
        />
        <Pill
          label="Aşk Notları"
          icon="note"
          selected={subTab === "notes"}
          onClick={() => setSubTab("notes")}
        />
      </div>

      {/* 1. AKTİVİTELER */}
      {subTab === "activities" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Surface background={colors.mintSoft} radius={radii.card} padding={16}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}>
                  Anı Koleksiyonu: {completedActCount} / {activeActivities.length}
                </span>
                <Icon name="heart" size={20} />
              </div>
              <ProgressBar
                value={completedActCount}
                max={activeActivities.length}
                color={colors.green}
                trackColor={colors.surface}
              />
              {randomAct && (
                <Squircle radius={radii.md} background={colors.surface} style={{ padding: 12 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>
                    Öneri: {randomAct}
                  </span>
                </Squircle>
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <Button variant="primary" size="sm" icon="plus" fullWidth onClick={() => setSheetKind("activities")}>
                  Fikir Ekle
                </Button>
                <Button variant="ghost" size="sm" icon="shuffle" fullWidth onClick={pickRandomActivity}>
                  Rastgele Seç
                </Button>
              </div>
            </div>
          </Surface>

          <div style={{ display: "flex", gap: 6, overflowX: "auto" }} className="no-scrollbar">
            {(["all", "evde", "disarida", "romantik", "yaratici"] as const).map((cat) => (
              <Pill
                key={cat}
                label={ACTIVITY_CAT_LABELS[cat]}
                selected={actFilter === cat}
                onClick={() => setActFilter(cat)}
              />
            ))}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filteredActivities.map((act) => (
              <Surface
                key={act.id}
                radius={radii.lg}
                padding={14}
                background={act.completed ? colors.mintSoft : colors.surface}
              >
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <Squircle
                    as="button"
                    onClick={() => toggleActivityCompleted(act.id)}
                    aria-label="Tamamlandı işaretle"
                    radius={radii.sm}
                    background={act.completed ? colors.mint : colors.surfaceAlt}
                    style={{
                      width: 34,
                      height: 34,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    <Icon name="check" size={20} muted={!act.completed} />
                  </Squircle>

                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <Badge
                        label={ACTIVITY_CAT_LABELS[act.category]}
                        background={colors.primarySoft}
                        color={colors.primary}
                      />
                      {act.completedAt && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: colors.green }}>
                          {formatShortDate(act.completedAt)} tarihinde yapıldı
                        </span>
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: 800,
                        color: colors.ink,
                        textDecoration: act.completed ? "line-through" : "none",
                      }}
                    >
                      {act.title}
                    </span>
                    <span style={{ fontSize: 12, lineHeight: 1.45, color: colors.textSecondary }}>
                      {act.description}
                    </span>
                  </div>

                  {act.addedBy !== "sistem" && (
                    <button
                      type="button"
                      aria-label="Aktiviteyi sil"
                      onClick={() => deleteActivity(act.id)}
                    >
                      <Icon name="trash" size={17} />
                    </button>
                  )}
                </div>
              </Surface>
            ))}
          </div>
        </div>
      )}

      {/* 2. GEZİLECEK YERLER */}
      {subTab === "places" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button variant="primary" fullWidth icon="plus" onClick={() => setSheetKind("places")}>
            Gezilecek Yer Ekle
          </Button>

          {activePlaces.length === 0 ? (
            <EmptyState
              icon="map-pin"
              title="Gezi listeniz boş"
              description="Birlikte görmek istediğiniz şehirleri, kafeleri ve manzaraları ekleyin."
              actionLabel="Yer Ekle"
              onAction={() => setSheetKind("places")}
            />
          ) : (
            activePlaces.map((place) => (
              <Surface
                key={place.id}
                radius={radii.card}
                padding={16}
                background={place.visited ? colors.mintSoft : colors.surface}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Badge
                          label={PLACE_CAT_LABELS[place.category]}
                          background={colors.coralSoft}
                          color={colors.coral}
                        />
                        <Badge partner={place.addedBy} />
                      </div>
                      <h3 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 800, color: colors.ink }}>
                        {place.name}
                      </h3>
                      <span style={{ fontSize: 12, fontWeight: 700, color: colors.textSecondary }}>
                        {place.city}
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-label="Yeri sil"
                      onClick={() => deletePlace(place.id)}
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  </div>

                  {place.note && (
                    <p style={{ margin: 0, fontSize: 12, color: colors.textSecondary }}>
                      {place.note}
                    </p>
                  )}

                  <div style={{ display: "flex", gap: 8 }}>
                    <Button
                      variant={place.visited ? "secondary" : "primary"}
                      size="sm"
                      icon="check"
                      fullWidth
                      onClick={() => togglePlaceVisited(place.id)}
                    >
                      {place.visited ? "Gidildi ✓" : "Gittik İşaretle"}
                    </Button>
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${place.name} ${place.city}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        padding: "0 14px",
                        minHeight: 40,
                        borderRadius: 20,
                        background: colors.primarySoft,
                        color: colors.primary,
                        fontSize: 12,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      <Icon name="map-pin" size={15} />
                      <span>Harita</span>
                    </a>
                  </div>
                </div>
              </Surface>
            ))
          )}
        </div>
      )}

      {/* 3. YENİLECEK YEMEKLER */}
      {subTab === "foods" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="primary" fullWidth icon="plus" onClick={() => setSheetKind("foods")}>
              Lezzet Ekle
            </Button>
            <Button variant="secondary" icon="dice" onClick={pickRandomFood}>
              Ne Yesek?
            </Button>
          </div>

          {randomFood && (
            <Surface background={colors.coralSoft} radius={radii.lg} padding={14}>
              <span style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
                Bugünkü lezzet önerisi: {randomFood}
              </span>
            </Surface>
          )}

          {activeFoods.length === 0 ? (
            <EmptyState
              icon="utensils"
              title="Henüz lezzet eklenmemiş"
              description="Denemek istediğiniz tatlıları, mekanları veya evde yapacağınız tarifleri ekleyin."
              actionLabel="Yemek Ekle"
              onAction={() => setSheetKind("foods")}
            />
          ) : (
            activeFoods.map((food) => {
              const myRate = food.ratings[me] ?? 0;
              return (
                <Surface
                  key={food.id}
                  radius={radii.card}
                  padding={16}
                  background={food.tried ? colors.mintSoft : colors.surface}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <Badge
                            label={FOOD_CAT_LABELS[food.category]}
                            background={colors.goldSoft}
                            color={colors.ink}
                          />
                          <Badge partner={food.addedBy} />
                        </div>
                        <h3 style={{ margin: "2px 0 0", fontSize: 16, fontWeight: 800, color: colors.ink }}>
                          {food.name}
                        </h3>
                        {food.placeName && (
                          <span style={{ fontSize: 12, fontWeight: 600, color: colors.textSecondary }}>
                            Mekan: {food.placeName}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label="Yemeği sil"
                        onClick={() => deleteFood(food.id)}
                      >
                        <Icon name="trash" size={18} />
                      </button>
                    </div>

                    {food.note && (
                      <p style={{ margin: 0, fontSize: 12, color: colors.textSecondary }}>
                        {food.note}
                      </p>
                    )}

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: colors.ink }}>
                          {PARTNERS[me].name}:
                        </span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => rateFood(food.id, star)}
                            style={{ padding: 2 }}
                          >
                            <Icon name="star" size={17} muted={star > myRate} />
                          </button>
                        ))}
                      </div>

                      <Button
                        variant={food.tried ? "secondary" : "ghost"}
                        size="sm"
                        icon="check"
                        onClick={() => toggleFoodTried(food.id)}
                      >
                        {food.tried ? "Denendi ✓" : "Denedik"}
                      </Button>
                    </div>
                  </div>
                </Surface>
              );
            })
          )}
        </div>
      )}

      {/* 4. ÖZEL GÜNLER */}
      {subTab === "dates" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button variant="primary" fullWidth icon="plus" onClick={() => setSheetKind("dates")}>
            Özel Gün Ekle
          </Button>

          {activeDates.map((item) => {
            const left = daysUntilNextOccurrence(item.date, item.repeatYearly);
            return (
              <Surface key={item.id} radius={radii.card} padding={16}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <Squircle
                      radius={radii.md}
                      background={colors.roseSoft}
                      style={{ width: 46, height: 46, display: "flex", alignItems: "center", justifyContent: "center" }}
                    >
                      <Icon name="calendar" size={24} />
                    </Squircle>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: 15, fontWeight: 800, color: colors.ink }}>
                        {item.title}
                      </span>
                      <span style={{ fontSize: 12, color: colors.textSecondary }}>
                        {formatShortDate(item.date)} · {item.repeatYearly ? "Her yıl" : "Tek sefer"}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Badge
                      label={left === 0 ? "Bugün!" : left > 0 ? `${left} gün` : "Geçti"}
                      background={left === 0 ? colors.mint : colors.primarySoft}
                      color={left === 0 ? colors.green : colors.primary}
                    />
                    <button
                      type="button"
                      aria-label="Özel günü sil"
                      onClick={() => deleteSpecialDate(item.id)}
                    >
                      <Icon name="trash" size={17} />
                    </button>
                  </div>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* 5. AŞK NOTLARI */}
      {subTab === "notes" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Surface radius={radii.card} padding={16}>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Input
                multiline
                rows={3}
                label={`${PARTNERS[me].name} olarak kalıcı bir not bırak`}
                placeholder="Sevgiline küçük bir mektup veya tatlı bir hatırlatma..."
                value={noteDraft}
                onChange={setNoteDraft}
              />
              <Button
                variant="primary"
                fullWidth
                icon="heart"
                onClick={() => {
                  if (!noteDraft.trim()) {
                    notify("Boş not gönderilemez.", "danger");
                    return;
                  }
                  addLoveNote(noteDraft);
                  setNoteDraft("");
                }}
              >
                Notu Panoya As
              </Button>
            </div>
          </Surface>

          {activeNotes.map((n) => (
            <Surface
              key={n.id}
              radius={radii.lg}
              padding={16}
              background={n.author === "adil" ? colors.primarySoft : colors.roseSoft}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Badge partner={n.author} />
                    <span style={{ fontSize: 11, fontWeight: 600, color: colors.textSecondary }}>
                      {formatShortDate(n.createdAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Notu sil"
                    onClick={() => deleteLoveNote(n.id)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
                <p style={{ margin: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.5, color: colors.ink }}>
                  {n.text}
                </p>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Aktivite Ekleme Sheet */}
      <BottomSheet
        open={sheetKind === "activities"}
        title="Yeni Aktivite Fikri"
        onClose={() => setSheetKind(null)}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["evde", "disarida", "romantik", "yaratici"] as const).map((cat) => (
            <Pill
              key={cat}
              label={ACTIVITY_CAT_LABELS[cat]}
              selected={actCat === cat}
              onClick={() => setActCat(cat)}
            />
          ))}
        </div>
        <Input label="Aktivite Adı" placeholder="Örn: Sahilde Termos Kahve" value={actTitle} onChange={setActTitle} />
        <Input multiline rows={2} label="Detay" placeholder="Nasıl yapacağız?" value={actDesc} onChange={setActDesc} />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!actTitle.trim()) {
              notify("Başlık girin.", "danger");
              return;
            }
            addActivity({ title: actTitle, description: actDesc, category: actCat });
            setActTitle("");
            setActDesc("");
            setSheetKind(null);
          }}
        >
          Aktiviteyi Ekle
        </Button>
      </BottomSheet>

      {/* Yer Ekleme Sheet */}
      <BottomSheet
        open={sheetKind === "places"}
        title="Gezilecek Yeni Yer"
        onClose={() => setSheetKind(null)}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["doga", "kafe", "muze", "tatil", "manzara"] as const).map((cat) => (
            <Pill
              key={cat}
              label={PLACE_CAT_LABELS[cat]}
              selected={placeCat === cat}
              onClick={() => setPlaceCat(cat)}
            />
          ))}
        </div>
        <Input label="Mekan / Yer Adı" placeholder="Örn: Salda Gölü" value={placeName} onChange={setPlaceName} />
        <Input label="Şehir / Semt" placeholder="Örn: Burdur" value={placeCity} onChange={setPlaceCity} />
        <Input multiline rows={2} label="Not" placeholder="Ne zaman ve ne yapalım?" value={placeNote} onChange={setPlaceNote} />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!placeName.trim()) {
              notify("Yer adını yazın.", "danger");
              return;
            }
            addPlace({ name: placeName, city: placeCity || "Türkiye", category: placeCat, note: placeNote });
            setPlaceName("");
            setPlaceCity("");
            setPlaceNote("");
            setSheetKind(null);
          }}
        >
          Listeye Ekle
        </Button>
      </BottomSheet>

      {/* Yemek Ekleme Sheet */}
      <BottomSheet
        open={sheetKind === "foods"}
        title="Yenilecek Lezzet / Mekan"
        onClose={() => setSheetKind(null)}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["aksam", "tatli", "kahve", "sokak", "evde"] as const).map((cat) => (
            <Pill
              key={cat}
              label={FOOD_CAT_LABELS[cat]}
              selected={foodCat === cat}
              onClick={() => setFoodCat(cat)}
            />
          ))}
        </div>
        <Input label="Yemek veya Tatlı Adı" placeholder="Örn: Fıstıklı Katmer" value={foodName} onChange={setFoodName} />
        <Input label="Mekan / Ev" placeholder="Örn: Gaziantep Mutfağı" value={foodPlace} onChange={setFoodPlace} />
        <Input multiline rows={2} label="Not" placeholder="Ekstra detay..." value={foodNote} onChange={setFoodNote} />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!foodName.trim()) {
              notify("Yemek adını yazın.", "danger");
              return;
            }
            addFood({ name: foodName, placeName: foodPlace, category: foodCat, note: foodNote });
            setFoodName("");
            setFoodPlace("");
            setFoodNote("");
            setSheetKind(null);
          }}
        >
          Lezzeti Ekle
        </Button>
      </BottomSheet>

      {/* Özel Gün Ekleme Sheet */}
      <BottomSheet
        open={sheetKind === "dates"}
        title="Yeni Özel Gün"
        onClose={() => setSheetKind(null)}
      >
        <Input label="Başlık" placeholder="Örn: Sevgi'nin Doğum Günü" value={dateTitle} onChange={setDateTitle} />
        <Input variant="date" label="Tarih" value={dateIso} onChange={setDateIso} />
        <div style={{ display: "flex", gap: 8 }}>
          <Pill label="Her Yıl Tekrarla" selected={dateYearly} onClick={() => setDateYearly(true)} />
          <Pill label="Tek Seferlik" selected={!dateYearly} onClick={() => setDateYearly(false)} />
        </div>
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!dateTitle.trim()) {
              notify("Başlık yazın.", "danger");
              return;
            }
            addSpecialDate({ title: dateTitle, date: dateIso, repeatYearly: dateYearly, icon: "calendar" });
            setDateTitle("");
            setSheetKind(null);
          }}
        >
          Özel Günü Kaydet
        </Button>
      </BottomSheet>
    </div>
  );
}

import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import type {
  FoodCategory,
  PlaceCategory,
} from "@shared/types";
import { isPoemText } from "@/utils/poetry";
import { isMusicText } from "@/utils/music";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { LinkifiedText } from "@/components/atoms/LinkifiedText/LinkifiedText";
import { Pill } from "@/components/atoms/Pill";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { NoteReactions } from "@/components/molecules/NoteReactions";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ScreenHeading } from "@/components/molecules/ScreenHeading";
import { MusicLibrary } from "@/components/organisms/MusicLibrary";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { daysUntilNextOccurrence, formatShortDate } from "@/utils/format";
import { getTodayCalendarDate } from "@/utils/calendar";
import { ActivityPlans } from "./ActivityPlans";

type ExploreSubTab = "activities" | "places" | "foods" | "dates" | "notes" | "music";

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

export function ExploreScreen() {
  const cloud = useCloudAccount();
  const dateScope = JSON.stringify([
    cloud.config?.url,
    cloud.user?.id ?? cloud.offlineWorld?.userId,
    cloud.room?.id ?? cloud.offlineWorld?.roomId,
  ]);
  const {
    state,
    activePartner,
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
    notificationDestination,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const destinationTab = (category?: string): ExploreSubTab =>
    (["activities", "places", "foods", "dates", "notes", "music"] as string[]).includes(category ?? "") ? category as ExploreSubTab : "activities";
  const [subTab, setSubTab] = useState<ExploreSubTab>(() => destinationTab(notificationDestination?.category));
  const [randomFoodId, setRandomFoodId] = useState<string | null>(null);
  useEffect(() => {
    if (!notificationDestination) return;
    setSubTab(destinationTab(notificationDestination.category));
    setRandomFoodId(null);
  }, [notificationDestination]);

  const [sheetKind, setSheetKind] = useState<Exclude<ExploreSubTab, "music" | "activities"> | null>(null);

  const [placeName, setPlaceName] = useState("");
  const [placeCity, setPlaceCity] = useState("");
  const [placeCat, setPlaceCat] = useState<PlaceCategory>("manzara");
  const [placeNote, setPlaceNote] = useState("");

  const [foodName, setFoodName] = useState("");
  const [foodPlace, setFoodPlace] = useState("");
  const [foodCat, setFoodCat] = useState<FoodCategory>("tatli");
  const [foodNote, setFoodNote] = useState("");

  const [dateTitle, setDateTitle] = useState("");
  const [dateIso, setDateIso] = useState(getTodayCalendarDate);
  const [dateYearly, setDateYearly] = useState(true);

  const [noteDraft, setNoteDraft] = useState("");

  const activePlaces = useMemo(
    () => state.places.filter((p) => !p.deleted),
    [state.places],
  );
  const activeFoods = useMemo(
    () => state.foods.filter((f) => !f.deleted),
    [state.foods],
  );
  const randomFood = activeFoods.find((food) => food.id === randomFoodId);
  const activeDates = useMemo(
    () => state.specialDates.filter((d) => !d.deleted),
    [state.specialDates],
  );
  const activeNotes = useMemo(
    () => state.loveNotes.filter((n) => !n.deleted && !isPoemText(n.text) && !isMusicText(n.text)),
    [state.loveNotes],
  );
  const targetCategory = ["places", "foods", "dates", "notes"].includes(notificationDestination?.category ?? "")
    ? notificationDestination!.category : "";
  const targetItems = { places: activePlaces, foods: activeFoods, dates: activeDates, notes: activeNotes };
  const targetExists = (targetItems[targetCategory as keyof typeof targetItems] ?? []).some((item) => item.id === notificationDestination?.entityId);
  const missingTarget = useNotificationTarget(notificationDestination, targetCategory, targetExists,
    subTab === destinationTab(targetCategory));

  function pickRandomFood() {
    const pool = activeFoods.filter((f) => !f.tried);
    const candidates = pool.length > 0 ? pool : activeFoods;
    const list = candidates.length > 1 ? candidates.filter((item) => item.id !== randomFoodId) : candidates;
    if (list.length === 0) {
      notify("Henüz yemek eklenmemiş.");
      return;
    }
    const chosen = list[Math.floor(Math.random() * list.length)];
    setRandomFoodId(chosen.id);
  }

  return (
    <div style={{ overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: 14 }}>
      <ScreenHeading
        eyebrow="BİRİKTİRECEK ÇOK ANIMIZ VAR"
        title="Küçük keşiflerimiz"
        subtitle="Gideceğimiz yerler, tadacağımız lezzetler, bizim olacak anlar."
        icon="compass"
        iconBg={colors.mintSoft}
      />

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 8,
        }}
      >
        {(
          [
            {
              id: "activities",
              label: "Aktiviteler",
              icon: "spark",
              background: colors.lavenderSoft,
            },
            {
              id: "places",
              label: "Gezilecekler",
              icon: "map-pin",
              background: colors.mintSoft,
            },
            {
              id: "foods",
              label: "Lezzetler",
              icon: "utensils",
              background: colors.coralSoft,
            },
            {
              id: "dates",
              label: "Özel günler",
              icon: "calendar",
              background: colors.goldSoft,
            },
            {
              id: "notes",
              label: "Aşk notları",
              icon: "note",
              background: colors.roseSoft,
            },
            {
              id: "music",
              label: "Müziklerimiz",
              icon: "music",
              background: colors.lavenderSoft,
            },
          ] as const
        ).map((tab) => (
          <Squircle
            key={tab.id}
            as="button"
            aria-pressed={subTab === tab.id}
            onClick={() => setSubTab(tab.id)}
            radius={24}
            background={subTab === tab.id ? tab.background : colors.surface}
            style={{
              minHeight: 84,
              padding: "12px 4px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              color: subTab === tab.id ? colors.ink : colors.textSecondary,
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            <Icon name={tab.icon} size={26} />
            <span>{tab.label}</span>
          </Squircle>
        ))}
      </div>

      {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
      {subTab === "music" && <MusicLibrary />}

      {subTab === "activities" && <ActivityPlans key={dateScope} />}

      {/* 2. GEZİLECEK YERLER */}
      {subTab === "places" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button
            variant="primary"
            fullWidth
            icon="plus"
            onClick={() => setSheetKind("places")}
          >
            Gezilecek Yer Ekle
          </Button>

          {activePlaces.length === 0 ? (
            <EmptyState
              icon="map-pin"
              title="Gezi listeniz boş"
              description="Bir sahil kasabası, bir müze ya da köşedeki o kafe… İlk durağımız neresi olsun?"
              actionLabel="İlk durağımızı ekle"
              onAction={() => setSheetKind("places")}
            />
          ) : (
            activePlaces.map((place) => (
              <Surface
                key={place.id}
                id={notificationTargetId("places", place.id)}
                radius={radii.card}
                padding={16}
                background={place.visited ? colors.mintSoft : colors.surface}
              >
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        flex: 1,
                        minWidth: 0,
                        overflowWrap: "anywhere",
                      }}
                    >
                      <div
                        style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
                      >
                        <Badge
                          label={PLACE_CAT_LABELS[place.category]}
                          background={colors.coralSoft}
                          color={colors.primary}
                        />
                        <Badge partner={place.addedBy} />
                      </div>
                      <h3
                        style={{
                          margin: "2px 0 0",
                          fontSize: 16,
                          fontWeight: 800,
                          color: colors.ink,
                        }}
                      >
                        {place.name}
                      </h3>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 700,
                          color: colors.textSecondary,
                        }}
                      >
                        {place.city}
                      </span>
                    </div>

                    <Squircle
                      as="button"
                      type="button"
                      radius={16}
                      background={colors.surface}
                      className="icon-button"
                      aria-label="Yeri sil"
                      onClick={() => deletePlace(place.id)}
                    >
                      <Icon name="trash" size={18} />
                    </Squircle>
                  </div>

                  {place.note && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        lineHeight: 1.6,
                        color: colors.textSecondary,
                      }}
                    >
                      <LinkifiedText text={place.note} />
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
                      {place.visited ? "Gidildi" : "Buraya gittik"}
                    </Button>
                    <Squircle
                      as="a"
                      radius={20}
                      background={colors.primarySoft}
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${place.name} ${place.city}`)}`}
                      target={typeof navigator !== "undefined" && /ADSEAndroid\//i.test(navigator.userAgent) ? "_self" : "_blank"}
                      rel="noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 6,
                        padding: "0 14px",
                        minHeight: 44,
                        color: colors.primary,
                        fontSize: 12,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      <Icon name="map-pin" size={15} />
                      <span>Harita</span>
                    </Squircle>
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
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            <Button
              variant="primary"
              fullWidth
              icon="plus"
              onClick={() => setSheetKind("foods")}
              style={{ padding: "10px 12px", whiteSpace: "nowrap" }}
            >
              Lezzet Ekle
            </Button>
            <Button variant="secondary" fullWidth icon="dice" onClick={pickRandomFood} style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
              Ne Yesek?
            </Button>
          </div>

          {randomFood && (
            <Surface
              background={colors.coralSoft}
              radius={radii.lg}
              padding={14}
            >
              <span
                style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}
              >
                Bugün {randomFood.name} deneyelim{randomFood.placeName ? ` · ${randomFood.placeName}` : ""}
              </span>
            </Surface>
          )}

          {activeFoods.length === 0 ? (
            <EmptyState
              icon="utensils"
              title="İlk lokmamız ne olsun?"
              description="Birlikte deneyeceğimiz tatlıyı, kahveyi veya evde pişireceğimiz tarifi buraya bırakalım."
              actionLabel="Bir lezzet ekle"
              onAction={() => setSheetKind("foods")}
            />
          ) : (
            activeFoods.map((food) => {
              const myRate = food.ratings[me] ?? 0;
              return (
                <Surface
                  key={food.id}
                  id={notificationTargetId("foods", food.id)}
                  radius={radii.card}
                  padding={16}
                  background={food.tried ? colors.mintSoft : colors.surface}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: 10,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                          flex: 1,
                          minWidth: 0,
                          overflowWrap: "anywhere",
                        }}
                      >
                        <div
                          style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
                        >
                          <Badge
                            label={FOOD_CAT_LABELS[food.category]}
                            background={colors.goldSoft}
                            color={colors.ink}
                          />
                          <Badge partner={food.addedBy} />
                        </div>
                        <h3
                          style={{
                            margin: "2px 0 0",
                            fontSize: 16,
                            fontWeight: 800,
                            color: colors.ink,
                          }}
                        >
                          {food.name}
                        </h3>
                        {food.placeName && (
                          <span
                            style={{
                              fontSize: 13,
                              fontWeight: 600,
                              color: colors.textSecondary,
                            }}
                          >
                            Mekan: {food.placeName}
                          </span>
                        )}
                      </div>
                      <Squircle
                        as="button"
                        type="button"
                        radius={16}
                        background={colors.surface}
                        className="icon-button"
                        aria-label="Yemeği sil"
                        onClick={() => deleteFood(food.id)}
                      >
                        <Icon name="trash" size={18} />
                      </Squircle>
                    </div>

                    {food.note && (
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          lineHeight: 1.6,
                          color: colors.textSecondary,
                        }}
                      >
                        <LinkifiedText text={food.note} />
                      </p>
                    )}

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div role="group" aria-label="Senin puanın" style={{
                        display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6,
                      }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>Puanın</span>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", width: "min(220px, 100%)" }}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => rateFood(food.id, star)}
                              aria-label={`${food.name} · ${star} yıldız ver`}
                              aria-pressed={myRate === star}
                              style={{ width: "100%", height: 44, padding: 0, display: "grid", placeItems: "center" }}
                            >
                              <Icon name="star" size={22} muted={star > myRate} />
                            </button>
                          ))}
                        </div>
                      </div>

                      <span
                        style={{ fontSize: 12, color: colors.textSecondary }}
                      >
                        {partners.adil.name} {food.ratings.adil || "—"} ★ · {partners.sevgi.name}{" "}
                        {food.ratings.sevgi || "—"} ★
                      </span>
                      <Button
                        variant={food.tried ? "secondary" : "ghost"}
                        size="sm"
                        icon="check"
                        onClick={() => toggleFoodTried(food.id)}
                      >
                        {food.tried ? "Denendi" : "Denedik"}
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
          <Button
            variant="primary"
            fullWidth
            icon="plus"
            onClick={() => setSheetKind("dates")}
          >
            Özel Gün Ekle
          </Button>
          {activeDates.length === 0 && (
            <EmptyState
              icon="calendar"
              title="Bekleyecek güzel günlerimiz var"
              description="İlk buluşma, doğum günü veya bir sonraki kavuşma… Önemli tarihleri burada saklayalım."
              actionLabel="Özel gün ekle"
              onAction={() => setSheetKind("dates")}
            />
          )}

          {activeDates.map((item) => {
            const left = daysUntilNextOccurrence(item.date, item.repeatYearly);
            return (
              <Surface key={item.id} id={notificationTargetId("dates", item.id)} radius={radii.card} padding={16}>
                <div className="special-date-row">
                  <Squircle
                    radius={radii.md}
                    background={colors.roseSoft}
                    style={{
                      width: 46,
                      height: 46,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name="calendar" size={24} />
                  </Squircle>
                  <div className="special-date-copy">
                    <span className="special-date-title">{item.title}</span>
                    <div className="special-date-details">
                      <span>
                        {item.omitYear ? new Date(`${item.date}T12:00:00`).toLocaleDateString("tr-TR", { day: "numeric", month: "long" }) : formatShortDate(item.date)} ·{" "}
                        {item.repeatYearly ? "Her yıl" : "Tek sefer"}
                      </span>
                      <Badge
                        label={
                          left === 0
                            ? "Bugün!"
                            : left > 0
                              ? `${left} gün`
                              : "Geçti"
                        }
                        background={left === 0 ? colors.mintSoft : colors.primarySoft}
                        color={left === 0 ? colors.green : colors.primary}
                      />
                    </div>
                  </div>
                  <Squircle
                    as="button"
                    type="button"
                    radius={16}
                    background={colors.surface}
                    className="icon-button"
                    aria-label={`${item.title} tarihini sil`}
                    onClick={() => deleteSpecialDate(item.id)}
                  >
                    <Icon name="trash" size={17} />
                  </Squircle>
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
                label={`${partners[me].name}, içinden geçenleri yaz`}
                placeholder="Bugün seni düşündüm, çünkü..."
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
                Kalbinden bir not bırak
              </Button>
            </div>
          </Surface>

          {activeNotes.length === 0 && (
            <EmptyState
              icon="note"
              title="Bu köşe sadece ikimizin"
              description="Küçük bir iltifat, içten bir teşekkür ya da sebepsiz bir seni seviyorum… İlk notunu yukarıya yaz."
            />
          )}
          {activeNotes.map((n) => (
            <Surface
              key={n.id}
              id={notificationTargetId("notes", n.id)}
              radius={radii.lg}
              padding={16}
              background={
                n.author === "adil" ? colors.primarySoft : colors.roseSoft
              }
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      flex: 1,
                      minWidth: 0,
                      flexWrap: "wrap",
                    }}
                  >
                    <Badge partner={n.author} />
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: colors.textSecondary,
                      }}
                    >
                      {formatShortDate(n.createdAt)}
                    </span>
                  </div>
                  <Squircle
                    as="button"
                    type="button"
                    radius={16}
                    background={colors.surface}
                    className="icon-button"
                    aria-label="Notu sil"
                    onClick={() => deleteLoveNote(n.id)}
                  >
                    <Icon name="trash" size={16} />
                  </Squircle>
                </div>
                <p
                  style={{
                    margin: 0,
                    fontSize: 15,
                    fontWeight: 600,
                    lineHeight: 1.7,
                    color: colors.ink,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                  }}
                >
                  <LinkifiedText text={n.text} />
                </p>
                <NoteReactions note={n} />
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Yer Ekleme Sheet */}
      <BottomSheet
        open={sheetKind === "places"}
        title="Gezilecek Yeni Yer"
        onClose={() => setSheetKind(null)}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["doga", "kafe", "muze", "tatil", "manzara"] as const).map(
            (cat) => (
              <Pill
                key={cat}
                label={PLACE_CAT_LABELS[cat]}
                selected={placeCat === cat}
                onClick={() => setPlaceCat(cat)}
              />
            ),
          )}
        </div>
        <Input
          label="Mekan / Yer Adı"
          placeholder="Örn: Salda Gölü"
          value={placeName}
          onChange={setPlaceName}
        />
        <Input
          label="Şehir / Semt"
          placeholder="Örn: Burdur"
          value={placeCity}
          onChange={setPlaceCity}
        />
        <Input
          multiline
          rows={2}
          label="Not"
          placeholder="Ne zaman ve ne yapalım?"
          value={placeNote}
          onChange={setPlaceNote}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!placeName.trim()) {
              notify("Yer adını yazın.", "danger");
              return;
            }
            addPlace({
              name: placeName,
              city: placeCity || "Türkiye",
              category: placeCat,
              note: placeNote,
            });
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
          {(["aksam", "tatli", "kahve", "sokak", "evde"] as const).map(
            (cat) => (
              <Pill
                key={cat}
                label={FOOD_CAT_LABELS[cat]}
                selected={foodCat === cat}
                onClick={() => setFoodCat(cat)}
              />
            ),
          )}
        </div>
        <Input
          label="Yemek veya Tatlı Adı"
          placeholder="Örn: Fıstıklı Katmer"
          value={foodName}
          onChange={setFoodName}
        />
        <Input
          label="Mekan / Ev"
          placeholder="Örn: Gaziantep Mutfağı"
          value={foodPlace}
          onChange={setFoodPlace}
        />
        <Input
          multiline
          rows={2}
          label="Not"
          placeholder="Ekstra detay..."
          value={foodNote}
          onChange={setFoodNote}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!foodName.trim()) {
              notify("Yemek adını yazın.", "danger");
              return;
            }
            addFood({
              name: foodName,
              placeName: foodPlace,
              category: foodCat,
              note: foodNote,
            });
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
        <Input
          label="Başlık"
          placeholder="Örn: Doğum günü"
          value={dateTitle}
          onChange={setDateTitle}
        />
        <Input
          variant="date"
          scopeKey={dateScope}
          label="Tarih"
          value={dateIso}
          onChange={setDateIso}
        />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Pill
            label="Her Yıl Tekrarla"
            selected={dateYearly}
            onClick={() => setDateYearly(true)}
          />
          <Pill
            label="Tek Seferlik"
            selected={!dateYearly}
            onClick={() => setDateYearly(false)}
          />
        </div>
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (
              !dateTitle.trim() ||
              !dateIso ||
              !Number.isFinite(new Date(`${dateIso}T12:00:00`).getTime())
            ) {
              notify("Bir başlık ve geçerli tarih seçin.", "danger");
              return;
            }
            addSpecialDate({
              title: dateTitle,
              date: dateIso,
              repeatYearly: dateYearly,
              icon: "calendar",
            });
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

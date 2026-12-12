import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import type {
  ActivityCategory,
  FoodCategory,
  PlaceCategory,
} from "@shared/types";
import { isPoemText } from "@/utils/poetry";
import { isMusicText } from "@/utils/music";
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
import { MusicLibrary } from "@/components/organisms/MusicLibrary";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { daysUntilNextOccurrence, formatShortDate } from "@/utils/format";

type ExploreSubTab = "activities" | "places" | "foods" | "dates" | "notes" | "music";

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
  const cloud = useCloudAccount();
  const dateScope = JSON.stringify([
    cloud.config?.url,
    cloud.user?.id ?? cloud.offlineWorld?.userId,
    cloud.room?.id ?? cloud.offlineWorld?.roomId,
  ]);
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
    notificationDestination,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const destinationTab = (category?: string): ExploreSubTab =>
    (["activities", "places", "foods", "dates", "notes", "music"] as string[]).includes(category ?? "") ? category as ExploreSubTab : "activities";
  const [subTab, setSubTab] = useState<ExploreSubTab>(() => destinationTab(notificationDestination?.category));
  const [actFilter, setActFilter] = useState<ActivityCategory | "all">("all");
  const [randomAct, setRandomAct] = useState<string | null>(null);
  const [randomFood, setRandomFood] = useState<string | null>(null);
  useEffect(() => {
    if (!notificationDestination) return;
    setSubTab(destinationTab(notificationDestination.category));
    setActFilter("all");
    setRandomAct(null);
    setRandomFood(null);
  }, [notificationDestination]);

  const [sheetKind, setSheetKind] = useState<Exclude<ExploreSubTab, "music"> | null>(null);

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
  const [dateIso, setDateIso] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  });
  const [dateYearly, setDateYearly] = useState(true);

  const [noteDraft, setNoteDraft] = useState("");

  const activeActivities = useMemo(
    () => state.activities.filter((a) => !a.deleted),
    [state.activities],
  );
  const filteredActivities = useMemo(
    () =>
      (actFilter === "all"
        ? activeActivities
        : activeActivities.filter((a) => a.category === actFilter)
      )
        .slice()
        .sort((a, b) => Number(a.completed) - Number(b.completed)),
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
    () => state.loveNotes.filter((n) => !n.deleted && !isPoemText(n.text) && !isMusicText(n.text)),
    [state.loveNotes],
  );
  const targetCategory = ["activities", "places", "foods", "dates", "notes"].includes(notificationDestination?.category ?? "")
    ? notificationDestination!.category : "";
  const targetItems = { activities: activeActivities, places: activePlaces, foods: activeFoods, dates: activeDates, notes: activeNotes };
  const targetExists = (targetItems[targetCategory as keyof typeof targetItems] ?? []).some((item) => item.id === notificationDestination?.entityId);
  const missingTarget = useNotificationTarget(notificationDestination, targetCategory, targetExists,
    subTab === destinationTab(targetCategory) && (targetCategory !== "activities" || actFilter === "all"));

  function pickRandomActivity() {
    const pool = activeActivities.filter((a) => !a.completed);
    if (pool.length === 0) {
      notify(
        "Tüm aktiviteleri tamamladınız! Yeni fikir ekleyebilirsiniz.",
        "success",
      );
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

      {/* 1. AKTİVİTELER */}
      {subTab === "activities" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Surface
            background={colors.lavenderSoft}
            radius={radii.card}
            padding={20}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <span
                  style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}
                >
                  {completedActCount} güzel anı biriktirdik
                </span>
                <Icon name="heart" size={20} />
              </div>
              <ProgressBar
                value={completedActCount}
                max={activeActivities.length}
                color={colors.lavender}
                trackColor={colors.surface}
              />
              {randomAct && (
                <Squircle
                  radius={radii.md}
                  background={colors.surface}
                  style={{ padding: 12 }}
                >
                  <span
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      lineHeight: 1.6,
                      color: colors.ink,
                    }}
                  >
                    Bugün bunu deneyelim: {randomAct}
                  </span>
                </Squircle>
              )}
              <div style={{ display: "flex", gap: 8 }}>
                <Button
                  variant="primary"
                  size="sm"
                  icon="plus"
                  fullWidth
                  onClick={() => setSheetKind("activities")}
                >
                  Fikir Ekle
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="shuffle"
                  fullWidth
                  onClick={pickRandomActivity}
                >
                  Bir fikir seç
                </Button>
              </div>
            </div>
          </Surface>

          <div
            style={{ display: "flex", gap: 6, overflowX: "auto" }}
            className="no-scrollbar"
          >
            {(["all", "evde", "disarida", "romantik", "yaratici"] as const).map(
              (cat) => (
                <Pill
                  key={cat}
                  label={ACTIVITY_CAT_LABELS[cat]}
                  selected={actFilter === cat}
                  onClick={() => setActFilter(cat)}
                />
              ),
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filteredActivities.length === 0 && (
              <EmptyState
                icon="spark"
                title="Buraya bir fikir yakışır"
                description="İkinizin de seveceği küçük bir plan ekleyin."
                actionLabel="Fikir ekle"
                onAction={() => setSheetKind("activities")}
              />
            )}
            {filteredActivities.map((act) => (
              <Surface
                key={act.id}
                id={notificationTargetId("activities", act.id)}
                radius={radii.lg}
                padding={18}
                background={act.completed ? colors.mintSoft : colors.surface}
              >
                <div
                  style={{ display: "flex", alignItems: "flex-start", gap: 12 }}
                >
                  <Squircle
                    as="button"
                    onClick={() => toggleActivityCompleted(act.id)}
                    aria-label={`${act.title}: ${act.completed ? "tamamlandı işaretini kaldır" : "tamamlandı işaretle"}`}
                    aria-pressed={act.completed}
                    radius={radii.sm}
                    background={act.completed ? colors.mint : colors.surfaceAlt}
                    style={{
                      width: 44,
                      height: 44,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    <Icon name="check" size={20} muted={!act.completed} />
                  </Squircle>

                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflowWrap: "anywhere",
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        flexWrap: "wrap",
                      }}
                    >
                      <Badge
                        label={ACTIVITY_CAT_LABELS[act.category]}
                        background={
                          act.category === "romantik"
                            ? colors.roseSoft
                            : act.category === "disarida"
                              ? colors.mintSoft
                              : act.category === "yaratici"
                                ? colors.lavenderSoft
                                : colors.goldSoft
                        }
                        color={colors.ink}
                      />
                      {act.completedAt && (
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: colors.green,
                          }}
                        >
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
                    <span
                      style={{
                        fontSize: 13,
                        lineHeight: 1.6,
                        color: colors.textSecondary,
                      }}
                    >
                      {act.description}
                    </span>
                  </div>

                  {act.addedBy !== "sistem" && (
                    <Squircle
                      as="button"
                      type="button"
                      radius={16}
                      background={colors.surface}
                      className="icon-button"
                      aria-label="Aktiviteyi sil"
                      onClick={() => deleteActivity(act.id)}
                    >
                      <Icon name="trash" size={17} />
                    </Squircle>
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
                    <Squircle
                      as="a"
                      radius={20}
                      background={colors.primarySoft}
                      href={`https://maps.google.com/?q=${encodeURIComponent(`${place.name} ${place.city}`)}`}
                      target="_blank"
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
                Bugünkü lezzet önerisi: {randomFood}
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
                        {food.note}
                      </p>
                    )}

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 700,
                            color: colors.ink,
                          }}
                        >
                          {partners[me].name}:
                        </span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => rateFood(food.id, star)}
                            aria-label={`${food.name}: ${star} yıldız ver`}
                            aria-pressed={myRate === star}
                            style={{
                              width: 44,
                              height: 44,
                              padding: 0,
                              display: "grid",
                              placeItems: "center",
                            }}
                          >
                            <Icon name="star" size={22} muted={star > myRate} />
                          </button>
                        ))}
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
          {(["evde", "disarida", "romantik", "yaratici"] as const).map(
            (cat) => (
              <Pill
                key={cat}
                label={ACTIVITY_CAT_LABELS[cat]}
                selected={actCat === cat}
                onClick={() => setActCat(cat)}
              />
            ),
          )}
        </div>
        <Input
          label="Aktivite Adı"
          placeholder="Örn: Sahilde Termos Kahve"
          value={actTitle}
          onChange={setActTitle}
        />
        <Input
          multiline
          rows={2}
          label="Detay"
          placeholder="Nasıl yapacağız?"
          value={actDesc}
          onChange={setActDesc}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            if (!actTitle.trim()) {
              notify("Başlık girin.", "danger");
              return;
            }
            addActivity({
              title: actTitle,
              description: actDesc,
              category: actCat,
            });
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
        <div style={{ display: "flex", gap: 8 }}>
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

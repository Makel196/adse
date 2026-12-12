import { useEffect, useMemo, useState } from "react";
import { MOOD_OPTIONS, PARTNERS } from "@shared/constants";
import type { MoodType } from "@shared/types";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { SectionTitle } from "@/components/molecules/SectionTitle";
import { StatCard } from "@/components/molecules/StatCard";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import {
  daysBetween,
  daysUntilNextOccurrence,
  formatCurrencyTRY,
  getCurrentMonthKey,
} from "@/utils/format";

/**
 * Ana ekran ("Biz"): gün sayacı, canlı ruh halleri, özet kartlar ve hızlı sürpriz öneri.
 * Path: src/components/screens/HomeScreen/HomeScreen.tsx
 */
export function HomeScreen() {
  const {
    state,
    activePartner,
    setActiveTab,
    updateMood,
    sendMissYouPing,
    addLoveNote,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const myStatus = state.partnerStatuses[me];
  const [moodSheetOpen, setMoodSheetOpen] = useState(false);
  const [moodDraft, setMoodDraft] = useState<MoodType>(myStatus.mood);
  const [messageDraft, setMessageDraft] = useState(myStatus.message);

  useEffect(() => {
    setMoodDraft(myStatus.mood);
    setMessageDraft(myStatus.message);
  }, [me, myStatus.mood, myStatus.message]);
  const [noteInput, setNoteInput] = useState("");
  const [surprisePick, setSurprisePick] = useState<string | null>(null);

  const togetherDays = daysBetween(state.relationshipStartDate);
  const monthKey = getCurrentMonthKey();

  const monthlySavingsTotal = useMemo(
    () =>
      state.savingEntries
        .filter((e) => !e.deleted && e.monthKey === monthKey)
        .reduce((sum, e) => sum + e.amount, 0),
    [state.savingEntries, monthKey],
  );

  const pendingMoviesCount = useMemo(
    () =>
      state.movies.filter((m) => !m.deleted && m.status !== "watched").length,
    [state.movies],
  );

  const activeActivities = useMemo(
    () => state.activities.filter((a) => !a.deleted),
    [state.activities],
  );
  const doneActivitiesCount = activeActivities.filter((a) => a.completed).length;

  const scores = useMemo(() => {
    let adil = state.bonusPoints.adil ?? 0;
    let sevgi = state.bonusPoints.sevgi ?? 0;
    for (const ch of state.challenges) {
      if (ch.deleted) continue;
      adil += ch.scores.adil;
      sevgi += ch.scores.sevgi;
    }
    return { adil, sevgi };
  }, [state.bonusPoints, state.challenges]);

  const nearestEvent = useMemo(() => {
    const activeDates = state.specialDates.filter((d) => !d.deleted);
    if (activeDates.length === 0) return null;
    const mapped = activeDates
      .map((d) => ({
        ...d,
        remaining: daysUntilNextOccurrence(d.date, d.repeatYearly),
      }))
      .filter((d) => d.remaining >= 0)
      .sort((a, b) => a.remaining - b.remaining);
    return mapped[0] ?? null;
  }, [state.specialDates]);

  const latestNote = useMemo(
    () => state.loveNotes.find((n) => !n.deleted) ?? null,
    [state.loveNotes],
  );

  function pickTodaySurprise() {
    const pool: string[] = [];
    for (const m of state.movies) {
      if (!m.deleted && m.status === "watchlist") {
        pool.push(`Film gecesi: "${m.title}" izleyelim!`);
      }
    }
    for (const a of state.activities) {
      if (!a.deleted && !a.completed) {
        pool.push(`Aktivite: ${a.title}`);
      }
    }
    for (const f of state.foods) {
      if (!f.deleted && !f.tried) {
        pool.push(`Lezzet: ${f.name} (${f.placeName})`);
      }
    }
    if (pool.length === 0) {
      setSurprisePick("Birbirinize tatlı bir sesli not bırakıp günün özetini konuşun!");
      return;
    }
    setSurprisePick(pool[Math.floor(Math.random() * pool.length)]);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Hero Birliktelik Kartı */}
      <Squircle
        radius={radii.card}
        background={colors.ink}
        style={{
          padding: 20,
          color: colors.white,
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            right: -24,
            top: -24,
            width: 120,
            height: 120,
            borderRadius: "999px",
            background: "rgba(199, 239, 223, 0.14)",
            pointerEvents: "none",
          }}
        />
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: -20,
            bottom: -36,
            width: 110,
            height: 110,
            borderRadius: "999px",
            background: "rgba(255, 118, 92, 0.16)",
            pointerEvents: "none",
          }}
        />

        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <Squircle
              radius={radii.xs}
              background="rgba(255,255,255,0.12)"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 10px",
              }}
            >
              <Icon name="heart" size={14} />
              <span style={{ fontSize: 11, fontWeight: 700, color: colors.mint }}>
                ADİL &amp; SEVGİ
              </span>
            </Squircle>

            {nearestEvent && (
              <span style={{ fontSize: 11, fontWeight: 700, color: colors.onDarkMuted }}>
                {nearestEvent.title}:{" "}
                {nearestEvent.remaining === 0 ? "Bugün!" : `${nearestEvent.remaining} gün`}
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span
              style={{
                fontSize: 38,
                fontWeight: 800,
                letterSpacing: "-1.5px",
                lineHeight: 1,
              }}
            >
              {togetherDays}
            </span>
            <span style={{ fontSize: 16, fontWeight: 700, color: colors.mint }}>
              Gündür Birlikte
            </span>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button
              variant="secondary"
              size="sm"
              icon="heart"
              onClick={sendMissYouPing}
            >
              Seni Özledim
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon="smile"
              onClick={() => {
                setMoodDraft(myStatus.mood);
                setMessageDraft(myStatus.message);
                setMoodSheetOpen(true);
              }}
              style={{
                background: "rgba(255,255,255,0.12)",
                color: colors.white,
                borderColor: "rgba(255,255,255,0.22)",
              }}
            >
              Modunu Güncelle
            </Button>
          </div>
        </div>
      </Squircle>

      {/* İkimizin Anlık Ruh Hali */}
      <SectionTitle
        title="Şu An Nasıl Hissediyoruz?"
        subtitle="Modunu değiştir, sevgilin anında görsün"
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {(["adil", "sevgi"] as const).map((id) => {
          const status = state.partnerStatuses[id];
          const moodObj =
            MOOD_OPTIONS.find((m) => m.id === status.mood) ?? MOOD_OPTIONS[0];
          const isMe = id === me;
          return (
            <Surface
              key={id}
              onClick={
                isMe
                  ? () => {
                      setMoodDraft(status.mood);
                      setMessageDraft(status.message);
                      setMoodSheetOpen(true);
                    }
                  : undefined
              }
              radius={radii.lg}
              padding={14}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <Badge partner={id} />
                  <Squircle
                    radius={radii.xs}
                    background={moodObj.soft}
                    style={{
                      width: 30,
                      height: 30,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon name={moodObj.icon} size={18} />
                  </Squircle>
                </div>
                <span style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
                  {moodObj.label}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    lineHeight: 1.4,
                    color: colors.textSecondary,
                    minHeight: 30,
                  }}
                >
                  {status.message || "Henüz not eklenmedi"}
                </span>
              </div>
            </Surface>
          );
        })}
      </div>

      {/* 2x2 Hızlı Özet Grid */}
      <SectionTitle title="Ortak Özetimiz" />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <StatCard
          icon="piggy"
          iconBg={colors.coralSoft}
          value={formatCurrencyTRY(monthlySavingsTotal)}
          label="Bu Ay Birikim"
          hint="Kumbaraya git"
          onClick={() => setActiveTab("savings")}
        />
        <StatCard
          icon="film"
          iconBg={colors.primarySoft}
          value={`${pendingMoviesCount} içerik`}
          label="İzleme Listesi"
          hint="Sıradakini seç"
          onClick={() => setActiveTab("movies")}
        />
        <StatCard
          icon="trophy"
          iconBg={colors.goldSoft}
          value={`${scores.adil} - ${scores.sevgi}`}
          label="Adil vs Sevgi"
          hint="Yarışa katıl"
          onClick={() => setActiveTab("games")}
        />
        <StatCard
          icon="compass"
          iconBg={colors.mintSoft}
          value={`${doneActivitiesCount} / ${activeActivities.length}`}
          label="Sevgili Aktiviteleri"
          hint="Keşfet & planla"
          onClick={() => setActiveTab("explore")}
        />
      </div>

      {/* Bugün Ne Yapsak? */}
      <Surface background={colors.coralSoft} radius={radii.card} padding={18}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
                Bugün Ne Yapsak?
              </span>
              <span style={{ fontSize: 12, color: colors.textSecondary }}>
                Listelerinizden tek dokunuşla ortak fikir çek
              </span>
            </div>
            <Icon name="spark" size={24} />
          </div>

          {surprisePick && (
            <Squircle radius={radii.md} background={colors.surface} style={{ padding: 12 }}>
              <span style={{ fontSize: 13, fontWeight: 800, color: colors.ink }}>
                {surprisePick}
              </span>
            </Squircle>
          )}

          <Button variant="primary" size="md" icon="shuffle" fullWidth onClick={pickTodaySurprise}>
            Sürpriz Fikir Çek
          </Button>
        </div>
      </Surface>

      {/* Son Aşk Notu & Hızlı Not Bırak */}
      <Surface radius={radii.card} padding={18}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <SectionTitle
            title="Son Aşk Notumuz"
            actionLabel="Tümü"
            onAction={() => setActiveTab("explore")}
          />

          {latestNote && (
            <Squircle radius={radii.md} background={colors.roseSoft} style={{ padding: 14 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <Badge partner={latestNote.author} />
                <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5, color: colors.ink }}>
                  &ldquo;{latestNote.text}&rdquo;
                </span>
              </div>
            </Squircle>
          )}

          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <Input
              placeholder={`${PARTNERS[me].name} olarak tatlı bir not yaz...`}
              value={noteInput}
              onChange={setNoteInput}
            />
            <Button
              variant="secondary"
              size="md"
              icon="heart"
              onClick={() => {
                if (!noteInput.trim()) return;
                addLoveNote(noteInput);
                setNoteInput("");
              }}
            >
              Gönder
            </Button>
          </div>
        </div>
      </Surface>

      {/* Ruh Hali Güncelleme Sheet */}
      <BottomSheet
        open={moodSheetOpen}
        title={`${PARTNERS[me].name} — Ruh Halin`}
        onClose={() => setMoodSheetOpen(false)}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {MOOD_OPTIONS.map((m) => {
            const active = moodDraft === m.id;
            return (
              <Squircle
                key={m.id}
                as="button"
                onClick={() => setMoodDraft(m.id)}
                radius={radii.md}
                background={active ? m.soft : colors.surfaceAlt}
                borderColor={active ? m.color : colors.border}
                borderWidth={active ? 2 : 1}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "10px 12px",
                  fontSize: 12,
                  fontWeight: 700,
                  color: colors.ink,
                }}
              >
                <Icon name={m.icon} size={20} />
                <span>{m.label}</span>
              </Squircle>
            );
          })}
        </div>

        <Input
          label="Kısa Mesajın"
          placeholder="Örn: Akşam seni bekliyorum!"
          value={messageDraft}
          onChange={setMessageDraft}
        />

        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={() => {
            updateMood(moodDraft, messageDraft);
            setMoodSheetOpen(false);
          }}
        >
          Kaydet ve Paylaş
        </Button>
      </BottomSheet>
    </div>
  );
}

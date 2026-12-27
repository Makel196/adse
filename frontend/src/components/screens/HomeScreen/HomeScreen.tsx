import { getPartners, getCoupleName } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import { LEGACY_STARTER_TIMESTAMP, MOOD_OPTIONS } from "@shared/constants";
import type { MoodType } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { CoupleArt } from "@/components/atoms/CoupleArt";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { NoteReactions } from "@/components/molecules/NoteReactions";
import { formatTotals } from "@/utils/money";
import { noteWrittenAt } from "@/utils/reactions";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { SectionTitle } from "@/components/molecules/SectionTitle";
import { PresenceBadge } from "@/components/molecules/PresenceBadge";
import { PoetryCorner } from "@/components/organisms/PoetryCorner";
import { isPoemText } from "@/utils/poetry";
import { isMusicText } from "@/utils/music";
import { activityIdeas, hasActivity, type ActivityIdea } from "@/utils/activityIdeas";
import type { TabId } from "@/constants/navigation";
import { useAppStore } from "@/hooks/useAppStore";
import { colors, radii } from "@/constants/theme";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import {
  daysBetween,
  daysUntilNextOccurrence,
  formatShortDate,
  getCurrentMonthKey,
} from "@/utils/format";

const moodBackgrounds: Record<MoodType, string> = {
  mutlu: colors.mintSoft, ozledim: colors.roseSoft, romantik: colors.coralSoft,
  enerjik: colors.goldSoft, sakin: colors.primarySoft, yorgun: colors.lavenderSoft,
};

export function HomeScreen() {
  const cloud = useCloudAccount();
  const {
    state,
    activePartner,
    setActiveTab,
    updateMood,
    sendMissYouPing,
    addLoveNote,
    addActivity,
    setSyncSheetOpen,
  } = useAppStore();
  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const myStatus = state.partnerStatuses[me];
  const [moodOpen, setMoodOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [moodDraft, setMoodDraft] = useState<MoodType>(myStatus.mood);
  const [messageDraft, setMessageDraft] = useState(myStatus.message);
  const [noteInput, setNoteInput] = useState("");
  const [surprise, setSurprise] = useState<string | ActivityIdea | null>(null);
  const suggestedIdea = typeof surprise === "object" ? surprise : null;
  useEffect(() => {
    setMoodDraft(myStatus.mood);
    setMessageDraft(myStatus.message);
  }, [me, myStatus.mood, myStatus.message]);
  const month = getCurrentMonthKey();
  const hasStartDate =
    !!state.relationshipStartDate &&
    Number.isFinite(Date.parse(state.relationshipStartDate));
  const saved = formatTotals(state.savingEntries.filter((e) => !e.deleted && e.monthKey === month));
  const movieCount = state.movies.filter(
    (m) => !m.deleted && m.status !== "watched",
  ).length;
  const placeCount = state.places.filter(
    (p) => !p.deleted && !p.visited,
  ).length;
  const nearestEvent = useMemo(
    () =>
      state.specialDates
        .filter((d) => !d.deleted)
        .map((d) => ({
          ...d,
          remaining: daysUntilNextOccurrence(d.date, d.repeatYearly),
        }))
        .filter((d) => d.remaining >= 0)
        .sort((a, b) => a.remaining - b.remaining)[0],
    [state.specialDates],
  );
  const storyIds = [
    "milestone-first-seen",
    "milestone-first-talk",
    "milestone-relationship",
    "birthday-adil",
    "birthday-sevgi",
  ];
  const storyDates = state.specialDates
    .filter((date) => !date.deleted)
    .sort((a, b) => {
      const aIndex = storyIds.indexOf(a.id);
      const bIndex = storyIds.indexOf(b.id);
      return (aIndex < 0 ? storyIds.length : aIndex) - (bIndex < 0 ? storyIds.length : bIndex) || a.date.localeCompare(b.date);
    });
  const latestNote = [...state.loveNotes]
    .filter((n) => !n.deleted && !isPoemText(n.text) && !isMusicText(n.text))
    .sort((a, b) => noteWrittenAt(b) - noteWrittenAt(a))[0];
  const shortcuts: {
    tab: TabId;
    icon: IconName;
    title: string;
    text: string;
    color: string;
    detail: string;
  }[] = [
    {
      tab: "movies",
      icon: "film",
      title: "Birlikte izleyelim",
      text: `${movieCount} güzel hikâye sırada`,
      color: colors.cardLavender,
      detail: "Film & dizi listemiz",
    },
    {
      tab: "savings",
      icon: "piggy",
      title: "Hayal kumbarası",
      text: `${saved} bu ay birikti`,
      color: colors.cardMint,
      detail: "Az az, birlikte",
    },
    {
      tab: "games",
      icon: "trophy",
      title: "Tatlı bir rekabet",
      text: "Kaybeden kahve ısmarlar?",
      color: colors.cardGold,
      detail: "Küçük oyunlarımız",
    },
    {
      tab: "explore",
      icon: "compass",
      title: "Birlikte keşfedelim",
      text: `${placeCount} yer bizi bekliyor`,
      color: colors.cardRose,
      detail: "Yerler, tatlar & anılar",
    },
  ];
  function pickSurprise() {
    const pool = [
      ...state.activities
        .filter((a) => !a.deleted && !a.completed)
        .map((a) => a.title),
      ...state.movies
        .filter((m) => !m.deleted && m.status === "watchlist")
        .map((m) => `Bu akşam ${m.title} izleyelim.`),
      ...state.foods
        .filter((f) => !f.deleted && !f.tried)
        .map((f) => `${f.name} deneyelim.`),
    ];
    const previousTitle = suggestedIdea?.title ?? surprise;
    const alternatives = pool.filter((text) => text !== previousTitle);
    const choices = alternatives.length ? alternatives
      : activityIdeas.remote.filter((idea) => idea.title !== previousTitle);
    setSurprise(choices[Math.floor(Math.random() * choices.length)]);
  }
  return (
    <div className="home-page" style={{ overflowWrap: "anywhere" }}>
      <div className="home-greeting">
        <div style={{ minWidth: 0 }}>
          <span className="eyebrow">BUGÜN DE BİRLİKTE</span>
          <h1 style={{ overflowWrap: "anywhere" }}>
            Merhaba, {partners[me].name}
            <span className="greeting-heart"> ♡</span>
          </h1>
        </div>
        <Squircle as="span" radius={12} background={colors.surfaceAlt} className="today-label" style={{ flexShrink: 0 }}>
          {new Date().toLocaleDateString("tr-TR", {
            day: "numeric",
            month: "short",
          })}
        </Squircle>
      </div>
      {cloud.room && cloud.room.members.length < 2 && (
        <Surface background={colors.cardLavender} padding={18}>
          <p style={{ margin: "0 0 12px", fontSize: 13, lineHeight: 1.7 }}>
            {partners[me === "adil" ? "sevgi" : "adil"].name} de geldiğinde filmleriniz,
            şiirleriniz ve bütün planlarınız burada buluşacak.
          </p>
          <Button fullWidth icon="gift" variant="secondary" onClick={() => setSyncSheetOpen(true)}>
            Sevgilini davet et
          </Button>
        </Surface>
      )}
      <Surface
        background={colors.cardPeach}
        padding={22}
        style={{ position: "relative", overflow: "hidden", minHeight: 214 }}
      >
        <div className="together-copy">
          <Squircle as="span" radius={9} background={colors.surfaceRaised} className="together-pill" style={{ maxWidth: "100%" }}>
            <Icon name="heart" size={14} /> <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{getCoupleName(state)}</span>
          </Squircle>
          <div
            className={`together-number ${hasStartDate ? "" : "together-new"}`}
            style={hasStartDate ? undefined : { fontSize: 24, maxWidth: 180 }}
          >
            {hasStartDate ? (
              <>
                {daysBetween(state.relationshipStartDate)}
                <span>gündür</span>
              </>
            ) : (
              <>
                Hikâyemizin<br /><span>ilk günü</span>
              </>
            )}
          </div>
          <h2>
            En sevdiğim yer,
            <br />
            senin yanın.
          </h2>
          <button className="text-link" onClick={() => hasStartDate ? setStoryOpen(true) : setSyncSheetOpen(true)}>
            {hasStartDate ? "Bizim hikâyemiz" : "İlk günümüzü ekle"}{" "}
            <Icon name="chevron-right" size={13} />
          </button>
        </div>
        <div className="together-art">
          <CoupleArt size={194} />
        </div>
      </Surface>
      <div className="miss-you-row">
        <span>
          <Icon name="heart" size={19} /> Mesafeler var, biz varız.
        </span>
        <Squircle as="button" radius={radii.control} background={colors.primarySoft} onClick={sendMissYouPing}>
          Seni özledim <span aria-hidden="true">♡</span>
        </Squircle>
      </div>
      <div className="home-section">
        <SectionTitle title="Bugün kalbin nasıl?" />
        <div className="moods-row">
          {(["adil", "sevgi"] as const).map((id) => {
            const status = state.partnerStatuses[id];
            const hasMood = status.updatedAt > LEGACY_STARTER_TIMESTAMP + 1 || status.message.trim() !== "";
            const mood =
              MOOD_OPTIONS.find((m) => m.id === status.mood) ?? MOOD_OPTIONS[0];
            return (
              <Surface
                key={id}
                padding={14}
                onClick={id === me ? () => setMoodOpen(true) : undefined}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-start",
                  gap: 10,
                }}
              >
                <span className="mood-heading">
                  <Squircle as="span" radius={15} background={moodBackgrounds[mood.id]} className="mood-face">
                    <Icon name={mood.icon} size={26} />
                  </Squircle>
                  <span className="mood-copy">
                    <strong>
                      {partners[id].name}
                      {id === me ? (
                        <span className="you-label"> · sen</span>
                      ) : (
                        ""
                      )}
                    </strong>
                    <span>{hasMood ? mood.label : "Henüz paylaşılmadı"}</span>
                  </span>
                  {id === me && <Icon name="edit" size={14} muted />}
                </span>
                <PresenceBadge partner={id} />
                {status.message && (
                  <span className="mood-message">{status.message}</span>
                )}
              </Surface>
            );
          })}
        </div>
      </div>
      <div className="home-section">
        <SectionTitle title="Biriktirdiğimiz güzellikler" />
        <div className="shortcut-grid">
          {shortcuts.map((s) => (
            <Surface
              key={s.tab}
              background={s.color}
              padding={17}
              onClick={() => setActiveTab(s.tab)}
              style={{
                minHeight: 156,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 7,
              }}
            >
              <div className="shortcut-top">
                <Icon name={s.icon} size={34} />
                <Icon name="chevron-right" size={15} muted />
              </div>
              <strong className="shortcut-title">{s.title}</strong>
              <span className="shortcut-text">{s.text}</span>
              <span className="shortcut-detail">{s.detail}</span>
            </Surface>
          ))}
        </div>
      </div>
      <Surface background={colors.cardLavender} padding={20}>
        <div className="suggestion-heading">
          <Squircle as="span" radius={17} background={colors.surfaceRaised} className="suggestion-icon">
            <Icon name="dice" size={29} />
          </Squircle>
          <div>
            <span className="eyebrow">BİZE BİR FİKİR LAZIM</span>
            <h2>Bugün ne yapsak?</h2>
          </div>
        </div>
        <p className="suggestion-text" aria-live="polite">
          {suggestedIdea ? (
            <><strong>{suggestedIdea.title} · {suggestedIdea.minutes} dk</strong><br />{suggestedIdea.description}</>
          ) : typeof surprise === "string" ? surprise
            : "Biraz sohbet, biraz eğlence, bolca biz. Bugünün küçük planını şansa bırakalım."}
        </p>
        {suggestedIdea && !hasActivity(state.activities, suggestedIdea) && (
          <Button fullWidth icon="plus" style={{ marginBottom: 8 }} onClick={() => addActivity(suggestedIdea)}>
            Planlarımıza ekle
          </Button>
        )}
        <Button variant="ghost" fullWidth icon="shuffle" onClick={pickSurprise}>
          {surprise ? "Bir fikir daha" : "Bizim için bir şey seç"}
        </Button>
      </Surface>
      {nearestEvent && (
        <Surface
          padding={17}
          background={colors.cardGold}
          onClick={() => setActiveTab("explore", { category: "dates", entityId: nearestEvent.id })}
        >
          <div className="event-row">
            <span className="event-icon">
              <Icon name="calendar" size={27} />
            </span>
            <span>
              <span className="eyebrow">TAKVİMİMİZDE</span>
              <strong>{nearestEvent.title}</strong>
            </span>
            <span className="event-count">
              {nearestEvent.remaining === 0 ? (
                "Bugün!"
              ) : (
                <>
                  {nearestEvent.remaining}
                  <small>gün kaldı</small>
                </>
              )}
            </span>
          </div>
        </Surface>
      )}
      <div className="home-section">
        <SectionTitle
          title="Kalbimden sana"
          actionLabel="Tüm notlar"
          onAction={() => setActiveTab("explore", { category: "notes" })}
        />
        <Surface background={colors.cardPoetry} padding={20}>
          {latestNote && (
            <div className="love-note">
              <Icon name="note" size={24} />
              <p>“{latestNote.text}”</p>
              <span>Sevgiyle, {partners[latestNote.author].name}</span>
              <NoteReactions key={latestNote.id} note={latestNote} />
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (noteInput.trim()) {
                addLoveNote(noteInput);
                setNoteInput("");
              }
            }}
            style={{ display: "flex", flexDirection: "column", gap: 10 }}
          >
            <Input
              label="Küçük bir not bırak"
              placeholder="Bugün sana söylemek istediğim…"
              value={noteInput}
              onChange={setNoteInput}
              maxLength={500}
              multiline
              rows={2}
            />
            <Button
              type="submit"
              fullWidth
              icon="heart"
              disabled={!noteInput.trim()}
            >
              Kalbini bırak
            </Button>
          </form>
        </Surface>
      </div>
      <PoetryCorner />
      <p className="home-footer">
        Seninle, en sıradan gün bile güzel. <Icon name="heart" size={13} />
      </p>
      <BottomSheet
        open={storyOpen}
        title="Bizim hikâyemiz"
        onClose={() => setStoryOpen(false)}
      >
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CoupleArt size={190} />
        </div>
        <p
          style={{
            fontSize: 13,
            lineHeight: 1.8,
            textAlign: "center",
            color: colors.textSecondary,
            margin: "0 0 8px",
          }}
        >
          Bazı günler takvimde kalmaz,
          <br />
          kalbimizde kalır.
        </p>
        <div className="story-timeline">
          {storyDates.length === 0 && (
            <p style={{ margin: "0 0 14px", fontSize: 13, lineHeight: 1.8, color: colors.textSecondary, textAlign: "center" }}>
              Hikâyeniz size ait. İlk gününüzü ayarlardan, doğum günlerini ve diğer güzel tarihleri Keşfet → Özel günler alanından ekleyin.
            </p>
          )}
          {storyDates.map((date, index) => (
            <div className="story-event" key={date.id}>
              <Squircle
                as="span"
                radius={radii.control}
                background={[
                  colors.lavenderSoft,
                  colors.cardMint,
                  colors.roseSoft,
                  colors.cardGold,
                  colors.cardPeach,
                ][index] ?? colors.lavenderSoft}
                className={`story-event-icon story-event-${index}`}
              >
                <Icon
                  name={
                    date.icon === "gift"
                      ? "gift"
                      : date.icon === "note"
                        ? "note"
                        : "heart"
                  }
                  size={24}
                />
              </Squircle>
              <span>
                <span className="eyebrow">
                  {date.omitYear
                    ? "HER YIL İYİ Kİ"
                    : date.id === "milestone-relationship"
                      ? "VE BİZ OLDUK"
                      : date.id === "milestone-first-seen" || date.id === "milestone-first-talk"
                        ? "HİKÂYEMİZİN İLKLERİ"
                        : "ÖZEL GÜNÜMÜZ"}
                </span>
                <strong>{date.title}</strong>
                <small>
                  {date.omitYear
                    ? new Date(`${date.date}T12:00:00`).toLocaleDateString(
                        "tr-TR",
                        { day: "numeric", month: "long" },
                      )
                    : formatShortDate(date.date)}
                </small>
              </span>
            </div>
          ))}
        </div>
        <Button
          fullWidth
          variant="secondary"
          icon="calendar"
          onClick={() => {
            setStoryOpen(false);
            setSyncSheetOpen(true);
          }}
        >
          Başlangıç tarihini düzenle
        </Button>
      </BottomSheet>
      <BottomSheet
        open={moodOpen}
        title="Bugün kalbin nasıl?"
        onClose={() => setMoodOpen(false)}
      >
        <div className="mood-options">
          {MOOD_OPTIONS.map((m) => (
            <Squircle
              as="button"
              key={m.id}
              radius={radii.control}
              aria-pressed={moodDraft === m.id}
              className="mood-option"
              background={moodBackgrounds[m.id]}
              borderColor={moodDraft === m.id ? colors.primary : "transparent"}
              borderWidth={2}
              onClick={() => setMoodDraft(m.id)}
            >
              <Icon name={m.icon} size={28} />
              <span>{m.label}</span>
            </Squircle>
          ))}
        </div>
        <Input
          label="Ona bir şey söyle"
          value={messageDraft}
          onChange={setMessageDraft}
          placeholder="Bugün aklımdan geçen…"
          maxLength={160}
          multiline
          rows={2}
        />
        <Button
          icon="heart"
          fullWidth
          onClick={() => {
            updateMood(moodDraft, messageDraft);
            setMoodOpen(false);
          }}
        >
          Ruh halimi paylaş
        </Button>
      </BottomSheet>
    </div>
  );
}

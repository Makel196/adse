import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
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
import { CoupleQuizGame } from "@/components/organisms/CoupleQuizGame";
import { ReflexDuelGame } from "@/components/organisms/ReflexDuelGame";
import { SpinDecisionWheel } from "@/components/organisms/SpinDecisionWheel";
import { WHEEL_CHALLENGES } from "@/constants/quizQuestions";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";

type GameSubTab = "challenges" | "reflex" | "quiz" | "wheel";

/**
 * Tatlı yarışmalar, refleks oyunu, asenkron çift quizi ve görev çarkı ekranı.
 * Path: src/components/screens/GamesScreen/GamesScreen.tsx
 */
export function GamesScreen() {
  const {
    state,
    addChallenge,
    incrementChallengeScore,
    deleteChallenge,
    notify,
    notificationDestination,
  } = useAppStore();
  const partners = getPartners(state);

  const [subTab, setSubTab] = useState<GameSubTab>("challenges");
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [targetScore, setTargetScore] = useState("10");

  const activeChallenges = useMemo(
    () => state.challenges.filter((c) => !c.deleted),
    [state.challenges],
  );
  const targetId = notificationDestination?.category === "games" ? notificationDestination.entityId : undefined;
  const targetQuiz = state.quizRounds.find((round) => round.id === targetId);
  const targetPartner = targetId === "adil" || targetId === "sevgi" ? targetId : null;
  const targetReflex = targetPartner && state.reflexRecords[targetPartner];
  const targetTab: GameSubTab = targetQuiz ? "quiz" : targetReflex ? "reflex" : "challenges";
  useEffect(() => {
    if (notificationDestination?.category === "games") setSubTab(targetTab);
  }, [notificationDestination, targetTab]);
  const missingTarget = useNotificationTarget(notificationDestination, "games",
    !!targetQuiz || !!targetReflex || !!targetPartner || activeChallenges.some((challenge) => challenge.id === targetId), subTab === targetTab);

  const totalScores = useMemo(() => {
    let adil = state.bonusPoints.adil ?? 0;
    let sevgi = state.bonusPoints.sevgi ?? 0;
    for (const c of activeChallenges) {
      adil += c.scores.adil;
      sevgi += c.scores.sevgi;
    }
    return { adil, sevgi };
  }, [activeChallenges, state.bonusPoints]);

  const leader =
    totalScores.adil > totalScores.sevgi
      ? `${partners.adil.name} Önde!`
      : totalScores.sevgi > totalScores.adil
        ? `${partners.sevgi.name} Önde!`
        : "Tam Berabere!";
  const scoreDigits = String(Math.max(totalScores.adil, totalScores.sevgi)).length;
  const scoreSize = Math.max(15, Math.min(38, Math.floor(112 / scoreDigits)));

  function handleAddChallenge() {
    if (!title.trim()) {
      notify("Yarışma adını yazın.", "danger");
      return;
    }
    const target = Number(targetScore);
    if (!Number.isSafeInteger(target) || target < 1 || target > 1000000) {
      notify(
        "Hedef puanı 1 ile 1.000.000 arasında bir tam sayı olmalı.",
        "danger",
      );
      return;
    }
    addChallenge({
      title,
      description: desc || "İlk hedef skora ulaşan kazanır!",
      icon: "trophy",
      targetScore: target,
    });
    setTitle("");
    setDesc("");
    setTargetScore("10");
    setAddOpen(false);
  }

  return (
    <div style={{ overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: 14 }}>
      <ScreenHeading
        eyebrow="KAZANAN HEP İKİMİZİZ"
        title="Tatlı bir rekabet"
        subtitle="Biraz oyun, biraz kahkaha, bolca biz."
        icon="trophy"
        iconBg={colors.goldSoft}
      />

      {/* Canlı Liderlik Kartı */}
      <Squircle
        radius={radii.card}
        background={colors.lavenderSoft}
        style={{ padding: 22, color: colors.ink }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="crown" size={22} />
              <span
                style={{ fontSize: 17, fontWeight: 800, color: colors.ink }}
              >
                {leader}
              </span>
            </div>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: colors.textSecondary,
              }}
            >
              Puanlarımız
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
              alignItems: "center",
              gap: 10,
            }}
          >
            {(["adil", "sevgi"] as const).map((partner) => (
              <Squircle
                key={partner}
                id={!targetReflex ? notificationTargetId("games", partner) : undefined}
                radius={radii.control}
                background={colors.surface}
                style={{
                  gridColumn: partner === "adil" ? 1 : 3,
                  gridRow: 1,
                  padding: "16px 8px",
                  textAlign: "center",
                  alignSelf: "stretch",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                }}
              >
                <Badge partner={partner} />
                <div style={{ fontSize: scoreSize, fontWeight: 800, paddingTop: 8, marginTop: "auto" }}>
                  {totalScores[partner]}
                </div>
                <span style={{ fontSize: 12, color: colors.textSecondary }}>
                  tatlı puan
                </span>
              </Squircle>
            ))}
            <Icon name="heart" size={22} />
          </div>
        </div>
      </Squircle>

      {/* Alt Sekmeler */}
      <div className="screen-filters" role="group" aria-label="Oyun seç">
        <Pill
          label="Yarışmalar"
          icon="trophy"
          selected={subTab === "challenges"}
          onClick={() => setSubTab("challenges")}
        />
        <Pill
          label="Refleks"
          icon="bolt"
          selected={subTab === "reflex"}
          onClick={() => setSubTab("reflex")}
        />
        <Pill
          label="Beni tanı"
          icon="spark"
          selected={subTab === "quiz"}
          onClick={() => setSubTab("quiz")}
        />
        <Pill
          label="Görev çarkı"
          icon="dice"
          selected={subTab === "wheel"}
          onClick={() => setSubTab("wheel")}
        />
      </div>

      {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
      {subTab === "challenges" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Button
            variant="primary"
            fullWidth
            icon="plus"
            onClick={() => setAddOpen(true)}
          >
            Birbirimize meydan okuyalım
          </Button>

          {activeChallenges.length === 0 ? (
            <EmptyState
              icon="trophy"
              title="İlk meydan okuma kimden?"
              description="Bu hafta kim daha çok kitap okuyacak? Ya da kim önce 5 yürüyüş yapacak? Kuralları siz koyun."
              actionLabel="İlk yarışımızı başlat"
              onAction={() => setAddOpen(true)}
            />
          ) : (
            activeChallenges.map((ch) => {
              const adilWon = ch.scores.adil >= ch.targetScore;
              const sevgiWon = ch.scores.sevgi >= ch.targetScore;
              return (
                <Surface key={ch.id} id={notificationTargetId("games", ch.id)} radius={radii.card} padding={16}>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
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
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 6,
                            flexWrap: "wrap",
                          }}
                        >
                          <Badge
                            label={`Hedef: ${ch.targetScore}`}
                            background={colors.goldSoft}
                            color={colors.ink}
                          />
                          {(adilWon || sevgiWon) && (
                            <Badge
                              label={
                                adilWon && sevgiWon
                                  ? "İkiniz de hedefe ulaştınız!"
                                  : adilWon
                                    ? `${partners.adil.name} hedefe ulaştı!`
                                    : `${partners.sevgi.name} hedefe ulaştı!`
                              }
                              background={colors.mint}
                              color={colors.green}
                            />
                          )}
                        </div>
                        <h3
                          style={{
                            margin: "2px 0 0",
                            fontSize: 16,
                            fontWeight: 800,
                            color: colors.ink,
                          }}
                        >
                          {ch.title}
                        </h3>
                        <span
                          style={{
                            fontSize: 13,
                            lineHeight: 1.5,
                            color: colors.textSecondary,
                          }}
                        >
                          {ch.description}
                        </span>
                      </div>

                      <Squircle
                        as="button"
                        radius={16}
                        background={colors.surface}
                        className="icon-button"
                        aria-label="Yarışmayı sil"
                        onClick={() => deleteChallenge(ch.id)}
                      >
                        <Icon name="trash" size={18} />
                      </Squircle>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: 8,
                      }}
                    >
                      {(["adil", "sevgi"] as const).map((partner) => {
                        const score = ch.scores[partner];
                        const isAdil = partner === "adil";
                        return (
                          <Squircle
                            key={partner}
                            radius={radii.md}
                            background={
                              isAdil ? colors.lavenderSoft : colors.roseSoft
                            }
                            style={{ padding: 10, minWidth: 0, display: "flex", flexDirection: "column" }}
                          >
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                                flex: 1,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                  gap: 6,
                                  marginBottom: "auto",
                                }}
                              >
                                <Badge partner={partner} />
                                <span
                                  style={{
                                    fontSize: 18,
                                    fontWeight: 800,
                                    color: colors.ink,
                                  }}
                                >
                                  {score}
                                </span>
                              </div>
                              <ProgressBar
                                value={score}
                                max={ch.targetScore}
                                color={isAdil ? colors.primary : colors.rose}
                                height={7}
                              />
                              <div style={{ display: "flex", gap: 6 }}>
                                <Squircle
                                  as="button"
                                  onClick={() =>
                                    incrementChallengeScore(ch.id, partner, -1)
                                  }
                                  radius={radii.xs}
                                  background={colors.surface}
                                  aria-label={`${partners[partner].name} puanını bir azalt`}
                                  disabled={score <= 0}
                                  style={{
                                    flex: "0 0 44px",
                                    minHeight: 44,
                                    padding: "8px 0",
                                    fontSize: 14,
                                    fontWeight: 800,
                                    opacity: score <= 0 ? 0.4 : 1,
                                  }}
                                >
                                  -1
                                </Squircle>
                                <Squircle
                                  as="button"
                                  onClick={() =>
                                    incrementChallengeScore(ch.id, partner, 1)
                                  }
                                  radius={radii.xs}
                                  background={
                                    isAdil ? colors.blue : colors.primary
                                  }
                                  aria-label={`${partners[partner].name} puanını bir artır`}
                                  style={{
                                    flex: 1,
                                    minHeight: 44,
                                    padding: "8px 0",
                                    fontSize: 13,
                                    fontWeight: 800,
                                    color: colors.onPrimary,
                                  }}
                                >
                                  +1 Puan
                                </Squircle>
                              </div>
                            </div>
                          </Squircle>
                        );
                      })}
                    </div>
                  </div>
                </Surface>
              );
            })
          )}
        </div>
      )}

      {subTab === "reflex" && <Squircle id={targetPartner ? notificationTargetId("games", targetPartner) : undefined} radius={radii.card}><ReflexDuelGame /></Squircle>}
      {subTab === "quiz" && <CoupleQuizGame />}
      {subTab === "wheel" && (
        <SpinDecisionWheel
          title="Tatlı Görev Çarkı"
          subtitle="Karşılıklı minik sürpriz görevleri rastgele çekin"
          items={WHEEL_CHALLENGES}
          buttonLabel="Görev Çek"
        />
      )}

      <BottomSheet
        open={addOpen}
        title="Yeni Yarışma Oluştur"
        onClose={() => setAddOpen(false)}
      >
        <Input
          label="Yarışma Başlığı"
          placeholder="Örn: Bu hafta 5 yürüyüş"
          value={title}
          onChange={setTitle}
        />
        <Input
          label="Kural / Açıklama"
          placeholder="Hedefe ulaşan günün puanını alır"
          value={desc}
          onChange={setDesc}
        />
        <Input
          variant="number"
          label="Hedef puan"
          placeholder="10"
          value={targetScore}
          onChange={setTargetScore}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={handleAddChallenge}
        >
          Yarışmayı Başlat
        </Button>
      </BottomSheet>
    </div>
  );
}

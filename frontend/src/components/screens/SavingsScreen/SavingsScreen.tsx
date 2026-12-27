import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import type { SavingCurrency } from "@shared/types";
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
import { SectionTitle } from "@/components/molecules/SectionTitle";
import { MonthlySavingsChart } from "@/components/organisms/MonthlySavingsChart";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import {
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthKey,
  parseSavingAmount,
  shiftMonthKey,
} from "@/utils/format";
import { CURRENCIES, CURRENCY_IDS, currencyOf, formatMoney, formatTotals, sumSavings, targetAmount } from "@/utils/money";

/**
 * Ortak Kumbara ekranı: "Bu ay şu kadar para biriktirebildik", hızlı ekleme, 6 aylık grafik ve hedefler.
 * Path: src/components/screens/SavingsScreen/SavingsScreen.tsx
 */
export function SavingsScreen() {
  const {
    state,
    activePartner,
    addSavingEntry,
    deleteSavingEntry,
    setMonthlyTarget,
    addSavingGoal,
    deleteSavingGoal,
    notify,
    notificationDestination,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthKey(),
  );
  const [currency, setCurrency] = useState<SavingCurrency>("TRY");
  const unit = CURRENCIES[currency];
  const [entrySheetOpen, setEntrySheetOpen] = useState(false);
  const [targetSheetOpen, setTargetSheetOpen] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);

  const [amountInput, setAmountInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [goalIdInput, setGoalIdInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");

  const activeEntries = useMemo(
    () => state.savingEntries.filter((e) => !e.deleted),
    [state.savingEntries],
  );
  const activeGoals = useMemo(
    () => state.savingGoals.filter((g) => !g.deleted),
    [state.savingGoals],
  );
  const targetEntry = activeEntries.find((entry) => entry.id === notificationDestination?.entityId);
  const targetMonth = targetEntry?.monthKey ?? (notificationDestination?.entityId && /^\d{4}-\d{2}$/.test(notificationDestination.entityId)
    ? notificationDestination.entityId : null);
  useEffect(() => {
    if (notificationDestination?.category === "savings" && targetMonth) setSelectedMonth(targetMonth);
    if (notificationDestination?.category === "savings" && targetEntry) setCurrency(currencyOf(targetEntry));
  }, [notificationDestination, targetMonth, targetEntry?.id]);
  const missingTarget = useNotificationTarget(notificationDestination, "savings",
    !!targetEntry || activeGoals.some((goal) => goal.id === notificationDestination?.entityId) ||
      !!(targetMonth && state.monthlyTargets[targetMonth]), !targetMonth || selectedMonth === targetMonth);

  const monthEntries = useMemo(
    () => activeEntries.filter((e) => e.monthKey === selectedMonth),
    [activeEntries, selectedMonth],
  );

  const monthTotal = useMemo(
    () => sumSavings(monthEntries, currency),
    [monthEntries, currency],
  );

  const adilMonthTotal = useMemo(
    () => sumSavings(monthEntries.filter((e) => e.addedBy === "adil"), currency),
    [monthEntries, currency],
  );
  const sevgiMonthTotal = sumSavings(monthEntries.filter((e) => e.addedBy === "sevgi"), currency);

  const monthlyTarget = targetAmount(state.monthlyTargets[selectedMonth], currency);
  const pct =
    monthlyTarget > 0 ? Math.round((monthTotal / monthlyTarget) * 100) : 0;

  const sixMonthPoints = useMemo(() => {
    const points = [];
    for (let offset = -5; offset <= 0; offset += 1) {
      const mKey = shiftMonthKey(selectedMonth, offset);
      const total = sumSavings(activeEntries.filter((e) => e.monthKey === mKey), currency);
      points.push({
        monthKey: mKey,
        label: formatMonthLabel(mKey, true),
        total,
        isCurrent: offset === 0,
      });
    }
    return points;
  }, [activeEntries, selectedMonth, currency]);

  const totalAllTime = useMemo(() => formatTotals(activeEntries), [activeEntries]);
  const entryGoals = activeGoals.filter((goal) => currencyOf(goal) === currency);

  function chooseCurrency(next: SavingCurrency) {
    setCurrency(next);
    setGoalIdInput("");
  }
  const currencyPicker = (label: string) => (
    <div role="group" aria-label={label} style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 6 }}>
      {CURRENCY_IDS.map((id) => (
        <Squircle
          key={id}
          as="button"
          type="button"
          radius={radii.button}
          aria-pressed={currency === id}
          background={currency === id ? colors.primarySoft : colors.surfaceAlt}
          onClick={() => chooseCurrency(id)}
          style={{ minHeight: 44, padding: "8px 2px", fontSize: 13, fontWeight: 800, color: currency === id ? colors.primary : colors.ink }}
        >
          {CURRENCIES[id].label}
        </Squircle>
      ))}
    </div>
  );

  function handleSaveEntry() {
    const val = parseSavingAmount(amountInput);
    if (val === null) {
      notify(`Geçerli bir miktar girin. Örnek: ${unit.example}`, "danger");
      return;
    }
    addSavingEntry({
      amount: val,
      currency,
      monthKey: selectedMonth,
      note: noteInput,
      goalId: goalIdInput || undefined,
    });
    setAmountInput("");
    setNoteInput("");
    setGoalIdInput("");
    setEntrySheetOpen(false);
  }

  function handleSaveTarget() {
    const val = parseSavingAmount(targetInput);
    if (val === null) {
      notify("Geçerli bir hedef tutar girin.", "danger");
      return;
    }
    setMonthlyTarget(selectedMonth, val, currency);
    setTargetSheetOpen(false);
  }

  function handleCreateGoal() {
    const val = parseSavingAmount(goalTarget);
    if (!goalTitle.trim() || val === null) {
      notify("Hedef adı ve tutarını doldurun.", "danger");
      return;
    }
    addSavingGoal({
      title: goalTitle,
      targetAmount: val,
      currency,
      icon: "gift",
      accent: colors.primary,
    });
    setGoalTitle("");
    setGoalTarget("");
    setGoalSheetOpen(false);
  }

  return (
    <div style={{ overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: 16 }}>
      <ScreenHeading
        eyebrow="KÜÇÜK KATKILAR, BÜYÜK HAYALLER"
        title="Hayal kumbaramız"
        subtitle="Birlikte kurduğumuz yarınlara, biraz daha yakın."
        icon="piggy"
        iconBg={colors.mintSoft}
      />

      {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}

      {/* Ay Seçici */}
      <Surface radius={radii.lg} padding="10px 14px">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
          }}
        >
          <Squircle
            as="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
            aria-label="Önceki ay"
            radius={radii.sm}
            background={colors.surfaceAlt}
            style={{
              width: 44,
              height: 44,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="chevron-left" size={20} />
          </Squircle>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              minWidth: 0,
            }}
          >
            <span style={{ fontSize: 16, fontWeight: 800, color: colors.ink }}>
              {formatMonthLabel(selectedMonth)}
            </span>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: colors.textSecondary,
              }}
            >
              Toplam birikim: {totalAllTime}
            </span>
          </div>

          <Squircle
            as="button"
            onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
            aria-label="Sonraki ay"
            radius={radii.sm}
            background={colors.surfaceAlt}
            style={{
              width: 44,
              height: 44,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="chevron-right" size={20} />
          </Squircle>
        </div>
      </Surface>

      {currencyPicker("Birikim türü")}

      {/* Bu Ay Biriktirdiğimiz Özet Kartı */}
      <Squircle
        id={notificationTargetId("savings", selectedMonth)}
        radius={radii.card}
        background={colors.mintSoft}
        style={{ padding: 22, color: colors.ink }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <span
              style={{ fontSize: 13, fontWeight: 700, color: colors.green }}
            >
              Bu ay birlikte biriktirdik
            </span>
            <Squircle
              as="button"
              type="button"
              radius={16}
              background={colors.surface}
              onClick={() => {
                setTargetInput(monthlyTarget > 0 ? String(monthlyTarget).replace(".", ",") : "");
                setTargetSheetOpen(true);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                fontWeight: 700,
                color: colors.green,
                minHeight: 44,
                padding: "8px 12px",
              }}
            >
              <span>{monthlyTarget > 0 ? `Hedef: ${formatMoney(monthlyTarget, currency)}` : "Hedef belirle"}</span>
              <Icon name="edit" size={15} />
            </Squircle>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontSize: 36,
                fontWeight: 800,
                letterSpacing: "-1.2px",
                overflowWrap: "anywhere",
              }}
            >
              {formatMoney(monthTotal, currency)}
            </span>
            <span
              style={{ fontSize: 14, fontWeight: 800, color: colors.green }}
            >
              {monthlyTarget > 0 ? `%${pct}` : "Henüz hedef yok"}
            </span>
          </div>

          {monthlyTarget > 0 && <ProgressBar
            value={monthTotal}
            max={monthlyTarget}
            color={colors.green}
            trackColor={colors.surface}
            height={11}
          />}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              gap: 10,
              flexWrap: "wrap",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            <span style={{ color: colors.blue }}>
              {partners.adil.name}: {formatMoney(adilMonthTotal, currency)}
            </span>
            <span style={{ color: colors.primary }}>
              {partners.sevgi.name}: {formatMoney(sevgiMonthTotal, currency)}
            </span>
          </div>
        </div>
      </Squircle>

      {/* Hızlı Kumbara Ekleme */}
      <Surface radius={radii.card} padding={16}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: 14, fontWeight: 800, color: colors.ink }}>
              {partners[me].name}, bugün ne ekleyelim?
            </span>
            <Button
              variant="ghost"
              size="sm"
              icon="plus"
              onClick={() => {
                setGoalIdInput("");
                setEntrySheetOpen(true);
              }}
            >
              Özel Tutar
            </Button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: 6,
            }}
          >
            {unit.quick.map((amt) => (
              <Squircle
                key={amt}
                as="button"
                onClick={() =>
                  addSavingEntry({
                    amount: amt,
                    currency,
                    monthKey: selectedMonth,
                    note: "Hızlı kumbara katkısı",
                  })
                }
                radius={radii.md}
                background={colors.mintSoft}
                style={{
                  padding: "11px 2px",
                  minHeight: 48,
                  fontSize: 13,
                  fontWeight: 800,
                  color: colors.green,
                  textAlign: "center",
                }}
              >
                +{amt.toLocaleString("tr-TR")} {currency === "XAU" ? "gr" : unit.symbol}
              </Squircle>
            ))}
          </div>
        </div>
      </Surface>

      {/* 6 Aylık Grafik */}
      <MonthlySavingsChart points={sixMonthPoints} currency={currency} />

      {/* Ortak Hedefler */}
      <SectionTitle
        title="Birlikte hayal ettiklerimiz"
        actionLabel="+ Yeni hayal"
        onAction={() => setGoalSheetOpen(true)}
      />
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {activeGoals.length === 0 && (
          <EmptyState
            icon="gift"
            title="İlk hayalimizi kuralım"
            description="Bir tatil, konser veya küçük bir kaçamak… Birlikte bir hedef seçelim."
            actionLabel="Hayal ekle"
            onAction={() => setGoalSheetOpen(true)}
          />
        )}
        {activeGoals.map((goal) => {
          const goalCurrency = currencyOf(goal);
          const collected = sumSavings(activeEntries.filter((e) => e.goalId === goal.id), goalCurrency);
          return (
            <Surface key={goal.id} id={notificationTargetId("savings", goal.id)} radius={radii.lg} padding={16}>
              <div
                style={{ display: "flex", flexDirection: "column", gap: 10 }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 10, flex: 1, minWidth: 0 }}
                  >
                    <Squircle
                      radius={radii.sm}
                      background={colors.primarySoft}
                      style={{
                        width: 40,
                        height: 40,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Icon name="gift" size={22} />
                    </Squircle>
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        flex: 1,
                        minWidth: 0,
                        overflowWrap: "anywhere",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 15,
                          fontWeight: 800,
                          color: colors.ink,
                          overflowWrap: "anywhere",
                        }}
                      >
                        {goal.title}
                      </span>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: colors.textSecondary,
                        }}
                      >
                        {formatMoney(collected, goalCurrency)} /{" "}
                        {formatMoney(goal.targetAmount, goalCurrency)}
                      </span>
                    </div>
                  </div>
                  <Squircle
                    as="button"
                    type="button"
                    radius={16}
                    background={colors.surface}
                    className="icon-button"
                    aria-label="Hedefi sil"
                    onClick={() => deleteSavingGoal(goal.id)}
                  >
                    <Icon name="trash" size={17} />
                  </Squircle>
                </div>

                <ProgressBar
                  value={collected}
                  max={goal.targetAmount}
                  color={goal.accent}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  icon="plus"
                  fullWidth
                  onClick={() => {
                    setCurrency(goalCurrency);
                    setGoalIdInput(goal.id);
                    setEntrySheetOpen(true);
                  }}
                >
                  Bu hayale katkı ekle
                </Button>
              </div>
            </Surface>
          );
        })}
      </div>

      {/* Bu Ayın Geçmişi */}
      <SectionTitle
        title={`${formatMonthLabel(selectedMonth)} Hareketleri`}
        subtitle={`${monthEntries.length} kayıt`}
      />
      {monthEntries.length === 0 ? (
        <EmptyState
          icon="piggy"
          title="Bu ay henüz birikim girilmemiş"
          description="Her küçük katkı bizi hayallerimize biraz daha yaklaştırır."
          actionLabel="Birikim Ekle"
          onAction={() => {
            setGoalIdInput("");
            setEntrySheetOpen(true);
          }}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {monthEntries.map((entry) => (
            <Surface key={entry.id} id={notificationTargetId("savings", entry.id)} radius={radii.lg} padding="12px 14px">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 130px", minWidth: 0, overflowWrap: "anywhere" }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}
                  >
                    <Badge partner={entry.addedBy} />
                    <span
                      style={{
                        fontSize: 12,
                        color: colors.muted,
                        fontWeight: 600,
                      }}
                    >
                      {formatShortDate(entry.createdAt)}
                    </span>
                  </div>
                  <span
                    style={{ fontSize: 13, fontWeight: 700, color: colors.ink }}
                  >
                    {entry.note}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: "100%", marginLeft: "auto" }}>
                  <span
                    style={{
                      fontSize: 15,
                      fontWeight: 800,
                      color: colors.green,
                    }}
                  >
                    +{formatMoney(entry.amount, currencyOf(entry))}
                  </span>
                  <Squircle
                    as="button"
                    type="button"
                    radius={16}
                    background={colors.surface}
                    className="icon-button"
                    aria-label="Kaydı sil"
                    onClick={() => deleteSavingEntry(entry.id)}
                  >
                    <Icon name="trash" size={17} />
                  </Squircle>
                </div>
              </div>
            </Surface>
          ))}
        </div>
      )}

      {/* Özel Tutar Sheet */}
      <BottomSheet
        open={entrySheetOpen}
        title="Kumbaraya Ekle"
        onClose={() => setEntrySheetOpen(false)}
      >
        {currencyPicker("Ne ekliyorsun?")}
        <Input
          variant="currency"
          label={currency === "XAU" ? "Miktar (gram)" : `Tutar (${unit.label})`}
          placeholder={`Örn: ${unit.example}`}
          value={amountInput}
          onChange={setAmountInput}
        />
        <Input
          label="Açıklama"
          placeholder="Örn: Evde film gecesi"
          value={noteInput}
          onChange={setNoteInput}
        />
        {entryGoals.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: colors.ink }}>
              Hedefe Bağla (İsteğe bağlı)
            </span>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <Pill
                label="Genel"
                selected={goalIdInput === ""}
                onClick={() => setGoalIdInput("")}
              />
              {entryGoals.map((g) => (
                <Pill
                  key={g.id}
                  label={g.title}
                  selected={goalIdInput === g.id}
                  onClick={() => setGoalIdInput(g.id)}
                />
              ))}
            </div>
          </div>
        )}
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={handleSaveEntry}
        >
          Kumbaraya Ekle
        </Button>
      </BottomSheet>

      {/* Aylık Hedef Düzenleme Sheet */}
      <BottomSheet
        open={targetSheetOpen}
        title={`${formatMonthLabel(selectedMonth)} Hedefi`}
        onClose={() => setTargetSheetOpen(false)}
      >
        <Input
          variant="currency"
          label={currency === "XAU" ? "Aylık hedef (gram altın)" : `Aylık hedef tutar (${unit.label})`}
          placeholder="Hedef tutarınızı yazın"
          value={targetInput}
          onChange={setTargetInput}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={handleSaveTarget}
        >
          Hedefi Güncelle
        </Button>
      </BottomSheet>

      {/* Yeni Hayal Hedefi Sheet */}
      <BottomSheet
        open={goalSheetOpen}
        title="Yeni Ortak Hedef"
        onClose={() => setGoalSheetOpen(false)}
      >
        {currencyPicker("Hedefin birimi")}
        <Input
          label="Hedef Adı"
          placeholder="Örn: İtalya Seyahati"
          value={goalTitle}
          onChange={setGoalTitle}
        />
        <Input
          variant="currency"
          label={currency === "XAU" ? "Hedef (gram altın)" : `Hedef tutar (${unit.label})`}
          placeholder={`Örn: ${unit.example}`}
          value={goalTarget}
          onChange={setGoalTarget}
        />
        <Button
          variant="primary"
          fullWidth
          icon="check"
          onClick={handleCreateGoal}
        >
          Hedef Oluştur
        </Button>
      </BottomSheet>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { CloudAccess } from "@/components/organisms/CloudAccess";
import { SafetySettings } from "@/components/organisms/SafetySettings";
import { SoundSettings } from "@/components/organisms/SoundSettings";
import { ThemeSettings } from "@/components/organisms/ThemeSettings";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { getCoupleName, getPartners } from "@/utils/partners";
import { onOpenReport } from "@/utils/safety";
import type { PartnerId } from "@shared/types";

type Page = "general" | "connect" | "backup" | "safety";
export function SyncSettingsSheet() {
  const {
    state,
    syncSheetOpen,
    setSyncSheetOpen,
    updateRelationshipStartDate,
    updatePartnerNames,
    activePartner,
    importStateJson,
    exportStateJson,
    notify,
    updates,
  } = useAppStore();
  const cloud = useCloudAccount();
  const partners = getPartners(state);
  const me = cloud.room?.partner ?? cloud.offlineWorld?.partner ?? activePartner ?? "adil";
  const other = me === "adil" ? "sevgi" : "adil";
  const scope = JSON.stringify([
    cloud.config?.url ?? null,
    cloud.user?.id ?? cloud.offlineWorld?.userId ?? null,
    cloud.room?.id ?? cloud.offlineWorld?.roomId ?? null,
  ]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const previousScope = useRef(scope);
  const [namesDraft, setNamesDraft] = useState(() => ({
    scope,
    original: { adil: state.partnerProfiles?.adil?.name ?? "", sevgi: state.partnerProfiles?.sevgi?.name ?? "" },
    values: { adil: state.partnerProfiles?.adil?.name ?? "", sevgi: state.partnerProfiles?.sevgi?.name ?? "" },
  }));
  const names = namesDraft.scope === scope ? namesDraft.values : { adil: "", sevgi: "" };
  function setName(partner: PartnerId, name: string) {
    setNamesDraft((previous) => ({ ...previous, scope, values: { ...previous.values, [partner]: name } }));
  }
  const canUseBackup =
    !cloud.configured || (!!cloud.user && !!cloud.room && !cloud.loading);
  const [page, setPage] = useState<Page>("general");
  const [reportNote, setReportNote] = useState<string>();
  const reporting = useRef(false);
  useEffect(() => onOpenReport(noteId => {
    reporting.current = true;
    setReportNote(noteId);
    setSyncSheetOpen(true);
  }), [setSyncSheetOpen]);
  const [dateDraft, setDateDraft] = useState({
    scope,
    text: state.relationshipStartDate,
  });
  const startDate = dateDraft.scope === scope ? dateDraft.text : "";
  function setStartDate(text: string) {
    setDateDraft({ scope, text });
  }
  const [backupDraft, setBackupDraft] = useState({ scope, text: "" });
  const backup =
    backupDraft.scope === scope && canUseBackup ? backupDraft.text : "";
  function setBackup(text: string) {
    setBackupDraft({ scope, text });
  }
  useEffect(() => {
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    setBackupDraft({ scope, text: "" });
    setPage("general");
    setStartDate("");
    setSyncSheetOpen(false);
  }, [scope, setSyncSheetOpen]);
  useEffect(() => {
    if (syncSheetOpen) {
      setStartDate(state.relationshipStartDate);
      const currentNames = { adil: state.partnerProfiles?.adil?.name ?? "", sevgi: state.partnerProfiles?.sevgi?.name ?? "" };
      setNamesDraft({ scope, original: currentNames, values: currentNames });
      setPage(reporting.current ? "safety" : "general");
      if (!reporting.current) setReportNote(undefined);
      reporting.current = false;
    }
  }, [syncSheetOpen]);
  async function exportBackup() {
    if (!canUseBackup) return;
    const owner = scope;
    const json = exportStateJson();
    if (scopeRef.current !== owner) return;
    setBackup(json);
    try {
      await navigator.clipboard.writeText(json);
      if (scopeRef.current === owner) notify("Yedeğin kopyalandı.", "success");
    } catch {
      if (scopeRef.current === owner)
        notify("Yedeğini aşağıdaki alandan kopyalayabilirsin.");
    }
  }
  return (
    <BottomSheet
      open={syncSheetOpen}
      title={
        page === "general"
          ? "Bizim dünyamız"
          : page === "connect"
            ? "Birlikte kullanalım"
            : page === "safety"
              ? "Güvenlik ve gizlilik"
              : "Anılarımızı sakla"
      }
      onClose={() => setSyncSheetOpen(false)}
    >
      {page !== "general" && (
        <Button
          variant="secondary"
          size="sm"
          style={{ minHeight: 48, alignSelf: "flex-start", fontSize: 14 }}
          onClick={() => setPage("general")}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Icon name="chevron-left" size={18} />
            Ayarlara dön
          </span>
        </Button>
      )}
      {page === "general" && (
        <>
          <div
            style={{
              display: "flex",
              gap: 13,
              alignItems: "center",
              paddingBottom: 6,
            }}
          >
            <BrandLogo size={58} interactive />
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <strong style={{ fontSize: 19 }}>{getCoupleName(state)}</strong>
              <p
                style={{
                  color: colors.textSecondary,
                  fontSize: 12,
                  margin: "5px 0 0",
                }}
              >
                Bir sürü hayal, iki güzel kalp.
              </p>
            </div>
          </div>
          <Surface background={colors.lavenderSoft} padding={18}>
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <strong style={{ fontSize: 15 }}>İsimlerimiz</strong>
              <Input label="Adın" value={names[me]} onChange={(name) => setName(me, name)} maxLength={80} placeholder="Adını yaz" />
              <Input label="Sevgilinin adı" value={names[other]} onChange={(name) => setName(other, name)} maxLength={80} placeholder="Sevgilinin adını yaz" />
              <Button
                size="sm"
                fullWidth
                icon="heart"
                disabled={!names.adil.trim() || !names.sevgi.trim() || namesDraft.scope !== scope}
                onClick={() => {
                  if (namesDraft.scope !== scope) return;
                  const changed: Partial<Record<PartnerId, string>> = {};
                  for (const partner of ["adil", "sevgi"] as const) {
                    if (names[partner] !== namesDraft.original[partner]) changed[partner] = names[partner];
                  }
                  if (updatePartnerNames(changed))
                    setNamesDraft((previous) => ({ ...previous, original: { ...previous.values } }));
                }}
              >
                İsimlerimizi kaydet
              </Button>
            </div>
          </Surface>
          <Surface background={colors.primarySoft} padding={18}>
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <Input
                label="Hikâyemiz ne zaman başladı?"
                variant="date"
                scopeKey={scope}
                value={startDate}
                onChange={setStartDate}
              />
              <Button
                size="sm"
                fullWidth
                icon="heart"
                onClick={() => {
                  if (!startDate) {
                    notify("Geçerli bir başlangıç tarihi seç.", "danger");
                    return;
                  }
                  updateRelationshipStartDate(startDate);
                }}
              >
                Bu bizim ilk günümüz
              </Button>
            </div>
          </Surface>
          <Surface
            background={colors.mintSoft}
            onClick={() => setPage("connect")}
            padding={18}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <Icon name="heart" size={25} />
              <span style={{ flex: 1, minWidth: 0 }}>
                <strong style={{ fontSize: 14 }}>
                  {cloud.room && cloud.room.members.length < 2
                    ? `${partners[other].name} · Davet et`
                    : "Ortak alanımız"}
                </strong>
                <span
                  style={{
                    display: "block",
                    fontSize: 12,
                    color: colors.textSecondary,
                    marginTop: 5,
                    lineHeight: 1.6,
                  }}
                >
                  {cloud.room
                    ? "İki kalp, aynı planlar."
                    : cloud.user
                      ? "İkimizin dünyasında buluşalım."
                      : "İki telefondan birlikte kullan."}
                </span>
              </span>
              <Icon name="chevron-right" size={18} />
            </div>
          </Surface>
          <ThemeSettings />
          <SoundSettings />
          <Surface
            onClick={() => {
              setSyncSheetOpen(false);
              updates.setDialogOpen(true);
            }}
            padding={18}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Icon name="gift" size={25} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>
                {updates.nativeSupported ? "Güncellemeler" : "Kurulum ve güncellemeler"}
              </span>
              <Icon name="chevron-right" size={18} />
            </div>
          </Surface>
          <Surface onClick={() => setPage("backup")} padding={18}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Icon name="note" size={25} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>
                Yedekle & taşı
              </span>
              <Icon name="chevron-right" size={18} />
            </div>
          </Surface>
          <Surface onClick={() => { setReportNote(undefined); setPage("safety"); }} padding={18}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <Icon name="user" size={25} />
              <span style={{ flex: 1, fontSize: 14, fontWeight: 700 }}>
                Güvenlik ve gizlilik
              </span>
              <Icon name="chevron-right" size={18} />
            </div>
          </Surface>
        </>
      )}
      {page === "safety" && (
        <SafetySettings key={reportNote ?? ""} noteId={reportNote} onDone={() => setSyncSheetOpen(false)} />
      )}
      {page === "connect" && (
        <CloudAccess embedded onDone={() => setSyncSheetOpen(false)} />
      )}
      {page === "backup" && canUseBackup && (
        <>
          <p
            style={{
              fontSize: 13,
              lineHeight: 1.8,
              color: colors.textSecondary,
              margin: 0,
            }}
          >
            Anılarını sakla veya yeni telefonuna taşı. İçe aktardığın yedek
            mevcut planlarınla birleştirilir.
          </p>
          <Button
            fullWidth
            variant="secondary"
            icon="copy"
            onClick={() => void exportBackup()}
          >
            Yedeğimi hazırla
          </Button>
          <Input
            label="Veri yedeği"
            value={backup}
            onChange={(text) => {
              if (canUseBackup) setBackup(text);
            }}
            placeholder="Hazırladığın yedek burada görünecek."
            multiline
            rows={5}
          />
          <Button
            fullWidth
            icon="check"
            disabled={!backup.trim()}
            onClick={() => {
              if (
                canUseBackup &&
                backupDraft.scope === scope &&
                importStateJson(backup)
              )
                setBackup("");
            }}
          >
            Bu yedeği içe aktar
          </Button>
        </>
      )}
      {page === "backup" && !canUseBackup && (
        <p
          role="status"
          style={{ fontSize: 13, lineHeight: 1.8, color: colors.textSecondary }}
        >
          Yedeğini açmak için kendi profilinle ortak alanına geç.
        </p>
      )}
    </BottomSheet>
  );
}

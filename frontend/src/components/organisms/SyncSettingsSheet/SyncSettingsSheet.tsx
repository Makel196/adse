import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { CloudAccess } from "@/components/organisms/CloudAccess";
import { SoundSettings } from "@/components/organisms/SoundSettings";
import { ThemeSettings } from "@/components/organisms/ThemeSettings";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";

type Page = "general" | "connect" | "backup";
export function SyncSettingsSheet() {
  const {
    state,
    syncSheetOpen,
    setSyncSheetOpen,
    updateRelationshipStartDate,
    importStateJson,
    exportStateJson,
    notify,
    updates,
  } = useAppStore();
  const cloud = useCloudAccount();
  const scope = JSON.stringify([
    cloud.config?.url ?? null,
    cloud.user?.id ?? null,
    cloud.room?.id ?? null,
  ]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const previousScope = useRef(scope);
  const canUseBackup =
    !cloud.configured || (!!cloud.user && !!cloud.room && !cloud.loading);
  const [page, setPage] = useState<Page>("general");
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
      setPage("general");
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
            : "Anılarımızı sakla"
      }
      onClose={() => setSyncSheetOpen(false)}
    >
      {page !== "general" && (
        <button
          type="button"
          className="text-link"
          style={{ minHeight: 44, alignSelf: "flex-start" }}
          onClick={() => setPage("general")}
        >
          <Icon name="chevron-left" size={16} /> Ayarlara dön
        </button>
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
            <div>
              <strong style={{ fontSize: 19 }}>Adil & Sevgi</strong>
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
          <Surface background={colors.primarySoft} padding={18}>
            <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
              <Input
                label="Hikâyemiz ne zaman başladı?"
                variant="date"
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
                    ? cloud.room.partner === "adil"
                      ? "Sevgi’yi davet et"
                      : "Adil’i davet et"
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
                Telefonuma ekle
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
        </>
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

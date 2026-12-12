import { useEffect, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Input } from "@/components/atoms/Input";
import { Pill } from "@/components/atoms/Pill";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { encodeInvitePayload, isSyncConfigured, type SyncConfig } from "@/services";

type SettingsSection = "github" | "supabase" | "backup";

/**
 * Domain olmadan iki telefon arasında online eşitleme ve yedekleme yönetimi.
 * Path: src/components/organisms/SyncSettingsSheet/SyncSettingsSheet.tsx
 */
export function SyncSettingsSheet() {
  const {
    state,
    syncSheetOpen,
    setSyncSheetOpen,
    syncConfig,
    syncStatus,
    lastSyncedAt,
    syncError,
    updateSyncConfig,
    createGithubRoom,
    triggerSync,
    updateRelationshipStartDate,
    importStateJson,
    exportStateJson,
    notify,
  } = useAppStore();

  const [section, setSection] = useState<SettingsSection>(
    syncConfig.mode === "supabase" ? "supabase" : "github",
  );
  const [draft, setDraft] = useState<SyncConfig>(syncConfig);
  const [busy, setBusy] = useState(false);
  const [startDate, setStartDate] = useState(state.relationshipStartDate);
  const [backupText, setBackupText] = useState("");

  useEffect(() => {
    if (syncSheetOpen) {
      setDraft(syncConfig);
      setStartDate(state.relationshipStartDate);
    }
  }, [syncSheetOpen, syncConfig, state.relationshipStartDate]);

  async function handleCreateGist() {
    if (!draft.githubToken.trim()) {
      notify("Önce gist yetkili GitHub Token girin.", "danger");
      return;
    }
    setBusy(true);
    const gistId = await createGithubRoom(draft.githubToken);
    if (gistId) {
      setDraft((prev) => ({
        ...prev,
        mode: "github",
        githubGistId: gistId,
      }));
    }
    setBusy(false);
  }

  async function handleSaveGithub() {
    setBusy(true);
    await updateSyncConfig({ ...draft, mode: "github" });
    setBusy(false);
  }

  async function handleSaveSupabase() {
    setBusy(true);
    await updateSyncConfig({ ...draft, mode: "supabase" });
    setBusy(false);
  }

  async function handleCopyInviteLink() {
    const activeCfg: SyncConfig =
      section === "supabase"
        ? { ...draft, mode: "supabase" }
        : { ...draft, mode: "github" };

    if (!isSyncConfigured(activeCfg)) {
      notify("Önce bağlantıyı kaydedin veya oda oluşturun.", "danger");
      return;
    }
    const encoded = encodeInvitePayload(activeCfg);
    const inviteUrl = `${window.location.origin}${window.location.pathname}#sync=${encoded}`;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      notify("Sevgiline göndereceğin kurulum linki kopyalandı!", "success");
    } catch {
      setBackupText(inviteUrl);
      notify("Link aşağıya yazıldı, kopyalayıp gönderebilirsin.");
    }
  }

  async function handleCopyBackup() {
    const json = exportStateJson();
    setBackupText(json);
    try {
      await navigator.clipboard.writeText(json);
      notify("Tüm veriler panoya kopyalandı!", "success");
    } catch {
      notify("Yedek JSON kutuya yazıldı.");
    }
  }

  return (
    <BottomSheet
      open={syncSheetOpen}
      title="Online Eşitleme & Ayarlar"
      onClose={() => setSyncSheetOpen(false)}
    >
      <div style={{ display: "flex", gap: 8, overflowX: "auto" }} className="no-scrollbar">
        <Pill
          label="GitHub Sync"
          icon="cloud"
          selected={section === "github"}
          onClick={() => setSection("github")}
        />
        <Pill
          label="Supabase"
          icon="sync"
          selected={section === "supabase"}
          onClick={() => setSection("supabase")}
        />
        <Pill
          label="İlişki & Yedek"
          icon="heart"
          selected={section === "backup"}
          onClick={() => setSection("backup")}
        />
      </div>

      <Surface background={colors.surfaceAlt} radius={radii.md} padding={12}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 800, color: colors.ink }}>
              Durum:{" "}
              {syncStatus === "synced"
                ? "Online Eşitlendi"
                : syncStatus === "syncing"
                  ? "Eşitleniyor..."
                  : syncStatus === "error"
                    ? "Bağlantı Hatası"
                    : "Yalnızca Bu Cihaz (Yerel)"}
            </span>
            <span style={{ fontSize: 11, color: colors.textSecondary }}>
              {syncError
                ? syncError
                : lastSyncedAt
                  ? `Son güncelleme: ${new Date(lastSyncedAt).toLocaleTimeString("tr-TR")}`
                  : "İki telefonda ortak görmek için GitHub Gist veya Supabase bağlayın."}
            </span>
          </div>
          {isSyncConfigured(syncConfig) && (
            <Button size="sm" variant="secondary" icon="sync" onClick={() => void triggerSync(true)}>
              Eşitle
            </Button>
          )}
        </div>
      </Surface>

      {section === "github" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: colors.textSecondary }}>
            Domain gerekmez! GitHub ayarlarından yalnızca <strong>gist</strong> yetkili bir
            Personal Access Token alıp tek tıkla gizli ortak oda oluşturun, sonra davet
            linkini Sevgi&apos;ye gönderin.
          </p>

          <Input
            variant="password"
            label="GitHub Token (gist yetkili)"
            placeholder="ghp_... veya github_pat_..."
            value={draft.githubToken}
            onChange={(v) => setDraft((p) => ({ ...p, githubToken: v }))}
          />

          <Input
            label="Ortak Gist ID (İlk kurulumda boş bırakın)"
            placeholder="Oluştur butonuna basınca otomatik dolar"
            value={draft.githubGistId}
            onChange={(v) => setDraft((p) => ({ ...p, githubGistId: v }))}
          />

          <div style={{ display: "flex", gap: 8 }}>
            <Button
              variant="secondary"
              size="md"
              icon="spark"
              fullWidth
              loading={busy}
              onClick={() => void handleCreateGist()}
            >
              Yeni Oda Oluştur
            </Button>
            <Button
              variant="primary"
              size="md"
              icon="check"
              fullWidth
              loading={busy}
              onClick={() => void handleSaveGithub()}
            >
              Bağlan
            </Button>
          </div>

          <Button
            variant="ghost"
            size="md"
            icon="share"
            fullWidth
            onClick={() => void handleCopyInviteLink()}
          >
            Sevgiliye Tek-Tık Davet Linki Kopyala
          </Button>
        </div>
      )}

      {section === "supabase" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: colors.textSecondary }}>
            Ücretsiz Supabase projenizde depodaki <code>supabase/schema.sql</code> dosyasını
            çalıştırıp aşağıdaki alanları doldurabilirsiniz.
          </p>

          <Input
            label="Supabase Project URL"
            placeholder="https://xyz.supabase.co"
            value={draft.supabaseUrl}
            onChange={(v) => setDraft((p) => ({ ...p, supabaseUrl: v }))}
          />
          <Input
            variant="password"
            label="Supabase Anon Key"
            placeholder="eyJ..."
            value={draft.supabaseAnonKey}
            onChange={(v) => setDraft((p) => ({ ...p, supabaseAnonKey: v }))}
          />
          <Input
            label="Ortak Oda Kodu"
            placeholder="ADIL-SEVGI"
            value={draft.supabaseRoomCode}
            onChange={(v) => setDraft((p) => ({ ...p, supabaseRoomCode: v }))}
          />

          <Button
            variant="primary"
            fullWidth
            icon="check"
            loading={busy}
            onClick={() => void handleSaveSupabase()}
          >
            Supabase Odasına Bağlan
          </Button>
          <Button
            variant="ghost"
            fullWidth
            icon="share"
            onClick={() => void handleCopyInviteLink()}
          >
            Sevgiliye Tek-Tık Davet Linki Kopyala
          </Button>
        </div>
      )}

      {section === "backup" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Input
            variant="date"
            label="İlişki Başlangıç Tarihi"
            value={startDate}
            onChange={setStartDate}
          />
          <Button
            variant="secondary"
            size="md"
            icon="calendar"
            fullWidth
            onClick={() => updateRelationshipStartDate(startDate)}
          >
            Başlangıç Tarihini Kaydet
          </Button>

          <Input
            multiline
            rows={4}
            label="JSON Veri Yedeği / Aktarım"
            placeholder="Dışa aktar veya diğer telefondan gelen JSON'u buraya yapıştır..."
            value={backupText}
            onChange={setBackupText}
          />

          <div style={{ display: "flex", gap: 8 }}>
            <Button variant="ghost" fullWidth icon="copy" onClick={() => void handleCopyBackup()}>
              Dışa Aktar
            </Button>
            <Button
              variant="primary"
              fullWidth
              icon="check"
              onClick={() => {
                if (importStateJson(backupText)) {
                  setBackupText("");
                }
              }}
            >
              İçe Aktar
            </Button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}

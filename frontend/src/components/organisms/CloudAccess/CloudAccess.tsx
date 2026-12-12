import { useEffect, useId, useState, type FormEvent } from "react";
import { PARTNERS } from "@shared/constants";
import type { PartnerId } from "@shared/types";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Pill } from "@/components/atoms/Pill";
import { Surface } from "@/components/atoms/Surface";
import { Input } from "@/components/atoms/Input";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { colors } from "@/constants/theme";

const PENDING_KEY = "adse_pending_invite_v1";
const CREATED_KEY = "adse_created_invite_v1";
let pendingInMemory: string | null = null;
let invalidInvitation = false;
const createdInMemory = new Map<string, string>();

function validToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
}

function rememberPending(token: string | null): void {
  pendingInMemory = token;
  try {
    if (token) window.sessionStorage.setItem(PENDING_KEY, token);
    else window.sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // A restricted browser can still finish the invitation in the current view.
  }
}

/** Call at app entry too: invitation capabilities never remain in the address bar. */
export function capturePendingCloudInvite(): string | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  if (params.has("invite")) {
    const token = params.get("invite")?.trim().toLowerCase();
    params.delete("invite");
    const rest = params.toString();
    try {
      window.history.replaceState(
        null,
        "",
        window.location.pathname +
          window.location.search +
          (rest ? `#${rest}` : ""),
      );
    } catch {
      window.location.hash = rest;
    }
    invalidInvitation = !validToken(token);
    rememberPending(validToken(token) ? token : null);
  }
  if (pendingInMemory) return pendingInMemory;
  try {
    const stored = window.sessionStorage.getItem(PENDING_KEY);
    if (validToken(stored)) return (pendingInMemory = stored.toLowerCase());
  } catch {
    // Session storage is optional; the invitation is never copied into local storage.
  }
  return null;
}

function rememberCreated(project: string, userId: string, token: string): void {
  createdInMemory.set(JSON.stringify([project, userId]), token);
  try {
    window.sessionStorage.setItem(
      CREATED_KEY,
      JSON.stringify({ project, userId, token }),
    );
  } catch {
    /* In-memory sharing still works. */
  }
}

function readCreated(project: string, userId: string): string | null {
  const memory = createdInMemory.get(JSON.stringify([project, userId]));
  if (memory) return memory;
  try {
    const saved = JSON.parse(
      window.sessionStorage.getItem(CREATED_KEY) ?? "null",
    ) as { project?: string; userId?: string; token?: string } | null;
    if (
      saved?.project === project &&
      saved.userId === userId &&
      validToken(saved.token)
    )
      return saved.token;
  } catch {
    /* A new invitation can be generated if this session has ended. */
  }
  return null;
}

function tokenFromInput(input: string): string {
  const clean = input.trim();
  if (validToken(clean)) return clean.toLowerCase();
  try {
    const url = new URL(clean);
    const token = new URLSearchParams(url.hash.replace(/^#/, "")).get("invite");
    if (validToken(token)) return token.toLowerCase();
  } catch {
    /* The validation message below covers malformed links and codes. */
  }
  throw new Error(
    "Sevgilinden gelen davet bağlantısını ya da davet kodunu yapıştır.",
  );
}

function AuthField({
  label,
  type,
  value,
  onChange,
  signup,
  disabled,
}: {
  label: string;
  type: "email" | "password";
  value: string;
  onChange: (value: string) => void;
  signup: boolean;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 7,
        fontSize: 13,
        fontWeight: 700,
      }}
    >
      {label}
      <input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        required
        minLength={type === "password" && signup ? 8 : undefined}
        maxLength={type === "email" ? 254 : 256}
        autoComplete={
          type === "email"
            ? "email"
            : signup
              ? "new-password"
              : "current-password"
        }
        inputMode={type === "email" ? "email" : undefined}
        autoCapitalize="none"
        spellCheck={false}
        style={{
          width: "100%",
          minWidth: 0,
          minHeight: 54,
          borderRadius: 22,
          padding: "13px 16px",
          border: `1px solid ${colors.border}`,
          background: colors.surface,
          color: colors.ink,
          fontSize: 16,
          fontWeight: 500,
        }}
      />
    </label>
  );
}

interface CloudAccessProps {
  embedded?: boolean;
  onDone?: () => void;
}

export function CloudAccess(props: CloudAccessProps) {
  const cloud = useCloudAccount();
  const scope = JSON.stringify([
    cloud.config?.url ?? null,
    cloud.user?.id ?? null,
    cloud.room?.id ?? null,
  ]);
  // A new account/project/room must never inherit another view's credential drafts.
  return <CloudAccessView key={scope} {...props} />;
}

function CloudAccessView({ embedded = false, onDone }: CloudAccessProps) {
  const cloud = useCloudAccount();
  const { state, activePartner, notify } = useAppStore();
  const [pending, setPending] = useState(capturePendingCloudInvite);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [roomMode, setRoomMode] = useState<"create" | "join">(
    pending ? "join" : "create",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(
    invalidInvitation
      ? "Bu davet bağlantısı geçerli görünmüyor. Sevgilinden yeni bir davet iste."
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [partner, setPartner] = useState<PartnerId>(activePartner ?? "adil");
  const [inviteInput, setInviteInput] = useState(pending ?? "");
  const [createdToken, setCreatedToken] = useState<string | null>(
    cloud.user ? readCreated(cloud.config?.url ?? "", cloud.user.id) : null,
  );
  const [projectUrl, setProjectUrl] = useState(cloud.config?.url ?? "");
  const [publishableKey, setPublishableKey] = useState(
    cloud.config?.publishableKey ?? "",
  );
  const disabled = busy || cloud.loading;
  const error = localError ?? cloud.error;

  useEffect(() => {
    setCreatedToken(
      cloud.user ? readCreated(cloud.config?.url ?? "", cloud.user.id) : null,
    );
    setPassword("");
    if (cloud.user) setConfirmationEmail(null);
  }, [cloud.config?.url, cloud.user?.id]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setLocalError(null);
    try {
      await action();
    } catch (cause) {
      setLocalError(
        cause instanceof Error
          ? cause.message
          : "İşlem tamamlanamadı. Bir daha deneyelim.",
      );
    } finally {
      setBusy(false);
    }
  }

  function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      if (mode === "signin") {
        await cloud.signIn(email.trim(), password);
        setPassword("");
      } else {
        const requiresConfirmation = await cloud.signUp(email.trim(), password);
        setPassword("");
        if (requiresConfirmation) {
          setConfirmationEmail(email.trim());
          setMode("signin");
        }
      }
    });
  }

  function createRoom() {
    void run(async () => {
      const userId = cloud.user?.id;
      if (!userId) return;
      const token = await cloud.createRoom(partner, state);
      rememberCreated(cloud.config?.url ?? "", userId, token);
      setCreatedToken(token);
      notify(
        "Ortak alanınız hazır. Ayarlar’dan davet bağlantını kopyalayabilirsin.",
        "success",
      );
    });
  }

  function joinRoom() {
    void run(async () => {
      const token = tokenFromInput(inviteInput);
      await cloud.joinRoom(token);
      if (capturePendingCloudInvite() === token) rememberPending(null);
      setPending(null);
      setInviteInput("");
      invalidInvitation = false;
      notify("Artık aynı dünyadasınız. Hoş geldin!", "success", "welcome");
      onDone?.();
    });
  }

  function generateInvite() {
    void run(async () => {
      if (!cloud.user) return;
      const token = await cloud.rotateInvite();
      rememberCreated(cloud.config?.url ?? "", cloud.user.id, token);
      setCreatedToken(token);
    });
  }

  const inviteUrl =
    createdToken && typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}#invite=${createdToken}`
      : "";
  async function copyInvite() {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      notify("Davet bağlantısı kopyalandı.", "success");
    } catch {
      notify("Bağlantıyı aşağıdaki alandan seçip kopyalayabilirsin.");
    }
  }

  return (
    <div
      className={embedded ? undefined : "app-scroll-area no-scrollbar"}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 18,
        ...(embedded
          ? {}
          : {
              padding:
                "calc(24px + var(--safe-top)) 20px calc(28px + var(--safe-bottom))",
            }),
      }}
    >
      {!embedded && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 6,
          }}
        >
          <BrandLogo size={44} />
          <span
            style={{ fontSize: 25, fontWeight: 800, letterSpacing: "-1px" }}
          >
            adse<span style={{ color: colors.primary }}>.</span>
          </span>
        </div>
      )}
      <div>
        <span className="eyebrow">SEN, BEN & AYNI DÜNYA</span>
        <h1
          style={{
            margin: "7px 0 10px",
            fontSize: embedded ? 23 : 31,
            fontWeight: 800,
            letterSpacing: "-1px",
            lineHeight: 1.25,
          }}
        >
          {cloud.room
            ? "Artık aynı dünyadayız."
            : cloud.user
              ? "İkimiz için bir yer."
              : "İyi ki buradasın."}
        </h1>
        <p
          style={{
            margin: 0,
            fontSize: 13,
            lineHeight: 1.8,
            color: colors.textSecondary,
          }}
        >
          {cloud.room
            ? "Ortak planlarınız ve çevrimiçi durumunuz burada buluşuyor."
            : "Kendi hesabınla gir; planlarınız, küçük notlarınız ve güzel anlarınız iki telefonda da birlikte olsun."}
        </p>
      </div>
      {error && (
        <Surface background={colors.dangerSoft} padding={15}>
          <p
            role="alert"
            style={{
              color: colors.danger,
              fontSize: 13,
              lineHeight: 1.7,
              margin: 0,
              overflowWrap: "anywhere",
            }}
          >
            {error}
          </p>
        </Surface>
      )}
      {!cloud.configured ? (
        <>
          <Surface background={colors.primarySoft} padding={18}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon name="heart" size={27} />
              <strong style={{ fontSize: 14 }}>
                Ortak alanımız hazırlanıyor.
              </strong>
            </div>
            <p
              style={{
                fontSize: 13,
                lineHeight: 1.8,
                color: colors.textSecondary,
                marginBottom: 0,
              }}
            >
              Yayın bağlantısı hazır olduğunda kendi hesabınızla buradan giriş
              yapabileceksiniz.
            </p>
          </Surface>
          <details className="settings-details">
            <summary>Kurulum bilgileri</summary>
            <div>
              <Input
                label="Proje adresi"
                value={projectUrl}
                onChange={setProjectUrl}
                placeholder="https://…supabase.co"
              />
              <Input
                label="Yayın anahtarı"
                value={publishableKey}
                onChange={setPublishableKey}
                placeholder="sb_publishable_…"
                helperText="Projenin herkese açık publishable anahtarı."
              />
              <Button
                fullWidth
                loading={disabled}
                icon="check"
                onClick={() =>
                  void run(async () => {
                    await cloud.saveConfig({ url: projectUrl, publishableKey });
                  })
                }
              >
                Ortak alanı hazırla
              </Button>
            </div>
          </details>
        </>
      ) : !cloud.user ? (
        <>
          {pending && (
            <Surface background={colors.mintSoft} padding={15}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Icon name="gift" size={24} />
                <span style={{ fontSize: 13, fontWeight: 700 }}>
                  Seni bekleyen bir davet var.
                </span>
              </div>
              <p
                style={{
                  fontSize: 12,
                  lineHeight: 1.7,
                  color: colors.textSecondary,
                  marginBottom: 0,
                }}
              >
                Önce hesabınla giriş yap. Daveti kabul etmek sana kalmış.
              </p>
            </Surface>
          )}
          {confirmationEmail && (
            <Surface background={colors.mintSoft} padding={17}>
              <p
                role="status"
                style={{ fontSize: 13, lineHeight: 1.8, margin: 0 }}
              >
                <strong>E-postanı doğrulayalım.</strong>
                <br />
                <span style={{ overflowWrap: "anywhere" }}>
                  {confirmationEmail}
                </span>{" "}
                adresindeki doğrulama bağlantısını aç, ardından buradan giriş
                yap.
              </p>
            </Surface>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <Pill
              label="Giriş yap"
              selected={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setLocalError(null);
              }}
            />
            <Pill
              label="Hesap oluştur"
              selected={mode === "signup"}
              onClick={() => {
                setMode("signup");
                setLocalError(null);
              }}
            />
          </div>
          <form
            onSubmit={submitAuth}
            style={{ display: "flex", flexDirection: "column", gap: 15 }}
          >
            <AuthField
              label="E-posta adresin"
              type="email"
              value={email}
              onChange={setEmail}
              signup={mode === "signup"}
              disabled={disabled}
            />
            <AuthField
              label="Şifren"
              type="password"
              value={password}
              onChange={setPassword}
              signup={mode === "signup"}
              disabled={disabled}
            />
            {mode === "signup" && (
              <p
                style={{
                  margin: "-6px 0 0",
                  fontSize: 12,
                  color: colors.textSecondary,
                }}
              >
                En az 8 karakterli bir şifre seç.
              </p>
            )}
            <Button fullWidth type="submit" icon="heart" loading={disabled}>
              {mode === "signin" ? "Dünyamıza giriş yap" : "Hesabımı oluştur"}
            </Button>
          </form>
        </>
      ) : !cloud.room ? (
        <>
          <Surface background={colors.mintSoft} padding={14}>
            <p
              style={{
                fontSize: 12,
                lineHeight: 1.7,
                margin: 0,
                overflowWrap: "anywhere",
              }}
            >
              Giriş yaptın:{" "}
              <strong>{cloud.user.email ?? "Hesabın hazır"}</strong>
            </p>
          </Surface>
          <div style={{ display: "flex", gap: 8 }}>
            <Pill
              label="Yeni alan"
              selected={roomMode === "create"}
              onClick={() => setRoomMode("create")}
            />
            <Pill
              label="Davetim var"
              selected={roomMode === "join"}
              onClick={() => setRoomMode("join")}
            />
          </div>
          {roomMode === "create" ? (
            <>
              <p
                style={{
                  fontSize: 13,
                  lineHeight: 1.8,
                  color: colors.textSecondary,
                  margin: 0,
                }}
              >
                İlk alanı biriniz oluştursun. Diğeriniz kendi hesabıyla davet
                bağlantısına katılsın.
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 10,
                }}
              >
                {(["adil", "sevgi"] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={partner === id}
                    disabled={disabled}
                    onClick={() => setPartner(id)}
                    style={{
                      minHeight: 64,
                      borderRadius: 23,
                      background:
                        partner === id ? colors.primarySoft : colors.surface,
                      color: colors.ink,
                      fontSize: 14,
                      fontWeight: 800,
                      outline:
                        partner === id
                          ? `2px solid ${colors.primary}`
                          : "2px solid transparent",
                      outlineOffset: -2,
                    }}
                  >
                    Ben {PARTNERS[id].name}
                  </button>
                ))}
              </div>
              <Button
                fullWidth
                loading={disabled}
                icon="heart"
                onClick={createRoom}
              >
                İkimizin alanını oluştur
              </Button>
            </>
          ) : (
            <>
              <Input
                label="Davet bağlantısı ya da kodu"
                value={inviteInput}
                onChange={setInviteInput}
                placeholder="Sevgilinden gelen bağlantıyı yapıştır"
              />
              <p
                style={{
                  fontSize: 12,
                  lineHeight: 1.8,
                  color: colors.textSecondary,
                  margin: 0,
                }}
              >
                Bu daveti kabul ettiğinde kendi hesabınla ortak alana
                katılacaksın.
              </p>
              <Button
                fullWidth
                loading={disabled}
                disabled={!inviteInput.trim()}
                icon="heart"
                onClick={joinRoom}
              >
                Daveti kabul et ve katıl
              </Button>
              {pending && (
                <button
                  type="button"
                  disabled={disabled}
                  className="text-link"
                  style={{ minHeight: 44, justifyContent: "center" }}
                  onClick={() => {
                    rememberPending(null);
                    setPending(null);
                    setInviteInput("");
                    setRoomMode("create");
                  }}
                >
                  Bu davetten vazgeç
                </button>
              )}
            </>
          )}
          <Button
            fullWidth
            variant="ghost"
            loading={disabled}
            onClick={() => void run(cloud.signOut)}
          >
            Başka hesapla giriş yap
          </Button>
        </>
      ) : (
        <>
          <Surface background={colors.mintSoft} padding={18}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {(["adil", "sevgi"] as const).map((id) => {
                const member = cloud.room!.members.find(
                  (item) => item.partner === id,
                );
                const status = cloud.presence.partners[id];
                const label = !member
                  ? "Davet bekleniyor"
                  : status.status === "online"
                    ? "Çevrimiçi"
                    : status.status === "unknown"
                      ? "Durum alınıyor…"
                      : status.lastSeenAt
                        ? `Son görülme: ${new Date(status.lastSeenAt).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
                        : "Şu an çevrimdışı";
                return (
                  <div
                    key={id}
                    style={{ display: "flex", alignItems: "center", gap: 11 }}
                  >
                    <span
                      className={`header-avatar ${id}`}
                      style={{ flexShrink: 0 }}
                    >
                      {PARTNERS[id].initial}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: 14 }}>
                        {PARTNERS[id].name}
                        {cloud.room!.partner === id ? " · sen" : ""}
                      </strong>
                      <span
                        style={{
                          display: "block",
                          fontSize: 11,
                          color: colors.textSecondary,
                          marginTop: 5,
                          lineHeight: 1.5,
                        }}
                      >
                        {label}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 99,
                        background:
                          status.status === "online"
                            ? colors.green
                            : colors.muted,
                        flexShrink: 0,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </Surface>
          {cloud.room.members.length < 2 ? (
            <>
              <p
                style={{
                  fontSize: 13,
                  lineHeight: 1.8,
                  color: colors.textSecondary,
                  margin: 0,
                }}
              >
                Davet bağlantını yalnızca sevgilinle paylaş. O da kendi
                hesabıyla girip daveti kabul etsin.
              </p>
              {inviteUrl && (
                <>
                  <Button
                    fullWidth
                    icon="copy"
                    onClick={() => void copyInvite()}
                  >
                    Davet bağlantısını kopyala
                  </Button>
                  <label
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      fontSize: 12,
                      color: colors.textSecondary,
                    }}
                  >
                    Davet bağlantın
                    <input
                      type="text"
                      value={inviteUrl}
                      readOnly
                      onFocus={(event) => event.currentTarget.select()}
                      style={{
                        minWidth: 0,
                        width: "100%",
                        minHeight: 48,
                        padding: "11px 12px",
                        border: `1px solid ${colors.border}`,
                        borderRadius: 18,
                        fontSize: 16,
                        color: colors.ink,
                        background: colors.surface,
                      }}
                    />
                  </label>
                </>
              )}
              <Button
                fullWidth
                variant="secondary"
                loading={disabled}
                icon="gift"
                onClick={generateInvite}
              >
                {inviteUrl ? "Yeni davet oluştur" : "Davet bağlantımı hazırla"}
              </Button>
              {inviteUrl && (
                <p
                  style={{
                    fontSize: 11,
                    lineHeight: 1.7,
                    color: colors.textSecondary,
                    margin: 0,
                  }}
                >
                  Yeni davet oluşturduğunda önceki bağlantı geçersiz olur.
                </p>
              )}
            </>
          ) : (
            <p
              style={{
                fontSize: 13,
                lineHeight: 1.8,
                color: colors.textSecondary,
                margin: 0,
              }}
            >
              İkiniz de buradasınız. Güzel planlar biriktirmeye devam.
            </p>
          )}
          {onDone && (
            <Button fullWidth icon="heart" onClick={onDone}>
              Dünyamıza dön
            </Button>
          )}
          <Button
            fullWidth
            variant="ghost"
            icon="sync"
            loading={disabled}
            onClick={() => void run(cloud.refresh)}
          >
            Bağlantıyı yenile
          </Button>
          <Button
            fullWidth
            variant="link"
            loading={disabled}
            onClick={() => void run(cloud.signOut)}
          >
            Hesabımdan çıkış yap
          </Button>
        </>
      )}
    </div>
  );
}

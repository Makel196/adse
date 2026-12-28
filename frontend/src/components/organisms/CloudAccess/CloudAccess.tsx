import { useEffect, useRef, useState } from "react";
import { createInitialAppState } from "@shared/constants";
import { BrandLogo } from "@/components/atoms/BrandLogo";
import { CoupleArt } from "@/components/atoms/CoupleArt";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { Input } from "@/components/atoms/Input";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { ThemeSettings } from "@/components/organisms/ThemeSettings";
import { colors, radii } from "@/constants/theme";
import { getCloudUser } from "@/services/cloudService";
import { getPartners, normalizePartnerName } from "@/utils/partners";
import { updateRelationshipDate } from "@/utils/mergeState";
import {
  APK_DOWNLOAD_URL,
  INSTALL_PAGE_URL,
  buildAndroidOpenLink,
  buildAndroidSchemeLink,
} from "@/utils/installLinks";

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

interface CloudAccessProps {
  embedded?: boolean;
  returning?: boolean;
  onDone?: () => void;
}

export function CloudAccess(props: CloudAccessProps) {
  const cloud = useCloudAccount();
  // Device sign-in changes user/room during the same tap. Keep that flow mounted.
  return <CloudAccessView key={cloud.config?.url ?? "local"} {...props} />;
}

function CloudAccessView({
  embedded = false,
  returning = false,
  onDone,
}: CloudAccessProps) {
  const cloud = useCloudAccount();
  const { state, notify } = useAppStore();
  const partners = getPartners(state);
  const project = cloud.config?.url ?? "";
  const identity = JSON.stringify([project, cloud.user?.id ?? null]);
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const previousIdentity = useRef(identity);
  const mounted = useRef(true);
  const operation = useRef(false);
  const [pending, setPending] = useState(capturePendingCloudInvite);
  const [inviteDraft, setInviteDraft] = useState({
    identity,
    text: pending ?? "",
  });
  const inviteInput =
    inviteDraft.identity === identity ? inviteDraft.text : (pending ?? "");
  const [showInvite, setShowInvite] = useState(!!pending);
  const [profileDraft, setProfileDraft] = useState({ name: "", partnerName: "", startDate: "" });
  const joining = !!pending || showInvite;
  const [showFirstSetup, setShowFirstSetup] = useState(false);
  const reconnecting = returning && !showFirstSetup;
  const [localError, setLocalError] = useState<string | null>(
    invalidInvitation
      ? "Davet bağlantısını okuyamadık. Sevgilinden yeni bir bağlantı iste."
      : null,
  );
  const [busy, setBusy] = useState(false);
  const [createdDraft, setCreatedDraft] = useState({
    identity,
    token: cloud.user ? readCreated(project, cloud.user.id) : null,
  });
  const createdToken =
    createdDraft.identity === identity ? createdDraft.token : null;
  const [projectUrl, setProjectUrl] = useState(project);
  const [recoveryDraft, setRecoveryDraft] = useState({ identity, text: "" });
  const recoveryKey =
    recoveryDraft.identity === identity ? recoveryDraft.text : "";
  const [recoveryInputDraft, setRecoveryInputDraft] = useState({
    identity,
    text: "",
  });
  const recoveryInput =
    recoveryInputDraft.identity === identity ? recoveryInputDraft.text : "";
  const [publishableKey, setPublishableKey] = useState(
    cloud.config?.publishableKey ?? "",
  );
  const disabled = busy || cloud.loading;
  const error = localError ?? cloud.error;
  const invitedName = partners[cloud.room?.partner === "sevgi" ? "adil" : "sevgi"].name;
  const nativeAndroid =
    typeof navigator !== "undefined" &&
    /ADSEAndroid\//i.test(navigator.userAgent);
  const androidBrowser =
    typeof navigator !== "undefined" &&
    /Android/i.test(navigator.userAgent) && !nativeAndroid;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const changedIdentity = previousIdentity.current !== identity;
    previousIdentity.current = identity;
    const token = capturePendingCloudInvite();
    setPending(token);
    setInviteDraft({ identity, text: token ?? "" });
    setCreatedDraft({
      identity,
      token: cloud.user ? readCreated(project, cloud.user.id) : null,
    });
    setRecoveryDraft({ identity, text: "" });
    setRecoveryInputDraft({ identity, text: "" });
    if (changedIdentity && !operation.current) {
      setLocalError(null);
      setProfileDraft({ name: "", partnerName: "", startDate: "" });
    }
  }, [identity]);

  function setInviteInput(text: string) {
    setInviteDraft({ identity, text });
  }

  async function run(action: () => Promise<void>) {
    if (operation.current || cloud.loading) return;
    operation.current = true;
    setBusy(true);
    setLocalError(null);
    try {
      await action();
    } catch (cause) {
      if (mounted.current)
        setLocalError(
          cause instanceof Error
            ? cause.message
            : "Dünyamıza ulaşamadık. Bir daha deneyelim.",
        );
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function createWorld() {
    let name: string;
    let partnerName: string;
    try {
      name = normalizePartnerName(profileDraft.name);
      partnerName = normalizePartnerName(profileDraft.partnerName);
      // Validate the optional date before opening a device session.
      if (profileDraft.startDate)
        updateRelationshipDate(createInitialAppState(), profileDraft.startDate);
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : "İsimlerinizi kontrol et.");
      return;
    }
    const startDate = profileDraft.startDate;
    void run(async () => {
      const existing = await cloud.signInDevice();
      if (existing) {
        if (mounted.current) onDone?.();
        return;
      }
      if (!mounted.current) return;
      const owner = await getCloudUser();
      if (!owner || !mounted.current) return;
      const now = Date.now();
      let initial = createInitialAppState();
      initial = {
        ...initial,
        partnerProfiles: {
          adil: { name, updatedAt: now },
          sevgi: { name: partnerName, updatedAt: now },
        },
        lastModifiedAt: now,
      };
      if (startDate) initial = updateRelationshipDate(initial, startDate, now);
      const token = await cloud.createRoom("adil", initial);
      rememberCreated(project, owner.id, token);
      if (mounted.current)
        setCreatedDraft({
          identity: JSON.stringify([project, owner.id]),
          token,
        });
      notify(
        "Dünyanız hazır. Şimdi sevgilini davet et. 💗",
        "success",
        "welcome",
      );
    });
  }

  function joinWorld() {
    let token: string;
    try {
      token = tokenFromInput(inviteInput || pending || "");
    } catch {
      setShowInvite(true);
      setLocalError("Sevgilinin davet bağlantısını yapıştır.");
      return;
    }
    rememberPending(token);
    setPending(token);
    void run(async () => {
      const existing = await cloud.signInDevice();
      if (existing) {
        if (mounted.current) onDone?.();
        return;
      }
      if (!mounted.current) return;
      await cloud.joinRoom(token);
      if (capturePendingCloudInvite() === token) rememberPending(null);
      invalidInvitation = false;
      if (mounted.current) {
        setPending(null);
        setInviteDraft({ identity: identityRef.current, text: "" });
        onDone?.();
      }
      notify(
        "Hoş geldin. Artık aynı dünyadasınız. 💗",
        "success",
        "welcome",
      );
    });
  }

  function generateInvite() {
    void run(async () => {
      if (!cloud.user || !cloud.room) return;
      const owner = cloud.user.id;
      const token = await cloud.rotateInvite();
      rememberCreated(project, owner, token);
      if (mounted.current && identityRef.current === identity)
        setCreatedDraft({ identity, token });
    });
  }

  function makeRecoveryKey() {
    void run(async () => {
      const owner = identity;
      const key = await cloud.makeRecoveryKey();
      if (mounted.current && identityRef.current === owner)
        setRecoveryDraft({ identity: owner, text: key });
    });
  }

  function recoverDevice() {
    let key: string;
    try {
      key = tokenFromInput(recoveryInput);
    } catch {
      setLocalError("Sakladığın 64 karakterli giriş anahtarını yapıştır.");
      return;
    }
    void run(async () => {
      const existing = await cloud.signInDevice();
      if (existing) {
        if (mounted.current) onDone?.();
        return;
      }
      if (!mounted.current) return;
      await cloud.recoverDevice(key);
      if (mounted.current) {
        setRecoveryInputDraft({ identity: identityRef.current, text: "" });
        onDone?.();
      }
      notify("Profilin bu telefonda açıldı. Hoş geldin!", "success", "welcome");
    });
  }

  async function copyRecoveryKey() {
    if (!recoveryKey || recoveryDraft.identity !== identity) return;
    try {
      await navigator.clipboard.writeText(recoveryKey);
      if (mounted.current && identityRef.current === identity)
        notify("Giriş anahtarın kopyalandı. Yalnızca kendin sakla.", "success");
    } catch {
      if (mounted.current && identityRef.current === identity)
        notify("Anahtarı aşağıdaki alandan seçip kopyalayabilirsin.");
    }
  }

  const inviteUrl =
    createdToken && typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}#invite=${createdToken}`
      : "";
  async function copyInvite() {
    if (!inviteUrl || createdDraft.identity !== identity) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      if (mounted.current && identityRef.current === identity)
        notify("Davet bağlantısı kopyalandı.", "success");
    } catch {
      if (mounted.current && identityRef.current === identity)
        notify("Bağlantıyı aşağıdaki alandan seçip kopyalayabilirsin.");
    }
  }

  if (!cloud.room && (cloud.offlineWorld || cloud.networkOnline === false)) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p role="status" style={{ margin: 0, fontSize: 13, lineHeight: 1.8, color: colors.textSecondary }}>
          Davet ve cihaz işlemleri için internet bağlantısı gerekiyor. Dünyandaki değişiklikler bu telefonda saklanır.
        </p>
        <Button variant="secondary" icon="sync" loading={cloud.loading} onClick={() => void cloud.refresh()}>
          Bağlantıyı yeniden dene
        </Button>
      </div>
    );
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
                "calc(24px + var(--safe-top)) 22px calc(28px + var(--safe-bottom))",
            }),
      }}
    >
      {!embedded && (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <BrandLogo size={42} interactive />
          <span
            style={{ fontSize: 25, fontWeight: 800, letterSpacing: "-1px" }}
          >
            adse<span style={{ color: colors.primary }}>.</span>
          </span>
        </div>
      )}
      {!cloud.room ? (
        <>
          {!embedded && (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                margin: "12px 0 0",
              }}
            >
              <CoupleArt size={240} />
            </div>
          )}
          <div style={{ textAlign: embedded ? "left" : "center" }}>
            <span className="eyebrow" style={{ color: colors.primary }}>
              İKİ KALP, BİR DÜNYA
            </span>
            <h1
              style={{
                margin: "7px 0 10px",
                fontSize: embedded ? 24 : 34,
                fontWeight: 800,
                letterSpacing: "-1.2px",
                lineHeight: 1.25,
              }}
            >
              {reconnecting ? "Dünyana yeniden bağlanalım" : "İyi ki biz."}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                lineHeight: 1.8,
                color: colors.textSecondary,
              }}
            >
              {reconnecting ? (
                <>
                  Bağlantını yeniden deneyebilir ya da sakladığın giriş
                  anahtarıyla profilini açabilirsin.
                </>
              ) : (
                <>
                  İsimlerinizle kendi dünyanızı kurun.
                  <br />
                  İkimizin küçük dünyasında buluşalım.
                </>
              )}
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
          {cloud.configured ? (
            <>
              {reconnecting && (
                <Button
                  fullWidth
                  loading={disabled}
                  icon="sync"
                  onClick={() => void run(cloud.refresh)}
                >
                  Bağlantıyı yeniden dene
                </Button>
              )}
              {!reconnecting && (
                <>
              {pending && (
                <Surface background={colors.mintSoft} padding={14}>
                  <p
                    style={{
                      margin: 0,
                      fontSize: 12,
                      lineHeight: 1.7,
                      textAlign: "center",
                    }}
                  >
                    <strong>Davetin hazır.</strong>
                    <br />
                    Sevgilinin dünyasına katılabilirsin.
                  </p>
                  {androidBrowser && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 6,
                        marginTop: 10,
                      }}
                    >
                      <p
                        style={{
                          fontSize: 12,
                          lineHeight: 1.7,
                          margin: 0,
                          color: colors.textSecondary,
                          textAlign: "center",
                        }}
                      >
                        ADSE kuruluysa açılır; değilse kurulum dosyasına yönlenirsin.
                      </p>
                      <Squircle
                        as="a"
                        radius={17}
                        background={colors.primary}
                        href={buildAndroidOpenLink(pending)}
                        referrerPolicy="no-referrer"
                        style={{
                          minHeight: 44,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "10px 12px",
                          color: colors.onPrimary,
                          fontSize: 12,
                          fontWeight: 700,
                          textAlign: "center",
                        }}
                      >
                        Android’de aç veya kur
                      </Squircle>
                      <p style={{ margin: 0, fontSize: 11, lineHeight: 1.7, color: colors.textSecondary, textAlign: "center" }}>
                        Kurulumdan sonra bu daveti yeniden açıp uygulamaya geç.
                      </p>
                    </div>
                  )}
                </Surface>
              )}
              {!pending && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
                  <Button fullWidth size="sm" variant={joining ? "secondary" : "primary"}
                    disabled={disabled} onClick={() => { setShowInvite(false); setLocalError(null); }}>
                    Yeni dünya
                  </Button>
                  <Button fullWidth size="sm" variant={joining ? "primary" : "secondary"}
                    disabled={disabled} onClick={() => { setShowInvite(true); setLocalError(null); }}>
                    Davetim var
                  </Button>
                </div>
              )}
              {!joining && (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <Input label="Adın" value={profileDraft.name} maxLength={80}
                    placeholder="Sana nasıl seslenelim?"
                    onChange={(name) => setProfileDraft((draft) => ({ ...draft, name }))} />
                  <Input label="Sevgilinin adı" value={profileDraft.partnerName} maxLength={80}
                    placeholder="Diğer güzel kalbin adı"
                    onChange={(partnerName) => setProfileDraft((draft) => ({ ...draft, partnerName }))} />
                  <Input label="Birlikte olduğunuz gün (isteğe bağlı)" variant="date"
                    scopeKey={identity}
                    value={profileDraft.startDate}
                    onChange={(startDate) => setProfileDraft((draft) => ({ ...draft, startDate }))} />
                  <p style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>
                    İsimlerinizi ve tarihlerinizi daha sonra ayarlardan değiştirebilirsiniz.
                    Filmleriniz, birikimleriniz ve planlarınız boş başlayacak.
                  </p>
                  <Button fullWidth icon="heart" loading={disabled}
                    disabled={!profileDraft.name.trim() || !profileDraft.partnerName.trim()}
                    onClick={createWorld}>
                    Dünyamızı oluştur
                  </Button>
                  {!embedded && (
                    <Button fullWidth variant="ghost" disabled={disabled} onClick={cloud.openDemo}>
                      Önce örnek dünyayı gez
                    </Button>
                  )}
                </div>
              )}
              {disabled && (
                <p
                  role="status"
                  style={{
                    margin: 0,
                    fontSize: 12,
                    color: colors.textSecondary,
                    textAlign: "center",
                  }}
                >
                  Dünyamız açılıyor…
                </p>
              )}
              {joining && (
                <Surface background={colors.mintSoft} padding={17}>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 13,
                    }}
                  >
                    <p
                      style={{
                        fontSize: 13,
                        lineHeight: 1.8,
                        color: colors.textSecondary,
                        margin: 0,
                      }}
                    >
                      Sevgilin kendi dünyasındaki davet bağlantısını sana göndersin.
                      Bağlantıyı açabilir ya da buraya yapıştırabilirsin.
                    </p>
                    <Input
                      label="Davet bağlantın"
                      value={inviteInput}
                      onChange={setInviteInput}
                      placeholder="Sevgilinden gelen bağlantı"
                    />
                    <Button
                      fullWidth
                      loading={disabled}
                      disabled={!inviteInput.trim()}
                      icon="heart"
                      onClick={joinWorld}
                    >
                      Davetle katıl
                    </Button>
                  </div>
                </Surface>
              )}
                </>
              )}
              <Squircle as="details" radius={radii.card} background={colors.surfaceAlt} className="settings-details">
                <summary>
                  {reconnecting ? "Giriş anahtarımla aç" : "Cihazımı değiştirdim"}
                </summary>
                <div>
                  <p
                    style={{
                      fontSize: 12,
                      lineHeight: 1.8,
                      color: colors.textSecondary,
                      margin: 0,
                    }}
                  >
                    Önceki telefonunda sakladığın giriş anahtarıyla aynı
                    profiline geçebilirsin.
                  </p>
                  <Input
                    label="Giriş anahtarın"
                    variant="password"
                    value={recoveryInput}
                    onChange={(text) =>
                      setRecoveryInputDraft({ identity, text })
                    }
                    placeholder="Sakladığın anahtarı yapıştır"
                  />
                  <Button
                    fullWidth
                    loading={disabled}
                    disabled={!recoveryInput.trim()}
                    icon="heart"
                    onClick={recoverDevice}
                  >
                    Profilimi bu telefonda aç
                  </Button>
                </div>
              </Squircle>
              {reconnecting && (
                <Button
                  fullWidth
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => setShowFirstSetup(true)}
                >
                  Bu telefonda ilk kez kullanıyorum
                </Button>
              )}
            </>
          ) : (
            <>
              <Surface background={colors.primarySoft} padding={18}>
                <p
                  style={{
                    margin: 0,
                    fontSize: 13,
                    lineHeight: 1.8,
                    color: colors.textSecondary,
                  }}
                >
                  Ortak alanımız hazırlanıyor. Birazdan iki telefonda da burada
                  buluşacağız.
                </p>
              </Surface>
              {embedded && (
                <Squircle as="details" radius={radii.card} background={colors.surfaceAlt} className="settings-details">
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
                    />
                    <Button
                      fullWidth
                      loading={disabled}
                      icon="check"
                      onClick={() =>
                        void run(async () => {
                          await cloud.saveConfig({
                            url: projectUrl,
                            publishableKey,
                          });
                        })
                      }
                    >
                      Ortak alanı hazırla
                    </Button>
                  </div>
                </Squircle>
              )}
            </>
          )}
          {!embedded && <ThemeSettings compact />}
          {!embedded && !nativeAndroid && (
            <a
              href={androidBrowser ? buildAndroidOpenLink(pending) : INSTALL_PAGE_URL}
              referrerPolicy="no-referrer"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 7,
                minHeight: 44,
                fontSize: 12,
                color: colors.primary,
                fontWeight: 700,
                textAlign: "center",
              }}
            >
              <Icon name="gift" size={18} />
              Android’e kur
            </a>
          )}
          {!embedded && androidBrowser && !pending && (
            <a
              href={buildAndroidSchemeLink()}
              style={{
                minHeight: 44,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 12,
                color: colors.textSecondary,
                textAlign: "center",
              }}
            >
              Kurulu uygulamada aç
            </a>
          )}
          {!embedded && !nativeAndroid && (
            <a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: colors.textSecondary, textAlign: "center" }}>
              APK dosyasını doğrudan indir
            </a>
          )}
        </>
      ) : (
        <>
          <div>
            <span className="eyebrow">İKİMİZİN YERİ</span>
            <h2
              style={{
                margin: "7px 0 10px",
                fontSize: 25,
                fontWeight: 800,
                letterSpacing: "-.7px",
              }}
            >
              {cloud.room.members.length < 2
                ? "Sevgilini davet et"
                : "Artık aynı dünyadayız."}
            </h2>
            <p
              style={{
                margin: 0,
                fontSize: 13,
                lineHeight: 1.8,
                color: colors.textSecondary,
              }}
            >
              Ortak planlarımız ve küçük anılarımız hep yanımızda.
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
                    <Squircle
                      as="span"
                      radius={radii.control}
                      background={id === "adil" ? colors.lavenderSoft : colors.roseSoft}
                      className={`header-avatar ${id}`}
                      style={{ flexShrink: 0 }}
                    >
                        {partners[id].initial}
                    </Squircle>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ fontSize: 14 }}>
                        {partners[id].name}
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
                    <Squircle
                      as="span"
                      radius={3}
                      background={status.status === "online" ? colors.green : colors.muted}
                      aria-hidden="true"
                      style={{
                        width: 8,
                        height: 8,
                        flexShrink: 0,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </Surface>
          {cloud.room.members.length < 2 && (
            <>
              <p
                style={{
                  margin: 0,
                  fontSize: 13,
                  lineHeight: 1.8,
                  color: colors.textSecondary,
                }}
              >
                {invitedName}, bu bağlantıyı kendi telefonunda açıp davetle katılsın.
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
                    <Squircle radius={radii.card} background={colors.surface} borderColor={colors.border} borderWidth={1}>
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
                          border: 0,
                          fontSize: 16,
                          color: colors.ink,
                          background: "transparent",
                        }}
                      />
                    </Squircle>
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
                {inviteUrl
                  ? "Yeni davet oluştur"
                  : "Davet bağlantısını hazırla"}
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
          )}
          <Squircle as="details" radius={radii.card} background={colors.surfaceAlt} className="settings-details">
            <summary>Telefon değiştirirken</summary>
            <div>
              <p
                style={{
                  fontSize: 12,
                  lineHeight: 1.8,
                  color: colors.textSecondary,
                  margin: 0,
                }}
              >
                Bu anahtarı yalnızca kendin sakla; yeni telefonda profilini
                açar.
              </p>
              <Button
                fullWidth
                variant="secondary"
                loading={disabled}
                icon="gift"
                onClick={makeRecoveryKey}
              >
                {recoveryKey
                  ? "Yeni giriş anahtarı oluştur"
                  : "Giriş anahtarımı oluştur"}
              </Button>
              {recoveryKey && (
                <>
                  <label
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                      fontSize: 12,
                      color: colors.textSecondary,
                    }}
                  >
                    Saklayacağın giriş anahtarı
                    <Squircle radius={radii.card} background={colors.surface} borderColor={colors.border} borderWidth={1}>
                      <input
                        type="text"
                        value={recoveryKey}
                        readOnly
                        onFocus={(event) => event.currentTarget.select()}
                        style={{
                          minWidth: 0,
                          width: "100%",
                          minHeight: 48,
                          padding: "11px 12px",
                          border: 0,
                          fontSize: 16,
                          color: colors.ink,
                          background: "transparent",
                        }}
                      />
                    </Squircle>
                  </label>
                  <Button
                    fullWidth
                    icon="copy"
                    onClick={() => void copyRecoveryKey()}
                  >
                    Giriş anahtarımı kopyala
                  </Button>
                  <p
                    style={{
                      fontSize: 11,
                      lineHeight: 1.7,
                      color: colors.textSecondary,
                      margin: 0,
                    }}
                  >
                    Yeni anahtar oluşturduğunda önceki geçersiz olur. Anahtarı
                    kullandığında profilin yeni telefonuna taşınır.
                  </p>
                </>
              )}
            </div>
          </Squircle>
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
        </>
      )}
    </div>
  );
}

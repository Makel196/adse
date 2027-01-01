import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { SharedVideoPlayer, type SharedPlayerHandle, type SharedPlayerChrome } from "@/components/organisms/SharedVideoPlayer";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { useAppStore } from "@/hooks/useAppStore";
import { useWatchTogether } from "@/hooks/useWatchTogether";
import { useWatchVoice } from "@/hooks/useWatchVoice";
import { parseShareableSource, watchPosition } from "@/utils/watchTogether";
import { isPlayEdition } from "@/services/nativePlayerRuntime";
import { APK_DOWNLOAD_URL } from "@/utils/installLinks";
import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import { colors } from "@/constants/theme";
import { isWatchTransportError } from "@/services/cloudService";
import { inviteWatch, watchInviteScopeKey, type WatchInviteRequest } from "@/services/watchInviteService";
import { acquirePlayerQuiet, usePlayerQuiet } from "@/services/playerQuietService";

export function WatchTogetherSheet({ initialUrl = "", onClose }: { initialUrl?: string; onClose: () => void }) {
  const cloud = useCloudAccount();
  const { state } = useAppStore();
  const enabled = Boolean(cloud.room && cloud.user && cloud.networkOnline !== false && !cloud.offlineWorld);
  const watch = useWatchTogether({ enabled, roomId: cloud.room?.id ?? null, userId: cloud.user?.id ?? null, partner: cloud.room?.partner ?? null });
  const other = cloud.room?.partner === "sevgi" ? "adil" : "sevgi";
  const partnerName = state.partnerProfiles?.[other]?.name || "Sevgilin";
  const peers = watch.peers.filter(person => person.userId !== cloud.user?.id && cloud.room?.members.some(member => member.userId === person.userId));
  const peer = peers.find(person => person.instanceId === watch.snapshot?.hostId)
    ?? peers.sort((a, b) => b.lastSeen - a.lastSeen)[0];
  const connected = watch.connection === "connected";
  const voice = useWatchVoice({
    enabled,
    roomId: cloud.room?.id ?? null,
    userId: cloud.user?.id ?? null,
    instanceId: watch.instanceId,
    peerInstanceId: peer?.instanceId ?? null,
  });
  const [url, setUrl] = useState(initialUrl);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const quiet = usePlayerQuiet();
  const quietLease = useRef<ReturnType<typeof acquirePlayerQuiet> | null>(null);
  const playerIdentity = JSON.stringify([cloud.config?.url, cloud.user?.id, cloud.room?.id, watch.scope, watch.snapshot?.sessionId]);
  const playerIdentityRef = useRef(playerIdentity); playerIdentityRef.current = playerIdentity;
  const playerReady = useRef(false);
  const [needsPlay, setNeedsPlay] = useState(false);
  const [progress, setProgress] = useState({ position: 0, duration: 0 });
  const [volume, setVolume] = useState(60);
  const [busy, setBusy] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const inviteScope = cloud.config && cloud.user && cloud.room ? { project: cloud.config.url, userId: cloud.user.id, roomId: cloud.room.id } : null;
  const inviteKey = JSON.stringify([inviteScope ? watchInviteScopeKey(inviteScope) : null, watch.snapshot?.sessionId ?? null]);
  const latestInvite = useRef({ key: inviteKey, enabled });
  latestInvite.current = { key: inviteKey, enabled };
  const inviteRequest = useRef<{ key: string; request: WatchInviteRequest; pending: boolean } | null>(null);
  const mounted = useRef(true);
  const player = useRef<SharedPlayerHandle | null>(null);
  const latest = useRef(watch.snapshot);
  latest.current = watch.snapshot;
  const followed = useRef("");
  const suppress = useRef<{ playing: boolean; position: number; until: number } | null>(null);
  const seekTimer = useRef<number | null>(null);
  const seekPreview = useRef<{ position: number; until: number } | null>(null);
  const nativeVersion = typeof navigator === "undefined" ? null : navigator.userAgent.match(/ADSEAndroid\/(\d+)\.(\d+)/i);
  const playEdition = typeof navigator !== "undefined" && isPlayEdition(navigator.userAgent);
  const oldAndroid = Boolean(nativeVersion && (Number(nativeVersion[1]) < 2 || Number(nativeVersion[1]) === 2 && Number(nativeVersion[2]) < 1));
  useEffect(() => {
    const lease = acquirePlayerQuiet(playerIdentity);
    quietLease.current = lease;
    return () => { lease.dispose(); if (quietLease.current === lease) quietLease.current = null; };
  }, [playerIdentity]);

  function cancelPendingSeek() {
    if (seekTimer.current !== null) window.clearTimeout(seekTimer.current);
    seekTimer.current = null;
    seekPreview.current = null;
  }

  function close() {
    cancelPendingSeek();
    if (watch.isHost && watch.snapshot?.playing && connected)
      void watch.updatePlayback(false, ready ? player.current?.getCurrentTime() ?? watchPosition(watch.snapshot) : watchPosition(watch.snapshot)).catch(() => {});
    voice.hangUp();
    onClose();
  }
  function report(cause: unknown) {
    // The live hook owns transport errors and clears them when a newer send succeeds.
    if (!isWatchTransportError(cause)) setError(cause instanceof Error ? cause.message : "Bu işlem tamamlanamadı. Yeniden dene.");
  }
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { inviteRequest.current = null; setInviteBusy(false); setInviteSent(false); setInviteError(null); }, [inviteKey]);
  useEffect(() => {
    if (!inviteSent) return;
    const timer = window.setTimeout(() => { inviteRequest.current = null; setInviteSent(false); }, 30000);
    return () => window.clearTimeout(timer);
  }, [inviteSent, inviteKey]);
  async function invitePartner() {
    if (peer || !inviteScope || !enabled || !cloud.room || cloud.room.members.length < 2 || inviteSent || inviteRequest.current?.pending) return;
    let attempt = inviteRequest.current;
    if (!attempt || attempt.key !== inviteKey) {
      attempt = { key: inviteKey, request: { requestId: newPresenceInstanceId(), sessionId: watch.snapshot?.sessionId ?? null, source: watch.snapshot?.source ?? null }, pending: false };
      inviteRequest.current = attempt;
    }
    attempt.pending = true;
    setInviteBusy(true); setInviteError(null);
    const current = () => mounted.current && latestInvite.current.key === attempt.key && latestInvite.current.enabled && inviteRequest.current === attempt;
    try {
      const receipt = await inviteWatch(inviteScope, attempt.request);
      if (current()) {
        if (receipt.expiresAt <= Date.now()) {
          setInviteError("Bu davetin süresi doldu. Yeni bir davet gönderebilirsin.");
          setInviteBusy(false); inviteRequest.current = null;
        } else setInviteSent(true);
      }
    } catch (cause) {
      if (current()) setInviteError(cause instanceof Error ? cause.message : "İzleme daveti gönderilemedi. Yeniden dene.");
    } finally {
      attempt.pending = false;
      if (mounted.current && latestInvite.current.key === attempt.key && inviteRequest.current === attempt) setInviteBusy(false);
    }
  }
  function followSnapshot() {
    const snapshot = latest.current;
    const media = player.current;
    if (!playerReady.current || !snapshot || !media || !connected) return;
    const position = watchPosition(snapshot);
    const playing = snapshot.playing && watch.hostPresent;
    if (!watch.isHost) setProgress({ position, duration: media.getDuration() || 0 });
    suppress.current = { playing, position, until: Date.now() + 1300 };
    if (media.apply) media.apply({ playing, position, rate: snapshot.rate });
    else {
      if (Math.abs(media.getCurrentTime() - position) > 1.5) media.seek(position);
      if (playing && !media.isPlaying()) void media.play().catch(() => setNeedsPlay(true));
      else if (!playing) media.pause();
    }
  }
  useEffect(() => {
    playerReady.current = false;
    setReady(false);
    setNeedsPlay(false);
    suppress.current = null;
    setProgress({ position: 0, duration: 0 });
    return cancelPendingSeek;
  }, [watch.snapshot?.sessionId]);
  const followKey = JSON.stringify([ready, connected, watch.hostPresent, watch.isHost, watch.snapshot?.sessionId, watch.snapshot?.rate]);
  useEffect(() => {
    // The host's player is the source of truth. Pulling it back to our own
    // periodic estimate would swallow a pause tapped inside YouTube's player.
    if (watch.isHost && followed.current === followKey) return;
    followed.current = followKey;
    followSnapshot();
  }, [watch.snapshot, followKey]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const snapshot = latest.current;
      const media = player.current;
      if (!snapshot || !media || !ready || !connected || document.visibilityState !== "visible") return;
      const drift = Math.abs(media.getCurrentTime() - watchPosition(snapshot));
      if (watch.isHost) {
        // Publish the host's actual cursor when buffering or a seek moved it off the estimate.
        if (drift > 1.5) void watch.updatePlayback(media.isPlaying(), media.getCurrentTime()).catch(() => {});
      } else if (drift > 1.5 || media.isPlaying() !== (snapshot.playing && watch.hostPresent)) followSnapshot();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [ready, connected, watch.isHost, watch.hostPresent, watch.updatePlayback]);
  useEffect(() => {
    if (!connected) { cancelPendingSeek(); player.current?.pause(); }
  }, [connected]);
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "visible") void watch.requestSync().catch(() => {});
      else { cancelPendingSeek(); player.current?.pause(); setNeedsPlay(Boolean(latest.current?.playing)); }
    };
    const nativeHidden = () => { cancelPendingSeek(); player.current?.pause(); setNeedsPlay(Boolean(latest.current?.playing)); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("adse-app-hidden", nativeHidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("adse-app-hidden", nativeHidden);
    };
  }, [watch.requestSync]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const media = player.current;
      if (!media) return;
      const duration = media.getDuration();
      const actual = media.getCurrentTime();
      const preview = seekPreview.current;
      const held = preview && Date.now() < preview.until && Math.abs(actual - preview.position) > 0.5;
      if (!held) seekPreview.current = null;
      setProgress({ position: held ? preview.position : actual, duration: Number.isFinite(duration) && duration > 0 ? duration : 0 });
    }, 600);
    return () => window.clearInterval(timer);
  }, []);
  function playback(playing: boolean, position: number, rate?: number) {
    if (!connected || document.visibilityState !== "visible") return;
    if (playing) setNeedsPlay(false);
    const expected = suppress.current;
    const snapshot = latest.current;
    const sameRate = rate === undefined || snapshot?.rate === rate;
    if (!watch.isHost) {
      if (!snapshot || !sameRate || playing !== (snapshot.playing && watch.hostPresent) || Math.abs(watchPosition(snapshot) - position) > 0.8) followSnapshot();
      return;
    }
    if (sameRate && expected && Date.now() < expected.until && expected.playing === playing && Math.abs(position - expected.position) < 3) return;
    if (sameRate && snapshot && snapshot.playing === playing && Math.abs(watchPosition(snapshot) - position) < 1.5) return;
    void watch.updatePlayback(playing, position, rate).catch(report);
  }
  async function shareVideo() {
    if (!watch.canShare || !connected || busy || !url.trim()) return;
    let nextSource;
    try {
      nextSource = parseShareableSource(url, playEdition);
      setUrlError(null);
    } catch (cause) {
      setUrlError(cause instanceof Error ? cause.message : "Video bağlantısını kontrol et.");
      return;
    }
    setError(null); setBusy(true);
    try { await watch.shareSource(nextSource); setUrl(""); }
    catch (cause) { report(cause); }
    finally { setBusy(false); }
  }
  function togglePlayback() {
    if (!watch.isHost || !connected || !playerReady.current) return;
    const media = player.current;
    if (!media) return;
    cancelPendingSeek();
    const playing = !watch.snapshot?.playing;
    const position = media.getCurrentTime();
    suppress.current = { playing, position, until: Date.now() + 1300 };
    void watch.updatePlayback(playing, position).catch(report);
    if (playing) void media.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
    else media.pause();
  }
  function seek(position: number) {
    if (!watch.isHost || !connected || !playerReady.current) return;
    const session = latest.current?.sessionId;
    const playing = latest.current?.playing ?? false;
    suppress.current = { playing, position, until: Date.now() + 1300 };
    seekPreview.current = { position, until: Date.now() + 1800 };
    player.current?.seek(position);
    if (!playing) player.current?.pause();
    setProgress(previous => ({ ...previous, position }));
    if (seekTimer.current !== null) window.clearTimeout(seekTimer.current);
    const timer = window.setTimeout(() => {
      if (seekTimer.current !== timer) return;
      seekTimer.current = null;
      if (latest.current?.sessionId === session && watch.isHost) void watch.updatePlayback(playing, position).catch(report);
    }, 220);
    seekTimer.current = timer;
  }
  function enableLocalPlayback() {
    if (!connected || document.visibilityState !== "visible") return;
    const media = player.current;
    const snapshot = latest.current;
    if (!media || !snapshot || !playerReady.current) return;
    if (!watch.isHost && (!snapshot.playing || !watch.hostPresent)) {
      setNeedsPlay(false);
      followSnapshot();
      return;
    }
    media.seek(watchPosition(snapshot));
    void media.play().then(() => {
      if (latest.current?.sessionId !== snapshot.sessionId || player.current !== media) return;
      setNeedsPlay(false);
      if (watch.isHost) {
        if (!snapshot.playing) void watch.updatePlayback(true, media.getCurrentTime()).catch(report);
      } else followSnapshot();
    }).catch(() => setNeedsPlay(true));
  }
  function changeRate(rate: number) {
    if (!watch.isHost || !connected || !playerReady.current || ![0.75, 1, 1.25, 1.5, 2].includes(rate)) return;
    const snapshot = latest.current;
    if (!snapshot) return;
    cancelPendingSeek();
    void watch.updatePlayback(snapshot.playing, player.current?.getCurrentTime() ?? watchPosition(snapshot), rate).catch(report);
  }
  function handleMediaClosed(position: number, rate: number) {
    cancelPendingSeek();
    const snapshot = latest.current;
    const wasReady = playerReady.current;
    const cursor = wasReady || !snapshot ? position : watchPosition(snapshot);
    playerReady.current = false;
    setReady(false);
    setNeedsPlay(false);
    if (connected && watch.isHost) void watch.updatePlayback(false, cursor, wasReady ? rate : snapshot?.rate ?? rate).catch(report);
  }
  const source = watch.snapshot?.source;
  const sourceForm = <form style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 12 }}
    onSubmit={event => { event.preventDefault(); void shareVideo(); }}>
    <Input label={source ? "Yeni izleme bağlantısı" : "İzleme bağlantısı"} value={url}
      onChange={value => { setUrl(value); setUrlError(null); }} error={urlError ?? undefined}
      placeholder={playEdition ? "YouTube veya video bağlantısı" : "YouTube, film sayfası veya video bağlantısı"} maxLength={4096} />
    <Button fullWidth type="submit" icon="film" loading={busy} disabled={!connected || !watch.canShare || !url.trim()}>
      {source ? "Videoyu değiştir" : "Videoyu odaya getir"}
    </Button>
  </form>;
  const playerChrome: SharedPlayerChrome = {
    playing: Boolean(watch.snapshot?.playing && watch.hostPresent), position: progress.position,
    duration: progress.duration, volume, rate: watch.snapshot?.rate ?? 1, quiet,
    ready, canSync: connected && watch.hostPresent, localPlaybackRequired: needsPlay && source?.kind !== "site",
    onTogglePlayback: togglePlayback, onSeek: seek, onRateChange: changeRate,
    onVolumeChange: value => { setVolume(value); player.current?.setVolume(value / 100, true); },
    onSync: () => void watch.requestSync().catch(report), onEnableLocalPlayback: enableLocalPlayback,
    onQuietChange: value => { if (playerIdentityRef.current === playerIdentity) quietLease.current?.setQuiet(value); },
  };
  const hostName = watch.snapshot ? state.partnerProfiles?.[watch.snapshot.hostPartner]?.name || "Videoyu açan kişi" : "";
  const voiceActive = ["calling", "connecting", "connected"].includes(voice.status);
  const voiceLabel = voice.status === "connected" ? "Sesli görüşmedesiniz" : voice.status === "calling" ? "Aranıyor…" : voice.status === "connecting" ? "Ses bağlantısı kuruluyor…" : voice.status === "ringing" ? `${partnerName} arıyor` : "Sesin de yanımda olsun";
  return <BottomSheet open title="Birlikte izleyelim" onClose={close}>
    <audio ref={voice.remoteAudioRef} autoPlay playsInline />
    <Surface background={colors.mintSoft} padding={14}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Icon name="heart" size={25} /><span style={{ minWidth: 0, overflowWrap: "anywhere" }}><strong style={{ fontSize: 13 }}>{peer ? `${partnerName} odada` : `${partnerName} bekleniyor`}</strong><span role="status" style={{ display: "block", fontSize: 11, lineHeight: 1.6, marginTop: 4 }}>{connected ? "Özel izleme odanız açık" : enabled ? "Odaya bağlanılıyor…" : "Birlikte izlemek için internet ve ortak dünyanız gerekiyor."}</span></span></div>
    </Surface>
    {!peer && <>
      <Button fullWidth variant="secondary" icon={inviteSent ? "check" : "heart"} loading={inviteBusy} disabled={!enabled || !inviteScope || !cloud.room || cloud.room.members.length < 2 || inviteSent} onClick={() => void invitePartner()}>{inviteSent ? "İzleme daveti gönderildi" : "Birlikte izlemeye davet et"}</Button>
      {(inviteSent || (cloud.room?.members.length ?? 0) < 2) && <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>{inviteSent ? `${partnerName} daveti kabul ettiğinde izleme odasına katılabilir.` : "Sevgilin ortak dünyanıza katıldıktan sonra izleme daveti gönderebilirsin."}</p>}
      {inviteError && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.danger }}>{inviteError}</p>}
    </>}
    {oldAndroid ? <Surface background={colors.goldSoft} padding={15}><p style={{ fontSize: 13, lineHeight: 1.7, margin: "0 0 8px" }}>YouTube ve sesli sohbet için Android uygulamasını güncelleyin. Mevcut ADSE’nin üzerine kurulabilir.</p><a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ color: colors.primary, fontWeight: 800, display: "inline-flex", minHeight: 44, alignItems: "center" }}>Android sürümünü güncelle</a></Surface> : <>
      {!source ? <>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: colors.textSecondary }}>Videoyu odaya getiren kişi yönetir. Diğer telefon aynı anda aynı sahneyi takip eder.</p>
        {sourceForm}
      </> : <>
        <Surface background={colors.lavenderSoft} padding={13}>
          <strong style={{ fontSize: 13, overflowWrap: "anywhere" }}>{watch.isHost ? "Odanın yöneticisi sensin" : watch.hostPresent ? `${hostName} yönetiyor` : "Yönetici odadan ayrıldı"}</strong>
          <p role="status" style={{ margin: "5px 0 0", fontSize: 12, lineHeight: 1.6, color: colors.textSecondary }}>{watch.isHost ? "Başlatma, duraklatma, süre ve hız sende." : watch.hostPresent ? "Bu telefon yöneticiyi takip ediyor." : "Yönetici dönene kadar video beklemede."} Ses, TV seçimi ve tam ekran sana özel.</p>
        </Surface>
        <SharedVideoPlayer key={playerIdentity} ref={player} source={source} sessionId={watch.snapshot!.sessionId}
          scopeKey={watch.scope} connected={connected} canControl={watch.isHost} chrome={playerChrome}
          onReady={() => { playerReady.current = true; setReady(true); setNeedsPlay(false); player.current?.setVolume(volume / 100); }}
          onReadyChange={value => { playerReady.current = value; setReady(value); }}
          onClosed={handleMediaClosed} onPlayback={playback} onAutoplayBlocked={() => setNeedsPlay(true)}
          onError={() => { cancelPendingSeek(); playerReady.current = false; setReady(false); }} />
        {watch.canShare && <details key={"source-form:" + playerIdentity}><summary style={{ minHeight: 44, display: "flex", alignItems: "center", fontSize: 12, color: colors.primary, cursor: "pointer" }}>Başka bir video seç</summary>{sourceForm}</details>}
        <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" style={{ fontSize: 12, minHeight: 44, display: "inline-flex", alignItems: "center", color: colors.primary }}>Videoyu kendi sitesinde aç</a>
      </>}
      <p style={{ fontSize: 11, lineHeight: 1.7, color: colors.textSecondary, margin: 0 }}>{playEdition ? "YouTube kendi oynatıcısında, .mp4 gibi doğrudan video bağlantıları ADSE oynatıcısında açılır. Yalnız izleme hakkınız olan videoları paylaşın." : "YouTube kendi oynatıcısında açılır. Android’de video sayfasını veya doğrudan video bağlantısını ekleyebilirsin. TV düğmesi yalnızca videoyu gönderir. Bazı siteler ortak oynatmaya veya TV’de izlemeye izin vermeyebilir."}</p>
      <Surface background={colors.lavenderSoft} padding={15}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 11 }}><Icon name="mic" size={25} /><span role="status" style={{ fontWeight: 800, fontSize: 13, overflowWrap: "anywhere" }}>{voiceLabel}</span></div>
        {voice.status === "ringing" ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Button fullWidth icon="phone" onClick={() => void voice.accept()}>Kabul et</Button><Button fullWidth variant="secondary" onClick={voice.decline}>Reddet</Button></div> : voiceActive ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Button fullWidth variant="secondary" icon="mic" disabled={voice.status !== "connected"} onClick={voice.toggleMute}>{voice.muted ? "Mikrofonu aç" : "Mikrofonu kapat"}</Button><Button fullWidth variant="danger" icon="phone" onClick={voice.hangUp}>Görüşmeyi bitir</Button></div> : <Button fullWidth icon="phone" disabled={!peer || !connected || !enabled} onClick={() => void voice.call()}>Sesli ara</Button>}
        {voice.needsAudioTap && <Button fullWidth variant="secondary" onClick={() => void voice.resumeAudio()}>Karşı tarafın sesini aç</Button>}
        {voice.error && <p role="alert" style={{ margin: "10px 0 0", fontSize: 12, color: colors.danger, lineHeight: 1.7 }}>{voice.error}</p>}
        <p style={{ margin: "10px 0 0", fontSize: 12, color: colors.textSecondary, lineHeight: 1.6 }}>
          {!peer && "Sesli görüşme için ikiniz de bu odaya katılın. "}
          {voiceActive ? "Kulaklık film sesinin konuşmaya karışmasını azaltır. Odadan çıkınca görüşme biter."
            : "WhatsApp görüşmesi mikrofonu meşgul edebilir. ADSE’den aramadan önce diğer görüşmeyi bitirin."}
        </p>
      </Surface>
    </>}
    {(error || watch.error) && <p role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.7, margin: 0 }}>{error || watch.error}</p>}
  </BottomSheet>;
}

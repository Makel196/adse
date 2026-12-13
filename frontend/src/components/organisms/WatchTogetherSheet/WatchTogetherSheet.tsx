import { useEffect, useRef, useState } from "react";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { SharedVideoPlayer, type SharedPlayerHandle } from "@/components/organisms/SharedVideoPlayer";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { useAppStore } from "@/hooks/useAppStore";
import { useWatchTogether } from "@/hooks/useWatchTogether";
import { useWatchVoice } from "@/hooks/useWatchVoice";
import { parseWatchSource, watchPosition } from "@/utils/watchTogether";
import { APK_DOWNLOAD_URL } from "@/utils/installLinks";
import { newPresenceInstanceId } from "@/utils/cloudEpoch";
import { colors } from "@/constants/theme";
import { getRoomVoiceIceServers, isWatchTransportError } from "@/services/cloudService";
import { inviteWatch, watchInviteScopeKey, type WatchInviteRequest } from "@/services/watchInviteService";
import { supportsInlineNativeSiteWatch, type NativeSitePresentation } from "@/services/nativeSiteWatchService";

function timeLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
function RoomRange({ label, value, max, onChange, disabled = false }: { label: string; value: number; max: number; onChange: (value: number) => void; disabled?: boolean }) {
  return <div className="squircle-range-control">
    <Squircle radius={3} background={colors.surfaceAlt} className="squircle-range-track"><Squircle radius={3} background={colors.primary} style={{ height: "100%", width: `${Math.min(100, value / Math.max(1, max) * 100)}%` }} /></Squircle>
    <input className="squircle-range" type="range" min={0} max={max} step={1} value={Math.min(value, max)} disabled={disabled} aria-label={label} onChange={event => onChange(Number(event.target.value))} style={{ width: "100%", margin: 0, minHeight: 44 }} />
  </div>;
}

export function WatchTogetherSheet({ initialUrl = "", onClose }: { initialUrl?: string; onClose: () => void }) {
  const cloud = useCloudAccount();
  const { state } = useAppStore();
  const enabled = Boolean(cloud.room && cloud.user && cloud.networkOnline !== false && !cloud.offlineWorld);
  const watch = useWatchTogether({ enabled, roomId: cloud.room?.id ?? null, userId: cloud.user?.id ?? null, partner: cloud.room?.partner ?? null });
  const other = cloud.room?.partner === "sevgi" ? "adil" : "sevgi";
  const partnerName = state.partnerProfiles?.[other]?.name || "Sevgilin";
  const peer = watch.peers.find(person => person.userId !== cloud.user?.id && cloud.room?.members.some(member => member.userId === person.userId));
  const connected = watch.connection === "connected";
  const voice = useWatchVoice({ enabled, roomId: cloud.room?.id ?? null, userId: cloud.user?.id ?? null, instanceId: watch.instanceId, peerInstanceId: peer?.instanceId ?? null, transportConnected: connected, getIceServers: () => getRoomVoiceIceServers(cloud.room!.id) });
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [sitePresentation, setSitePresentation] = useState<NativeSitePresentation | null>(null);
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
  const suppress = useRef<{ playing: boolean; position: number; until: number } | null>(null);
  const seekTimer = useRef<number | null>(null);
  const seekPreview = useRef<{ position: number; until: number } | null>(null);
  const nativeVersion = typeof navigator === "undefined" ? null : navigator.userAgent.match(/ADSEAndroid\/(\d+)\.(\d+)/i);
  const oldAndroid = Boolean(nativeVersion && (Number(nativeVersion[1]) < 2 || Number(nativeVersion[1]) === 2 && Number(nativeVersion[2]) < 1));

  function close() {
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
    if (!inviteScope || !enabled || !cloud.room || cloud.room.members.length < 2 || inviteSent || inviteRequest.current?.pending) return;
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
    suppress.current = { playing, position, until: Date.now() + 1300 };
    if (media.apply) media.apply({ playing, position, rate: snapshot.rate });
    else {
      if (Math.abs(media.getCurrentTime() - position) > 1.5) media.seek(position);
      if (playing && !media.isPlaying()) void media.play().catch(() => setNeedsPlay(true));
      else if (!playing) media.pause();
    }
  }
  useEffect(() => { playerReady.current = false; setReady(false); setSitePresentation(null); setNeedsPlay(false); setPlayerError(null); seekPreview.current = null; }, [watch.snapshot?.sessionId]);
  useEffect(() => {
    followSnapshot();
  }, [watch.snapshot, ready, connected, watch.hostPresent]);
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
    if (!connected) player.current?.pause();
  }, [connected]);
  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === "visible") void watch.requestSync().catch(() => {});
      else { player.current?.pause(); setNeedsPlay(Boolean(latest.current?.playing)); }
    };
    const nativeHidden = () => { player.current?.pause(); setNeedsPlay(Boolean(latest.current?.playing)); };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("adse-app-hidden", nativeHidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("adse-app-hidden", nativeHidden);
      if (seekTimer.current) window.clearTimeout(seekTimer.current);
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
    if (!watch.canShare) return;
    setError(null); setBusy(true);
    try { await watch.shareSource(parseWatchSource(url)); }
    catch (cause) { report(cause); }
    finally { setBusy(false); }
  }
  function togglePlayback() {
    if (!watch.isHost) return;
    const media = player.current;
    if (!media) return;
    const playing = !watch.snapshot?.playing;
    const position = media.getCurrentTime();
    suppress.current = { playing, position, until: Date.now() + 1300 };
    void watch.updatePlayback(playing, position).catch(report);
    if (playing) void media.play().then(() => setNeedsPlay(false)).catch(() => setNeedsPlay(true));
    else media.pause();
  }
  function seek(position: number) {
    if (!watch.isHost) return;
    const session = latest.current?.sessionId;
    const playing = latest.current?.playing ?? false;
    suppress.current = { playing, position, until: Date.now() + 1300 };
    seekPreview.current = { position, until: Date.now() + 1800 };
    player.current?.seek(position);
    if (!playing) player.current?.pause();
    setProgress(previous => ({ ...previous, position }));
    if (seekTimer.current) window.clearTimeout(seekTimer.current);
    seekTimer.current = window.setTimeout(() => {
      seekTimer.current = null;
      if (latest.current?.sessionId === session && watch.isHost) void watch.updatePlayback(playing, position).catch(report);
    }, 220);
  }
  function enableLocalPlayback() {
    const media = player.current;
    const snapshot = latest.current;
    if (!media || !snapshot) return;
    media.seek(watchPosition(snapshot));
    void media.play().then(() => {
      if (latest.current?.sessionId !== snapshot.sessionId || player.current !== media) return;
      setNeedsPlay(false);
      if (watch.isHost) {
        if (!snapshot.playing) void watch.updatePlayback(true, media.getCurrentTime()).catch(report);
      } else followSnapshot();
    }).catch(() => setNeedsPlay(true));
  }
  const source = watch.snapshot?.source;
  const sitePlayerControls = source?.kind === "site" && typeof navigator !== "undefined" && supportsInlineNativeSiteWatch(navigator.userAgent) && (sitePresentation === "player" || sitePresentation === "fullscreen");
  const hostName = watch.snapshot ? state.partnerProfiles?.[watch.snapshot.hostPartner]?.name || "Videoyu açan kişi" : "";
  const voiceActive = ["calling", "connecting", "connected"].includes(voice.status);
  const voiceLabel = voice.status === "connected" ? "Sesli görüşmedesiniz" : voice.status === "calling" ? "Aranıyor…" : voice.status === "connecting" ? "Ses bağlantısı kuruluyor…" : voice.status === "ringing" ? `${partnerName} arıyor` : "Sesin de yanımda olsun";
  return <BottomSheet open title="Birlikte izleyelim" onClose={close}>
    <audio ref={voice.remoteAudioRef} autoPlay playsInline />
    <Surface background={colors.mintSoft} padding={14}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Icon name="heart" size={25} /><span style={{ minWidth: 0, overflowWrap: "anywhere" }}><strong style={{ fontSize: 13 }}>{peer ? `${partnerName} odada` : `${partnerName} bekleniyor`}</strong><span role="status" style={{ display: "block", fontSize: 11, lineHeight: 1.6, marginTop: 4 }}>{connected ? "Özel izleme odanız açık" : enabled ? "Odaya bağlanılıyor…" : "Birlikte izlemek için internet ve ortak dünyanız gerekiyor."}</span></span></div>
    </Surface>
    <Button fullWidth variant="secondary" icon={inviteSent ? "check" : "heart"} loading={inviteBusy} disabled={!enabled || !inviteScope || !cloud.room || cloud.room.members.length < 2 || inviteSent} onClick={() => void invitePartner()}>{inviteSent ? "İzleme daveti gönderildi" : "Birlikte izlemeye davet et"}</Button>
    <p role="status" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>{inviteSent ? `${partnerName} daveti kabul ettiğinde izleme odasına katılabilir.` : cloud.room && cloud.room.members.length < 2 ? "Sevgilin ortak dünyanıza katıldıktan sonra izleme daveti gönderebilirsin." : "Sevgiline özel davet gönder. Katıl dediğinde bu odaya gelir."}</p>
    {inviteError && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.danger }}>{inviteError}</p>}
    {oldAndroid ? <Surface background={colors.goldSoft} padding={15}><p style={{ fontSize: 13, lineHeight: 1.7, margin: "0 0 8px" }}>YouTube ve sesli sohbet için Android uygulamasını güncelleyin. Mevcut ADSE’nin üzerine kurulabilir.</p><a href={APK_DOWNLOAD_URL} referrerPolicy="no-referrer" style={{ color: colors.primary, fontWeight: 800, display: "inline-flex", minHeight: 44, alignItems: "center" }}>Android sürümünü güncelle</a></Surface> : <>
      {!source ? <>
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7, color: colors.textSecondary }}>İkiniz de bu odayı açın. Videoyu odaya getiren kişi yönetir; diğer telefon onun oynatmasını, zamanını ve hızını takip eder.</p>
        <Input label="İzleme bağlantısı" value={url} onChange={setUrl} placeholder="YouTube, film sayfası veya video bağlantısı" maxLength={4096} />
        <Button fullWidth icon="film" loading={busy} disabled={!connected || !watch.canShare || !url.trim()} onClick={() => void shareVideo()}>Videoyu odaya getir</Button>
      </> : <>
        <Surface background={colors.lavenderSoft} padding={13}>
          <strong style={{ fontSize: 13 }}>{watch.isHost ? "Odanın yöneticisi sensin" : watch.hostPresent ? `${hostName} yönetiyor` : "Yönetici odadan ayrıldı"}</strong>
          <p role="status" style={{ margin: "5px 0 0", fontSize: 12, lineHeight: 1.7, color: colors.textSecondary }}>{watch.isHost ? "Başlatma, duraklatma, zaman ve hız senin telefonundan yönetilir." : watch.hostPresent ? "Oynatıcı yöneticiyi takip eder. İlk açılışta bu telefonda izlemeyi bir kez etkinleştirmen gerekebilir." : "Video beklemede. Yönetici dönebilir veya yeni bir video seçerek yeni oturum açabilirsin."} Ses ve tam ekran her telefonda ayrıdır.</p>
        </Surface>
        <SharedVideoPlayer key={`${watch.scope}:${watch.snapshot!.sessionId}`} ref={player} source={source} sessionId={watch.snapshot!.sessionId} scopeKey={watch.scope} connected={connected} canControl={watch.isHost} onPresentationChange={setSitePresentation} onReady={() => { playerReady.current = true; setReady(true); setPlayerError(null); player.current?.setVolume(volume / 100); }} onReadyChange={value => { playerReady.current = value; setReady(value); }} onClosed={(position, rate) => { const snapshot = latest.current; const wasReady = playerReady.current; const cursor = wasReady || !snapshot ? position : watchPosition(snapshot); playerReady.current = false; setReady(false); setNeedsPlay(false); if (connected && watch.isHost) void watch.updatePlayback(false, cursor, wasReady ? rate : snapshot?.rate ?? rate).catch(report); }} onPlayback={playback} onError={setPlayerError} onAutoplayBlocked={() => setNeedsPlay(true)} />
        {playerError && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.danger }}>{playerError}</p>}
        {needsPlay && source.kind !== "site" && <Button fullWidth variant="secondary" icon="play-video" onClick={enableLocalPlayback}>{watch.isHost ? "Bu telefonda videoyu başlat" : "Bu telefonda izlemeyi etkinleştir"}</Button>}
        <div style={{ display: "grid", gridTemplateColumns: watch.isHost ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: 8 }}>{watch.isHost && <Button fullWidth style={{ height: 56, minHeight: 56, padding: "8px 12px" }} icon={watch.snapshot?.playing ? "pause-video" : "play-video"} disabled={!ready || !connected} onClick={togglePlayback}>{watch.snapshot?.playing ? "Duraklat" : "Birlikte başlat"}</Button>}<Button fullWidth style={{ height: 56, minHeight: 56, padding: "8px 12px" }} variant="secondary" icon="sync" disabled={!connected || !watch.hostPresent} onClick={() => void watch.requestSync().catch(report)}>Aynı ana gel</Button></div>
        {source.kind !== "site" || sitePlayerControls ? <><div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: colors.textSecondary }}><span>{timeLabel(progress.position)}</span><span>{timeLabel(progress.duration)}</span></div>
        <RoomRange label="Video zamanı" value={progress.position} max={Math.max(1, Math.floor(progress.duration))} disabled={!watch.isHost || !ready || !connected || !progress.duration} onChange={seek} />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span>Video sesi</span><span>{volume}%</span></div>
        <RoomRange label="Video ses seviyesi" value={volume} max={100} onChange={value => { setVolume(value); player.current?.setVolume(value / 100, true); }} /></> : <p style={{ margin: 0, fontSize: 11, lineHeight: 1.7, color: colors.textSecondary }}>{watch.isHost ? "Film zamanı ve hızı senin kontrolünde." : "Film zamanı ve hızı yöneticiyi takip eder; yerel değişiklikler onun konumuna geri döner."} Ses ve tam ekran yalnızca kendi telefonunu etkiler.</p>}
        {watch.canShare && <details><summary style={{ minHeight: 44, display: "flex", alignItems: "center", fontSize: 12, color: colors.primary, cursor: "pointer" }}>Başka bir video seç</summary><div style={{ display: "grid", gap: 10 }}><Input label="Yeni izleme bağlantısı" value={url} onChange={setUrl} placeholder="YouTube, film sayfası veya video bağlantısı" maxLength={4096} /><Button fullWidth loading={busy} disabled={!connected || !watch.canShare || !url.trim()} onClick={() => void shareVideo()}>Videoyu değiştir</Button></div></details>}
        <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" style={{ fontSize: 12, minHeight: 44, display: "inline-flex", alignItems: "center", color: colors.primary }}>Videoyu kendi sitesinde aç</a>
      </>}
      <p style={{ fontSize: 11, lineHeight: 1.7, color: colors.textSecondary, margin: 0 }}>YouTube ve doğrudan .mp4 / .webm / .ogg videoları desteklenir. Güncel Android uygulamasında HDFilmCehennemi film sayfaları için deneysel ortak kontrol bulunur; her oynatıcı çalışmayabilir. Her telefon videoyu kendi internetinden oynatır.</p>
      <Surface background={colors.lavenderSoft} padding={15}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 11 }}><Icon name="mic" size={25} /><span role="status" style={{ fontWeight: 800, fontSize: 13, overflowWrap: "anywhere" }}>{voiceLabel}</span></div>
        {voice.status === "ringing" ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Button fullWidth icon="phone" onClick={() => void voice.accept()}>Kabul et</Button><Button fullWidth variant="secondary" onClick={voice.decline}>Reddet</Button></div> : voiceActive ? <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}><Button fullWidth variant="secondary" icon="mic" disabled={voice.status !== "connected"} onClick={voice.toggleMute}>{voice.muted ? "Mikrofonu aç" : "Mikrofonu kapat"}</Button><Button fullWidth variant="danger" icon="phone" onClick={voice.hangUp}>Görüşmeyi bitir</Button></div> : <Button fullWidth icon="phone" disabled={!peer || !connected || !enabled} onClick={() => void voice.call()}>Sesli ara</Button>}
        {voice.needsAudioTap && <Button fullWidth variant="secondary" onClick={() => void voice.resumeAudio()}>Karşı tarafın sesini aç</Button>}
        {voice.error && <p role="alert" style={{ margin: "10px 0 0", fontSize: 12, color: colors.danger, lineHeight: 1.7 }}>{voice.error}</p>}
        <p style={{ margin: "10px 0 0", fontSize: 11, color: colors.textSecondary, lineHeight: 1.7 }}>Sesli görüşme için ikinizin de bu odada olması gerekir. Kulaklık film sesinin konuşmaya karışmasını azaltır. Odadan çıkınca görüşme biter.</p>
      </Surface>
    </>}
    {(error || watch.error) && <p role="alert" style={{ fontSize: 12, color: colors.danger, lineHeight: 1.7, margin: 0 }}>{error || watch.error}</p>}
  </BottomSheet>;
}

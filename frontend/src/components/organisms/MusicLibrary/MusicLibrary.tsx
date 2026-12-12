import { useMemo, useState } from "react";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { LinkifiedText } from "@/components/atoms/LinkifiedText/LinkifiedText";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { EmptyState } from "@/components/molecules/EmptyState";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import {
  MAX_MUSIC_ARTIST_LENGTH,
  MAX_MUSIC_NOTE_LENGTH,
  MAX_MUSIC_TITLE_LENGTH,
  MAX_MUSIC_URL_LENGTH,
  parseMusic,
  serializeMusic,
  type MusicContent,
} from "@/utils/music";
import { getPartners } from "@/utils/partners";

interface MusicEditor {
  id: string | null;
  content: MusicContent;
}

/** A different world or device identity gets a fresh composer. */
export function MusicLibrary() {
  const cloud = useCloudAccount();
  const { activePartner } = useAppStore();
  const scope = JSON.stringify([
    cloud.config?.url ?? "local",
    cloud.user?.id ?? cloud.offlineWorld?.userId ?? "local",
    cloud.room?.id ?? cloud.offlineWorld?.roomId ?? "local",
    activePartner,
  ]);
  return <WorldMusicLibrary key={scope} />;
}

function WorldMusicLibrary() {
  const { state, addMusic, updateMusic, deleteMusic, notificationDestination } = useAppStore();
  const partners = getPartners(state);
  const [editor, setEditor] = useState<MusicEditor | null>(null);
  const [error, setError] = useState("");
  const songs = useMemo(() => state.loveNotes.flatMap((item) => {
    if (item.deleted) return [];
    const music = parseMusic(item.text);
    return music ? [{ item, music }] : [];
  }).sort((a, b) => b.item.updatedAt - a.item.updatedAt), [state.loveNotes]);
  const nativeAndroid = typeof navigator !== "undefined" && /ADSEAndroid\//i.test(navigator.userAgent);
  const missingTarget = useNotificationTarget(notificationDestination, "music", songs.some(({ item }) => item.id === notificationDestination?.entityId));

  function openEditor(id: string | null = null, content?: MusicContent) {
    setError("");
    setEditor({ id, content: content ? { ...content } : { title: "", artist: "", url: "", note: "" } });
  }

  function change(field: keyof MusicContent, value: string) {
    setEditor((current) => current ? { ...current, content: { ...current.content, [field]: value } } : null);
    setError("");
  }

  function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    try {
      // Show field validation here while the store independently validates writes.
      serializeMusic(editor.content);
      const saved = editor.id ? updateMusic(editor.id, editor.content) : addMusic(editor.content);
      if (!saved) {
        setError("Şarkı kaydedilemedi. Yazdıkların burada duruyor; yeniden deneyebilirsin.");
        return;
      }
      setEditor(null);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Şarkı kaydedilemedi. Yeniden deneyelim.");
    }
  }

  return <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
    <Surface background={colors.cardLavender} padding={20}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Squircle as="span" radius={radii.control} background={colors.surfaceRaised}
            style={{ width: 48, height: 48, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="music" size={29} animate="loop" />
          </Squircle>
          <div style={{ minWidth: 0, flex: 1 }}>
            <span className="eyebrow" style={{ fontSize: 9, color: colors.textSecondary }}>BİR ŞARKI, BİRAZ BİZ</span>
            <h2 style={{ margin: "5px 0 0", fontSize: 21, letterSpacing: "-.6px", color: colors.ink }}>Müziklerimiz</h2>
          </div>
        </div>
        <p style={{ margin: 0, color: colors.textSecondary, fontSize: 13, lineHeight: 1.7 }}>
          Her dinleyişte birbirimizi hatırlayacağımız şarkılar ve küçük anıları.
        </p>
        {songs.length > 0 && <Button fullWidth icon="plus" onClick={() => openEditor()}>Bir şarkı ekle</Button>}
      </div>
    </Surface>

    {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
    {songs.length === 0 && <EmptyState
      icon="music"
      title="Bizim şarkımız hangisi?"
      description="Size birbirinizi hatırlatan ilk şarkıyı ekleyin. İsterseniz dinleme bağlantısını ve küçük bir anısını da bırakın."
      actionLabel="İlk şarkımızı ekle"
      onAction={() => openEditor()}
    />}

    {songs.map(({ item, music }) => <Surface key={item.id} id={notificationTargetId("music", item.id)} padding={16}
      background={item.author === "adil" ? colors.cardLavender : colors.cardRose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0, overflowWrap: "anywhere" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <Squircle as="span" radius={radii.md} background={colors.surfaceRaised}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, flexShrink: 0 }}>
            <Icon name="music" size={26} />
          </Squircle>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h3 style={{ margin: 0, fontSize: 16, lineHeight: 1.45, fontWeight: 800, color: colors.ink }}>{music.title}</h3>
            {music.artist && <p style={{ margin: "4px 0 0", fontSize: 12, lineHeight: 1.5, color: colors.textSecondary }}>{music.artist}</p>}
            <div style={{ marginTop: 9, minWidth: 0 }}><Badge partner={item.author} label={partners[item.author].name} /></div>
          </div>
        </div>
        {music.note && <p style={{ margin: 0, color: colors.ink, fontSize: 13, lineHeight: 1.75 }}><LinkifiedText text={music.note} /></p>}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
          {music.url && <Squircle as="a" href={music.url} target={nativeAndroid ? "_self" : "_blank"}
            aria-label={`${music.title} şarkısını dinle`}
            rel="noopener noreferrer" referrerPolicy="no-referrer" radius={radii.button} background={colors.surfaceRaised}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "10px 14px", gap: 8, fontSize: 13, fontWeight: 800, color: colors.primary, textDecoration: "none" }}>
            <Icon name="play-video" size={19} /> Dinle
          </Squircle>}
          <div style={{ display: "flex", gap: 6, marginLeft: "auto", flexShrink: 0 }}>
            <Squircle as="button" radius={radii.button} background={colors.surfaceRaised}
              aria-label={`${music.title} şarkısını düzenle`} onClick={() => openEditor(item.id, music)}
              style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="edit" size={19} />
            </Squircle>
            <Squircle as="button" radius={radii.button} background={colors.surfaceRaised}
              aria-label={`${music.title} şarkısını sil`} onClick={() => deleteMusic(item.id)}
              style={{ width: 44, height: 44, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="trash" size={18} />
            </Squircle>
          </div>
        </div>
      </div>
    </Surface>)}

    <BottomSheet open={editor !== null} title={editor?.id ? "Şarkıyı düzenle" : "Bize bir şarkı ekle"} onClose={() => setEditor(null)}>
      {editor && <form onSubmit={save} noValidate style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
        <Input label="Şarkının adı (zorunlu)" placeholder="Bize iyi gelen o şarkı" value={editor.content.title}
          onChange={(value) => change("title", value)} maxLength={MAX_MUSIC_TITLE_LENGTH} />
        <Input label="Sanatçı (isteğe bağlı)" placeholder="Kim söylüyor?" value={editor.content.artist}
          onChange={(value) => change("artist", value)} maxLength={MAX_MUSIC_ARTIST_LENGTH} />
        <Input label="Dinleme bağlantısı (isteğe bağlı)" placeholder="https://..." value={editor.content.url}
          onChange={(value) => change("url", value)} maxLength={MAX_MUSIC_URL_LENGTH}
          helperText="YouTube, Spotify veya başka bir müzik bağlantısı ekleyebilirsin." />
        <Input label="Bu şarkının bizdeki yeri (isteğe bağlı)" multiline rows={4}
          placeholder="Bu şarkı sana bizi nasıl hatırlatıyor?" value={editor.content.note}
          onChange={(value) => change("note", value)} maxLength={MAX_MUSIC_NOTE_LENGTH} />
        {error && <p role="alert" style={{ margin: 0, color: colors.danger, fontSize: 12, fontWeight: 600, lineHeight: 1.6 }}>{error}</p>}
        <Button type="submit" fullWidth icon="check">{editor.id ? "Değişiklikleri kaydet" : "Şarkıyı ekle"}</Button>
      </form>}
    </BottomSheet>
  </div>;
}

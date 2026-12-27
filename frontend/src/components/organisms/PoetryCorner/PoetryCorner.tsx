import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { NoteReactions } from "@/components/molecules/NoteReactions";
import { noteWrittenAt } from "@/utils/reactions";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { formatShortDate } from "@/utils/format";
import {
  MAX_POEM_LENGTH,
  parsePoem,
  serializePoem,
} from "@/utils/poetry";

export function PoetryCorner() {
  const { state, activePartner, addLoveNote, updatePoem, deleteLoveNote, notificationDestination } = useAppStore();
  const cloud = useCloudAccount();
  const scope = JSON.stringify([cloud.config?.url ?? null, cloud.user?.id ?? cloud.offlineWorld?.userId ?? null, cloud.room?.id ?? cloud.offlineWorld?.roomId ?? null, activePartner]);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const partners = getPartners(state);
  const [composeOpen, setComposeOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [poet, setPoet] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftScope, setDraftScope] = useState(scope);
  const [returnToNotebook, setReturnToNotebook] = useState(false);
  const poems = useMemo(
    () =>
      state.loveNotes
        .filter((note) => !note.deleted)
        .flatMap((note) => {
          const poem = parsePoem(note.text);
          return poem ? [{ note, poem }] : [];
        })
        .sort((a, b) => noteWrittenAt(b.note) - noteWrittenAt(a.note)),
    [state.loveNotes],
  );
  const latest = poems[0];
  const featured = latest?.poem;
  useEffect(() => {
    setComposeOpen(false); setNotebookOpen(false); setEditingId(null);
    setTitle(""); setBody(""); setPoet(""); setError("");
    setDraftScope(scope); setReturnToNotebook(false);
  }, [scope]);
  useEffect(() => {
    if (notificationDestination?.category === "poetry" && notificationDestination.entityId) {
      setComposeOpen(false); setEditingId(null); setReturnToNotebook(false);
      setNotebookOpen(true);
    }
  }, [notificationDestination]);
  const missingTarget = useNotificationTarget(notificationDestination, "poetry",
    poems.some(({ note }) => note.id === notificationDestination?.entityId), notebookOpen);

  function openComposer(entry?: (typeof poems)[number], fromNotebook = false) {
    if (scopeRef.current !== scope) return;
    setEditingId(entry?.note.id ?? null);
    setTitle(entry?.poem.title ?? "");
    setBody(entry?.poem.body ?? "");
    setPoet(entry?.poem.poet ?? "");
    setDraftScope(scope); setReturnToNotebook(fromNotebook); setError("");
    setNotebookOpen(false); setComposeOpen(true);
  }
  function closeComposer() {
    if (scope !== scopeRef.current || draftScope !== scopeRef.current) return;
    setComposeOpen(false); setEditingId(null); setError("");
    if (returnToNotebook && draftScope === scopeRef.current) setNotebookOpen(true);
  }
  function savePoem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftScope !== scopeRef.current) return;
    try {
      const content = { title, body, poet };
      const text = serializePoem(content);
      if (editingId) {
        if (!updatePoem(editingId, content)) {
          setError("Şiir güncellenemedi. Kayıt kaldırılmış olabilir; yeniden deneyebilirsin.");
          return;
        }
      } else addLoveNote(text);
      setTitle("");
      setBody("");
      setPoet("");
      setError("");
      closeComposer();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Dizelerin kaydedilemedi, yeniden deneyelim.",
      );
    }
  }

  return (
    <>
      <Surface background={colors.cardPoetry} padding={22}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <Squircle
              as="span"
              radius={16}
              background={colors.surfaceRaised}
              style={{
                width: 42,
                height: 42,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icon name="note" size={24} />
            </Squircle>
            <div style={{ flex: 1 }}>
              <span
                className="eyebrow"
                style={{ fontSize: 8, color: colors.textSecondary }}
              >
                KELİMELER DE SARILIR
              </span>
              <h2
                style={{
                  fontSize: 20,
                  letterSpacing: "-.7px",
                  margin: "3px 0 0",
                  fontWeight: 800,
                }}
              >
                Sana birkaç dize
              </h2>
            </div>
            <span
              aria-hidden="true"
              style={{
                fontFamily: "Georgia, serif",
                fontSize: 51,
                color: colors.rose,
                lineHeight: 1,
              }}
            >
              “
            </span>
          </div>
          <div style={{ padding: "4px 0 0" }}>
            <h3
              style={{
                fontSize: 14,
                fontWeight: 800,
                margin: "0 0 11px",
                color: colors.ink,
              }}
            >
              {featured?.title || (latest ? "Kalbinden birkaç dize" : "İlk şiiriniz sizi bekliyor")}
            </h3>
            <p
              style={{
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                fontSize: 13,
                lineHeight: 2,
                margin: 0,
                color: colors.textSecondary,
                display: "-webkit-box",
                WebkitLineClamp: 6,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {featured?.body ?? "Bu defter henüz boş. Birbirinize bırakacağınız ilk dizelerle başlayın."}
            </p>
            <span
              style={{
                display: "block",
                fontSize: 10,
                color: colors.textSecondary,
                lineHeight: 1.7,
                marginTop: 13,
              }}
            >
              {latest ? (
                <>
                  {featured?.poet ? `${featured.poet} · ` : ""}
                  {partners[latest.note.author].name} bıraktı
                </>
              ) : (
                "Yalnızca sizin eklediğiniz şiirler burada görünür."
              )}
            </span>
          </div>
          {latest && <NoteReactions key={latest.note.id} note={latest.note} />}
          <Button
            fullWidth
            variant="ghost"
            icon="note"
            onClick={() => openComposer()}
          >
            Bir şiir bırak
          </Button>
          {poems.length > 0 && (
            <button
              className="text-link"
              style={{ minHeight: 44, alignSelf: "center" }}
              onClick={() => setNotebookOpen(true)}
            >
              Şiir defterimiz · {poems.length}
              <Icon name="chevron-right" size={14} />
            </button>
          )}
        </div>
      </Surface>

      <BottomSheet
        open={composeOpen && draftScope === scope}
        title={editingId ? "Şiiri düzenle" : "Kalbinden birkaç dize"}
        onClose={closeComposer}
      >
        <form
          onSubmit={savePoem}
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
        >
          <p
            style={{
              fontSize: 12,
              color: colors.textSecondary,
              lineHeight: 1.8,
              margin: "0 0 2px",
            }}
          >
            {editingId ? "Başlığı, dizeleri veya şair bilgisini güncelleyebilirsin."
              : "İçinden geleni yaz ya da sevdiğin dizeleri buraya bırak. Birlikte okuyacağınız küçük bir şiir defteri olsun."}
          </p>
          <Input
            label="Şiirin başlığı (isteğe bağlı)"
            placeholder="İki pencere…"
            value={title}
            onChange={setTitle}
            maxLength={80}
          />
          <Input
            label="Dizelerin"
            placeholder="Bir kelimeyle başlar bazen…"
            value={body}
            onChange={(value) => {
              setBody(value);
              setError("");
            }}
            multiline
            rows={7}
            maxLength={MAX_POEM_LENGTH}
            helperText={`${body.length} / ${MAX_POEM_LENGTH}`}
            error={error || undefined}
          />
          <Input
            label="Şairi (isteğe bağlı)"
            placeholder="Kimin dizeleri?"
            value={poet}
            onChange={setPoet}
            maxLength={80}
          />
          <Button type="submit" fullWidth icon={editingId ? "check" : "heart"} disabled={!body.trim()}>
            {editingId ? "Değişiklikleri kaydet" : "Dizelerimi bırak"}
          </Button>
        </form>
      </BottomSheet>

      <BottomSheet
        open={notebookOpen}
        title="Şiir defterimiz"
        onClose={() => setNotebookOpen(false)}
      >
        {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
        {poems.map(({ note, poem }) => (
          <Surface
            key={note.id}
            id={notificationTargetId("poetry", note.id)}
            background={
              note.author === "adil" ? colors.lavenderSoft : colors.roseSoft
            }
            padding={18}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3
                  style={{
                    margin: "0 0 5px",
                    fontSize: 16,
                    fontWeight: 800,
                    overflowWrap: "anywhere",
                  }}
                >
                  {poem.title || "Kalbinden birkaç dize"}
                </h3>
                <span style={{ fontSize: 10, color: colors.textSecondary }}>
                  {partners[note.author].name} bıraktı ·{" "}
                  {formatShortDate(note.createdAt)}
                </span>
              </div>
              {note.author === activePartner && (
                <Squircle
                  as="button"
                  radius={16}
                  background={colors.surfaceRaised}
                  className="icon-button"
                  aria-label="Şiiri sil"
                  onClick={() => deleteLoveNote(note.id)}
                  style={{ flexShrink: 0 }}
                >
                  <Icon name="trash" size={18} />
                </Squircle>
              )}
            </div>
            <p
              style={{
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
                fontSize: 14,
                lineHeight: 1.9,
                margin: "16px 0 0",
                color: colors.ink,
              }}
            >
              {poem.body}
            </p>
            {poem.poet && (
              <span
                style={{
                  display: "block",
                  fontSize: 12,
                  color: colors.textSecondary,
                  marginTop: 12,
                }}
              >
                — {poem.poet}
              </span>
            )}
            <div style={{ marginTop: 16 }}><NoteReactions note={note} /></div>
            <Button size="sm" variant="secondary" icon="edit" style={{ marginTop: 12 }} onClick={() => openComposer({ note, poem }, true)}>
              Şiiri düzenle
            </Button>
          </Surface>
        ))}
        {poems.length === 0 && (
          <p
            style={{
              fontSize: 13,
              lineHeight: 1.8,
              color: colors.textSecondary,
            }}
          >
            Defterinizin ilk sayfası yeni dizelerinizi bekliyor.
          </p>
        )}
        <Button
          fullWidth
          variant="secondary"
          icon="plus"
          onClick={() => openComposer(undefined, true)}
        >
          Yeni bir şiir bırak
        </Button>
      </BottomSheet>
    </>
  );
}

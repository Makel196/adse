import { getPartners } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { formatShortDate } from "@/utils/format";
import {
  MAX_POEM_LENGTH,
  parsePoem,
  serializePoem,
} from "@/utils/poetry";

export function PoetryCorner() {
  const { state, activePartner, addLoveNote, deleteLoveNote, notificationDestination } = useAppStore();
  const partners = getPartners(state);
  const [composeOpen, setComposeOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [poet, setPoet] = useState("");
  const [error, setError] = useState("");
  const poems = useMemo(
    () =>
      state.loveNotes
        .filter((note) => !note.deleted)
        .flatMap((note) => {
          const poem = parsePoem(note.text);
          return poem ? [{ note, poem }] : [];
        })
        .sort((a, b) => b.note.updatedAt - a.note.updatedAt),
    [state.loveNotes],
  );
  const latest = poems[0];
  const featured = latest?.poem;
  useEffect(() => {
    if (notificationDestination?.category === "poetry" && notificationDestination.entityId) setNotebookOpen(true);
  }, [notificationDestination]);
  const missingTarget = useNotificationTarget(notificationDestination, "poetry",
    poems.some(({ note }) => note.id === notificationDestination?.entityId), notebookOpen);

  function savePoem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      addLoveNote(serializePoem({ title, body, poet }));
      setTitle("");
      setBody("");
      setPoet("");
      setError("");
      setComposeOpen(false);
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
          <Button
            fullWidth
            variant="ghost"
            icon="note"
            onClick={() => {
              setError("");
              setComposeOpen(true);
            }}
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
        open={composeOpen}
        title="Kalbinden birkaç dize"
        onClose={() => setComposeOpen(false)}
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
            İçinden geleni yaz ya da sevdiğin dizeleri buraya bırak. Birlikte
            okuyacağınız küçük bir şiir defteri olsun.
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
          <Button type="submit" fullWidth icon="heart" disabled={!body.trim()}>
            Dizelerimi bırak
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
          onClick={() => {
            setNotebookOpen(false);
            setError("");
            setComposeOpen(true);
          }}
        >
          Yeni bir şiir bırak
        </Button>
      </BottomSheet>
    </>
  );
}

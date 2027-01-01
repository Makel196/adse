import { getPartners, getCoupleName } from "@/utils/partners";
import { useEffect, useMemo, useState } from "react";
import type { MovieItem, MovieMediaType, MovieStatus } from "@shared/types";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { LinkifiedText } from "@/components/atoms/LinkifiedText/LinkifiedText";
import { Pill } from "@/components/atoms/Pill";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ScreenHeading } from "@/components/molecules/ScreenHeading";
import { WatchTogetherSheet } from "@/components/organisms/WatchTogetherSheet/WatchTogetherSheet";
import { splitNoteLinks } from "@/utils/noteLinks";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";

type MovieFilter = MovieStatus | "all";
const MEDIA_LABELS: Record<MovieMediaType, string> = {
  film: "Film",
  dizi: "Dizi",
  anime: "Anime",
  belgesel: "Belgesel",
};
const STATUS_LABELS: Record<MovieStatus, string> = {
  watchlist: "İzlenecek",
  watching: "İzleniyor",
  watched: "İzlendi",
};
const COVER_COLORS = [
  colors.lavenderSoft,
  colors.coralSoft,
  colors.mintSoft,
  colors.goldSoft,
];

export function MoviesScreen() {
  const cloud = useCloudAccount();
  const {
    state,
    activePartner,
    addMovie,
    updateMovie,
    setMovieStatus,
    rateMovie,
    deleteMovie,
    notify,
    notificationDestination,
  } = useAppStore();
  const me = activePartner ?? "adil";
  const partners = getPartners(state);
  const [filter, setFilter] = useState<MovieFilter>("watchlist");
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pickedMovie, setPickedMovie] = useState<MovieItem | null>(null);
  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MovieMediaType>("film");
  const [genre, setGenre] = useState("");
  const [note, setNote] = useState("");
  const [watchUrl, setWatchUrl] = useState<string | null>(null);
  const watchIdentity = JSON.stringify([cloud.config?.url, cloud.user?.id, cloud.room?.id]);
  useEffect(() => { setWatchUrl(null); }, [watchIdentity]);
  useEffect(() => {
    if (notificationDestination?.category === "watch") setWatchUrl(notificationDestination.watchUrl ?? "");
  }, [notificationDestination]);
  const activeMovies = useMemo(
    () => state.movies.filter((m) => !m.deleted),
    [state.movies],
  );
  const filtered = activeMovies.filter(
    (m) =>
      (filter === "all" || m.status === filter) &&
      `${m.title} ${m.genre}`
        .toLocaleLowerCase("tr-TR")
        .includes(search.trim().toLocaleLowerCase("tr-TR")),
  );
  useEffect(() => {
    if (notificationDestination?.category !== "movies") return;
    setFilter("all");
    setSearch("");
  }, [notificationDestination]);
  const missingTarget = useNotificationTarget(notificationDestination, "movies",
    activeMovies.some((movie) => movie.id === notificationDestination?.entityId), filter === "all" && search === "");

  function handleRandomPick() {
    const pool = activeMovies.filter((m) => m.status !== "watched");
    if (!pool.length) {
      notify("Önce izlemek istediğiniz bir film ekleyin.");
      openForm();
      return;
    }
    setPickedMovie(pool[Math.floor(Math.random() * pool.length)]);
  }

  function openForm(movie?: MovieItem) {
    // A new title keeps an unfinished draft. Leaving an edit clears its fields.
    if (movie || editingId) {
      setTitle(movie?.title ?? "");
      setMediaType(movie?.mediaType ?? "film");
      setGenre(movie?.genre ?? "");
      setNote(movie?.note ?? "");
    }
    setEditingId(movie?.id ?? null);
    setAddOpen(true);
  }

  function handleSave() {
    if (!title.trim()) {
      notify("Film veya dizi adını yazın.", "danger");
      return;
    }
    if (editingId) {
      if (!updateMovie(editingId, { title, mediaType, genre, note })) return;
    } else {
      addMovie({ title, mediaType, genre, note });
      setFilter("watchlist");
      setSearch("");
    }
    setEditingId(null);
    setTitle("");
    setGenre("");
    setNote("");
    setMediaType("film");
    setAddOpen(false);
  }

  return (
    <div style={{ overflowWrap: "anywhere", display: "flex", flexDirection: "column", gap: 18 }}>
      <ScreenHeading
        eyebrow="AYNI FİLM, İKİ EKRAN"
        title="Bizim sinemamız"
        subtitle="Bir sonraki film gecemiz burada başlıyor."
        icon="film"
        iconBg={colors.lavenderSoft}
      />

      <Surface background={colors.lavenderSoft} padding={22}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: colors.textSecondary,
              }}
            >
              İKİ KİŞİLİK BİLETİMİZ
            </span>
            <h2
              style={{
                margin: "8px 0",
                fontSize: 24,
                lineHeight: 1.2,
                letterSpacing: "-.8px",
              }}
            >
              Sen, ben ve
              <br />
              güzel bir film.
            </h2>
            <p
              style={{
                margin: "0 0 14px",
                fontSize: 13,
                lineHeight: 1.5,
                color: colors.textSecondary,
              }}
            >
              {activeMovies.filter((m) => m.status === "watched").length} yapım
              birlikte izlendi.
            </p>
            <Button
              variant="ghost"
              size="sm"
              icon="dice"
              onClick={handleRandomPick}
              style={{ background: colors.surface }}
            >
              Bu akşam ne izlesek?
            </Button>
          </div>
          <Squircle
            aria-hidden="true"
            radius={radii.card}
            background={colors.surface}
            style={{
              transform: "rotate(10deg)",
              width: 76,
              height: 96,
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
            }}
          >
            <Icon name="film" size={44} />
            <Icon name="heart" size={19} />
          </Squircle>
        </div>
      </Surface>

      <Surface background={colors.mintSoft} padding={18}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 13 }}>
          <Icon name="phone" size={30} />
          <div style={{ minWidth: 0 }}><strong style={{ fontSize: 16 }}>Aynı film, aynı an.</strong><p style={{ margin: "5px 0 0", fontSize: 12, color: colors.textSecondary, lineHeight: 1.7 }}>Uzakta olsanız da birlikte izleyin. Mesafeler biraz daha kısalsın.</p></div>
        </div>
        <Button fullWidth icon="film" onClick={() => setWatchUrl("")}>İzleme odasına gir</Button>
      </Surface>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 19, letterSpacing: "-.5px" }}>
          Film rafımız{" "}
          <span style={{ fontSize: 13, color: colors.textSecondary }}>
            ({activeMovies.length})
          </span>
        </h2>
        <Button
          variant="primary"
          size="sm"
          icon="plus"
          onClick={() => openForm()}
        >
          Yeni ekle
        </Button>
      </div>
      {(activeMovies.length > 3 || search !== "") && (
        <Input
          variant="search"
          label="Film rafında ara"
          placeholder="Film adı veya türü..."
          value={search}
          onChange={setSearch}
        />
      )}
      <div className="screen-filters" role="group" aria-label="Film rafını filtrele">
        {(["watchlist", "watching", "watched", "all"] as const).map(
          (status) => (
            <Pill
              key={status}
              label={
                status === "all"
                  ? "Tümü"
                  : `${STATUS_LABELS[status]} · ${activeMovies.filter((m) => m.status === status).length}`
              }
              selected={filter === status}
              onClick={() => setFilter(status)}
            />
          ),
        )}
      </div>

      {missingTarget && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
      {filtered.length === 0 ? (
        <EmptyState
          icon="film"
          title={
            search
              ? "Bu isimde bir film bulamadık"
              : "Bu rafta ilk filmi sen seç"
          }
          description={
            search
              ? "Başka bir isimle aramayı deneyin."
              : "Aklınızdaki filmi ekleyin; sonra birlikte izleyip kendi yıldızlarınızı verin."
          }
          actionLabel={search ? "Aramayı temizle" : "İlk filmimizi ekle"}
          onAction={search ? () => setSearch("") : () => openForm()}
        />
      ) : (
        filtered.map((movie, index) => {
          const myRate = movie.ratings[me] ?? 0;
          return (
            <Surface key={movie.id} id={notificationTargetId("movies", movie.id)} padding={18}>
              <div
                style={{ display: "flex", flexDirection: "column", gap: 16 }}
              >
                <div
                  style={{ display: "flex", alignItems: "flex-start", gap: 12 }}
                >
                  <Squircle
                    radius={radii.control}
                    background={COVER_COLORS[index % COVER_COLORS.length]}
                    style={{
                      width: 58,
                      height: 74,
                      flexShrink: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Icon
                      name={movie.status === "watched" ? "ticket" : "film"}
                      size={31}
                    />
                  </Squircle>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <span
                      style={{
                        fontSize: 12,
                        color: colors.textSecondary,
                        fontWeight: 700,
                      }}
                    >
                      {MEDIA_LABELS[movie.mediaType]}
                      {movie.genre ? ` · ${movie.genre}` : ""}
                    </span>
                    <h3
                      style={{
                        margin: "5px 0 8px",
                        fontSize: 18,
                        lineHeight: 1.35,
                        fontWeight: 800,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {movie.title}
                    </h3>
                    <span style={{ fontSize: 12, color: colors.textSecondary }}>
                      {partners[movie.addedBy].name} ekledi
                    </span>
                  </div>
                  <Squircle
                    as="button"
                    type="button"
                    radius={radii.control}
                    background={colors.background}
                    aria-label={`${movie.title} filmini düzenle`}
                    onClick={() => openForm(movie)}
                    style={{
                      width: 44,
                      height: 44,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <Icon name="edit" size={18} />
                  </Squircle>
                  <Squircle
                    as="button"
                    type="button"
                    radius={radii.control}
                    background={colors.background}
                    aria-label={`${movie.title} filmini sil`}
                    onClick={() => deleteMovie(movie.id)}
                    style={{
                      width: 44,
                      height: 44,
                      flexShrink: 0,
                      display: "grid",
                      placeItems: "center",
                    }}
                  >
                    <Icon name="trash" size={18} />
                  </Squircle>
                </div>
                {movie.note && (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      lineHeight: 1.6,
                      color: colors.textSecondary,
                      overflowWrap: "anywhere",
                    }}
                  >
                    <LinkifiedText text={movie.note} />
                  </p>
                )}
                <Button fullWidth variant="secondary" icon="film" onClick={() => setWatchUrl(splitNoteLinks(movie.note).find(part => part.href)?.href ?? "")}>Birlikte izle</Button>
                <Squircle
                  radius={radii.control}
                  background={colors.background}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                    gap: 5,
                    padding: 4,
                  }}
                >
                  {(["watchlist", "watching", "watched"] as const).map(
                    (status) => (
                      <Squircle
                        key={status}
                        as="button"
                        aria-pressed={movie.status === status}
                        onClick={() => setMovieStatus(movie.id, status)}
                        radius={radii.control}
                        background={
                          movie.status === status
                            ? colors.primarySoft
                            : "transparent"
                        }
                        style={{
                          minHeight: 44,
                          fontSize: 12,
                          fontWeight: 800,
                          color:
                            movie.status === status
                              ? colors.primary
                              : colors.textSecondary,
                        }}
                      >
                        {STATUS_LABELS[status]}
                      </Squircle>
                    ),
                  )}
                </Squircle>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 4 }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 6,
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: colors.textSecondary,
                      }}
                    >
                      {partners[me].name}, senin puanın
                    </span>
                    <div style={{ display: "flex" }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => rateMovie(movie.id, star)}
                          aria-label={`${movie.title}: ${star} yıldız ver`}
                          aria-pressed={myRate === star}
                          style={{
                            width: 44,
                            height: 44,
                            padding: 0,
                            display: "grid",
                            placeItems: "center",
                          }}
                        >
                          <Icon name="star" size={23} muted={star > myRate} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <span style={{ fontSize: 12, color: colors.textSecondary }}>
                    {partners.adil.name} {movie.ratings.adil || "—"} ★{" "}
                    <span style={{ margin: "0 6px", opacity: 0.4 }}>/</span>{" "}
                    {partners.sevgi.name} {movie.ratings.sevgi || "—"} ★
                  </span>
                </div>
              </div>
            </Surface>
          );
        })
      )}

      {watchUrl !== null && <WatchTogetherSheet initialUrl={watchUrl} onClose={() => setWatchUrl(null)} />}
      <BottomSheet
        open={addOpen}
        title={editingId ? "Filmi düzenle" : "Film rafımıza ekle"}
        onClose={() => setAddOpen(false)}
      >
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {(["film", "dizi", "anime", "belgesel"] as const).map((type) => (
            <Pill
              key={type}
              label={MEDIA_LABELS[type]}
              selected={mediaType === type}
              onClick={() => setMediaType(type)}
            />
          ))}
        </div>
        <Input
          label="Ne izleyelim?"
          placeholder="Örn: La La Land"
          value={title}
          onChange={setTitle}
          maxLength={160}
        />
        <Input
          label="Türü (isteğe bağlı)"
          placeholder="Romantik, komedi, bilim kurgu..."
          value={genre}
          onChange={setGenre}
          maxLength={80}
        />
        <Input
          multiline
          rows={2}
          label="Bir not bırak (isteğe bağlı)"
          placeholder="Bir not veya https://... bağlantısı bırak"
          value={note}
          onChange={setNote}
          maxLength={1000}
        />
        <Button variant="primary" fullWidth icon={editingId ? "check" : "plus"} onClick={handleSave}>
          {editingId ? "Değişiklikleri kaydet" : "Rafımıza ekle"}
        </Button>
      </BottomSheet>
      <BottomSheet
        open={Boolean(pickedMovie)}
        title="Bu akşamın filmi belli!"
        onClose={() => setPickedMovie(null)}
      >
        {pickedMovie && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <Squircle
              radius={radii.card}
              background={colors.lavenderSoft}
              style={{
                width: 88,
                height: 88,
                display: "grid",
                placeItems: "center",
              }}
            >
              <Icon name="ticket" size={46} />
            </Squircle>
            <h3
              style={{
                margin: 0,
                fontSize: 26,
                fontWeight: 800,
                overflowWrap: "anywhere",
              }}
            >
              {pickedMovie.title}
            </h3>
            <Badge
              label={`${MEDIA_LABELS[pickedMovie.mediaType]}${pickedMovie.genre ? ` · ${pickedMovie.genre}` : ""}`}
              background={colors.lavenderSoft}
              color={colors.ink}
            />
            {pickedMovie.note && (
              <p
                style={{
                  margin: 0,
                  fontSize: 14,
                  lineHeight: 1.5,
                  color: colors.textSecondary,
                  overflowWrap: "anywhere",
                  maxWidth: "100%",
                }}
              >
                <LinkifiedText text={pickedMovie.note} />
              </p>
            )}
            <Button
              variant="primary"
              fullWidth
              icon="film"
              onClick={() => {
                setMovieStatus(pickedMovie.id, "watching");
                setFilter("watching");
                setPickedMovie(null);
                notify(`İyi seyirler, ${getCoupleName(state)}!`, "success");
              }}
            >
              Başlıyoruz!
            </Button>
            <Button
              variant="ghost"
              fullWidth
              icon="shuffle"
              onClick={handleRandomPick}
            >
              Başka bir film seç
            </Button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

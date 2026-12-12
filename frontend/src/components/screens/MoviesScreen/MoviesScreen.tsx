import { useMemo, useState } from "react";
import type { MovieItem, MovieMediaType, MovieStatus } from "@shared/types";
import { PARTNERS } from "@shared/constants";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Pill } from "@/components/atoms/Pill";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ScreenHeading } from "@/components/molecules/ScreenHeading";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";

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

/**
 * İzlenecek filmler/diziler ekranı: ekleme, rastgele seçme, durum geçişi ve çift puanlaması.
 * Path: src/components/screens/MoviesScreen/MoviesScreen.tsx
 */
export function MoviesScreen() {
  const {
    state,
    activePartner,
    addMovie,
    setMovieStatus,
    rateMovie,
    deleteMovie,
    notify,
  } = useAppStore();

  const me = activePartner ?? "adil";
  const [filter, setFilter] = useState<MovieFilter>("watchlist");
  const [addOpen, setAddOpen] = useState(false);
  const [pickedMovie, setPickedMovie] = useState<MovieItem | null>(null);

  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MovieMediaType>("film");
  const [genre, setGenre] = useState("");
  const [note, setNote] = useState("");

  const activeMovies = useMemo(
    () => state.movies.filter((m) => !m.deleted),
    [state.movies],
  );

  const filtered = useMemo(() => {
    if (filter === "all") return activeMovies;
    return activeMovies.filter((m) => m.status === filter);
  }, [activeMovies, filter]);

  function handleRandomPick() {
    const pool = activeMovies.filter((m) => m.status !== "watched");
    if (pool.length === 0) {
      notify("İzlenecek film kalmadı, yeni film ekleyin!");
      return;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    setPickedMovie(chosen);
  }

  function handleCreate() {
    if (!title.trim()) {
      notify("Film veya dizi adını yazın.", "danger");
      return;
    }
    addMovie({ title, mediaType, genre, note });
    setTitle("");
    setGenre("");
    setNote("");
    setMediaType("film");
    setAddOpen(false);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <ScreenHeading
        eyebrow="SİNEMA GECESİ"
        title="İzleyeceklerimiz"
        subtitle="Ortak film listenizi oluşturun, rastgele seçin ve birlikte puanlayın."
        icon="film"
        iconBg={colors.primarySoft}
      />

      <div style={{ display: "flex", gap: 8 }}>
        <Button
          variant="primary"
          size="md"
          icon="plus"
          fullWidth
          onClick={() => setAddOpen(true)}
        >
          Film / Dizi Ekle
        </Button>
        <Button
          variant="secondary"
          size="md"
          icon="dice"
          onClick={handleRandomPick}
        >
          Seç
        </Button>
      </div>

      <div style={{ display: "flex", gap: 8, overflowX: "auto" }} className="no-scrollbar">
        <Pill
          label={`İzlenecek (${activeMovies.filter((m) => m.status === "watchlist").length})`}
          selected={filter === "watchlist"}
          onClick={() => setFilter("watchlist")}
        />
        <Pill
          label={`İzleniyor (${activeMovies.filter((m) => m.status === "watching").length})`}
          selected={filter === "watching"}
          onClick={() => setFilter("watching")}
        />
        <Pill
          label={`İzlendi (${activeMovies.filter((m) => m.status === "watched").length})`}
          selected={filter === "watched"}
          onClick={() => setFilter("watched")}
        />
        <Pill
          label="Tümü"
          selected={filter === "all"}
          onClick={() => setFilter("all")}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon="film"
          title="Bu listede henüz kayıt yok"
          description="Bir sonraki film gecesi için aklınıza gelen ilk filmi ekleyin."
          actionLabel="Film Ekle"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {filtered.map((movie) => {
            const adilRate = movie.ratings.adil ?? 0;
            const sevgiRate = movie.ratings.sevgi ?? 0;
            const myRate = movie.ratings[me] ?? 0;

            return (
              <Surface key={movie.id} radius={radii.card} padding={16}>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <Badge
                          label={MEDIA_LABELS[movie.mediaType]}
                          background={colors.primarySoft}
                          color={colors.primary}
                        />
                        <Badge partner={movie.addedBy} />
                        <Badge
                          label={STATUS_LABELS[movie.status]}
                          background={
                            movie.status === "watched"
                              ? colors.mintSoft
                              : movie.status === "watching"
                                ? colors.goldSoft
                                : colors.surfaceAlt
                          }
                          color={colors.ink}
                        />
                      </div>

                      <h3 style={{ margin: "4px 0 0", fontSize: 17, fontWeight: 800, color: colors.ink }}>
                        {movie.title}
                      </h3>
                      <span style={{ fontSize: 12, fontWeight: 600, color: colors.textSecondary }}>
                        {movie.genre}
                      </span>
                    </div>

                    <button
                      type="button"
                      aria-label="Filmi sil"
                      onClick={() => deleteMovie(movie.id)}
                      style={{ padding: 6 }}
                    >
                      <Icon name="trash" size={18} />
                    </button>
                  </div>

                  {movie.note && (
                    <p style={{ margin: 0, fontSize: 12, lineHeight: 1.45, color: colors.textSecondary }}>
                      {movie.note}
                    </p>
                  )}

                  {/* İkili Puanlama */}
                  <Squircle radius={radii.md} background={colors.surfaceAlt} style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: colors.ink, marginRight: 4 }}>
                          {PARTNERS[me].name} puanın:
                        </span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => rateMovie(movie.id, star)}
                            aria-label={`${star} yıldız ver`}
                            style={{ padding: 2 }}
                          >
                            <Icon name="star" size={18} muted={star > myRate} />
                          </button>
                        ))}
                      </div>

                      <span style={{ fontSize: 11, fontWeight: 700, color: colors.textSecondary }}>
                        Adil: {adilRate || "-"} ★ · Sevgi: {sevgiRate || "-"} ★
                      </span>
                    </div>
                  </Squircle>

                  {/* Durum geçiş butonları */}
                  <div style={{ display: "flex", gap: 6 }}>
                    {(["watchlist", "watching", "watched"] as const).map((st) => {
                      const active = movie.status === st;
                      return (
                        <Squircle
                          key={st}
                          as="button"
                          onClick={() => setMovieStatus(movie.id, st)}
                          radius={radii.sm}
                          background={active ? colors.ink : colors.surface}
                          borderColor={active ? colors.ink : colors.border}
                          borderWidth={1}
                          style={{
                            flex: 1,
                            padding: "8px 6px",
                            fontSize: 11,
                            fontWeight: 700,
                            color: active ? colors.white : colors.textSecondary,
                            textAlign: "center",
                          }}
                        >
                          {STATUS_LABELS[st]}
                        </Squircle>
                      );
                    })}
                  </div>
                </div>
              </Surface>
            );
          })}
        </div>
      )}

      {/* Film Ekle Sheet */}
      <BottomSheet
        open={addOpen}
        title="İzlenecek Yeni İçerik"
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
          label="Başlık"
          placeholder="Örn: La La Land"
          value={title}
          onChange={setTitle}
        />
        <Input
          label="Tür"
          placeholder="Örn: Romantik / Komedi"
          value={genre}
          onChange={setGenre}
        />
        <Input
          multiline
          rows={2}
          label="Neden İzleyelim?"
          placeholder="Kısa notun..."
          value={note}
          onChange={setNote}
        />

        <Button variant="primary" fullWidth icon="check" onClick={handleCreate}>
          Listeye Ekle
        </Button>
      </BottomSheet>

      {/* Rastgele Seçim Sheet */}
      <BottomSheet
        open={Boolean(pickedMovie)}
        title="Bu Akşamın Şanslı Seçimi!"
        onClose={() => setPickedMovie(null)}
      >
        {pickedMovie && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
            <Squircle
              radius={radii.card}
              background={colors.mint}
              style={{
                width: 72,
                height: 72,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="ticket" size={34} />
            </Squircle>
            <h3 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: colors.ink }}>
              {pickedMovie.title}
            </h3>
            <span style={{ fontSize: 13, fontWeight: 600, color: colors.textSecondary }}>
              {MEDIA_LABELS[pickedMovie.mediaType]} · {pickedMovie.genre}
            </span>
            {pickedMovie.note && (
              <p style={{ margin: 0, fontSize: 13, color: colors.ink }}>
                &ldquo;{pickedMovie.note}&rdquo;
              </p>
            )}
            <div style={{ display: "flex", gap: 8, width: "100%" }}>
              <Button variant="ghost" fullWidth icon="shuffle" onClick={handleRandomPick}>
                Başka Çek
              </Button>
              <Button
                variant="primary"
                fullWidth
                icon="check"
                onClick={() => {
                  setMovieStatus(pickedMovie.id, "watching");
                  setPickedMovie(null);
                  notify("İyi seyirler! Durum İzleniyor olarak güncellendi.", "success");
                }}
              >
                Başlıyoruz!
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}

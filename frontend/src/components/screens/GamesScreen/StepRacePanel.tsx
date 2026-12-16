import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PartnerId, StepRace } from "@shared/types";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { ProgressBar } from "@/components/atoms/ProgressBar";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId } from "@/hooks/useNotificationTarget";
import { hasDailySteps, hasStepComparison, hasStepReader, matchesLocalDay, requestDailySteps, type DailyResult, type StepResult } from "@/services/stepReader";
import { orderedWalks, useStepControls, type Walk } from "@/store/StepSync";
import { calendarWindow, canRefreshRace, canStartToday, isRunning, RACE_DAYS, STEPS_PER_POINT } from "@/utils/gameScores";
import { INSTALL_PAGE_URL } from "@/utils/installLinks";
import { getPartners } from "@/utils/partners";

const number = new Intl.NumberFormat("tr-TR");
const date = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const shortDate = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
const stack: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr)", gap: 12 };
const row: CSSProperties = { display: "flex", alignItems: "center", gap: 9, minWidth: 0 };
const hint: CSSProperties = { margin: 0, fontSize: 12, lineHeight: 1.6, color: colors.textSecondary };
const feedback: Record<StepResult["status"] | "no-alternative" | "no-samsung", string> = {
  ok: "Son kontrol",
  comparison: "Kaynaklar karşılaştırıldı",
  "no-alternative": "Health Connect toplamı alınamadı. Samsung Health ile devam ediyorsun.",
  "no-samsung": "Samsung Health’ten veri gelmedi. Kaynak ve puan değişmedi. Eşitledikten sonra tekrar dene.",
  "no-data": "Samsung Health’ten yeni veri gelmedi. Varsa son paylaştığın toplam korunuyor. Eşitleyip tekrar dene.",
  permission: "Adım okuma izni verilmedi. Health Connect’te ADSE’nin adım iznini kontrol et.",
  unsupported: "Bu cihazda Health Connect kullanılamıyor. Desteklenen bir Android telefondan bağlanabilirsin.",
  unavailable: "Health Connect’i yükle veya güncelle, ardından tekrar bağlan.",
  error: "Adım sayısı okunamadı. Samsung Health ile Health Connect bağlantısını kontrol et.",
  busy: "Başka bir izin işlemi sürüyor. Birazdan tekrar dene.",
  cancelled: "Okuma iptal edildi. Tekrar deneyebilirsin.",
  disconnected: "Bu telefonda adım paylaşımı durdu.",
  settings: "Health Connect’te adım izinlerini kontrol et.",
  update: "Adımları bağlamak için güncel Android uygulamasını kur.",
  timeout: "Telefondan yanıt alınamadı. İzinleri kontrol edip yeniden dene.",
};

function remaining(ms: number) {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + " gün" + (hours % 24 ? " " + hours % 24 + " saat" : "");
  if (!hours) return minutes + " dk";
  return hours + " saat" + (minutes % 60 ? " " + minutes % 60 + " dk" : "");
}

function StepSetup() {
  const { updates } = useAppStore();
  if (!hasStepReader()) return <Squircle background={colors.goldSoft} radius={radii.md} style={{ ...stack, padding: 12 }}>
    <p style={hint}>Adım sayını paylaşmak için ADSE’nin Android 2.14 veya üzeri sürümünü kullan. Yarışın sonuçlarını burada da görebilirsin.</p>
    {updates?.nativeSupported
      ? <Button fullWidth size="sm" variant="ghost" onClick={() => updates.setDialogOpen(true)}>Güncellemeleri aç</Button>
      : <a href={INSTALL_PAGE_URL} target="_blank" rel="noopener noreferrer" style={{ ...row, fontSize: 13, minHeight: 44, fontWeight: 800, color: colors.primary }}>Android’e kur</a>}
  </Squircle>;
  return <details>
    <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700, paddingBlock: 13 }}>Samsung Health nasıl bağlanır?</summary>
    <ol style={{ ...hint, paddingInlineStart: 18 }}>
      <li>Samsung Health’te Ayarlar → Health Connect bölümünü aç.</li>
      <li>Uygulama izinlerinde Samsung Health’in adım yazmasına izin ver.</li>
      <li>Yarışta bağlan düğmesine dokun ve ADSE’ye adım okuma izni ver. İkiniz de kendi telefonunuzda bu adımları uygulayın.</li>
    </ol>
  </details>;
}

function DailySteps() {
  const controls = useStepControls();
  const [result, setResult] = useState<DailyResult | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (result?.status !== "days") return;
    const hide = () => setResult(null);
    const timer = window.setTimeout(hide, Math.max(0, calendarWindow(result.dayStart).endsAt - Date.now()));
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("adse-app-hidden", hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("adse-app-hidden", hide);
    };
  }, [result]);
  async function check() {
    if (pending.current || controls?.busy) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    const next = await requestDailySteps(controller.signal);
    if (controller.signal.aborted) return;
    pending.current = null;
    setResult(next);
    setBusy(false);
  }
  return <Surface padding={14}>
    <div style={{ ...stack, gap: 9 }}>
      <div style={row}>
        <Icon name="steps" size={24} />
        <strong style={{ fontSize: 15 }}>Samsung Health · Günlük adımlarım</strong>
      </div>
      {result?.status === "days" ? <>
        <div role="status" style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8 }}>
          {[result.todayTotal, result.yesterdayTotal].map((count, index) =>
            <Squircle key={index} radius={radii.md} background={index ? colors.lavenderSoft : colors.mintSoft}
              style={{ ...stack, padding: 11, gap: 3 }}>
              <span style={hint}>{index ? "Dün" : "Bugün"} · {shortDate.format(index ? result.dayStart - 1 : result.dayStart)}</span>
              <strong style={{ fontSize: 18, fontVariantNumeric: "tabular-nums" }}>{count === null ? "Veri yok" : number.format(count)}</strong>
            </Squircle>)}
        </div>
        <p style={hint}>Son kontrol {date.format(result.measuredAt)} · Yalnız sen görürsün.</p>
        {(result.todayTotal === null || result.yesterdayTotal === null) &&
          <p style={hint}>Eksik gün için Samsung Health’i Health Connect ile eşitleyip yeniden dene.</p>}
      </> : <p role="status" style={hint}>{result ? feedback[result.status] :
        "Bugün ve dünü Health Connect’ten ayrı ayrı kontrol et. Yalnız sen görürsün, puanlar değişmez."}</p>}
      <div style={row}>
        <Button size="sm" variant="secondary" fullWidth disabled={busy || controls?.busy} onClick={check}>
          {busy ? "Kontrol ediliyor…" : result ? "Tekrar kontrol et" : "Bugün ve dünü göster"}
        </Button>
        {result && <Button size="sm" variant="link" style={{ flexShrink: 0 }} disabled={busy} onClick={() => setResult(null)}>Gizle</Button>}
      </div>
    </div>
  </Surface>;
}

type Duration = number | "today";
function NewWalk({ onStart, now }: { onStart: (days: Duration) => void; now: number }) {
  const { state } = useAppStore();
  const daily = hasDailySteps();
  const available = daily && canStartToday(state, now);
  const [choice, setDays] = useState<Duration | null>(null);
  const days = (choice === "today" && !available ? null : choice) ?? (available ? "today" : 1);
  const durations: readonly Duration[] = available ? ["today", ...RACE_DAYS] : RACE_DAYS;
  return <Surface padding={16}>
    <div style={stack}>
      <div style={row}>
        <Squircle as="span" radius={radii.md} background={colors.lavenderSoft}
          style={{ display: "grid", placeItems: "center", width: 50, height: 50, flexShrink: 0 }}>
          <Icon name="steps" size={32} trigger={days} />
        </Squircle>
        <div>
          <strong style={{ fontSize: 17 }}>Kim daha çok yürüyecek?</strong>
          <p style={hint}>Her 1.000 adım genel skora 1 puan katar.</p>
        </div>
      </div>
      <div role="group" aria-label="Yarış süresi" style={{ ...row, gap: 6 }}>
        {durations.map(n => <Squircle key={n} as="button" radius={radii.button} aria-pressed={days === n}
          background={days === n ? colors.primarySoft : colors.surfaceAlt} onClick={() => setDays(n)}
          style={{ flex: 1, padding: "10px 2px", minHeight: 44, fontSize: 13, fontWeight: 800, color: days === n ? colors.primary : colors.ink }}>
          {n === "today" ? "Bugün" : n === 1 ? "24 saat" : n + " gün"}
        </Squircle>)}
      </div>
      <p style={hint}>{days === "today"
        ? "Samsung Health’te bugün 00.00’dan beri attığın tüm adımlar sayılır. Yarış gece yarısı biter."
        : "Yarış şimdi başlar. Gece yarısında sıfırlanmaz. Günlük kayıtlar için Health Connect’in hesapladığı kısmi toplam değişebilir."}</p>
      {daily && !available && <p style={hint}>Bugünün bir kısmı başka bir yarışa dahil. Aynı adımları tekrar saymamak için günlük yarış yarın açılır.</p>}
      {hasStepReader() && <Button fullWidth icon="steps" onClick={() => onStart(days)}>Adım yarışını başlat</Button>}
      <StepSetup />
    </div>
  </Surface>;
}

function Standings({ race, running }: { race: StepRace; running: boolean }) {
  const { state, activePartner } = useAppStore();
  const partners = getPartners(state);
  const a = race.entries.adil?.total, b = race.entries.sevgi?.total;
  const peak = Math.max(1, a ?? 0, b ?? 0);
  const lead = a === undefined || b === undefined ? null : a === b ? "Adımlar eşit"
    : partners[a > b ? "adil" : "sevgi"].name + " " + number.format(Math.abs(a - b)) + " adım " + (running ? "önde" : "farkla kazandı");
  return <>
    <div role="status" style={{ ...row, fontSize: 14, fontWeight: 800 }}>
      <Icon name={lead && a !== b ? "crown" : "steps"} size={24} />
      <span>{lead ?? (a === undefined && b === undefined
        ? running ? "İlk adımlarınızı bekliyoruz" : "Bu yarışta adım paylaşılmadı"
        : partners[a === undefined ? "adil" : "sevgi"].name + (running ? " henüz adım paylaşmadı" : " adım paylaşmadı"))}</span>
    </div>
    {(["adil", "sevgi"] as const).map(seat => {
      const entry = race.entries[seat], count = entry?.total;
      return <div key={seat} style={{ ...stack, gap: 6 }}>
        <div style={{ ...row, justifyContent: "space-between", flexWrap: "wrap" }}>
          <strong style={{ fontSize: 13 }}>{partners[seat].name}{activePartner === seat ? " · sen" : ""}</strong>
          <span style={{ fontSize: count === undefined ? 12 : 17, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            {count === undefined ? "Paylaşılmadı" : number.format(count) + " adım"}
          </span>
        </div>
        <ProgressBar value={count ?? 0} max={peak} color={seat === "adil" ? colors.lavender : colors.rose}
          trackColor={colors.surfaceAlt} height={9} />
        {count !== undefined && entry && <span style={{ ...hint, fontSize: 11 }}>
          {number.format(Math.floor(count / STEPS_PER_POINT))} puan · Son değişim {date.format(entry.measuredAt)}
        </span>}
      </div>;
    })}
  </>;
}

function SourceCheck() {
  const controls = useStepControls();
  if (!controls) return null;
  const { run, busy, comparison, combined } = controls;
  const alternative = combined ? comparison?.samsungTotal : comparison?.combinedTotal;
  return <details>
    <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 800, paddingBlock: 13, color: colors.primary }}>
      Adım sayın farklı mı?
    </summary>
    <div style={{ ...stack, gap: 10 }}>
      <p style={hint}>Yarış toplamı birden fazla güne yayılabilir. Tek günlük kayıtların yarışa düşen kısmını Health Connect hesaplar.</p>
      {hasStepComparison() ? <>
        {!comparison && <p style={hint}>Samsung Health ile Health Connect’in tüm kaynaklardan hesapladığı toplamı karşılaştır. Sonucu yalnız sen görürsün. Puanın değişmez.</p>}
        {comparison && <Squircle radius={radii.md} background={colors.surfaceAlt} style={{ ...stack, gap: 10, padding: 12 }}>
          <span style={hint}>Karşılaştırma · {date.format(comparison.measuredAt)}</span>
          {([false, true] as const).map(all => {
            const value = all ? comparison.combinedTotal : comparison.samsungTotal;
            const selected = all === combined;
            return <div key={String(all)} style={{ ...row, flexWrap: "wrap", justifyContent: "space-between", gap: 5 }}>
              <div style={{ display: "grid", gap: 3 }}>
                <strong style={{ fontSize: 13 }}>{all ? "Health Connect" : "Samsung Health"}</strong>
                <span style={{ ...hint, fontSize: 11, color: selected ? colors.green : colors.textSecondary }}>
                  {all ? "Tüm kaynaklar" : "Yalnız Samsung"}{selected ? " · Seçili" : ""}
                </span>
              </div>
              <strong style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>{value === null ? "Veri yok" : number.format(value)}</strong>
            </div>;
          })}
          {comparison.samsungTotal === comparison.combinedTotal && alternative != null &&
            <p style={hint}>İki kaynak da aynı sayıyı gösteriyor. Gerekirse aşağıdaki eşitleme adımlarını dene.</p>}
          {alternative != null && <>
            <p style={hint}>Kaynağı değiştirirsen bu yarışta yeni toplam paylaşılır. İki sayı birbirine eklenmez.</p>
            <Button fullWidth size="sm" disabled={busy} onClick={() => run(combined ? "connect" : "connect-all")}>
              {combined ? "Samsung Health’e dön" : "Health Connect toplamını kullan"}
            </Button>
          </>}
        </Squircle>}
        <Button fullWidth size="sm" variant="secondary" disabled={busy} onClick={() => run("compare")}>
          {comparison ? "Tekrar karşılaştır" : "Kaynakları karşılaştır"}
        </Button>
      </> : <p style={hint}>Kaynakları karşılaştırmak için ADSE’yi 2.16 veya üzeri bir sürüme güncelle.</p>}
      <ol style={{ ...hint, paddingInlineStart: 18 }}>
        <li>Health Connect → Uygulama izinleri → Samsung Health bölümünde adım yazma iznini kontrol et.</li>
        <li>Samsung Health → Ayarlar → Samsung hesabıyla eşitle bölümünde “Şimdi eşitle”ye dokun.</li>
        <li>ADSE’ye dön. Bu yarıştaki adımların otomatik olarak yeniden kontrol edilir.</li>
      </ol>
      <Button fullWidth size="sm" variant="link" disabled={busy} onClick={() => run("settings")}>Health Connect’i aç</Button>
    </div>
  </details>;
}

function Reader({ race }: { race: StepRace }) {
  const { updates } = useAppStore();
  const controls = useStepControls();
  if (!hasStepReader() || !controls) return <StepSetup />;
  if (race.calendarDay && !hasDailySteps()) return <>
    <p style={hint}>Günlük yarış için ADSE Android 2.18 veya üzeri gerekiyor.</p>
    {updates?.nativeSupported && <Button variant="secondary" onClick={() => updates.setDialogOpen(true)}>Güncellemeleri aç</Button>}
  </>;
  if (race.calendarDay && !matchesLocalDay(race))
    return <p style={hint}>Bu yarış telefonundaki gün sınırlarıyla eşleşmiyor. İki telefonun saat dilimlerini kontrol edin.</p>;
  const { busy, linked, combined, run, status, checkedAt } = controls;
  return <div style={{ ...stack, gap: 6 }}>
    {!linked && <p style={hint}>Bağlandığında Health Connect’ten alınan Samsung Health yarış toplamın ve değişim saatin ikinize görünür.</p>}
    {linked && <div style={{ ...stack, gap: 3 }}>
      <strong style={{ fontSize: 13 }}>{combined ? "Health Connect · Tüm kaynaklar" : "Yalnızca Samsung Health"}</strong>
      <p style={hint}>{combined
        ? "Diğer kaynaklar da hesaba katılabilir. Samsung Health’e dönersen yarış toplamın yalnızca Samsung verileriyle yenilenir."
        : "ADSE’ye döndüğünde ve açıkken otomatik yenilenir."}</p>
    </div>}
    {status && status !== "comparison" && <p role="status" style={hint}>
      {status === "no-data" && combined ? "Health Connect henüz bu yarış için veri döndürmedi. Önceki toplam korunuyor." : feedback[status]}
      {status === "ok" && !!checkedAt && " · " + date.format(checkedAt)}
    </p>}
    <Button fullWidth disabled={busy} icon={linked ? "sync" : "steps"} onClick={() => run(linked ? "read" : "connect")}>
      {busy ? "Health Connect bekleniyor…" : linked ? "Adımlarımı yenile" : "Samsung Health’i bağla ve paylaş"}
    </Button>
    {combined && hasDailySteps() && !controls.comparison &&
      <Button fullWidth size="sm" variant="secondary" disabled={busy} onClick={() => run("connect")}>Samsung Health’e dön</Button>}
    {linked && !race.calendarDay && <SourceCheck />}
    {linked && race.calendarDay && <Button size="sm" variant="link" disabled={busy} onClick={() => run("settings")}>Health Connect’i aç</Button>}
    {!linked && status && !["ok", "disconnected", "unsupported"].includes(status) &&
      <Button size="sm" variant="secondary" fullWidth disabled={busy} onClick={() => run("settings")}>
        {status === "unavailable" ? "Health Connect’i yükle" : "Health Connect’i aç"}
      </Button>}
    {!linked && <StepSetup />}
  </div>;
}

function RaceCard({ item, latest, now, me }: { item: Walk; latest: boolean; now: number; me: PartnerId }) {
  const { updateStepRace, finishStepRace, deleteChallenge } = useAppStore();
  const controls = useStepControls();
  const [confirm, setConfirm] = useState<"close" | "clear" | "delete" | null>(null);
  const race = item.stepRace;
  const running = isRunning(race, now);
  const refresh = latest && canRefreshRace(race, now);
  const hasData = race.entries[me]?.total !== undefined;
  const linked = latest && controls?.linked;
  const stop = () => { if (linked || latest && controls?.busy) controls?.run("disconnect"); };
  const actions = {
    close: { label: "Yarışı bitir", text: "Yarış ikiniz için de son paylaşılan adımlarla bitecek. Kazandığınız puanlar bu turda kalacak.",
      apply: () => { stop(); finishStepRace(item.id); } },
    clear: { label: "Adımlarımı kaldır", text: "Paylaşım duracak. Bu yarıştaki adım toplamın ve kazandırdığı puanlar ortak kayıttan kaldırılacak. Samsung Health kayıtların korunur.",
      apply: () => { stop(); updateStepRace(item.id, undefined, Date.now()); } },
    delete: { label: "Yarışı sil", text: "Bu yarışın sonuçları ikinizin listesinden kaldırılacak. Bu turdaki yarış puanları da silinecek.",
      apply: () => { stop(); deleteChallenge(item.id); } },
  };
  return <Surface id={notificationTargetId("games", item.id)} padding={16} style={{ scrollMarginTop: 12 }}>
    <div style={stack}>
      <div style={{ ...row, justifyContent: "space-between", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 16 }}>{item.title}</strong>
        <Squircle as="span" radius={radii.xs} background={running ? colors.mintSoft : colors.lavenderSoft}
          style={{ padding: "5px 9px", fontSize: 12, fontWeight: 800 }}>
          {running ? remaining(race.endsAt - now) + " kaldı" : "Bitti"}
        </Squircle>
      </div>
      <div style={{ ...stack, gap: 2 }}>
        <strong style={{ fontSize: 13 }}>{race.calendarDay ? "Samsung Health · Günlük toplam" : "Yarış süresince toplam"}</strong>
        <p style={hint}>{date.format(race.startedAt)} – {date.format(Math.min(race.endsAt, race.closedAt ?? Infinity))}</p>
        {!race.calendarDay && refresh && <p style={hint}>Bu yarış gece yarısında sıfırlanmaz. Birden fazla günün adımları sayılabilir.</p>}
      </div>
      <Standings race={race} running={running} />
      {running && now < race.startedAt && <p style={hint}>Telefonun henüz başlangıç saatine gelmedi. Gerekirse iki telefonda da otomatik tarih ve saati açın.</p>}
      {refresh && !running && <p style={hint}>Süre doldu. Yeni bir yarış başlatana kadar, en fazla 24 saat içinde geciken adımları yenileyebilirsin. Yalnız yarış süresi sayılır.</p>}
      {refresh && <Reader race={race} />}
      <div style={{ ...row, gap: 6, flexWrap: "wrap" }}>
        {running && <Button size="sm" variant="secondary" onClick={() => setConfirm("close")}>Yarışı bitir</Button>}
        {linked && refresh && <Button size="sm" variant="link" onClick={stop}>Paylaşımı durdur</Button>}
        {hasData && <Button size="sm" variant="link" onClick={() => setConfirm("clear")}>Adımlarımı kaldır</Button>}
        {!running && <Button size="sm" variant="danger" onClick={() => setConfirm("delete")}>Yarışı sil</Button>}
      </div>
    </div>
    {confirm && <BottomSheet open title={actions[confirm].label} onClose={() => setConfirm(null)}>
      <p style={{ ...hint, fontSize: 14 }}>{actions[confirm].text}</p>
      <Button fullWidth onClick={() => { actions[confirm].apply(); setConfirm(null); }}>{actions[confirm].label}</Button>
      <Button fullWidth variant="secondary" onClick={() => setConfirm(null)}>Vazgeç</Button>
    </BottomSheet>}
  </Surface>;
}

export function StepRacePanel() {
  const { state, activePartner, startStepRace } = useAppStore();
  const panel = useRef<HTMLDivElement>(null);
  const [, refreshClock] = useState(0);
  const now = Date.now();
  const walks = orderedWalks(state.challenges);
  const running = walks.some(item => isRunning(item.stepRace, now));
  const trackTime = running || (!!walks[0] && canRefreshRace(walks[0].stepRace, now));
  const midnight = calendarWindow(now).endsAt;
  useEffect(() => {
    const tick = () => refreshClock(value => value + 1);
    const timer = trackTime ? window.setInterval(tick, 15_000) : undefined;
    const endOfDay = window.setTimeout(tick, Math.max(1, midnight - Date.now()));
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(endOfDay);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [trackTime, midnight]);
  function start(days: Duration) {
    startStepRace(days);
    window.requestAnimationFrame(() => panel.current?.scrollIntoView({ block: "start" }));
  }
  return <div ref={panel} style={{ ...stack, scrollMarginTop: 10 }}>
    {hasDailySteps() && <DailySteps key={activePartner} />}
    {!running && <NewWalk onStart={start} now={now} />}
    {walks.map((walk, index) => <RaceCard key={walk.id} item={walk} now={now} latest={!index} me={activePartner ?? "adil"} />)}
  </div>;
}

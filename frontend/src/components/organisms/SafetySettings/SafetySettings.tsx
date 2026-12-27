import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/atoms/Button";
import { Icon, type IconName } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { Surface } from "@/components/atoms/Surface";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import type { ReportReason } from "@/services/cloudService";
import { getPartners } from "@/utils/partners";
import { LEGAL_PAGES, REPORT_REASONS, reportableNotes } from "@/utils/safety";

const body = { margin: 0, fontSize: 13, lineHeight: 1.8, color: colors.textSecondary } as const;
const DELETE_WORD = "SİL";
type View = "menu" | "report" | "block" | "delete";

function Row({ icon, title, text, onClick }: { icon: IconName; title: string; text: string; onClick: () => void }) {
  return <Surface onClick={onClick} padding={18}>
    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
      <Icon name={icon} size={25} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ fontSize: 14 }}>{title}</strong>
        <span style={{ ...body, fontSize: 12, display: "block", marginTop: 4, lineHeight: 1.6 }}>{text}</span>
      </span>
      <Icon name="chevron-right" size={18} />
    </div>
  </Surface>;
}

/** Report, block and delete. `noteId` opens the report for one note directly. */
export function SafetySettings({ noteId, onDone }: { noteId?: string; onDone: () => void }) {
  const { state, notify } = useAppStore();
  const cloud = useCloudAccount();
  const room = cloud.room;
  const me = room?.partner ?? "adil";
  const other = getPartners(state)[me === "adil" ? "sevgi" : "adil"].name;
  const paired = !!room && room.members.length > 1;
  const [view, setView] = useState<View>(noteId && paired ? "report" : "menu");
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [content, setContent] = useState(noteId ?? "");
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const notes = reportableNotes(state.loveNotes, me);

  function show(next: View) { setError(null); setWord(""); setView(next); }
  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true; setBusy(true); setError(null);
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "İşlem tamamlanamadı. Yeniden dene."); }
    finally { running.current = false; setBusy(false); }
  }
  const problem: ReactNode = error && <p role="alert" style={{ ...body, color: colors.danger }}>{error}</p>;
  const back = <Button variant="ghost" size="sm" disabled={busy} onClick={() => show("menu")}>Vazgeç</Button>;

  if (view === "report") return <>
    <p style={body}>Şikâyetin ADSE ekibine gider. {other} bunu görmez.</p>
    <div role="group" aria-label="Şikâyet nedeni" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {REPORT_REASONS.map(item => <Button key={item.id} size="sm" variant="secondary" active={reason === item.id}
        style={reason === item.id ? { background: colors.primary, color: colors.onPrimary } : undefined}
        onClick={() => setReason(item.id)}>{item.label}</Button>)}
    </div>
    {notes.length > 0 && <label style={{ display: "grid", gap: 8, fontSize: 13, fontWeight: 700 }}>
      Hangi içerik? (isteğe bağlı)
      <select className="safety-select" value={notes.some(note => note.id === content) ? content : ""}
        onChange={event => setContent(event.target.value)}>
        <option value="">Belirli bir not değil</option>
        {notes.map(note => <option key={note.id} value={note.id}>{note.label}</option>)}
      </select>
    </label>}
    <Input label="Ne oldu? (isteğe bağlı)" multiline rows={4} maxLength={1000} value={details} onChange={setDetails}
      placeholder="Kısaca anlat" />
    <p style={{ ...body, fontSize: 12 }}>Bir not seçersen metni de şikâyete eklenir. Acil bir tehlike varsa 112’yi ara.</p>
    {problem}
    <Button fullWidth loading={busy} disabled={!reason} onClick={() => void run(async () => {
      if (!reason) return;
      await cloud.reportPartner({ reason, details, ...(notes.some(note => note.id === content) ? { noteId: content } : {}) });
      setReason(null); setDetails(""); setContent(""); show("menu");
      notify("Şikâyetin alındı. İstersen engelleyebilirsin de.", "success");
    })}>Şikâyeti gönder</Button>
    {back}
  </>;

  if (view === "block") return <>
    <strong style={{ fontSize: 16 }}>{other} engellensin mi?</strong>
    <ul style={{ ...body, paddingLeft: 20, display: "grid", gap: 6 }}>
      <li>Bağlantınız hemen kesilir. Sen kayıtlarınla yeni bir dünyaya geçersin.</li>
      <li>{other} ortak listeleri görmeye devam eder. Senin adın, notların, şiirlerin, şarkıların, ruh hâlin, soruların, puanlamaların ve adımların onun dünyasından silinir.</li>
      <li>Sen yeni bir davet göndermeden sana ulaşamaz. Geri alma düğmesi yoktur.</li>
      <li>Eski giriş anahtarın geçersiz olur. Engelledikten sonra yenisini oluştur.</li>
    </ul>
    {problem}
    <Button fullWidth variant="danger" loading={busy} onClick={() => void run(async () => {
      await cloud.blockPartner();
      onDone();
      notify("Engellendi. Artık kendi dünyandasın.", "success");
    })}>Engelle ve bağlantıyı kes</Button>
    {back}
  </>;

  if (view === "delete") return <>
    <strong style={{ fontSize: 16 }}>Hesabın kalıcı olarak silinsin mi?</strong>
    <ul style={{ ...body, paddingLeft: 20, display: "grid", gap: 6 }}>
      {paired ? <>
        <li>Adın, notların, şiirlerin, şarkıların, ruh hâlin, soruların, puanlamaların ve adımların silinir.</li>
        <li>Film, birikim, yer ve plan gibi ortak listeler {other} için kalır.</li>
      </> : <li>Dünyandaki bütün kayıtlar silinir.</li>}
      <li>Bu telefondaki ADSE kayıtların da silinir. Bu işlem geri alınamaz.</li>
    </ul>
    <p style={body}>Saklamak istediklerin varsa önce Ayarlar → Yedekle & taşı bölümünden yedek al.</p>
    <Input label={`Onaylamak için ${DELETE_WORD} yaz`} value={word} onChange={setWord} maxLength={10} />
    {problem}
    <Button fullWidth variant="danger" icon="trash" loading={busy} disabled={word.trim().toLocaleUpperCase("tr-TR") !== DELETE_WORD}
      onClick={() => void run(cloud.deleteAccount)}>Hesabımı kalıcı olarak sil</Button>
    {back}
  </>;

  return <>
    {paired && <>
      <Row icon="note" title="Şikâyet et" text={`${other} veya yazdığı bir içerik hakkında bize bildir.`} onClick={() => show("report")} />
      <Row icon="close" title="Engelle" text="Bağlantınızı kes ve kendi dünyana geç." onClick={() => show("block")} />
    </>}
    {cloud.user && <Row icon="trash" title="Hesabımı sil" text="Hesabını ve kişisel kayıtlarını kalıcı olarak sil." onClick={() => show("delete")} />}
    {!cloud.user && <p style={body}>Hesap işlemleri için internete bağlan.</p>}
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0 22px", fontSize: 13 }}>
      {([["privacy", "Gizlilik politikası"], ["terms", "Kullanım şartları"], ["deletion", "Uygulama olmadan silme"]] as const).map(([page, label]) =>
        <a key={page} href={LEGAL_PAGES[page]} style={{ color: colors.primary, fontWeight: 800, minHeight: 44, display: "inline-flex", alignItems: "center" }}>{label}</a>)}
    </div>
  </>;
}

import { useEffect, useMemo, useState } from "react";
import type { ActivityCategory } from "@shared/types";
import { Badge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Input } from "@/components/atoms/Input";
import { LinkifiedText } from "@/components/atoms/LinkifiedText/LinkifiedText";
import { Pill } from "@/components/atoms/Pill";
import { ProgressBar } from "@/components/atoms/ProgressBar";
import { Squircle } from "@/components/atoms/Squircle";
import { Surface } from "@/components/atoms/Surface";
import { BottomSheet } from "@/components/molecules/BottomSheet";
import { colors, radii } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { notificationTargetId, NOTIFICATION_RECORD_MISSING, useNotificationTarget } from "@/hooks/useNotificationTarget";
import { activityLabels, type ActivityDraft } from "@/utils/activityIdeas";
import { formatShortDate } from "@/utils/format";
import { ActivityIdeas } from "./ActivityIdeas";

const categories = ["evde", "disarida", "romantik", "yaratici"] as const;
const backgrounds = {
  romantik: colors.roseSoft, disarida: colors.mintSoft, yaratici: colors.lavenderSoft, evde: colors.goldSoft,
};

export function ActivityPlans() {
  const { state, addActivity, toggleActivityCompleted, deleteActivity, notificationDestination } = useAppStore();
  const [filter, setFilter] = useState<ActivityCategory | "all">("all");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<ActivityCategory>("romantik");
  // Keep a card under the user's finger when it becomes completed or is undone.
  const activities = useMemo(() => state.activities.filter((item) => !item.deleted), [state.activities]);
  const visible = filter === "all" ? activities : activities.filter((item) => item.category === filter);
  const pending = activities.filter((item) => !item.completed);
  const chosen = pending.find((item) => item.id === chosenId);
  const completed = activities.length - pending.length;

  useEffect(() => {
    if (notificationDestination?.category !== "activities") return;
    setFilter("all");
    setChosenId(null);
  }, [notificationDestination]);
  const missing = useNotificationTarget(notificationDestination, "activities",
    activities.some((item) => item.id === notificationDestination?.entityId), filter === "all");

  function save(draft: ActivityDraft) {
    if (!addActivity(draft)) return false;
    setFilter("all");
    setChosenId(null);
    return true;
  }

  function choosePlan() {
    const pool = pending.length > 1 ? pending.filter((item) => item.id !== chosenId) : pending;
    setChosenId(pool[Math.floor(Math.random() * pool.length)]?.id ?? null);
    setFilter("all");
  }

  return (
    <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
      {missing && <p className="notification-record-notice" role="status">{NOTIFICATION_RECORD_MISSING}</p>}
      <ActivityIdeas activities={activities} onSave={save} />
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 17, letterSpacing: "-.35px" }}>Planlarımız</h2>
        <Button size="sm" variant="secondary" icon="plus" onClick={() => {
          if (filter !== "all" && !title && !description) setCategory(filter);
          setEditing(true);
        }}>Fikir ekle</Button>
      </div>
      {activities.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: colors.textSecondary }}>
          Kartlardan bir fikir seçin ya da kendi planınızı yazın. İkiniz de burada göreceksiniz.
        </p>
      ) : (
        <>
          <Surface background={colors.cardLavender} padding={14} style={{ display: "grid", gap: 10, gridTemplateColumns: "minmax(0, 1fr)" }}>
            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <div style={{ flex: "1 1 120px", display: "grid", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>{completed} / {activities.length} plan tamamlandı</strong>
                <ProgressBar value={completed} max={activities.length} color={colors.lavender} trackColor={colors.surface} />
              </div>
              {pending.length > 0 && <Button size="sm" variant="ghost" icon="shuffle" onClick={choosePlan}>Listeden seç</Button>}
            </div>
            {chosen && <div role="status" style={{ fontSize: 13, lineHeight: 1.55 }}>
              <strong>Bugünkü planımız · {chosen.title}</strong>
              {chosen.description && <div><LinkifiedText text={chosen.description} /></div>}
            </div>}
          </Surface>
          <div role="group" aria-label="Planları süz" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
            {(["all", ...categories] as const).map((key) => (
              <Squircle as="button" key={key} aria-pressed={filter === key} radius={radii.button}
                background={filter === key ? colors.primarySoft : colors.surface}
                style={{ minWidth: 44, minHeight: 44, flex: "1 1 auto", padding: "6px 5px",
                  fontSize: 12, fontWeight: 700, color: filter === key ? colors.primary : colors.textSecondary }}
                onClick={() => { setFilter(key); setChosenId(null); }}>
                {activityLabels[key]}
              </Squircle>
            ))}
          </div>
          {visible.length === 0 && <p role="status" style={{ margin: 0, fontSize: 13, color: colors.textSecondary }}>
            Bu kategoride henüz bir planımız yok.
          </p>}
          {visible.map((item) => (
            <Surface key={item.id} id={notificationTargetId("activities", item.id)} padding={14}
              background={item.completed ? colors.mintSoft : colors.surface}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0, display: "grid", justifyItems: "start", gap: 6 }}>
                  <Badge label={activityLabels[item.category]} background={backgrounds[item.category]} color={colors.ink} />
                  <strong style={{ fontSize: 15, lineHeight: 1.45 }}>{item.title}</strong>
                </div>
                {item.addedBy !== "sistem" && <Squircle as="button" radius={radii.button} className="icon-button"
                  aria-label={`${item.title} aktivitesini sil`} onClick={() => deleteActivity(item.id)}>
                  <Icon name="trash" size={18} />
                </Squircle>}
              </div>
              {item.description && <p style={{ margin: "10px 0 0", fontSize: 13, lineHeight: 1.6, color: colors.textSecondary }}>
                <LinkifiedText text={item.description} />
              </p>}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                <div aria-live="polite" aria-atomic="true" style={{ minWidth: 0, display: "grid", gap: 3, fontSize: 12 }}>
                  <strong style={{ color: item.completed ? colors.green : colors.textSecondary }}>
                    {item.completed ? "Tamamlandı" : "Planlandı"}
                  </strong>
                  {item.completed && item.completedAt && <time dateTime={item.completedAt} style={{ color: colors.textSecondary }}>
                    {formatShortDate(item.completedAt)}
                  </time>}
                </div>
                <Squircle as="button" radius={radii.button} background={item.completed ? colors.surface : colors.primary}
                  aria-label={`${item.completed ? "Geri al" : "Yaptık"} · ${item.title}`}
                  onClick={() => toggleActivityCompleted(item.id)}
                  style={{ minHeight: 44, minWidth: 104, padding: "8px 14px", display: "inline-flex", alignItems: "center",
                    justifyContent: "center", gap: 6, fontSize: 13, fontWeight: 800, color: item.completed ? colors.ink : colors.onPrimary }}>
                  {!item.completed && <Icon name="check" size={20} />}
                  {item.completed ? "Geri al" : "Yaptık"}
                </Squircle>
              </div>
            </Surface>
          ))}
        </>
      )}
      <BottomSheet open={editing} title="Yeni aktivite fikri" onClose={() => setEditing(false)}>
        <form style={{ display: "flex", flexDirection: "column", gap: 14 }} onSubmit={(event) => {
          event.preventDefault();
          if (!save({ title, description, category })) return;
          setTitle("");
          setDescription("");
          setEditing(false);
        }}>
          <div role="group" aria-label="Aktivite kategorisi" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {categories.map((key) => (
              <Pill key={key} label={activityLabels[key]} selected={category === key} onClick={() => setCategory(key)} />
            ))}
          </div>
          <Input label="Aktivite adı" placeholder="Sahilde termos kahve" value={title} onChange={setTitle} />
          <Input label="Detay (isteğe bağlı)" placeholder="Nasıl yapacağız?" multiline rows={3} value={description} onChange={setDescription} />
          <Button fullWidth icon="plus" type="submit" disabled={!title.trim()}>Listemize ekle</Button>
        </form>
      </BottomSheet>
    </div>
  );
}

import { useEffect, useState } from "react";
import type { PartnerId } from "@shared/types";
import { PARTNERS } from "@shared/constants";
import { useCloudAccount } from "@/hooks/useCloudAccount";

function lastSeenLabel(iso: string | null, now: number): string {
  if (!iso) return "Henüz burada buluşmadık";
  const elapsed = Math.max(0, now - Date.parse(iso));
  if (!Number.isFinite(elapsed)) return "Son görülme bilinmiyor";
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Az önce buradaydı";
  if (minutes < 60) return `${minutes} dk önce buradaydı`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} sa önce buradaydı`;
  return new Date(iso).toLocaleString("tr-TR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PresenceBadge({ partner }: { partner: PartnerId }) {
  const { room, offlineWorld, presence } = useCloudAccount();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  if (!room && !offlineWorld) return null;
  const current = presence.partners[partner];
  const known =
    presence.connection === "connected" && current.status !== "unknown";
  const online = known && current.status === "online";
  const label = online
    ? "Şu an burada"
    : known
      ? lastSeenLabel(current.lastSeenAt, now)
      : "Durum şu an bilinmiyor";
  return (
    <span
      className={`presence-badge ${online ? "online" : ""}`}
      role="status"
      aria-label={`${PARTNERS[partner].name}: ${label}`}
    >
      <i aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

import { getPartners } from "@/utils/partners";
import { useAppStore } from "@/hooks/useAppStore";
import { useEffect, useState } from "react";
import type { PartnerId } from "@shared/types";
import { useCloudAccount } from "@/hooks/useCloudAccount";
import { Squircle } from "@/components/atoms/Squircle";
import { colors } from "@/constants/theme";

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
  const { state } = useAppStore();
  const partners = getPartners(state);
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
      aria-label={`${partners[partner].name}: ${label}`}
    >
      <Squircle
        as="span"
        radius={2}
        background={online ? colors.green : colors.muted}
        aria-hidden="true"
        style={{
          width: 5,
          height: 5,
          flexShrink: 0,
          ...(online ? { filter: `drop-shadow(0 0 3px ${colors.mintSoft})` } : {}),
        }}
      />
      <span>{label}</span>
    </span>
  );
}

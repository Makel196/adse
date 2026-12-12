import { Surface } from "@/components/atoms/Surface";
import { Squircle } from "@/components/atoms/Squircle";
import { colors, radii } from "@/constants/theme";
import { formatCurrencyTRY } from "@/utils/format";
import type { MonthlySavingsChartProps } from "./MonthlySavingsChart.types";

/**
 * Son 6 ayın birikim performansını gösteren yumuşak bar grafik.
 * Path: src/components/organisms/MonthlySavingsChart/MonthlySavingsChart.tsx
 */
export function MonthlySavingsChart({ points }: MonthlySavingsChartProps) {
  const maxVal = Math.max(1, ...points.map((p) => p.total));

  return (
    <Surface radius={radii.card} padding={18}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: colors.ink }}>
            6 Aylık Birikim Akışı
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: colors.textSecondary }}>
            Aylık toplam
          </span>
        </div>

        {points.every((point) => point.total === 0) ? (
          <p style={{ margin: 0, padding: "22px 6px", textAlign: "center", color: colors.textSecondary, fontSize: 13, lineHeight: 1.8 }}>
            Henüz birikim kaydı yok. İlk katkınızdan sonra aylık birikimleriniz burada görünecek.
          </p>
        ) : <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${points.length}, 1fr)`,
            gap: 8,
            alignItems: "end",
            height: 132,
            paddingTop: 18,
          }}
        >
          {points.map((point) => {
            const pct = point.total > 0 ? Math.max(2, Math.round((point.total / maxVal) * 100)) : 0;
            return (
              <div
                key={point.monthKey}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "flex-end",
                  height: "100%",
                  gap: 6,
                }}
              >
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    color: point.isCurrent ? colors.ink : colors.muted,
                    whiteSpace: "nowrap",
                  }}
                >
                  {point.total > 0 ? formatCurrencyTRY(point.total).replace(" ₺", "₺") : "0₺"}
                </span>
                <Squircle
                  radius={12}
                  background={point.isCurrent
                    ? `linear-gradient(180deg, ${colors.blue} 0%, ${colors.lavender} 100%)`
                    : colors.mint}
                  style={{
                    width: "100%",
                    maxWidth: 34,
                    height: `${pct}%`,
                    minHeight: 0,
                    transition: "height 320ms ease",
                  }}
                />
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: point.isCurrent ? 800 : 600,
                    color: point.isCurrent ? colors.primary : colors.textSecondary,
                  }}
                >
                  {point.label}
                </span>
              </div>
            );
          })}
        </div>}
      </div>
    </Surface>
  );
}

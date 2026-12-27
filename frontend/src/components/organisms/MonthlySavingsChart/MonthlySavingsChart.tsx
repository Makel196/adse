import { Surface } from "@/components/atoms/Surface";
import { ProgressBar } from "@/components/atoms/ProgressBar";
import { colors, radii } from "@/constants/theme";
import { CURRENCIES, formatMoney } from "@/utils/money";
import type { MonthlySavingsChartProps } from "./MonthlySavingsChart.types";

/**
 * Son 6 ayın birikim performansını gösteren yumuşak bar grafik.
 * Path: src/components/organisms/MonthlySavingsChart/MonthlySavingsChart.tsx
 */
export function MonthlySavingsChart({ points, currency }: MonthlySavingsChartProps) {
  const maxVal = Math.max(0, ...points.map((p) => p.total));

  return (
    <Surface radius={radii.card} padding={18}>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 15, fontWeight: 800, color: colors.ink }}>
            6 Aylık Birikim Akışı
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, color: colors.textSecondary }}>
            Aylık toplam · {CURRENCIES[currency].label}
          </span>
        </div>

        {maxVal === 0 ? (
          <p style={{ margin: 0, padding: "22px 6px", textAlign: "center", color: colors.textSecondary, fontSize: 13, lineHeight: 1.8 }}>
            Bu altı ayda {CURRENCIES[currency].name} kaydı yok. İlk katkınızdan sonra aylık birikimleriniz burada görünecek.
          </p>
        ) : <div
          style={{
            display: "grid",
            gridTemplateColumns: "auto minmax(0, 1fr) fit-content(50%)",
            gap: "10px 12px",
            alignItems: "center",
          }}
        >
          {points.map((point) => (
            <div key={point.monthKey} style={{ display: "contents" }}>
              <time dateTime={point.monthKey} style={{
                fontSize: 12, fontWeight: point.isCurrent ? 800 : 600,
                color: point.isCurrent ? colors.primary : colors.textSecondary,
              }}>{point.label}</time>
              <ProgressBar
                value={point.total}
                max={maxVal}
                color={point.isCurrent ? colors.primary : colors.mint}
                height={10}
              />
              <span style={{
                fontSize: 12, textAlign: "right", fontVariantNumeric: "tabular-nums",
                color: point.isCurrent ? colors.primary : colors.ink,
                fontWeight: point.isCurrent ? 800 : 600,
              }}>{formatMoney(point.total, currency)}</span>
            </div>
          ))}
        </div>}
      </div>
    </Surface>
  );
}

import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { colors } from "@/constants/theme";

export function OfflineAccess({ knownWorld, loading, onRetry }: {
  knownWorld: boolean;
  loading: boolean;
  onRetry: () => Promise<void>;
}) {
  return (
    <main className="app-scroll-area no-scrollbar" style={{
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "safe center",
      gap: 18, textAlign: "center",
      padding: "calc(28px + var(--safe-top)) calc(28px + var(--safe-right)) calc(28px + var(--safe-bottom)) calc(28px + var(--safe-left))",
    }}>
      <BrandLogo size={112} mode="pulse" />
      <h1 style={{ margin: 0, fontSize: 27, lineHeight: 1.3, letterSpacing: "-.8px" }}>İnternet bağlantısı yok</h1>
      <p role="status" style={{ margin: 0, fontSize: 14, lineHeight: 1.8, color: colors.textSecondary }}>
        {knownWorld
          ? "Bu telefondaki kayıtlarını şu an açamadık. Bağlantı gelince dünyana yeniden bağlanacağız."
          : "Bu telefonda henüz kayıtlı bir dünyanız yok. İlk kez başlamak için internete bağlanman gerekiyor."}
      </p>
      <Button variant="secondary" icon="sync" loading={loading} onClick={() => void onRetry()}>Yeniden dene</Button>
    </main>
  );
}

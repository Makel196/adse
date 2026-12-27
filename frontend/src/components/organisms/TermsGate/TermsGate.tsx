import { BrandLogo } from "@/components/atoms/BrandLogo";
import { Button } from "@/components/atoms/Button";
import { Surface } from "@/components/atoms/Surface";
import { colors } from "@/constants/theme";
import { acceptTerms, LEGAL_PAGES } from "@/utils/safety";

const link = { color: colors.primary, fontWeight: 800, minHeight: 44, display: "inline-flex", alignItems: "center" } as const;

/** Asked once per device, before anything can be written. */
export function TermsGate({ onAccept }: { onAccept: () => void }) {
  return <div className="app-scroll-area no-scrollbar" style={{ display: "flex", flexDirection: "column", gap: 18,
    padding: "calc(32px + var(--safe-top)) 22px calc(28px + var(--safe-bottom))" }}>
    <BrandLogo size={64} />
    <h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: "-1px", lineHeight: 1.25 }}>Başlamadan önce</h1>
    <Surface background={colors.lavenderSoft} padding={18}>
      <ul style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: 1.8, display: "grid", gap: 8 }}>
        <li>ADSE 18 yaş ve üzeri iki kişinin ortak alanıdır.</li>
        <li>Yazdıkların, paylaştığın adımlar ve ruh hâlin dünyandaki diğer kişiye görünür.</li>
        <li>Taciz, tehdit ve izinsiz özel içerik yasaktır.</li>
        <li>Partnerini şikâyet edebilir, engelleyebilir veya hesabını silebilirsin. Hepsi Ayarlar’da.</li>
      </ul>
    </Surface>
    <div style={{ display: "flex", flexWrap: "wrap", gap: "0 22px", fontSize: 14 }}>
      <a href={LEGAL_PAGES.terms} style={link}>Kullanım şartları</a>
      <a href={LEGAL_PAGES.privacy} style={link}>Gizlilik politikası</a>
    </div>
    <Button fullWidth icon="check" onClick={() => { acceptTerms(); onAccept(); }}>18 yaşımı doldurdum, kabul ediyorum</Button>
  </div>;
}

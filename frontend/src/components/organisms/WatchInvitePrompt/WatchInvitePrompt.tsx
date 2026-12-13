import { BottomSheet } from "@/components/molecules/BottomSheet";
import { Button } from "@/components/atoms/Button";
import { Icon } from "@/components/atoms/Icon";
import { Surface } from "@/components/atoms/Surface";
import { colors } from "@/constants/theme";
import { useAppStore } from "@/hooks/useAppStore";
import { getPartners } from "@/utils/partners";

export function WatchInvitePrompt() {
  const { state, watchInvites } = useAppStore();
  const prompt = watchInvites.state;
  const invitation = prompt.invite;
  const partners = getPartners(state);
  const name = invitation ? partners[invitation.actor].name || "Sevgilin" : "Sevgilin";
  const expired = invitation?.status === "expired";
  const declined = invitation?.status === "declined";
  const canJoin = invitation?.status === "pending" || invitation?.status === "accepted";
  return <BottomSheet open={prompt.open} title="Birlikte izleyelim mi?" onClose={watchInvites.dismiss}>
    <Surface background={colors.lavenderSoft} padding={18}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Icon name="film" size={38} />
        <strong style={{ fontSize: 16, lineHeight: 1.5 }}>{prompt.loading ? "Davet açılıyor…" : expired ? "Bu davet sona ermiş" : declined ? "Davet kapatılmış" : `${name} seni bekliyor`}</strong>
      </div>
      <p role="status" style={{ margin: "12px 0 0", fontSize: 13, lineHeight: 1.7, color: colors.textSecondary }}>
        {expired ? "Bu davetin süresi doldu. Yeni bir davet geldiğinde yeniden katılabilirsin."
          : declined ? "Bu davet kapatılmış. Sevgilin yeniden davet edebilir."
            : "Aynı özel izleme odasında buluşun. Film kontrolleri odanın yöneticisindedir; davete katılmak mikrofonunu açmaz."}
      </p>
    </Surface>
    {prompt.error && <p role="alert" style={{ margin: 0, fontSize: 12, lineHeight: 1.7, color: colors.danger }}>{prompt.error}</p>}
    {canJoin && <Button fullWidth icon="film" loading={prompt.busy} disabled={prompt.loading} onClick={() => void watchInvites.accept()}>
      {invitation.status === "accepted" ? "İzleme odasına dön" : "Davete katıl"}
    </Button>}
    {prompt.error && !invitation && <Button fullWidth variant="secondary" icon="sync" loading={prompt.loading} onClick={watchInvites.retry}>Yeniden dene</Button>}
    {invitation?.status === "pending" ? <Button fullWidth variant="secondary" disabled={prompt.busy || prompt.loading} onClick={() => void watchInvites.decline()}>Şimdi değil</Button>
      : <Button fullWidth variant="secondary" disabled={prompt.busy} onClick={watchInvites.dismiss}>Kapat</Button>}
  </BottomSheet>;
}

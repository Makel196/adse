import type { PartnerId } from "@shared/types";

export interface PartnerSwitchProps {
  activePartner: PartnerId;
  onSelect: (partner: PartnerId) => void;
}

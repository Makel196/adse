import type { IconName } from "@/components/atoms/Icon";

export interface PillProps {
  label: string;
  selected?: boolean;
  icon?: IconName;
  onClick?: () => void;
}

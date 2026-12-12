import type { IconName } from "@/components/atoms/Icon";

export interface StatCardProps {
  icon: IconName;
  iconBg: string;
  value: string;
  label: string;
  hint?: string;
  onClick?: () => void;
}

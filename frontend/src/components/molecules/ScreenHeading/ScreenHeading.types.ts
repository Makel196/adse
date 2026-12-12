import type { IconName } from "@/components/atoms/Icon";

export interface ScreenHeadingProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon: IconName;
  iconBg?: string;
}

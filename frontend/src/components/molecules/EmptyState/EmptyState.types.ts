import type { IconName } from "@/components/atoms/Icon";

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

import type { ActivityCategory } from "@shared/types";
import type { IconName } from "@/components/atoms/Icon";

export interface WheelTask {
  suggestionKey: string;
  title: string;
  description: string;
}

export interface WheelSection {
  icon: IconName;
  category: ActivityCategory;
  tasks: WheelTask[];
}

export interface SpinDecisionWheelProps {
  title: string;
  subtitle: string;
  items: WheelSection[];
  buttonLabel?: string;
}

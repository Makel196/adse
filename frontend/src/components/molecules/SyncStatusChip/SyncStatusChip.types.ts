import type { SyncStatus } from "@/store/AppContext";

export interface SyncStatusChipProps {
  status: SyncStatus;
  onClick: () => void;
}

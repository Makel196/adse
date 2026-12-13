import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PartnerId } from "@shared/types";
import type { AppNotification } from "@/utils/notifications";
import { createWatchInviteFlow, getWatchInvite, isWatchInviteNotification, replyWatchInvite, watchInviteScopeKey, type WatchInvitation, type WatchInvitePromptState, type WatchInviteScope } from "@/services/watchInviteService";

interface Options {
  scope: WatchInviteScope | null; partner: PartnerId | null; networkOnline: boolean; items: AppNotification[];
  markRead(id: string): Promise<void>;
  onAccept(invite: WatchInvitation, notificationId: string): void;
}
export function useWatchInvitations(options: Options) {
  const current = useRef(options); current.current = options;
  const [state, setState] = useState<WatchInvitePromptState>({ identity: null, open: false, loading: false, busy: false, notificationId: null, inviteId: null, invite: null, error: null });
  const controller = useRef<ReturnType<typeof createWatchInviteFlow> | null>(null);
  if (!controller.current) controller.current = createWatchInviteFlow({ get: getWatchInvite, reply: replyWatchInvite, onChange: setState,
    onAccept: (invite, id) => current.current.onAccept(invite, id), markRead: id => current.current.markRead(id) });
  const identity = options.scope ? watchInviteScopeKey(options.scope) : null;
  useLayoutEffect(() => { controller.current!.setContext(options.scope, options.networkOnline); }, [identity, options.networkOnline]);
  useEffect(() => {
    const latest = options.items.find(item => !item.read && !item.historical && item.actor !== options.partner && isWatchInviteNotification(item));
    if (latest) controller.current!.offer(latest);
  }, [options.items, options.partner, identity, state.open, options.networkOnline]);
  useEffect(() => () => controller.current!.dispose(), []);
  const open = useCallback((item: AppNotification) => controller.current!.open(item), []);
  const accept = useCallback(() => controller.current!.accept(), []);
  const decline = useCallback(() => controller.current!.decline(), []);
  const dismiss = useCallback(() => controller.current!.dismiss(), []);
  const retry = useCallback(() => controller.current!.retry(), []);
  return { state: state.identity === identity ? state : { ...state, open: false }, open, accept, decline, dismiss, retry };
}

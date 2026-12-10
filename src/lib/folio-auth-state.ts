import type { Session } from "@supabase/supabase-js";

export type FolioAuthUser = {
  id: string;
  email: string;
};

let currentUser: FolioAuthUser | null = null;
const listeners = new Set<(user: FolioAuthUser | null) => void>();

export function setFolioAuthSession(session: Session | null) {
  const next: FolioAuthUser | null = session?.user?.id
    ? { id: session.user.id, email: session.user.email || "" }
    : null;
  if (currentUser?.id === next?.id && currentUser?.email === next?.email) return;
  currentUser = next;
  for (const listener of listeners) {
    try {
      listener(currentUser);
    } catch {
      /* isolate listener errors from auth lifecycle */
    }
  }
}

export function getFolioAuthUser(): FolioAuthUser | null {
  return currentUser;
}

export function subscribeFolioAuthUser(listener: (user: FolioAuthUser | null) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

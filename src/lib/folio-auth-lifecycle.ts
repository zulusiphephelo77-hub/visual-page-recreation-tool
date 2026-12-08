import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

// Auth is optional for local learning. Keep callbacks owned by their visit,
// including callbacks delivered after a subscription is disposed.
export function subscribeFolioAuth(
  listener: (event: AuthChangeEvent, session: Session | null) => void,
  onUnavailable: () => void = () => {},
): () => void {
  let active = true;
  try {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (active) listener(event, session);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  } catch {
    active = false;
    onUnavailable();
    return () => {};
  }
}

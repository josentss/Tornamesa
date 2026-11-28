import { createBrowserClient } from '@supabase/ssr';
import { clearRecovery, markRecovery } from '@/lib/passwordRecovery';

let watching = false;

export function createClient() {
  const client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  // Subscribe as soon as the client exists: the recovery link is processed
  // during startup, before any page effect is guaranteed to be listening.
  if (typeof window !== 'undefined' && !watching) {
    watching = true;
    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') markRecovery(session?.user?.id);
      if (event === 'SIGNED_OUT') clearRecovery();
    });
  }
  return client;
}

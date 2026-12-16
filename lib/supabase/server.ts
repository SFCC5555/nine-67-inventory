// Supabase clients for server code only. "server-only" makes the build fail if a client component imports this,
// so the secret key can never reach the browser.
import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/**
 * Client acting as the signed-in user (publishable key + session cookie). RLS applies.
 * Use it for everything an ops user does.
 */
export async function createClient() {
  // Session checks run on every real request, never in a prefetch or cache
  // (Supabase reads the clock to check token expiry, which Next forbids while prefetching).
  await connection();
  const cookieStore = await cookies();

  return createServerClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components can't write cookies; proxy.ts refreshes the session on every ops request.
        }
      },
    },
  });
}

/**
 * Client with the secret key: bypasses RLS. Only for the public store and server scripts,
 * never for requests made on behalf of an ops user.
 */
export function createAdminClient() {
  return createSupabaseClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

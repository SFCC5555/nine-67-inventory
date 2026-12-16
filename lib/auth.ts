// Data access layer for auth: the real check, next to the data. Every ops page and server action calls
// requireUser() or requireAdmin(); proxy.ts only does a fast, optimistic redirect.
import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Role = "ops_lead" | "admin";

export type CurrentUser = {
  id: string;
  email: string | null;
  fullName: string;
  role: Role;
};

/** Signed-in user with a profile, or null. Memoized per request (cache), so many calls cost one query. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  // RLS lets a user read profiles only if they have one, so "no row" also means "no access".
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (!profile) return null;

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: profile.full_name,
    role: profile.role as Role,
  };
});

/** Has a valid session but no profile (an account the app doesn't know). */
const hasSessionWithoutProfile = async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return Boolean(data?.claims?.sub);
};

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;
  // Sending a signed-in user to /login would bounce back to /ops (proxy), so explain instead.
  redirect((await hasSessionWithoutProfile()) ? "/no-access" : "/login");
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/ops?denied=admin");
  return user;
}

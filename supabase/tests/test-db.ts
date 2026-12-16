// In-memory Postgres (PGlite) with the real migrations applied, for database tests.
// Stubs only what Supabase provides outside our migrations: the API roles, auth.users and auth.uid().

import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MIGRATIONS_DIR = join(process.cwd(), "supabase", "migrations");

export const USERS = {
  ops: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  admin: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  noProfile: "cccccccc-cccc-cccc-cccc-cccccccccccc",
} as const;

export type Role = "anon" | "authenticated" | "service_role";
export type Outcome = { ok: true; rows: Record<string, unknown>[]; affected: number } | { ok: false; error: string };

export async function createTestDb() {
  const db = new PGlite();

  // Supabase-like environment. service_role bypasses RLS, like on the platform.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
    grant usage on schema public to anon, authenticated, service_role;
  `);

  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS_DIR, file), "utf8"));
  }

  // Two users with profiles and one signed-in user without a profile.
  await db.exec(`
    insert into auth.users values ('${USERS.ops}'), ('${USERS.admin}'), ('${USERS.noProfile}');
    insert into public.profiles (user_id, full_name, role) values
      ('${USERS.ops}', 'Ana Ops', 'ops_lead'), ('${USERS.admin}', 'Leo Admin', 'admin');
  `);

  /** Runs one statement as an API role, optionally signed in as a user (like a Supabase JWT). */
  async function as(role: Role, userId: string | null, sql: string, params: unknown[] = []): Promise<Outcome> {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? ""]);
    await db.exec(`set role ${role}`);
    try {
      const result = await db.query<Record<string, unknown>>(sql, params);
      return { ok: true, rows: result.rows, affected: result.affectedRows ?? 0 };
    } catch (error) {
      return { ok: false, error: (error as Error).message };
    } finally {
      await db.exec("reset role");
    }
  }

  return { db, as };
}

/** True when Postgres refused the operation for lack of privilege or an RLS policy. */
export const isDenied = (outcome: Outcome) =>
  !outcome.ok && /permission denied|row-level security/.test(outcome.error);

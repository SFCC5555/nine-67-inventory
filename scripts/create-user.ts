// Creates a staff account: Supabase Auth user (already confirmed) + profile with its role.
// Usage: npm run user:create -- <email> <ops_lead|admin> "<Full name>"
// The password is typed hidden, never passed as an argument (it would stay in the shell history).
import { createClient } from "@supabase/supabase-js";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { z } from "zod";

const input = z.object({
  email: z.email(),
  role: z.enum(["ops_lead", "admin"]),
  fullName: z.string().trim().min(1).max(100),
  password: z.string().min(12, "Password must have at least 12 characters"),
});

async function askHidden(prompt: string): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const answer = rl.question(prompt);
  muted = true; // hide what is typed after the prompt
  const value = await answer;
  rl.close();
  process.stdout.write("\n");
  return value;
}

async function main() {
  const [email, role, fullName] = process.argv.slice(2);
  const password = await askHidden("Password (hidden): ");
  const parsed = input.safeParse({ email, role, fullName, password });
  if (!parsed.success) {
    console.error(parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
    console.error('Usage: npm run user:create -- <email> <ops_lead|admin> "<Full name>"');
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
  const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data, error } = await supabase.auth.admin.createUser({
    email: parsed.data.email,
    password: parsed.data.password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`Could not create the user: ${error?.message}`);

  const { error: profileError } = await supabase
    .from("profiles")
    .insert({ user_id: data.user.id, full_name: parsed.data.fullName, role: parsed.data.role });
  if (profileError) {
    // Don't leave an account without a role behind.
    await supabase.auth.admin.deleteUser(data.user.id);
    throw new Error(`Could not create the profile (user removed): ${profileError.message}`);
  }

  console.log(`Created ${parsed.data.role} ${parsed.data.email}`);
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});

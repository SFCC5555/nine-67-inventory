// Signed in, but the account has no profile in this app.
import type { Metadata } from "next";
import { signOut } from "@/app/login/actions";
import { BoxMark } from "@/components/brand/logos";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 text-center">
        <BoxMark title="" className="size-16" />
        <Card className="flex flex-col gap-4">
          <h1 className="text-xl font-semibold">No access</h1>
          <p className="text-muted">
            Your account is signed in but has no role in 9-inventory. Ask an administrator to add you.
          </p>
          <form action={signOut}>
            <Button type="submit" variant="secondary" className="w-full">
              Sign out
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}

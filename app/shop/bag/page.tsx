// The bag: review and place the demo order (one order, one database transaction).
import type { Metadata } from "next";
import Link from "next/link";
import { BagView } from "./bag-view";

export const metadata: Metadata = { title: "Your bag" };

export default function BagPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link href="/shop" className="w-fit text-sm font-medium text-steel hover:underline">
        ← Keep shopping
      </Link>
      <h1 className="font-display text-3xl">Your bag</h1>
      <BagView />
    </div>
  );
}

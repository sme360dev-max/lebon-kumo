import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { AccountPage } from "@/components/AccountPage";

export const metadata: Metadata = {
  title: "Your account",
  description: "Your Le Bon demo account: profile and bookings.",
  alternates: { canonical: "/account/" },
  robots: { index: false },
};

export default function Account() {
  return (
    <main>
      <SiteHeader tone="paper" />
      <section className="acct container" aria-label="Your account">
        <AccountPage />
      </section>
    </main>
  );
}

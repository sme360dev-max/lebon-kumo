import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { BookingTable } from "@/components/BookingTable";
import { BookTabs } from "@/components/BookTabs";
import { EnquiryForm } from "@/components/EnquiryForm";

export const metadata: Metadata = {
  title: "Book a Table",
  description: "Request a table, a function or catering at Le Bon Coffee House & Bar, Dernancourt. We'll call you to confirm or with a quote.",
  alternates: { canonical: "/book/" },
};

export default function BookPage() {
  return (
    <main>
      <SiteHeader tone="paper" />
      {/* the scenes' drawings: one sprite, fetched early so the first guests appear with the page */}
      <link rel="preload" href="/book/sprite.svg" as="image" type="image/svg+xml" />
      <section className="bk container" aria-label="Book a table, a function or catering">
        <BookTabs table={<BookingTable />} fn={<EnquiryForm kind="function" />} catering={<EnquiryForm kind="catering" />} />
      </section>
    </main>
  );
}

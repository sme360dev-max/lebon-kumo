"use client";

import { useEffect } from "react";
import Link from "next/link";
import { business, image } from "@/lib/content";
import { PageShell } from "@/components/PageShell";
import { Picture } from "@/components/Picture";

/**
 * Something broke while a page was running in the browser (the site is static, so this is the
 * "500"). Inside the root layout: the header, nav pill and footer stay. `retry` re-renders the page.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageShell eyebrow="Something went wrong" title="That didn't work" lede="Something went wrong on this page. Try again, or head back to the menu.">
      <section className="section section--tight-top" data-testid="error-page">
        <div className="container grid-12 align-center">
          <Picture image={image("photo-cappuccino-chai")} sizes="(max-width: 900px) 100vw, 33vw" className="photo photo--43 c-1-4" alt="" />
          <div className="c-6-12">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <button type="button" className="pill pill-ink" onClick={() => retry()} data-testid="error-retry">
                Try again
              </button>
              <Link href="/" className="text-link">
                Back to home
              </Link>
              <Link href="/menu/" className="text-link">
                See the menu
              </Link>
            </div>
            <p className="pg-quiet mt-6">
              Still stuck? Call us on{" "}
              <a href={business.phoneHref} className="underline underline-offset-4">
                {business.phone}
              </a>
              .
            </p>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

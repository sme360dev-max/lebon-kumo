import Link from "next/link";
import { business } from "@/lib/content";
import { CartButton } from "@/components/CartButton";
import { AccountMenu } from "@/components/AccountMenu";

/**
 * The Kumo header: real Le Bon logo top-left, account and cart top-right. The
 * main navigation is the floating pill (components/NavPill.tsx, mounted once in
 * the root layout): it sits in the empty middle of this row on desktop and at
 * the bottom of the screen on phones. `tone="field"` sits on a colour field
 * (white logo); `tone="paper"` sits on the light-blue page tint (navy logo).
 * The header itself is never fixed, so it scrolls away with the page.
 */
export function SiteHeader({ tone = "paper" }: { tone?: "field" | "paper" }) {
  return (
    <header className={`site-header site-header--${tone}`}>
      <div className="site-header-inner">
      <Link href="/" className="site-logo" aria-label={`${business.displayName} Coffee House & Bar: home`}>
        <span className="mark mark-logo" />
      </Link>
      <span className="site-header-gap" aria-hidden="true" />
      <div className="site-header-end">
        <AccountMenu />
        <CartButton />
      </div>
      </div>
    </header>
  );
}

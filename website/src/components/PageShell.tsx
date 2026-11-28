import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";

type Props = {
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
};

/** Inner-page frame: the header, then a short page heading on the 12-column grid. */
export function PageShell({ eyebrow, title, lede, aside, children }: Props) {
  return (
    <main>
      <SiteHeader tone="paper" />
      <header className="page-header">
        <div className="container grid-12">
          <div className="c-1-8">
            <p className="eyebrow mb-4 text-ink-soft">{eyebrow}</p>
            <h1 className="t-h1">{title}</h1>
            {lede && <p className="t-lede">{lede}</p>}
          </div>
          {aside && <div className="c-9-12 page-header-aside">{aside}</div>}
        </div>
      </header>
      {children}
    </main>
  );
}

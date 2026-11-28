"use client";

import { useEffect } from "react";

/**
 * The last resort: the root layout itself failed, so this page brings its own document and styles
 * (none of the site's CSS or fonts are loaded here). Le Bon's navy and sky blue, plain and calm.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-AU">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f4f8fb", color: "#14273a", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
        <title>Something went wrong · Le Bon</title>
        <main style={{ maxWidth: 440, padding: "48px 24px", textAlign: "center" }}>
          <p style={{ margin: 0, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 30, fontWeight: 700 }}>Le Bon</p>
          <p style={{ margin: "4px 0 32px", fontSize: 11, letterSpacing: "0.25em", textTransform: "uppercase", color: "#5f7186" }}>Coffee House &amp; Bar</p>
          <h1 style={{ margin: 0, fontFamily: "Georgia, 'Times New Roman', serif", fontSize: 28, lineHeight: 1.2 }}>Something went wrong</h1>
          <p style={{ margin: "12px 0 28px", lineHeight: 1.6, color: "#40536a" }}>The page couldn&rsquo;t load. Try again in a moment.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" onClick={() => retry()} style={{ border: 0, borderRadius: 999, padding: "13px 26px", background: "#14273a", color: "#fff", font: "inherit", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload on purpose: the app shell is what broke */}
            <a href="/" style={{ borderRadius: 999, padding: "12px 24px", border: "1px solid #bfd2e0", color: "#14273a", fontWeight: 600, textDecoration: "none" }}>
              Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}

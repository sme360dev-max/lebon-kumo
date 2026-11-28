import Link from "next/link";
import { image } from "@/lib/content";
import { PageShell } from "@/components/PageShell";
import { Picture } from "@/components/Picture";

export default function NotFound() {
  return (
    <PageShell
      eyebrow="404"
      title="Not on the menu"
      lede="That page doesn't exist. The iced matcha does."
    >
      <section className="section section--tight-top">
        <div className="container grid-12 align-center">
          <Picture
            image={image("photo-iced-matcha")}
            sizes="(max-width: 900px) 100vw, 33vw"
            className="photo photo--43 c-1-4"
            alt=""
          />
          <div className="c-6-12 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/" className="pill pill-ink">
              Back to home
            </Link>
            <Link href="/menu/" className="text-link">
              See the menu
            </Link>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

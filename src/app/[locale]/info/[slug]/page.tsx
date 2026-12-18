import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getInfo, resolveLocale } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { INFO, INFO_SLUGS, isInfoSlug } from "@/content/info";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ locale: string; slug: string }> }): Promise<Metadata> {
  const { locale, slug } = await params;
  return isLocale(locale) && isInfoSlug(slug) ? { title: INFO[locale][slug].title } : {};
}

export default async function InfoPageRoute({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale } = await resolveLocale(params);
  const { slug } = await params;
  if (!isInfoSlug(slug)) notFound();
  const page = await getInfo(locale, slug);
  const faq = slug === "faq";

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-8 sm:py-12 lg:grid-cols-[220px_1fr]">
      <nav aria-label={page.title} className="order-2 lg:order-1">
        <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
          {INFO_SLUGS.map((s) => (
            <li key={s}>
              <Link
                href={`/${locale}/info/${s}`}
                aria-current={s === slug ? "page" : undefined}
                className={cn(
                  "block rounded-lg px-3 py-2.5 text-[0.95rem] font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                  "aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground",
                )}
              >
                {INFO[locale][s].title}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <article className="order-1 max-w-[68ch] lg:order-2">
        <h1 className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">{page.title}</h1>
        {faq ? (
          <div className="mt-8 divide-y rounded-2xl bg-card shadow-soft ring-1 ring-border/60">
            {page.sections.map((s, i) => (
              <details key={i} className="group p-5 [&_summary::-webkit-details-marker]:hidden" open={i === 0}>
                <summary className="flex min-h-8 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {s.heading}
                  <span aria-hidden className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                {s.body.map((p, j) => (
                  <p key={j} className="mt-3 leading-relaxed text-muted-foreground">{p}</p>
                ))}
              </details>
            ))}
          </div>
        ) : (
          <div className="mt-8 space-y-7">
            {page.sections.map((s, i) => (
              <section key={i}>
                {s.heading && <h2 className="font-heading text-xl font-bold">{s.heading}</h2>}
                {s.body.map((p, j) => (
                  <p key={j} className="mt-2 text-lg leading-relaxed">{p}</p>
                ))}
              </section>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

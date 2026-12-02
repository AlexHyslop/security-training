import Link from "next/link";
import type { ReactNode } from "react";
import { Logo, PartnerButton } from "@/components/site/chrome";
import { MAKER, PARTNER_CONTACT_HREF, PRODUCT_NAME } from "@/lib/brand";

/**
 * Public marketing pages. Static, no sign-in, no forms, no third-party scripts or
 * trackers: nothing here collects personal data.
 */
const links = [
  { href: "/#training", label: "Training" },
  { href: "/#phishing", label: "Phishing tests" },
  { href: "/partners", label: "For partners" },
  { href: "/security", label: "Security" },
];

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-night text-paper selection:bg-signal selection:text-night">
      <header className="sticky top-0 z-30 border-b border-rim/70 bg-night/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-6 text-sm text-fog md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="rounded transition-colors hover:text-paper focus-visible:outline-2 focus-visible:outline-signal">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/sign-in" className="hidden rounded px-2 py-1 text-sm text-fog hover:text-paper focus-visible:outline-2 focus-visible:outline-signal sm:inline">
              Sign in
            </Link>
            <PartnerButton className="hidden sm:inline-flex" />
            <details className="group relative md:hidden">
              <summary className="flex h-9 cursor-pointer list-none items-center rounded border border-rim px-3 text-sm focus-visible:outline-2 focus-visible:outline-signal [&::-webkit-details-marker]:hidden">
                Menu
              </summary>
              <div className="chamfer absolute right-0 top-12 w-64 bg-panel p-3 shadow-2xl">
                <nav aria-label="Main" className="flex flex-col">
                  {[...links, { href: "/sign-in", label: "Sign in" }].map((l) => (
                    <Link key={l.href} href={l.href} className="rounded px-3 py-2.5 text-sm hover:bg-rim">
                      {l.label}
                    </Link>
                  ))}
                </nav>
                <PartnerButton className="mt-2 flex w-full justify-center" />
              </div>
            </details>
          </div>
        </div>
      </header>

      {children}

      <footer className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 text-sm text-fog sm:grid-cols-[1fr_auto] sm:px-8">
          <div className="flex flex-col gap-3">
            <Logo />
            <p className="max-w-sm">
              A {MAKER} service for managed service providers. Hosted in London; every customer&apos;s data kept apart.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-paper">
                {l.label}
              </Link>
            ))}
            <Link href="/sign-in" className="hover:text-paper">
              Sign in
            </Link>
            <a href={PARTNER_CONTACT_HREF} className="hover:text-paper">
              Contact {MAKER}
            </a>
          </nav>
          <p className="text-xs sm:col-span-2">
            © {new Date().getFullYear()} {MAKER}. {PRODUCT_NAME} is a working name.
          </p>
        </div>
      </footer>
    </div>
  );
}

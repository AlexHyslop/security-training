import Link from "next/link";
import { MAKER, PARTNER_CONTACT_HREF, PRODUCT_NAME } from "@/lib/brand";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded focus-visible:outline-2 focus-visible:outline-signal">
      <Mark />
      <span className="text-[15px] font-semibold tracking-tight">{PRODUCT_NAME}</span>
    </Link>
  );
}

/** An envelope with its flap open: a plain mark until a brand is chosen. */
export function Mark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={`h-7 w-7 ${className}`}>
      <path d="M3 9.5 14 3l11 6.5V24H3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="text-fog" />
      <path d="M3 10l11 7.5L25 10" fill="none" stroke="var(--color-signal)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function PartnerButton({ className = "", label = "Get a free partner licence" }: { className?: string; label?: string }) {
  return (
    <a
      href={PARTNER_CONTACT_HREF}
      className={`chamfer-sm h-10 items-center bg-signal px-4 text-sm font-semibold text-night transition-[filter] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper ${className}`}
    >
      {label}
    </a>
  );
}

export function Closing() {
  return (
    <section className="border-t border-rim">
      <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-5 py-20 sm:px-8 md:flex-row md:items-end md:justify-between lg:py-24">
        <div>
          <h2 className="max-w-2xl text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">
            Add it to what you already sell.
          </h2>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-fog">
            Partners get a free licence for their own team and a trial for their first customers. Talk to {MAKER} to
            set up your account.
          </p>
        </div>
        <PartnerButton className="inline-flex h-11 shrink-0 px-5 text-[15px]" />
      </div>
    </section>
  );
}

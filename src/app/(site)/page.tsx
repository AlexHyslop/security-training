import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Closing, PartnerButton } from "@/components/site/chrome";
import { PhishDemo } from "@/components/site/phish-demo";
import { MAKER } from "@/lib/brand";

export const metadata: Metadata = {
  title: { absolute: "Security awareness and phishing training for MSPs" },
  description:
    "White-label security awareness and phishing training for managed service providers. Your brand, every customer in one console, hosted in the UK.",
};

export default function HomePage() {
  return (
    <main>
      {/* Hero */}
      <section className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 md:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pb-28">
        <div>
          <h1 className="text-[2.6rem] font-light leading-[1.05] tracking-[-0.035em] text-paper sm:text-6xl lg:text-[4.1rem]">
            Teach your customers to spot the email that gets through.
          </h1>
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-fog">
            White-label security awareness training and phishing tests for MSPs. Your brand on every screen and email,
            every customer run from one console.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-4">
            <PartnerButton className="inline-flex h-11 px-5 text-[15px]" label="Get a free partner licence" />
            <Link href="/partners" className="rounded px-1 text-[15px] text-paper underline decoration-rim underline-offset-[6px] hover:decoration-signal focus-visible:outline-2 focus-visible:outline-signal">
              How partnering works
            </Link>
          </div>
          <p className="mt-10 max-w-[34rem] border-l-2 border-signal/60 pl-4 text-[15px] leading-relaxed text-fog">
            From {MAKER}, the white-label email security provider for MSPs. One supplier for your customers&apos;
            email filtering and their staff&apos;s training.
          </p>
        </div>
        <PhishDemo />
      </section>

      {/* What staff get */}
      <section className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl md:grid-cols-2">
          <Feature
            id="training"
            title="Training people finish"
            intro="Short lessons in plain English, a quiz marked on the server, and a certificate at the end. People open them from a personal link: no password to forget."
            points={[
              "A twelve-month programme delivers a new topic each month",
              "Reminders go to whoever hasn't finished",
              "Certificates and a report for every customer, ready for an auditor",
            ]}
          />
          <Feature
            id="phishing"
            title="Phishing tests that count real clicks"
            intro="Realistic practice emails from invented senders. Link scanners and mail filters are told apart from people, so the click rate means something."
            points={[
              "Anyone who clicks is enrolled in a short follow-up lesson",
              "The practice sign-in page stores nothing that is typed into it",
              "A delivery checklist for allowlisting behind your email filter",
            ]}
            last
          />
        </div>
      </section>

      {/* How a customer gets going: a real sequence, so numbered. */}
      <section className="border-t border-rim">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 className="max-w-xl text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">
            A new customer, start to finish, without leaving the console.
          </h2>
          <ol className="mt-12 grid gap-px overflow-hidden bg-rim sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Add the customer", "Name, licence (trial, NFR or paid) and the programme to follow."],
              ["Import their people", "A CSV of names, emails and departments. Checked before anything is saved."],
              ["Let the programme run", "Courses arrive monthly, reminders go out, phishing tests go out on schedule."],
              ["Send the monthly report", "Branded as you, with completion, click rate and who needs a nudge."],
            ].map(([title, text], i) => (
              <li key={title} className="bg-night p-6 pr-8">
                <span className="font-mono text-sm text-signal">{i + 1}</span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-fog">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The console */}
      <section className="border-t border-rim bg-panel/40">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:py-28">
          <div>
            <h2 className="text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">Every customer on one screen.</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-fog">
              See who is behind on training and who is clicking, across every customer. Step into any one of them to
              change something; every step is recorded in the audit log.
            </p>
          </div>
          <ConsolePreview />
        </div>
      </section>

      {/* Selling it */}
      <section className="border-t border-rim">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 className="max-w-xl text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">
            Yours to sell, at your price.
          </h2>
          <dl className="mt-12 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            <Fact term="Your brand">Your logo, colour and sender name on lessons, emails, certificates and reports.</Fact>
            <Fact term="Per user, per month">Billed from a monthly usage statement. Trials for customers, a free licence for your own staff.</Fact>
            <Fact term="Built for tiers">Distributors, MSPs and customers each see only what sits beneath them.</Fact>
            <Fact term="No content to make">A library of courses and practice emails comes with it, kept up to date for you.</Fact>
          </dl>
        </div>
      </section>

      {/* Frameworks */}
      <section className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 md:grid-cols-[1fr_1.3fr] lg:py-24">
          <div>
            <h2 className="text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">
              The evidence auditors ask for.
            </h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-fog">
              Completion records, certificates and phishing results for each customer, exported when the auditor asks.
              Training supports these requirements; it doesn&apos;t meet a whole framework on its own.
            </p>
          </div>
          <dl className="grid gap-px overflow-hidden bg-rim sm:grid-cols-2">
            {[
              ["ISO 27001", "Annex A 6.3: awareness, education and training"],
              ["SOC 2", "CC1.4 and CC2.2: competence and communicating responsibilities"],
              ["NIS2", "Article 20 and 21: training for management and staff"],
              ["UK GDPR", "Article 32: organisational measures to protect personal data"],
            ].map(([name, ref]) => (
              <div key={name} className="bg-night p-6">
                <dt className="text-lg font-semibold">{name}</dt>
                <dd className="mt-1.5 text-[15px] leading-relaxed text-fog">{ref}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Security */}
      <section className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 md:grid-cols-[1fr_1.3fr] lg:py-24">
          <h2 className="text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">
            Built by an email security company, held to the same standard.
          </h2>
          <div>
            <ul className="flex flex-col divide-y divide-rim border-y border-rim">
              {[
                "Hosted in London: the database and the application",
                "Each customer's records walled off inside the database itself, checked on every release",
                "Two-factor sign-in for partner admins; staff never need a password",
                "Nothing typed into a practice sign-in page is ever stored",
              ].map((t) => (
                <li key={t} className="flex gap-4 py-4 text-[15px] leading-relaxed">
                  <Tick />
                  {t}
                </li>
              ))}
            </ul>
            <Link href="/security" className="mt-6 inline-block rounded text-[15px] underline decoration-rim underline-offset-[6px] hover:decoration-signal focus-visible:outline-2 focus-visible:outline-signal">
              How we look after your customers&apos; data
            </Link>
          </div>
        </div>
      </section>

      {/* Questions partners ask */}
      <section className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-20 sm:px-8 md:grid-cols-[1fr_1.6fr] lg:py-24">
          <h2 className="text-3xl font-light leading-tight tracking-[-0.025em] sm:text-[2.6rem]">Questions partners ask</h2>
          <div className="border-t border-rim">
            {[
              ["Will my customers see Spambrella?", "No. Lessons, emails, certificates and reports carry your logo, colour and sender name. Staff see their own company's name."],
              ["Will practice emails get past my customers' email filter?", "Each customer has a delivery checklist of what to allowlist. Visits from link scanners are recorded separately, so they never count as clicks."],
              ["How do staff get their training?", "By email, with a personal link. There is no password; each link expires after 30 days and every reminder carries a fresh one."],
              ["Can I try it before selling it?", "Yes. Partners get a free licence for their own staff, and customers can start on a trial that ends on its own."],
              ["Where is the data kept?", "In London, for both the database and the application. The security page has the detail."],
            ].map(([q, a]) => (
              <details key={q} className="group border-b border-rim">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-medium focus-visible:outline-2 focus-visible:outline-signal [&::-webkit-details-marker]:hidden">
                  {q}
                  <span aria-hidden="true" className="text-xl font-light text-signal transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="max-w-2xl pb-6 text-[15px] leading-relaxed text-fog">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <Closing />
    </main>
  );
}

function Feature({ id, title, intro, points, last = false }: { id: string; title: string; intro: string; points: string[]; last?: boolean }) {
  return (
    <div id={id} className={`scroll-mt-20 px-5 py-16 sm:px-8 lg:px-12 lg:py-20 ${last ? "" : "border-b border-rim md:border-b-0 md:border-r"}`}>
      <h2 className="text-2xl font-light tracking-[-0.02em] sm:text-3xl">{title}</h2>
      <p className="mt-4 max-w-md text-[16px] leading-relaxed text-fog">{intro}</p>
      <ul className="mt-8 flex flex-col gap-3">
        {points.map((p) => (
          <li key={p} className="flex gap-3 text-[15px] leading-relaxed">
            <Tick />
            {p}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="border-t border-signal/60 pt-5">
      <dt className="text-lg font-semibold">{term}</dt>
      <dd className="mt-2 text-[15px] leading-relaxed text-fog">{children}</dd>
    </div>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-[5px] h-4 w-4 shrink-0 text-signal">
      <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A static picture of the Customers page, drawn in HTML. Invented customers. */
function ConsolePreview() {
  const rows = [
    { name: "Harbour Dental", licence: "Paid", users: 42, done: 88, clicks: 4 },
    { name: "Northgate Legal", licence: "Paid", users: 118, done: 71, clicks: 9 },
    { name: "Fieldstone Builders", licence: "Trial", users: 23, done: 35, clicks: 22 },
    { name: "Oakwell Accountants", licence: "NFR", users: 7, done: 100, clicks: 0 },
  ];
  return (
    <div className="chamfer bg-rim p-px" aria-label="Example of the customers screen" role="img">
      <div className="chamfer overflow-x-auto bg-paper text-ink">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="text-sm font-semibold">Customers</span>
          <span className="chamfer-sm bg-[#0a7d62] px-3 py-1 text-xs font-semibold text-white">Add customer</span>
        </div>
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="px-5 py-2.5 font-medium">Customer</th>
              <th className="px-3 py-2.5 font-medium">Licence</th>
              <th className="px-3 py-2.5 text-right font-medium">Users</th>
              <th className="px-3 py-2.5 font-medium">Training done</th>
              <th className="px-5 py-2.5 text-right font-medium">Clicked</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-t border-line">
                <td className="px-5 py-3 font-semibold">{r.name}</td>
                <td className="px-3 py-3">
                  <span className="rounded-full bg-chip px-2 py-0.5 text-xs">{r.licence}</span>
                </td>
                <td className="px-3 py-3 text-right tabular-nums">{r.users}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 rounded-full bg-chip">
                      <div className="h-1.5 rounded-full bg-[#0a7d62]" style={{ width: `${r.done}%` }} />
                    </div>
                    <span className="tabular-nums text-muted">{r.done}%</span>
                  </div>
                </td>
                <td className={`px-5 py-3 text-right tabular-nums ${r.clicks >= 15 ? "font-semibold text-[#c2412d]" : ""}`}>{r.clicks}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

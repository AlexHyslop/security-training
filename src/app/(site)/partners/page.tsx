import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Closing } from "@/components/site/chrome";
import { MAKER } from "@/lib/brand";

export const metadata: Metadata = {
  title: "For partners",
  description: "How MSPs and distributors sell and run white-label security awareness and phishing training.",
};

export default function PartnersPage() {
  return (
    <main>
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-16 sm:px-8 md:pt-24">
        <h1 className="max-w-3xl text-[2.4rem] font-light leading-[1.08] tracking-[-0.035em] sm:text-6xl">
          Run awareness training for every customer as if it were your own product.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-fog">
          Because it is, as far as your customers can tell. {MAKER} runs the platform; you set the brand and the price
          and own the relationship.
        </p>
      </section>

      {/* The tiers, drawn as the nesting they are. */}
      <section className="border-t border-rim">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-3xl font-light tracking-[-0.025em] sm:text-4xl">Everyone sees what sits beneath them.</h2>
            <p className="mt-5 max-w-md text-[17px] leading-relaxed text-fog">
              Distributors see their MSPs. MSPs see their customers. Customers&apos; results never move sideways to
              another customer, and a higher level only steps into a lower one with a visible banner and an audit entry.
            </p>
          </div>
          <div className="flex flex-col gap-0 font-mono text-sm" aria-label="Tenant levels" role="img">
            {[
              [MAKER, "platform and content", 0],
              ["Distributor", "usage per MSP", 1],
              ["Your MSP", "every customer, branding, reports", 2],
              ["Customer", "their people, training and tests", 3],
            ].map(([name, scope, depth]) => (
              <div key={name as string} style={{ marginLeft: `${(depth as number) * 1.5}rem` }} className="border-l border-rim pb-4 pl-4">
                <div className="chamfer-sm bg-panel px-4 py-3">
                  <span className="text-paper">{name}</span>
                  <span className="ml-3 text-fog">{scope}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-rim">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
          <h2 className="max-w-xl text-3xl font-light tracking-[-0.025em] sm:text-4xl">What you control</h2>
          <div className="mt-10 grid gap-x-12 sm:grid-cols-2">
            <Row title="Branding">
              Logo, colour and sender name. Set it once and every customer inherits it, or let a customer have their own.
              Lock it if they shouldn&apos;t change it.
            </Row>
            <Row title="Licences">
              Trial, not-for-resale or paid, per customer. Trials end on their own; you decide when one becomes paid.
            </Row>
            <Row title="Programmes">
              A twelve-month plan of courses and phishing tests. Use the standard one or build your own, and apply it to
              many customers at once.
            </Row>
            <Row title="Reports">
              A branded monthly report for each customer, a roll-up across all of them, and CSV exports.
            </Row>
            <Row title="Your team">
              Invite colleagues, remove them when they leave. Removing someone signs them out at once.
            </Row>
            <Row title="Billing">
              Per user, per month, counted from active users on the first of each month and shown on a usage statement.
            </Row>
          </div>
        </div>
      </section>

      <section className="border-t border-rim bg-panel/40">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-light tracking-[-0.02em] sm:text-3xl">Pricing</h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-fog">
              Partner prices are per user per month, with a free licence for your own staff. Ask {MAKER} for the partner
              price list.
            </p>
          </div>
          <div>
            <h2 className="text-2xl font-light tracking-[-0.02em] sm:text-3xl">On the way</h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-fog">
              Microsoft 365 and Google user sync, a report-phishing button, and your own domain for learner links. Until
              then, people are imported from a CSV.
            </p>
          </div>
        </div>
      </section>

      <Closing />
    </main>
  );
}

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-rim py-6">
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-fog">{children}</p>
    </div>
  );
}

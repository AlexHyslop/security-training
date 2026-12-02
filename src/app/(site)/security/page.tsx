import type { Metadata } from "next";
import { Closing } from "@/components/site/chrome";

export const metadata: Metadata = {
  title: "Security",
  description: "Where customer data is kept, who can see it, and how it is protected.",
};

const sections: { title: string; items: string[] }[] = [
  {
    title: "Where the data lives",
    items: [
      "The database and the application run in London.",
      "We keep names, work email addresses, departments, training results and phishing test results. Nothing else is needed.",
    ],
  },
  {
    title: "Keeping customers apart",
    items: [
      "Every record belongs to one customer, and the database itself refuses to show it to anyone outside that customer's line.",
      "The same rule is also enforced in the application, so a mistake in one layer is caught by the other.",
      "Before every release an automated check tries to read across customers in hundreds of ways. If any attempt succeeds, the release stops.",
    ],
  },
  {
    title: "Signing in",
    items: [
      "Partner admins sign in with a password and an authenticator app. Two-factor is required for distributors and above.",
      "Repeated failed sign-ins are slowed down, and every sign-in is logged.",
      "Staff taking training don't have passwords. Each gets a personal link that expires, and archiving a person cancels it.",
    ],
  },
  {
    title: "Phishing tests",
    items: [
      "Practice emails come from invented senders, never from a real brand or a real person.",
      "The practice sign-in page has no field that is sent anywhere. Nothing typed into it is stored.",
      "Visits from link scanners are recorded separately, so a mail filter checking a link is not counted as a person clicking it.",
      "IP addresses of people who click are not kept.",
    ],
  },
  {
    title: "Accountability",
    items: [
      "Changes made for a customer, and every time a partner steps into a customer's account, go into an audit log.",
      "Secrets are held only in the hosting platform, never in code.",
      "The code is scanned for leaked secrets and for packages with known vulnerabilities.",
    ],
  },
];

export default function SecurityPage() {
  return (
    <main>
      <section className="mx-auto max-w-6xl px-5 pb-12 pt-16 sm:px-8 md:pt-24">
        <h1 className="max-w-3xl text-[2.4rem] font-light leading-[1.08] tracking-[-0.035em] sm:text-6xl">
          You&apos;re trusting us with your customers&apos; staff lists.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-fog">
          Here is what we keep, where it is, and what stops the wrong person seeing it.
        </p>
      </section>

      <section className="border-t border-rim">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          {sections.map((s) => (
            <div key={s.title} className="grid gap-4 border-b border-rim py-10 last:border-b-0 md:grid-cols-[1fr_2fr] md:gap-12">
              <h2 className="text-xl font-semibold">{s.title}</h2>
              <ul className="flex flex-col gap-3">
                {s.items.map((item) => (
                  <li key={item} className="max-w-2xl text-[16px] leading-relaxed text-fog">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-rim bg-panel/40">
        <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
          <p className="max-w-2xl text-[15px] leading-relaxed text-fog">
            An independent penetration test, a data processing agreement and a privacy notice will be in place before
            the first customers&apos; data is loaded.
          </p>
        </div>
      </section>

      <Closing />
    </main>
  );
}

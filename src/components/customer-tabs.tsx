import Link from "next/link";

const tabs = [
  { slug: "", label: "Overview" },
  { slug: "/people", label: "People" },
  { slug: "/training", label: "Training" },
  { slug: "/phishing", label: "Phishing" },
  { slug: "/report", label: "Report" },
];

export function CustomerHeader({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: "" | "/people" | "/training" | "/phishing" | "/report";
}) {
  return (
    <div className="flex flex-col gap-3">
      <Link href="/partner/customers" className="text-sm text-muted hover:underline">
        ← Customers
      </Link>
      <h1 className="text-xl font-bold">{name}</h1>
      <nav className="flex gap-1 border-b border-line">
        {tabs.map((t) => (
          <Link
            key={t.slug}
            href={`/partner/customers/${id}${t.slug}`}
            className={
              t.slug === active
                ? "-mb-px border-b-2 border-accent px-3 py-2 text-sm font-semibold text-accent"
                : "px-3 py-2 text-sm font-medium text-muted hover:text-ink"
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

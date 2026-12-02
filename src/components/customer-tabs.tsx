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
      <h1 className="text-2xl font-light tracking-[-0.02em]">{name}</h1>
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {tabs.map((t) => (
          <Link
            key={t.slug}
            href={`/partner/customers/${id}${t.slug}`}
            className={
              t.slug === active
                ? "-mb-px shrink-0 border-b-2 border-accent px-3 py-2 text-sm font-semibold text-accent"
                : "shrink-0 px-3 py-2 text-sm font-medium text-muted hover:text-ink"
            }
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

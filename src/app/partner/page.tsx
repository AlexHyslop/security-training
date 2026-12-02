import { sampleCustomers } from "@/lib/sample-data";

export default function PartnerHomePage() {
  const totalUsers = sampleCustomers.reduce((sum, c) => sum + c.users, 0);
  const trials = sampleCustomers.filter((c) => c.licence === "trial").length;
  const attention = sampleCustomers.filter(
    (c) => c.completion < 50 || (c.clickRate ?? 0) > 15,
  );

  const tiles = [
    { label: "Customers", value: sampleCustomers.length },
    { label: "Users", value: totalUsers },
    { label: "Trials running", value: trials },
  ];

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Home</h1>
        <p className="text-sm text-muted">Sample data</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {tiles.map((tile) => (
          <div
            key={tile.label}
            className="rounded-xl border border-line bg-surface p-5"
          >
            <div className="text-sm text-muted">{tile.label}</div>
            <div className="mt-1 text-2xl font-bold">{tile.value}</div>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold">Needs attention</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {attention.map((c) => (
            <li key={c.id} className="flex items-center justify-between">
              <span className="font-medium">{c.name}</span>
              <span className="text-muted">
                {c.completion}% complete
                {c.clickRate === null ? "" : `, ${c.clickRate}% clicked`}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

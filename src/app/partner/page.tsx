import { daysUntil, listCustomers } from "@/lib/customers";
import { requireActor } from "@/lib/session";

export default async function PartnerHomePage() {
  const actor = await requireActor();
  const customers = await listCustomers(actor);

  const totalUsers = customers.reduce((sum, c) => sum + c.users, 0);
  const trials = customers.filter((c) => c.licence === "trial");
  const attention = customers
    .map((c) => {
      if (c.licence === "suspended") return { c, reason: "Licence suspended" };
      if (c.licence === "trial" && c.licenceEndsOn) {
        const days = daysUntil(c.licenceEndsOn);
        if (days <= 14) return { c, reason: days >= 0 ? `Trial ends in ${days} days` : "Trial ended" };
      }
      if (!c.licence) return { c, reason: "No licence" };
      if (c.completion !== null && c.completion < 50) return { c, reason: `${c.completion}% of training completed` };
      return null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const tiles = [
    { label: "Customers", value: customers.length },
    { label: "People in training", value: totalUsers },
    { label: "Trials running", value: trials.length },
  ];

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Home</h1>
        <p className="text-sm text-muted">{actor.tenantName}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-xl border border-line bg-surface p-5">
            <div className="text-sm text-muted">{tile.label}</div>
            <div className="mt-1 text-2xl font-bold">{tile.value}</div>
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-line bg-surface p-5">
        <h2 className="text-base font-bold">Needs attention</h2>
        {attention.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing needs attention.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {attention.map(({ c, reason }) => (
              <li key={c.id} className="flex items-center justify-between">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted">{reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

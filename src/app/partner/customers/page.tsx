import { type LicenceState, sampleCustomers } from "@/lib/sample-data";

const licenceLabel: Record<LicenceState, string> = {
  trial: "Trial",
  nfr: "NFR",
  paid: "Paid",
  suspended: "Suspended",
};

export default function CustomersPage() {
  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-xl font-bold">Customers</h1>
        <p className="text-sm text-muted">Sample data</p>
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-5 py-3 font-medium">Customer</th>
              <th className="px-5 py-3 font-medium">Licence</th>
              <th className="px-5 py-3 font-medium">Users</th>
              <th className="px-5 py-3 font-medium">Completion</th>
              <th className="px-5 py-3 font-medium">Click rate</th>
              <th className="px-5 py-3 font-medium">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {sampleCustomers.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3 font-semibold">{c.name}</td>
                <td className="px-5 py-3">
                  <span className="rounded-full bg-chip px-3 py-1 text-xs font-semibold">
                    {licenceLabel[c.licence]}
                  </span>
                </td>
                <td className="px-5 py-3">{c.users}</td>
                <td className="px-5 py-3">{c.completion}%</td>
                <td className="px-5 py-3">
                  {c.clickRate === null ? "—" : `${c.clickRate}%`}
                </td>
                <td className="px-5 py-3 text-muted">{c.lastActivity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

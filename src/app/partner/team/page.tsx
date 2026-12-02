import { inviteAction, removeMemberAction, revokeInvitationAction } from "@/app/partner/actions";
import { ActionForm, fieldClass, labelClass } from "@/components/action-form";
import { invitableTenants, listMembers, listPendingInvitations } from "@/lib/invitations";
import { requireActor } from "@/lib/session";
import { levelLabel } from "@/lib/tenants";

export default async function TeamPage() {
  const actor = await requireActor();
  const [members, pending, targets] = await Promise.all([
    listMembers(actor),
    listPendingInvitations(actor),
    invitableTenants(actor),
  ]);

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-light tracking-[-0.02em]">Team</h1>
        <p className="text-sm text-muted">Admins at {actor.tenantName} and the partners beneath it.</p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Name</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Email</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Organisation</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Role</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium">Two-factor</th>
              <th className="whitespace-nowrap px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={`${m.userId}-${m.tenantId}`} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3 font-semibold">{m.name}</td>
                <td className="px-5 py-3 text-muted">{m.email}</td>
                <td className="px-5 py-3">
                  {m.tenantName} <span className="text-muted">({levelLabel[m.tenantLevel]})</span>
                </td>
                <td className="px-5 py-3 capitalize">{m.role}</td>
                <td className="px-5 py-3">
                  <span
                    className={
                      m.twoFactorEnabled
                        ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800"
                        : "rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900"
                    }
                  >
                    {m.twoFactorEnabled ? "On" : "Off"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  {actor.role === "admin" && m.userId !== actor.userId ? (
                    <ActionForm action={removeMemberAction} submitLabel="Remove" pendingLabel="Removing…" tone="secondary" className="flex flex-col items-end gap-2">
                      <input type="hidden" name="tenantId" value={m.tenantId} />
                      <input type="hidden" name="userId" value={m.userId} />
                    </ActionForm>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pending.length > 0 ? (
        <section className="rounded-xl border border-line bg-surface p-6">
          <h2 className="text-base font-bold">Pending invitations</h2>
          <ul className="mt-3 flex flex-col gap-3 text-sm">
            {pending.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-4">
                <span>
                  <span className="font-medium">{p.email}</span>
                  <span className="text-muted">
                    {" "}
                    · {p.role} at {p.tenantName} · expires {p.expiresAt.toLocaleDateString("en-GB")}
                  </span>
                </span>
                <ActionForm
                  action={revokeInvitationAction}
                  submitLabel="Withdraw"
                  pendingLabel="Withdrawing…"
                  tone="secondary"
                  className="flex items-center gap-2"
                >
                  <input type="hidden" name="invitationId" value={p.id} />
                </ActionForm>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {actor.role === "admin" ? (
        <section className="max-w-xl rounded-xl border border-line bg-surface p-6">
          <h2 className="text-base font-bold">Invite someone</h2>
          <p className="mt-1 text-sm text-muted">
            You get a link to send them. It works once and expires after 7 days.
          </p>
          <div className="mt-4">
            <ActionForm action={inviteAction} submitLabel="Create invitation" pendingLabel="Creating…">
              <label className={labelClass}>
                Email address
                <input name="email" type="email" required maxLength={254} className={fieldClass} />
              </label>
              <label className={labelClass}>
                Organisation
                <select name="tenantId" required className={fieldClass} defaultValue={actor.tenantId}>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({levelLabel[t.level]})
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Role
                <select name="role" required className={fieldClass} defaultValue="admin">
                  <option value="admin">Admin</option>
                  <option value="technician">Technician</option>
                </select>
              </label>
            </ActionForm>
          </div>
        </section>
      ) : null}
    </div>
  );
}

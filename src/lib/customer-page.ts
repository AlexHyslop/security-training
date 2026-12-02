import { notFound } from "next/navigation";
import { requireActor } from "@/lib/session";
import { getCustomer } from "@/lib/tenants";
import { parseId, UserError } from "@/lib/validation";

/** Shared start of every customer sub-page: signed in, valid id, customer beneath the actor. */
export async function loadCustomerPage(params: Promise<{ id: string }>) {
  const actor = await requireActor();
  let id: string;
  try {
    id = parseId((await params).id, "customer");
  } catch (error) {
    if (error instanceof UserError) notFound();
    throw error;
  }
  const customer = await getCustomer(actor, id);
  if (!customer) notFound();
  return { actor, customer };
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { Certificate } from "@/components/certificate";
import { loadCustomerPage } from "@/lib/customer-page";
import { certificateForAdmin } from "@/lib/training";

export default async function AdminCertificatePage({ params }: { params: Promise<{ id: string; enrolmentId: string }> }) {
  const { actor, customer } = await loadCustomerPage(params);
  const { enrolmentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(enrolmentId)) notFound();
  const cert = await certificateForAdmin(actor, customer.id, enrolmentId);
  if (!cert || !cert.completedAt) notFound();

  return (
    <div className="flex flex-col gap-6">
      <Link href={`/partner/customers/${customer.id}/report`} className="text-sm text-muted hover:underline print:hidden">
        ← Report
      </Link>
      <Certificate
        name={cert.name}
        course={cert.course}
        customerName={cert.customerName}
        completedAt={cert.completedAt}
        code={cert.code}
        score={cert.score}
      />
    </div>
  );
}

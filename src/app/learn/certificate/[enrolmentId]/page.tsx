import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Certificate } from "@/components/certificate";
import { LearnerFrame } from "@/components/learner-frame";
import { getLearnerSession, learnerAccent, learnerCertificate } from "@/lib/learner";

export default async function LearnerCertificatePage({ params }: { params: Promise<{ enrolmentId: string }> }) {
  const session = await getLearnerSession();
  if (!session) redirect("/learn/expired");
  const { enrolmentId } = await params;
  const [accent, cert] = await Promise.all([learnerAccent(session), learnerCertificate(session, enrolmentId)]);
  if (!cert) notFound();

  return (
    <LearnerFrame accent={accent} customerName={session.customerName}>
      <Link href="/learn" className="text-sm text-muted hover:underline print:hidden">
        ← Your training
      </Link>
      <div className="mt-6">
        <Certificate {...cert} />
      </div>
      <p className="mt-6 text-center text-sm text-muted print:hidden">Use your browser&apos;s print option to save it as a PDF.</p>
    </LearnerFrame>
  );
}

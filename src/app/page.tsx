import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <h1 className="text-2xl font-bold">Security Training</h1>
      <p className="text-muted">
        Foundation build. Sign-in is not connected yet; the link below opens the
        partner console with sample data.
      </p>
      <Link
        href="/partner"
        className="inline-flex h-10 w-fit items-center rounded-full bg-accent px-5 text-sm font-semibold text-white"
      >
        Open partner console
      </Link>
    </main>
  );
}

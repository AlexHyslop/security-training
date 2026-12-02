export default function ExpiredPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-light tracking-[-0.025em]">This link has expired</h1>
      <p className="text-muted">
        Training links last 30 days and stop working if your organisation&apos;s access changes.
        Ask your IT contact to send you a new one.
      </p>
    </main>
  );
}

/** Twelve-month grid with each course placed in its month. */
export function YearGrid({ items }: { items: { course: string; monthOffset: number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-1 text-xs sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
      {Array.from({ length: 12 }, (_, m) => (
        <div key={m} className="min-h-16 rounded-lg bg-chip p-2">
          <div className="font-semibold text-muted">Month {m + 1}</div>
          {items
            .filter((i) => i.monthOffset === m)
            .map((i) => (
              <div key={i.course} className="mt-1 rounded-md bg-accent px-1.5 py-1 font-medium text-white">
                {i.course}
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

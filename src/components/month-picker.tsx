/** Plain GET form to pick a month; the server validates the value. */
export function MonthPicker({ month, action }: { month: string; action: string }) {
  return (
    <form method="get" action={action} className="flex items-center gap-2 print:hidden">
      <input type="month" name="month" defaultValue={month} className="h-10 rounded-lg border border-line bg-surface px-3 text-sm" />
      <button type="submit" className="h-10 rounded-full border border-line px-4 text-sm font-semibold hover:bg-chip">
        Show
      </button>
    </form>
  );
}

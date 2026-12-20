import Link from "@/components/localized-link";

export function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return <div className="rounded-2xl border border-ink/10 bg-white p-4"><p className="text-xs text-ink/50">{label}</p><p className="mt-1 font-display text-2xl font-bold">{value}</p>{note && <p className="mt-1 text-xs text-ink/45">{note}</p>}</div>;
}

export function Panel({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return <section className="mt-6 rounded-3xl border border-ink/10 bg-white p-5"><h2 className="text-lg font-bold">{title}</h2>{note && <p className="mt-1 text-xs leading-5 text-ink/50">{note}</p>}<div className="mt-4">{children}</div></section>;
}

export function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-ink/50">{empty}</p>;
  return <div className="overflow-x-auto"><table className="w-full min-w-max text-left text-sm"><thead><tr className="border-b border-ink/10 text-xs text-ink/50">{head.map((cell) => <th key={cell} className="py-2 pr-4 font-semibold">{cell}</th>)}</tr></thead><tbody>{rows.map((row, index) => <tr key={index} className="border-b border-ink/5 last:border-0">{row.map((cell, column) => <td key={column} className="py-2 pr-4 align-top">{cell}</td>)}</tr>)}</tbody></table></div>;
}

export function RangeSwitch({ path, current, zh }: { path: string; current: string; zh: boolean }) {
  const options = [["today", zh ? "今天" : "Today"], ["7d", zh ? "近 7 天" : "7 days"], ["30d", zh ? "近 30 天" : "30 days"]] as const;
  return <div className="flex gap-2">{options.map(([value, label]) => <Link key={value} href={`${path}?range=${value}`} aria-current={current === value ? "true" : undefined} className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${current === value ? "border-ink bg-ink text-white" : "border-ink/15 text-ink/60 hover:border-ink"}`}>{label}</Link>)}</div>;
}

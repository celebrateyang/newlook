"use client";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { formatRegionCodes } from "../../shared/regions/format-address";

type Entry = { version: { _id: string; profileId: string; name: string; salon: { name: string; address: string; region: { provinceCode: string; cityCode: string; districtCode: string } }; services: string[]; specialties: string[]; introduction: string; portfolio: { id: string; kind: "real" | "ai" }[] }; profileVersion: number | null };
type Page = { page: Entry[]; isDone: boolean; continueCursor: string };
export function MarketplaceReview({ zh }: { zh: boolean }) {
  const [page, setPage] = useState<Page | null>(null), [error, setError] = useState(""), [reasons, setReasons] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [view, setView] = useState<"pending" | "approved">("pending");
  const tr = (chinese: string, english: string) => zh ? chinese : english;
  const load = useCallback(async (cursor?: string) => {
    const response = await fetch(`/api/marketplace/admin?view=${view}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" });
    if (!response.ok) throw new Error("LOAD");
    setPage(await response.json() as Page);
  }, [view]);
  useEffect(() => { void Promise.resolve().then(() => load()).catch(() => setError("LOAD")); }, [load]);
  async function review(entry: Entry, decision: "approved" | "rejected" | "suspend") {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/marketplace/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: decision === "suspend" ? "suspend" : "review", profileId: entry.version.profileId, versionId: entry.version._id, expectedVersion: entry.profileVersion, decision, reason: reasons[entry.version._id] ?? "", idempotencyKey: crypto.randomUUID() }) });
      if (!response.ok) throw new Error("REVIEW");
      await load();
    } catch { setError("REVIEW"); } finally { setBusy(false); }
  }
  return <div className="space-y-5"><div className="flex gap-4"><button className="underline" onClick={() => setView("pending")}>{tr("待审核", "Pending")}</button><button className="underline" onClick={() => setView("approved")}>{tr("已审核", "Approved")}</button></div>{error && <p role="alert">{tr("无法读取或处理审核，请确认权限、填写原因并重试。", "Unable to load or review. Check your access and enter a reason, then retry.")}</p>}{!page && !error && <p role="status">{tr("正在加载…", "Loading…")}</p>}{page?.page.map(entry => <article className="space-y-3 rounded-xl border p-5" key={entry.version._id}><h2 className="font-bold">{entry.version.name}</h2><p className="break-words"><span className="block">{entry.version.salon.name}</span><span className="block">{formatRegionCodes(entry.version.salon.region) || tr("地区信息不可用", "Region unavailable")} · {entry.version.salon.address}</span></p><p>{entry.version.services.join(", ")} · {entry.version.specialties.join(", ")}</p><p>{entry.version.introduction}</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{entry.version.portfolio?.map(asset => <figure key={asset.id}><Image unoptimized width={256} height={128} src={`/api/marketplace/portfolio/${asset.id}/image`} alt={asset.kind === "real" ? tr("真人作品", "Real work") : tr("AI 示意", "AI illustration")} className="h-32 w-full object-cover" /><figcaption>{asset.kind === "real" ? tr("真人作品", "Real work") : tr("AI 示意", "AI illustration")}</figcaption></figure>)}</div><label className="block">{tr("处理原因", "Reason")}<input className="block w-full rounded border p-2" maxLength={200} value={reasons[entry.version._id] ?? ""} onChange={e => setReasons({ ...reasons, [entry.version._id]: e.target.value })} /></label><div className="flex gap-3">{view === "pending" ? <><button disabled={busy || !reasons[entry.version._id]?.trim()} onClick={() => void review(entry, "approved")} className="rounded bg-ink px-4 py-2 text-white disabled:opacity-40">{tr("通过", "Approve")}</button><button disabled={busy || !reasons[entry.version._id]?.trim()} onClick={() => void review(entry, "rejected")} className="rounded border px-4 py-2 disabled:opacity-40">{tr("拒绝", "Reject")}</button></> : <button disabled={busy || !reasons[entry.version._id]?.trim()} onClick={() => void review(entry, "suspend")} className="rounded border px-4 py-2 disabled:opacity-40">{tr("暂停接单", "Suspend")}</button>}</div></article>)}{page?.isDone && !page.page.length && <p>{tr("没有资料。", "No profiles.")}</p>}{page && !page.isDone && <button onClick={() => void load(page.continueCursor).catch(() => setError("LOAD"))} className="underline">{tr("下一页", "Next page")}</button>}</div>;
}

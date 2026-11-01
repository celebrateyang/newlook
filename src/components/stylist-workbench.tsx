"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "@/components/localized-link";
import { formatRegionCodes } from "../../shared/regions/format-address";
import { PrivateImage } from "./request-media";

type RequestItem = { _id: string; title: string; description: string; currentLength: string; unacceptableChanges: string; region: { provinceCode: string; cityCode: string; districtCode: string }; services: string[]; availability: { start: number; end: number }[]; version: number; media: { id: string; purpose: "target" | "current"; status: string | null }[] };
type Offer = { requestId: string; version: number; status: string };
type Data = { mode: boolean; productionReady?: boolean; photoTest?: boolean; eligible: boolean; requests: RequestItem[]; offers: Offer[]; cursor?: string; isDone?: boolean };
const serviceNames: Record<string, [string, string]> = { cut: ["剪发", "Cut"], perm: ["烫发", "Perm"], color: ["染发", "Color"], consultation: ["咨询", "Consultation"] };
function beijing(value: number) { return new Date(value + 8 * 3600_000).toISOString().slice(0, 16); }
function displayTime(value: number) { return new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short" }).format(value); }

export function WorkbenchMedia({ items, zh, refresh }: { items: RequestItem["media"]; zh: boolean; refresh: () => Promise<void> }) {
  const [error, setError] = useState(false), [busy, setBusy] = useState(false);
  async function request(id: string) {
    setBusy(true); setError(false);
    try {
      const response = await fetch("/api/marketplace/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "request", mediaId: id, idempotencyKey: crypto.randomUUID() }) });
      if (!response.ok) throw new Error();
      await refresh();
    } catch { setError(true); } finally { setBusy(false); }
  }
  if (!items.length) return null;
  return <section className="mt-3 space-y-2"><h3 className="font-bold">{zh ? "需求图片" : "Request images"}</h3>{items.map(item => <div key={item.id}>{item.purpose === "target" ? <><span>{zh ? "目标图：" : "Target: "}</span><PrivateImage id={item.id} zh={zh} /></> : <><span>{zh ? "现状照片：" : "Current photo: "}</span>{item.status === "granted" ? <PrivateImage id={item.id} zh={zh} /> : item.status === "requested" ? (zh ? "等待顾客授权" : "Awaiting permission") : item.status === "revoked" ? (zh ? "顾客未授权或已撤销" : "Permission denied or revoked") : <button type="button" disabled={busy} className="underline" onClick={() => void request(item.id)}>{zh ? "申请查看" : "Request access"}</button>}</>}</div>)}{error && <p role="alert">{zh ? "申请未完成，请刷新后重试。" : "Could not request access; refresh and retry."}</p>}</section>;
}

function OfferForm({ item, current, zh, productionReady, refresh }: { item: RequestItem; current?: Offer; zh: boolean; productionReady: boolean; refresh: () => Promise<void> }) {
  const tr = (cn: string, en: string) => zh ? cn : en;
  const [description, setDescription] = useState(""), [feasibility, setFeasibility] = useState(""), [adjustments, setAdjustments] = useState(""), [included, setIncluded] = useState(""), [excluded, setExcluded] = useState(""), [start, setStart] = useState(item.availability[0] ? beijing(Math.ceil(item.availability[0].start / 60_000) * 60_000) : ""), [duration, setDuration] = useState("60"), [minPrice, setMinPrice] = useState(""), [maxPrice, setMaxPrice] = useState(""), [phone, setPhone] = useState(""), [wechat, setWechat] = useState(""), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const field = "mt-1 block w-full rounded-xl border border-ink/20 px-3 py-2";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    const exactStart = Date.parse(`${start}:00+08:00`);
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(minPrice) || !/^\d{1,8}(\.\d{1,2})?$/.test(maxPrice) || Number(maxPrice) < Number(minPrice) || !Number.isFinite(exactStart)) { setMessage("INVALID"); return; }
    const minFen = Math.round(Number(minPrice) * 100), maxFen = Math.round(Number(maxPrice) * 100);
    setBusy(true);
    try {
      const payload = { requestId: item._id, expectedRequestVersion: item.version, expectedOfferVersion: current?.version ?? 0, consent, contact: { ...(phone.trim() ? { phone: phone.trim() } : {}), ...(wechat.trim() ? { wechat: wechat.trim() } : {}) }, plan: { description, feasibility, adjustments, included, excluded, start: exactStart, durationMinutes: Number(duration), price: { type: minFen === maxFen ? "fixed" : "range", minFen, maxFen } } };
      const fingerprint = JSON.stringify(payload);
      if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/marketplace/workbench", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: operation.current.key }) });
      if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error); }
      await refresh(); setMessage("SAVED");
    } catch (error) { setMessage(error instanceof Error ? error.message : "ERROR"); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-5 space-y-3 border-t pt-4"><h4 className="font-bold">{current ? tr("更新我的方案", "Update my offer") : tr("提交承接方案", "Submit an offer")}</h4>
    <label className="block">{tr("服务方案（至少 20 字）", "Service plan (at least 20 characters)")}<textarea required minLength={20} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} className={field} /></label>
    {[{ label: tr("可实现性判断", "Feasibility"), value: feasibility, set: setFeasibility }, { label: tr("建议调整", "Suggested adjustments"), value: adjustments, set: setAdjustments }, { label: tr("包含项目", "Included"), value: included, set: setIncluded }, { label: tr("不包含项目", "Excluded"), value: excluded, set: setExcluded }].map(({ label, value, set }) => <label className="block" key={label}>{label}<input required maxLength={500} value={value} onChange={e => set(e.target.value)} className={field} /></label>)}
    <div className="grid gap-3 sm:grid-cols-2"><label>{tr("到店时间（北京时间）", "Appointment (Beijing time)")}<input required type="datetime-local" value={start} onChange={e => setStart(e.target.value)} className={field} /></label><label>{tr("预计时长（分钟，15–360）", "Duration (minutes, 15–360)")}<input required type="number" min={15} max={360} value={duration} onChange={e => setDuration(e.target.value)} className={field} /></label><label>{tr("报价下限（元）", "Minimum price (CNY)")}<input required inputMode="decimal" value={minPrice} onChange={e => setMinPrice(e.target.value)} className={field} /></label><label>{tr("报价上限（元）", "Maximum price (CNY)")}<input required inputMode="decimal" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} className={field} /></label></div>
    <p className="text-sm">{productionReady ? tr("联系方式只在顾客确认成单且双方同意后交换；平台不收款，服务费由双方线下结算。", "Contacts are exchanged after mutual agreement; the platform does not collect payment. Service fees are settled offline.") : tr("仅限虚构测试数据。联系方式只在顾客确认成单且双方同意后交换；平台不收款。", "Use fictional test data only. Contacts are exchanged after mutual agreement; the platform does not collect payment.")}</p>
    <div className="grid gap-3 sm:grid-cols-2"><label>{tr(productionReady ? "手机号（或填写微信）" : "测试手机号（或填写微信）", productionReady ? "Phone (or WeChat)" : "Test phone (or WeChat)")}<input value={phone} onChange={e => setPhone(e.target.value)} className={field} /></label><label>{tr(productionReady ? "微信（或填写手机号）" : "测试微信（或填写手机号）", productionReady ? "WeChat (or phone)" : "Test WeChat (or phone)")}<input value={wechat} onChange={e => setWechat(e.target.value)} className={field} /></label></div>
    <label className="flex gap-2"><input required type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />{tr("我愿意按此方案承接，并同意顾客确认后交换所填联系方式。", "I agree to this offer and to sharing these contacts if accepted.")}</label>
    {message && <p role={message === "SAVED" ? "status" : "alert"}>{message === "SAVED" ? tr("方案已提交。", "Offer submitted.") : tr("提交失败，请核对时间、报价及联系方式后重试。", "Could not submit. Check the time, price and contact details and retry.")}</p>}
    <button disabled={busy} className="rounded-full bg-ink px-5 py-2 text-white disabled:opacity-40">{tr("提交方案", "Submit offer")}</button>
  </form>;
}

export function StylistWorkbench({ zh, signedIn }: { zh: boolean; signedIn: boolean }) {
  const tr = (cn: string, en: string) => zh ? cn : en;
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(false);
  const load = useCallback(async (cursor?: string) => { const r = await fetch(`/api/marketplace/workbench${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, { cache: "no-store" }); if (!r.ok) throw new Error(); const next = await r.json() as Data; setData(old => cursor && old ? { ...next, requests: [...old.requests, ...next.requests], offers: [...old.offers, ...next.offers] } : next); }, []);
  useEffect(() => { if (signedIn) void Promise.resolve().then(() => load()).catch(() => setError(true)); }, [signedIn, load]);
  if (!signedIn) return <p>{tr("请先登录。", "Please sign in.")} <Link href="/sign-in" className="underline">{tr("登录", "Sign in")}</Link></p>;
  if (error) return <p role="alert">{tr("无法加载工作台，请刷新重试。", "Could not load the workbench. Refresh and retry.")}</p>;
  if (!data) return <p role="status">{tr("正在加载…", "Loading…")}</p>;
  if (!data.mode) return <p>{tr("接单功能尚未开放。", "Order acceptance is not open.")}</p>;
  if (!data.eligible) return <p>{data.productionReady ? tr("请确认接单资料已审核、门店所在城市已开放，并在资料页开启接单。", "Your profile must be approved, its city open, and acceptance enabled.") : tr("此测试仅开放上海。请确认接单资料已审核、门店在上海，并在资料页开启接单。", "This test is limited to Shanghai. Your profile must be approved, based in Shanghai and set to accept orders.")} <Link href="/stylist/profile" className="underline">{tr("查看资料", "View profile")}</Link></p>;
  return <div className="space-y-5"><p className="rounded-xl bg-clay p-4">{data.productionReady ? tr("时间为北京时间；理发师每单预留 15 分钟整理时间。平台不收款，服务费用由双方线下结算。", "Times use Beijing time; a 15-minute stylist buffer applies. Service fees are settled offline.") : data.photoTest ? tr("开发环境图片测试：仅使用虚构测试图片和资料，不产生真实预约或付款。时间为北京时间；每单预留 15 分钟整理时间。", "Development photo test: use fictional test images and data only; no real appointments or payments. Times use Beijing time; a 15-minute buffer applies.") : tr("开发环境纯文字测试：只使用虚构资料，不提供照片，也不产生真实预约或付款。时间为北京时间；理发师每单预留 15 分钟整理时间。", "Development text-only test: use fictional data; no photos, real appointments or payments. Times use Beijing time; a 15-minute stylist buffer applies.")}</p><div className="flex gap-4"><button className="underline" onClick={() => void load().catch(() => setError(true))}>{tr("刷新需求", "Refresh requests")}</button><Link className="underline" href="/notifications">{tr("站内通知", "Notifications")}</Link><Link className="underline" href="/bookings">{data.productionReady ? tr("我的订单", "My bookings") : tr("我的测试订单", "My test bookings")}</Link></div>{data.requests.length === 0 && <p>{tr("目前没有可接需求。", "There are no available requests.")}</p>}{data.requests.map(item => <article key={item._id} className="rounded-2xl border border-ink/15 bg-white p-5"><h2 className="text-lg font-bold">{item.title}</h2><p className="mt-2">{formatRegionCodes(item.region)} · {item.services.map(service => serviceNames[service]?.[zh ? 0 : 1] ?? service).join(", ")}</p><p className="mt-2">{item.description}</p><p>{tr("当前长度：", "Current length: ")}{item.currentLength} · {tr("不能接受：", "Avoid: ")}{item.unacceptableChanges}</p><p>{tr("方便到店：", "Available: ")}{item.availability.map(window => `${displayTime(window.start)} – ${displayTime(window.end)}`).join("; ")}</p><WorkbenchMedia items={item.media} zh={zh} refresh={() => load()} /><OfferForm item={item} current={data.offers.find(offer => offer.requestId === item._id)} zh={zh} productionReady={!!data.productionReady} refresh={() => load()} /></article>)}{!data.isDone && data.cursor && <button className="underline" onClick={() => void load(data.cursor).catch(() => setError(true))}>{tr("加载更多", "Load more")}</button>}</div>;
}

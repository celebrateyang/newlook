"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "@/components/localized-link";
import { citiesForProvince, provinces } from "../../shared/regions";
import { formatRegionCodes } from "../../shared/regions/format-address";
import { RequestOffers } from "./request-offers";
import { RequestMedia } from "./request-media";
import { requestInputSchema, validAvailability } from "../../shared/marketplace/request";

type Service = "cut" | "perm" | "color" | "consultation";
type Request = { _id: string; title: string; description: string; currentLength: string; unacceptableChanges: string; region: { provinceCode: string; cityCode: string; districtCode: string }; services: Service[]; availability: { start: number; end: number }[]; adjacentAllowed: boolean; status: string; version: number; bookingId?: string; mediaCount: number; targetMediaCount: number; publishAllowed: boolean };
const serviceNames: Record<Service, [string, string]> = { cut: ["剪发", "Cut"], perm: ["烫发", "Perm"], color: ["染发", "Color"], consultation: ["咨询", "Consultation"] };
const initial = { title: "", description: "", currentLength: "", unacceptableChanges: "", provinceCode: "", cityCode: "", districtCode: "", start: "", end: "", adjacentAllowed: false };
function toBeijing(value: number) { return new Date(value + 8 * 3600_000).toISOString().slice(0, 16); }
export function HairRequests({ zh, signedIn }: { zh: boolean; signedIn: boolean }) {
  const [form, setForm] = useState(initial), [services, setServices] = useState<Service[]>([]), [items, setItems] = useState<Request[]>([]), [editing, setEditing] = useState<Request | null>(null), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false), [cursor, setCursor] = useState<string | null>(null), [done, setDone] = useState(true), [testMode, setTestMode] = useState(false), [photoTest, setPhotoTest] = useState(false), [productionReady, setProductionReady] = useState(false), [targetConsented, setTargetConsented] = useState<string[]>([]), [consented, setConsented] = useState<string[]>([]), [loaded, setLoaded] = useState(false);
  const [imageDraftId, setImageDraftId] = useState<string | null>(null);
  const lastScrolledDraft = useRef<string | null>(null);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const tr = (cn: string, en: string) => zh ? cn : en;
  const load = useCallback(async (next?: string) => {
    const response = await fetch(`/api/marketplace/requests${next ? `?cursor=${encodeURIComponent(next)}` : ""}`, { cache: "no-store" });
    if (!response.ok) throw new Error("LOAD");
    const data = await response.json() as { page: Request[]; continueCursor: string; isDone: boolean; testMode: boolean; photoTest: boolean; productionReady: boolean };
    setItems(current => next ? [...current, ...data.page] : data.page); setCursor(data.continueCursor); setDone(data.isDone); setTestMode(data.testMode); setPhotoTest(data.photoTest); setProductionReady(data.productionReady); setLoaded(true);
  }, []);
  useEffect(() => { if (signedIn) void Promise.resolve().then(() => load()).catch(() => setError("LOAD")); }, [signedIn, load]);
  async function execute(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setMessage("");
    try {
      const fingerprint = JSON.stringify(payload);
      if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/marketplace/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: operation.current.key }) });
      if (!response.ok) { const result = await response.json() as { error: string }; throw new Error(result.error); }
      const result = await response.json() as { requestId?: string };
      await load(); operation.current = null; setMessage(payload.action === "save" ? "DRAFT_SAVED" : "SAVED"); return result;
    } catch (e) { setError(e instanceof Error ? e.message : "ERROR"); return false; }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = Date.parse(`${form.start}:00+08:00`), end = Date.parse(`${form.end}:00+08:00`);
    const data = { title: form.title, description: form.description, currentLength: form.currentLength, unacceptableChanges: form.unacceptableChanges, region: { provinceCode: form.provinceCode, cityCode: form.cityCode, districtCode: form.districtCode }, services, availability: [{ start, end }], adjacentAllowed: form.adjacentAllowed };
    if (!Number.isFinite(start) || !Number.isFinite(end) || !validAvailability([{ start, end }], Date.now())) { setError("INVALID_TIME"); return; }
    const validation = requestInputSchema.safeParse(data);
    if (!validation.success) {
      const issue = validation.error.issues[0];
      setError(issue.message === "CONTACT_IN_TEXT" ? "CONTACT_IN_TEXT" : `FIELD_${String(issue.path[0])}`);
      return;
    }
    const success = await execute({ action: "save", requestId: editing?._id, expectedVersion: editing?.version ?? 0, data });
    if (success) { setImageDraftId(success.requestId ?? editing?._id ?? null); setForm(initial); setServices([]); setEditing(null); }
  }
  useEffect(() => { if (imageDraftId && lastScrolledDraft.current !== imageDraftId && items.some(item => item._id === imageDraftId)) { lastScrolledDraft.current = imageDraftId; document.getElementById(`request-${imageDraftId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, [imageDraftId, items]);
  function edit(item: Request) { lastScrolledDraft.current = null; setImageDraftId(null); setEditing(item); setServices(item.services); setForm({ title: item.title, description: item.description, currentLength: item.currentLength, unacceptableChanges: item.unacceptableChanges, ...item.region, start: toBeijing(item.availability[0].start), end: toBeijing(item.availability[0].end), adjacentAllowed: item.adjacentAllowed }); }
  if (!signedIn) return <p>{tr("请登录以管理需求。", "Sign in to manage requests.")} <Link className="underline" href="/sign-in">{tr("登录", "Sign in")}</Link></p>;
  if (!loaded && !error) return <p role="status">{tr("正在加载需求…", "Loading requests…")}</p>;
  if (!loaded) return <p role="alert">{tr("无法加载需求，请刷新页面后重试。", "Could not load requests. Refresh and retry.")}</p>;
  const cities = citiesForProvince(form.provinceCode), districts = cities.find(item => item.code === form.cityCode)?.children ?? [];
  const field = "mt-1 block w-full rounded-xl border border-ink/20 px-3 py-2";
  const errors: Record<string, string> = {
    INVALID_TIME: tr("请选择未来的开始时间，结束时间须晚于开始时间且不超过未来 30 天（北京时间）。", "Choose a future start; the end must be later and within the next 30 days (Beijing time)."),
    FIELD_title: tr("标题去掉首尾空格后需为 5–60 字。", "The title must be 5–60 characters after trimming spaces."),
    FIELD_description: tr("需求说明去掉首尾空格后需为 20–1000 字。", "The description must be 20–1000 characters after trimming spaces."),
    FIELD_services: tr("请至少选择一项服务。", "Select at least one service."),
    FIELD_region: tr("请选择有效的省、市、区县。", "Select a valid province, city and district."),
    FIELD_currentLength: tr("请填写当前大致长度。", "Enter your approximate current hair length."),
    FIELD_unacceptableChanges: tr("请填写不能接受的变化。", "Enter the changes you will not accept."),
    IMAGES_NOT_AVAILABLE: tr("图片测试尚未开放，请移除图片后发布文字需求。", "Image testing is not open; remove attachments to publish a text request."),
    INVALID_MEDIA: tr("图片已不可用，请移除后重新选择。", "An image is unavailable. Remove it and select another."),
    TARGET_CONSENT_REQUIRED: tr("请先同意向符合条件的理发师展示目标图。", "Agree to show target images to eligible stylists first."),
    CONTACT_IN_TEXT: tr("需求文字中不能包含手机号或邮箱，请删除后重试。", "Remove phone numbers or email addresses from the request."),
    MARKETPLACE_CLOSED: tr("该地区尚未开放发布。", "Publishing is not open in this area."),
    UNAUTHENTICATED: tr("登录已失效，请重新登录。", "Your session has expired. Please sign in again."),
    VERSION_CONFLICT: tr("需求已发生变化，请刷新后重试。", "The request has changed. Refresh and retry."),
    UNAVAILABLE: tr("服务暂时不可用，请稍后重试；若反复出现，请检查本地服务连接。", "The service is temporarily unavailable. Retry, and check the local service connection if it persists."),
  };
  return <div className="space-y-8">
    <p className="rounded-xl bg-clay p-4">{productionReady ? tr("可在已开放地区发布需求。请不要在需求文字中填写联系方式或住址。", "Requests can be published in open service areas. Do not include contacts or a home address.") : testMode ? photoTest ? tr("上海图片测试：仅使用虚构测试图片和资料，不产生真实预约或付款。不要在需求文字中填写联系方式或住址。", "Shanghai photo test: use fictional test images and data only; no real appointments or payments. Do not include contacts or a home address.") : tr("上海纯文字测试：只使用虚构资料，不上传照片，不产生真实预约或付款。不要在需求文字中填写联系方式或住址。", "Shanghai text-only test: use fictional details; no photos, real appointments or payments. Do not include contacts or a home address.") : tr("目前只能保存文字草稿，发布尚未开放。不要在需求文字中填写电话、微信、邮箱或住址；不会自动附加自拍。", "For now you can save text drafts; publishing is not open. Do not include phone, WeChat, email or home address. Selfies are never attached automatically.")}</p>
    {error && <p role="alert" className="text-red-700">{errors[error] ?? tr("无法完成操作，请检查内容和时间，或刷新后重试。", "Could not complete the action. Check the fields and times, or refresh and retry.")}</p>}
    {message && <p role="status">{message === "DRAFT_SAVED" ? tr("草稿已保存。请在下方选择现状照片和 AI 发型图，再确认授权并发布。", "Draft saved. Choose your current photos and AI hairstyle images below, then confirm permissions and publish.") : tr("操作已完成。", "Done.")}</p>}
    <form onSubmit={save} className="space-y-4"><h2 className="text-xl font-bold">{editing ? tr("编辑草稿", "Edit draft") : tr("新建需求", "New request")}</h2>
      <p className="rounded-xl bg-clay p-4">{tr("填写需求后点击“保存并选择图片”，可从已有照片和 AI 发型图中选择。现状照片默认私有，需逐位理发师授权。", "After completing the form, select Save and choose images to attach existing photos and AI hairstyles. Current photos remain private until individually authorized.")}</p>
      <label className="block">{tr("标题（5–60 字）", "Title (5–60 characters)")}<input required minLength={5} maxLength={60} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className={field} /></label>
      <div className="grid gap-3 sm:grid-cols-3"><label>{tr("省份", "Province")}<select required className={field} value={form.provinceCode} onChange={e => setForm({ ...form, provinceCode: e.target.value, cityCode: "", districtCode: "" })}><option value="">—</option>{provinces.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label>{tr("城市", "City")}<select required className={field} value={form.cityCode} onChange={e => setForm({ ...form, cityCode: e.target.value, districtCode: "" })}><option value="">—</option>{cities.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label><label>{tr("区县", "District")}<select required className={field} value={form.districtCode} onChange={e => setForm({ ...form, districtCode: e.target.value })}><option value="">—</option>{districts.map(p => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label></div>
      <fieldset><legend>{tr("服务项目", "Services")}</legend>{(["cut", "perm", "color", "consultation"] as const).map((value, i) => <label key={value} className="mr-4 inline-flex gap-2"><input type="checkbox" checked={services.includes(value)} onChange={e => setServices(e.target.checked ? [...services, value] : services.filter(s => s !== value))} />{zh ? ["剪发", "烫发", "染发", "咨询"][i] : ["Cut", "Perm", "Color", "Consultation"][i]}</label>)}</fieldset>
      <label className="block">{tr("需求说明（20–1000 字）", "Description (20–1000 characters)")}<textarea required minLength={20} maxLength={1000} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className={field} /></label>
      <label className="block">{tr("当前大致长度", "Current approximate length")}<input required maxLength={80} value={form.currentLength} onChange={e => setForm({ ...form, currentLength: e.target.value })} className={field} /></label><label className="block">{tr("不能接受的变化", "Changes you will not accept")}<input required maxLength={300} value={form.unacceptableChanges} onChange={e => setForm({ ...form, unacceptableChanges: e.target.value })} className={field} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label>{tr("方便到店开始时间（北京时间）", "Available from (Beijing time)")}<input required type="datetime-local" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} className={field} /></label><label>{tr("结束时间（北京时间）", "Available until (Beijing time)")}<input required type="datetime-local" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} className={field} /></label></div>
      <label className="flex gap-2"><input type="checkbox" checked={form.adjacentAllowed} onChange={e => setForm({ ...form, adjacentAllowed: e.target.checked })} />{tr("接受相邻区县", "Accept adjacent districts")}</label><div className="flex gap-3"><button disabled={busy} className="rounded-full bg-ink px-5 py-3 text-white disabled:opacity-40">{tr("保存并选择图片", "Save and choose images")}</button>{editing && <button type="button" onClick={() => { setEditing(null); setForm(initial); setServices([]); }} className="underline">{tr("取消编辑", "Cancel edit")}</button>}</div>
    </form>
    <section><h2 className="mb-4 text-xl font-bold">{tr("我的需求", "My requests")}</h2><div className="space-y-4">{items.map(item => <article id={`request-${item._id}`} className="scroll-mt-6 space-y-3 rounded-xl border p-4" key={item._id}><h3 className="font-bold">{item.title}</h3><p>{formatRegionCodes(item.region)} · {item.services.map(service => serviceNames[service]?.[zh ? 0 : 1] ?? service).join(", ")}</p><p>{item.description}</p><p>{tr("当前长度：", "Current length: ")}{item.currentLength} · {tr("不能接受：", "Avoid: ")}{item.unacceptableChanges}</p><p>{tr("方便到店（北京时间）：", "Available (Beijing time): ")}{item.availability.map(window => `${toBeijing(window.start).replace("T", " ")} – ${toBeijing(window.end).replace("T", " ")}`).join("; ")}</p><p>{item.status === "draft" ? tr("草稿", "Draft") : item.status === "open" ? tr("招募中", "Open") : item.status === "matched" ? tr("已成单", "Matched") : item.status === "expired" ? tr("已过期", "Expired") : item.status === "closed" ? tr("已关闭", "Closed") : item.status}</p><RequestMedia key={`${item._id}:${imageDraftId === item._id}`} autoOpen={imageDraftId === item._id} requestId={item._id} version={item.version} status={item.status} photoTest={photoTest} productionReady={productionReady} zh={zh} refresh={() => load()} />{item.status === "draft" && <div className="flex flex-wrap gap-4"><button className="underline" onClick={() => edit(item)}>{tr("编辑", "Edit")}</button><button className="underline" disabled={busy} onClick={() => void execute({ action: "delete", requestId: item._id, expectedVersion: item.version })}>{tr("删除草稿", "Delete draft")}</button></div>}{item.publishAllowed && item.status === "draft" && <>{(photoTest || productionReady) && item.targetMediaCount > 0 && <label className="flex gap-2"><input type="checkbox" checked={targetConsented.includes(`${item._id}:${item.version}`)} onChange={e => setTargetConsented(current => e.target.checked ? [...current, `${item._id}:${item.version}`] : current.filter(id => id !== `${item._id}:${item.version}`))} />{productionReady ? tr("我同意将所选目标图展示给该地区已审核、开启接单且未被屏蔽的理发师。现状照片仍需逐人授权。", "I agree to show selected target images to eligible stylists in this area. Current photos still require individual permission.") : tr("我同意将所选目标图展示给上海地区已审核、开启接单且未被屏蔽的理发师。现状照片仍需逐人授权。", "I agree to show the selected target images to eligible reviewed stylists in Shanghai. Current photos still require individual permission.")}</label>}<label className="flex gap-2"><input type="checkbox" checked={consented.includes(item._id)} onChange={e => setConsented(current => e.target.checked ? [...current, item._id] : current.filter(id => id !== item._id))} />{productionReady ? tr("我同意将以上文字展示给该地区已审核并开启接单的理发师。", "I agree to show this text to eligible stylists in this area.") : tr("我同意将以上文字展示给上海地区已审核并开启接单的理发师。", "I agree to show this text to eligible reviewed stylists in Shanghai.")}</label><button disabled={busy || !consented.includes(item._id) || (item.mediaCount > 0 && !photoTest && !productionReady) || (item.targetMediaCount > 0 && !targetConsented.includes(`${item._id}:${item.version}`))} className="rounded-full bg-ink px-4 py-2 text-white disabled:opacity-40" onClick={() => void execute({ action: "publish", requestId: item._id, expectedVersion: item.version, audienceConsent: true, targetConsent: targetConsented.includes(`${item._id}:${item.version}`) })}>{productionReady ? tr("发布需求", "Publish request") : tr("发布测试需求", "Publish test request")}</button></>}{item.status === "open" && <><button disabled={busy} className="underline" onClick={() => void execute({ action: "close", requestId: item._id, expectedVersion: item.version })}>{tr("关闭需求", "Close request")}</button><RequestOffers requestId={item._id} requestVersion={item.version} zh={zh} productionReady={productionReady} onAccepted={() => load()} /></>}{item.status === "matched" && item.bookingId && <Link className="underline" href={`/bookings/${item.bookingId}`}>{productionReady ? tr("查看订单", "View booking") : tr("查看测试订单", "View test booking")}</Link>}</article>)}</div>{!done && cursor && <button className="mt-4 underline" onClick={() => void load(cursor).catch(() => setError("LOAD"))}>{tr("加载更多", "Load more")}</button>}</section>
  </div>;
}

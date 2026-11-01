"use client";
import Image from "next/image";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "@/components/localized-link";
import { formatRegionCodes, formatRegionNames } from "../../shared/regions/format-address";

type Service = "cut" | "perm" | "color" | "consultation";
type Version = { portfolioIds?: string[]; name: string; services: Service[]; specialties: string[]; introduction: string; referencePrice?: { minFen: number; maxFen: number }; reviewReason?: string };
type Profile = { profile: { version: number; status: string; accepting: boolean; visible: boolean; suspensionReason?: string }; draft: Version | null; pending: Version | null; approved: Version | null; lastReview: Version | null };
type Application = { salon: string; address: string; name: string; specialties: string[]; introduction: string; location?: unknown; provinceCode?: string; cityCode?: string; districtCode?: string; province?: string; city?: string; district?: string };
const services: Service[] = ["cut", "perm", "color", "consultation"];
const specialties = ["cut", "short", "layers", "perm", "color", "men", "curly"];

export function MarketplaceProfileForm({ zh, signedIn }: { zh: boolean; signedIn: boolean }) {
  const [profile, setProfile] = useState<Profile | null>(null), [application, setApplication] = useState<Application | null>(null);
  const [name, setName] = useState(""), [selectedServices, setServices] = useState<Service[]>([]), [selectedSpecialties, setSpecialties] = useState<string[]>([]), [intro, setIntro] = useState(""), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [loaded, setLoaded] = useState(false);
  const [assets, setAssets] = useState<{ id: string; kind: "real" | "ai" }[]>([]), [selectedAssets, setSelectedAssets] = useState<string[]>([]), [portfolioKind, setPortfolioKind] = useState<"real" | "ai">("real"), [portfolioConsent, setPortfolioConsent] = useState(false);
  const [minPrice, setMinPrice] = useState(""), [maxPrice, setMaxPrice] = useState(""), [testMode, setTestMode] = useState(false), [productionReady, setProductionReady] = useState(false), [offersAvailable, setOffersAvailable] = useState(false);
  const tr = (chinese: string, english: string) => zh ? chinese : english;
  const load = useCallback(async () => {
    const response = await fetch("/api/marketplace/profile", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const data = await response.json() as { profile: Profile | null; application: Application | null; testMode: boolean; productionReady: boolean; offersAvailable: boolean };
    setProfile(data.profile); setApplication(data.application); setTestMode(data.testMode); setProductionReady(data.productionReady); setOffersAvailable(data.offersAvailable);
    const initial = data.profile?.draft ?? data.profile?.pending ?? data.profile?.approved ?? data.profile?.lastReview;
    if (initial) { setSelectedAssets(initial.portfolioIds ?? []); setName(initial.name); setServices(initial.services); setSpecialties(initial.specialties); setIntro(initial.introduction); setMinPrice(initial.referencePrice ? String(initial.referencePrice.minFen / 100) : ""); setMaxPrice(initial.referencePrice ? String(initial.referencePrice.maxFen / 100) : ""); }
    else if (!data.profile && data.application) {
      const selected = data.application.specialties.filter(item => specialties.includes(item));
      setName(data.application.name);
      setSpecialties(selected);
      setServices(services.filter(item => item !== "consultation" && selected.includes(item)));
      setIntro(data.application.introduction);
    }
    const assetsResponse = await fetch("/api/marketplace/portfolio", { cache: "no-store" });
    if (!assetsResponse.ok) throw new Error();
    const availableAssets = (await assetsResponse.json() as { assets: { id: string; kind: "real" | "ai" }[] }).assets;
    setAssets(availableAssets);
    if (initial) setSelectedAssets((initial.portfolioIds ?? []).filter(id => availableAssets.some(asset => asset.id === id)));
    setLoaded(true);
  }, []);
  useEffect(() => { if (signedIn) void Promise.resolve().then(load).catch(() => setError("LOAD")); }, [signedIn, load]);
  async function run(action: string, values: Record<string, unknown> = {}) {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/marketplace/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...values, expectedVersion: profile?.profile.version ?? 0, idempotencyKey: crypto.randomUUID() }) });
      if (!response.ok) { const body = await response.json() as { error?: string }; throw new Error(body.error); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "ERROR"); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let referencePrice;
    if (minPrice || maxPrice) {
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(minPrice) || !/^\d{1,8}(\.\d{1,2})?$/.test(maxPrice) || Number(maxPrice) < Number(minPrice)) { setError("PRICE"); return; }
      const minFen = Math.round(Number(minPrice) * 100), maxFen = Math.round(Number(maxPrice) * 100);
      referencePrice = { type: minFen === maxFen ? "fixed" : "range", minFen, maxFen };
    }
    await run("save", { name, services: selectedServices, specialties: selectedSpecialties, introduction: intro, referencePrice, portfolioIds: selectedAssets, consent });
  }
  async function uploadPortfolio(file: File | undefined) {
    if (!file || !portfolioConsent || !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size < 1 || file.size > 10 * 1024 * 1024 || selectedAssets.length >= 6) { setError("PORTFOLIO"); return; }
    setBusy(true); setError("");
    try {
      const signed = await fetch("/api/r2/upload-url", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "portfolio", mimeType: file.type, size: file.size }) });
      if (!signed.ok) throw new Error();
      const { uploadUrl, key } = await signed.json() as { uploadUrl: string; key: string };
      const uploaded = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!uploaded.ok) throw new Error();
      const done = await fetch("/api/marketplace/portfolio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "complete", key, mimeType: file.type, size: file.size, kind: portfolioKind, consent: true }) });
      if (!done.ok) throw new Error();
      const { assetId } = await done.json() as { assetId: string };
      setAssets(previous => [...previous, { id: assetId, kind: portfolioKind }]); setSelectedAssets(previous => [...previous, assetId]); setPortfolioConsent(false);
    } catch { setError("PORTFOLIO"); } finally { setBusy(false); }
  }
  async function revokePortfolio(id: string) {
    setBusy(true); setError("");
    try {
      const result = await fetch("/api/marketplace/portfolio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "revoke", assetId: id }) });
      if (!result.ok) throw new Error();
      setAssets(previous => previous.filter(asset => asset.id !== id)); setSelectedAssets(previous => previous.filter(assetId => assetId !== id));
    } catch { setError("PORTFOLIO"); } finally { setBusy(false); }
  }
  if (!signedIn) return <p>{tr("请先登录。", "Please sign in first.")} <Link href="/sign-in" className="underline">{tr("登录", "Sign in")}</Link></p>;
  if (!loaded && !error) return <p role="status">{tr("正在加载…", "Loading…")}</p>;
  if (!loaded) return <p role="alert">{tr("无法加载资料，请刷新重试。", "Could not load your profile. Please refresh.")}</p>;
  const field = "block w-full rounded-xl border border-ink/20 px-3 py-2";
  return <div className="space-y-6">
    <p className="rounded-xl bg-clay p-4">{productionReady ? tr("资料独立于招募申请；撤回招募申请不会退出接单。电话和微信不会复制到此资料。", "This profile is separate from your recruitment application. Phone and WeChat are not copied.") : testMode ? tr("上海接单测试已开启，只使用虚构测试资料和图片；不安排真实预约或付款。资料独立于招募申请，电话和微信不会复制到此资料。", "Shanghai testing is enabled. Use fictional test data and images only; no real appointments or payments. The profile is separate from your application and does not copy phone or WeChat.") : tr("接单功能尚未开放。资料独立于招募申请；撤回招募申请不会退出接单。电话和微信不会复制到此资料。", "Order acceptance is not open yet. This profile is separate from your recruitment application; withdrawing that application does not close your profile. Phone and WeChat are not copied.")}</p>
    {error && <p role="alert" className="text-red-700">{tr("操作未完成。请检查填写内容、确认门店资料，或刷新页面后重试。", "The action could not be completed. Check your details and confirmed salon, or refresh and try again.")}</p>}
    <p role="status">{tr("资料状态：", "Profile status: ")}{profile ? ({ draft: tr("草稿", "Draft"), pending: tr("审核中", "Under review"), approved: tr("已审核", "Approved"), rejected: tr("未通过", "Rejected"), suspended: tr("已暂停", "Suspended") } as Record<string, string>)[profile.profile.status] : tr("未创建", "Not created")} {profile?.pending && tr("（新版本审核中）", "(new version under review)")}</p>
    {profile?.lastReview?.reviewReason && <p>{tr("最近审核说明：", "Latest review note: ")}{profile.lastReview.reviewReason}</p>}
    {profile?.profile.suspensionReason && <p>{tr("暂停原因：", "Suspension reason: ")}{profile.profile.suspensionReason}</p>}
    <p>{tr("门店和确认位置来自您主动提交的招募申请。修改门店后，请在申请中重新确认位置，再保存新版本。", "The salon and confirmed location are copied from your recruitment application when you save. To change them, update and reconfirm the application first.")}</p>
    {!profile && application && <p role="status">{tr("已从入驻申请带入职业称呼、擅长项目和介绍，并按对应项目预选服务。请核对并修改；资料不会自动保存或提交审核。", "Your professional name, specialties and introduction were copied from your application, with corresponding services preselected. Review and edit them; nothing is saved or submitted automatically.")}</p>}
    {!application?.location ? <p><Link href="/stylists#apply" className="underline">{tr("先填写并确认门店资料", "Complete and confirm salon details first")}</Link></p> : <p className="break-words">{tr("保存新版本将使用的门店：", "Salon for the next saved version: ")}{application.salon} · {formatRegionCodes(application) || formatRegionNames([application.province, application.city, application.district]) || tr("地区信息不可用", "Region unavailable")} · {application.address}</p>}
    <form onSubmit={save} className="space-y-5">
      <label className="block">{tr("职业称呼", "Professional name")}<input className={field} value={name} onChange={e => setName(e.target.value)} required maxLength={50} /></label>
      <fieldset><legend>{tr("服务项目", "Services")}</legend>{services.map((item, index) => <label key={item} className="mr-4 inline-flex gap-2"><input type="checkbox" checked={selectedServices.includes(item)} onChange={e => setServices(e.target.checked ? [...selectedServices, item] : selectedServices.filter(v => v !== item))} />{zh ? ["剪发", "烫发", "染发", "咨询"][index] : ["Cut", "Perm", "Color", "Consultation"][index]}</label>)}</fieldset>
      <fieldset><legend>{tr("擅长项目", "Specialties")}</legend>{specialties.map((item, index) => <label key={item} className="mr-4 inline-flex gap-2"><input type="checkbox" checked={selectedSpecialties.includes(item)} onChange={e => setSpecialties(e.target.checked ? [...selectedSpecialties, item] : selectedSpecialties.filter(v => v !== item))} />{zh ? ["剪发", "短发", "层次", "烫发", "染发", "男士发型", "自然卷"][index] : ["Cuts", "Short hair", "Layers", "Perm", "Color", "Men", "Curls"][index]}</label>)}</fieldset>
      <label className="block">{tr("介绍", "Introduction")}<textarea className={field} value={intro} onChange={e => setIntro(e.target.value)} maxLength={1000} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label>{tr("参考价格下限（元，选填）", "Reference price minimum (CNY, optional)")}<input className={field} inputMode="decimal" value={minPrice} onChange={e => setMinPrice(e.target.value)} /></label><label>{tr("参考价格上限（元，选填）", "Reference price maximum (CNY, optional)")}<input className={field} inputMode="decimal" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} /></label></div>
      <fieldset className="space-y-3"><legend className="font-semibold">{tr("作品图片（最多 6 张）", "Portfolio images (up to 6)")}</legend>
        <p>{tr("仅上传有权展示的图片，如实标注真人作品或 AI 示意。审核通过后才向顾客展示；撤回授权后停止新的访问并安排删除，已签发的短期链接可能在 60 秒内仍有效。", "Upload only images you may display, and label real work or AI illustrations accurately. Images are shown after approval. Revocation blocks new access and queues deletion; previously issued links may remain valid for up to 60 seconds.")}</p>
        <label className="block">{tr("作品类型", "Image type")} <select value={portfolioKind} onChange={e => setPortfolioKind(e.target.value as "real" | "ai")} className={field}><option value="real">{tr("真人作品", "Real work")}</option><option value="ai">{tr("AI 示意", "AI illustration")}</option></select></label>
        <label className="flex gap-2"><input type="checkbox" checked={portfolioConsent} onChange={e => setPortfolioConsent(e.target.checked)} />{tr("我确认有权上传和展示这张图片。", "I have the right to upload and display this image.")}</label>
        <label className="block">{tr("上传作品（JPEG、PNG、WebP，最大 10 MB）", "Upload image (JPEG, PNG, WebP; max 10 MB)")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || !portfolioConsent || selectedAssets.length >= 6} onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ""; void uploadPortfolio(file); }} /></label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{assets.map(asset => <div key={asset.id} className="space-y-2 rounded-xl border p-2"><Image unoptimized width={256} height={128} src={`/api/marketplace/portfolio/${asset.id}/image`} alt={asset.kind === "real" ? tr("真人作品", "Real work") : tr("AI 示意", "AI illustration")} className="h-32 w-full object-cover" /><p>{asset.kind === "real" ? tr("真人作品", "Real work") : tr("AI 示意", "AI illustration")}</p><label className="flex gap-2"><input type="checkbox" disabled={busy || (!selectedAssets.includes(asset.id) && selectedAssets.length >= 6)} checked={selectedAssets.includes(asset.id)} onChange={e => setSelectedAssets(e.target.checked ? [...selectedAssets, asset.id] : selectedAssets.filter(id => id !== asset.id))} />{tr("加入新版本", "Include in new version")}</label><button type="button" disabled={busy} className="underline" onClick={() => void revokePortfolio(asset.id)}>{tr("撤回授权并删除", "Revoke and delete")}</button></div>)}</div>
      </fieldset>
      <label className="flex gap-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} required />{tr("我同意审核通过后展示以上职业资料及门店信息。", "I consent to displaying these professional and salon details after approval.")}</label>
      <button disabled={busy || !application?.location || !!profile?.pending || profile?.profile.status === "suspended"} className="rounded-full bg-ink px-5 py-3 text-white disabled:opacity-40">{tr("保存草稿", "Save draft")}</button>
    </form>
    {profile?.draft && <button disabled={busy} onClick={() => void run("submit")} className="rounded-full bg-coral px-5 py-3 text-white disabled:opacity-40">{tr("提交审核", "Submit for review")}</button>}
    {profile?.approved && profile.profile.status === "approved" && <div className="space-y-3"><p role="status">{profile.profile.accepting ? tr("接单意愿：已开启", "Accepting preference: on") : tr("接单意愿：已关闭", "Accepting preference: off")}</p><div className="flex flex-wrap gap-3"><button disabled={busy || profile.profile.accepting} onClick={() => void run("availability", { visible: true, accepting: true })} className="rounded-full border px-5 py-3 disabled:opacity-40">{productionReady ? tr("开启接单", "Enable acceptance") : testMode ? tr("开启测试接单", "Enable test acceptance") : tr("选择开启接单（尚未开放）", "Choose to accept orders (not yet open)")}</button><button disabled={busy} onClick={() => void run("availability", { visible: false, accepting: false })} className="rounded-full border px-5 py-3">{tr("隐藏资料并停止接单", "Hide profile and stop accepting")}</button>{offersAvailable && profile.profile.accepting && <Link href="/stylist/workbench" className="rounded-full bg-ink px-5 py-3 text-white">{productionReady ? tr("进入工作台", "Open workbench") : tr("进入测试工作台", "Open test workbench")}</Link>}</div></div>}
  </div>;
}

"use client";
/* eslint-disable @next/next/no-img-element -- Private, short-lived R2 URLs must not pass through an image optimization cache. */
import { useCallback, useEffect, useRef, useState } from "react";

type Media = { _id: string; uploadId?: string; resultId?: string; purpose: "target" | "current" };
type Grant = { id: string; mediaId: string; status: string; expiresAt: number; stylistName: string | null; salonName: string | null };
type Upload = { id: string; type: "original" | "side" | "reference"; url: string };
type Look = { resultId: string; name: string; nameZh: string; url: string };

export function RequestMedia({ autoOpen = false, requestId, version, status, photoTest, productionReady, zh, refresh }: { autoOpen?: boolean; requestId: string; version: number; status: string; photoTest: boolean; productionReady: boolean; zh: boolean; refresh: () => Promise<void> }) {
  const [media, setMedia] = useState<Media[]>([]), [grants, setGrants] = useState<Grant[]>([]), [uploads, setUploads] = useState<Upload[]>([]), [looks, setLooks] = useState<Look[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(autoOpen), [optionsLoaded, setOptionsLoaded] = useState(false);
  const [cursor, setCursor] = useState<string | null>(null), [done, setDone] = useState(true);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const tr = (cn: string, en: string) => zh ? cn : en;
  const load = useCallback(async () => {
    const response = await fetch(`/api/marketplace/media?requestId=${encodeURIComponent(requestId)}`, { cache: "no-store" });
    if (!response.ok) throw new Error("LOAD");
    const data = await response.json() as { media: Media[]; grants: Grant[] };
    setMedia(data.media); setGrants(data.grants);
  }, [requestId]);
  const loadOptions = useCallback(async (next?: string) => {
    const [photos, saved] = await Promise.all([fetch("/api/privacy", { cache: "no-store" }), fetch(`/api/looks${next ? `?cursor=${encodeURIComponent(next)}` : ""}`, { cache: "no-store" })]);
    if (!photos.ok || !saved.ok) throw new Error("LOAD");
    const data = await photos.json() as { uploads: Upload[] }, gallery = await saved.json() as { items: Look[]; cursor: string; isDone: boolean };
    setUploads(data.uploads); setLooks(old => next ? [...old, ...gallery.items] : gallery.items); setCursor(gallery.cursor); setDone(gallery.isDone); setOptionsLoaded(true);
  }, []);
  useEffect(() => { void Promise.resolve().then(() => Promise.all([load(), ...(status === "draft" ? [loadOptions()] : [])])).catch(() => setError("LOAD")); }, [load, loadOptions, status]);
  async function command(payload: Record<string, unknown>) {
    setBusy(true); setError("");
    try {
      const fingerprint = JSON.stringify(payload);
      if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/marketplace/media", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: operation.current.key }) });
      if (!response.ok) { const result = await response.json() as { error?: string }; throw new Error(result.error ?? "ERROR"); }
      await Promise.all([load(), refresh()]); operation.current = null;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "ERROR"); } finally { setBusy(false); }
  }
  return <section className="space-y-3 border-t pt-4"><h4 className="font-bold">{tr("需求图片", "Request images")}</h4>
    <p className="text-sm">{productionReady ? tr("自拍默认私有，需针对具体理发师逐张授权；目标图需在发布时确认受众。签发的图片链接在最长 60 秒内仍可能有效。", "Selfies require individual permission for each stylist and image; confirm the target-image audience when publishing. Issued links may remain valid for up to 60 seconds.") : photoTest ? tr("仅使用虚构测试图片。自拍默认私有，需针对具体理发师逐张授权；目标图需在发布时确认受众。签发的图片链接在最长 60 秒内仍可能有效。", "Use fictional test images only. Selfies require individual permission for each stylist and image; confirm the target-image audience when publishing. Issued links may remain valid for up to 60 seconds.") : tr("图片测试尚未开放，暂不能发布带图片的需求。自拍默认私有，需逐人授权；目标图需在发布时确认受众。", "Image testing is not open; requests with images cannot yet be published. Selfies require individual permission; confirm the target-image audience when publishing.")}</p>
    {error && <p role="alert">{error === "VERSION_CONFLICT" ? tr("需求版本已变化，请刷新后重试。", "The request changed. Refresh and try again.") : error === "MEDIA_LIMIT" ? tr("此类图片最多选择 4 张。", "You can select up to four images of this type.") : tr("图片操作未完成，请检查图片是否仍可用后重试。", "Could not complete the image action. Check that the image is still available and retry.")}</p>}
    {media.length > 0 && <ul className="space-y-2">{media.map(item => <li key={item._id} className="flex flex-wrap items-center gap-3"><span>{item.purpose === "target" ? tr("目标图", "Target") : tr("现状照片（私有）", "Current photo (private)")}</span><PrivateImage id={item._id} zh={zh} />{status === "draft" && <button type="button" className="underline" disabled={busy} onClick={() => void command({ action: "detach", mediaId: item._id, expectedVersion: version })}>{tr("移除", "Remove")}</button>}</li>)}</ul>}
    {status === "draft" && <details open={pickerOpen} onToggle={event => setPickerOpen(event.currentTarget.open)}><summary className="cursor-pointer underline">{tr("选择已有图片", "Choose existing images")}</summary><div className="mt-3 space-y-3"><p>{tr("当前照片和参考图来自你的私人照片；AI 图来自你的发型图库。每类最多 4 张。", "Choose private current/reference photos or saved AI hairstyles. Up to four per category.")}</p>{optionsLoaded && uploads.length === 0 && looks.length === 0 && <p>{tr("暂无可选择的照片或 AI 发型图。请先上传照片或生成发型，再返回这里选择。", "No photos or AI hairstyles are available yet. Upload a photo or generate a hairstyle, then return here.")} <a className="underline" href={zh ? "/zh/upload" : "/en/upload"}>{tr("上传照片", "Upload a photo")}</a> · <a className="underline" href={zh ? "/zh/looks" : "/en/looks"}>{tr("查看发型图库", "View hairstyles")}</a></p>}<div className="flex flex-wrap gap-3">{uploads.map(item => <div key={item.id} className="w-28"><img src={item.url} alt={tr("私人照片", "Private photo")} className="h-24 w-24 rounded object-cover" /><button type="button" className="underline" disabled={busy || media.some(m => m.uploadId === item.id)} onClick={() => void command({ action: "attach", requestId, expectedVersion: version, uploadId: item.id, purpose: item.type === "reference" ? "target" : "current" })}>{item.type === "reference" ? tr("添加参考图", "Add reference") : tr("添加现状照", "Add current")}</button></div>)}{looks.map(item => <div key={item.resultId} className="w-28"><img src={item.url} alt={zh ? item.nameZh : item.name} className="h-24 w-24 rounded object-cover" /><button type="button" className="underline" disabled={busy || media.some(m => m.resultId === item.resultId)} onClick={() => void command({ action: "attach", requestId, expectedVersion: version, resultId: item.resultId, purpose: "target" })}>{tr("添加 AI 图", "Add AI image")}</button></div>)}</div>{!done && cursor && <button type="button" className="underline" onClick={() => void loadOptions(cursor).catch(() => setError("LOAD"))}>{tr("更多 AI 图片", "More AI images")}</button>}</div></details>}
    {grants.map(grant => <div key={grant.id} className="rounded border p-3"><p>{grant.stylistName ?? tr("理发师资料不可用", "Stylist unavailable")} · {grant.salonName} · {grant.status === "requested" ? tr("申请查看现状照片", "Requests access to a current photo") : grant.status === "granted" ? tr("已授权", "Granted") : tr("已撤销", "Revoked")}</p><PrivateImage id={grant.mediaId} zh={zh} />{grant.status === "requested" && <button type="button" className="mr-4 underline" disabled={busy} onClick={() => void command({ action: "decide", grantId: grant.id, approve: true })}>{tr("同意该理发师查看", "Allow this stylist")}</button>}{grant.status !== "revoked" && <button type="button" className="underline" disabled={busy} onClick={() => void command({ action: "decide", grantId: grant.id, approve: false })}>{tr("拒绝或撤销", "Deny or revoke")}</button>}</div>)}
  </section>;
}

export function PrivateImage({ id, zh }: { id: string; zh: boolean }) {
  const [url, setUrl] = useState("");
  async function show() { const response = await fetch(`/api/marketplace/media/${encodeURIComponent(id)}/image`, { cache: "no-store" }); if (response.ok) setUrl((await response.json() as { url: string }).url); }
  return url ? <img src={url} alt={zh ? "需求图片" : "Request image"} className="h-24 w-24 rounded object-cover" /> : <button type="button" className="underline" onClick={() => void show()}>{zh ? "查看图片" : "View image"}</button>;
}

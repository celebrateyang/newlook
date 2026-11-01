"use client";
import { useRef, useState, type FormEvent } from "react";
export function BookingSafety({ bookingId, zh }: { bookingId: string; zh: boolean }) {
  const [category, setCategory] = useState("service_dispute"), [details, setDetails] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const tr = (cn: string, en: string) => zh ? cn : en;
  async function send(payload: Record<string, unknown>) {
    setBusy(true); setMessage("");
    try {
      const fingerprint = JSON.stringify(payload);
      if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/marketplace/safety", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: operation.current.key }) });
      if (!response.ok) throw new Error();
      operation.current = null; setMessage("SAVED");
    } catch { setMessage("ERROR"); } finally { setBusy(false); }
  }
  function report(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void send({ action: "report", bookingId, category, details }); }
  return <details className="border-t pt-4"><summary className="cursor-pointer underline">{tr("举报或屏蔽", "Report or block")}</summary><div className="space-y-3 pt-3"><p>{tr("举报将交由平台处理，不会自动认定责任。屏蔽会撤销联系方式和照片访问，但不会自动取消订单。", "Reports are reviewed by the platform and do not automatically assign responsibility. Blocking revokes contact and photo access but does not cancel the booking.")}</p><form onSubmit={report} className="space-y-3"><label className="block">{tr("举报原因", "Reason")}<select className="block w-full rounded border p-2" value={category} onChange={e => setCategory(e.target.value)}><option value="service_dispute">{tr("服务争议", "Service dispute")}</option><option value="false_profile">{tr("虚假资料", "False profile")}</option><option value="harassment">{tr("骚扰", "Harassment")}</option><option value="no_show">{tr("疑似爽约", "Possible no-show")}</option><option value="other">{tr("其他", "Other")}</option></select></label><label className="block">{tr("说明（选填，最多 500 字）", "Details (optional, up to 500 characters)")}<textarea className="block w-full rounded border p-2" maxLength={500} value={details} onChange={e => setDetails(e.target.value)} /></label><button className="rounded border px-4 py-2" disabled={busy}>{tr("提交举报", "Submit report")}</button></form><button className="underline" disabled={busy} onClick={() => { if (window.confirm(tr("确认屏蔽对方？这不会取消订单。", "Block this person? This will not cancel the booking."))) void send({ action: "block", bookingId }); }}>{tr("屏蔽对方", "Block participant")}</button>{message && <p role={message === "ERROR" ? "alert" : "status"}>{message === "SAVED" ? tr("操作已提交。", "Submitted.") : tr("操作未完成，请重试。", "Could not complete the action. Retry.")}</p>}</div></details>;
}

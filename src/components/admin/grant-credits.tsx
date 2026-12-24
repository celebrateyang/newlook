"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Gift, Loader2 } from "lucide-react";
import { useI18n, useLocalizedFetch } from "@/components/i18n-provider";
import { MAX_MANUAL_GRANT } from "../../../shared/credits";

const PRESETS = [10, 30, 100];
type Phase = "edit" | "confirm" | "sending";

export function GrantCredits({ userId, account }: { userId: string; account: string }) {
  const { locale } = useI18n();
  const fetch = useLocalizedFetch();
  const router = useRouter();
  const tr = (zh: string, en: string) => locale === "zh" ? zh : en;
  const [value, setValue] = useState("10");
  const [phase, setPhase] = useState<Phase>("edit");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // One ID per confirmation, kept when a failed request is retried, so a grant that did arrive is not added twice.
  const requestId = useRef("");
  const credits = Number(value);
  const valid = Number.isInteger(credits) && credits >= 1 && credits <= MAX_MANUAL_GRANT;

  function review(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    requestId.current = crypto.randomUUID();
    setMessage(null);
    setPhase("confirm");
  }

  async function send() {
    setPhase("sending");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/credits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, credits, requestId: requestId.current }) });
      if (response.ok) {
        const result = await response.json() as { gift: number; paid: number };
        setPhase("edit");
        setMessage({ ok: true, text: tr(`已赠送 ${credits} 次，现在剩余 ${result.gift + result.paid} 次。`, `Added ${credits} credits. ${result.gift + result.paid} left now.`) });
        router.refresh();
        return;
      }
      const { error } = await response.json().catch(() => ({})) as { error?: string };
      setPhase("confirm");
      setMessage({ ok: false, text: error === "USER_NOT_FOUND" ? tr("这个帐号不存在或正在删除，没有赠送。", "This account no longer exists or is being deleted. Nothing was added.")
        : response.status === 401 || response.status === 404 ? tr("没有权限或登录已过期，没有赠送。请重新登录。", "Not allowed or signed out. Nothing was added. Please sign in again.")
        : tr("没有收到成功结果。可以直接再点一次确认，不会重复赠送。", "No confirmation came back. You can confirm again; it will not be added twice.") });
    } catch {
      setPhase("confirm");
      setMessage({ ok: false, text: tr("网络错误。可以直接再点一次确认，不会重复赠送。", "Network error. You can confirm again; it will not be added twice.") });
    }
  }

  return <div>
    {phase === "edit" ? <form onSubmit={review} className="flex flex-wrap items-center gap-2">
      <label htmlFor="grant-credits" className="text-sm font-semibold">{tr("次数", "Credits")}</label>
      <input id="grant-credits" type="number" inputMode="numeric" required min={1} max={MAX_MANUAL_GRANT} step={1} value={value} onChange={(event) => setValue(event.target.value)} className="h-11 w-24 rounded-xl border border-ink/20 bg-white px-3 text-base" />
      {PRESETS.map((preset) => <button key={preset} type="button" aria-pressed={credits === preset} onClick={() => setValue(String(preset))} className={`h-11 rounded-full border px-4 text-sm font-semibold ${credits === preset ? "border-ink bg-ink text-white" : "border-ink/15 text-ink/60 hover:border-ink"}`}>{preset}</button>)}
      <button type="submit" disabled={!valid} className="inline-flex h-11 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-white disabled:opacity-50"><Gift className="size-4" aria-hidden />{tr("赠送次数", "Gift credits")}</button>
    </form> : <div role="group" aria-label={tr("确认赠送", "Confirm gift")} className="flex flex-wrap items-center gap-3">
      <p className="w-full break-all text-sm">{tr("确认给 ", "Gift ")}{locale === "zh" ? <><strong>{account}</strong> 赠送 <strong>{credits}</strong> 次？</> : <><strong>{credits}</strong> credits to <strong>{account}</strong>?</>}</p>
      <button type="button" autoFocus disabled={phase === "sending"} onClick={send} className="inline-flex h-11 items-center gap-2 rounded-full bg-coral px-5 text-sm font-bold text-white disabled:opacity-50">{phase === "sending" && <Loader2 className="size-4 animate-spin" aria-hidden />}{phase === "sending" ? tr("正在赠送…", "Adding…") : tr("确认赠送", "Confirm")}</button>
      <button type="button" disabled={phase === "sending"} onClick={() => { setPhase("edit"); setMessage(null); }} className="h-11 rounded-full border border-ink/15 px-5 text-sm font-semibold disabled:opacity-50">{tr("取消", "Cancel")}</button>
    </div>}
    <p role="status" className={`text-sm font-semibold ${message ? "mt-3" : ""} ${message?.ok ? "text-ink" : "text-coral"}`}>{message?.text}</p>
  </div>;
}

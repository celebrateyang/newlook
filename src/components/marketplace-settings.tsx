"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { citiesForProvince, provinces } from "../../shared/regions";

type Settings = { global: { publishEnabled: boolean; offersEnabled: boolean; version: number }; implementationReady: boolean; region: { enabled: boolean; version: number } | null };
export function MarketplaceSettings({ zh }: { zh: boolean }) {
  const [province, setProvince] = useState(""), [city, setCity] = useState(""), [data, setData] = useState<Settings | null>(null), [reason, setReason] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const operation = useRef<{ fingerprint: string; key: string } | null>(null);
  const tr = (cn: string, en: string) => zh ? cn : en;
  const load = useCallback(async (code: string) => {
    const response = await fetch(`/api/marketplace/settings${code ? `?cityCode=${encodeURIComponent(code)}` : ""}`, { cache: "no-store" });
    if (!response.ok) throw new Error();
    const result = await response.json() as Settings;
    return result;
  }, []);
  useEffect(() => { let active = true; void load(city).then(value => { if (active) { setData(value); setError(false); } }).catch(() => { if (active) setError(true); }); return () => { active = false; }; }, [city, load]);
  async function change(payload: Record<string, unknown>) {
    setBusy(true); setError(false);
    try {
      const fingerprint = JSON.stringify(payload);
      if (operation.current?.fingerprint !== fingerprint) operation.current = { fingerprint, key: crypto.randomUUID() };
      const response = await fetch("/api/marketplace/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...payload, idempotencyKey: operation.current.key }) });
      if (!response.ok) throw new Error();
      setData(await load(city)); operation.current = null;
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <section className="mt-10 space-y-4 border-t pt-6"><h2 className="text-xl font-bold">{tr("开放设置", "Rollout settings")}</h2>{error && <p role="alert">{tr("无法读取或更新设置；请检查管理员权限并刷新重试。", "Could not load or update settings. Check administrator access and refresh.")}</p>}{data && <><p>{data.implementationReady ? tr("实现闸门已就绪；地区和功能开关分别控制发布与接单。", "The implementation gate is ready; region and capability switches control publishing and offers.") : tr("实现闸门仍关闭；配置开关不会开放生产接单。", "The implementation gate is closed; settings cannot open the marketplace.")}</p><label className="block">{tr("操作原因（必填）", "Reason (required)")}<input className="block w-full rounded border p-2" maxLength={200} value={reason} onChange={e => setReason(e.target.value)} /></label><div className="space-y-2 rounded border p-4"><p>{tr("需求发布：", "Publishing: ")}{data.global.publishEnabled ? tr("已开启", "On") : tr("已关闭", "Off")} · {tr("新接单：", "New offers: ")}{data.global.offersEnabled ? tr("已开启", "On") : tr("已关闭", "Off")}</p><p className="text-sm">{tr("关闭新增不会阻止已有订单的取消、完成和联系方式读取。", "Turning off new activity does not prevent existing booking operations.")}</p><div className="flex flex-wrap gap-3"><button disabled={busy || !reason.trim() || (!data.implementationReady && !data.global.publishEnabled)} className="rounded border px-3 py-2 disabled:opacity-40" onClick={() => void change({ action: "global", publishEnabled: !data.global.publishEnabled, offersEnabled: data.global.offersEnabled, expectedVersion: data.global.version, reason })}>{data.global.publishEnabled ? tr("关闭发布", "Disable publishing") : tr("开启发布", "Enable publishing")}</button><button disabled={busy || !reason.trim() || (!data.implementationReady && !data.global.offersEnabled)} className="rounded border px-3 py-2 disabled:opacity-40" onClick={() => void change({ action: "global", publishEnabled: data.global.publishEnabled, offersEnabled: !data.global.offersEnabled, expectedVersion: data.global.version, reason })}>{data.global.offersEnabled ? tr("关闭新接单", "Disable new offers") : tr("开启新接单", "Enable new offers")}</button></div></div><div className="space-y-3 rounded border p-4"><div className="grid gap-3 sm:grid-cols-2"><label>{tr("省份", "Province")}<select className="block w-full rounded border p-2" value={province} onChange={e => { setProvince(e.target.value); if (city) { setData(null); setCity(""); } }}><option value="">—</option>{provinces.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label><label>{tr("城市", "City")}<select className="block w-full rounded border p-2" value={city} onChange={e => { setData(null); setCity(e.target.value); }}><option value="">—</option>{citiesForProvince(province).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label></div>{city && <><p>{tr("地区状态：", "Region: ")}{data.region?.enabled ? tr("已开启", "On") : tr("已关闭", "Off")}</p><button disabled={busy || !reason.trim() || (!data.implementationReady && !data.region?.enabled)} className="rounded border px-3 py-2 disabled:opacity-40" onClick={() => void change({ action: "region", provinceCode: province, cityCode: city, enabled: !data.region?.enabled, expectedVersion: data.region?.version ?? 0, reason })}>{data.region?.enabled ? tr("关闭该城市", "Disable city") : tr("开放该城市", "Enable city")}</button></>}</div></>}</section>;
}

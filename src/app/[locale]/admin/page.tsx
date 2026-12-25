import { api } from "../../../../convex/_generated/api";
import { adminText, readRange, requireAdminConvex, when, money } from "@/lib/admin/server";
import { adminLabels } from "@/lib/admin/labels";
import { Panel, RangeSwitch, Stat, Table } from "@/components/admin/ui";

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = readRange((await searchParams).range);
  const client = await requireAdminConvex();
  const { zh, tr } = await adminText(), label = adminLabels(zh);
  const data = await client.query(api.admin.overview, { range });
  const { totals } = data;
  const previews = totals.previews.hair + totals.previews.reference + totals.previews.makeup + totals.previews.combo + totals.previews.side;
  const failureRate = totals.finished ? `${Math.round((totals.failed / totals.finished) * 100)}%` : "—";
  const top = data.funnel[0]?.users ?? 0;
  const peak = Math.max(1, ...data.daily.map((day) => day.previews), ...data.daily.map((day) => day.signups));
  // Bar length only: a rough rate puts both currencies on one scale. The text shows the exact amounts.
  const revenueBar = (day: (typeof data.daily)[number]) => day.revenue.CNY + day.revenue.USD * 7;
  const peakRevenue = Math.max(1, ...data.daily.map(revenueBar));

  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-3xl font-bold">{tr("总览", "Overview")}</h1><p className="mt-1 text-xs text-ink/50">{tr(`从 ${when(data.since, false)} 起（北京时间）`, `Since ${when(data.since, false)} (Beijing time)`)}</p></div><RangeSwitch path="/admin" current={range} zh={zh} /></div>
    <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label={tr("新注册", "Sign-ups")} value={totals.signups} />
      <Stat label={tr("上传自拍", "Selfies")} value={totals.uploads} />
      <Stat label={tr("形象报告", "Reports")} value={totals.reports} />
      <Stat label={tr("效果图", "Previews")} value={previews} note={(["makeup", "hair", "combo", "reference", "side"] as const).map((type) => `${label.type(type)} ${totals.previews[type]}`).join(" · ")} />
      <Stat label={tr("付费订单", "Paid orders")} value={totals.paidOrders} />
      <Stat label={tr("收入", "Revenue")} value={money(totals.revenue)} />
      <Stat label={tr("AI 成本", "AI cost")} value={`$${totals.aiCostUsd.toFixed(2)}`} note={totals.aiCalls === totals.aiCallsWithRecordedCost ? tr(`${totals.aiCalls} 次调用，全部按实际用量计价`, `${totals.aiCalls} calls, all priced from usage`) : tr(`${totals.aiCalls} 次调用，${totals.aiCallsWithRecordedCost} 次按实际用量，其余按每张图 $0.058 估算`, `${totals.aiCalls} calls, ${totals.aiCallsWithRecordedCost} priced from usage, the rest at $0.058 per image`)} />
      <Stat label={tr("生成失败率", "Failure rate")} value={failureRate} note={tr(`${totals.failed} / ${totals.finished} 次`, `${totals.failed} of ${totals.finished}`)} />
    </div>
    <p className="mt-3 text-xs text-ink/50">{tr(`累计：${data.allTime.users} 个用户，${data.allTime.payingUsers} 个付费用户，收入 ${money(data.allTime.revenue)}`, `All time: ${data.allTime.users} users, ${data.allTime.payingUsers} paying, ${money(data.allTime.revenue)} revenue`)}</p>

    <Panel title={tr("转化漏斗", "Funnel")} note={tr("这段时间注册的用户，到现在为止走到了哪一步。", "Of the people who signed up in this range, how far each has got so far.")}>
      <div className="space-y-2">{data.funnel.map((step) => {
        const share = top ? step.users / top : 0;
        return <div key={step.step} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-3 text-sm"><span className="text-ink/60">{label.step(step.step)}</span><span className="h-6 overflow-hidden rounded-full bg-clay/40"><span className="block h-full rounded-full bg-coral" style={{ width: `${Math.max(share * 100, step.users ? 2 : 0)}%` }} /></span><span className="text-right font-semibold">{step.users}<span className="ml-1 text-xs font-normal text-ink/45">{top ? `${Math.round(share * 100)}%` : ""}</span></span></div>;
      })}</div>
    </Panel>

    <Panel title={tr("按天趋势", "Daily trend")}>
      <Table empty={tr("暂无数据", "No data")} head={[tr("日期", "Day"), tr("注册", "Sign-ups"), tr("效果图", "Previews"), tr("收入", "Revenue")]} rows={[...data.daily].reverse().map((day) => [
        when(day.dayStart, false),
        <Bar key="s" value={day.signups} peak={peak} />,
        <Bar key="p" value={day.previews} peak={peak} />,
        <Bar key="r" value={revenueBar(day)} peak={peakRevenue} text={money(day.revenue)} />,
      ])} />
    </Panel>
  </>;
}

function Bar({ value, peak, text }: { value: number; peak: number; text?: string }) {
  return <span className="flex items-center gap-2"><span className="inline-block h-2.5 rounded-full bg-coral/70" style={{ width: `${Math.round((value / peak) * 96)}px` }} /><span>{text ?? value}</span></span>;
}

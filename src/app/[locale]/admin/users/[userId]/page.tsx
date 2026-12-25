/* eslint-disable @next/next/no-img-element -- private R2 images use short-lived signed URLs. */
import { notFound } from "next/navigation";
import { clerkClient } from "@clerk/nextjs/server";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import Link from "@/components/localized-link";
import { sumMoney } from "../../../../../../shared/credits";
import { adminText, requireAdminConvex, seconds, signImages, when, money, price } from "@/lib/admin/server";
import { adminLabels } from "@/lib/admin/labels";
import { getStarterHairstyle } from "@/lib/hairstyles/catalog";
import { Panel, Stat, Table } from "@/components/admin/ui";
import { GrantCredits } from "@/components/admin/grant-credits";

export default async function AdminUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const client = await requireAdminConvex();
  const { zh, tr } = await adminText(), label = adminLabels(zh);
  const data = await client.query(api.admin.user, { userId: userId as Id<"users"> }).catch(() => null);
  if (!data) notFound();

  // The email comes from Clerk on each view and is not stored by newself.
  const clerkUser = await clerkClient().then((clerk) => clerk.users.getUser(data.user.clerkId)).catch(() => null);
  const email = clerkUser?.primaryEmailAddress?.emailAddress ?? clerkUser?.emailAddresses[0]?.emailAddress;
  const urls = await signImages([...data.uploads.map((upload) => upload.r2Key), ...data.generations.flatMap((generation) => generation.results.map((result) => result.r2Key))]).catch(() => ({} as Record<string, string>));
  const hairName = (slug: string) => { const style = getStarterHairstyle(slug); return style ? (zh ? style.nameZh : style.name) : slug; };
  const spent = sumMoney(data.orders.filter((order) => order.status === "paid"));

  return <>
    <Link href="/admin/users" className="text-sm font-bold text-coral underline">← {tr("全部用户", "All users")}</Link>
    <h1 className="mt-3 break-all font-display text-3xl font-bold">{email ?? data.user.clerkId}</h1>
    <p className="mt-1 break-all text-xs text-ink/50">{data.user.clerkId} · {tr("注册于", "Joined")} {when(data.user.createdAt)} · {data.user.locale}{data.user.deleting ? ` · ${tr("删除中", "Deleting")}` : ""}</p>
    <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label={tr("剩余次数", "Credits left")} value={data.balance.gift + data.balance.paid} note={tr(`赠送 ${data.balance.gift} · 购买 ${data.balance.paid}${data.balance.paidExpiresAt ? `，${when(data.balance.paidExpiresAt, false)} 到期` : ""}`, `Gift ${data.balance.gift} · Paid ${data.balance.paid}`)} />
      <Stat label={tr("累计付费", "Spent")} value={money(spent)} />
      <Stat label={tr("效果图", "Previews")} value={data.generations.filter((generation) => generation.status === "completed").length} note={tr(`失败 ${data.generations.filter((generation) => generation.status === "failed").length}`, `${data.generations.filter((generation) => generation.status === "failed").length} failed`)} />
      <Stat label={tr("来源", "Source")} value={data.acquisition?.source ?? data.acquisition?.referrerHost ?? tr("直接访问", "Direct")} note={[data.acquisition?.medium, data.acquisition?.campaign, data.acquisition?.landingPath].filter(Boolean).join(" · ") || undefined} />
    </div>

    {!data.user.deleting && <Panel title={tr("赠送次数", "Gift credits")} note={tr("加到赠送次数里，不会过期，并记入下面的次数流水。用户不会收到通知。", "Added to gift credits, which do not expire, and recorded in the ledger below. The user is not notified.")}>
      <GrantCredits userId={data.user.userId} account={email ?? data.user.clerkId} />
    </Panel>}

    <Panel title={tr(`上传的照片（${data.uploads.length}）`, `Uploaded photos (${data.uploads.length})`)}>
      {data.uploads.length ? <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-6">{data.uploads.map((upload) => <figure key={upload.uploadId}>
        <Photo url={urls[upload.r2Key]} alt={label.upload(upload.type)} />
        <figcaption className="mt-1 text-xs text-ink/55">{label.upload(upload.type)} · {when(upload.createdAt)}</figcaption>
      </figure>)}</div> : <p className="text-sm text-ink/50">{tr("没有照片", "No photos")}</p>}
    </Panel>

    <Panel title={tr(`形象报告（${data.reports.length}）`, `Look reports (${data.reports.length})`)}>
      <Table empty={tr("没有报告", "No reports")} head={[tr("时间", "When"), tr("自拍", "Selfie"), tr("方向", "Advice"), tr("色彩季型", "Season"), tr("脸型", "Face"), tr("推荐妆容", "Makeup"), tr("推荐发型", "Hairstyles")]}
        rows={data.reports.map((report) => {
          const upload = data.uploads.find((item) => item.uploadId === report.uploadId);
          return [
            when(report.createdAt),
            upload && urls[upload.r2Key] ? <a key="u" href={urls[upload.r2Key]} target="_blank" rel="noreferrer"><img src={urls[upload.r2Key]} alt="" className="size-12 rounded-lg object-cover" /></a> : "—",
            label.presentation(report.summary?.presentation),
            `${label.season(report.summary?.season)}${report.summary?.seasonConfidence ? ` (${report.summary.seasonConfidence})` : ""}`,
            report.summary?.faceShape ?? "—",
            report.summary?.makeupSlugs.map(label.makeup).join("、") || "—",
            report.summary?.hairSlugs.slice(0, 3).map(hairName).join("、") || "—",
          ];
        })} />
    </Panel>

    <Panel title={tr(`生成记录（${data.generations.length}）`, `Generations (${data.generations.length})`)}>
      {data.generations.length ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{data.generations.map((generation) => <article key={generation.generationId} className="rounded-2xl border border-ink/10 p-3">
        {generation.results.length ? <div className={`grid gap-2 ${generation.results.length > 1 ? "grid-cols-2" : ""}`}>{generation.results.map((result) => <div key={result.resultId}>
          <Photo url={urls[result.r2Key]} alt={zh ? generation.nameZh : generation.name} />
          <p className="mt-1 text-[11px] text-ink/50">{result.view === "side" ? tr("侧面", "Side") : tr("正面", "Front")}{result.verdict ? ` · ${tr("用户反馈", "Feedback")}：${label.verdict(result.verdict)}` : ""}</p>
        </div>)}</div> : <div className="grid aspect-[4/5] place-items-center rounded-xl bg-clay/30 text-xs text-ink/45">{label.status(generation.status)}</div>}
        <h3 className="mt-2 text-sm font-bold">{zh ? generation.nameZh : generation.name}</h3>
        <p className="mt-1 text-xs leading-5 text-ink/55">{label.type(generation.type)} · <span className={generation.status === "failed" ? "font-bold text-coral" : ""}>{label.status(generation.status)}</span>{generation.errorCode ? ` (${generation.errorCode})` : ""} · {seconds(generation.durationMs)}<br />{when(generation.createdAt)} · {generation.promptVersion}</p>
      </article>)}</div> : <p className="text-sm text-ink/50">{tr("没有生成记录", "No generations")}</p>}
    </Panel>

    <Panel title={tr("订单", "Orders")}>
      <Table empty={tr("没有订单", "No orders")} head={[tr("下单时间", "Created"), tr("次数包", "Pack"), tr("金额", "Amount"), tr("次数", "Credits"), tr("状态", "Status"), tr("支付时间", "Paid"), tr("订单号", "Order no.")]}
        rows={data.orders.map((order) => [when(order.createdAt), label.product(order.productId), price(order.amount, order.currency), order.credits, <span key="s" className={order.mismatch ? "font-bold text-coral" : ""}>{label.status(order.status)}{order.mismatch ? ` · ${order.mismatch}` : ""}</span>, when(order.paidAt), <code key="o" className="text-xs">{order.outTradeNo}</code>])} />
    </Panel>

    <Panel title={tr("次数流水（最近 100 笔）", "Credit ledger (latest 100)")} note={tr(`分享：${data.sharing.shares} 个单图评分链接（${data.sharing.shareRatings} 次评分），${data.sharing.polls} 个“帮我选”链接`, `Sharing: ${data.sharing.shares} single-image links (${data.sharing.shareRatings} ratings), ${data.sharing.polls} polls`)}>
      <Table empty={tr("没有流水", "No entries")} head={[tr("时间", "When"), tr("原因", "Reason"), tr("类别", "Bucket"), tr("变动", "Change")]}
        rows={data.ledger.map((entry) => [when(entry.createdAt), `${label.reason(entry.reason)}${entry.refundedAt ? tr("（已退回）", " (refunded)") : ""}`, label.bucket(entry.bucket), <strong key="a" className={entry.amount < 0 ? "text-ink/70" : "text-coral"}>{entry.amount > 0 ? `+${entry.amount}` : entry.amount}</strong>])} />
    </Panel>
  </>;
}

function Photo({ url, alt }: { url?: string; alt: string }) {
  if (!url) return <div className="grid aspect-[4/5] place-items-center rounded-xl bg-clay/30 text-xs text-ink/40">—</div>;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={alt} loading="lazy" className="aspect-[4/5] w-full rounded-xl bg-clay/30 object-cover" /></a>;
}

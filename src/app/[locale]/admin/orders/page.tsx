import { api } from "../../../../../convex/_generated/api";
import Link from "@/components/localized-link";
import { adminText, requireAdminConvex, when, money, price } from "@/lib/admin/server";
import { adminLabels } from "@/lib/admin/labels";
import { Panel, Stat, Table } from "@/components/admin/ui";

export default async function AdminOrdersPage() {
  const client = await requireAdminConvex();
  const { zh, tr } = await adminText(), label = adminLabels(zh);
  const { summary, orders } = await client.query(api.admin.orders, {});

  return <>
    <h1 className="font-display text-3xl font-bold">{tr("订单与收入", "Orders and revenue")}</h1>
    <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label={tr("累计收入", "Revenue")} value={money(summary.revenue)} note={tr(`${summary.paidOrders} 笔已支付`, `${summary.paidOrders} paid orders`)} />
      <Stat label={tr("付费用户", "Paying users")} value={summary.payingUsers} />
      <Stat label={tr("复购用户", "Repeat buyers")} value={summary.repeatUsers} note={summary.payingUsers ? tr(`占 ${Math.round((summary.repeatUsers / summary.payingUsers) * 100)}%`, `${Math.round((summary.repeatUsers / summary.payingUsers) * 100)}%`) : undefined} />
      <Stat label={tr("平均客单价", "Average order")} value={money(summary.averageOrder)} />
    </div>
    <Panel title={tr("各次数包", "By pack")}>
      <Table empty={tr("还没有已支付订单", "No paid orders yet")} head={[tr("次数包", "Pack"), tr("销量", "Orders"), tr("收入", "Revenue")]} rows={summary.products.map((product) => [label.product(product.productId), product.orders, price(product.revenue, product.currency)])} />
    </Panel>
    <Panel title={tr("最近 200 笔订单", "Latest 200 orders")} note={tr("待支付的订单超过有效期后显示为已过期；退款在微信商户平台或 Stripe 后台处理。", "Unpaid orders show as expired after their validity; refunds are handled in WeChat Pay or the Stripe Dashboard.")}>
      <Table empty={tr("还没有订单", "No orders yet")} head={[tr("下单时间", "Created"), tr("次数包", "Pack"), tr("金额", "Amount"), tr("次数", "Credits"), tr("状态", "Status"), tr("支付时间", "Paid"), tr("用户", "User"), tr("订单号 / 交易号", "Order / transaction no.")]}
        rows={orders.map((order) => [
          when(order.createdAt), label.product(order.productId), price(order.amount, order.currency), order.credits,
          <span key="s" className={order.mismatch ? "font-bold text-coral" : order.status === "paid" ? "font-semibold" : "text-ink/45"}>{label.status(order.status)}{order.mismatch ? ` · ${tr("金额不一致", "Mismatch")}：${order.mismatch}` : ""}</span>,
          when(order.paidAt),
          order.userId ? <Link key="u" href={`/admin/users/${order.userId}`} className="font-bold text-coral underline">{tr("查看", "View")}</Link> : tr("已删除", "Deleted"),
          <span key="n" className="text-xs"><code>{order.outTradeNo}</code>{order.providerTransactionId && <><br /><code className="text-ink/50">{order.providerTransactionId}</code></>}</span>,
        ])} />
    </Panel>
  </>;
}

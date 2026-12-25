import { api } from "../../../../../convex/_generated/api";
import Link from "@/components/localized-link";
import { adminText, requireAdminConvex, when, money } from "@/lib/admin/server";
import { adminLabels } from "@/lib/admin/labels";
import { Panel, Table } from "@/components/admin/ui";

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const cursorParam = (await searchParams).cursor;
  const cursor = typeof cursorParam === "string" ? cursorParam : null;
  const client = await requireAdminConvex();
  const { zh, tr } = await adminText(), label = adminLabels(zh);
  const data = await client.query(api.admin.users, { paginationOpts: { numItems: 50, cursor } });

  return <>
    <h1 className="font-display text-3xl font-bold">{tr("用户", "Users")}</h1>
    <Panel title={tr("按注册时间，最新在前", "Newest sign-ups first")}>
      <Table empty={tr("还没有用户", "No users yet")} head={[tr("注册时间", "Signed up"), tr("来源", "Source"), tr("方向", "Advice"), tr("报告", "Reports"), tr("效果图", "Previews"), tr("剩余次数", "Credits left"), tr("累计付费", "Spent"), tr("最近活跃", "Last active"), ""]}
        rows={data.page.map((user) => [
          when(user.createdAt),
          user.source ?? <span className="text-ink/35">{tr("直接访问", "Direct")}</span>,
          label.presentation(user.presentation),
          user.reports,
          user.previews,
          tr(`赠送 ${user.gift} · 购买 ${user.paid}`, `Gift ${user.gift} · Paid ${user.paid}`),
          user.spent.CNY || user.spent.USD ? <strong key="s">{money(user.spent)}</strong> : "—",
          when(user.lastActive),
          <span key="l" className="flex gap-2">{user.deleting && <span className="rounded-full bg-butter px-2 text-xs">{tr("删除中", "Deleting")}</span>}<Link href={`/admin/users/${user.userId}`} className="font-bold text-coral underline">{tr("详情", "Details")}</Link></span>,
        ])} />
    </Panel>
    <div className="mt-5 flex gap-4 text-sm font-bold">
      {cursor && <Link href="/admin/users" className="underline">{tr("回到第一页", "First page")}</Link>}
      {!data.isDone && <Link href={`/admin/users?cursor=${encodeURIComponent(data.continueCursor)}`} className="text-coral underline">{tr("下一页", "Next page")}</Link>}
    </div>
  </>;
}

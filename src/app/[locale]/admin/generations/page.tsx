import { api } from "../../../../../convex/_generated/api";
import Link from "@/components/localized-link";
import { adminText, readRange, requireAdminConvex, seconds, when } from "@/lib/admin/server";
import { adminLabels } from "@/lib/admin/labels";
import { Panel, RangeSwitch, Table } from "@/components/admin/ui";

export default async function AdminGenerationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const range = readRange((await searchParams).range);
  const client = await requireAdminConvex();
  const { zh, tr } = await adminText(), label = adminLabels(zh);
  const data = await client.query(api.admin.generationStats, { range });
  const totalCost = data.tasks.reduce((sum, task) => sum + task.costUsd, 0);
  const images = data.tasks.filter((task) => task.taskType !== "hair_analysis" && task.taskType !== "look_direction").reduce((sum, task) => sum + task.completed, 0);

  return <>
    <div className="flex flex-wrap items-end justify-between gap-3"><h1 className="font-display text-3xl font-bold">{tr("生成质量与 AI 成本", "Generation quality and AI cost")}</h1><RangeSwitch path="/admin/generations" current={range} zh={zh} /></div>

    <Panel title={tr("按类型", "By type")} note={tr(`AI 成本合计约 $${totalCost.toFixed(2)}，每张成功效果图约 $${images ? (totalCost / images).toFixed(3) : "—"}。从 2026-12-20 起按 OpenAI 返回的实际 token 用量和官方价格计价；更早的调用没有用量记录，图片按每张 $0.058 估算，形象分析不计价。`, `About $${totalCost.toFixed(2)} in AI cost, $${images ? (totalCost / images).toFixed(3) : "—"} per successful preview. Since 2026-12-20 each call is priced from OpenAI's reported token usage at list prices; earlier images are estimated at $0.058 and earlier analyses are not priced.`)}>
      <Table empty={tr("这段时间没有调用", "No calls in this range")} head={[tr("类型", "Type"), tr("成功", "Completed"), tr("失败", "Failed"), tr("成功率", "Success"), tr("平均耗时", "Average"), tr("P90 耗时", "P90"), tr("成本", "Cost"), tr("实际计价", "Priced from usage")]}
        rows={data.tasks.map((task) => {
          const total = task.completed + task.failed;
          return [label.task(task.taskType), task.completed, task.failed ? <strong key="f" className="text-coral">{task.failed}</strong> : 0, total ? `${Math.round((task.completed / total) * 100)}%` : "—", seconds(task.averageMs), seconds(task.p90Ms), `$${task.costUsd.toFixed(2)}`, `${task.recorded} / ${total}`];
        })} />
    </Panel>

    <Panel title={tr("按模型", "By model")}>
      <Table empty={tr("没有数据", "No data")} head={[tr("模型", "Model"), tr("调用次数", "Calls"), tr("成本", "Cost")]} rows={data.models.map((model) => [<code key="m" className="text-xs">{model.model}</code>, model.calls, `$${model.costUsd.toFixed(2)}`])} />
    </Panel>

    <Panel title={tr("用户质量反馈", "Users' quality feedback")} note={tr("用户在结果页点选的“看起来可以用 / 脸变了 / 头发不真实”。", "What users picked on the result page.")}>
      <Table empty={tr("这段时间没有反馈", "No feedback in this range")} head={[tr("类型", "Type"), label.verdict("usable"), label.verdict("face_changed"), label.verdict("hair_unrealistic")]}
        rows={data.verdicts.map((row) => [label.type(row.type), row.usable, row.face_changed, row.hair_unrealistic])} />
      {data.worstStyles.length > 0 && <div className="mt-5"><h3 className="text-sm font-bold">{tr("问题反馈最多的款式", "Styles with the most problem reports")}</h3><div className="mt-2"><Table empty="" head={[tr("款式", "Style"), tr("类型", "Type"), tr("有问题", "Problems"), tr("可以用", "Usable")]} rows={data.worstStyles.map((style) => [zh ? style.nameZh : style.name, label.type(style.type), <strong key="p" className="text-coral">{style.problems}</strong>, style.usable])} /></div></div>}
    </Panel>

    <Panel title={tr("最近失败", "Recent failures")} note={tr("失败的生成已自动退回次数。", "Failed generations were refunded automatically.")}>
      <Table empty={tr("这段时间没有失败", "No failures in this range")} head={[tr("时间", "When"), tr("类型", "Type"), tr("款式", "Style"), tr("错误码", "Error"), tr("耗时", "Duration"), tr("用户", "User")]}
        rows={data.failures.map((failure) => [when(failure.createdAt), label.type(failure.type), zh ? failure.nameZh : failure.name, <code key="e" className="text-xs">{failure.errorCode ?? "—"}</code>, seconds(failure.durationMs), <Link key="u" href={`/admin/users/${failure.userId}`} className="font-bold text-coral underline">{tr("查看", "View")}</Link>])} />
    </Panel>
  </>;
}

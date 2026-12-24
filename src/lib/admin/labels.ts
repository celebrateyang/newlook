import { CREDIT_PRODUCTS } from "../../../shared/credits";
import { makeupLook } from "../../../shared/look";

type Text = [zh: string, en: string];
const pick = (zh: boolean, text: Text | undefined, fallback: string) => text ? text[zh ? 0 : 1] : fallback;

const types: Record<string, Text> = { hair: ["发型", "Hairstyle"], reference: ["参考图换发型", "Reference"], makeup: ["妆容", "Makeup"], combo: ["发型 + 妆容", "Combination"], side: ["侧面", "Side view"] };
const tasks: Record<string, Text> = { hair_try_on: ["发型", "Hairstyle"], reference_transfer: ["参考图换发型", "Reference"], makeup_try_on: ["妆容", "Makeup"], combo_try_on: ["发型 + 妆容", "Combination"], hair_try_on_side: ["侧面", "Side view"], hair_analysis: ["形象分析", "Look analysis"], look_direction: ["男女方向判断", "Direction check"] };
const statuses: Record<string, Text> = { completed: ["成功", "Completed"], failed: ["失败", "Failed"], processing: ["生成中", "Processing"], queued: ["排队中", "Queued"], paid: ["已支付", "Paid"], pending: ["待支付", "Pending"], expired: ["已过期", "Expired"] };
const reasons: Record<string, Text> = { welcome: ["新用户赠送", "Welcome"], generation: ["生成", "Generation"], refund: ["失败退回", "Refund"], purchase: ["购买", "Purchase"], expire: ["过期", "Expired"], adjustment: ["手动调整", "Adjustment"] };
const buckets: Record<string, Text> = { daily: ["每日免费", "Daily"], gift: ["赠送", "Gift"], paid: ["购买", "Paid"] };
const seasons: Record<string, Text> = { spring: ["春", "Spring"], summer: ["夏", "Summer"], autumn: ["秋", "Autumn"], winter: ["冬", "Winter"], unclear: ["不确定", "Unclear"] };
const presentations: Record<string, Text> = { feminine: ["妆容", "Makeup"], masculine: ["理容", "Grooming"], unclear: ["不确定", "Unclear"] };
const uploads: Record<string, Text> = { original: ["自拍", "Selfie"], reference: ["参考图", "Reference"], side: ["侧面照", "Side photo"] };
const verdicts: Record<string, Text> = { usable: ["可以用", "Usable"], face_changed: ["脸变了", "Face changed"], hair_unrealistic: ["头发不真实", "Hair unrealistic"] };
const steps: Record<string, Text> = { signup: ["注册", "Signed up"], upload: ["上传自拍", "Uploaded"], report: ["形象报告", "Report"], preview: ["第一张效果图", "First preview"], combo: ["合成过", "Combined"], paid: ["付过费", "Paid"] };

export const adminLabels = (zh: boolean) => ({
  type: (value: string) => pick(zh, types[value], value),
  task: (value: string) => pick(zh, tasks[value], value),
  status: (value: string) => pick(zh, statuses[value], value),
  reason: (value: string) => pick(zh, reasons[value], value),
  bucket: (value: string) => pick(zh, buckets[value], value),
  season: (value: string | undefined) => value ? pick(zh, seasons[value], value) : "—",
  presentation: (value: string | undefined) => value ? pick(zh, presentations[value], value) : "—",
  upload: (value: string) => pick(zh, uploads[value], value),
  verdict: (value: string) => pick(zh, verdicts[value], value),
  step: (value: string) => pick(zh, steps[value], value),
  product: (id: string) => { const product = CREDIT_PRODUCTS.find((item) => item.id === id); return product ? (zh ? product.nameZh : product.nameEn) : id; },
  makeup: (slug: string) => { const look = makeupLook(slug); return look ? (zh ? look.nameZh : look.name) : slug; },
});

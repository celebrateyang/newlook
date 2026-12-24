import { chineseFaqs, chineseOverview, chineseSteps } from "@/lib/seo/chinese-content";
import { englishFaqs, englishOverview, englishSteps } from "@/lib/seo/english-content";
import { HAIRSTYLE_TOPICS } from "@/lib/hairstyles/topics";
import { LANDING_PAGES } from "@/lib/seo/landing";
import { absoluteUrl } from "@/lib/seo/site";

// Supplemental public reference, not an indexing requirement or crawler policy.
export const dynamic = "force-static";

const link = ([label, path]: readonly [string, string]) => `- [${label}](${absoluteUrl(path)})`;

export function GET() {
  const text = [
    "# newself",
    `> ${englishOverview}`,
    `> ${chineseOverview}`,
    "## Public pages",
    ...([["Home: AI hairstyle try-on, makeup try-on and color analysis", "/en"], ["About newself", "/en/about"], ["Pricing and free quota", "/en/pricing"], ["Privacy policy", "/en/privacy"], ["Terms of service", "/en/terms"]] as const).map(link),
    ...LANDING_PAGES.map(page => link([page.en.h1, `/en${page.route}`])),
    ...HAIRSTYLE_TOPICS.map(topic => link([topic.en.title, `/en/hairstyles/${topic.slug}`])),
    "## How it works",
    ...englishSteps.map(({ title, text }, index) => `${index + 1}. ${title}: ${text}`),
    "## Frequently asked questions",
    ...englishFaqs.map(({ question, answer }) => `### ${question}\n\n${answer}`),
    "## 中文公开页面",
    ...([["首页：AI 换发型、AI 试妆与色彩测试", "/zh"], ["关于 newself", "/zh/about"], ["免费体验与每日额度", "/zh/pricing"], ["隐私政策", "/zh/privacy"], ["服务条款", "/zh/terms"]] as const).map(link),
    ...LANDING_PAGES.map(page => link([page.zh.h1, `/zh${page.route}`])),
    ...HAIRSTYLE_TOPICS.map(topic => link([topic.zh.title, `/zh/hairstyles/${topic.slug}`])),
    "## 使用流程",
    ...chineseSteps.map(({ title, text }, index) => `${index + 1}. ${title}：${text}`),
    "## 常见问题",
    ...chineseFaqs.map(({ question, answer }) => `### ${question}\n\n${answer}`),
  ].join("\n\n");
  return new Response(`${text}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

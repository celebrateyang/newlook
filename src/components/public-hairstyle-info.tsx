import Link from "next/link";
import { chineseFaqs, chineseOverview, chineseSteps } from "@/lib/seo/chinese-content";
import { englishFaqs, englishOverview, englishSteps } from "@/lib/seo/english-content";
import { absoluteUrl } from "@/lib/seo/site";
import type { Locale } from "@/lib/i18n/locale";
import { HAIRSTYLE_TOPICS } from "@/lib/hairstyles/topics";
import { LANDING_PAGES } from "@/lib/seo/landing";

export function PublicHairstyleInfo({ locale }: { locale: Locale }) {
  const zh = locale === "zh", lang = zh ? "zh-CN" : "en";
  const say = (en: string, cn: string) => zh ? cn : en;
  const overview = zh ? chineseOverview : englishOverview, steps = zh ? chineseSteps : englishSteps, faqs = zh ? chineseFaqs : englishFaqs;
  const pageUrl = absoluteUrl(`/${locale}`), title = say("AI hairstyle try-on, makeup try-on and color analysis", "AI 换发型、AI 试妆与色彩测试");
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${absoluteUrl("/")}#organization`, name: "newself", url: absoluteUrl("/"), logo: absoluteUrl("/brand/newself-mark.png") },
    { "@type": "WebSite", "@id": `${absoluteUrl("/")}#website`, name: "newself", url: absoluteUrl("/"), inLanguage: ["en", "zh-CN"], publisher: { "@id": `${absoluteUrl("/")}#organization` } },
    { "@type": "WebPage", "@id": `${pageUrl}#webpage`, url: pageUrl, name: title, description: overview, inLanguage: lang, isPartOf: { "@id": `${absoluteUrl("/")}#website` }, mainEntity: { "@id": `${pageUrl}#faq` } },
    { "@type": "SoftwareApplication", "@id": `${pageUrl}#application`, name: say("newself AI Look Advisor", "newself AI 形象顾问"), url: pageUrl, applicationCategory: "LifestyleApplication", operatingSystem: "Web browser", description: overview, inLanguage: ["en", "zh-CN"], offers: { "@type": "Offer", price: "0", priceCurrency: "USD", description: say("Free to start: 3 generations for new accounts plus 1 daily; optional credit packs", "免费开始：新账号赠送 3 次生成，每天再送 1 次；可选购次数包"), url: absoluteUrl(`/${locale}/pricing`) } },
    { "@type": "HowTo", "@id": `${pageUrl}#how-to`, name: say("How to try hairstyles and makeup on your own photo", "怎样在自己的照片上试发型、试妆容"), description: overview, inLanguage: lang, step: steps.map(({ title, text }, index) => ({ "@type": "HowToStep", position: index + 1, name: title, text, url: `${pageUrl}#step-${index + 1}` })) },
    { "@type": "FAQPage", "@id": `${pageUrl}#faq`, inLanguage: lang, mainEntity: faqs.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
  ] };
  const pages = (...kinds: string[]) => LANDING_PAGES.filter(page => kinds.includes(page.kind)).map(page => ({ route: page.route, label: page.label[locale] }));
  const guides = [
    { title: say("Try it on your photo", "在自己的照片上试"), links: pages("hairstyle", "color", "makeup") },
    { title: say("Makeup looks", "妆容教程"), links: pages("makeup-look") },
    { title: say("Hairstyles by face shape", "按脸型选发型"), links: pages("face-shapes", "face-shape").map(link => link.route === "/face-shapes" ? { ...link, label: say("Find your face shape", "怎么判断脸型") } : link) },
    { title: say("Before a haircut", "剪发前参考"), links: HAIRSTYLE_TOPICS.map(topic => ({ route: `/hairstyles/${topic.slug}`, label: topic[locale].title })) },
  ];
  return <>
    <nav aria-label={say("Try-on tools and guides", "试用工具与参考指南")} className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-4 lg:px-12">{guides.map(group => <div key={group.title}><h2 className="font-bold">{group.title}</h2><ul className="mt-3 space-y-2 text-sm text-ink/70">{group.links.map(link => <li key={link.route}><Link className="inline-block py-1 underline underline-offset-4 hover:text-coral" href={`/${locale}${link.route}`}>{link.label}</Link></li>)}</ul></div>)}</nav>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <section aria-labelledby="hairstyle-advisor-heading" className="border-t border-ink/10 px-5 py-16 sm:px-8 lg:px-12"><div className="mx-auto max-w-7xl"><p className="eyebrow mb-4">{say("One selfie, a clearer plan", "一张自拍，看清适合你的样子")}</p><h2 id="hairstyle-advisor-heading" className="font-display text-3xl font-bold leading-tight sm:text-4xl">{title}</h2><p className="mt-5 max-w-3xl text-base leading-8 text-ink/65">{overview}</p><ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{steps.map(({ title, text }, index) => <li id={`step-${index + 1}`} key={title} className="scroll-mt-6 rounded-3xl border border-ink/10 bg-white/50 p-6"><span aria-hidden="true" className="font-mono text-sm text-coral">0{index + 1}</span><h3 className="mt-4 text-lg font-bold">{title}</h3><p className="mt-3 text-sm leading-7 text-ink/60">{text}</p></li>)}</ol><nav aria-label={say("Hairstyle service details", "发型服务详情")} className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm font-bold underline underline-offset-4"><Link href={`/${locale}/about`}>{say("About newself", "了解 newself")}</Link><Link href={`/${locale}/pricing`}>{say("Free access and daily quota", "免费体验与每日额度")}</Link><Link href={`/${locale}/settings/privacy`}>{say("Photo privacy and deletion", "照片隐私与删除")}</Link></nav></div></section>
    <section id="faq" aria-labelledby="hairstyle-faq-heading" className="bg-clay/40 px-5 py-16 sm:px-8 lg:px-12"><div className="mx-auto max-w-4xl"><h2 id="hairstyle-faq-heading" className="font-display text-3xl font-bold sm:text-4xl">{say("Hairstyle try-on, makeup and color analysis FAQs", "换发型、试妆与色彩测试常见问题")}</h2><div className="mt-8 divide-y divide-ink/10">{faqs.map(({ question, answer }, index) => <article id={`faq-${index + 1}`} key={question} className="scroll-mt-6 py-6"><h3 className="text-lg font-bold">{question}</h3><p className="mt-3 text-sm leading-7 text-ink/65">{answer}</p></article>)}</div><p className="mt-4 text-sm leading-7 text-ink/60"><Link href={`/${locale}/privacy`} className="font-bold underline underline-offset-4">{say("Privacy Policy", "隐私政策")}</Link> · <Link href={`/${locale}/terms`} className="font-bold underline underline-offset-4">{say("Terms", "服务条款")}</Link></p></div></section>
  </>;
}

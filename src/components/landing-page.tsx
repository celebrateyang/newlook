import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import Link from "@/components/localized-link";
import { SiteHeader } from "@/components/site-header";
import { getStarterHairstyle } from "@/lib/hairstyles/catalog";
import { HAIRSTYLE_TOPICS } from "@/lib/hairstyles/topics";
import { isLocale } from "@/lib/i18n/locale";
import { makeupTutorial } from "@/lib/makeup/tutorials";
import { landingChildren, landingPage } from "@/lib/seo/landing";
import { absoluteUrl } from "@/lib/seo/site";
import { SEASON_PALETTES, SEASONS } from "../../shared/look";

const SEASON_NAMES = { spring: { en: "Spring", zh: "春季型" }, summer: { en: "Summer", zh: "夏季型" }, autumn: { en: "Autumn", zh: "秋季型" }, winter: { en: "Winter", zh: "冬季型" } };
const BARE_FACE = "/images/examples/feminine-original-v1.webp";

/** Search landing pages: try-on tools, makeup looks and face shapes. Copy lives in src/lib/seo/landing. */
export function LandingPageView({ locale, route }: { locale: string; route: string }) {
  const page = landingPage(route);
  if (!isLocale(locale) || !page) notFound();
  const zh = locale === "zh", copy = page[locale], say = (en: string, cn: string) => zh ? cn : en;
  const parent = page.parent ? landingPage(page.parent) : undefined;
  const grandparent = parent?.parent ? landingPage(parent.parent) : undefined;
  const crumbs = [grandparent, parent].filter(item => item !== undefined);
  const children = landingChildren(route);
  const siblings = page.parent ? landingChildren(page.parent).filter(item => item.route !== route && item.kind === page.kind) : [];
  const tutorial = page.kind === "makeup-look" ? makeupTutorial(route.slice("/makeup/".length), locale) : undefined;
  const related = page.kind === "hairstyle" || page.kind === "face-shapes" || page.kind === "face-shape"
    ? HAIRSTYLE_TOPICS.map(topic => ({ route: `/hairstyles/${topic.slug}`, label: topic[locale].title })) : [];
  const tools = ["/hairstyle-try-on", "/color-analysis", "/makeup-try-on", "/face-shapes"].filter(item => item !== route && item !== page.parent).map(item => ({ route: item, label: landingPage(item)!.label[locale] }));
  const cta = page.kind === "color" ? say("Find my season for free", "免费测我的季型")
    : page.kind === "makeup" || page.kind === "makeup-look" ? say("Try makeup on my photo", "上传照片试妆容")
      : say("Try hairstyles on my photo", "上传照片试发型");

  const url = absoluteUrl(`/${locale}${route}`), home = { name: say("Home", "首页"), url: absoluteUrl(`/${locale}`) };
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", "@id": `${url}#webpage`, url, name: copy.h1, description: copy.intro, inLanguage: zh ? "zh-CN" : "en", isPartOf: { "@id": `${absoluteUrl("/")}#website` }, primaryImageOfPage: absoluteUrl(page.image.src) },
    { "@type": "BreadcrumbList", itemListElement: [home, ...crumbs.map(item => ({ name: item.label[locale], url: absoluteUrl(`/${locale}${item.route}`) })), { name: page.label[locale], url }].map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: item.url })) },
    { "@type": "FAQPage", "@id": `${url}#faq`, inLanguage: zh ? "zh-CN" : "en", mainEntity: copy.faqs.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
  ] };

  const heading = "font-display text-2xl font-bold sm:text-3xl";
  const upload = <Link href="/upload" className="button-primary">{cta} <ArrowRight className="size-4" /></Link>;
  return <main className="min-h-screen bg-ivory text-ink"><SiteHeader />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <article className="mx-auto max-w-5xl px-5 py-10 sm:px-8 lg:py-14">
      <nav aria-label={say("Breadcrumb", "当前位置")} className="text-sm text-ink/60"><ol className="flex flex-wrap gap-x-2 gap-y-1">
        <li><Link href="/" className="underline underline-offset-4">{home.name}</Link></li>
        {crumbs.map(item => <li key={item.route}><span aria-hidden="true">/ </span><Link href={item.route} className="underline underline-offset-4">{item.label[locale]}</Link></li>)}
        <li aria-current="page"><span aria-hidden="true">/ </span>{page.label[locale]}</li>
      </ol></nav>

      <div className="mt-8 grid items-center gap-8 md:grid-cols-[1.15fr_.85fr]">
        <div><h1 className="font-display text-4xl leading-tight tracking-tight sm:text-5xl">{copy.h1}</h1><p className="mt-5 text-base leading-8 text-ink/70">{copy.intro}</p><div className="mt-7">{upload}</div><p className="mt-3 text-xs leading-6 text-ink/60">{page.kind === "color" ? say("Sign-in required. Photos are private by default.", "需要登录，照片默认私密保存。") : say("3 free previews for new accounts, then 1 daily. Sign-in required; photos are private by default.", "新账号送 3 次，每天再送 1 次。需要登录，照片默认私密保存。")}</p></div>
        <figure>{tutorial
          ? <div className="grid grid-cols-2 gap-3"><Image src={BARE_FACE} alt={say("The same fictional model without makeup", "同一位虚构模特的素颜图")} width={720} height={720} sizes="(min-width: 768px) 220px, 45vw" className="w-full rounded-3xl" /><Image src={page.image.src} alt={page.image.alt[locale]} width={page.image.size} height={page.image.size} sizes="(min-width: 768px) 220px, 45vw" priority className="w-full rounded-3xl" /></div>
          : <Image src={page.image.src} alt={page.image.alt[locale]} width={page.image.size} height={page.image.size} sizes="(min-width: 768px) 420px, 90vw" priority className="w-full rounded-3xl" />}
          <figcaption className="mt-3 text-xs leading-6 text-ink/60">{say("AI image of a fictional model, not a customer result.", "AI 生成的虚构模特，不是顾客案例。")}</figcaption></figure>
      </div>

      {tutorial && <section aria-labelledby="steps" className="mt-14"><h2 id="steps" className={heading}>{say("Step by step", "分步画法")}</h2><ol className="mt-5 grid gap-4 sm:grid-cols-2">{tutorial.steps.map((step, index) => <li key={step.area} className="rounded-3xl border border-ink/10 bg-white/50 p-5"><h3 className="font-bold"><span className="mr-2 font-mono text-sm text-coral">{index + 1}</span>{step.label}</h3><p className="mt-2 text-sm leading-7 text-ink/70">{step.detail}</p></li>)}</ol></section>}

      {page.styles && <section aria-labelledby="styles" className="mt-14"><h2 id="styles" className={heading}>{say("Styles worth trying", "值得一试的发型")}</h2><ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{page.styles.map(item => { const style = getStarterHairstyle(item.slug)!; return <li key={item.slug}><Image src={style.previewImage} alt={say(style.previewAlt, `虚构模特的${style.nameZh} AI 图`)} width={768} height={768} sizes="(min-width: 1024px) 230px, (min-width: 640px) 30vw, 45vw" className="w-full rounded-2xl" /><h3 className="mt-3 font-bold">{zh ? style.nameZh : style.name}</h3><p className="mt-1 text-sm leading-6 text-ink/65">{item[locale]}</p></li>; })}</ul></section>}

      {page.kind === "color" && <section aria-labelledby="palettes" className="mt-14"><h2 id="palettes" className={heading}>{say("Colors for each season", "四季色板")}</h2><div className="mt-5 grid gap-5 sm:grid-cols-2">{SEASONS.map(season => <div key={season} className="rounded-3xl border border-ink/10 bg-white/50 p-5"><h3 className="font-bold">{SEASON_NAMES[season][locale]}</h3><ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-ink/70">{SEASON_PALETTES[season].slice(0, 8).map(color => <li key={color.id} className="flex items-center gap-2"><span aria-hidden="true" className="size-5 shrink-0 rounded-full border border-ink/15" style={{ backgroundColor: color.hex }} />{zh ? color.nameZh : color.name}</li>)}</ul></div>)}</div></section>}

      {children.length > 0 && page.kind !== "hairstyle" && <section aria-labelledby="choices" className="mt-14"><h2 id="choices" className={heading}>{page.kind === "makeup" ? say("Choose a makeup look", "选一款妆容") : say("Choose your face shape", "选择你的脸型")}</h2><ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{children.map(item => <li key={item.route}><Link href={item.route} className="group block">{page.kind === "makeup" && <Image src={item.image.src} alt="" width={768} height={768} sizes="(min-width: 1024px) 230px, (min-width: 640px) 30vw, 45vw" className="mb-3 w-full rounded-2xl" />}<span className={`font-bold underline underline-offset-4 group-hover:text-coral ${page.kind === "makeup" ? "" : "block rounded-2xl border border-ink/10 bg-white/50 p-5"}`}>{item.label[locale]}</span></Link></li>)}</ul></section>}

      <div className="mt-14 max-w-3xl space-y-10">{copy.sections.map(section => <section key={section.heading}><h2 className={heading}>{section.heading}</h2>{section.body && <p className="mt-4 leading-8 text-ink/70">{section.body}</p>}{section.items && <ul className="mt-4 list-disc space-y-2 pl-5 leading-8 text-ink/70">{section.items.map(item => <li key={item}>{item}</li>)}</ul>}</section>)}</div>

      <section aria-labelledby="faq" className="mt-14 max-w-3xl"><h2 id="faq" className={heading}>{say("Questions", "常见问题")}</h2><div className="mt-4 divide-y divide-ink/10">{copy.faqs.map(({ question, answer }) => <div key={question} className="py-5"><h3 className="font-bold">{question}</h3><p className="mt-2 text-sm leading-7 text-ink/70">{answer}</p></div>)}</div><div className="mt-6">{upload}</div></section>

      <nav aria-label={say("Related pages", "相关页面")} className="mt-14 flex flex-wrap gap-x-6 gap-y-3 border-t border-ink/10 pt-6 text-sm font-bold underline underline-offset-4">{[...siblings.map(item => ({ route: item.route, label: item.label[locale] })), ...tools, ...related].map(item => <Link key={item.route} href={item.route}>{item.label}</Link>)}</nav>
    </article></main>;
}

import type { Metadata } from "next";
import { locales, type Locale } from "@/lib/i18n/locale";
import { translator } from "@/lib/i18n/translate";
import { HAIRSTYLE_TOPICS, hairstyleTopic } from "@/lib/hairstyles/topics";
import { LANDING_PAGES, landingPage } from "./landing";

// Canonicals always identify the official site, including in local/preview builds.
export const SITE_URL = "https://newself.cc";
// "/stylists" is left out while stylist recruitment is paused: the page still works but is not listed or indexed.
export const PUBLIC_PATHS = ["", "/about", "/pricing", "/privacy", "/terms", ...LANDING_PAGES.map(page => page.route), ...HAIRSTYLE_TOPICS.map(topic => `/hairstyles/${topic.slug}`)];

const englishPages: Record<string, { title: string; description: string }> = {
  "": { title: "Free AI Hairstyle Try-On, Makeup & Color Analysis", description: "Try on hairstyles and makeup with your own picture, and get a free AI color analysis. 3 free previews for new accounts, then 1 daily." },
  "/about": { title: "About newself: AI Look Advisor for Colors, Makeup and Hair", description: "How newself turns one selfie into color, makeup and hairstyle advice, with previews on your own photo and clear limits on what an AI preview can establish." },
  "/pricing": { title: "Pricing: Free Tries & Makeup and Hairstyle Credit Packs", description: "3 free generations for new accounts plus 1 free generation daily. Each makeup, hairstyle or combined preview uses one. One-time credit packs from $4.99 by card, or with WeChat Pay. No subscription; failed generations are refunded." },
  "/stylists": { title: "Join newself: Mainland China Stylist Recruitment", description: "Submit a private stylist application. Recruitment only; public profiles, matching, appointments and orders are not available yet." },
  "/privacy": { title: "Privacy: Photos, Previews & Deletion", description: "How newself handles photos, AI processing, saved makeup and hairstyle previews, optional sharing and data deletion." },
  "/terms": { title: "Terms of Service: AI Look Advice", description: "Usage rules, image permissions, makeup and hairstyle preview limitations and responsibilities when using newself." },
};

const chinesePages: Record<string, { title: string; description: string }> = {
  "": { title: "AI 换发型、AI 试妆、色彩测试：一张自拍免费体验", description: "上传一张自拍，在自己的照片上换发型、试妆容，还能免费测色彩季型。新账号送 3 次，每天再送 1 次。" },
  "/about": { title: "关于 newself：AI 形象顾问", description: "了解 newself 如何根据一张自拍给出色彩季型、妆容和发型建议，在你的照片上试妆容、试发型并合成搭配，以及 AI 效果图能说明什么、不能说明什么。" },
  "/pricing": { title: "价格：免费试用与妆容、发型效果图次数包", description: "newself 新账号赠送 3 次生成，每天再送 1 次；妆容、发型和发型 + 妆容合成效果图每张用 1 次。用完可用微信支付（¥9.9 起）或银行卡（$4.99 起）购买次数包。没有订阅，不自动扣费，生成失败自动退回。" },
  "/stylists": { title: "理发师入驻：newself 中国大陆首批招募", description: "newself 面向中国大陆招募理发师，让你的专业成为顾客选择的理由。提交门店、擅长项目和真实作品，参与首批入驻申请；资料私有，当前尚未开放匹配、预约和接单。" },
  "/privacy": { title: "隐私政策：照片、账户与效果图保护", description: "了解 newself 如何处理自拍、参考照片、AI 妆容和发型效果图及账户资料，以及公开分享、数据删除和理发师入驻资料的隐私规则。" },
  "/terms": { title: "服务条款：AI 形象顾问的使用规则", description: "阅读 newself AI 形象顾问的服务条款，了解照片上传、生成效果、公开分享、服务限制和用户责任。AI 妆容和发型效果图仅供参考，实际化妆效果因人而异，剪发方案需由理发师确认。" },
  "/upload": { title: "上传自拍：开始 AI 形象分析", description: "上传一张清晰正面自拍，获得色彩季型、五官分析、妆容和发型建议，并在自己的照片上试妆容和发型。" },
};

export function absoluteUrl(path: string) {
  return new URL(path, SITE_URL).toString();
}

export function languageAlternates(route: string) {
  return { en: absoluteUrl(`/en${route}`), "zh-CN": absoluteUrl(`/zh${route}`), "x-default": absoluteUrl(`/en${route}`) };
}

export function pageMetadata(locale: Locale, pathname: string): Metadata {
  const route = pathname.replace(/^\/(en|zh)(?=\/|$)/, "").replace(/\/+$/, "");
  const canonical = absoluteUrl(`/${locale}${route}`);
  const isPublic = PUBLIC_PATHS.some(path => path === route);
  const t = translator(locale);
  const topic = route.startsWith("/hairstyles/") ? hairstyleTopic(route.slice("/hairstyles/".length)) : undefined;
  const landing = landingPage(route);
  const copy = topic?.[locale] ?? landing?.[locale] ?? (locale === "zh" ? chinesePages[route] : englishPages[route]);
  const title = copy?.title ?? t("newself — AI Look Advisor");
  const description = copy?.description ?? t("Find the colors, makeup and hairstyles that suit you from one selfie.");
  const socialTitle = copy ? `${title} | newself` : title;
  const image = landing ? { url: absoluteUrl(landing.image.src), width: landing.image.size, height: landing.image.size, alt: landing.image.alt[locale] } : { url: absoluteUrl("/example-before-after.png"), width: 1536, height: 1024, alt: locale === "zh" ? "newself AI 形象顾问：自拍换发型前后示例" : "newself AI look advisor: hairstyle before and after example" };
  return {
    metadataBase: new URL(SITE_URL),
    title: { absolute: socialTitle, template: "%s | newself" },
    description,
    alternates: { canonical, ...(isPublic ? { languages: languageAlternates(route) } : {}) },
    robots: isPublic
      ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } }
      : { index: false, follow: route === "/upload" },
    openGraph: { title: socialTitle, description, type: "website", url: canonical, locale: locale === "zh" ? "zh_CN" : "en_US", alternateLocale: locale === "zh" ? "en_US" : "zh_CN", siteName: "newself", images: [image] },
    twitter: { card: "summary_large_image", title: socialTitle, description, images: [image.url] },
  };
}

export function publicPageUrls() {
  return PUBLIC_PATHS.flatMap(route => locales.map(locale => ({ url: absoluteUrl(`/${locale}${route}`), route })));
}

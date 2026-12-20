import type { Metadata } from "next";
import { locales, type Locale } from "@/lib/i18n/locale";
import { translator } from "@/lib/i18n/translate";
import { HAIRSTYLE_TOPICS, hairstyleTopic } from "@/lib/hairstyles/topics";

// Canonicals always identify the official site, including in local/preview builds.
export const SITE_URL = "https://newself.cc";
export const PUBLIC_PATHS = ["", "/about", "/pricing", "/stylists", "/privacy", "/terms", ...HAIRSTYLE_TOPICS.map(topic => `/hairstyles/${topic.slug}`)] as const;

const englishPages: Record<string, { title: string; description: string }> = {
  "": { title: "AI Look Advisor: Color Analysis, Makeup & Hairstyle Try-On", description: "Upload one selfie to find your color season, understand your facial features, get makeup techniques and try hairstyles on your own photo. Free analysis; 3 free generations plus 1 daily." },
  "/about": { title: "About newself: From Hair Inspiration to Salon Discussion", description: "How newself combines photo-based hair advice, visual try-on and practical discussion guides, with clear limits on what an AI preview can establish." },
  "/pricing": { title: "Pricing: Free Tries & Makeup and Hairstyle Credit Packs", description: "3 free generations for new accounts plus 1 free generation daily. Each makeup, hairstyle or combined preview uses one. One-time credit packs from ¥9.9 with WeChat Pay. No subscription; failed generations are refunded." },
  "/stylists": { title: "Join newself: Mainland China Stylist Recruitment", description: "Submit a private stylist application. Recruitment only; public profiles, matching, appointments and orders are not available yet." },
  "/privacy": { title: "Privacy: Photos, Results & Deletion", description: "How newself handles photos, AI processing, saved results, optional sharing and data deletion." },
  "/terms": { title: "Terms of Service: AI Hairstyle Advice", description: "Usage rules, image permissions, AI preview limitations and responsibilities when using newself." },
};

const chinesePages: Record<string, { title: string; description: string }> = {
  "": { title: "AI 形象顾问：色彩季型诊断、妆容建议与换发型", description: "newself AI 形象顾问：上传一张自拍，测出你的四季色彩季型和适合的颜色，分析脸型、眼型、眉型和唇型，获取妆容技巧、理容建议和发型推荐，并在自己的照片上试发型。分析免费，新账号赠送 3 次生成、每天再送 1 次。" },
  "/about": { title: "关于 newself：从 AI 发型推荐到理发师沟通", description: "了解 newself AI 发型顾问如何结合脸型与头发分析、发型预览和理发师沟通指南，帮助你从喜欢的发型走向适合自己的剪发方案。" },
  "/pricing": { title: "价格：免费试用与妆容、发型效果图次数包", description: "newself 新账号赠送 3 次生成，每天再送 1 次；妆容、发型和发型 + 妆容合成效果图每张用 1 次。用完可用微信支付购买次数包，¥9.9 起。没有订阅，不自动扣费，生成失败自动退回。" },
  "/stylists": { title: "理发师入驻：newself 中国大陆首批招募", description: "newself 面向中国大陆招募理发师，让你的专业成为顾客选择的理由。提交门店、擅长项目和真实作品，参与首批入驻申请；资料私有，当前尚未开放匹配、预约和接单。" },
  "/privacy": { title: "隐私政策：照片、账户与发型结果保护", description: "了解 newself 如何处理自拍、参考照片、AI 发型结果及账户资料，以及公开分享、数据删除和理发师入驻资料的隐私规则。" },
  "/terms": { title: "服务条款：AI 发型顾问的使用规则", description: "阅读 newself AI 发型顾问的服务条款，了解照片上传、生成效果、公开分享、服务限制和用户责任。AI 发型预览用于沟通参考，实际剪发方案需由理发师确认。" },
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
  const copy = topic?.[locale] ?? (locale === "zh" ? chinesePages[route] : englishPages[route]);
  const title = copy?.title ?? t("newself — AI Look Advisor");
  const description = copy?.description ?? t("Find the colors, makeup and hairstyles that suit you from one selfie.");
  const socialTitle = copy ? `${title} | newself` : title;
  const image = { url: absoluteUrl("/example-before-after.png"), width: 1536, height: 1024, alt: locale === "zh" ? "newself AI 换发型前后示例" : "newself AI hairstyle before and after example" };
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

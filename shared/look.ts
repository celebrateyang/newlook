import { z } from "zod";

/** Version of the look report rules: palette, makeup library and confidence caps. */
export const LOOK_RULES_VERSION = "look-report-v1";

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

export type PaletteColor = { id: string; hex: string; name: string; nameZh: string };

/** Fixed season palettes. The model may only choose colors from these lists, so it cannot invent color values. */
export const SEASON_PALETTES: Record<Season, readonly PaletteColor[]> = {
  spring: [
    { id: "spring-coral", hex: "#F88379", name: "Coral", nameZh: "珊瑚橙" },
    { id: "spring-apricot", hex: "#FBCEB1", name: "Apricot", nameZh: "杏桃色" },
    { id: "spring-golden-yellow", hex: "#F6C445", name: "Golden yellow", nameZh: "暖金黄" },
    { id: "spring-apple-green", hex: "#8DB600", name: "Apple green", nameZh: "嫩苹果绿" },
    { id: "spring-warm-turquoise", hex: "#40C9B5", name: "Warm turquoise", nameZh: "暖绿松石" },
    { id: "spring-sky-blue", hex: "#6CB4EE", name: "Clear sky blue", nameZh: "晴空蓝" },
    { id: "spring-ivory", hex: "#FFF5DC", name: "Warm ivory", nameZh: "暖象牙白" },
    { id: "spring-light-camel", hex: "#C69C6D", name: "Light camel", nameZh: "浅驼色" },
    { id: "spring-peach", hex: "#FFB38A", name: "Peach", nameZh: "蜜桃粉" },
    { id: "spring-tomato", hex: "#F0503C", name: "Tomato red", nameZh: "番茄红" },
    { id: "spring-golden-brown", hex: "#B5835A", name: "Golden brown", nameZh: "浅金棕" },
    { id: "spring-bright-orange", hex: "#FF8C3A", name: "Bright orange", nameZh: "鲜橙色" },
    { id: "spring-mint", hex: "#98E2C6", name: "Mint", nameZh: "薄荷绿" },
    { id: "spring-warm-violet", hex: "#9C7BC0", name: "Warm violet", nameZh: "暖紫罗兰" },
  ],
  summer: [
    { id: "summer-rose-pink", hex: "#E8A0BF", name: "Rose pink", nameZh: "玫瑰粉" },
    { id: "summer-lavender", hex: "#B8A6D9", name: "Lavender", nameZh: "薰衣草紫" },
    { id: "summer-dusty-blue", hex: "#8FA9C7", name: "Dusty blue", nameZh: "雾霾蓝" },
    { id: "summer-mauve", hex: "#D8B4B8", name: "Mauve pink", nameZh: "灰粉色" },
    { id: "summer-blue-grey", hex: "#7A8FA6", name: "Blue grey", nameZh: "蓝灰色" },
    { id: "summer-sage", hex: "#9FBFB0", name: "Grey sage", nameZh: "灰绿色" },
    { id: "summer-soft-white", hex: "#F4F4F2", name: "Soft white", nameZh: "柔白色" },
    { id: "summer-cocoa", hex: "#9C8B85", name: "Rose cocoa", nameZh: "玫瑰可可" },
    { id: "summer-berry", hex: "#9B5A86", name: "Soft berry", nameZh: "莓果紫" },
    { id: "summer-soft-navy", hex: "#4A5D7E", name: "Soft navy", nameZh: "浅海军蓝" },
    { id: "summer-watermelon", hex: "#E0607E", name: "Cool watermelon", nameZh: "冷西瓜红" },
    { id: "summer-grey-violet", hex: "#A795AE", name: "Grey violet", nameZh: "灰紫色" },
    { id: "summer-powder-blue", hex: "#A7C7E7", name: "Powder blue", nameZh: "粉蓝色" },
    { id: "summer-rosewood", hex: "#C98B8B", name: "Rosewood", nameZh: "豆沙粉" },
  ],
  autumn: [
    { id: "autumn-brick", hex: "#B04A3A", name: "Brick red", nameZh: "砖红色" },
    { id: "autumn-pumpkin", hex: "#D2691E", name: "Pumpkin", nameZh: "南瓜橙" },
    { id: "autumn-mustard", hex: "#D4A017", name: "Mustard", nameZh: "芥末黄" },
    { id: "autumn-olive", hex: "#6B7B3A", name: "Olive", nameZh: "橄榄绿" },
    { id: "autumn-forest", hex: "#2F4F3A", name: "Forest green", nameZh: "墨绿色" },
    { id: "autumn-caramel", hex: "#A0522D", name: "Caramel", nameZh: "焦糖棕" },
    { id: "autumn-camel", hex: "#C19A6B", name: "Camel", nameZh: "驼色" },
    { id: "autumn-cream", hex: "#F1E3C8", name: "Warm cream", nameZh: "奶油米" },
    { id: "autumn-rust", hex: "#B7410E", name: "Rust", nameZh: "铁锈橙" },
    { id: "autumn-teal", hex: "#2E6E6A", name: "Deep teal", nameZh: "深青色" },
    { id: "autumn-wine-brown", hex: "#7B2E2E", name: "Wine brown", nameZh: "酒红棕" },
    { id: "autumn-khaki", hex: "#B8A57A", name: "Khaki", nameZh: "卡其色" },
    { id: "autumn-chocolate", hex: "#5C3A21", name: "Chocolate", nameZh: "巧克力棕" },
    { id: "autumn-bronze", hex: "#B08D57", name: "Bronze", nameZh: "古铜金" },
  ],
  winter: [
    { id: "winter-pure-white", hex: "#FFFFFF", name: "Pure white", nameZh: "纯白色" },
    { id: "winter-black", hex: "#111111", name: "Black", nameZh: "黑色" },
    { id: "winter-true-red", hex: "#C8102E", name: "True red", nameZh: "正红色" },
    { id: "winter-royal-blue", hex: "#1F4E9E", name: "Royal blue", nameZh: "宝蓝色" },
    { id: "winter-emerald", hex: "#00875A", name: "Emerald", nameZh: "祖母绿" },
    { id: "winter-icy-pink", hex: "#F5C6D6", name: "Icy pink", nameZh: "冰粉色" },
    { id: "winter-magenta", hex: "#B0186F", name: "Magenta", nameZh: "紫红色" },
    { id: "winter-navy", hex: "#1B2A4A", name: "Navy", nameZh: "藏青色" },
    { id: "winter-icy-blue", hex: "#CFE8F5", name: "Icy blue", nameZh: "冰蓝色" },
    { id: "winter-charcoal", hex: "#36454F", name: "Charcoal", nameZh: "炭灰色" },
    { id: "winter-burgundy", hex: "#7A1F3D", name: "Burgundy", nameZh: "酒红色" },
    { id: "winter-deep-purple", hex: "#4B2A7B", name: "Deep purple", nameZh: "深紫色" },
    { id: "winter-lemon-ice", hex: "#F3F09A", name: "Icy lemon", nameZh: "冰柠檬黄" },
    { id: "winter-fuchsia", hex: "#E0218A", name: "Fuchsia", nameZh: "亮玫红" },
  ],
};

export const ALL_PALETTE_COLORS = SEASONS.flatMap(season => SEASON_PALETTES[season]);
export const PALETTE_COLOR_IDS = ALL_PALETTE_COLORS.map(color => color.id) as [string, ...string[]];
export function paletteColor(id: string) { return ALL_PALETTE_COLORS.find(color => color.id === id); }
export function colorSeason(id: string): Season | undefined { return SEASONS.find(season => SEASON_PALETTES[season].some(color => color.id === id)); }

export type MakeupLook = {
  slug: string; name: string; nameZh: string; summary: string; summaryZh: string;
  /** Seasons whose palettes the look's default colors suit best. Used only as a hint in the prompt. */
  seasons: readonly Season[];
};

export const MAKEUP_LOOKS = [
  { slug: "barely-there", name: "Barely-there natural", nameZh: "清透伪素颜", summary: "Sheer base, natural brows and a soft lip for everyday wear.", summaryZh: "薄透底妆、原生感眉毛、淡色唇，日常通勤也不显妆感。", seasons: ["spring", "summer", "autumn", "winter"] },
  { slug: "korean-glow", name: "Korean dewy glow", nameZh: "韩系水光", summary: "Luminous base, straight soft brows and a gradient lip.", summaryZh: "水润光泽底妆、平直柔和眉、渐变咬唇。", seasons: ["spring", "summer"] },
  { slug: "japanese-fresh", name: "Japanese fresh", nameZh: "日系元气", summary: "Blush under the eyes, softly lowered liner and a peachy lip.", summaryZh: "眼下腮红、微微下垂的眼线、粉橘色唇，显得活泼有元气。", seasons: ["spring", "summer"] },
  { slug: "french-effortless", name: "French effortless", nameZh: "法式慵懒", summary: "Brushed-up brows, minimal eye makeup and a red-brown lip.", summaryZh: "自然野生眉、少量眼妆、红棕色唇，松弛不刻意。", seasons: ["autumn", "winter"] },
  { slug: "office-polished", name: "Polished office", nameZh: "通勤干练", summary: "Matte base, earthy eyeshadow and a muted rosewood lip.", summaryZh: "雾面底妆、大地色眼影、豆沙色唇，干净利落。", seasons: ["summer", "autumn"] },
  { slug: "date-flush", name: "Soft date flush", nameZh: "氛围感约会", summary: "Diffused flush, fine shimmer on the lids and a glossy lip.", summaryZh: "微醺感晕染腮红、细闪眼影、水润唇，柔和有氛围。", seasons: ["spring", "summer", "winter"] },
  { slug: "retro-hong-kong", name: "Retro Hong Kong", nameZh: "港风复古", summary: "Defined arched brows, extended liner and a classic red lip.", summaryZh: "清晰挑眉、拉长眼线、经典正红唇，复古有气场。", seasons: ["autumn", "winter"] },
  { slug: "bold-party", name: "Bold party", nameZh: "浓颜派对", summary: "Full eye makeup, contour and highlight, and a saturated lip.", summaryZh: "完整眼妆、修容与高光、饱和唇色，适合派对和拍照。", seasons: ["winter", "autumn"] },
] as const satisfies readonly MakeupLook[];

export type MakeupLookSlug = (typeof MAKEUP_LOOKS)[number]["slug"];
export const MAKEUP_LOOK_SLUGS = MAKEUP_LOOKS.map(look => look.slug) as [MakeupLookSlug, ...MakeupLookSlug[]];
export function makeupLook(slug: string) { return MAKEUP_LOOKS.find(look => look.slug === slug); }

export const BEARD_STYLES = ["clean-shaven", "light-stubble", "short-boxed", "goatee", "full-beard", "keep-current"] as const;

const text = (max = 2000) => z.string().min(1).max(max);

/** Which options suit a photo: makeup + hairstyles, or hairstyles + grooming. "unclear" shows both. */
export const LOOK_DIRECTIONS = ["feminine", "masculine", "unclear"] as const;
export type LookDirection = (typeof LOOK_DIRECTIONS)[number];

export const lookSchema = z.object({
  presentation: z.enum(LOOK_DIRECTIONS),
  photo: z.object({
    lighting: z.enum(["natural", "warm-cast", "cool-cast", "dim", "harsh", "unclear"]),
    filterSuspected: z.boolean(),
    makeup: z.enum(["none", "light", "full", "unclear"]),
    frontal: z.boolean(),
  }),
  features: z.object({
    eyeShape: z.enum(["almond", "round", "monolid", "hooded", "upturned", "downturned", "deep-set", "unclear"]),
    browShape: z.enum(["straight", "soft-arch", "high-arch", "rounded", "sparse", "unclear"]),
    lipShape: z.enum(["full", "thin", "balanced", "wide", "small", "unclear"]),
    proportions: text(),
    summary: text(),
  }),
  color: z.object({
    skinDepth: z.enum(["fair", "light", "medium", "tan", "deep", "unclear"]),
    undertone: z.enum(["cool", "warm", "neutral", "unclear"]),
    contrast: z.enum(["high", "medium", "low", "unclear"]),
    season: z.enum(["spring", "summer", "autumn", "winter", "unclear"]),
    seasonConfidence: z.enum(["low", "medium", "high"]),
    reason: text(),
    bestColors: z.array(z.enum(PALETTE_COLOR_IDS)).min(2).max(8),
    avoidColors: z.array(z.enum(PALETTE_COLOR_IDS)).max(4),
    tip: text(),
  }),
  makeup: z.object({
    recommendations: z.array(z.object({ lookSlug: z.enum(MAKEUP_LOOK_SLUGS), reason: text() })).length(3),
    tips: z.object({ base: text(), brows: text(), eyes: text(), cheeks: text(), lips: text() }),
  }),
  grooming: z.object({ brows: text(), beard: z.enum(BEARD_STYLES), beardReason: text(), skincare: text() }),
});
export type LookReport = z.infer<typeof lookSchema>;
export type Presentation = "feminine" | "masculine";

/** Photo conditions under which a color season from one selfie is unreliable. */
export function photoLimitsColor(photo: LookReport["photo"]) {
  return photo.lighting !== "natural" || photo.filterSuspected || photo.makeup === "full" || !photo.frontal;
}

/**
 * Deterministic clean-up after the model: keeps best colors inside the chosen season's palette,
 * keeps avoided colors outside it, removes duplicates and caps confidence when the photo is unreliable.
 */
export function normalizeLook(raw: unknown): LookReport {
  const draft = z.object({ color: z.object({ season: z.string(), bestColors: z.array(z.string()), avoidColors: z.array(z.string()) }).passthrough() }).passthrough().parse(raw);
  const season = SEASONS.find(item => item === draft.color.season);
  const unique = (ids: string[]) => [...new Set(ids)].filter(id => paletteColor(id));
  let best = unique(draft.color.bestColors).filter(id => !season || colorSeason(id) === season).slice(0, 8);
  if (season && best.length < 4) best = [...best, ...SEASON_PALETTES[season].map(color => color.id).filter(id => !best.includes(id))].slice(0, 6);
  const avoid = unique(draft.color.avoidColors).filter(id => !best.includes(id) && (!season || colorSeason(id) !== season)).slice(0, 4);
  const look = lookSchema.parse({ ...draft, color: { ...draft.color, bestColors: best, avoidColors: avoid } });
  if (photoLimitsColor(look.photo) || look.color.season === "unclear") look.color.seasonConfidence = "low";
  return look;
}

/**
 * The advice set for one photo: the owner's choice for it, else the quick check, else the full report.
 * The quick check wins over the report so the options do not change while someone is already trying looks.
 * Undefined means nothing has answered yet; "unclear" means the photo does not say, so both options are offered.
 */
export function photoDirection({ chosen, detected, report }: { chosen?: Presentation; detected?: LookDirection; report?: LookDirection }): LookDirection | undefined {
  if (chosen) return chosen;
  if (detected && detected !== "unclear") return detected;
  return report ?? detected;
}

import { makeupLook, type MakeupLookSlug } from "../../../shared/look";

/** Step-by-step tutorials per makeup look: product type, color family and finish only, never brands or shade numbers. */
export type MakeupArea = "base" | "brows" | "eyes" | "cheeks" | "lips";
type Step = { en: string; zh: string };

export const MAKEUP_AREAS: MakeupArea[] = ["base", "brows", "eyes", "cheeks", "lips"];
export const MAKEUP_AREA_LABELS: Record<MakeupArea, { en: string; zh: string }> = {
  base: { en: "Base", zh: "底妆" },
  brows: { en: "Brows", zh: "眉毛" },
  eyes: { en: "Eyes", zh: "眼妆" },
  cheeks: { en: "Cheeks", zh: "腮红" },
  lips: { en: "Lips", zh: "唇妆" },
};

const TUTORIALS: Record<MakeupLookSlug, Record<MakeupArea, Step>> = {
  "barely-there": {
    base: { en: "Sheer skin tint or tinted moisturiser only where needed; spot-conceal redness.", zh: "只在需要的地方用轻薄的素颜霜或有色隔离，局部遮一下泛红。" },
    brows: { en: "Brow pencil one shade lighter than your hair, short hair-like strokes, then a clear brow gel.", zh: "用比发色浅一度的眉笔，一根根补出毛流感，再刷透明眉胶。" },
    eyes: { en: "A wash of soft taupe matte shadow on the lid; one coat of brown mascara.", zh: "眼皮薄薄扫一层灰棕色哑光眼影，刷一层棕色睫毛膏。" },
    cheeks: { en: "A cream blush close to your natural flush, tapped on lightly.", zh: "选接近自然好气色的膏状腮红，轻轻拍开。" },
    lips: { en: "A sheer tinted balm close to your own lip color.", zh: "接近自己唇色的有色润唇膏，薄涂即可。" },
  },
  "korean-glow": {
    base: { en: "Hydrating primer, then a luminous light-coverage foundation; liquid highlighter on cheekbones and nose bridge.", zh: "先用保湿妆前乳，再上光泽感轻薄粉底；颧骨和鼻梁点液体高光。" },
    brows: { en: "Straight, soft brows: fill the lower edge with a pencil and keep the tail flat.", zh: "平直柔和的眉形：用眉笔补下沿，眉尾保持平直。" },
    eyes: { en: "Peach-beige shimmer on the lid, a touch of light shimmer at the inner corner, tight-line the upper lashes.", zh: "眼皮铺蜜桃米色细闪，内眼角点一点亮片，内眼线填满睫毛根部。" },
    cheeks: { en: "Soft pink-peach cream blush on the apples of the cheeks.", zh: "苹果肌处用粉桃色膏状腮红。" },
    lips: { en: "Rosy-coral tint in the center of the lips, blended outward with a fingertip for a gradient.", zh: "玫瑰珊瑚色唇釉点在唇中，用指腹向外晕开成咬唇渐变。" },
  },
  "japanese-fresh": {
    base: { en: "Light satin foundation; keep it thin so the skin still shows.", zh: "轻薄的缎光粉底，薄涂保留皮肤本身的质感。" },
    brows: { en: "Soft, slightly rounded natural brows in a warm brown.", zh: "暖棕色、略带弧度的自然眉。" },
    eyes: { en: "Warm pink-brown shadow; a short brown liner that dips slightly down at the outer corner.", zh: "暖粉棕眼影；眼尾画一小段略微下垂的棕色眼线。" },
    cheeks: { en: "Rosy-pink blush placed high, right under the eyes, across the cheeks.", zh: "粉色腮红打在眼睛正下方、横向扫过脸颊，位置偏高。" },
    lips: { en: "A juicy peach-pink gloss or tint.", zh: "水润的粉橘色唇蜜或唇釉。" },
  },
  "french-effortless": {
    base: { en: "Very thin foundation or none; conceal only where needed so freckles and skin show.", zh: "粉底很薄甚至不用，只遮必要的地方，保留雀斑和皮肤本身。" },
    brows: { en: "Brush brows up with a tinted gel for a fluffy, natural shape.", zh: "用有色眉胶向上梳，做出蓬松的野生眉。" },
    eyes: { en: "Smudge a brown pencil along the upper lash line; mascara on the top lashes.", zh: "棕色眼线笔沿上睫毛根部晕开，只刷上睫毛。" },
    cheeks: { en: "A hint of warm blush, blended up toward the temples.", zh: "一点暖调腮红，向太阳穴方向晕开。" },
    lips: { en: "Red-brown matte lipstick dabbed on and blurred at the edges with a finger.", zh: "红棕色哑光口红点涂，用手指把唇边晕开。" },
  },
  "office-polished": {
    base: { en: "Soft matte foundation; set the T-zone with a little powder.", zh: "柔雾哑光粉底，T 区用少量散粉定妆。" },
    brows: { en: "Neat natural brows; define the shape with a pencil and set with gel.", zh: "干净自然的眉形，用眉笔勾形再用眉胶定型。" },
    eyes: { en: "Matte taupe on the lid, a deeper earthy brown in the crease, a thin dark-brown upper liner.", zh: "眼皮铺灰棕哑光，眼窝加深大地色，画一条细的深棕上眼线。" },
    cheeks: { en: "Muted rose-beige blush, swept along the cheekbones.", zh: "低饱和的玫瑰米色腮红，沿颧骨扫开。" },
    lips: { en: "Rosewood (dusty rose-brown) satin lipstick.", zh: "豆沙色缎光口红。" },
  },
  "date-flush": {
    base: { en: "Natural radiant foundation; a soft highlight on the cheekbones.", zh: "自然光泽粉底，颧骨上方轻扫高光。" },
    brows: { en: "Softly defined brows, slightly lighter than usual.", zh: "柔和的眉形，比平时画得浅一点。" },
    eyes: { en: "Champagne-pink shimmer in the center of the lids; softly defined lashes.", zh: "眼皮中央点香槟粉细闪，睫毛轻轻刷出根根分明。" },
    cheeks: { en: "Rosy blush diffused across the cheeks and lightly over the nose bridge.", zh: "玫瑰色腮红晕染在脸颊，轻轻带过鼻梁，做出微醺感。" },
    lips: { en: "Rose-pink tint with a clear gloss on top.", zh: "玫瑰粉唇釉，再叠一层透明唇蜜。" },
  },
  "retro-hong-kong": {
    base: { en: "Even satin foundation with full coverage where needed.", zh: "均匀的缎光粉底，需要的地方加强遮盖。" },
    brows: { en: "Clearly defined arched brows: a sharper arch and a tapered tail.", zh: "清晰的挑眉：眉峰更明显，眉尾收细。" },
    eyes: { en: "Warm brown in the crease; a black winged liner extended outward; defined lashes.", zh: "眼窝晕暖棕色；黑色眼线向外拉长上扬；睫毛刷浓密。" },
    cheeks: { en: "Warm blush swept from the cheeks toward the temples.", zh: "暖调腮红从脸颊斜扫向太阳穴。" },
    lips: { en: "Classic true-red lipstick with crisp edges; line the lips first.", zh: "先用唇线笔勾边，再涂经典正红口红，唇边清晰。" },
  },
  "bold-party": {
    base: { en: "Full-coverage foundation; contour under the cheekbones and highlight the high points.", zh: "高遮盖粉底，颧骨下方修容，高点打高光。" },
    brows: { en: "Defined, filled brows set with gel.", zh: "填满并定型的清晰眉形。" },
    eyes: { en: "Deep bronze and brown smoky eye, shimmer in the center of the lids, black liner and full lashes.", zh: "深古铜和棕色烟熏眼妆，眼皮中央加亮片，黑色眼线和浓密睫毛。" },
    cheeks: { en: "A defined blush above the contour line.", zh: "在修容线上方打出明显的腮红。" },
    lips: { en: "A saturated berry lipstick, lined first.", zh: "先勾唇线，再涂饱和的莓果色口红。" },
  },
};

export function makeupTutorial(slug: string, locale: "en" | "zh") {
  const look = makeupLook(slug);
  if (!look) return undefined;
  const steps = TUTORIALS[look.slug];
  return {
    slug: look.slug,
    name: locale === "zh" ? look.nameZh : look.name,
    summary: locale === "zh" ? look.summaryZh : look.summary,
    steps: MAKEUP_AREAS.map((area) => ({ area, label: MAKEUP_AREA_LABELS[area][locale], detail: steps[area][locale] })),
  };
}

import { makeupLook, type MakeupLookSlug } from "../../../../shared/look";
import type { LandingCopy, LandingPage } from "./types";

/** What is specific to each look. The application steps come from the shared tutorials. */
type LookCopy = { query: string; intro: string; suits: readonly string[]; mistakes: readonly string[]; faq: { question: string; answer: string } };

const LOOKS: Record<MakeupLookSlug, { en: LookCopy; zh: LookCopy }> = {
  "barely-there": {
    en: {
      query: "Barely-There Natural Makeup", intro: "Barely-there makeup evens out the skin and defines the brows without looking like makeup. The trick is to use less product and leave most of your skin uncovered.",
      suits: ["Everyday wear, school, and workplaces where you want to look rested rather than made up.", "Anyone new to makeup: it needs few products and small mistakes hardly show.", "Skin with a little redness or a few marks. If you want full coverage, choose the polished office look instead."],
      mistakes: ["Covering the whole face with foundation. Conceal only the spots that bother you.", "Drawing hard brow outlines, which stand out against a bare face.", "Choosing a nude lip paler than your own lips; it can make you look tired."],
      faq: { question: "How do I make natural makeup last all day?", answer: "Keep layers thin, let moisturizer and sunscreen sink in first, and powder only the sides of the nose and the chin. Touch up with a tinted balm rather than adding more base." },
    },
    zh: {
      query: "伪素颜妆", intro: "伪素颜妆只均匀肤色、补一补眉毛，看起来像没化妆。关键是产品用得少，让大部分皮肤露出来。",
      suits: ["日常、上学，以及希望看着精神、又不想显妆的上班日。", "化妆新手：用的产品少，小失误也不明显。", "只有一点泛红或痘印的皮肤。想要高遮盖，可以改选通勤干练妆。"],
      mistakes: ["全脸上粉底。其实只遮在意的地方就够。", "眉毛画出硬边框，在素净的脸上会很突兀。", "选比自己唇色更浅的裸色口红，容易没气色。"],
      faq: { question: "伪素颜妆怎么才能不脱妆？", answer: "每层都薄涂，等面霜和防晒吸收后再上底妆，只在鼻翼和下巴少量定妆。补妆用有色润唇膏提气色，不要继续叠底妆。" },
    },
  },
  "korean-glow": {
    en: {
      query: "Korean Dewy Glow Makeup", intro: "Korean dewy makeup pairs a luminous base with straight, soft brows and a gradient lip. The glow should come from hydrated skin and a light base, with highlighter only on the high points.",
      suits: ["Normal to dry skin, which holds a dewy finish well.", "A fresh daytime look, or photos in soft light.", "Peach and coral shades lean warm. If those look orange on you, use a cooler rose for the cheeks and lips."],
      mistakes: ["Putting highlighter everywhere, which reads as oily. Keep it to the cheekbones and nose bridge.", "Skipping skin prep: a dewy base clings to dry patches.", "Starting the gradient lip at the edge. Put the color in the center and blend outward."],
      faq: { question: "Can I wear dewy makeup with oily skin?", answer: "Yes, with less of it. Use a matte or natural base on the forehead, nose and chin, and keep the shine on the cheekbones. Blot during the day before adding powder." },
    },
    zh: {
      query: "韩系水光妆", intro: "韩系水光妆是光泽底妆，配平直柔和的眉毛和渐变咬唇。水光感来自保湿到位的皮肤和轻薄底妆，高光只点在高处。",
      suits: ["中性到干性皮肤，更容易保持水润光泽。", "清新的白天妆，或者在柔光下拍照。", "蜜桃和珊瑚色偏暖。如果上脸发橘，把腮红和唇色换成偏冷的玫瑰色。"],
      mistakes: ["到处涂高光，看起来像出油。只放在颧骨和鼻梁。", "跳过妆前保湿，光泽底妆会卡在干皮上。", "咬唇从唇边开始画。应该先点在唇中，再向外晕开。"],
      faq: { question: "油皮能化水光妆吗？", answer: "可以，但光泽要少。额头、鼻子和下巴用哑光或自然妆效的底妆，只在颧骨保留光泽。白天出油时先吸油，再补散粉。" },
    },
  },
  "japanese-fresh": {
    en: {
      query: "Japanese Igari-Style Blush Makeup", intro: "This Japanese fresh look is built on blush placed high under the eyes, a softly lowered liner and a peachy lip. It is close to the style often called igari makeup: flushed, playful and light on base.",
      suits: ["Weekends, casual days and a youthful, lively mood.", "Fair to medium skin shows sheer pink easily; on deeper skin, choose a brighter, more pigmented pink or coral.", "If your cheeks are often red, use a thin layer of blush so the two do not add up."],
      mistakes: ["Placing blush on the apples of the cheeks as usual. This look needs it higher, just below the eyes.", "Making the lowered liner too long, which can make the eyes look droopy.", "Using a heavy base that hides the skin."],
      faq: { question: "What is igari makeup?", answer: "It is a Japanese style known for blush worn high under the eyes, as if you were slightly flushed. It is usually paired with a thin base, soft eyes and a juicy lip." },
    },
    zh: {
      query: "日系元气妆", intro: "日系元气妆的重点是打在眼睛下方的腮红、微微下垂的眼线和粉橘色唇。它接近常说的“宿醉妆”：红润、俏皮，底妆很薄。",
      suits: ["周末、休闲日，以及想显得活泼有朝气的时候。", "白皙到中等肤色容易显出淡粉色；肤色较深时，选更鲜明、更显色的粉或珊瑚色。", "平时脸颊容易泛红的话，腮红薄薄一层就够，避免叠得太红。"],
      mistakes: ["把腮红照常打在苹果肌。这款要更高，紧贴眼睛下方。", "下垂眼线画得太长，眼睛会显得没精神。", "底妆太厚，盖住了皮肤本身的质感。"],
      faq: { question: "宿醉妆是什么？", answer: "是一种日系妆容，特点是把腮红打在眼睛下方，像微微泛红的样子，通常搭配薄底妆、柔和的眼妆和水润唇色。" },
    },
  },
  "french-effortless": {
    en: {
      query: "French Effortless Makeup", intro: "French-style makeup keeps the skin real, brushes the brows up and lets one thing do the work: a red-brown lip with blurred edges. It should look a little imperfect.",
      suits: ["People who like one strong feature and little else.", "Freckles or visible skin texture, which this look leaves alone.", "Warm, earthy wardrobes: denim, camel, olive and brown."],
      mistakes: ["Lining the lips sharply. Dab the color on and soften the edge with a finger.", "Adding strong eyes as well, which takes away the ease.", "Leaving dry lips unprepared: matte color shows every flake."],
      faq: { question: "Which red works for a French-style lip?", answer: "Start with a red-brown or brick red for a softer look. If warm reds look orange on you, try a deeper, cooler red such as burgundy. Compare them in daylight before buying." },
    },
    zh: {
      query: "法式慵懒妆", intro: "法式妆保留皮肤本身的样子，眉毛向上梳，把重点交给一支红棕色口红，唇边微微晕开。它本来就不需要画得很完美。",
      suits: ["喜欢只突出一个重点、其他部分从简的人。", "有雀斑或皮肤纹理的人，这款妆不会刻意遮住它们。", "大地色衣橱：牛仔、驼色、橄榄绿和棕色。"],
      mistakes: ["唇线勾得太清晰。应该点涂，再用手指晕开边缘。", "同时画很重的眼妆，会失去松弛感。", "嘴唇干燥就直接上哑光口红，会显出死皮。"],
      faq: { question: "法式妆选什么红色口红？", answer: "想柔和一点，从红棕或砖红开始。如果暖红上脸发橘，可以试更深更冷的红，例如酒红。买之前在白天对比一下。" },
    },
  },
  "office-polished": {
    en: {
      query: "Polished Office Makeup", intro: "Office makeup should look neat at arm's length and still look neat at 5 p.m. This one uses a soft matte base, matte earth tones on the eyes and a rosewood lip.",
      suits: ["Workdays, interviews and presentations.", "Oily or combination skin, which gets along with a matte finish.", "Glasses wearers: a thin liner and matte lids stay clear behind lenses."],
      mistakes: ["Powdering the whole face. Set only the areas that turn shiny.", "Leaving a hard line in the crease; blend until you cannot see an edge.", "Wearing glitter or very glossy lips, which catch strong office light."],
      faq: { question: "What makeup is right for a job interview?", answer: "Choose something you have worn before and can forget about: an even base, tidy brows, thin liner and a muted lip. An interview is not the day to test a new product." },
    },
    zh: {
      query: "通勤妆", intro: "通勤妆要近看干净，到下午五点还整齐。这款用柔雾底妆、大地色哑光眼影和豆沙色口红。",
      suits: ["上班、面试和做汇报。", "油皮或混合皮，更适合哑光妆效。", "戴眼镜的人：细眼线和哑光眼影在镜片后更清爽。"],
      mistakes: ["全脸厚厚定妆。只定容易出油的地方就好。", "眼窝颜色留下明显边界，要晕到看不出界线。", "用大亮片或很亮的唇蜜，在办公室强光下容易抢眼。"],
      faq: { question: "面试适合化什么妆？", answer: "选一款你化过、化完就不用惦记的妆：均匀底妆、整洁眉毛、细眼线、低饱和唇色。面试当天不要尝试新产品。" },
    },
  },
  "date-flush": {
    en: {
      query: "Soft Date Makeup", intro: "Soft date makeup is a diffused flush across the cheeks and nose, a point of shimmer on the lids and a glossy lip. It is made for close distance and warm, low light.",
      suits: ["Dinners, dates and evening gatherings.", "Dim or warm lighting, where fine shimmer and gloss show up nicely.", "People who find full evening makeup too much."],
      mistakes: ["Carrying strong blush over the nose. Use only what is left on the brush.", "Covering the whole lid in glitter; one point in the center is enough.", "Choosing a thick, sticky gloss if you will be eating. Use a tint underneath so color stays."],
      faq: { question: "How do I keep a glossy lip through dinner?", answer: "Apply a lip tint first and let it set, then add clear gloss. When the gloss wears off, the color remains and you only need to reapply the top layer." },
    },
    zh: {
      query: "约会氛围感妆", intro: "约会氛围感妆是脸颊到鼻梁的晕染腮红、眼皮中央的一点细闪，加上水润唇色，适合近距离和偏暖、偏暗的灯光。",
      suits: ["晚餐、约会和晚上的小聚。", "灯光偏暗偏暖的地方，细闪和唇部光泽更好看。", "觉得完整晚宴妆太隆重的人。"],
      mistakes: ["鼻梁上的腮红太重。用刷子上剩下的余粉带过就行。", "整个眼皮都铺亮片，中央一点就够。", "要吃饭却用又厚又黏的唇蜜。先涂唇釉打底，颜色更不容易掉光。"],
      faq: { question: "约会吃饭时怎么保持唇妆？", answer: "先涂唇釉，等它成膜，再叠透明唇蜜。唇蜜掉了，底下的颜色还在，只要补最上面一层。" },
    },
  },
  "retro-hong-kong": {
    en: {
      query: "Retro Hong Kong Makeup", intro: "Retro Hong Kong makeup takes its cue from 1980s and 1990s Hong Kong cinema: defined arched brows, an extended liner and a classic red lip. Brows and lips lead, and the rest stays clean.",
      suits: ["Photos, parties and vintage outfits.", "People who like contrast. If you usually wear little makeup, lower the strength of the brows first.", "Wavy hair or a deep side part, which complete the period feel."],
      mistakes: ["Making the brows both dark and thick. Keep the shape clear and the front softer.", "Letting the red lip bleed. Line first, then fill in.", "Adding heavy blush, which competes with the lips."],
      faq: { question: "What hairstyle goes with retro Hong Kong makeup?", answer: "Loose waves with volume and a side part are the classic match. A long bob also works for a more modern version. You can combine a hairstyle and this makeup look in one image on newself." },
    },
    zh: {
      query: "港风复古妆", intro: "港风复古妆的灵感来自八九十年代的香港电影：清晰挑眉、拉长眼线和经典红唇。眉和唇是主角，其他部分保持干净。",
      suits: ["拍照、派对和复古穿搭。", "喜欢强对比的人。平时妆很淡的话，先把眉毛画浅一点。", "大波浪或大侧分，更有年代感。"],
      mistakes: ["眉毛又黑又粗。眉形要清楚，眉头要柔和。", "红唇晕出边界。先勾唇线，再填满颜色。", "腮红太重，和红唇抢重点。"],
      faq: { question: "港风妆配什么发型？", answer: "有蓬松感的大波浪加侧分最经典，想现代一点可以配长波波头。在 newself 里，可以把一款发型和这款妆容合成到一张图里看。" },
    },
  },
  "bold-party": {
    en: {
      query: "Bold Party Makeup", intro: "Bold party makeup uses everything: a full base, contour, a bronze smoky eye and a saturated berry lip. It is designed for dim rooms and flash photography, so it will look strong in a bathroom mirror.",
      suits: ["Parties, performances and night events.", "Flash photos, where lighter makeup tends to disappear.", "People comfortable blending eyeshadow. It takes the most time and practice of the eight looks."],
      mistakes: ["Doing the base before the eyes. Dark shadow falls, so finish the eyes first and clean up underneath.", "Using a contour color that is too warm, which turns orange.", "Not checking it with flash. Some powders look white in photos."],
      faq: { question: "How do I tone down bold party makeup?", answer: "Keep either the eyes or the lips at full strength. Swap the smoky eye for a bronze wash, or the berry lip for a rosewood one, and leave out the contour." },
    },
    zh: {
      query: "浓颜派对妆", intro: "浓颜派对妆火力全开：完整底妆、修容、古铜烟熏眼和饱和的莓果唇。它是为昏暗场地和闪光灯准备的，在家照镜子会觉得偏浓。",
      suits: ["派对、演出和夜间活动。", "用闪光灯拍照，淡妆在这种光下容易看不出来。", "会晕染眼影的人。它是八款里最费时间、最需要练习的一款。"],
      mistakes: ["先上底妆再画眼睛。深色眼影会掉粉，应该先画眼妆，再清理眼下。", "修容颜色太暖，上脸会发橘。", "出门前没用闪光灯试拍。有些散粉在照片里会泛白。"],
      faq: { question: "浓颜妆怎么化得淡一点？", answer: "眼妆和唇妆只保留一个重点。把烟熏换成一层古铜色，或把莓果唇换成豆沙色，再省掉修容。" },
    },
  },
};

function copy(slug: MakeupLookSlug, locale: "en" | "zh"): LandingCopy {
  const { query, intro, suits, mistakes, faq } = LOOKS[slug][locale], look = makeupLook(slug)!;
  return locale === "zh" ? {
    title: `${query}怎么画：分步教程与 AI 试妆`, h1: `${query}怎么画`,
    description: `${look.summaryZh}查看${query}的五步画法、适合谁和常见错误，并上传自拍看看自己的效果。`,
    intro,
    sections: [{ heading: "适合谁、什么场合", items: suits }, { heading: "容易出错的地方", items: mistakes }],
    faqs: [faq, { question: `怎么看${query}适不适合我？`, answer: `上传一张正面自拍，选择“${look.nameZh}”，就能在自己的照片上看到效果并和原图对比。新账号送 3 次，每天再送 1 次；效果图仅供参考，实际效果取决于产品和手法。` }],
  } : {
    title: `${query}: Steps and AI Try-On`, h1: `How to do ${query}`,
    description: `${look.summary} See the five steps, who it suits and common mistakes, then try the look on your own selfie.`,
    intro,
    sections: [{ heading: "Who it suits and when to wear it", items: suits }, { heading: "Common mistakes", items: mistakes }],
    faqs: [faq, { question: "How can I see this look on my own face?", answer: `Upload a front-facing selfie to newself and choose "${look.name}". You can compare the preview with your original photo. New accounts get 3 previews, then 1 more each day. A preview is a guide; your result depends on your products and technique.` }],
  };
}

export const MAKEUP_LOOK_PAGES: readonly LandingPage[] = (Object.keys(LOOKS) as MakeupLookSlug[]).map(slug => {
  const look = makeupLook(slug)!;
  return {
    route: `/makeup/${slug}`, kind: "makeup-look", parent: "/makeup-try-on", label: { en: look.name, zh: look.nameZh },
    image: { src: `/images/makeup/${slug}-v1.webp`, size: 768, alt: { en: `AI example of the ${look.name} makeup look on a fictional model`, zh: `虚构模特的${look.nameZh}妆 AI 示例` } },
    en: copy(slug, "en"), zh: copy(slug, "zh"),
  };
});

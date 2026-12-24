import { STARTER_HAIRSTYLES } from "@/lib/hairstyles/catalog";
import { MAKEUP_LOOKS } from "../../../../shared/look";
import type { LandingPage } from "./types";

const hairstyleCount = STARTER_HAIRSTYLES.length, makeupCount = MAKEUP_LOOKS.length;

export const TOOL_PAGES: readonly LandingPage[] = [
  {
    route: "/hairstyle-try-on", kind: "hairstyle", label: { en: "AI hairstyle try-on", zh: "AI 换发型" },
    image: { src: "/images/hairstyles/catalog/long-bob-v1.webp", size: 768, alt: { en: "AI image of a fictional model with a long bob", zh: "虚构模特的长波波头 AI 图" } },
    styles: [
      { slug: "long-bob", en: "A shorter shape that can still be tied back.", zh: "想剪短，又想留出能扎起来的长度。" },
      { slug: "curtain-bangs", en: "A visible change without losing length.", zh: "不动整体长度，也能看出变化。" },
      { slug: "wolf-cut", en: "Strong layers; check how much styling you will do.", zh: "层次明显，先想好愿意花多少时间打理。" },
      { slug: "pixie-cut", en: "Hard to undo, so worth previewing first.", zh: "剪了很难反悔，更值得先看效果。" },
      { slug: "textured-crop", en: "Short sides with texture on top.", zh: "两侧短，头顶有纹理。" },
      { slug: "two-block", en: "A longer rounded top over compact sides.", zh: "头顶偏长偏圆，两侧收紧。" },
      { slug: "side-part-taper", en: "A tidy shape for work.", zh: "干净利落，适合上班。" },
      { slug: "buzz-cut", en: "See it before the clippers come out.", zh: "推之前先看看自己的样子。" },
    ],
    en: {
      title: "AI Hairstyle Try-On: Try Haircuts With Your Own Picture", h1: "Try on hairstyles with your own picture",
      description: `Upload a selfie and see haircuts on your own photo. ${hairstyleCount} women's and men's styles, bangs, bobs, layers and fades, plus a guide for your stylist.`,
      intro: `newself puts a new hairstyle on your own selfie, so you can judge a cut before you book it. Choose from ${hairstyleCount} women's and men's styles or use a reference photo, compare the result with your original, and take a guide to your stylist.`,
      sections: [
        { heading: "How to try on a hairstyle", items: ["Upload a clear, front-facing selfie with your hair and hairline visible.", "Pick a style from the recommendations or the full library, or upload a photo of a haircut you like.", "Compare the preview with your original photo.", "Open the stylist guide and discuss length, layers, bangs and upkeep before cutting."] },
        { heading: "What to judge in the preview", items: ["Length first: look at where the ends sit against your jaw, neck and collarbone.", "Bangs next: check how much forehead you want covered, and whether you would style them every day.", "Volume last: it depends most on your real density and texture, so treat it as the least certain part."] },
        { heading: "What a preview cannot tell you", body: "A photo does not show how thick your hair really is, how much a curl shrinks when dry, or what past coloring and perms have done to it. The preview is a starting point for a conversation; your stylist decides what is realistic after seeing your hair." },
      ],
      faqs: [
        { question: "Is the hairstyle try-on free?", answer: "You can start free. A new account gets 3 previews plus 1 more each day, and one hairstyle preview uses one. A preview that fails is refunded. After that, one-time credit packs are optional; there is no subscription." },
        { question: "Can I try a haircut from a photo I found?", answer: "Yes. Upload your selfie and a reference photo you have permission to use. newself aims to copy the shape, length, bangs, layers and texture, not the other person's face. Copying the hair color is optional and off by default." },
        { question: "Does it work for men's haircuts?", answer: "Yes. The library includes men's styles such as the textured crop, two block, side part with taper, crew cut, buzz cut, undercut and curly taper, along with braids and locs." },
        { question: "Will the preview still look like me?", answer: "It is meant to change only the hair and keep your features, expression and framing. AI can still drift, so compare it with your original photo before relying on it." },
      ],
    },
    zh: {
      title: "AI 换发型：上传照片在线试发型", h1: "上传自己的照片，在线试发型",
      description: `上传一张自拍，直接看新发型在自己脸上的效果。${hairstyleCount} 款男女发型可选，也能用参考图，还附带给理发师看的沟通指南。`,
      intro: `newself 把新发型放到你自己的自拍上，剪之前先看效果。可以从 ${hairstyleCount} 款男女发型里选，也可以上传参考图；和原图对比后，带着沟通指南去找理发师。`,
      sections: [
        { heading: "怎么试发型", items: ["上传一张清晰的正面自拍，露出头发和发际线。", "从推荐或发型库里选一款，或者上传你喜欢的发型照片。", "把效果图和原图放在一起对比。", "打开理发师沟通指南，剪之前先聊好长度、层次、刘海和打理方式。"] },
        { heading: "看效果图时重点看什么", items: ["先看长度：发尾落在下巴、脖子还是锁骨。", "再看刘海：额头想遮多少，每天愿不愿意打理。", "最后看蓬松度：它最受真实发量和发质影响，也最不确定。"] },
        { heading: "效果图看不出什么", body: "照片看不出真实发量、卷发干后会缩多少，也看不出以前烫染留下的影响。效果图适合用来开始沟通，能不能做到，要由理发师看过头发再判断。" },
      ],
      faqs: [
        { question: "在线试发型免费吗？", answer: "可以免费开始。新账号送 3 次，之后每天再送 1 次，每张发型效果图用 1 次，生成失败自动退回。用完后可以自愿购买次数包，没有订阅。" },
        { question: "可以用网上看到的发型照片来试吗？", answer: "可以。上传自拍和一张你有权使用的参考照片，newself 会尽量迁移发型的轮廓、长度、刘海、层次和纹理，不复制对方的脸。发色默认不复制，需要时可以自己打开。" },
        { question: "男生能试吗？", answer: "能。发型库里有纹理短碎发、两段式、侧分渐层、平头、寸头、底削、卷发渐层等男士发型，也有编发和脏辫。" },
        { question: "换完发型还像我吗？", answer: "目标是只改头发，保留你的五官、表情和构图。AI 仍可能有偏差，请和原图对比后再做决定。" },
      ],
    },
  },
  {
    route: "/color-analysis", kind: "color", label: { en: "AI color analysis", zh: "四季色彩测试" },
    image: { src: "/images/examples/feminine-original-v1.webp", size: 720, alt: { en: "Example selfie of a fictional model in even light, without makeup", zh: "虚构模特的示例自拍：光线均匀、素颜" } },
    en: {
      title: "Free AI Color Analysis: Find Your Season From a Selfie", h1: "Find your color season from a selfie",
      description: "Upload a selfie for a free AI color analysis. See whether you lean spring, summer, autumn or winter, and which clothing and makeup colors suit you.",
      intro: "newself estimates your color season from one selfie: spring, summer, autumn or winter. It looks at undertone, depth and contrast, then shows colors that tend to suit you, colors to use with care, and how confident it is. The analysis is free.",
      sections: [
        { heading: "What the four seasons mean", items: ["Spring: warm and clear. Coral, apricot and warm turquoise tend to look fresh.", "Summer: cool and soft. Rose pink, dusty blue and lavender blend in gently.", "Autumn: warm and deep. Brick, olive and camel look rich rather than heavy.", "Winter: cool and high contrast. True red, royal blue and pure white hold their own."] },
        { heading: "How to take a photo that gives a fair result", items: ["Stand facing a window in daylight. Yellow bulbs make skin look warmer than it is.", "Turn off beauty filters and take off heavy makeup.", "Avoid a brightly colored top or wall, which reflects onto your face."] },
        { heading: "How to check the result yourself", body: "Hold two fabrics under your chin in daylight, one warm and one cool, such as cream and pure white. The better one makes your skin look even; the other tends to bring out shadows or redness. If your own test disagrees with the photo result, trust the test." },
      ],
      faqs: [
        { question: "How accurate is color analysis from a photo?", answer: "It is an estimate. Lighting, camera processing, filters and makeup all change how skin looks in a photo, so newself shows how confident the result is. Treat it as styling guidance; an in-person draping session can compare fabrics directly." },
        { question: "Is the color analysis really free?", answer: "Yes. Analyses do not use preview credits. You need to sign in, and you can run up to 3 a day." },
        { question: "What do I get besides my season?", answer: "A palette of suggested colors, colors to use with care, and notes on your features. You can then try makeup looks or hairstyles on the same photo." },
        { question: "What if I seem to be between two seasons?", answer: "That is common, especially with neutral undertones. Start with the colors you like in the suggested palette and compare them in daylight. A season is a shortcut for choosing colors, not a rule." },
      ],
    },
    zh: {
      title: "四季色彩测试：一张自拍免费测肤色冷暖", h1: "一张自拍，测出你的四季色彩",
      description: "上传自拍免费做 AI 色彩测试，看看你偏春、夏、秋、冬哪一季，以及哪些衣服、口红和眼影颜色更衬你。",
      intro: "newself 根据一张自拍，判断你偏春、夏、秋、冬哪一种色彩季型。它会看肤色冷暖、深浅和五官对比度，给出更衬你的颜色、需要慎用的颜色，并标明把握程度。分析免费。",
      sections: [
        { heading: "四种季型分别是什么", items: ["春季型：暖而明亮，珊瑚橙、杏桃色、暖绿松石显得有朝气。", "夏季型：冷而柔和，玫瑰粉、雾霾蓝、薰衣草紫不抢脸。", "秋季型：暖而浓郁，砖红、橄榄绿、驼色有质感又不沉闷。", "冬季型：冷而对比强，正红、宝蓝、纯白也撑得住。"] },
        { heading: "怎么拍才测得更准", items: ["白天面对窗户拍。黄色灯光会让皮肤显得偏暖。", "关掉美颜，卸掉浓妆。", "别穿颜色很亮的上衣，也别靠近彩色墙面，反光会影响脸色。"] },
        { heading: "自己怎么验证", body: "白天把一冷一暖两块布放在下巴下面比，例如奶油白和纯白。合适的那块会让肤色看起来更均匀，不合适的容易显出阴影或泛红。如果和照片结果不一致，以自己的对比为准。" },
      ],
      faqs: [
        { question: "用照片测色彩季型准吗？", answer: "这是估计。光线、相机处理、滤镜和妆容都会改变照片里的肤色，所以 newself 会标明把握程度。结果适合当穿搭和化妆参考；线下用色布比对，可以直接看到差别。" },
        { question: "色彩测试真的免费吗？", answer: "免费，不扣效果图次数。需要登录，每天最多分析 3 次。" },
        { question: "除了季型还能看到什么？", answer: "会看到推荐色、慎用色和五官特点，之后还可以用同一张照片试妆容或试发型。" },
        { question: "感觉自己介于两个季型之间怎么办？", answer: "很常见，中性皮更容易这样。先从推荐色里挑自己喜欢的，在白天对比。季型只是帮你更快选颜色，不是规定。" },
      ],
    },
  },
  {
    route: "/makeup-try-on", kind: "makeup", label: { en: "Virtual makeup try-on", zh: "AI 试妆" },
    image: { src: "/images/makeup/korean-glow-v1.webp", size: 768, alt: { en: "AI example of Korean dewy glow makeup on a fictional model", zh: "虚构模特的韩系水光妆 AI 示例" } },
    en: {
      title: "Virtual Makeup Try-On: See Makeup on Your Own Photo", h1: "Try makeup on your own photo",
      description: `Upload a selfie to try ${makeupCount} full makeup looks on your own face, from barely-there to bold party, then follow the steps for each one.`,
      intro: `newself shows a complete makeup look on your own selfie, not a single lipstick filter. There are ${makeupCount} looks, from barely-there to bold party. Each result comes with steps for base, brows, eyes, cheeks and lips, so you can do it yourself.`,
      sections: [
        { heading: "How to try makeup on your photo", items: ["Upload a front-facing selfie in daylight, bare-faced or with light makeup.", "Pick one of the looks your report recommends, or any other look.", "Compare the preview with your original photo.", "Follow the steps on the result page. You can also combine the look with a hairstyle."] },
        { heading: "How to choose a look", items: ["Start with the occasion: a normal workday, a date or a party.", "Then the time you have. Barely-there needs the fewest products; bold party needs the most.", "Then color. Compare warm and cool lip colors in daylight and keep the one that evens out your skin."] },
        { heading: "What the preview does not show", body: "It does not show how a specific product or shade will look or wear on your skin. The steps name product types and color families, not brands. Patch-test anything new before using it on your whole face." },
      ],
      faqs: [
        { question: "Is the makeup try-on free?", answer: "You can start free: 3 previews for a new account, then 1 more each day. Each makeup preview uses one, and failed previews are refunded." },
        { question: "Will it change my face shape or smooth my skin?", answer: "It is instructed not to. The preview should change only the color and finish of makeup, without slimming your face, enlarging your eyes or blurring your skin. AI can still drift, so compare it with your original." },
        { question: "Can I try one specific lipstick shade?", answer: "No. newself previews complete looks rather than individual products or shades. For one shade, a brand's own try-on tool or a test on your skin is more useful." },
        { question: "Can I see makeup and a new hairstyle together?", answer: "Yes. Try one of each, then combine them in a single image. The combined image uses one more preview." },
      ],
    },
    zh: {
      title: "AI 试妆：上传照片在线试妆容", h1: "在自己的照片上试妆容",
      description: `上传自拍，在自己脸上试 ${makeupCount} 款完整妆容，从伪素颜到浓颜派对妆，每款都有分步化妆方法。`,
      intro: `newself 在你的自拍上展示一整套妆容，不只是换个口红颜色。目前有 ${makeupCount} 款，从清透伪素颜到浓颜派对。每张效果图都附带底妆、眉、眼、颊、唇的步骤，照着就能化。`,
      sections: [
        { heading: "怎么在照片上试妆", items: ["白天拍一张正面自拍，素颜或淡妆。", "从报告推荐的妆容里选，也可以选其他任意一款。", "把效果图和原图对比。", "按结果页的步骤化妆，也可以再和一款发型合成。"] },
        { heading: "怎么选妆容", items: ["先看场合：平时上班、约会，还是派对。", "再看时间：伪素颜用的产品最少，浓颜派对最多。", "最后看颜色：白天对比冷暖两支口红，留下让肤色更均匀的那支。"] },
        { heading: "效果图看不出什么", body: "它不代表某个具体产品或色号上脸的样子，也看不出持妆效果。步骤里只写品类和色系，不写品牌。新产品上全脸前，先在小范围试用。" },
      ],
      faqs: [
        { question: "AI 试妆免费吗？", answer: "可以免费开始：新账号送 3 次，之后每天再送 1 次。每张妆容效果图用 1 次，生成失败自动退回。" },
        { question: "会不会瘦脸、磨皮？", answer: "生成时要求只改妆容的颜色和质感，不瘦脸、不放大眼睛、不磨皮。AI 仍可能有偏差，请和原图对比。" },
        { question: "能试某一支口红的色号吗？", answer: "不能。newself 展示的是整套妆容，不是单个产品或色号。只想看一个色号，用品牌自己的试色工具或直接试色更合适。" },
        { question: "能同时看妆容和新发型吗？", answer: "可以。各试一款，再合成到一张图里，合成图另用 1 次。" },
      ],
    },
  },
];

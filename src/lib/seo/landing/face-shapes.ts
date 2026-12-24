import type { StarterHairstyleSlug } from "@/lib/hairstyles/catalog";
import type { LandingCopy, LandingPage } from "./types";

type ShapeCopy = { tell: string; intro: string; helps: readonly string[]; careful: readonly string[]; ask: string; faq: { question: string; answer: string } };
type Shape = { slug: string; en: string; zh: string; styles: readonly { slug: StarterHairstyleSlug; en: string; zh: string }[]; copy: { en: ShapeCopy; zh: ShapeCopy } };

const SHAPES: readonly Shape[] = [
  {
    slug: "round", en: "Round", zh: "圆脸",
    styles: [
      { slug: "long-bob", en: "Ends below the chin draw a longer line.", zh: "发尾落在下巴以下，线条更长。" },
      { slug: "curtain-bangs", en: "Opens the center of the forehead and covers the sides of the cheeks.", zh: "露出额头中间，遮住脸颊两侧。" },
      { slug: "collarbone-cut", en: "Length and a clean outline without width at the cheeks.", zh: "有长度，轮廓干净，脸颊处不会变宽。" },
      { slug: "short-quiff", en: "Height in front with short sides.", zh: "前额有高度，两侧短。" },
      { slug: "side-part-taper", en: "An off-center part breaks up the round outline.", zh: "偏分能打破圆润轮廓。" },
    ],
    copy: {
      en: {
        tell: "Your face is about as long as it is wide, the cheeks are the widest part, and the jaw is curved rather than angular.",
        intro: "Hairstyles that add length or height usually balance a round face: cuts that end below the chin, long curtain bangs, off-center parts, and volume at the crown instead of the cheeks.",
        helps: ["Keep the ends below the chin or above the cheekbone, so they do not stop at the widest point.", "Add height at the crown and keep the sides closer to the head.", "Let the front pieces fall past the cheekbones, which narrows the visible width."],
        careful: ["A chin-length bob that curves inward can repeat the round outline. Ask for a slightly longer or straighter version.", "Heavy, straight-across bangs shorten the face. Try a lighter or parted fringe first."],
        ask: "Can we keep the width off my cheeks and put the volume at the crown? Where will the front pieces fall once dry?",
        faq: { question: "Can I have short hair with a round face?", answer: "Yes. Short cuts work well when the height is on top and the sides stay close, such as a pixie with a longer top or a quiff. The proportions matter more than the length." },
      },
      zh: {
        tell: "脸的长度和宽度接近，脸颊最宽，下颌线条是弧形，没有明显棱角。",
        intro: "圆脸通常适合能增加长度或高度的发型：发尾过下巴的长度、偏长的八字刘海、偏分，以及把蓬松感放在头顶，而不是脸颊两侧。",
        helps: ["发尾落在下巴以下或颧骨以上，不要正好停在脸最宽的地方。", "头顶做出高度，两侧贴合一些。", "前面的发束垂过颧骨，能遮住一部分脸颊宽度。"],
        careful: ["齐下巴又内扣的波波头会重复圆形轮廓，可以要求稍长或稍直一点。", "厚重的齐刘海会让脸显短，先试轻薄或分开的刘海。"],
        ask: "能不能让两侧少一点蓬松，把蓬松感放到头顶？干了以后，前面的发束会落在哪里？",
        faq: { question: "圆脸能剪短发吗？", answer: "能。只要头顶有高度、两侧收紧，短发也很合适，例如顶部稍长的精灵短发或短款飞机头。比例比长短更重要。" },
      },
    },
  },
  {
    slug: "square", en: "Square", zh: "方脸",
    styles: [
      { slug: "soft-layered-cut", en: "Movement around the jaw softens the corners.", zh: "下颌附近的层次能柔化棱角。" },
      { slug: "curtain-bangs", en: "Curved front pieces offset a straight hairline.", zh: "带弧度的前发能中和平直的发际线。" },
      { slug: "loose-curls", en: "Curves contrast with straight lines.", zh: "卷度和直线条形成对比。" },
      { slug: "textured-crop", en: "Broken texture on top, and the jaw stays the feature.", zh: "头顶纹理打散，下颌仍是亮点。" },
      { slug: "crew-cut", en: "Leans into a strong jaw rather than hiding it.", zh: "不遮下颌，直接突出轮廓感。" },
    ],
    copy: {
      en: {
        tell: "Forehead, cheekbones and jaw are close to the same width, the jaw has a clear corner, and the face is not much longer than it is wide.",
        intro: "A square face suits either direction: soften the jaw with layers, waves and curved bangs, or show it off with a short, clean cut. Decide which you want before choosing a style.",
        helps: ["For softness, start layers around the cheekbones and let them move past the jaw.", "Waves and curls break up straight lines; so does a slightly off-center part.", "For definition, keep the sides short and leave texture on top."],
        careful: ["A blunt line ending exactly at the jaw underlines its width. Move it a little above or below.", "Very flat, center-parted hair can frame the corners like a box. Add some bend at the front."],
        ask: "I want to soften my jaw (or show it off). Where should the shortest layer start, and where will the perimeter sit?",
        faq: { question: "Should I hide a square jaw?", answer: "Only if you want to. Many people consider a strong jaw an asset, and short cuts or slicked-back hair make it the focus. Soft layers are a choice, not a correction." },
      },
      zh: {
        tell: "额头、颧骨和下颌宽度接近，下颌角明显，脸的长度比宽度多不了多少。",
        intro: "方脸有两个方向：用层次、卷度和带弧度的刘海柔化下颌，或者用干净的短发突出轮廓。先想好要哪一种，再选发型。",
        helps: ["想柔和，层次可以从颧骨附近开始，一直延伸过下颌。", "卷度能打破直线条，稍微偏分也有用。", "想突出轮廓，两侧剪短，头顶保留纹理。"],
        careful: ["齐切线正好停在下颌，会强调宽度，往上或往下挪一点更好。", "很贴的中分直发像给脸加了方框，前面可以做一点弧度。"],
        ask: "我想柔化（或突出）下颌。最短的层次从哪里开始？整体轮廓会落在哪里？",
        faq: { question: "方脸一定要遮住下颌吗？", answer: "不一定，看你自己。很多人觉得清晰的下颌是优点，短发或后梳会让它成为重点。柔和层次只是一种选择，不是在修正缺点。" },
      },
    },
  },
  {
    slug: "oval", en: "Oval", zh: "鹅蛋脸",
    styles: [
      { slug: "french-bob", en: "A jaw-length shape with a short fringe.", zh: "下颌长度，搭配短刘海。" },
      { slug: "blunt-bob", en: "A strong line that needs little balancing.", zh: "线条利落，不需要额外修饰。" },
      { slug: "butterfly-cut", en: "Long hair with visible layers.", zh: "长发也有明显层次。" },
      { slug: "slick-back", en: "Leaves the whole face open.", zh: "整张脸都露出来。" },
      { slug: "middle-part", en: "Even on both sides, with medium length.", zh: "两边对称的中等长度。" },
    ],
    copy: {
      en: {
        tell: "Your face is longer than it is wide, the cheekbones are slightly the widest part, and it narrows gently to a rounded chin.",
        intro: "An oval face is already balanced, so most cuts will sit well on it. Let hair type, upkeep and personal taste decide instead of face shape.",
        helps: ["Choose by texture: a blunt line suits hair that falls straight, while layers suit hair with some bend.", "Choose by routine: decide how many minutes you will style it before choosing bangs or a short crop.", "Use the freedom to try a stronger idea, such as a French bob or a slicked-back shape."],
        careful: ["A lot of height on top makes any face look longer, including this one.", "Heavy layers on fine hair can leave the ends thin, whatever your face shape."],
        ask: "My face shape is flexible, so what does my hair density and texture allow? Which option is easiest to keep up?",
        faq: { question: "Does every hairstyle suit an oval face?", answer: "Proportions are rarely the problem, but hair still sets limits. Density, texture, cowlicks and the time you spend styling decide whether a cut works day to day." },
      },
      zh: {
        tell: "脸长大于脸宽，颧骨略宽，往下平缓收窄，下巴圆润。",
        intro: "鹅蛋脸比例本来就均衡，大多数发型都能驾驭。与其看脸型，不如按发质、打理时间和个人喜好来选。",
        helps: ["按发质选：直顺的头发适合齐切线条，带弯度的头发适合层次。", "按习惯选：先想好每天花几分钟打理，再决定要不要刘海或短发。", "可以大胆一点，试试法式波波头或后梳。"],
        careful: ["头顶堆得太高，任何脸型都会显长，鹅蛋脸也一样。", "细软发剪太多层次，发尾会显薄，这和脸型无关。"],
        ask: "我的脸型限制不大，那我的发量和发质能做到哪些？哪一款最好打理？",
        faq: { question: "鹅蛋脸什么发型都适合吗？", answer: "比例上很少有问题，但头发本身仍有限制。发量、发质、发旋和你愿意花的打理时间，决定了日常好不好看。" },
      },
    },
  },
  {
    slug: "heart", en: "Heart", zh: "心形脸",
    styles: [
      { slug: "long-bob", en: "Adds fullness beside a narrow chin.", zh: "在偏窄的下巴旁边增加分量。" },
      { slug: "curtain-bangs", en: "Covers part of a wider forehead without closing it off.", zh: "遮住一部分偏宽的额头，又不闷。" },
      { slug: "shoulder-length-layers", en: "Volume sits low, near the jaw.", zh: "蓬松感在下方，靠近下颌。" },
      { slug: "curtains", en: "A parted fringe softens the hairline.", zh: "分开的前发能柔化发际线。" },
      { slug: "two-block", en: "The fringe reduces visible forehead width.", zh: "前发能减少额头的可见宽度。" },
    ],
    copy: {
      en: {
        tell: "The forehead is the widest part, the cheekbones are nearly as wide, and the face narrows to a small or pointed chin.",
        intro: "For a heart-shaped face, put softness at the forehead and fullness near the jaw. Curtain bangs, a side-swept fringe, and cuts between the chin and shoulders usually do both.",
        helps: ["Let the hair widen around the jaw with a bend, a flick or loose waves.", "Use a parted or side-swept fringe to cover the corners of the forehead.", "Keep the crown natural rather than tall."],
        careful: ["Lots of volume at the temples makes the forehead look wider.", "Very short sides with a tall top can sharpen the triangle shape. Leave some length on the sides."],
        ask: "Can we build fullness at jaw level and keep the temples flatter? How will the fringe split with my natural part?",
        faq: { question: "Are bangs good for a heart-shaped face?", answer: "Often, yes. Curtain bangs and side-swept bangs soften a wider forehead while leaving some skin visible. Check your hairline for cowlicks before cutting them short." },
      },
      zh: {
        tell: "额头最宽，颧骨接近额头宽度，往下收成小巧或偏尖的下巴。",
        intro: "心形脸可以在额头处做柔和修饰，在下颌附近增加分量。八字刘海、斜刘海，以及下巴到肩膀之间的长度，通常能兼顾这两点。",
        helps: ["让头发在下颌附近变宽，可以内扣、外翻或做松散的卷。", "用分开或斜向的刘海遮住额角。", "头顶保持自然，不必刻意做高。"],
        careful: ["太阳穴两侧太蓬，会让额头显得更宽。", "两侧很短、头顶很高，会强化倒三角感，两侧可以留一点长度。"],
        ask: "能不能把分量放在下颌位置，太阳穴附近收一点？按我平时的分缝，刘海会怎么分开？",
        faq: { question: "心形脸适合刘海吗？", answer: "通常适合。八字刘海和斜刘海能柔化偏宽的额头，又不会全遮住。剪短之前，先检查前额有没有发旋。" },
      },
    },
  },
  {
    slug: "diamond", en: "Diamond", zh: "菱形脸",
    styles: [
      { slug: "italian-bob", en: "Fuller ends balance a narrow chin.", zh: "饱满的发尾能平衡偏窄的下巴。" },
      { slug: "wispy-bangs", en: "Adds softness across a narrow forehead.", zh: "给偏窄的额头增加柔和感。" },
      { slug: "shag-cut", en: "Texture at the forehead and below the cheekbones.", zh: "额前和颧骨以下都有层次。" },
      { slug: "curly-fringe", en: "Width at the forehead, where you need it.", zh: "在需要的额头位置增加宽度。" },
      { slug: "comb-over-taper", en: "A side sweep widens the top.", zh: "侧梳能让上半部分显宽。" },
    ],
    copy: {
      en: {
        tell: "The cheekbones are clearly the widest part, with a narrower forehead and a narrow chin.",
        intro: "A diamond face looks balanced when there is width at the forehead and the jaw and less at the cheekbones. Soft bangs, side sweeps, and bobs with full ends all work that way.",
        helps: ["Add texture or a fringe across the forehead.", "Keep fullness at chin level or below.", "Tuck or smooth the hair beside the cheekbones when you want to show them off."],
        careful: ["Layers that flick out at cheekbone height add width where the face is already widest.", "Hair pulled tightly back shows every angle. If that is not the aim, leave a few front pieces out."],
        ask: "Can the shortest layer start below my cheekbones? How do we add some width at the forehead without a heavy fringe?",
        faq: { question: "How do I tell a diamond face from a heart-shaped one?", answer: "Compare the forehead with the cheekbones. If the forehead is as wide or wider, it is closer to heart-shaped. If the cheekbones clearly stand out past the forehead, it is closer to diamond." },
      },
      zh: {
        tell: "颧骨明显最宽，额头偏窄，下巴也偏窄。",
        intro: "菱形脸在额头和下颌处增加宽度、颧骨两侧收一点，会更均衡。轻柔的刘海、侧梳和发尾饱满的波波头都符合这个思路。",
        helps: ["额前加一些纹理或刘海。", "把分量放在下巴或更低的位置。", "想突出颧骨时，把两侧头发别到耳后或理顺。"],
        careful: ["在颧骨高度外翻的层次，会让最宽的地方更宽。", "头发全部紧紧往后梳，棱角会更明显；不想要这种效果，就留几缕前发。"],
        ask: "最短的层次能不能从颧骨以下开始？不剪厚刘海的话，怎么让额头显得宽一点？",
        faq: { question: "菱形脸和心形脸怎么区分？", answer: "比较额头和颧骨。额头和颧骨一样宽或更宽，更接近心形脸；颧骨明显比额头突出，更接近菱形脸。" },
      },
    },
  },
  {
    slug: "oblong", en: "Oblong", zh: "长脸",
    styles: [
      { slug: "wispy-bangs", en: "Covers some forehead and shortens the visible length.", zh: "遮住一部分额头，缩短可见长度。" },
      { slug: "french-bob", en: "Width at the jaw and a fringe above.", zh: "下颌处有宽度，上面有刘海。" },
      { slug: "beach-waves", en: "Waves add width at the sides.", zh: "波浪能增加两侧宽度。" },
      { slug: "french-crop", en: "A forward fringe with little height.", zh: "刘海向前，头顶不高。" },
      { slug: "curly-fringe", en: "Fullness across the forehead.", zh: "额前有饱满感。" },
    ],
    copy: {
      en: {
        tell: "Your face is noticeably longer than it is wide, and the forehead, cheekbones and jaw are similar in width.",
        intro: "An oblong face is balanced by width at the sides and a fringe on the forehead. Waves, chin-to-shoulder lengths and bangs help more than long, straight hair or height on top.",
        helps: ["Bring volume to the sides, around cheekbone level.", "Try bangs. They change the visible length of the face more than anything else.", "End the cut between the chin and the shoulders for the clearest effect."],
        careful: ["A tall quiff or pompadour adds length. Keep the top lower or sweep it to the side.", "Very long, flat hair pulls the eye down. Add waves or layers if you want to keep the length."],
        ask: "Can we add width at cheekbone level rather than height? Would my hairline allow a light fringe?",
        faq: { question: "Can I keep long hair with an oblong face?", answer: "Yes. Add waves or layers that start near the cheekbones, and consider a fringe. Those put width back, so the length does not dominate." },
      },
      zh: {
        tell: "脸长明显大于脸宽，额头、颧骨和下颌宽度接近。",
        intro: "长脸适合在两侧增加宽度，额前加刘海。卷度、下巴到肩膀之间的长度和刘海，比又长又直的头发或很高的头顶更合适。",
        helps: ["把蓬松感放在两侧，大约颧骨的高度。", "可以试试刘海，它对脸部可见长度的影响最大。", "长度落在下巴到肩膀之间，效果最明显。"],
        careful: ["很高的飞机头或庞巴度会让脸更长，头顶做低一点，或改成侧梳。", "又长又贴的直发会把视线往下拉，想留长可以加卷度或层次。"],
        ask: "能不能在颧骨高度增加宽度，而不是增加头顶高度？我的发际线适合剪轻薄刘海吗？",
        faq: { question: "长脸能留长发吗？", answer: "能。加一些从颧骨附近开始的卷度或层次，再考虑刘海，就能补回宽度，不会只显得长。" },
      },
    },
  },
];

function shapePage({ slug, en, zh, styles, copy }: Shape): LandingPage {
  const e = copy.en, z = copy.zh, name = en.toLowerCase(), article = /^[aeiou]/i.test(en) ? "an" : "a";
  const enCopy: LandingCopy = {
    title: `Best Hairstyles for ${article} ${en} Face, With AI Try-On`, h1: `Hairstyles for ${article} ${name} face`,
    description: `How to tell if you have ${article} ${name} face, which cuts and bangs balance it, what to be careful with, and how to try them on your own selfie.`,
    intro: e.intro,
    sections: [{ heading: `How to tell if your face is ${name}`, body: e.tell }, { heading: "What usually helps", items: e.helps }, { heading: "Where to be careful", items: e.careful }, { heading: "What to ask your stylist", body: e.ask }],
    faqs: [e.faq, { question: "How much should face shape decide my haircut?", answer: "Treat it as one input. Hair density, texture, growth direction and the time you will spend styling matter just as much, and personal taste can outweigh all of them." }],
  };
  const zhCopy: LandingCopy = {
    title: `${zh}适合什么发型？男女发型推荐与 AI 试发型`, h1: `${zh}适合什么发型？`,
    description: `怎么判断自己是不是${zh}，哪些长度、层次和刘海更合适，哪些要小心，并用自拍试试实际效果。`,
    intro: z.intro,
    sections: [{ heading: `怎么判断是不是${zh}`, body: z.tell }, { heading: "通常更合适的做法", items: z.helps }, { heading: "需要小心的地方", items: z.careful }, { heading: "可以这样问理发师", body: z.ask }],
    faqs: [z.faq, { question: "选发型时脸型有多重要？", answer: "只是参考之一。发量、发质、头发生长方向和你愿意花的打理时间同样重要，个人喜好也可以排在它们前面。" }],
  };
  const first = styles[0];
  return {
    route: `/face-shapes/${slug}`, kind: "face-shape", parent: "/face-shapes", label: { en: `${en} face`, zh },
    image: { src: `/images/hairstyles/catalog/${first.slug}-v1.webp`, size: 768, alt: { en: `AI image of a fictional model showing one hairstyle to consider for ${article} ${name} face`, zh: `${zh}可以考虑的一款发型，虚构模特 AI 图` } },
    styles, en: enCopy, zh: zhCopy,
  };
}

const HUB: LandingPage = {
  route: "/face-shapes", kind: "face-shapes", parent: "/hairstyle-try-on", label: { en: "Hairstyles by face shape", zh: "脸型与发型" },
  image: { src: "/images/hairstyles/catalog/curtain-bangs-v1.webp", size: 768, alt: { en: "AI image of a fictional model with curtain bangs", zh: "虚构模特的八字刘海 AI 图" } },
  en: {
    title: "What Hairstyle Suits My Face Shape? A Simple Guide", h1: "What hairstyle suits my face shape?",
    description: "Find your face shape in three steps, see which hairstyles suit round, square, oval, heart, diamond and oblong faces, and try them on your own selfie.",
    intro: "Compare your face's length with its width, then see which part is widest. Round and square faces usually gain from length or height, oblong faces from width, heart and diamond faces from fullness near the jaw, and oval faces can wear most cuts.",
    sections: [
      { heading: "Find your face shape in three steps", items: ["Pull your hair back and take a straight-on photo at eye level, from at least an arm's length away.", "Compare length and width. Much longer than wide suggests oblong; nearly equal suggests round or square.", "Look at the widest part and the jaw. Widest at the forehead suggests heart, at the cheekbones diamond, and a clear jaw corner square."] },
      { heading: "If you are between two shapes", body: "Most people are. Read both guides and keep the advice they share. A close-up phone photo also widens the middle of the face, so step back before you decide." },
      { heading: "Face shape is not the whole answer", body: "Density, texture, cowlicks and styling time decide how a cut behaves every day. Use face shape to narrow the list, then judge the result on your own photo." },
    ],
    faqs: [
      { question: "Can AI tell my face shape from a photo?", answer: "It can estimate it. newself includes a face shape in its free report, based on one front-facing selfie. Camera angle, distance and hair covering the face can change the answer, so check it against the three steps above." },
      { question: "Which face shape suits short hair?", answer: "Any of them can. Round faces usually want height on top, oblong faces want width at the sides, and square faces can either soften or show off the jaw." },
    ],
  },
  zh: {
    title: "什么脸型适合什么发型？六种脸型对照指南", h1: "我的脸型适合什么发型？",
    description: "三步判断脸型，看看圆脸、方脸、鹅蛋脸、心形脸、菱形脸和长脸分别适合什么发型，再用自己的自拍试一试。",
    intro: "先比较脸的长度和宽度，再看哪里最宽。圆脸和方脸通常适合增加长度或高度，长脸适合增加宽度，心形脸和菱形脸适合在下颌附近增加分量，鹅蛋脸大多数发型都可以。",
    sections: [
      { heading: "三步判断脸型", items: ["把头发往后梳，手机与眼睛齐平，至少隔一臂距离拍正面照。", "比较长和宽：明显更长，偏长脸；差不多，偏圆脸或方脸。", "看最宽处和下颌：额头最宽偏心形脸，颧骨最宽偏菱形脸，下颌角明显偏方脸。"] },
      { heading: "介于两种脸型之间怎么办", body: "大多数人都是这样。两篇都看，优先采用它们相同的建议。手机离得太近会让脸的中间显宽，判断前先拉远一点。" },
      { heading: "脸型不是全部答案", body: "发量、发质、发旋和打理时间，决定发型每天的样子。先用脸型缩小范围，再放到自己的照片上判断。" },
    ],
    faqs: [
      { question: "AI 能从照片判断脸型吗？", answer: "可以估计。newself 的免费报告会根据一张正面自拍给出脸型。拍摄角度、距离和遮脸的头发都会影响结果，可以用上面的三步自己核对。" },
      { question: "什么脸型适合短发？", answer: "都可以。圆脸通常需要头顶有高度，长脸需要两侧有宽度，方脸可以选择柔化或突出下颌。" },
    ],
  },
};

export const FACE_SHAPE_PAGES: readonly LandingPage[] = [HUB, ...SHAPES.map(shapePage)];

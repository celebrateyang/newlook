import type { MakeupLookSlug } from "../../../../shared/look";

export const MAKEUP_TRY_ON_PROMPT_VERSION = "makeup-try-on-v1";

/**
 * Makeup changes only color and finish on the skin surface. It must never be used as a beauty filter:
 * the face shape, features, skin texture and everything outside the face stay as photographed.
 */
export const MAKEUP_IDENTITY_PRESERVATION = `Apply makeup only: change the color, finish and placement of cosmetic products on the skin surface of the face. Treat the photograph as locked source material. Preserve the person's exact identity and the exact geometry, size, position and proportions of the face outline, forehead, eyebrows' underlying shape, eyes, eyelids, nose, cheeks, lips, jawline, chin, ears and neck. Preserve natural skin texture, pores, fine lines, moles, freckles and asymmetry under the makeup; a foundation may even out tone slightly but must not blur, smooth or airbrush the skin. Do not slim the face, enlarge the eyes, lift the eyes, reshape or plump the lips, narrow the nose, sharpen the jaw, change apparent age, whiten the skin beyond the described base, or improve symmetry. Keep the hairstyle, hair color, expression, gaze, head position, clothing, background, lighting and framing exactly as photographed. If the person already wears makeup, replace it with the described look rather than layering on top. Do not add eyelash extensions beyond what the look describes, colored contact lenses, accessories, text, borders or extra people.`;

/** What each look puts on the face, written as instructions for the image model. */
export const MAKEUP_LOOK_PROMPTS: Record<MakeupLookSlug, string> = {
  "barely-there": "a barely-there natural makeup look: a sheer skin-like base that only evens out redness, softly groomed natural brows filled in hair-by-hair, a thin wash of soft taupe on the lids, lightly defined lashes, a faint natural blush and a sheer lip tint close to the natural lip color",
  "korean-glow": "a Korean dewy glow makeup look: a luminous, glass-like but natural base with a soft sheen on the high points, straight soft brows, light peach-beige eyeshadow with a subtle shimmer near the inner eye, thin tight-lined lashes, a soft pink-peach blush on the apples of the cheeks and a gradient lip that is deeper rosy-coral in the center and fades toward the edges",
  "japanese-fresh": "a Japanese fresh makeup look: a light satin base, soft natural brows, warm pink-brown eyeshadow, a short, slightly downturned soft brown liner, a rosy-pink blush placed high just under the eyes across the cheeks, and a juicy peach-pink lip",
  "french-effortless": "a French effortless makeup look: a thin natural base that lets skin show through, brushed-up fluffy brows, very little eye makeup with a smudge of brown along the upper lash line and mascara, a hint of warm blush, and a soft-focus red-brown brick lip with blurred edges",
  "office-polished": "a polished office makeup look: a soft matte base, neatly defined natural brows, matte earthy brown and taupe eyeshadow with gentle depth in the crease, a thin dark-brown upper liner, a muted rose-beige blush and a muted rosewood (dusty rose-brown) satin lip",
  "date-flush": "a soft date makeup look: a natural radiant base, softly defined brows, champagne-pink eyeshadow with fine shimmer on the center of the lids, softly defined lashes, a diffused rosy flush blended across the cheeks and nose bridge, and a glossy, hydrated rose-pink lip",
  "retro-hong-kong": "a retro Hong Kong makeup look: an even satin base, clearly defined arched brows, warm brown eyeshadow blended into the crease, a sharp black winged liner extended outward, defined lashes, a soft warm blush swept toward the temples and a classic true-red lip with crisp edges",
  "bold-party": "a bold party makeup look: a full-coverage but realistic base, defined brows, a complete smoky eye in deep bronze and brown with shimmer on the center of the lids, black liner and full lashes, soft contour under the cheekbones with highlight on the high points, and a saturated berry lip",
};

export function buildMakeupTryOnPrompt(slug: MakeupLookSlug) {
  return `Edit this photograph so the person wears ${MAKEUP_LOOK_PROMPTS[slug]}. ${MAKEUP_IDENTITY_PRESERVATION} The makeup must look like real products applied by a makeup artist and photographed in the same light: visible but believable, with natural blending and no painted or cartoon look. Preserve the source image's exact aspect ratio, framing, crop, camera perspective, camera distance and head size. Do not zoom, reframe, stretch or reposition the person.`;
}

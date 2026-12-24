export const LOOK_DIRECTION_PROMPT_VERSION = "look-direction-v1";

/** A fast check that runs before the full look report, only to decide which try-on options to show first. */
export function buildLookDirectionPrompt() {
  return `Look at this selfie and choose which styling options an app should show first.

presentation: "feminine" (makeup and hairstyles) or "masculine" (hairstyles and grooming), from the person's overall visible presentation. Short hair alone does not mean masculine and long hair alone does not mean feminine. Use "unclear" when the cues are mixed, the face is not visible or there is more than one person.

This only selects default content that the person can change at any time; it is not a judgement of gender identity.`;
}

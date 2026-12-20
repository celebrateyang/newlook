import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { makeupLook } from "../shared/look";

/**
 * What a generation shows: a hairstyle (catalog style or reference transfer), a makeup look,
 * or a combination (makeup applied on top of a hairstyle result).
 * Older generations have no `kind` and are hairstyles.
 */
export async function generationSubject(ctx: Pick<QueryCtx, "db">, generation: Doc<"generations">) {
  const look = generation.makeupLookSlug ? makeupLook(generation.makeupLookSlug) : undefined;
  if (generation.kind === "makeup") {
    return { kind: "makeup" as const, hairstyle: null, makeupLookSlug: look?.slug, name: look?.name ?? "Makeup look", nameZh: look?.nameZh ?? "妆容" };
  }
  const hairstyle = generation.hairstyleId ? await ctx.db.get(generation.hairstyleId) : null;
  if (generation.kind === "combo") {
    return {
      kind: "combo" as const, hairstyle, makeupLookSlug: look?.slug,
      name: `${hairstyle?.nameEn ?? "Hairstyle"} + ${look?.name ?? "Makeup look"}`,
      nameZh: `${hairstyle?.nameZh ?? "发型"} + ${look?.nameZh ?? "妆容"}`,
    };
  }
  return { kind: "hair" as const, hairstyle, makeupLookSlug: undefined, name: hairstyle?.nameEn ?? "Hairstyle", nameZh: hairstyle?.nameZh ?? "发型" };
}

/** The front image of a generation: the selected one, else the newest. */
export function frontResult<T extends { view?: "front" | "side"; selected: boolean; createdAt: number }>(results: T[]) {
  const front = results.filter((result) => (result.view ?? "front") === "front");
  return front.find((item) => item.selected) ?? [...front].sort((a, b) => b.createdAt - a.createdAt)[0];
}

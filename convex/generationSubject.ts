import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { makeupLook } from "../shared/look";

/**
 * What a generation shows: a hairstyle (catalog style or reference transfer) or a makeup look.
 * Older generations have no `kind` and are hairstyles.
 */
export async function generationSubject(ctx: Pick<QueryCtx, "db">, generation: Doc<"generations">) {
  if (generation.kind === "makeup") {
    const look = generation.makeupLookSlug ? makeupLook(generation.makeupLookSlug) : undefined;
    return { kind: "makeup" as const, hairstyle: null, makeupLookSlug: look?.slug, name: look?.name ?? "Makeup look", nameZh: look?.nameZh ?? "妆容" };
  }
  const hairstyle = generation.hairstyleId ? await ctx.db.get(generation.hairstyleId) : null;
  return { kind: "hair" as const, hairstyle, makeupLookSlug: undefined, name: hairstyle?.nameEn ?? "Hairstyle", nameZh: hairstyle?.nameZh ?? "发型" };
}

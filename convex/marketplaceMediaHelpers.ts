import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { ownsMedia } from "../shared/media";

// Revalidate source ownership and deletion state at publication, not only when
// the draft attachment was created.
export async function validRequestMedia(ctx: MutationCtx, media: Doc<"requestMedia">, ownerId: string): Promise<boolean> {
  if (!media.active || media.owner !== ownerId || (!!media.uploadId === !!media.resultId)) return false;
  const owner = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", ownerId)).unique();
  if (!owner || owner.deleting) return false;
  let key: string;
  if (media.uploadId) {
    const upload = await ctx.db.get(media.uploadId);
    if (!upload || upload.userId !== owner._id || (media.purpose === "target" ? upload.type !== "reference" : !["original", "side"].includes(upload.type))) return false;
    key = upload.r2Key;
  } else {
    const result = media.resultId ? await ctx.db.get(media.resultId) : null;
    const generation = result ? await ctx.db.get(result.generationId) : null;
    if (media.purpose !== "target" || !result || !generation || generation.userId !== owner._id || generation.status !== "completed" || !result.r2Key.startsWith(`generations/user_${ownerId}/gen_${generation._id}_`)) return false;
    key = result.r2Key;
  }
  return ownsMedia(ownerId, key) && !await ctx.db.query("mediaDeletions").withIndex("by_key", q => q.eq("r2Key", key)).unique();
}

export async function removeRequestMedia(ctx: MutationCtx, mediaId: Id<"requestMedia">) {
  const media = await ctx.db.get(mediaId);
  if (!media) return;
  const request = await ctx.db.get(media.requestId);
  const booking = request?.bookingId ? await ctx.db.get(request.bookingId) : null;
  if (media.active && booking && (booking.status === "confirmed" || booking.status === "completion_pending") && booking.stylist) {
    const now = Date.now();
    const eventId = await ctx.db.insert("marketplaceEvents", { actor: media.owner, subjectType: "booking", subjectId: booking._id, type: "request_image_withdrawn", version: booking.currentRevision, createdAt: now, expiresAt: now + 90 * 86400_000 });
    await ctx.db.insert("notifications", { recipient: booking.stylist, eventId, category: "request_image_withdrawn", subjectType: "booking", subjectId: booking._id, createdAt: now, expiresAt: now + 90 * 86400_000 });
  }
  for (const grant of await ctx.db.query("requestPhotoGrants").withIndex("by_media", q => q.eq("mediaId", mediaId)).collect()) await ctx.db.delete(grant._id);
  await ctx.db.delete(mediaId);
}

export async function hasLiveRequestDependency(ctx: MutationCtx, media: { requestId: Id<"hairRequests">; active: boolean }): Promise<boolean> {
  if (!media.active) return false;
  const request = await ctx.db.get(media.requestId);
  if (!request) return false;
  if (request.status === "open") return !!request.expiresAt && request.expiresAt > Date.now();
  if (request.status !== "matched") return false;
  if (!request.bookingId) return true; // Preserve unresolved legacy associations conservatively.
  const booking = await ctx.db.get(request.bookingId);
  return !booking || booking.status === "confirmed" || booking.status === "completion_pending";
}

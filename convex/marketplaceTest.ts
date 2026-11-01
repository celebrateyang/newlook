import { query } from "./_generated/server";
import { v } from "convex/values";
import { developmentPhotoTestEnabled, developmentTextTestEnabled, MARKETPLACE_IMPLEMENTATION_READY, marketplaceEnabled, requireMarketplaceIdentity } from "./marketplaceFoundation";

export const status = query({ args: {}, handler: async ctx => {
  await requireMarketplaceIdentity(ctx);
  return { textOnly: developmentTextTestEnabled(), photoTest: developmentPhotoTestEnabled(), productionReady: MARKETPLACE_IMPLEMENTATION_READY, cityCode: "3101" };
} });

export const city = query({ args: { cityCode: v.string() }, handler: async (ctx, { cityCode }) => {
  await requireMarketplaceIdentity(ctx);
  if (!/^[0-9]{4,6}$/.test(cityCode)) return { publish: false, offers: false };
  const [publish, offers] = await Promise.all([marketplaceEnabled(ctx, "publish", cityCode), marketplaceEnabled(ctx, "offers", cityCode)]);
  return { publish, offers };
} });

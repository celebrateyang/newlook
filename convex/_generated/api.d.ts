/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as acquisitions from "../acquisitions.js";
import type * as admin from "../admin.js";
import type * as advisor from "../advisor.js";
import type * as anonymousVotes from "../anonymousVotes.js";
import type * as bookingCore from "../bookingCore.js";
import type * as bookingLifecycle from "../bookingLifecycle.js";
import type * as crons from "../crons.js";
import type * as generationQuota from "../generationQuota.js";
import type * as generationSubject from "../generationSubject.js";
import type * as generations from "../generations.js";
import type * as hairRequests from "../hairRequests.js";
import type * as hairstyleCatalog from "../hairstyleCatalog.js";
import type * as hairstyles from "../hairstyles.js";
import type * as marketplaceAdmin from "../marketplaceAdmin.js";
import type * as marketplaceCleanup from "../marketplaceCleanup.js";
import type * as marketplaceDeletion from "../marketplaceDeletion.js";
import type * as marketplaceFoundation from "../marketplaceFoundation.js";
import type * as marketplaceMedia from "../marketplaceMedia.js";
import type * as marketplaceMediaHelpers from "../marketplaceMediaHelpers.js";
import type * as marketplaceNotifications from "../marketplaceNotifications.js";
import type * as marketplacePortfolio from "../marketplacePortfolio.js";
import type * as marketplaceProfiles from "../marketplaceProfiles.js";
import type * as marketplaceSafety from "../marketplaceSafety.js";
import type * as marketplaceSchema from "../marketplaceSchema.js";
import type * as marketplaceTest from "../marketplaceTest.js";
import type * as mediaCleanup from "../mediaCleanup.js";
import type * as modelCost from "../modelCost.js";
import type * as payments from "../payments.js";
import type * as polls from "../polls.js";
import type * as privacy from "../privacy.js";
import type * as quality from "../quality.js";
import type * as salonLocationFields from "../salonLocationFields.js";
import type * as serviceBookings from "../serviceBookings.js";
import type * as shares from "../shares.js";
import type * as stylistApplicationFields from "../stylistApplicationFields.js";
import type * as stylistApplications from "../stylistApplications.js";
import type * as stylistOffers from "../stylistOffers.js";
import type * as uploads from "../uploads.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  acquisitions: typeof acquisitions;
  admin: typeof admin;
  advisor: typeof advisor;
  anonymousVotes: typeof anonymousVotes;
  bookingCore: typeof bookingCore;
  bookingLifecycle: typeof bookingLifecycle;
  crons: typeof crons;
  generationQuota: typeof generationQuota;
  generationSubject: typeof generationSubject;
  generations: typeof generations;
  hairRequests: typeof hairRequests;
  hairstyleCatalog: typeof hairstyleCatalog;
  hairstyles: typeof hairstyles;
  marketplaceAdmin: typeof marketplaceAdmin;
  marketplaceCleanup: typeof marketplaceCleanup;
  marketplaceDeletion: typeof marketplaceDeletion;
  marketplaceFoundation: typeof marketplaceFoundation;
  marketplaceMedia: typeof marketplaceMedia;
  marketplaceMediaHelpers: typeof marketplaceMediaHelpers;
  marketplaceNotifications: typeof marketplaceNotifications;
  marketplacePortfolio: typeof marketplacePortfolio;
  marketplaceProfiles: typeof marketplaceProfiles;
  marketplaceSafety: typeof marketplaceSafety;
  marketplaceSchema: typeof marketplaceSchema;
  marketplaceTest: typeof marketplaceTest;
  mediaCleanup: typeof mediaCleanup;
  modelCost: typeof modelCost;
  payments: typeof payments;
  polls: typeof polls;
  privacy: typeof privacy;
  quality: typeof quality;
  salonLocationFields: typeof salonLocationFields;
  serviceBookings: typeof serviceBookings;
  shares: typeof shares;
  stylistApplicationFields: typeof stylistApplicationFields;
  stylistApplications: typeof stylistApplications;
  stylistOffers: typeof stylistOffers;
  uploads: typeof uploads;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};

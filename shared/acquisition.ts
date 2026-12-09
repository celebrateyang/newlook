// First-touch acquisition: how a visitor first reached newself, recorded once per account.
// Only coarse, non-identifying values are kept: the referring host (never its path or query),
// standard utm_* campaign labels and the landing page category.

export const ACQUISITION_STORAGE_KEY = "newself.acquisition.v1";
export const ACQUISITION_SENT_KEY = "newself.acquisition.v1.sent";
export const ACQUISITION_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
/** Accounts older than this are not new sign-ups; their browser's first touch is not attributed. */
export const ACQUISITION_SIGNUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export const UTM_FIELDS = ["utmSource", "utmMedium", "utmCampaign", "utmContent", "utmTerm"] as const;
export type UtmField = (typeof UTM_FIELDS)[number];

export type Acquisition = {
  referrerHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  landingPath?: string;
  firstSeenAt: number;
};

const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
// Campaign labels: letters (any script), digits and simple separators. Rejects emails, URLs and phone-like values.
const LABEL = /^[\p{L}\p{N}][\p{L}\p{N} _.+-]{0,99}$/u;
const LANDING = /^\/(en|zh)\/(?:[a-z-]+(?:\/detail)?)?$/;

export function cleanHost(value: unknown) {
  if (typeof value !== "string") return undefined;
  const host = value.trim().toLowerCase().replace(/^www\./, "");
  return HOST.test(host) ? host : undefined;
}

export function cleanLabel(value: unknown) {
  if (typeof value !== "string") return undefined;
  const label = value.trim().toLowerCase();
  if (!LABEL.test(label) || /\d{7,}/.test(label)) return undefined;
  return label;
}

export function cleanLanding(value: unknown) {
  return typeof value === "string" && value.length <= 40 && LANDING.test(value) ? value : undefined;
}

/** Normalizes untrusted input; returns null when the record is unusable. */
export function sanitizeAcquisition(input: unknown, now = Date.now()): Acquisition | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  const firstSeenAt = typeof raw.firstSeenAt === "number" && Number.isFinite(raw.firstSeenAt) ? Math.round(raw.firstSeenAt) : NaN;
  if (!(firstSeenAt >= now - ACQUISITION_MAX_AGE_MS && firstSeenAt <= now + 5 * 60 * 1000)) return null;
  const result: Acquisition = { firstSeenAt: Math.min(firstSeenAt, now) };
  const referrerHost = cleanHost(raw.referrerHost);
  if (referrerHost) result.referrerHost = referrerHost;
  for (const field of UTM_FIELDS) {
    const label = cleanLabel(raw[field]);
    if (label) result[field] = label;
  }
  const landingPath = cleanLanding(raw.landingPath);
  if (landingPath) result.landingPath = landingPath;
  return result;
}

const INTERNAL_HOST_SUFFIXES = ["newself.cc", "clerk.accounts.dev", "accounts.dev", "vercel.app"];

/** Builds the first-touch record from the landing URL and document.referrer (browser side). */
export function captureFirstTouch(pageUrl: string, referrer: string, landingPath: string, now = Date.now()): Acquisition {
  const url = new URL(pageUrl);
  const params = url.searchParams;
  const record: Record<string, unknown> = {
    firstSeenAt: now,
    landingPath,
    utmSource: params.get("utm_source"),
    utmMedium: params.get("utm_medium"),
    utmCampaign: params.get("utm_campaign"),
    utmContent: params.get("utm_content"),
    utmTerm: params.get("utm_term"),
  };
  try {
    const host = cleanHost(referrer ? new URL(referrer).hostname : "");
    const own = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host && host !== own && !INTERNAL_HOST_SUFFIXES.some(suffix => host === suffix || host.endsWith(`.${suffix}`))) record.referrerHost = host;
  } catch {
    // Unparseable referrer: treat as direct.
  }
  return sanitizeAcquisition(record, now) ?? { firstSeenAt: now };
}

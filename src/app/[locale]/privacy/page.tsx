import type { Metadata } from "next";
import Link from "@/components/localized-link";
import { InfoPage } from "@/components/info-page";
import { ChineseLegalContent } from "@/components/legal-zh";
import { getLocale, getTranslations } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo/site";

export async function generateMetadata(): Promise<Metadata> {
  if (await getLocale() === "zh") return pageMetadata("zh", "/zh/privacy");
  const t = await getTranslations();
  return {
  title: t("Privacy Policy"),
  description: t("How newself collects, uses, stores, and protects account data, photos, and AI previews."),
};
}

const headingClass = "font-display text-2xl font-bold tracking-tight text-ink";
const listClass = "list-disc space-y-2 pl-6 marker:text-coral";

export default async function PrivacyPage() {
  if (await getLocale() === "zh") return <InfoPage eyebrow="隐私政策" title="认真保护你的照片。"><p><Link href="/settings/privacy" className="font-semibold underline underline-offset-4">管理照片隐私与删除</Link></p><ChineseLegalContent kind="privacy" /></InfoPage>;
  return (
    <InfoPage eyebrow="PRIVACY POLICY" title="Your photos deserve careful handling.">
      <p className="text-sm font-semibold text-ink/45">Effective date: December 25, 2026</p>
      <p>
        This Privacy Policy explains how newself (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) collects, uses, shares, and protects information when you use <Link className="font-semibold text-ink underline underline-offset-4" href="/">newself.cc</Link> and its AI look advisory features.
      </p>

      <section className="space-y-3">
        <h2 className={headingClass}>1. Information we collect</h2>
        <ul className={listClass}>
          <li><strong className="text-ink">Account information.</strong> Your user ID, name, email address, profile image, and sign-in method.</li>
          <li><strong className="text-ink">Stylist applications.</strong> The name, mainland China phone number, optional WeChat ID, salon province/city/district or town and corresponding region codes, salon name and street address, experience, specialties, optional portfolio link and introduction, and consent record you submit. Applications stay private and are used for recruitment assessment and contact. Submission does not publish a profile. You can update or withdraw your application on the stylist page; withdrawal deletes the application from the active database.</li>
          <li><strong className="text-ink">Service requests and bookings.</strong> When you use the marketplace, we process the request, service area and availability, stylist profile and offers, booking state, changes, completion confirmations, reports and necessary notifications. We also process contact details each party chooses to exchange after mutual consent.</li>
          <li><strong className="text-ink">Google sign-in information.</strong> If you choose Google Sign-In, we receive only the basic account information you authorize, such as your name, email address, profile image, and Google account identifier. We do not request Gmail, Google Drive, contacts, calendars, or other Google content.</li>
          <li><strong className="text-ink">Photos and look content.</strong> Selfies, reference images, hairstyle and makeup selections, preferences, prompts, generated images, makeup steps and salon-guide content you submit or create.</li>
          <li><strong className="text-ink">Analysis and result data.</strong> Visible face and hair characteristics, recommendations, generation status, selected results, and technical AI-request information. We do not currently use face recognition or face embeddings to identify you.</li>
          <li><strong className="text-ink">Technical data.</strong> IP address, browser and device information, timestamps, request logs, errors, and essential cookies processed by us or our hosting and security providers.</li>
          <li><strong className="text-ink">Salon location.</strong> A confirmed salon point is required to submit an application. We store its latitude/longitude, coordinate system, selection source, device accuracy when applicable, and confirmation time with your private application. Device location is requested only after you press the location button and grant browser permission; you can instead mark the entrance manually on the map. You may replace a location or withdraw the application. Clearing a point or editing the address requires confirming a location before submitting again. Opening the map connects your browser to the OpenStreetMap tile service, which receives your IP, site referrer and the map area being viewed; we do not send your name, phone number or full application to that service.</li>
          <li><strong className="text-ink">Communications.</strong> Information you send when requesting support, deletion, or providing feedback.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>Hairstyle requests, photos and contact details</h2>
        <p>Target images are shown only with your consent to eligible reviewed stylists accepting requests in the selected area who are not blocked. Original and side current photos remain private unless you authorize a particular stylist to view a particular photo; making a booking does not expand that access. You can revoke access, but already issued links may remain usable for up to 60 seconds and copies saved by a recipient cannot be recalled. Contact details are shared with the other booking participant only after both parties consent.</p>
        <p>Images needed by open requests and active bookings are retained according to their business dependencies. Stylists may upload portfolio images with separate display consent and label them as real work or AI illustrations; approved images are displayed according to profile visibility. Revoking consent removes access and queues deletion. If you delete an image, we revoke its marketplace access and references before queuing the file for deletion. After personal information is removed, minimal booking facts may be retained for dispute handling and applicable obligations.</p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>2. How we use information</h2>
        <p>We use information to:</p>
        <ul className={listClass}>
          <li>create and secure your account and maintain your session;</li>
          <li>analyze visible face, skin coloring and hair characteristics and recommend colors, makeup techniques, grooming and hairstyles;</li>
          <li>generate previews, comparisons, and salon-ready guidance;</li>
          <li>store and restore uploads and results associated with your account;</li>
          <li>operate, troubleshoot, secure, and improve newself;</li>
          <li>prevent fraud, abuse, unauthorized access, and Terms violations; and</li>
          <li>comply with law and valid legal requests.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>3. Google user data</h2>
        <p>
          Google account data is used only to authenticate you, create or connect your newself account, display basic account information, and provide account support. We do not sell Google user data, use it for advertising, use it to train AI models, or send your Google profile information to OpenAI. Your separately uploaded photos are processed as described below.
        </p>
        <p>Our use and transfer of information received from Google APIs complies with the Google API Services User Data Policy, including its Limited Use requirements.</p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>4. AI processing</h2>
        <p>
          To provide analysis and makeup and hairstyle previews, we send the photos and instructions needed for your request to OpenAI through its API. AI processing may infer visible characteristics such as face, eye, brow and lip shape, skin depth and undertone, hair length, density, texture, and styling attributes, and uses visible styling cues to decide whether makeup or grooming advice is shown first. These inferences provide color, makeup and hairstyle advice and are not used to establish your identity, gender, ethnicity or health. You can switch the advice set at any time, and we save your choice.
        </p>
        <p>
          Under OpenAI&apos;s current API data controls, API data is not used to train OpenAI models by default unless the account holder explicitly opts in. OpenAI may retain abuse-monitoring data for a limited period under its policies and legal obligations.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>5. Service providers and disclosures</h2>
        <p>We use the following providers to operate newself:</p>
        <ul className={listClass}>
          <li><strong className="text-ink">Clerk</strong> for authentication and account sessions;</li>
          <li><strong className="text-ink">Google</strong> when you choose Google Sign-In;</li>
          <li><strong className="text-ink">Google Analytics</strong> for website usage statistics, including page categories and browser/device information. We do not send photos, prompts, account information, sharing tokens, or result IDs to Analytics;</li>
          <li><strong className="text-ink">Convex</strong> for application data and generation records;</li>
          <li><strong className="text-ink">Cloudflare R2</strong> for private image storage;</li>
          <li><strong className="text-ink">OpenAI</strong> for AI analysis and makeup and hairstyle previews;</li>
          <li><strong className="text-ink">Vercel</strong> for hosting and operational logs;</li>
          <li><strong className="text-ink">Stripe</strong> to process card payments for credit packs on its own checkout page. Stripe receives the payment details you enter there, such as your card, email address and billing details; and</li>
          <li><strong className="text-ink">WeChat Pay</strong> to process credit pack payments made with WeChat. For both providers, we store the order number, pack, amount, payment status and provider transaction and checkout IDs, and never receive your card or bank details. Paid order records are kept without a link to your account after account deletion, for reconciliation, refunds and legal obligations.</li>
        </ul>
        <p>
          They process information to provide their services to us. We may also disclose information when required by law, to protect users or the service, or in connection with a merger, financing, acquisition, or asset transfer with appropriate safeguards. We do not sell personal information or share it for cross-context behavioral advertising.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>6. Storage and security</h2>
        <p>Sharing is off by default. When you create a public rating link, anyone with that link can view, save, and reshare the selected generated images and comparison collage. Original selfies and reference uploads are not included. You can turn off links from the result page or My looks; this stops future access through newself, but cannot remove copies already saved or cached by other people or social platforms. Rating does not require sign-in. An essential anonymous browser cookie lets us remember and update scores. Ratings are associated with an anonymous identifier, or an account identifier when signed in. Keyed hashes of network addresses and browser identifiers limit frequent submissions; raw IP addresses are not stored in rating records. Public pages display aggregate scores and rankings. Clearing cookies or changing devices may allow repeat ratings.</p>
        <p>
          Photos are stored in a private Cloudflare R2 bucket and accessed through short-lived signed URLs. Link expiration limits access to a link but does not itself delete the file. We use authentication, ownership checks, transport encryption, access controls, and restricted server credentials. No storage or transmission method is completely secure.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>7. Retention and deletion</h2>
        <ul className={listClass}>
          <li>New unused uploads and unfinished image files enter review after 7 days, with a further 7 days to choose to keep them in photo settings. We recheck saved-result dependencies before cleanup. Older files with uncertain usage links, saved-preview sources and photos you choose to keep are retained until you delete them.</li>
          <li>Generated results you save remain available while your account is active or until you delete them or request deletion.</li>
          <li>Failed or abandoned temporary generation files are deleted as soon as reasonably practicable.</li>
          <li>When you delete your account or submit a verified deletion request, we delete or de-identify associated account records, photos, and generated results from active systems within 30 days.</li>
          <li>Photo settings show cleanup reasons, times and execution status for 30 days, without photo contents or storage links. A private account-deletion receipt allows status checks for 30 days after sign-out. Keep it private.</li>
        </ul>
        <p>
          Limited records may remain longer in backups or where required for security, fraud prevention, dispute resolution, or legal compliance. Backup copies are isolated from ordinary use and removed according to applicable backup cycles.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>8. Your choices and rights</h2>
        <p>
          Depending on where you live, you may have rights to access, correct, delete, restrict, object to, or receive a copy of your personal information, and to withdraw consent where processing relies on consent. You may update certain account information through the account interface.
        </p>
        <p>
          Use <Link className="font-semibold text-ink underline underline-offset-4" href="/settings/privacy">Photo privacy and deletion</Link> to delete photos, dependent results, all media, or your account and application data. Affected app access and sharing are revoked first; stored files enter a retriable cleanup queue, with a short grace period for uploads already in flight. Previously issued signed links may continue until expiry or file cleanup. Account deletion removes the sign-in account; if that step fails, we show a pending status and you can retry. A minimal deletion marker is retained to prevent stale credentials from recreating data. You can also email <a className="font-semibold text-ink underline underline-offset-4" href="mailto:hello@newself.cc">hello@newself.cc</a> from your account email for help or a verified deletion request.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>9. Cookies</h2>
        <p>
          We and Clerk use essential cookies and similar technologies to authenticate users, maintain sessions, prevent abuse, and operate the service. newself does not currently use third-party advertising cookies or sell data for targeted advertising.
        </p>
        <p>Google Analytics uses analytics cookies to measure visits on our production website. Advertising personalization and Google signals are disabled in our tag configuration. You can block analytics cookies or scripts through your browser settings or extensions.</p>
        <p>On your first visit, your browser stores how you arrived: the referring website&apos;s domain (not the full address), any campaign labels in the link (utm parameters), and the type of page you landed on. The browser keeps it for up to 90 days. If you create a new account in this browser, the record is saved with that account so we can understand which channels bring people to newself. It contains no photos or browsing history and is deleted when you delete your account. You can clear it at any time by clearing this site&apos;s local storage.</p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>10. International processing</h2>
        <p>Our providers may process information outside your country. Where required, we rely on applicable contractual or legal safeguards for international transfers.</p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>11. Children</h2>
        <p>
          newself is not directed to children under 16, and we do not knowingly collect their information. Do not upload a child&apos;s photo or another person&apos;s photo unless you have the legal authority and consent required to do so.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className={headingClass}>12. Changes and contact</h2>
        <p>We may update this Policy and will post the new effective date here. We will provide additional notice for material changes where required.</p>
        <p>For privacy questions or requests, contact <a className="font-semibold text-ink underline underline-offset-4" href="mailto:hello@newself.cc">hello@newself.cc</a>.</p>
      </section>
    </InfoPage>
  );
}

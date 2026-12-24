import { getTranslations } from "@/lib/i18n/server";
import { InfoPage } from "@/components/info-page";
export default async function AboutPage() {
  const t = await getTranslations();
  return <InfoPage eyebrow={t("ABOUT NEWSELF")} title={t("A clearer way to find your look.")}>
    <p>{t("newself is an online AI look advisor that lets you try hairstyles and makeup on your own selfie, then gives you makeup steps and a guide to show your stylist. It also reads your color season, facial features and current hair, suggests what suits you, and explains why.")}</p>
    <p>{t("You can preview makeup looks and hairstyles on your own photo, combine a hairstyle with a makeup look, and ask friends to help you choose. Makeup previews come with step-by-step techniques; hairstyle previews come with a guide you can show your stylist.")}</p>
    <p>{t("We are building a tool for making decisions, not another filter. A preview should still look like you, and the advice should be something you can do yourself or ask a stylist for. AI previews are a reference: real results depend on your skin and hair, and on the products and stylist you choose.")}</p>
  </InfoPage>;
}

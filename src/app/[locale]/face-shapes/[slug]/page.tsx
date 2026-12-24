import { LandingPageView } from "@/components/landing-page";

export default async function Page({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  return <LandingPageView locale={locale} route={`/face-shapes/${slug}`} />;
}

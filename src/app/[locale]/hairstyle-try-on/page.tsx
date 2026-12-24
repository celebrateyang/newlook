import { LandingPageView } from "@/components/landing-page";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  return <LandingPageView locale={(await params).locale} route="/hairstyle-try-on" />;
}

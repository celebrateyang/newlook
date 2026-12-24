import type { StarterHairstyleSlug } from "@/lib/hairstyles/catalog";

export type LandingCopy = {
  /** Search title, without the brand suffix. */
  title: string;
  description: string;
  h1: string;
  /** Answers the page's question directly; also the JSON-LD description. */
  intro: string;
  sections: readonly { heading: string; body?: string; items?: readonly string[] }[];
  faqs: readonly { question: string; answer: string }[];
};

export type LandingPage = {
  route: string;
  kind: "hairstyle" | "color" | "makeup" | "makeup-look" | "face-shapes" | "face-shape";
  /** Route of the page one level up. Omitted when that is the homepage. */
  parent?: string;
  label: { en: string; zh: string };
  image: { src: string; size: number; alt: { en: string; zh: string } };
  /** Catalog hairstyles to show, with the reason each one is worth trying. */
  styles?: readonly { slug: StarterHairstyleSlug; en: string; zh: string }[];
  en: LandingCopy;
  zh: LandingCopy;
};

import { FACE_SHAPE_PAGES } from "./face-shapes";
import { MAKEUP_LOOK_PAGES } from "./makeup";
import { TOOL_PAGES } from "./tools";

export type { LandingPage } from "./types";
export const LANDING_PAGES = [...TOOL_PAGES, ...MAKEUP_LOOK_PAGES, ...FACE_SHAPE_PAGES];
export function landingPage(route: string) { return LANDING_PAGES.find(page => page.route === route); }
export function landingChildren(route: string) { return LANDING_PAGES.filter(page => page.parent === route); }

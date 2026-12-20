/**
 * Generates the makeup library example images from the fictional catalog anchor portrait.
 * The same run is the quality review: each image is checked by hand for identity drift before it ships.
 *
 *   pnpm exec jiti scripts/generate-makeup-examples.ts [slug ...]
 *
 * Masters go to assets/makeup/masters/<slug>-v1.webp; 768px public copies to public/images/makeup/<slug>-v1.webp.
 * Reads OPENAI_API_KEY (and optional OPENAI_IMAGE_MODEL) from .env.local.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import sharp from "sharp";
import { buildMakeupTryOnPrompt } from "../src/lib/ai/prompts/makeup-try-on";
import { MAKEUP_LOOK_SLUGS, type MakeupLookSlug } from "../shared/look";

function readEnv() {
  const env: Record<string, string> = {};
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return env;
}

async function generate(slug: MakeupLookSlug, apiKey: string, model: string, anchor: Buffer) {
  const form = new FormData();
  form.append("model", model);
  form.append("prompt", buildMakeupTryOnPrompt(slug));
  form.append("image[]", new Blob([new Uint8Array(anchor)], { type: "image/png" }), "anchor.png");
  form.append("n", "1");
  form.append("size", "auto");
  form.append("quality", "high");
  form.append("output_format", "webp");
  const response = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(240_000) });
  const payload = await response.json() as { data?: Array<{ b64_json?: string }>; error?: { message: string } };
  if (!response.ok || !payload.data?.[0]?.b64_json) throw new Error(payload.error?.message ?? `HTTP ${response.status}`);
  return Buffer.from(payload.data[0].b64_json, "base64");
}

async function main() {
  const env = readEnv();
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY is missing from .env.local");
  const model = env.OPENAI_IMAGE_MODEL || "gpt-image-2.5-sunburst";
  const anchor = readFileSync("assets/hairstyles/catalog/anchor-feminine-v1.png");
  mkdirSync("assets/makeup/masters", { recursive: true });
  mkdirSync("public/images/makeup", { recursive: true });
  const requested = process.argv.slice(2);
  const slugs = (requested.length ? requested : MAKEUP_LOOK_SLUGS).filter((slug): slug is MakeupLookSlug => (MAKEUP_LOOK_SLUGS as readonly string[]).includes(slug));
  for (const slug of slugs) {
    const master = `assets/makeup/masters/${slug}-v1.webp`;
    if (existsSync(master) && !requested.length) { console.log(`skip ${slug} (exists)`); continue; }
    const started = Date.now();
    try {
      const bytes = await generate(slug, apiKey, model, anchor);
      writeFileSync(master, bytes);
      await sharp(bytes).resize(768, 768, { fit: "cover" }).webp({ quality: 82 }).toFile(`public/images/makeup/${slug}-v1.webp`);
      console.log(`ok ${slug} ${Math.round((Date.now() - started) / 1000)}s`);
    } catch (error) {
      console.error(`fail ${slug}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

void main();

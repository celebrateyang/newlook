import { afterEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { OpenAIImageEditProvider } from "../src/lib/ai/providers/openai";

afterEach(() => vi.unstubAllGlobals());

test("previews are requested at medium quality", async () => {
  const fetchMock = vi.fn(async (url: string, init: { body: FormData }) => {
    void url; void init;
    return Response.json({ data: [{ b64_json: "AA==" }] });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  await new OpenAIImageEditProvider("test-key").generate({
    task: "hair_try_on", prompt: "test", count: 1,
    sourceImage: { bytes: new Uint8Array([1]), mimeType: "image/jpeg", filename: "selfie.jpg" },
  });
  const form = fetchMock.mock.calls[0][1].body;
  expect(form.get("quality")).toBe("medium");
  expect(form.get("model")).toBe("gpt-image-2.5-sunburst");
});

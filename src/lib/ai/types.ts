import type { ModelCost } from "../../../shared/ai-pricing";

export type GenerationTask = "hair_try_on" | "reference_transfer" | "makeup_try_on";

export interface ImageInput {
  bytes: Uint8Array;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  filename: string;
}

export interface ImageEditParams {
  task: GenerationTask;
  sourceImage: ImageInput;
  prompt: string;
  referenceImage?: ImageInput;
  count: number;
}

export interface ImageResult { bytes: Uint8Array; mimeType: "image/png" | "image/webp"; providerRequestId?: string; }
/** One provider call: its images and, when the provider reports usage for a priced model, what the call cost. */
export interface ImageGeneration { images: ImageResult[]; cost?: ModelCost; }
export interface ImageEditProvider { readonly name: "gemini" | "flux" | "openai"; generate(params: ImageEditParams): Promise<ImageGeneration>; }

import { z } from "zod";

export const contactSchema = z.object({
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/).optional(),
  wechat: z.string().trim().min(1).max(50).regex(/^[A-Za-z][A-Za-z0-9_-]{5,49}$/).optional(),
}).refine(value => !!value.phone || !!value.wechat);

import { z } from "zod";
export const founding50Limit = 50;
export const waitlistInput = z.object({
  firstName: z.string().trim().min(1).max(80).refine(s => !/[\x00-\x1f\x7f]/.test(s)),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: z.enum(["clerk", "aspiring", "landlord", "agent", "other"]),
  device: z.enum(["ios", "android", "both", "web"]).optional(),
  practice: z.boolean().default(false),
  website: z.string().max(300).optional(),
}).strict();
export const tokenInput = z.object({token:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).strict();
export const foundingPosition = (position: number) => position > 0 && position <= founding50Limit;

import * as z from "zod";

export const OrderItem = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(99),
});

export type OrderItem = z.infer<typeof OrderItem>;
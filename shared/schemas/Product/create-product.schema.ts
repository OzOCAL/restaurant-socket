import * as z from "zod";
import { Category } from "../category.schema.js";

export const CreateProduct = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500),
  price: z.number().finite().positive(),
  category: Category,
});

export const UpdateProduct = CreateProduct.partial();

export type UpdateProduct = z.infer<typeof UpdateProduct>;
export type CreateProduct = z.infer<typeof CreateProduct>;
import * as z from "zod";
import { Category } from "../category.schema.js";

export const Product = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  price: z.number().positive(),
  category: Category,
});

export type Product = z.infer<typeof Product>;
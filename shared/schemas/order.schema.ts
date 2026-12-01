import * as z from "zod";
import { OrderItem } from "./order-item.schema.js";

export const OrderStatus = z.enum([
  "PENDING",
  "VALIDATED",
  "PREPARING",
  "READY",
  "SERVED",
  "CANCELLED",
]);

export const CreateOrder = z.object({
  clientOrderId: z.string().trim().min(1).max(100).optional(),
  tableNumber: z.number().int().positive(),
  items: z.array(OrderItem).min(1).max(30),
  comment: z.string().trim().max(500).optional(),
});

export const UpdateOrderStatus = z.object({
  expectedStatus: OrderStatus,
  requestedStatus: OrderStatus,
});

export type Order = z.infer<typeof CreateOrder> & {
  id: string;
  waiterId: string;
  status: z.infer<typeof OrderStatus>;
  totalPrice: number;
  createdAt: string;
};
export type CreateOrder = z.infer<typeof CreateOrder>;
export type UpdateOrderStatus = z.infer<typeof UpdateOrderStatus>;

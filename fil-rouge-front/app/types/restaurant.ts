import type { RoleType } from "@fil-rouge/shared";

export type User = {
  id: string;
  username: string;
  role: RoleType;
  isActive?: boolean;
};
export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
};
export type OrderItem = {
  id: string;
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};
export type Order = {
  id: string;
  waiterId: string;
  tableNumber: number;
  totalPrice: number;
  status: string;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
  waiter: { id: string; username: string };
  items: OrderItem[];
};
export type ChatMessage = {
  id: string;
  channelId: string;
  content: string;
  createdAt: string;
  author: { id: string; username: string };
};

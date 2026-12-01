import * as z from "zod";
import { Role } from "./role.schema.js";

export const CreateUser = z.object({
  username: z.string().trim().min(3).max(40),
  password: z.string().min(12).max(128),
  role: Role,
});

export const UpdateUser = z
  .object({
    username: z.string().trim().min(3).max(40).optional(),
    password: z.string().min(12).max(128).optional(),
    role: Role.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.keys(value).length > 0);

export const Login = z.object({
  username: z.string().trim().min(1).max(40),
  password: z.string().min(1).max(128),
});

export type CreateUser = z.infer<typeof CreateUser>;
export type UpdateUser = z.infer<typeof UpdateUser>;
export type Login = z.infer<typeof Login>;

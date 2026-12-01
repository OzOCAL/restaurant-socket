import * as z from "zod";

export const CreateChatMessage = z.object({
  type: z.literal("chat:message:create").optional(),
  clientMessageId: z.string().trim().min(1).max(100),
  channelId: z.string().trim().min(1).max(100),
  content: z.string().trim().min(1).max(2000),
});

export type CreateChatMessage = z.infer<typeof CreateChatMessage>;

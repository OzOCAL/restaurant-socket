import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateChatMessageType } from '@fil-rouge/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { RealtimeService } from '../realtime/realtime.service.js';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async orderExists(
    orderId: string,
    user: AuthenticatedUser,
  ): Promise<boolean> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { waiterId: true },
    });
    return !!order && (user.role !== 'Waiter' || order.waiterId === user.id);
  }

  async listMessages(channelId: string, user: AuthenticatedUser) {
    await this.validateChannel(channelId, user);
    const messages = await this.prisma.message.findMany({
      where: { channelId },
      include: { author: { select: { id: true, username: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return messages.reverse().map((message) => this.serialize(message));
  }

  async createMessage(
    user: AuthenticatedUser,
    input: CreateChatMessageType,
  ) {
    await this.validateChannel(input.channelId, user);

    const existing = await this.prisma.message.findUnique({
      where: {
        authorId_clientMessageId: {
          authorId: user.id,
          clientMessageId: input.clientMessageId,
        },
      },
      include: { author: { select: { id: true, username: true, role: true } } },
    });
    if (existing) {
      return { message: this.serialize(existing), duplicate: true };
    }

    let message;
    try {
      message = await this.prisma.message.create({
        data: {
          clientMessageId: input.clientMessageId,
          channelId: input.channelId,
          content: input.content,
          authorId: user.id,
        },
        include: {
          author: { select: { id: true, username: true, role: true } },
        },
      });
    } catch (error) {
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.message.findUniqueOrThrow({
          where: {
            authorId_clientMessageId: {
              authorId: user.id,
              clientMessageId: input.clientMessageId,
            },
          },
          include: {
            author: { select: { id: true, username: true, role: true } },
          },
        });
        return { message: this.serialize(duplicate), duplicate: true };
      }
      throw error;
    }

    const serialized = this.serialize(message);
    await this.realtime.publish('chat:message:created', serialized);
    return { message: serialized, duplicate: false };
  }

  private async validateChannel(
    channelId: string,
    user: AuthenticatedUser,
  ): Promise<void> {
    if (channelId === 'restaurant-general') return;

    const match = /^order:([a-zA-Z0-9_-]+)$/.exec(channelId);
    if (!match) {
      throw new NotFoundException('Chat channel does not exist');
    }
    if (!(await this.orderExists(match[1], user))) {
      if (user.role === 'Waiter') {
        throw new ForbiddenException('You cannot access this order channel');
      }
      throw new NotFoundException('Chat channel does not exist');
    }
  }

  private serialize<
    T extends {
      id: string;
      clientMessageId: string;
      channelId: string;
      content: string;
      createdAt: Date;
      author: { id: string; username: string; role: string };
    },
  >(message: T) {
    return {
      id: message.id,
      clientMessageId: message.clientMessageId,
      channelId: message.channelId,
      content: message.content,
      createdAt: message.createdAt.toISOString(),
      author: message.author,
    };
  }
}

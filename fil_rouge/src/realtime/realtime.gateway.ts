import {
  HttpException,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import {
  Ack,
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { CreateChatMessage } from '@fil-rouge/shared';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service.js';
import { ChatService } from '../chat/chat.service.js';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { RealtimeService } from './realtime.service.js';

const origins = (process.env.FRONTEND_ORIGIN ?? 'http://localhost:3001')
  .split(',')
  .map((origin) => origin.trim());

type Acknowledge = (response: Record<string, unknown>) => void;

@WebSocketGateway({ cors: { origin: origins } })
export class RealtimeGateway
  implements
    OnGatewayConnection,
    OnGatewayDisconnect,
    OnModuleInit,
    OnModuleDestroy
{
  @WebSocketServer()
  private server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private eventSubscription?: { unsubscribe(): void };
  private readonly messageAttempts = new WeakMap<Socket, number[]>();

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
    private readonly realtime: RealtimeService,
  ) {}

  onModuleInit(): void {
    this.eventSubscription = this.realtime.events$.subscribe((event) => {
      if (event.type.startsWith('order:')) {
        const payload = event.payload as { waiterId?: unknown };
        this.server
          .to('restaurant:default:kitchen')
          .emit(event.type, event.payload);
        if (typeof payload.waiterId === 'string') {
          this.server
            .to(`waiter:${payload.waiterId}`)
            .emit(event.type, event.payload);
        }
      } else if (event.type === 'chat:message:created') {
        const payload = event.payload as { channelId?: unknown };
        if (typeof payload.channelId === 'string') {
          this.server.to(payload.channelId).emit(event.type, event.payload);
        }
      } else if (event.type === 'user:access-revoked') {
        const payload = event.payload as { userId?: unknown };
        if (typeof payload.userId === 'string') {
          this.server.in(`user:${payload.userId}`).disconnectSockets(true);
        }
      }
    });
  }

  onModuleDestroy(): void {
    this.eventSubscription?.unsubscribe();
  }

  async handleConnection(client: Socket): Promise<void> {
    const token = client.handshake.auth?.token;
    if (typeof token !== 'string') {
      client.disconnect(true);
      return;
    }

    let subject: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown }>(token);
      if (typeof payload.sub !== 'string') {
        client.disconnect(true);
        return;
      }
      subject = payload.sub;
    } catch {
      client.disconnect(true);
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: subject },
      select: { id: true, username: true, role: true, isActive: true },
    });
    if (!user || !user.isActive) {
      client.disconnect(true);
      return;
    }

    client.data.user = {
      id: user.id,
      username: user.username,
      role: user.role,
    } satisfies AuthenticatedUser;
    await client.join([
      'restaurant:default',
      'restaurant-general',
      `user:${user.id}`,
    ]);
    if (user.role === 'Cook' || user.role === 'Manager') {
      await client.join('restaurant:default:kitchen');
    } else {
      await client.join(`waiter:${user.id}`);
    }
    this.server.to('restaurant:default').emit('presence:connected', {
      userId: user.id,
      username: user.username,
    });
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as AuthenticatedUser | undefined;
    if (user) {
      this.server.to('restaurant:default').emit('presence:disconnected', {
        userId: user.id,
        username: user.username,
      });
    }
  }

  @SubscribeMessage('chat:channel:join')
  async joinChannel(
    @ConnectedSocket() client: Socket,
    @MessageBody() channelId: unknown,
    @Ack() acknowledge: Acknowledge,
  ): Promise<void> {
    const user = client.data.user as AuthenticatedUser | undefined;
    if (!user || typeof channelId !== 'string') {
      acknowledge({ accepted: false, errorCode: 'INVALID_CHANNEL' });
      return;
    }

    if (channelId === 'restaurant-general') {
      acknowledge({ accepted: true });
      return;
    }

    const match = /^order:([a-zA-Z0-9_-]+)$/.exec(channelId);
    if (!match) {
      acknowledge({ accepted: false, errorCode: 'CHANNEL_NOT_FOUND' });
      return;
    }

    let canAccess: boolean;
    try {
      canAccess = await this.chat.orderExists(match[1], user);
    } catch (error) {
      this.logger.error(
        'Could not verify chat channel access',
        error instanceof Error ? error.stack : String(error),
      );
      acknowledge({ accepted: false, errorCode: 'CHANNEL_UNAVAILABLE' });
      return;
    }
    if (!canAccess) {
      acknowledge({ accepted: false, errorCode: 'CHANNEL_NOT_FOUND' });
      return;
    }

    await client.join(channelId);
    acknowledge({ accepted: true });
  }

  @SubscribeMessage('chat:message:create')
  async createMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() raw: unknown,
    @Ack() acknowledge: Acknowledge,
  ): Promise<void> {
    const user = client.data.user as AuthenticatedUser | undefined;
    const parsed = CreateChatMessage.safeParse(raw);
    if (!user || !parsed.success) {
      acknowledge({ accepted: false, errorCode: 'INVALID_MESSAGE' });
      return;
    }

    const now = Date.now();
    const recentAttempts = (this.messageAttempts.get(client) ?? []).filter(
      (timestamp) => now - timestamp < 10_000,
    );
    if (recentAttempts.length >= 12) {
      acknowledge({ accepted: false, errorCode: 'RATE_LIMITED' });
      return;
    }
    recentAttempts.push(now);
    this.messageAttempts.set(client, recentAttempts);

    try {
      const result = await this.chat.createMessage(user, parsed.data);
      acknowledge({
        accepted: true,
        messageId: result.message.id,
        duplicate: result.duplicate,
        message: result.message,
      });
    } catch (error) {
      if (error instanceof HttpException) {
        acknowledge({
          accepted: false,
          errorCode:
            error.getStatus() === 403 ? 'FORBIDDEN' : 'CHANNEL_NOT_FOUND',
        });
        return;
      }
      this.logger.error(
        'Could not persist a chat message',
        error instanceof Error ? error.stack : String(error),
      );
      acknowledge({ accepted: false, errorCode: 'MESSAGE_NOT_ACCEPTED' });
    }
  }
}

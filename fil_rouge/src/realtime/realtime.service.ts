import { Injectable, MessageEvent } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Observable, Subject } from 'rxjs';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type RealtimeItem = {
  id: number;
  type: string;
  payload: Prisma.JsonValue;
  createdAt: Date;
};

@Injectable()
export class RealtimeService {
  private readonly eventSubject = new Subject<RealtimeItem>();
  readonly events$ = this.eventSubject.asObservable();

  constructor(private readonly prisma: PrismaService) {}

  async publish(
    type: string,
    payload: Prisma.InputJsonValue,
  ): Promise<RealtimeItem> {
    const stored = await this.prisma.realtimeEvent.create({
      data: { type, payload },
    });
    const event = await this.prisma.realtimeEvent.update({
      where: { id: stored.id },
      data: {
        payload:
          typeof payload === 'object' && payload !== null && !Array.isArray(payload)
            ? { ...payload, eventId: stored.id }
            : { data: payload, eventId: stored.id },
      },
    });
    this.eventSubject.next(event);
    return event;
  }

  async eventsAfter(id: number, take = 100): Promise<RealtimeItem[]> {
    return this.prisma.realtimeEvent.findMany({
      where: { id: { gt: id } },
      orderBy: { id: 'asc' },
      take,
    });
  }

  waitForEventsAfter(id: number, timeoutMs: number): Promise<RealtimeItem[]> {
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (events: RealtimeItem[]) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        subscription.unsubscribe();
        resolve(events);
      };
      const subscription = this.events$.subscribe({
        next: (event) => {
          if (event.id > id) finish([event]);
        },
        error: (error: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          reject(error);
        },
      });
      const timeout = setTimeout(() => finish([]), timeoutMs);

      void this.eventsAfter(id)
        .then((events) => {
          if (events.length) finish(events);
        })
        .catch((error: unknown) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          subscription.unsubscribe();
          reject(error);
        });
    });
  }

  async visibleTo(
    events: RealtimeItem[],
    user: AuthenticatedUser,
  ): Promise<RealtimeItem[]> {
    if (user.role === 'Cook' || user.role === 'Manager') return events;

    const visible: RealtimeItem[] = [];
    for (const event of events) {
      if (!event.payload || typeof event.payload !== 'object') continue;
      const payload = event.payload as Record<string, Prisma.JsonValue>;
      if (event.type.startsWith('order:')) {
        if (payload.waiterId === user.id) visible.push(event);
        continue;
      }
      if (event.type === 'chat:message:created') {
        const channelId = payload.channelId;
        if (channelId === 'restaurant-general') {
          visible.push(event);
          continue;
        }
        if (typeof channelId !== 'string') continue;
        const match = /^order:([a-zA-Z0-9_-]+)$/.exec(channelId);
        if (!match) continue;
        const order = await this.prisma.order.findUnique({
          where: { id: match[1] },
          select: { waiterId: true },
        });
        if (order?.waiterId === user.id) visible.push(event);
      }
    }

    return visible;
  }

  streamAfter(
    id: number,
    user: AuthenticatedUser,
  ): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      let lastId = id;
      let active = true;

      const pump = async () => {
        while (active) {
          let events = await this.eventsAfter(lastId);
          if (!events.length) {
            events = await this.waitForEventsAfter(lastId, 15_000);
          }
          if (!events.length) {
            subscriber.next({
              type: 'heartbeat',
              data: '{"connected":true}',
            });
            continue;
          }
          const nextId = events[events.length - 1].id;
          const visibleEvents = await this.visibleTo(events, user);
          lastId = nextId;
          for (const event of visibleEvents) {
            subscriber.next({
              id: String(event.id),
              type: event.type,
              data: JSON.stringify(event.payload),
            });
          }
        }
      };

      void pump().catch((error: unknown) => subscriber.error(error));
      return () => {
        active = false;
      };
    });
  }
}

import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from './realtime.service.js';

describe('RealtimeService', () => {
  it('filters other waiters’ order events from their event stream', async () => {
    const service = new RealtimeService(
      {} as PrismaService,
    );
    const events = [
      {
        id: 1,
        type: 'order:created',
        payload: { waiterId: 'waiter-1' },
        createdAt: new Date(),
      },
      {
        id: 2,
        type: 'order:created',
        payload: { waiterId: 'waiter-2' },
        createdAt: new Date(),
      },
    ];

    const visible = await service.visibleTo(events, {
      id: 'waiter-1',
      username: 'salle',
      role: 'Waiter',
    });

    expect(visible.map((event) => event.id)).toEqual([1]);
  });

  it('allows the kitchen to receive the restaurant order stream', async () => {
    const service = new RealtimeService({} as PrismaService);
    const events = [
      {
        id: 1,
        type: 'order:created',
        payload: { waiterId: 'waiter-1' },
        createdAt: new Date(),
      },
    ];

    await expect(
      service.visibleTo(events, {
        id: 'cook-1',
        username: 'cuisine',
        role: 'Cook',
      }),
    ).resolves.toEqual(events);
  });
});

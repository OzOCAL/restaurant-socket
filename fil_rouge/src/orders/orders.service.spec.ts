import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { OrdersService } from './orders.service.js';

describe('OrdersService', () => {
  const prisma = {
    order: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findUniqueOrThrow: vi.fn(),
    },
    product: { findMany: vi.fn() },
  };
  const realtime = { publish: vi.fn() };
  const service = new OrdersService(
    prisma as unknown as PrismaService,
    realtime as unknown as RealtimeService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('limits waiter order lists to orders they created', async () => {
    prisma.order.findMany.mockResolvedValue([]);

    await service.findAll({ id: 'waiter-1', username: 'salle', role: 'Waiter' });

    expect(prisma.order.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ waiterId: 'waiter-1' }),
      }),
    );
  });

  it('prevents a waiter from advancing an order into preparation', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-1',
      waiterId: 'waiter-1',
      status: 'VALIDATED',
    });

    await expect(
      service.updateStatus(
        { id: 'waiter-1', username: 'salle', role: 'Waiter' },
        'order-1',
        { expectedStatus: 'VALIDATED', requestedStatus: 'PREPARING' },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a stale expected status before writing', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-1',
      waiterId: 'waiter-1',
      status: 'PREPARING',
    });

    await expect(
      service.updateStatus(
        { id: 'manager-1', username: 'manager', role: 'Manager' },
        'order-1',
        { expectedStatus: 'VALIDATED', requestedStatus: 'PREPARING' },
      ),
    ).rejects.toThrow('Order status has changed');
  });

  it('returns and republishes an order when its client id is retried', async () => {
    prisma.order.findUnique.mockResolvedValue({
      id: 'order-1',
      waiterId: 'waiter-1',
      table: 4,
      totalPrice: { toNumber: () => 20 },
      status: 'PENDING',
      comment: null,
      createdAt: new Date('2026-01-01T10:00:00.000Z'),
      updatedAt: new Date('2026-01-01T10:00:00.000Z'),
      waiter: { id: 'waiter-1', username: 'salle' },
      items: [],
    });

    const result = await service.create(
      { id: 'waiter-1', username: 'salle', role: 'Waiter' },
      {
        clientOrderId: 'client-order-1',
        tableNumber: 4,
        items: [{ productId: 'product-1', quantity: 2 }],
      },
    );

    expect(result.id).toBe('order-1');
    expect(prisma.order.create).not.toHaveBeenCalled();
    expect(realtime.publish).toHaveBeenCalledWith(
      'order:created',
      expect.objectContaining({ id: 'order-1' }),
    );
  });
});

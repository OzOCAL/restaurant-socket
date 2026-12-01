import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateOrderType,
  RoleType,
  UpdateOrderStatusType,
} from '@fil-rouge/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { AuthenticatedUser } from '../auth/user.types.js';

const transitions: Record<string, string[]> = {
  PENDING: ['VALIDATED', 'CANCELLED'],
  VALIDATED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: [],
};

const orderInclude = {
  waiter: { select: { id: true, username: true } },
  items: { include: { product: true } },
} as const;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async create(user: AuthenticatedUser, input: CreateOrderType) {
    if (input.clientOrderId) {
      const existing = await this.prisma.order.findUnique({
        where: {
          waiterId_clientOrderId: {
            waiterId: user.id,
            clientOrderId: input.clientOrderId,
          },
        },
        include: orderInclude,
      });
      if (existing) {
        const serialized = this.serialize(existing);
        await this.realtime.publish('order:created', serialized);
        return serialized;
      }
    }

    const productIds = [...new Set(input.items.map((item) => item.productId))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
    });
    if (products.length !== productIds.length) {
      throw new BadRequestException('One or more products do not exist');
    }

    const productsById = new Map(products.map((product) => [product.id, product]));
    const totalCents = input.items.reduce((total, item) => {
      const product = productsById.get(item.productId);
      if (!product) {
        throw new BadRequestException('One or more products do not exist');
      }
      return total + Math.round(product.price.toNumber() * 100) * item.quantity;
    }, 0);

    let order;
    try {
      order = await this.prisma.order.create({
        data: {
          waiterId: user.id,
          clientOrderId: input.clientOrderId,
          table: input.tableNumber,
          totalPrice: new Prisma.Decimal(totalCents).div(100),
          comment: input.comment,
          items: {
            create: input.items.map((item) => {
              const product = productsById.get(item.productId);
              if (!product) {
                throw new BadRequestException('One or more products do not exist');
              }
              return {
                productId: product.id,
                quantity: item.quantity,
                unitPrice: product.price,
              };
            }),
          },
        },
        include: orderInclude,
      });
    } catch (error) {
      if (
        input.clientOrderId &&
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        const duplicate = await this.prisma.order.findUniqueOrThrow({
          where: {
            waiterId_clientOrderId: {
              waiterId: user.id,
              clientOrderId: input.clientOrderId,
            },
          },
          include: orderInclude,
        });
        const serialized = this.serialize(duplicate);
        await this.realtime.publish('order:created', serialized);
        return serialized;
      }
      throw error;
    }

    const serialized = this.serialize(order);
    await this.realtime.publish('order:created', serialized);
    return serialized;
  }

  async findAll(user: AuthenticatedUser) {
    const orders = await this.prisma.order.findMany({
      where: {
        status: { notIn: ['SERVED', 'CANCELLED'] },
        ...(user.role === 'Waiter' ? { waiterId: user.id } : {}),
      },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
    return orders.map((order) => this.serialize(order));
  }

  async findOne(id: string, user?: AuthenticatedUser) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: orderInclude,
    });
    if (!order) throw new NotFoundException(`Order "${id}" not found`);
    if (user?.role === 'Waiter' && order.waiterId !== user.id) {
      throw new NotFoundException(`Order "${id}" not found`);
    }
    return this.serialize(order);
  }

  async updateStatus(
    user: AuthenticatedUser,
    id: string,
    input: UpdateOrderStatusType,
  ) {
    const order = await this.prisma.order.findUnique({ where: { id } });
    if (!order) throw new NotFoundException(`Order "${id}" not found`);
    if (user.role === 'Waiter' && order.waiterId !== user.id) {
      throw new NotFoundException(`Order "${id}" not found`);
    }
    if (order.status !== input.expectedStatus) {
      throw new ConflictException('Order status has changed; reload and retry');
    }
    if (!transitions[order.status]?.includes(input.requestedStatus)) {
      throw new BadRequestException('This status transition is not allowed');
    }
    if (!this.roleCanTransition(user.role, input.requestedStatus)) {
      throw new ForbiddenException('Your role cannot perform this transition');
    }

    const updated = await this.prisma.order.updateMany({
      where: { id, status: input.expectedStatus },
      data: { status: input.requestedStatus },
    });
    if (updated.count !== 1) {
      throw new ConflictException('Order status has changed; reload and retry');
    }

    const changedOrder = await this.findOne(id);
    const event = {
      eventId: undefined,
      orderId: id,
      previousStatus: input.expectedStatus,
      status: changedOrder.status,
      waiterId: changedOrder.waiterId,
      updatedBy: { id: user.id, username: user.username },
      updatedAt: changedOrder.updatedAt,
    };
    const published = await this.realtime.publish('order:status-updated', event);
    return { ...changedOrder, eventId: published.id };
  }

  private roleCanTransition(role: RoleType, requestedStatus: string): boolean {
    if (role === 'Manager') return true;
    if (role === 'Cook') {
      return requestedStatus === 'PREPARING' || requestedStatus === 'READY';
    }
    return requestedStatus === 'SERVED';
  }

  private serialize<
    T extends {
      id: string;
      waiterId: string;
      table: number;
      totalPrice: { toNumber(): number };
      status: string;
      comment: string | null;
      createdAt: Date;
      updatedAt: Date;
      waiter: { id: string; username: string };
      items: {
        id: string;
        productId: string;
        quantity: number;
        unitPrice: { toNumber(): number };
        product: {
          id: string;
          name: string;
          description: string;
          category: string;
          price: { toNumber(): number };
        };
      }[];
    },
  >(order: T) {
    return {
      id: order.id,
      waiterId: order.waiterId,
      tableNumber: order.table,
      totalPrice: order.totalPrice.toNumber(),
      status: order.status,
      comment: order.comment,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      waiter: order.waiter,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        name: item.product.name,
        category: item.product.category,
        quantity: item.quantity,
        unitPrice: item.unitPrice.toNumber(),
        lineTotal: item.unitPrice.toNumber() * item.quantity,
      })),
    };
  }
}

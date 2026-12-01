import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CreateOrder, UpdateOrderStatus } from '@fil-rouge/shared';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { parseBody } from '../common/parse-body.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('Waiter', 'Manager')
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: unknown) {
    return this.orders.create(user, parseBody(CreateOrder, body));
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.orders.findAll(user);
  }

  @Get('updates')
  async updates(
    @CurrentUser() user: AuthenticatedUser,
    @Query('after') after?: string,
  ) {
    const afterId = after === undefined ? 0 : Number(after);
    if (!Number.isSafeInteger(afterId) || afterId < 0) {
      throw new BadRequestException('after must be a non-negative integer');
    }

    const expiresAt = Date.now() + 25_000;
    let cursor = afterId;
    let events: Awaited<ReturnType<RealtimeService['eventsAfter']>> = [];
    while (Date.now() < expiresAt && !events.length) {
      let batch = await this.realtime.eventsAfter(cursor);
      if (!batch.length) {
        batch = await this.realtime.waitForEventsAfter(
          cursor,
          expiresAt - Date.now(),
        );
      }
      if (!batch.length) break;
      cursor = batch[batch.length - 1].id;
      events = await this.realtime.visibleTo(batch, user);
    }
    return {
      events: events.map((event) => ({
        id: event.id,
        type: event.type,
        data: event.payload,
      })),
      nextEventId: cursor,
    };
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.orders.findOne(id, user);
  }

  @Patch(':id/status')
  @UseGuards(RolesGuard)
  @Roles('Waiter', 'Cook', 'Manager')
  updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.orders.updateStatus(user, id, parseBody(UpdateOrderStatus, body));
  }
}

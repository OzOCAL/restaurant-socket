import {
  Controller,
  Headers,
  Sse,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { RealtimeService } from './realtime.service.js';

@Controller()
@UseGuards(JwtAuthGuard)
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  @Sse('events')
  events(
    @CurrentUser() user: AuthenticatedUser,
    @Headers('last-event-id') lastEventId?: string,
  ) {
    const id = lastEventId ? Number(lastEventId) : 0;
    if (!Number.isSafeInteger(id) || id < 0) {
      throw new BadRequestException('Last-Event-ID must be a non-negative integer');
    }

    return this.realtime.streamAfter(id, user);
  }
}

import {
  BadRequestException,
  Controller,
  Get,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/user.types.js';
import { ChatService } from './chat.service.js';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('messages')
  messages(
    @CurrentUser() user: AuthenticatedUser,
    @Query('channelId') channelId?: string,
  ) {
    if (!channelId) {
      throw new BadRequestException('channelId is required');
    }
    return this.chat.listMessages(channelId, user);
  }
}

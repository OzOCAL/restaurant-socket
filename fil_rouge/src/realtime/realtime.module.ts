import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ChatModule } from '../chat/chat.module.js';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeGateway } from './realtime.gateway.js';
import { EventsModule } from './events.module.js';

@Module({
  imports: [AuthModule, ChatModule, EventsModule],
  controllers: [RealtimeController],
  providers: [RealtimeGateway],
})
export class RealtimeModule {}

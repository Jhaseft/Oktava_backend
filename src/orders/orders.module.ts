import { Module } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { PrismaModule } from '../prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { StoreModule } from '../store/store.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { InboundWebhookController } from '../webhooks/inbound-webhook.controller';
import { WebhookTokenGuard } from '../webhooks/webhook-token.guard';

@Module({
  imports: [PrismaModule, NotificationsModule, StoreModule, WebhooksModule],
  controllers: [OrdersController, InboundWebhookController],
  providers: [OrdersService, WebhookTokenGuard],
  exports: [OrdersService],
})
export class OrdersModule {}

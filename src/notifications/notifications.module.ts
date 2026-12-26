import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PushProcessor } from './push.processor';

// PrismaService se provee globalmente vía PrismaModule en AppModule.
// Exporta NotificationsService para disparar push desde otros módulos
// (ej. OrdersModule cuando cambie el estado de un pedido).
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, PushProcessor],
  exports: [NotificationsService],
})
export class NotificationsModule {}

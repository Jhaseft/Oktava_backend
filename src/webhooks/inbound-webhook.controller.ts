import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { OrdersService } from '../orders/orders.service';
import { WebhookTokenGuard } from './webhook-token.guard';
import { ExternalStatusDto } from './dto/external-status.dto';

/**
 * Callbacks entrantes desde el sistema externo (Restaurante_Oktava). Cuando
 * cocina/admin cambia el estado de un pedido allá, llama aquí para que Oktava
 * actualice el estado y notifique al cliente por push. Protegido por token
 * compartido (no JWT): lo llama otro servidor, no un usuario.
 */
@Controller('webhooks/restaurante')
@UseGuards(WebhookTokenGuard)
export class InboundWebhookController {
  constructor(private readonly orders: OrdersService) {}

  @Patch('orders/:id/status')
  @HttpCode(HttpStatus.OK)
  updateStatus(@Param('id') id: string, @Body() dto: ExternalStatusDto) {
    return this.orders.updateStatusFromExternal(id, dto.status);
  }
}

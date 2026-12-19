import { IsEnum } from 'class-validator';
import { OrderStatus } from '@prisma/client';

/**
 * Estado que el sistema externo (Restaurante_Oktava) pide aplicar al pedido.
 * Debe ser un valor válido del enum OrderStatus de Oktava (el otro sistema hace
 * el mapeo desde sus propios estados antes de llamar).
 */
export class ExternalStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;
}

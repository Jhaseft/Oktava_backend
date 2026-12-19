import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { createHmac, randomUUID } from 'crypto';
import {
  OrderCreatedCustomer,
  OrderCreatedData,
} from './dto/order-created.payload';

/**
 * Envía eventos de pedido al sistema externo (Restaurante_Oktava) por webhook.
 *
 * Fire-and-forget, igual que las notificaciones push: un fallo de entrega NO
 * debe romper la creación del pedido. Reintenta en memoria unas pocas veces con
 * espera corta para absorber caídas momentáneas, sin persistir nada (sin BD).
 *
 * Seguridad: cada request lleva firma HMAC-SHA256 sobre `timestamp + "." + body`
 * con `WEBHOOK_SECRET`, para que el receptor verifique el origen.
 */
@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly enabled: boolean;
  private readonly targetUrl: string;
  private readonly secret: string;
  private readonly maxAttempts: number;

  constructor(private readonly config: ConfigService) {
    this.enabled = this.config.get<string>('WEBHOOK_ENABLED') === 'true';
    this.targetUrl = this.config.get<string>('WEBHOOK_TARGET_URL') ?? '';
    this.secret = this.config.get<string>('WEBHOOK_SECRET') ?? '';
    this.maxAttempts = Number(this.config.get<string>('WEBHOOK_MAX_ATTEMPTS') ?? 3);

    if (!this.enabled) {
      this.logger.warn('WEBHOOK_ENABLED != true — los pedidos NO se enviarán al sistema externo.');
    } else if (!this.targetUrl || !this.secret) {
      this.logger.error(
        'Webhook habilitado pero falta WEBHOOK_TARGET_URL o WEBHOOK_SECRET. No se enviará nada.',
      );
    } else {
      this.logger.log(`Webhook de pedidos listo → ${this.targetUrl}`);
    }
  }

  /**
   * Envía el evento `order.created`. No lanza: cualquier error se loguea.
   * @param paid `true` si el pedido ya está pagado (QR/Niubiz); `false` si se
   *   cobrará en el local (retiro / contra entrega).
   */
  async sendOrderCreated(order: any, user: any, paid: boolean): Promise<void> {
    if (!this.enabled || !this.targetUrl || !this.secret) return;
    const data = this.buildData(order, user, paid);
    await this.post('order.created', data);
  }

  private buildData(order: any, user: any, paid: boolean): OrderCreatedData {
    const customer: OrderCreatedCustomer = {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      phone: user?.phone ?? null,
    };

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      orderType: order.orderType,
      status: order.status,
      subtotal: Number(order.subtotal),
      deliveryFee: Number(order.deliveryFee),
      total: Number(order.total),
      notes: order.notes ?? null,
      payment: { paid },
      customer,
      address: order.address
        ? {
            label: order.address.label ?? null,
            direction: order.address.direction ?? null,
            departament: order.address.departament ?? null,
            reference: order.address.reference ?? null,
            contact: order.address.contact ?? null,
            latitude: order.address.latitude ?? null,
            longitude: order.address.longitude ?? null,
          }
        : null,
      items: (order.items ?? []).map((i: any) => ({
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        subtotal: Number(i.subtotal),
        selectedOptions: (i.selectedOptions ?? []).map((o: any) => ({
          optionName: o.optionName,
          extraPrice: Number(o.extraPrice),
        })),
      })),
      createdAt:
        order.createdAt instanceof Date
          ? order.createdAt.toISOString()
          : new Date(order.createdAt).toISOString(),
    };
  }

  private async post(event: string, data: OrderCreatedData): Promise<void> {
    const body = JSON.stringify({
      id: randomUUID(),
      type: event,
      createdAt: new Date().toISOString(),
      data,
    });
    const timestamp = Date.now().toString();
    const signature = createHmac('sha256', this.secret)
      .update(`${timestamp}.${body}`)
      .digest('hex');

    const headers = {
      'Content-Type': 'application/json',
      'X-Oktava-Event': event,
      'X-Oktava-Timestamp': timestamp,
      'X-Oktava-Signature': `sha256=${signature}`,
    };

    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      try {
        await axios.post(this.targetUrl, body, { headers, timeout: 8000 });
        this.logger.log(`Pedido ${data.orderNumber} enviado al sistema externo (${event}).`);
        return;
      } catch (e: any) {
        const detail = e?.response?.status
          ? `HTTP ${e.response.status}`
          : (e?.message ?? 'error desconocido');
        this.logger.warn(
          `Envío de ${event} (${data.orderNumber}) falló [intento ${attempt}/${this.maxAttempts}]: ${detail}`,
        );
        if (attempt < this.maxAttempts) {
          await new Promise((r) => setTimeout(r, 500 * attempt));
        }
      }
    }
    this.logger.error(
      `No se pudo enviar ${event} del pedido ${data.orderNumber} tras ${this.maxAttempts} intentos.`,
    );
  }
}

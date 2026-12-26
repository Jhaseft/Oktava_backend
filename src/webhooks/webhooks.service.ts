import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import axios from 'axios';
import { createHmac, randomUUID } from 'crypto';
import {
  OrderCreatedCustomer,
  OrderCreatedData,
  OrderCreatedPaymentMethod,
} from './dto/order-created.payload';

/**
 * Envía eventos de pedido al sistema externo (Restaurante_Oktava) por webhook.
 *
 * El envío va por una COLA (BullMQ sobre Redis): se encola y el worker entrega
 * con reintentos + backoff, y sobrevive reinicios del servidor (no se pierde un
 * pedido). Si encolar falla (Redis caído) o no hay webhook configurado, hay
 * fallback a envío directo best-effort, para no romper la creación del pedido.
 *
 * Seguridad: cada request lleva firma HMAC-SHA256 sobre `timestamp + "." + body`.
 */
@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);
  private readonly enabled: boolean;
  private readonly targetUrl: string;
  private readonly secret: string;

  constructor(
    private readonly config: ConfigService,
    @InjectQueue('webhooks') private readonly queue: Queue,
  ) {
    this.enabled = this.config.get<string>('WEBHOOK_ENABLED') === 'true';
    this.targetUrl = this.config.get<string>('WEBHOOK_TARGET_URL') ?? '';
    this.secret = this.config.get<string>('WEBHOOK_SECRET') ?? '';

    if (!this.enabled) {
      this.logger.warn('WEBHOOK_ENABLED != true — los pedidos NO se enviarán al sistema externo.');
    } else if (!this.targetUrl || !this.secret) {
      this.logger.error('Webhook habilitado pero falta WEBHOOK_TARGET_URL o WEBHOOK_SECRET.');
    } else {
      this.logger.log(`Webhook de pedidos listo → ${this.targetUrl}`);
    }
  }

  /**
   * Encola el evento `order.created`. No lanza.
   * @param paid `true` si el pedido ya está pagado (QR/Niubiz); `false` si se
   *   cobrará en el local (retiro / contra entrega).
   */
  async enqueueOrderCreated(
    order: any,
    user: any,
    paid: boolean,
    method: OrderCreatedPaymentMethod,
  ): Promise<void> {
    if (!this.enabled || !this.targetUrl || !this.secret) return;
    const data = this.buildData(order, user, paid, method);
    try {
      await this.queue.add('order.created', data);
    } catch (e: any) {
      this.logger.warn(`No se pudo encolar ${data.orderNumber}, envío directo: ${e?.message}`);
      await this.deliverSafe(data);
    }
  }

  /** Entrega real (un intento). LANZA si falla, para que BullMQ reintente. */
  async deliver(data: OrderCreatedData): Promise<void> {
    const body = JSON.stringify({
      id: randomUUID(),
      type: 'order.created',
      createdAt: new Date().toISOString(),
      data,
    });
    const timestamp = Date.now().toString();
    const signature = createHmac('sha256', this.secret)
      .update(`${timestamp}.${body}`)
      .digest('hex');

    await axios.post(this.targetUrl, body, {
      headers: {
        'Content-Type': 'application/json',
        'X-Oktava-Event': 'order.created',
        'X-Oktava-Timestamp': timestamp,
        'X-Oktava-Signature': `sha256=${signature}`,
      },
      timeout: 8000,
    });
    this.logger.log(`Pedido ${data.orderNumber} enviado al sistema externo.`);
  }

  /** Entrega directa best-effort (fallback cuando no hay cola). No lanza. */
  private async deliverSafe(data: OrderCreatedData): Promise<void> {
    try {
      await this.deliver(data);
    } catch (e: any) {
      const detail = e?.response?.status ? `HTTP ${e.response.status}` : (e?.message ?? 'error');
      this.logger.error(`Envío directo de ${data.orderNumber} falló: ${detail}`);
    }
  }

  private buildData(
    order: any,
    user: any,
    paid: boolean,
    method: OrderCreatedPaymentMethod,
  ): OrderCreatedData {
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
      payment: { paid, method },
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
}

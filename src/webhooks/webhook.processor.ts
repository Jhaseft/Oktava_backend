import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { WebhooksService } from './webhooks.service';
import { OrderCreatedData } from './dto/order-created.payload';

/**
 * Worker de la cola `webhooks`: entrega los `order.created` al sistema externo.
 * Si `deliver` lanza, BullMQ reintenta con backoff (según defaultJobOptions).
 */
@Processor('webhooks')
export class WebhookProcessor extends WorkerHost {
  private readonly logger = new Logger(WebhookProcessor.name);

  constructor(private readonly webhooks: WebhooksService) {
    super();
  }

  async process(job: Job<OrderCreatedData>): Promise<void> {
    await this.webhooks.deliver(job.data);
  }
}

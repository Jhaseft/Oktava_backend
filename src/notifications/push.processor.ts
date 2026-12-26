import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { NotificationsService, PushMessage } from './notifications.service';

/**
 * Worker de la cola `push`: entrega las notificaciones a Expo. Desacopla el envío
 * del request (no bloquea) y sobrevive reinicios del servidor.
 */
@Processor('push')
export class PushProcessor extends WorkerHost {
  constructor(private readonly notifications: NotificationsService) {
    super();
  }

  async process(job: Job<{ userId: string; message: PushMessage }>): Promise<void> {
    const { userId, message } = job.data;
    await this.notifications.sendToUser(userId, message);
  }
}

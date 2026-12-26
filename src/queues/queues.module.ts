import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import IORedis from 'ioredis';

/**
 * Infraestructura de colas (BullMQ sobre el mismo Redis). @Global para que
 * cualquier módulo pueda `@InjectQueue('webhooks' | 'push')` sin reimportar.
 *
 * Si no hay `REDIS_URL`, se usa un connection local por defecto; los productores
 * igual hacen fallback a envío directo si encolar falla, así que la app no se rompe.
 */
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('REDIS_URL') || 'redis://127.0.0.1:6379';
        // BullMQ exige maxRetriesPerRequest=null en la conexión bloqueante.
        const connection = new IORedis(url, { maxRetriesPerRequest: null });
        return {
          connection,
          defaultJobOptions: {
            attempts: 5,
            backoff: { type: 'exponential', delay: 2000 },
            removeOnComplete: 1000,
            removeOnFail: 500,
          },
        };
      },
    }),
    BullModule.registerQueue({ name: 'webhooks' }, { name: 'push' }),
  ],
  exports: [BullModule],
})
export class QueuesModule {}

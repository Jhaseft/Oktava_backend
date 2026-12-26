import { Global, Module } from '@nestjs/common';
import { CacheService } from './cache.service';

/**
 * Caché global (Redis). Al ser @Global, cualquier módulo puede inyectar
 * `CacheService` sin reimportar el módulo.
 */
@Global()
@Module({
  providers: [CacheService],
  exports: [CacheService],
})
export class CacheModule {}

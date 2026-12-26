import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/**
 * Caché compartida (Redis) con patrón cache-aside. Config por `REDIS_URL`.
 *
 * - Si no hay `REDIS_URL`, la caché queda DESACTIVADA: `getOrSet` ejecuta la query
 *   directo y `del` no hace nada. La app funciona igual (solo sin acelerar).
 * - Ante cualquier error de Redis, hace fallback a la query directa: un Redis caído
 *   NUNCA debe romper un request.
 *
 * Las claves llevan prefijo `oktava:` para poder convivir con otro Redis compartido.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly client: Redis | null;
  private readonly prefix = 'oktava:';

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL');
    if (!url) {
      this.client = null;
      this.logger.warn('REDIS_URL no definido — la caché está DESACTIVADA (se consulta la BD siempre).');
      return;
    }
    this.client = new Redis(url, {
      lazyConnect: false,
      maxRetriesPerRequest: 2,
      // No reventar el proceso si Redis no está disponible al arrancar.
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    this.client.on('error', (e) => this.logger.error(`Redis error: ${e.message}`));
    this.client.on('connect', () => this.logger.log('Redis conectado — caché activa.'));
  }

  private k(key: string): string {
    return this.prefix + key;
  }

  /**
   * Devuelve el valor cacheado; si no está (miss) ejecuta `fn`, lo guarda con TTL
   * y lo devuelve. Si Redis no está disponible, ejecuta `fn` directo.
   */
  async getOrSet<T>(key: string, ttlSeconds: number, fn: () => Promise<T>): Promise<T> {
    if (!this.client) return fn();

    try {
      const cached = await this.client.get(this.k(key));
      if (cached !== null) return JSON.parse(cached) as T;
    } catch (e: any) {
      this.logger.warn(`get(${key}) falló, voy a la BD: ${e?.message}`);
      return fn();
    }

    const value = await fn();
    try {
      await this.client.set(this.k(key), JSON.stringify(value), 'EX', ttlSeconds);
    } catch (e: any) {
      this.logger.warn(`set(${key}) falló (no crítico): ${e?.message}`);
    }
    return value;
  }

  /** Borra una o más claves (invalidación al escribir). No lanza. */
  async del(...keys: string[]): Promise<void> {
    if (!this.client || keys.length === 0) return;
    try {
      await this.client.del(...keys.map((key) => this.k(key)));
    } catch (e: any) {
      this.logger.warn(`del(${keys.join(',')}) falló (no crítico): ${e?.message}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit().catch(() => undefined);
  }
}

/** Claves de caché centralizadas (para no repetir strings). */
export const CACHE_KEYS = {
  products: 'products:all',
  categories: 'categories:all',
  deliveryZones: 'delivery:zones',
} as const;

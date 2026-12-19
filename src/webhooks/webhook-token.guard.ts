import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

/**
 * Protege los endpoints de callback que llama el sistema externo
 * (Restaurante_Oktava). Compara el header `X-Webhook-Token` con `WEBHOOK_SECRET`
 * usando comparación en tiempo constante. Secreto compartido entre ambos lados.
 */
@Injectable()
export class WebhookTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.config.get<string>('WEBHOOK_SECRET') ?? '';
    const req = context.switchToHttp().getRequest();
    const provided = (req.headers['x-webhook-token'] ?? '') as string;

    if (!secret || !provided) {
      throw new UnauthorizedException('Token de webhook faltante.');
    }

    const a = Buffer.from(provided);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Token de webhook inválido.');
    }

    return true;
  }
}

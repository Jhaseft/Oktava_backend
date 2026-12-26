import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { ProductsModule } from './products/products.module';
import { AddressesModule } from './addresses/addresses.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { AppConfigModule } from './app-config/app-config.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StoreModule } from './store/store.module';
import { BannersModule } from './banners/banners.module';
import { CacheModule } from './cache/cache.module';
import { QueuesModule } from './queues/queues.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    CacheModule,
    QueuesModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    ProductsModule,
    AddressesModule,
    OrdersModule,
    PaymentsModule,
    AppConfigModule,
    NotificationsModule,
    StoreModule,
    BannersModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}

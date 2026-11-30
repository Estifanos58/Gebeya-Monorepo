import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CartModule } from './cart/cart.module';
import { CategoryModule } from './category/category.module';
import { CommentModule } from './comment/comment.module';
import { EngagementModule } from './engagement/engagement.module';
import { EntityModule } from './entities/entity.module';
import { JwtAuthGuard } from './guard/auth.guard';
import { RoleGuard } from './guard/role.guard';
import { ActivityLogModule } from './log/activityLog.module';
import { MailModule } from './mail/mail.module';
import { AuthenticateMiddleware } from './middleware/authenticate.middleware';
import { OrderModule } from './order/order.module';
import { PaymentModule } from './payment/payment.module';
import { ProductModule } from './product/product.module';
import { StoreModule } from './store/store.module';
import { VendorStudioModule } from './vendor-studio/vendor-studio.module';
import { buildDataSourceOptions } from './database/data-source';
import { validateEnv } from './config/env.validation';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      validate: validateEnv,
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        ...buildDataSourceOptions({ useDirectUrl: false }),
        synchronize: false,
        autoLoadEntities: true,
      }),
    }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 20 },
      { name: 'long', ttl: 60000, limit: 200 },
    ]),
    EntityModule,
    ActivityLogModule,
    MailModule,
    AuthModule,
    AdminModule,
    CategoryModule,
    StoreModule,
    ProductModule,
    CartModule,
    OrderModule,
    PaymentModule,
    CommentModule,
    EngagementModule,
    VendorStudioModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RoleGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(AuthenticateMiddleware)
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

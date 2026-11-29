import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityModule } from '@/entities/entity.module';
import { MailModule } from '@/mail/mail.module';
import { ActivityLogModule } from '@/log/activityLog.module';
import { StoreController } from './store.controller';

@Module({
  imports: [CqrsModule, MailModule, EntityModule, ActivityLogModule],
  controllers: [StoreController],
})
export class StoreModule {}

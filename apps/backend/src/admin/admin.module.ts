import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { EntityModule } from '@/entities/entity.module';
import { ActivityLogModule } from '@/log/activityLog.module';
import { MailModule } from '@/mail/mail.module';
import { AdminController } from './admin.controller';

@Module({
  imports: [CqrsModule, EntityModule, ActivityLogModule, MailModule],
  controllers: [AdminController],
})
export class AdminModule {}

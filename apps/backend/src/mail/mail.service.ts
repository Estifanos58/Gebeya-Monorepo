import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { ConfigService } from '@nestjs/config';
import { substitutePlaceholders } from '@/utils/substituteHtlm';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  emailTransport() {
    return nodemailer.createTransport({
      host: this.configService.get<string>('GMAIL_HOST'),
      port: this.configService.get<number>('GMAIL_PORT'),
      secure: false,
      auth: {
        user: this.configService.get<string>('GMAIL_USER'),
        pass: this.configService.get<string>('GMAIL_PASSWORD'),
      },
    });
  }

  async sendMail(mail: SendMailType): Promise<void> {
    const { to, html, placeholders, subject } = mail;
    const user = this.configService.get<string>('GMAIL_USER');
    const pass = this.configService.get<string>('GMAIL_PASSWORD');
    const transformHtml = substitutePlaceholders(html!, placeholders!);

    if (!user || !pass) {
      this.logger.warn(
        `SMTP credentials not configured; skipping email delivery to ${to} (subject: "${subject}")`,
      );
      return;
    }

    try {
      const transporter = this.emailTransport();
      await transporter.sendMail({
        from: user,
        to,
        subject,
        html: transformHtml,
      });
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}: ${String(error)}`);
    }
  }
}

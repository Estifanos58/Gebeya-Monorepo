import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { VerifyOtpCommand } from '../commands/verifyOtp.command';
import { HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Credentials, User } from '@/entities';
import { Repository } from 'typeorm';
import { ActivityLogService } from '@/log/activityLog.service';
import { logAndThrowInternalServerError } from '@/utils/InternalServerError';
import { mapAuthUser } from '@/common/mappers/marketplace.mapper';

@CommandHandler(VerifyOtpCommand)
export class VerifyOtpHandler implements ICommandHandler<VerifyOtpCommand> {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Credentials)
    private readonly credential: Repository<Credentials>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async execute(command: VerifyOtpCommand): Promise<any> {
    const { user, otp: userOtp } = command;
    let currentUser: User | null = null;

    try {
      const credentials = await this.credential.findOne({
        where: { user: { id: user.id } },
        relations: ['user', 'user.store', 'user.savedAddresses'],
      });

      if (!credentials) {
        this.activityLogService.error(
          `Credentials not found for user: ${user.email}`,
          'Auth/VerifyOtp',
          user.email,
          user.role,
          { userId: user.id },
        );
        throw new HttpException(
          { message: 'Credentials not found for the user' },
          HttpStatus.NOT_FOUND,
        );
      }

      currentUser = credentials.user;

      if (!credentials.otp || credentials.otp !== userOtp) {
        throw new HttpException(
          { message: 'Invalid OTP' },
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!credentials.otpExpires_at || new Date() > credentials.otpExpires_at) {
        throw new HttpException(
          { message: 'OTP has expired' },
          HttpStatus.BAD_REQUEST,
        );
      }

      currentUser.isEmailVerified = true;
      credentials.otp = null;
      credentials.otpExpires_at = null;

      await Promise.all([
        this.userRepo.save(currentUser),
        this.credential.save(credentials),
      ]);

      return {
        message: 'OTP verified successfully',
        data: mapAuthUser(currentUser),
        user: mapAuthUser(currentUser),
      };
    } catch (error) {
      logAndThrowInternalServerError(
        error,
        'VerifyOtpHandler',
        'Auth/VerifyOtp',
        this.activityLogService,
        {
          userId: currentUser?.id,
          role: currentUser?.role,
          email: currentUser?.email,
        },
      );
    }
  }
}

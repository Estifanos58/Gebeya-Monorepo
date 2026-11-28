import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { RefreshTokenCommand } from '../commands/refresh-token.command';
import { HttpException, HttpStatus } from '@nestjs/common';
import {
  generateJWTToken,
  hashToken,
  storeTokenInCookie,
  verifyToken,
} from '@/utils/generateToken';
import { InjectRepository } from '@nestjs/typeorm';
import { Credentials, User } from '@/entities';
import { Repository } from 'typeorm';
import { ActivityLogService } from '@/log/activityLog.service';
import { logAndThrowInternalServerError } from '@/utils/InternalServerError';

@CommandHandler(RefreshTokenCommand)
export class RefreshTokenHandler
  implements ICommandHandler<RefreshTokenCommand>
{
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Credentials)
    private readonly credRepo: Repository<Credentials>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async execute(command: RefreshTokenCommand): Promise<any> {
    const { req, res } = command;
    const refresh_token = req.cookies?.refreshToken ?? req.body?.refreshToken;
    let currentUser: User | null = null;

    try {
      if (!refresh_token) {
        throw new HttpException(
          { message: 'Refresh token not found' },
          HttpStatus.UNAUTHORIZED,
        );
      }

      let userId: string;
      try {
        const decoded = verifyToken(refresh_token, true);
        if (decoded.tokenType !== 'refresh') {
          throw new Error('Invalid token type');
        }
        userId = decoded.userId;
      } catch {
        throw new HttpException(
          { message: 'Invalid or expired refresh token' },
          HttpStatus.FORBIDDEN,
        );
      }

      const credential = await this.credRepo.findOne({
        where: { user: { id: userId } },
        relations: ['user'],
      });

      const incomingHash = hashToken(refresh_token);
      if (
        !credential ||
        !credential.refreshToken ||
        credential.refreshToken !== incomingHash ||
        (credential.refreshTokenExpiresAt &&
          credential.refreshTokenExpiresAt < new Date())
      ) {
        throw new HttpException(
          { message: 'Invalid refresh token' },
          HttpStatus.FORBIDDEN,
        );
      }

      if (credential.user.banned || !credential.user.isActive) {
        throw new HttpException(
          { message: 'Account is suspended or inactive' },
          HttpStatus.FORBIDDEN,
        );
      }

      currentUser = credential.user;

      const accessToken = generateJWTToken(
        userId,
        credential.user.email,
        credential.user.role,
        false,
      );
      const newRefreshToken = generateJWTToken(
        userId,
        credential.user.email,
        credential.user.role,
        true,
      );

      if (res) {
        storeTokenInCookie(res, accessToken, false);
        storeTokenInCookie(res, newRefreshToken, true);
      }

      credential.refreshToken = hashToken(newRefreshToken);
      credential.refreshTokenExpiresAt = new Date(
        Date.now() + 15 * 24 * 60 * 60 * 1000,
      );
      await this.credRepo.save(credential);

      return {
        message: 'Token refreshed successfully',
        accessToken,
      };
    } catch (error) {
      logAndThrowInternalServerError(
        error,
        'RefreshTokenHandler',
        'Auth/RefreshToken',
        this.activityLogService,
        {
          ip: req?.ip,
          userId: currentUser?.id,
          role: currentUser?.role,
          email: currentUser?.email,
        },
      );
    }
  }
}

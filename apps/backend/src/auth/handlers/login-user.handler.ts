import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { LoginUserCommand } from '../commands/login-user.command';
import { InjectRepository } from '@nestjs/typeorm';
import { Credentials, User } from '@/entities';
import { Repository } from 'typeorm';
import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import { comparePassword } from '@/utils/hashedPassword';
import { generateJWTToken, hashToken, storeTokenInCookie } from '@/utils/generateToken';
import { ActivityLogService } from '@/log/activityLog.service';
import { logAndThrowInternalServerError } from '@/utils/InternalServerError';
import { mapAuthUser } from '@/common/mappers/marketplace.mapper';

@CommandHandler(LoginUserCommand)
export class LoginUserHandler implements ICommandHandler<LoginUserCommand> {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Credentials)
    private readonly credential: Repository<Credentials>,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async execute(command: LoginUserCommand): Promise<any> {
    const { email, password, res } = command;
    let currentUser: User | null = null;

    try {
      const user = await this.userRepo.findOne({
        where: { email: email.trim().toLowerCase() },
        relations: ['store', 'savedAddresses'],
      });

      if (!user) {
        throw new HttpException(
          { message: 'Invalid credentials' },
          HttpStatus.UNAUTHORIZED,
        );
      }

      currentUser = user;

      if (user.banned) {
        throw new ForbiddenException('Account is suspended');
      }

      if (!user.isActive) {
        throw new ForbiddenException('Account is inactive');
      }

      const credentials = await this.credential.findOne({
        where: { user: { id: user.id } },
      });
      if (!credentials) {
        throw new HttpException(
          { message: 'Invalid credentials' },
          HttpStatus.UNAUTHORIZED,
        );
      }

      const isPasswordValid = await comparePassword(password, credentials.password);
      if (!isPasswordValid) {
        throw new HttpException(
          { message: 'Invalid credentials' },
          HttpStatus.UNAUTHORIZED,
        );
      }

      const accessToken = generateJWTToken(user.id, user.email, user.role, false);
      const refreshToken = generateJWTToken(user.id, user.email, user.role, true);

      if (res) {
        storeTokenInCookie(res, accessToken, false);
        storeTokenInCookie(res, refreshToken, true);
      }

      credentials.refreshToken = hashToken(refreshToken);
      credentials.refreshTokenExpiresAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
      await this.credential.save(credentials);

      return {
        message: 'User logged in successfully',
        user: mapAuthUser(user),
        accessToken,
      };
    } catch (error) {
      logAndThrowInternalServerError(
        error,
        'LoginUserHandler',
        'Auth/Login',
        this.activityLogService,
        { userId: currentUser?.id, role: currentUser?.role, email: currentUser?.email },
      );
    }
  }
}

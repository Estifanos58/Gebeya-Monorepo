import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { CreateUserCommand } from '../commands/create-user.command';
import { InjectRepository } from '@nestjs/typeorm';
import { Credentials, User, UserRole } from '@/entities';
import { DataSource, Repository } from 'typeorm';
import { ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import { hashedPassword } from '@/utils/hashedPassword';
import { generateOtp } from '@/utils/generateOtp';
import { generateJWTToken, hashToken, storeTokenInCookie } from '@/utils/generateToken';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { UserRegisterEvent } from '../event/user_register.event';
import { ActivityLogService } from '@/log/activityLog.service';
import { logAndThrowInternalServerError } from '@/utils/InternalServerError';
import { mapAuthUser } from '@/common/mappers/marketplace.mapper';

function buildInitials(firstName: string, lastName: string): string {
  const f = (firstName ?? '').trim()[0] ?? 'G';
  const l = (lastName ?? '').trim()[0] ?? 'B';
  return `${f}${l}`.toUpperCase();
}

@CommandHandler(CreateUserCommand)
export class CreateUserHandler implements ICommandHandler<CreateUserCommand> {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Credentials)
    private readonly credential: Repository<Credentials>,
    private readonly dataSource: DataSource,
    private readonly eventEmitter: EventEmitter2,
    private readonly activityLogService: ActivityLogService,
  ) {}

  async execute(command: CreateUserCommand): Promise<any> {
    const {
      email,
      password: userPassword,
      firstName,
      lastName,
      role,
      phoneNumber,
      address,
      profilePicture,
      age,
      req,
      res,
    } = command;

    try {
      const normalizedEmail = email.trim().toLowerCase();

      // Prevent self-assignment of privileged roles on public signup
      if (
        role &&
        role !== UserRole.CUSTOMER &&
        role !== UserRole.VENDOR &&
        role !== UserRole.MERCHANT
      ) {
        throw new ForbiddenException(
          'Privileged roles cannot be assigned during self-registration',
        );
      }

      const assignedRole =
        role === UserRole.VENDOR || role === UserRole.MERCHANT
          ? UserRole.VENDOR
          : UserRole.CUSTOMER;

      const existingUser = await this.userRepo.findOne({
        where: { email: normalizedEmail },
      });
      if (existingUser) {
        throw new HttpException(
          { message: 'User with this email already exists' },
          HttpStatus.CONFLICT,
        );
      }

      const hashed = await hashedPassword(userPassword);
      const generatedOtp = generateOtp();

      const { savedUser, savedCredentials, accessToken } =
        await this.dataSource.transaction(async (manager) => {
          const txUserRepo = manager.getRepository(User);
          const txCredRepo = manager.getRepository(Credentials);

          const user = await txUserRepo.save(
            txUserRepo.create({
              email: normalizedEmail,
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              displayName: `${firstName.trim()} ${lastName.trim()}`.trim(),
              avatarInitials: buildInitials(firstName, lastName),
              role: assignedRole,
              phoneNumber: phoneNumber ?? null,
              address: address ?? null,
              profilePicture: profilePicture ?? null,
              age: age ?? null,
              isActive: true,
              isEmailVerified: false,
              banned: false,
              isSimulatedDemo: false,
            }),
          );

          const access = generateJWTToken(user.id, user.email, user.role, false);
          const refresh = generateJWTToken(user.id, user.email, user.role, true);

          const cred = await txCredRepo.save(
            txCredRepo.create({
              user,
              password: hashed,
              otp: generatedOtp,
              otpExpires_at: new Date(Date.now() + 10 * 60 * 1000),
              refreshToken: hashToken(refresh),
              refreshTokenExpiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
            }),
          );

          if (res) {
            storeTokenInCookie(res, access, false);
            storeTokenInCookie(res, refresh, true);
          }

          return { savedUser: user, savedCredentials: cred, accessToken: access };
        });

      this.eventEmitter.emit(
        'user.registered',
        new UserRegisterEvent(
          savedUser,
          savedCredentials.otp?.toString() ?? '',
          savedCredentials.otpExpires_at?.toLocaleString() ?? '',
        ),
      );

      this.activityLogService.info(
        'New User Registered',
        'User/Registration',
        savedUser.email,
        savedUser.role,
        { userId: savedUser.id },
      );

      const sanitized = mapAuthUser(savedUser);
      return {
        message: 'User created successfully',
        user: sanitized,
        data: sanitized,
        accessToken,
      };
    } catch (error) {
      logAndThrowInternalServerError(
        error,
        'CreateUserHandler',
        'User/Registration',
        this.activityLogService,
        { ip: req?.ip, email },
      );
    }
  }
}

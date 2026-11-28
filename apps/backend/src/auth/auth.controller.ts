import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpException,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { DataSource, Repository } from 'typeorm';
import { IsInt, IsNotEmpty, IsString, Max, Min, MinLength } from 'class-validator';
import { CreateUserDto } from './dto/create-user.dto';
import { loginDto } from './dto/login-user.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { CreateSavedAddressDto, UpdateSavedAddressDto } from './dto/saved-address.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CreateUserCommand } from './commands/create-user.command';
import { LoginUserCommand } from './commands/login-user.command';
import { VerifyOtpCommand } from './commands/verifyOtp.command';
import { ForgotPasswordCommand } from './commands/forgot-password.command';
import { ResetPasswordCommand } from './commands/reset-password.command';
import { RefreshTokenCommand } from './commands/refresh-token.command';
import { Public } from '@/decorator/public.decorator';
import { Credentials, SavedAddress, User, UserRole } from '@/entities';
import { clearAuthCookies } from '@/utils/generateToken';
import { comparePassword, hashedPassword } from '@/utils/hashedPassword';
import { generateOtp } from '@/utils/generateOtp';
import { mapAuthUser, mapSavedAddress } from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

declare module 'express' {
  export interface Request {
    user?: any;
    userId?: any;
    userRole?: UserRole;
  }
}

class VerifyOtpDto {
  @IsInt()
  @Min(100000)
  @Max(999999)
  otp: number;
}

class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @IsNotEmpty()
  newPassword: string;
}

function splitName(dto: CreateUserDto): { firstName: string; lastName: string } {
  if (dto.firstName?.trim()) {
    return {
      firstName: dto.firstName.trim(),
      lastName: dto.lastName?.trim() ?? '',
    };
  }
  const parts = (dto.name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    throw new BadRequestException('Either name or firstName is required');
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: '' };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  };
}

@ApiTags('Auth & Account')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
    private readonly dataSource: DataSource,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Credentials) private readonly credRepo: Repository<Credentials>,
    @InjectRepository(SavedAddress) private readonly addressRepo: Repository<SavedAddress>,
  ) {}

  @Public()
  @Post('signup')
  @ApiOperation({ summary: 'Register a customer or vendor account' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  async signUp(
    @Body() createUserDto: CreateUserDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { firstName, lastName } = splitName(createUserDto);
    const phoneNumber = createUserDto.phoneNumber ?? createUserDto.phone ?? null;

    const result = await this.commandBus.execute(
      new CreateUserCommand(
        createUserDto.email,
        createUserDto.password,
        firstName,
        lastName,
        (createUserDto.role as unknown as UserRole) ?? UserRole.CUSTOMER,
        phoneNumber,
        createUserDto.address,
        createUserDto.profilePicture,
        createUserDto.age,
        req,
        res,
      ),
    );
    return res.status(201).json(result);
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Authenticate user and issue access + refresh tokens' })
  @ApiResponse({ status: 200, description: 'User logged in successfully' })
  async login(@Body() body: loginDto, @Res() res: Response) {
    const result = await this.commandBus.execute(
      new LoginUserCommand(body.email, body.password, res),
    );
    return res.status(200).json(result);
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Log out and revoke refresh token' })
  async logout(@Req() req: Request, @Res() res: Response) {
    if (req.userId) {
      await this.credRepo.update(
        { user: { id: req.userId } },
        { refreshToken: null, refreshTokenExpiresAt: null },
      );
    }
    clearAuthCookies(res);
    return res.status(200).json({ message: 'Logged out successfully' });
  }

  @Post('verify-otp')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify email OTP for the authenticated user' })
  async verifyOtp(
    @Body() body: VerifyOtpDto,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const otpValid = await this.commandBus.execute(
      new VerifyOtpCommand(req.user, body.otp),
    );
    return res.status(200).json(otpValid);
  }

  @Post('resend-otp')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Generate a fresh email verification OTP' })
  async resendOtp(@Req() req: Request) {
    const cred = await this.credRepo.findOne({
      where: { user: { id: req.userId } },
    });
    if (!cred) throw new NotFoundException('Credentials not found');
    cred.otp = generateOtp();
    cred.otpExpires_at = new Date(Date.now() + 10 * 60 * 1000);
    await this.credRepo.save(cred);
    return { message: 'Verification OTP regenerated' };
  }

  @Post('change-password')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Change password for the authenticated user' })
  async changePassword(@Req() req: Request, @Body() body: ChangePasswordDto) {
    const cred = await this.credRepo.findOne({
      where: { user: { id: req.userId } },
    });
    if (!cred) throw new NotFoundException('Credentials not found');
    const valid = await comparePassword(body.currentPassword, cred.password);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    cred.password = await hashedPassword(body.newPassword);
    cred.refreshToken = null;
    cred.refreshTokenExpiresAt = null;
    await this.credRepo.save(cred);
    return { message: 'Password updated successfully' };
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: 'Request a password reset token' })
  async forgotPassword(@Body() body: ForgotPasswordDto, @Res() res: Response) {
    const result = await this.commandBus.execute(
      new ForgotPasswordCommand(body.email),
    );
    return res.status(200).json(result);
  }

  @Public()
  @Post('reset-password')
  @ApiOperation({ summary: 'Reset password using temporary reset token' })
  async resetPassword(
    @Query('token') token: string,
    @Query('email') email: string,
    @Body() body: ResetPasswordDto,
    @Res() res: Response,
  ) {
    if (!token || !email) {
      throw new HttpException(
        { message: 'Token and email are required' },
        HttpStatus.BAD_REQUEST,
      );
    }
    const result = await this.commandBus.execute(
      new ResetPasswordCommand(token, email, body.newPassword, res),
    );
    return res.status(200).json(result);
  }

  @Public()
  @Post('refresh-token')
  @ApiOperation({ summary: 'Rotate refresh token and issue new access token' })
  async refreshToken(@Req() req: Request, @Res() res: Response) {
    const result = await this.commandBus.execute(
      new RefreshTokenCommand(req, res),
    );
    return res.status(200).json(result);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get authenticated user profile, vendor link, and saved addresses' })
  async getMe(@Req() req: Request) {
    const user = await this.userRepo.findOne({
      where: { id: req.userId },
      relations: ['store', 'savedAddresses'],
    });
    if (!user) throw new NotFoundException('User not found');
    return { data: mapAuthUser(user) };
  }

  @Patch('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update authenticated user profile (email cannot be changed here)' })
  async updateMe(@Req() req: Request, @Body() dto: UpdateProfileDto) {
    const user = await this.userRepo.findOne({
      where: { id: req.userId },
      relations: ['store', 'savedAddresses'],
    });
    if (!user) throw new NotFoundException('User not found');

    if (dto.firstName !== undefined) user.firstName = dto.firstName.trim();
    if (dto.lastName !== undefined) user.lastName = dto.lastName.trim();
    if (dto.displayName !== undefined) user.displayName = dto.displayName.trim();
    if (dto.phoneNumber !== undefined) user.phoneNumber = dto.phoneNumber;
    if (dto.address !== undefined) user.address = dto.address;
    if (dto.profilePicture !== undefined) user.profilePicture = dto.profilePicture;

    const saved = await this.userRepo.save(user);
    return { message: 'Profile updated', data: mapAuthUser(saved) };
  }

  @Get('addresses')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List saved addresses for the authenticated user' })
  async listAddresses(@Req() req: Request) {
    const addresses = await this.addressRepo.find({
      where: { user: { id: req.userId } },
      order: { isDefault: 'DESC', createdAt: 'ASC' },
    });
    return { data: addresses.map(mapSavedAddress) };
  }

  @Post('addresses')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a saved delivery address (first address auto-defaults)' })
  async createAddress(@Req() req: Request, @Body() dto: CreateSavedAddressDto) {
    const created = await this.dataSource.transaction(async (manager) => {
      const txUserRepo = manager.getRepository(User);
      const txAddrRepo = manager.getRepository(SavedAddress);
      const user = await txUserRepo.findOneByOrFail({ id: req.userId });

      const existingCount = await txAddrRepo.count({
        where: { user: { id: user.id } },
      });
      const makeDefault = Boolean(dto.isDefault) || existingCount === 0;

      if (makeDefault && existingCount > 0) {
        await txAddrRepo.update({ user: { id: user.id } }, { isDefault: false });
      }

      return txAddrRepo.save(
        txAddrRepo.create({
          user,
          label: dto.label.trim(),
          recipient: dto.recipient.trim(),
          phone: dto.phone.trim(),
          city: dto.city.trim(),
          subCity: dto.subCity.trim(),
          streetAddress: dto.streetAddress.trim(),
          postalCode: dto.postalCode?.trim() ?? null,
          isDefault: makeDefault,
        }),
      );
    });
    return { message: 'Address saved', data: mapSavedAddress(created) };
  }

  @Patch('addresses/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a saved delivery address' })
  async updateAddress(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateSavedAddressDto,
  ) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const txAddrRepo = manager.getRepository(SavedAddress);
      const addr = await txAddrRepo.findOne({
        where: isUuid(id)
          ? { id, user: { id: req.userId } }
          : { externalId: id, user: { id: req.userId } },
      });
      if (!addr) throw new NotFoundException('Address not found');

      if (dto.isDefault) {
        await txAddrRepo.update({ user: { id: req.userId } }, { isDefault: false });
      }
      Object.assign(addr, {
        ...(dto.label !== undefined ? { label: dto.label.trim() } : {}),
        ...(dto.recipient !== undefined ? { recipient: dto.recipient.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.subCity !== undefined ? { subCity: dto.subCity.trim() } : {}),
        ...(dto.streetAddress !== undefined
          ? { streetAddress: dto.streetAddress.trim() }
          : {}),
        ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
      });
      return txAddrRepo.save(addr);
    });
    return { message: 'Address updated', data: mapSavedAddress(saved) };
  }

  @Delete('addresses/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a saved delivery address (promotes remaining default if needed)' })
  async deleteAddress(@Req() req: Request, @Param('id') id: string) {
    await this.dataSource.transaction(async (manager) => {
      const txAddrRepo = manager.getRepository(SavedAddress);
      const addr = await txAddrRepo.findOne({
        where: isUuid(id)
          ? { id, user: { id: req.userId } }
          : { externalId: id, user: { id: req.userId } },
      });
      if (!addr) throw new NotFoundException('Address not found');

      const wasDefault = addr.isDefault;
      await txAddrRepo.remove(addr);

      if (wasDefault) {
        const remaining = await txAddrRepo.find({
          where: { user: { id: req.userId } },
          order: { createdAt: 'ASC' },
          take: 1,
        });
        if (remaining.length > 0 && !remaining[0].isDefault) {
          remaining[0].isDefault = true;
          await txAddrRepo.save(remaining[0]);
        }
      }
    });
    return { message: 'Address deleted' };
  }
}

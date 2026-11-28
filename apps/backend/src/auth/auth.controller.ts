import {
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
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { InjectRepository } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Repository } from 'typeorm';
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
import { mapAuthUser, mapSavedAddress } from '@/common/mappers/marketplace.mapper';
import { isUuid } from '@/utils/deterministic-uuid';

declare module 'express' {
  export interface Request {
    user?: any;
    userId?: any;
    userRole?: UserRole;
  }
}

@ApiTags('Auth & Account')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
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
    const result = await this.commandBus.execute(
      new CreateUserCommand(
        createUserDto.email,
        createUserDto.password,
        createUserDto.firstName,
        createUserDto.lastName,
        (createUserDto.role as unknown as UserRole) ?? UserRole.CUSTOMER,
        createUserDto.phoneNumber,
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
    @Body() body: { otp: number },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { otp } = body;
    if (!otp || typeof otp !== 'number' || otp.toString().length !== 6) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }
    const otpValid = await this.commandBus.execute(
      new VerifyOtpCommand(req.user, otp),
    );
    return res.status(200).json(otpValid);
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
  @ApiOperation({ summary: 'Update authenticated user profile' })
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
  @ApiOperation({ summary: 'Create a saved delivery address' })
  async createAddress(@Req() req: Request, @Body() dto: CreateSavedAddressDto) {
    const user = await this.userRepo.findOneByOrFail({ id: req.userId });
    if (dto.isDefault) {
      await this.addressRepo.update({ user: { id: user.id } }, { isDefault: false });
    }
    const created = await this.addressRepo.save(
      this.addressRepo.create({
        user,
        label: dto.label,
        recipient: dto.recipient,
        phone: dto.phone,
        city: dto.city,
        subCity: dto.subCity,
        streetAddress: dto.streetAddress,
        postalCode: dto.postalCode ?? null,
        isDefault: Boolean(dto.isDefault),
      }),
    );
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
    const addr = await this.addressRepo.findOne({
      where: isUuid(id)
        ? { id, user: { id: req.userId } }
        : { externalId: id, user: { id: req.userId } },
    });
    if (!addr) throw new NotFoundException('Address not found');

    if (dto.isDefault) {
      await this.addressRepo.update({ user: { id: req.userId } }, { isDefault: false });
    }
    Object.assign(addr, {
      ...(dto.label !== undefined ? { label: dto.label } : {}),
      ...(dto.recipient !== undefined ? { recipient: dto.recipient } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.subCity !== undefined ? { subCity: dto.subCity } : {}),
      ...(dto.streetAddress !== undefined ? { streetAddress: dto.streetAddress } : {}),
      ...(dto.postalCode !== undefined ? { postalCode: dto.postalCode } : {}),
      ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
    });
    const saved = await this.addressRepo.save(addr);
    return { message: 'Address updated', data: mapSavedAddress(saved) };
  }

  @Delete('addresses/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete a saved delivery address' })
  async deleteAddress(@Req() req: Request, @Param('id') id: string) {
    const addr = await this.addressRepo.findOne({
      where: isUuid(id)
        ? { id, user: { id: req.userId } }
        : { externalId: id, user: { id: req.userId } },
    });
    if (!addr) throw new NotFoundException('Address not found');
    await this.addressRepo.remove(addr);
    return { message: 'Address deleted' };
  }
}

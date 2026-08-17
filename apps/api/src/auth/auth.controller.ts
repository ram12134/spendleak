import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { KeysService } from './keys.service';
import { JwtAuthGuard } from './guards';

@Controller()
export class AuthController {
  constructor(private auth: AuthService, private keys: KeysService) {}

  /** Step 1: validate details, email a 6-digit OTP (pending signup held in Redis). */
  @Post('auth/signup/send-otp')
  sendSignupOtp(@Body() b: { email: string; name: string; password: string }) {
    return this.auth.sendSignupOtp(b.email, b.name, b.password);
  }

  /** Step 2: verify OTP and create the account. */
  @Post('auth/signup/verify')
  verifySignup(@Body() b: { email: string; code: string }) {
    return this.auth.verifySignupOtp(b.email, b.code);
  }

  /** Back-compat: same as send-otp (does not create the user until verify). */
  @Post('auth/signup')
  signup(@Body() b: { email: string; name: string; password: string }) {
    return this.auth.sendSignupOtp(b.email, b.name, b.password);
  }

  @Post('auth/login')
  login(@Body() b: { email: string; password: string }) {
    return this.auth.login(b.email, b.password);
  }

  @Post('auth/forgot-password/send-otp')
  sendForgotPasswordOtp(@Body() b: { email: string }) {
    return this.auth.sendForgotPasswordOtp(b.email);
  }

  @Post('auth/forgot-password/reset')
  resetPasswordWithOtp(@Body() b: { email: string; code: string; newPassword: string }) {
    return this.auth.resetPasswordWithOtp(b.email, b.code, b.newPassword);
  }

  @Post('auth/logout-all')
  @UseGuards(JwtAuthGuard)
  async logoutAll(@Req() req: any) {
    await this.auth.bumpUserVersion(req.user.id);
    return { ok: true };
  }

  @Get('.well-known/jwks.json')
  jwks() {
    return this.keys.jwks();
  }
}

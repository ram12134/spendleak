import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { KeysService } from './keys.service';
import { JwtAuthGuard } from './guards';

@Controller()
export class AuthController {
  constructor(private auth: AuthService, private keys: KeysService) {}

  @Post('auth/signup')
  signup(@Body() b: { email: string; name: string; password: string }) {
    return this.auth.signup(b.email, b.name, b.password);
  }

  @Post('auth/login')
  login(@Body() b: { email: string; password: string }) {
    return this.auth.login(b.email, b.password);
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

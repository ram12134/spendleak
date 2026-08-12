import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { KeysService } from './keys.service';
import { JwtAuthGuard, WorkspaceGuard } from './guards';
import { MailService } from '../common/mail.service';

@Module({
  controllers: [AuthController],
  providers: [AuthService, KeysService, MailService, JwtAuthGuard, WorkspaceGuard],
  exports: [AuthService, KeysService, JwtAuthGuard, WorkspaceGuard],
})
export class AuthModule {}
